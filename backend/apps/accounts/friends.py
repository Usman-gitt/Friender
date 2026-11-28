"""Friend graph helpers shared by profiles, messaging and invites."""
from django.db.models import Q

from .models import Friendship, FriendshipStatus


def friendship_between(first, second) -> Friendship | None:
    """The single request/friendship row between two people, either direction."""
    return (
        Friendship.objects.filter(
            Q(requester=first, addressee=second)
            | Q(requester=second, addressee=first)
        )
        .select_related("requester", "addressee")
        .first()
    )


def are_friends(first, second) -> bool:
    if first is None or second is None or first.id == second.id:
        return False
    return Friendship.objects.filter(
        Q(requester=first, addressee=second)
        | Q(requester=second, addressee=first),
        status=FriendshipStatus.ACCEPTED,
    ).exists()


def friend_ids(user) -> set:
    rows = Friendship.objects.filter(status=FriendshipStatus.ACCEPTED).filter(
        Q(requester=user) | Q(addressee=user)
    )
    ids = set()
    for row in rows.values_list("requester_id", "addressee_id"):
        requester_id, addressee_id = row
        ids.add(addressee_id if requester_id == user.id else requester_id)
    return ids


def friendship_state(viewer, other) -> str:
    """`self`, `none`, `outgoing`, `incoming` or `friends`."""
    if viewer is None or other is None:
        return "none"
    if viewer.id == other.id:
        return "self"
    row = friendship_between(viewer, other)
    if row is None or row.status == FriendshipStatus.DECLINED:
        return "none"
    if row.status == FriendshipStatus.ACCEPTED:
        return "friends"
    return "outgoing" if row.requester_id == viewer.id else "incoming"


def pending_request(viewer, other) -> Friendship | None:
    """The pending request between two people, if there is one."""
    row = friendship_between(viewer, other)
    if row is not None and row.status == FriendshipStatus.PENDING:
        return row
    return None
