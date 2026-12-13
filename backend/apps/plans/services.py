"""Shared plan queries and status helpers."""
from datetime import timedelta

from django.contrib.gis.db.models.functions import Distance
from django.contrib.gis.geos import Point
from django.db.models import (
    BooleanField,
    Case,
    Count,
    DateTimeField,
    Exists,
    ExpressionWrapper,
    F,
    OuterRef,
    Q,
    Value,
    When,
)
from django.utils import timezone

from .models import MemberStatus, Plan, PlanMember, PlanStatus


def annotate_for_viewer(queryset, viewer, origin: Point | None = None):
    """Add the computed fields every plan card/detail response needs."""
    membership = PlanMember.objects.filter(
        plan=OuterRef("pk"),
        user=viewer,
        status=MemberStatus.JOINED,
    )
    pending_membership = PlanMember.objects.filter(
        plan=OuterRef("pk"),
        user=viewer,
        status=MemberStatus.PENDING,
    )
    queryset = queryset.annotate(
        ends_at=ExpressionWrapper(
            F("starts_at") + F("duration_min") * timedelta(minutes=1),
            output_field=DateTimeField(),
        ),
        member_count=Count(
            "members",
            filter=Q(members__status=MemberStatus.JOINED),
            distinct=True,
        ),
        pending_count=Count(
            "members",
            filter=Q(members__status=MemberStatus.PENDING),
            distinct=True,
        ),
        joined=Exists(membership),
        request_pending=Exists(pending_membership),
        hosting=Case(
            When(host=viewer, then=Value(True)),
            default=Value(False),
            output_field=BooleanField(),
        ),
    )
    if origin is not None:
        queryset = queryset.annotate(distance=Distance("location", origin))
    return queryset


def base_queryset(viewer, origin: Point | None = None):
    return annotate_for_viewer(
        Plan.objects.select_related("host", "category").prefetch_related(
            "members__user", "photos"
        ),
        viewer,
        origin,
    )


def upcoming_queryset(viewer, origin: Point | None = None):
    now = timezone.now()
    return base_queryset(viewer, origin).filter(
        status__in=[PlanStatus.OPEN, PlanStatus.FULL],
        ends_at__gt=now,
    )


def city_options():
    """Cities that currently have upcoming plans, busiest first."""
    now = timezone.now()
    return (
        Plan.objects.filter(status__in=[PlanStatus.OPEN, PlanStatus.FULL])
        .annotate(
            ends_at=ExpressionWrapper(
                F("starts_at") + F("duration_min") * timedelta(minutes=1),
                output_field=DateTimeField(),
            )
        )
        .filter(ends_at__gt=now)
        .values("city", "country")
        .annotate(count=Count("id"))
        .order_by("-count", "city", "country")
    )


def joined_count(plan: Plan) -> int:
    return plan.members.filter(status=MemberStatus.JOINED).count()


def has_finished(plan: Plan) -> bool:
    """True once the plan's end time has passed, even before the host confirms."""
    return timezone.now() >= plan.starts_at + timedelta(minutes=plan.duration_min)


def has_started(plan: Plan, now=None) -> bool:
    """True when an unresolved plan's meeting time has arrived."""
    now = now or timezone.now()
    if plan.status not in (PlanStatus.OPEN, PlanStatus.FULL):
        return False
    return plan.starts_at <= now


def needs_outcome(plan: Plan, now=None) -> bool:
    """True when the host should confirm what happened to a started plan.

    The question appears once the meeting time has passed and stays until the
    host answers, unless they chose "still on" (which snoozes it for a day).
    """
    now = now or timezone.now()
    if plan.status not in (PlanStatus.OPEN, PlanStatus.FULL):
        return False
    if plan.starts_at > now:
        return False
    snoozed_until = plan.host_prompt_snoozed_until
    return snoozed_until is None or snoozed_until <= now


def hosting_queryset(viewer, origin: Point | None = None):
    """Everything the host still has to resolve, past or upcoming."""
    return base_queryset(viewer, origin).filter(
        host=viewer,
        status__in=[PlanStatus.OPEN, PlanStatus.FULL],
    )


def sync_plan_status(plan: Plan) -> int:
    """Flip a plan between open and full after a join/leave."""
    count = joined_count(plan)
    if plan.status not in (PlanStatus.OPEN, PlanStatus.FULL):
        return count

    desired = PlanStatus.FULL if count >= plan.max_people else PlanStatus.OPEN
    if desired != plan.status:
        plan.status = desired
        plan.save(update_fields=["status", "updated_at"])
    return count
