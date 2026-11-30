from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import Q
from rest_framework import serializers, status
from rest_framework.exceptions import NotFound, PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.friends import are_friends
from apps.accounts.models import User
from apps.plans.models import MemberStatus, Plan, PlanMember, PlanStatus

from friender.exceptions import Conflict

from .dm import (
    DMError,
    broadcast_direct_message,
    conversation_payload,
    create_direct_message,
    direct_message_payload,
    get_conversation_for,
    get_or_create_conversation,
    mark_conversation_read,
)
from .models import DirectConversation, PlanMessage
from .serializers import PlanMessageSerializer
from .utils import message_payload, plan_group_name


def _get_plan(plan_id) -> Plan:
    try:
        plan = Plan.objects.get(pk=plan_id)
    except (Plan.DoesNotExist, DjangoValidationError, ValueError):
        raise NotFound("Plan not found", code="plan_not_found")
    if plan.status == PlanStatus.CANCELLED:
        raise NotFound("Plan not found", code="plan_not_found")
    return plan


def _assert_member(plan: Plan, user) -> None:
    if not PlanMember.objects.filter(
        plan=plan,
        user=user,
        status=MemberStatus.JOINED,
    ).exists():
        raise PermissionDenied(
            "Join this plan to use its chat",
            code="not_plan_member",
        )


class PlanMessagesView(APIView):
    """GET history / POST fallback for a plan's real-time chat."""

    def get(self, request, plan_id):
        plan = _get_plan(plan_id)
        _assert_member(plan, request.user)
        rows = list(
            PlanMessage.objects.filter(plan=plan)
            .select_related("author")
            .order_by("-created_at")[:50]
        )
        rows.reverse()
        return Response({"messages": PlanMessageSerializer(rows, many=True).data})

    def post(self, request, plan_id):
        plan = _get_plan(plan_id)
        _assert_member(plan, request.user)

        body = str(request.data.get("body", "")).strip()
        if not body:
            raise serializers.ValidationError({"body": "Message cannot be empty."})
        if len(body) > 1000:
            raise serializers.ValidationError(
                {"body": "Messages are limited to 1000 characters."}
            )

        message = PlanMessage.objects.create(
            plan=plan,
            author=request.user,
            body=body,
        )
        message = PlanMessage.objects.select_related("author").get(pk=message.pk)
        payload = message_payload(message)

        channel_layer = get_channel_layer()
        if channel_layer is not None:
            async_to_sync(channel_layer.group_send)(
                plan_group_name(plan.id),
                {"type": "chat.message", "message": payload},
            )

        return Response(payload, status=status.HTTP_201_CREATED)


def _raise_dm_error(error: DMError) -> None:
    if error.code in {"not_friends", "not_plan_member", "not_crewder_owner", "already_in_crewder"}:
        raise PermissionDenied(error.message, code=error.code)
    if error.code in {"plan_not_found", "crewder_not_found"}:
        raise NotFound(error.message, code=error.code)
    if error.code in {"crewder_full", "multiple_invites"}:
        raise Conflict(error.message, code=error.code)
    if error.code == "plan_not_active":
        raise Conflict(error.message, code=error.code)
    raise ValidationError({"detail": error.message})


class ConversationListView(APIView):
    """GET /api/me/conversations/ — threads with friends; POST starts one."""

    def get(self, request):
        conversations = DirectConversation.objects.filter(
            Q(user_a=request.user) | Q(user_b=request.user)
        ).select_related("user_a", "user_b")
        payloads = [
            conversation_payload(conversation, request.user)
            for conversation in conversations
        ]
        payloads.sort(key=lambda row: row["lastMessageAt"], reverse=True)
        return Response({"conversations": payloads})

    def post(self, request):
        user_id = request.data.get("userId")
        try:
            other = User.objects.get(pk=user_id, is_active=True)
        except (User.DoesNotExist, DjangoValidationError, ValueError, TypeError):
            raise NotFound("Member not found", code="user_not_found")
        if other.id == request.user.id:
            raise ValidationError({"detail": "You cannot message yourself."})
        if not are_friends(request.user, other):
            raise PermissionDenied(
                "You can only message accepted friends",
                code="not_friends",
            )

        conversation, created = get_or_create_conversation(request.user, other)
        return Response(
            {"conversation": conversation_payload(conversation, request.user)},
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class ConversationMessagesView(APIView):
    """GET history (marks read) / POST fallback send for a private thread."""

    def get(self, request, conversation_id):
        conversation = get_conversation_for(request.user, conversation_id)
        if conversation is None:
            raise NotFound("Conversation not found", code="conversation_not_found")

        rows = list(
            conversation.messages.select_related("author", "plan__host")
            .prefetch_related("plan__members")
            .order_by("-created_at")[:50]
        )
        rows.reverse()
        mark_conversation_read(conversation, request.user)
        return Response(
            {"messages": [direct_message_payload(message) for message in rows]}
        )

    def post(self, request, conversation_id):
        conversation = get_conversation_for(request.user, conversation_id)
        if conversation is None:
            raise NotFound("Conversation not found", code="conversation_not_found")

        try:
            message = create_direct_message(
                conversation,
                request.user,
                body=request.data.get("body", ""),
                plan_id=request.data.get("planId"),
                crewder_id=request.data.get("crewderId"),
            )
        except DMError as error:
            _raise_dm_error(error)

        return Response(
            broadcast_direct_message(message),
            status=status.HTTP_201_CREATED,
        )


class ConversationReadView(APIView):
    """POST /api/conversations/<uuid>/read/ — clear the unread badge."""

    def post(self, request, conversation_id):
        conversation = get_conversation_for(request.user, conversation_id)
        if conversation is None:
            raise NotFound("Conversation not found", code="conversation_not_found")
        mark_conversation_read(conversation, request.user)
        return Response({"unreadCount": 0})
