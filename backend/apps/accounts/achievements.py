"""Computed achievement definitions and progress for a Friender account.

Achievements are derived from existing activity (messages, host-confirmed
events, likes and profile views) instead of being stored, so old accounts get
their history immediately and counts never drift.
"""
from django.db.models import Q

from apps.chat.models import DirectMessage, PlanMessage
from apps.plans.models import MemberRole, MemberStatus, Plan, PlanMember, PlanStatus

from apps.crewder.models import CrewderMember

from .models import ProfileLike, ProfileView

# Each category owns one live counter. Milestones are (target, name, how-to).
ACHIEVEMENT_CATEGORIES = (
    {
        "id": "messages",
        "label": "Messages sent",
        "description": "Every message you send, in a plan's group chat or a private chat, counts.",
        "stat": "messagesSent",
        "milestones": (
            (5, "Icebreaker", "Send 5 messages in group chats or private chats."),
            (250, "Chatterbox", "Send 250 messages in group chats or private chats."),
            (1000, "Conversation Starter", "Send 1,000 messages in group chats or private chats."),
            (10000, "Chat Captain", "Send 10,000 messages in group chats or private chats."),
            (100000, "Chat Legend", "Send 100,000 messages in group chats or private chats."),
        ),
    },
    {
        "id": "crewder",
        "label": "CREWDER",
        "description": "Crews you have joined or created.",
        "stat": "crewderJoined",
        "milestones": (
            (1, "First Crew", "Join or create your first CREWDER."),
            (5, "Crew Regular", "Join or create 5 CREWDERs over time."),
            (25, "Crew Connector", "Join or create 25 CREWDERs over time."),
            (100, "Community Builder", "Join or create 100 CREWDERs over time."),
            (250, "Crew Legend", "Join or create 250 CREWDERs over time."),
        ),
    },
    {
        "id": "hosted",
        "label": "Events hosted",
        "description": "Plans you hosted and confirmed as completed.",
        "stat": "eventsHosted",
        "milestones": (
            (1, "First Host", "Host 1 event and see it through to completion."),
            (5, "Event Starter", "Host 5 events and see them through to completion."),
            (25, "Community Host", "Host 25 events and see them through to completion."),
            (100, "City Curator", "Host 100 events and see them through to completion."),
            (250, "Legendary Host", "Host 250 events and see them through to completion."),
        ),
    },
    {
        "id": "joined",
        "label": "Events joined",
        "description": "Completed events you joined and stayed for to the end.",
        "stat": "eventsJoined",
        "milestones": (
            (1, "First Step", "Join 1 event and stay through to the end."),
            (5, "Regular", "Join and complete 5 events."),
            (25, "Adventurer", "Join and complete 25 events."),
            (100, "Explorer", "Join and complete 100 events."),
            (250, "Life of the Party", "Join and complete 250 events."),
        ),
    },
    {
        "id": "likes",
        "label": "Profile likes",
        "description": "Other members liking your profile.",
        "stat": "likesReceived",
        "milestones": (
            (10, "Well Liked", "Receive 10 likes from other members."),
            (50, "Crowd Favourite", "Receive 50 likes from other members."),
            (250, "People's Choice", "Receive 250 likes from other members."),
            (1000, "Local Celebrity", "Receive 1,000 likes from other members."),
            (5000, "Friender Icon", "Receive 5,000 likes from other members."),
        ),
    },
    {
        "id": "views",
        "label": "Profile views",
        "description": "Different members opening your public profile.",
        "stat": "profileViews",
        "milestones": (
            (100, "Spotted", "Have 100 different members view your profile."),
            (1000, "In Demand", "Have 1,000 different members view your profile."),
            (5000, "Headliner", "Have 5,000 different members view your profile."),
            (10000, "Trending", "Have 10,000 different members view your profile."),
            (25000, "Famous", "Have 25,000 different members view your profile."),
        ),
    },
)


def user_stats(user) -> dict:
    """Live counters behind the five achievement categories.

    Events only count once the host has confirmed them as completed, so the
    numbers match what actually happened.
    """
    hosted = Plan.objects.filter(host=user, status=PlanStatus.COMPLETED).count()

    joined = PlanMember.objects.filter(
        user=user,
        role=MemberRole.MEMBER,
        status=MemberStatus.JOINED,
        plan__status=PlanStatus.COMPLETED,
    ).count()

    return {
        "messagesSent": (
            PlanMessage.objects.filter(author=user).count()
            + DirectMessage.objects.filter(author=user).count()
        ),
        "crewderJoined": CrewderMember.objects.filter(user=user).count(),
        "eventsHosted": hosted,
        "eventsJoined": joined,
        "likesReceived": ProfileLike.objects.filter(profile=user).count(),
        "profileViews": ProfileView.objects.filter(profile=user).count(),
    }


def achievements_for(user) -> dict:
    """All achievements, locked and unlocked, with live progress."""
    stats = user_stats(user)
    categories = []

    for category in ACHIEVEMENT_CATEGORIES:
        current = stats[category["stat"]]
        milestones = category["milestones"]
        achievements = []
        unlocked_count = 0

        for tier, (target, name, description) in enumerate(milestones, start=1):
            unlocked = current >= target
            if unlocked:
                unlocked_count += 1
            achievements.append(
                {
                    "id": f"{category['id']}-{target}",
                    "name": name,
                    "description": description,
                    "target": target,
                    "current": current,
                    "unlocked": unlocked,
                    "tier": tier,
                }
            )

        next_target = next(
            (target for target, _, _ in milestones if current < target),
            None,
        )
        categories.append(
            {
                "id": category["id"],
                "label": category["label"],
                "description": category["description"],
                "current": current,
                "nextTarget": next_target,
                "unlockedCount": unlocked_count,
                "achievements": achievements,
            }
        )

    return {"stats": stats, "categories": categories}
