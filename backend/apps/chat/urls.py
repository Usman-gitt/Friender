from django.urls import path

from .views import (
    ConversationListView,
    ConversationMessagesView,
    ConversationReadView,
    PlanMessagesView,
)

urlpatterns = [
    path(
        "plans/<uuid:plan_id>/messages/",
        PlanMessagesView.as_view(),
        name="plan-messages",
    ),
    path(
        "me/conversations/",
        ConversationListView.as_view(),
        name="my-conversations",
    ),
    path(
        "conversations/<uuid:conversation_id>/messages/",
        ConversationMessagesView.as_view(),
        name="conversation-messages",
    ),
    path(
        "conversations/<uuid:conversation_id>/read/",
        ConversationReadView.as_view(),
        name="conversation-read",
    ),
]
