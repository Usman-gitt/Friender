"""CREWDER membership rules: members may join several crews; creating is rate-limited."""
from datetime import timedelta

from django.db.models import Q
from django.utils import timezone

from friender.exceptions import Conflict

from apps.plans.models import MemberStatus, Plan, PlanStatus

from .models import CrewderCooldown, CrewderInvite

COOLDOWN = timedelta(hours=1)
INVITE_TTL = timedelta(days=7)


def assert_can_create(user) -> None:
    assert_cooldown(user)


def assert_cooldown(user) -> None:
    record = CrewderCooldown.objects.filter(user=user).first()
    if record is None:
        return
    remaining = record.last_change_at + COOLDOWN - timezone.now()
    if remaining.total_seconds() > 0:
        minutes = max(1, int(remaining.total_seconds() // 60) + 1)
        raise Conflict(
            f"Please wait {minutes} more minute{'s' if minutes != 1 else ''} "
            "before creating another CREWDER.",
            code="crewder_cooldown",
        )


def touch(user) -> None:
    record, _ = CrewderCooldown.objects.get_or_create(user=user)
    record.last_change_at = timezone.now()
    record.save(update_fields=["last_change_at"])


def active_invites(user):
    return CrewderInvite.objects.filter(
        invitee=user, status="pending", expires_at__gt=timezone.now()
    )


def completed_event_count(user) -> int:
    """Completed events this member hosted or attended."""
    return (
        Plan.objects.filter(status=PlanStatus.COMPLETED)
        .filter(Q(host=user) | Q(members__user=user, members__status=MemberStatus.JOINED))
        .distinct()
        .count()
    )
