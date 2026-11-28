import uuid

from apps.accounts.avatars import avatar_url

from .models import PlanMessage


def plan_group_name(plan_id) -> str:
    """Canonical group name so every case/spelling of a UUID shares a room."""
    try:
        plan_id = uuid.UUID(str(plan_id))
    except (TypeError, ValueError):
        pass
    return f"plan_{plan_id}"


def message_payload(message: PlanMessage) -> dict:
    return {
        "id": str(message.id),
        "planId": str(message.plan_id),
        "authorId": str(message.author_id),
        "body": message.body,
        "createdAt": message.created_at.isoformat(),
        "author": {
            "id": str(message.author_id),
            "handle": message.author.handle,
            "displayName": message.author.display_name,
            "avatarEmoji": message.author.avatar_emoji,
            "avatarColor": message.author.avatar_color,
            "avatarUrl": avatar_url(message.author),
        },
    }
