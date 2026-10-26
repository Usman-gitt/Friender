from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers, status
from rest_framework.exceptions import NotFound, PermissionDenied
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.plans.models import MemberStatus, Plan, PlanMember, PlanStatus

from .models import PlanMessage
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
