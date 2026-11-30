"""Rank points earned when a member completes an event."""
from django.db.models import F

from apps.plans.models import MemberStatus, PlanMember

from .models import CrewderMember

POINTS_PER_COMPLETED_EVENT = 250


def award_completed_event(plan) -> int:
    """Give every participant's CREWDER +250 points. Returns rows updated."""
    participant_ids = {plan.host_id}
    participant_ids.update(
        PlanMember.objects.filter(
            plan=plan, status=MemberStatus.JOINED
        ).values_list("user_id", flat=True)
    )
    return CrewderMember.objects.filter(user_id__in=participant_ids).update(
        rank_points=F("rank_points") + POINTS_PER_COMPLETED_EVENT
    )
