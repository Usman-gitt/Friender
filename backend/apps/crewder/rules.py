"""CREWDER membership rules: one crew per member and a 1-hour cool-down."""
from datetime import timedelta

from django.utils import timezone
from rest_framework.exceptions import ValidationError
from friender.exceptions import Conflict

from apps.plans.models import MemberStatus, Plan, PlanStatus
from django.db.models import Q

from .models import CrewderCooldown, CrewderMember

COOLDOWN = timedelta(hours=1)


def membership_for(user):
    return CrewderMember.objects.filter(user=user).select_related("crewder").first()


def assert_can_create(user) -> None:
    membership = membership_for(user)
    if membership:
        if membership.is_owner:
            raise ValidationError("You already own a CREWDER!")
        raise ValidationError("You are already a member of a CREWDER")
    assert_cooldown(user)


def assert_can_join(user) -> None:
    membership = membership_for(user)
    if membership:
        if membership.is_owner:
            raise ValidationError("You already own a CREWDER!")
        raise ValidationError("You are already a member of a CREWDER")
    assert_cooldown(user)


def assert_cooldown(user) -> None:
    record = CrewderCooldown.objects.filter(user=user).first()
    if record is None:
        return
    remaining = record.last_change_at + COOLDOWN - timezone.now()
    if remaining.total_seconds() > 0:
        minutes = max(1, int(remaining.total_seconds() // 60) + 1)
        raise Conflict(
            f"Please wait {minutes} more minute{'s' if minutes != 1 else ''} before changing your CREWDER.",
            code="crewder_cooldown",
        )


def touch(user) -> None:
    record, _ = CrewderCooldown.objects.get_or_create(user=user)
    record.last_change_at = timezone.now()
    record.save(update_fields=["last_change_at"])


def completed_event_count(user) -> int:
    """Completed events this member hosted or attended."""
    return (
        Plan.objects.filter(status=PlanStatus.COMPLETED)
        .filter(Q(host=user) | Q(members__user=user, members__status=MemberStatus.JOINED))
        .distinct()
        .count()
    )
