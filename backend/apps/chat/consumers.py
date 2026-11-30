from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncJsonWebsocketConsumer
from django.core.exceptions import ValidationError as DjangoValidationError

from apps.accounts.models import User
from apps.crewder.models import Crewder, CrewderMember, CrewderMessage
from apps.crewder.services import crewder_group_name, crewder_message_payload
from apps.plans.models import MemberStatus, Plan, PlanMember, PlanStatus

from .dm import (
    DMError,
    create_direct_message,
    direct_message_payload,
    dm_group_name,
    get_conversation_for,
    user_group_name,
)
from .models import DirectConversation, PlanMessage
from .utils import message_payload, plan_group_name


class PlanChatConsumer(AsyncJsonWebsocketConsumer):
    """ws://host/ws/plans/<plan-id>/?token=<access-token>"""

    async def connect(self):
        user = self.scope.get("user")
        if user is None or not user.is_authenticated:
            await self.close(code=4401)
            return

        self.plan_id = self.scope["url_route"]["kwargs"]["plan_id"]
        plan = await self._get_plan(self.plan_id)
        if plan is None or plan.status == PlanStatus.CANCELLED:
            await self.close(code=4404)
            return
        if not await self._is_member(self.plan_id, user.id):
            await self.close(code=4403)
            return

        self.group_name = plan_group_name(self.plan_id)
        await self.channel_layer.group_add(self.group_name, self.channel_name)
        await self.accept()
        await self.send_json({"type": "connected", "planId": str(self.plan_id)})

    async def disconnect(self, code):
        if hasattr(self, "group_name"):
            await self.channel_layer.group_discard(self.group_name, self.channel_name)

    async def receive_json(self, content, **kwargs):
        body = (content or {}).get("body") or (content or {}).get("message") or ""
        body = str(body).strip()
        if not body:
            await self.send_json(
                {"type": "error", "code": "empty_message", "message": "Message cannot be empty."}
            )
            return
        if len(body) > 1000:
            await self.send_json(
                {
                    "type": "error",
                    "code": "message_too_long",
                    "message": "Messages are limited to 1000 characters.",
                }
            )
            return

        payload = await self._save_message(self.plan_id, self.scope["user"].id, body)
        await self.channel_layer.group_send(
            self.group_name,
            {"type": "chat.message", "message": payload},
        )

    async def chat_message(self, event):
        await self.send_json({"type": "message", "message": event["message"]})

    @database_sync_to_async
    def _get_plan(self, plan_id):
        try:
            return Plan.objects.filter(pk=plan_id).only("id", "status").first()
        except (DjangoValidationError, ValueError):
            return None

    @database_sync_to_async
    def _is_member(self, plan_id, user_id):
        try:
            return PlanMember.objects.filter(
                plan_id=plan_id,
                user_id=user_id,
                status=MemberStatus.JOINED,
            ).exists()
        except (DjangoValidationError, ValueError):
            return False

    @database_sync_to_async
    def _save_message(self, plan_id, user_id, body):
        message = PlanMessage.objects.create(
            plan_id=plan_id,
            author_id=user_id,
            body=body,
        )
        message = PlanMessage.objects.select_related("author").get(pk=message.pk)
        return message_payload(message)


class DirectChatConsumer(AsyncJsonWebsocketConsumer):
    """ws://host/ws/dm/<conversation-id>/?token=<access-token>"""

    async def connect(self):
        user = self.scope.get("user")
        if user is None or not user.is_authenticated:
            await self.close(code=4401)
            return

        self.conversation_id = self.scope["url_route"]["kwargs"]["conversation_id"]
        conversation = await self._get_conversation(user.id, self.conversation_id)
        if conversation is None:
            await self.close(code=4404)
            return

        self.group_name = dm_group_name(self.conversation_id)
        await self.channel_layer.group_add(self.group_name, self.channel_name)
        await self.accept()
        await self.send_json(
            {"type": "connected", "conversationId": str(self.conversation_id)}
        )

    async def disconnect(self, code):
        if hasattr(self, "group_name"):
            await self.channel_layer.group_discard(self.group_name, self.channel_name)

    async def receive_json(self, content, **kwargs):
        body = (content or {}).get("body") or ""
        plan_id = (content or {}).get("planId")
        crewder_id = (content or {}).get("crewderId")

        try:
            message, user_a_id, user_b_id = await self._save_message(
                self.scope["user"].id,
                self.conversation_id,
                str(body),
                plan_id,
                crewder_id,
            )
        except DMError as error:
            await self.send_json(
                {"type": "error", "code": error.code, "message": error.message}
            )
            return

        payload = await database_sync_to_async(direct_message_payload)(message)
        await self.channel_layer.group_send(
            self.group_name,
            {"type": "dm.message", "message": payload},
        )
        for user_id in {user_a_id, user_b_id}:
            await self.channel_layer.group_send(
                user_group_name(user_id),
                {"type": "dm.message", "message": payload},
            )

    async def dm_message(self, event):
        await self.send_json({"type": "message", "message": event["message"]})

    @database_sync_to_async
    def _get_conversation(self, user_id, conversation_id):
        try:
            user = User.objects.get(pk=user_id)
        except (User.DoesNotExist, DjangoValidationError, ValueError, TypeError):
            return None
        return get_conversation_for(user, conversation_id)

    @database_sync_to_async
    def _save_message(self, user_id, conversation_id, body, plan_id, crewder_id):
        try:
            user = User.objects.get(pk=user_id)
        except (User.DoesNotExist, DjangoValidationError, ValueError, TypeError):
            raise DMError("not_authenticated", "Sign in again to send messages.")
        conversation = get_conversation_for(user, conversation_id)
        if conversation is None:
            raise DMError("conversation_not_found", "Conversation not found.")
        message = create_direct_message(
            conversation,
            user,
            body=body,
            plan_id=plan_id,
            crewder_id=crewder_id,
        )
        return message, conversation.user_a_id, conversation.user_b_id


class InboxConsumer(AsyncJsonWebsocketConsumer):
    """ws://host/ws/inbox/?token=<access-token> — unread badges, every thread."""

    async def connect(self):
        user = self.scope.get("user")
        if user is None or not user.is_authenticated:
            await self.close(code=4401)
            return

        self.group_name = user_group_name(user.id)
        await self.channel_layer.group_add(self.group_name, self.channel_name)
        await self.accept()
        await self.send_json({"type": "connected"})

    async def disconnect(self, code):
        if hasattr(self, "group_name"):
            await self.channel_layer.group_discard(self.group_name, self.channel_name)

    async def dm_message(self, event):
        await self.send_json({"type": "dm.message", "message": event["message"]})

    async def crewder_notification(self, event):
        await self.send_json(
            {"type": "crewder.notification", "payload": event["payload"]}
        )


class CrewderChatConsumer(AsyncJsonWebsocketConsumer):
    """ws://host/ws/crewder/<crewder-id>/?token=<access-token>"""

    async def connect(self):
        user = self.scope.get("user")
        if user is None or not user.is_authenticated:
            await self.close(code=4401)
            return

        self.crewder_id = self.scope["url_route"]["kwargs"]["crewder_id"]
        if not await self._is_member(user.id, self.crewder_id):
            await self.close(code=4403)
            return

        self.group_name = crewder_group_name(self.crewder_id)
        await self.channel_layer.group_add(self.group_name, self.channel_name)
        await self.accept()
        await self.send_json(
            {"type": "connected", "crewderId": str(self.crewder_id)}
        )

    async def disconnect(self, code):
        if hasattr(self, "group_name"):
            await self.channel_layer.group_discard(self.group_name, self.channel_name)

    async def receive_json(self, content, **kwargs):
        body = str((content or {}).get("body") or "").strip()
        if not body:
            await self.send_json(
                {
                    "type": "error",
                    "code": "empty_message",
                    "message": "Message cannot be empty.",
                }
            )
            return
        if len(body) > 1000:
            await self.send_json(
                {
                    "type": "error",
                    "code": "message_too_long",
                    "message": "Messages are limited to 1000 characters.",
                }
            )
            return

        message = await self._save_message(
            self.scope["user"].id, self.crewder_id, body
        )
        if message is None:
            await self.send_json(
                {
                    "type": "error",
                    "code": "not_crewder_member",
                    "message": "Join this CREWDER first",
                }
            )
            return

        payload = await database_sync_to_async(crewder_message_payload)(message)
        await self.channel_layer.group_send(
            self.group_name, {"type": "crewder.message", "message": payload}
        )

    async def crewder_message(self, event):
        await self.send_json({"type": "message", "message": event["message"]})

    @database_sync_to_async
    def _is_member(self, user_id, crewder_id):
        return CrewderMember.objects.filter(
            user_id=user_id, crewder_id=crewder_id
        ).exists()

    @database_sync_to_async
    def _save_message(self, user_id, crewder_id, body):
        if not CrewderMember.objects.filter(
            user_id=user_id, crewder_id=crewder_id
        ).exists():
            return None
        return CrewderMessage.objects.create(
            crewder_id=crewder_id, author_id=user_id, body=body
        )
