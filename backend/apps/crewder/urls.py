from django.urls import path

from .views import (
    CrewderDetailView,
    CrewderInviteDecisionView,
    CrewderInviteListView,
    CrewderInviteView,
    CrewderJoinView,
    CrewderKickView,
    CrewderListView,
    CrewderMessagesView,
    CrewderNotificationView,
    CrewderRankingView,
    CrewderSuggestionDismissView,
    CrewderSuggestionView,
)

urlpatterns = [
    path("crewders/", CrewderListView.as_view(), name="crewder-list"),
    path("crewders/<uuid:crewder_id>/", CrewderDetailView.as_view(), name="crewder-detail"),
    path(
        "crewders/<uuid:crewder_id>/join/",
        CrewderJoinView.as_view(),
        name="crewder-join",
    ),
    path(
        "crewders/<uuid:crewder_id>/invite/",
        CrewderInviteView.as_view(),
        name="crewder-invite",
    ),
    path(
        "crewders/<uuid:crewder_id>/invites/<uuid:invite_id>/",
        CrewderInviteDecisionView.as_view(),
        name="crewder-invite-decision",
    ),
    path(
        "crewders/<uuid:crewder_id>/members/<uuid:user_id>/",
        CrewderKickView.as_view(),
        name="crewder-kick",
    ),
    path(
        "crewders/<uuid:crewder_id>/messages/",
        CrewderMessagesView.as_view(),
        name="crewder-messages",
    ),
    path(
        "me/crewder-invites/",
        CrewderInviteListView.as_view(),
        name="my-crewder-invites",
    ),
    path(
        "me/crewder-notifications/",
        CrewderNotificationView.as_view(),
        name="my-crewder-notifications",
    ),
    path(
        "crewder-suggestions/",
        CrewderSuggestionView.as_view(),
        name="crewder-suggestions",
    ),
    path(
        "crewder-suggestions/<uuid:plan_id>/dismiss/",
        CrewderSuggestionDismissView.as_view(),
        name="crewder-suggestion-dismiss",
    ),
    path(
        "rankings/crewders/",
        CrewderRankingView.as_view(),
        name="crewder-rankings",
    ),
]
