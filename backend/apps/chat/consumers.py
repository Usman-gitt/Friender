from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncJsonWebsocketConsumer
from django.core.exceptions import ValidationError as DjangoValidationError

from apps.plans.models import MemberStatus, Plan, PlanMember, PlanStatus

from .models import PlanMessage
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
