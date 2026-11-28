"""People a member shared a completed event with."""
from django.db.models import Q

from apps.plans.models import MemberStatus, Plan, PlanMember, PlanStatus

from .avatars import avatar_url
from .models import ProfileLike, User


def people_met(user) -> list[dict]:
    """Everyone who was at the same confirmed event, most shared first.

    Only host-confirmed completed plans count, so cancelled or still-pending
    events never put strangers on someone's profile. The host of a plan the
    member joined counts too, and members of a plan the member hosted count.
    """
    completed_ids = list(
        Plan.objects.filter(status=PlanStatus.COMPLETED)
        .filter(
            Q(host=user)
            | Q(members__user=user, members__status=MemberStatus.JOINED)
        )
        .values_list("id", flat=True)
    )
    if not completed_ids:
        return []

    plans = {
        row["id"]: row
        for row in Plan.objects.filter(id__in=completed_ids).values(
            "id", "host_id", "starts_at"
        )
    }

    shared: dict = {}
    last_seen: dict = {}

    def note(plan_id, person_id) -> None:
        if person_id == user.id:
            return
        shared.setdefault(person_id, set()).add(plan_id)
        starts_at = plans[plan_id]["starts_at"]
        if person_id not in last_seen or starts_at > last_seen[person_id]:
            last_seen[person_id] = starts_at

    for row in PlanMember.objects.filter(
        plan_id__in=completed_ids,
        status=MemberStatus.JOINED,
    ).values("plan_id", "user_id"):
        note(row["plan_id"], row["user_id"])

    for plan_id, plan in plans.items():
        note(plan_id, plan["host_id"])

    if not shared:
        return []

    people = User.objects.in_bulk(list(shared.keys()))
    liked = set(
        ProfileLike.objects.filter(
            liker=user,
            profile_id__in=shared.keys(),
        ).values_list("profile_id", flat=True)
    )

    ordered = sorted(
        shared.keys(),
        key=lambda person_id: (
            -len(shared[person_id]),
            -last_seen[person_id].timestamp(),
        ),
    )

    rows = []
    for person_id in ordered:
        person = people.get(person_id)
        if person is None or not person.is_active:
            continue
        rows.append(
            {
                "id": str(person.id),
                "handle": person.handle,
                "displayName": person.display_name,
                "avatarEmoji": person.avatar_emoji,
                "avatarColor": person.avatar_color,
                "avatarUrl": avatar_url(person),
                "sharedEvents": len(shared[person_id]),
                "lastSharedAt": last_seen[person_id].isoformat(),
                "likedByMe": person.id in liked,
            }
        )
    return rows
