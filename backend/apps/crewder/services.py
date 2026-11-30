"""Payload helpers shared by CREWDER REST views and Channels consumers."""
from django.db.models import Sum
from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.utils import timezone

from apps.accounts.serializers import UserSummarySerializer

from .rules import active_invites
from .models import (
    Crewder,
    CrewderInvite,
    CrewderMember,
    CrewderMessage,
    CrewderRead,
)

MAX_CREWDER_DESCRIPTION = 160
MAX_CREWDER_NAME = 32
MAX_CREWDER_MESSAGE = 1000


def user_summary(user) -> dict:
    return UserSummarySerializer(user).data


def crewder_stats(crewder: Crewder) -> dict:
    aggregate = crewder.members.aggregate(total=Sum("rank_points"))
    return {
        "memberCount": crewder.members.count(),
        "rankPoints": aggregate["total"] or 0,
    }


def crewder_payload(crewder: Crewder, viewer) -> dict:
    stats = crewder_stats(crewder)
    membership = crewder.members.filter(user=viewer).first()
    invite = active_invites(viewer).filter(crewder=crewder).first()
    return {
        "id": str(crewder.id),
        "name": crewder.name,
        "description": crewder.description,
        "maxMembers": crewder.max_members,
        "visibility": crewder.visibility,
        "badge": crewder.badge,
        "owner": user_summary(crewder.owner),
        "createdAt": crewder.created_at.isoformat(),
        **stats,
        "isFull": stats["memberCount"] >= crewder.max_members,
        "isMember": membership is not None,
        "canManage": crewder.owner_id == viewer.id,
        "canJoin": (
            membership is None
            and stats["memberCount"] < crewder.max_members
            and (crewder.visibility == "open" or invite is not None)
        ),
        "hasInvite": invite is not None,
        "myRankPoints": membership.rank_points if membership else 0,
    }


def crewder_detail_payload(crewder: Crewder, viewer) -> dict:
    payload = crewder_payload(crewder, viewer)
    payload["members"] = [
        {
            **user_summary(row.user),
            "isOwner": row.is_owner,
            "rankPoints": row.rank_points,
            "joinedAt": row.joined_at.isoformat(),
        }
        for row in crewder.members.select_related("user").order_by(
            "-is_owner", "-rank_points", "joined_at"
        )
    ]
    if crewder.owner_id == viewer.id:
        payload["invites"] = [
            {
                "id": str(row.id),
                "user": user_summary(row.invitee),
                "status": row.status,
                "createdAt": row.created_at.isoformat(),
            }
            for row in crewder.invites.select_related("invitee").order_by("-created_at")
        ]
    else:
        payload["invites"] = []
    return payload


def invite_payload(invite: CrewderInvite) -> dict:
    return {
        "id": str(invite.id),
        "crewderId": str(invite.crewder_id),
        "crewderName": invite.crewder.name,
        "badge": invite.crewder.badge,
        "memberCount": invite.crewder.members.count(),
        "inviter": user_summary(invite.inviter),
        "expiresAt": invite.expires_at.isoformat() if invite.expires_at else None,
        "createdAt": invite.created_at.isoformat(),
    }


def crewder_message_payload(message: CrewderMessage) -> dict:
    return {
        "id": str(message.id),
        "crewderId": str(message.crewder_id),
        "authorId": str(message.author_id),
        "author": user_summary(message.author),
        "body": message.body,
        "createdAt": message.created_at.isoformat(),
    }


def crewder_group_name(crewder_id) -> str:
    return f"crewder_{crewder_id}"


def crewder_snapshot(crewder: Crewder) -> dict:
    return {
        "id": str(crewder.id),
        "name": crewder.name,
        "badge": crewder.badge,
        "visibility": crewder.visibility,
        "memberCount": crewder.members.count(),
        "maxMembers": crewder.max_members,
        "owner": user_summary(crewder.owner),
    }


def notify_user(user_id, payload: dict) -> None:
    """Push a CREWDER notification to the shared inbox socket."""
    channel_layer = get_channel_layer()
    if channel_layer is None:
        return
    async_to_sync(channel_layer.group_send)(
        f"inbox_{user_id}", {"type": "crewder.notification", "payload": payload}
    )


def mark_crewder_read(crewder: Crewder, user) -> None:
    CrewderRead.objects.update_or_create(
        crewder=crewder, user=user, defaults={"last_read_at": timezone.now()}
    )


def unread_crewder_count(user) -> int:
    """Unread crew chat messages plus live invitations."""
    total = CrewderInvite.objects.filter(
        invitee=user, status="pending", expires_at__gt=timezone.now()
    ).count()
    memberships = CrewderMember.objects.filter(user=user).select_related("crewder")
    for membership in memberships:
        read = CrewderRead.objects.filter(
            crewder=membership.crewder, user=user
        ).values_list("last_read_at", flat=True).first()
        rows = membership.crewder.messages.exclude(author=user)
        if read is not None:
            rows = rows.filter(created_at__gt=read)
        else:
            rows = rows.filter(created_at__gt=membership.joined_at)
        total += rows.count()
    return total


def is_member(crewder: Crewder, viewer) -> bool:
    return CrewderMember.objects.filter(crewder=crewder, user=viewer).exists()
