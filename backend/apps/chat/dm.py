"""Private conversations, message payloads and invite validation."""
from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.core.exceptions import ValidationError as DjangoValidationError
from django.utils import timezone

from apps.accounts.avatars import avatar_url
from apps.accounts.friends import are_friends
from apps.crewder.models import Crewder, CrewderInvite, CrewderMember
from apps.crewder.services import crewder_snapshot, notify_user
from apps.plans.models import MemberStatus, Plan, PlanMember, PlanStatus

from .models import (
    ConversationRead,
    DirectConversation,
    DirectMessage,
    DirectMessageKind,
)

MAX_TEXT_LENGTH = 2000
MAX_INVITE_NOTE_LENGTH = 500


class DMError(Exception):
    """A user-facing reason a direct message could not be sent."""

    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code
        self.message = message


def user_group_name(user_id) -> str:
    return f"inbox_{user_id}"


def dm_group_name(conversation_id) -> str:
    return f"dm_{conversation_id}"


def user_summary(user) -> dict:
    return {
        "id": str(user.id),
        "handle": user.handle,
        "displayName": user.display_name,
        "avatarEmoji": user.avatar_emoji,
        "avatarColor": user.avatar_color,
        "avatarUrl": avatar_url(user),
    }


def _joined_count(plan) -> int:
    prefetched = getattr(plan, "_prefetched_objects_cache", {}).get("members")
    if prefetched is not None:
        return sum(1 for member in prefetched if member.status == MemberStatus.JOINED)
    return plan.members.filter(status=MemberStatus.JOINED).count()


def plan_invite_payload(plan) -> dict:
    """A viewer-safe snapshot of the plan; exact coordinates never leave here."""
    return {
        "id": str(plan.id),
        "title": plan.title,
        "categoryId": plan.category_id,
        "city": plan.city,
        "country": plan.country,
        "startsAt": plan.starts_at.isoformat(),
        "durationMin": plan.duration_min,
        "status": plan.status,
        "memberCount": _joined_count(plan),
        "maxPeople": plan.max_people,
        "host": user_summary(plan.host),
    }


def direct_message_payload(message: DirectMessage) -> dict:
    return {
        "id": str(message.id),
        "conversationId": str(message.conversation_id),
        "authorId": str(message.author_id),
        "author": user_summary(message.author),
        "body": message.body,
        "kind": message.kind,
        "plan": plan_invite_payload(message.plan) if message.plan_id else None,
        "crewder": crewder_snapshot(message.crewder) if message.crewder_id else None,
        "createdAt": message.created_at.isoformat(),
    }


def get_conversation_for(user, conversation_id):
    """The conversation if the user is one of its two participants."""
    try:
        conversation = DirectConversation.objects.select_related(
            "user_a", "user_b"
        ).get(pk=conversation_id)
    except (DirectConversation.DoesNotExist, DjangoValidationError, ValueError):
        return None
    return conversation if conversation.includes(user) else None


def get_or_create_conversation(first, second) -> tuple[DirectConversation, bool]:
    """Canonical pair, so both friends always land in the same thread."""
    low, high = sorted((first, second), key=lambda user: str(user.id))
    return DirectConversation.objects.get_or_create(user_a=low, user_b=high)


def conversation_payload(conversation: DirectConversation, viewer) -> dict:
    other = conversation.other_user(viewer)
    last = (
        conversation.messages.select_related("author", "plan__host", "crewder__owner")
        .prefetch_related("plan__members")
        .order_by("-created_at")
        .first()
    )
    read_at = (
        ConversationRead.objects.filter(conversation=conversation, user=viewer)
        .values_list("last_read_at", flat=True)
        .first()
    )
    unread = conversation.messages.exclude(author=viewer)
    if read_at is not None:
        unread = unread.filter(created_at__gt=read_at)

    return {
        "id": str(conversation.id),
        "other": user_summary(other),
        "lastMessage": direct_message_payload(last) if last is not None else None,
        "lastMessageAt": (last.created_at if last is not None else conversation.created_at).isoformat(),
        "unreadCount": unread.count(),
        "canMessage": are_friends(viewer, other),
    }


def mark_conversation_read(conversation: DirectConversation, user) -> None:
    ConversationRead.objects.update_or_create(
        conversation=conversation,
        user=user,
        defaults={"last_read_at": timezone.now()},
    )


def create_direct_message(
    conversation: DirectConversation,
    author,
    *,
    body: str = "",
    plan_id=None,
    crewder_id=None,
) -> DirectMessage:
    """Validate and store a message. Raises DMError with a user-facing reason."""
    other = conversation.other_user(author)
    if not are_friends(author, other):
        raise DMError("not_friends", "You can only message accepted friends.")

    body = (body or "").strip()
    plan = None
    crewder = None

    if plan_id and crewder_id:
        raise DMError("multiple_invites", "Send one invite at a time.")

    if plan_id:
        try:
            plan = Plan.objects.select_related("host").get(pk=plan_id)
        except (Plan.DoesNotExist, DjangoValidationError, ValueError):
            raise DMError("plan_not_found", "That plan no longer exists.")
        if plan.status not in (PlanStatus.OPEN, PlanStatus.FULL):
            raise DMError("plan_not_active", "That plan is no longer active.")
        is_host = plan.host_id == author.id
        is_member = PlanMember.objects.filter(
            plan=plan,
            user=author,
            status=MemberStatus.JOINED,
        ).exists()
        if not (is_host or is_member):
            raise DMError(
                "not_plan_member",
                "You can only invite friends to plans you host or joined.",
            )
        if len(body) > MAX_INVITE_NOTE_LENGTH:
            raise DMError(
                "message_too_long",
                f"Invite notes are limited to {MAX_INVITE_NOTE_LENGTH} characters.",
            )
        kind = DirectMessageKind.INVITE
    elif crewder_id:
        try:
            crewder = Crewder.objects.select_related("owner").get(pk=crewder_id)
        except (Crewder.DoesNotExist, DjangoValidationError, ValueError):
            raise DMError("crewder_not_found", "That CREWDER no longer exists.")
        if crewder.owner_id != author.id:
            raise DMError(
                "not_crewder_owner", "Only the CREWDER owner can send crew invites."
            )
        from apps.crewder.rules import INVITE_TTL

        if CrewderMember.objects.filter(crewder=crewder, user=other).exists():
            raise DMError(
                "already_in_crewder",
                "That friend is already in this CREWDER.",
            )
        if crewder.members.count() >= crewder.max_members:
            raise DMError("crewder_full", "That CREWDER is full.")
        if len(body) > MAX_INVITE_NOTE_LENGTH:
            raise DMError(
                "message_too_long",
                f"Invite notes are limited to {MAX_INVITE_NOTE_LENGTH} characters.",
            )
        kind = DirectMessageKind.CREWDER
        CrewderInvite.objects.update_or_create(
            crewder=crewder,
            invitee=other,
            defaults={
                "inviter": author,
                "status": "pending",
                "expires_at": timezone.now() + INVITE_TTL,
            },
        )
        notify_user(
            other.id,
            {
                "kind": "invite",
                "crewderId": str(crewder.id),
                "invite": crewder_snapshot(crewder),
            },
        )
    else:
        if not body:
            raise DMError("empty_message", "Message cannot be empty.")
        if len(body) > MAX_TEXT_LENGTH:
            raise DMError(
                "message_too_long",
                f"Messages are limited to {MAX_TEXT_LENGTH} characters.",
            )
        kind = DirectMessageKind.TEXT

    message = DirectMessage.objects.create(
        conversation=conversation,
        author=author,
        body=body,
        kind=kind,
        plan=plan,
        crewder=crewder,
    )
    DirectConversation.objects.filter(pk=conversation.pk).update(updated_at=timezone.now())
    return (
        DirectMessage.objects.select_related(
            "author", "plan__host", "crewder__owner"
        )
        .prefetch_related("plan__members")
        .get(pk=message.pk)
    )


def broadcast_direct_message(message: DirectMessage) -> dict:
    """Send a saved message to the thread room and both friends' inboxes."""
    payload = direct_message_payload(message)
    channel_layer = get_channel_layer()
    if channel_layer is None:
        return payload

    conversation = message.conversation
    async_to_sync(channel_layer.group_send)(
        dm_group_name(conversation.id),
        {"type": "dm.message", "message": payload},
    )
    for user_id in {conversation.user_a_id, conversation.user_b_id}:
        async_to_sync(channel_layer.group_send)(
            user_group_name(user_id),
            {"type": "dm.message", "message": payload},
        )
    return payload
