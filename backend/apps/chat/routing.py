from django.urls import re_path

from .consumers import (
    CrewderChatConsumer,
    DirectChatConsumer,
    InboxConsumer,
    PlanChatConsumer,
)

websocket_urlpatterns = [
    re_path(
        r"^ws/plans/(?P<plan_id>[0-9a-fA-F-]{36})/$",
        PlanChatConsumer.as_asgi(),
    ),
    re_path(
        r"^ws/dm/(?P<conversation_id>[0-9a-fA-F-]{36})/$",
        DirectChatConsumer.as_asgi(),
    ),
    re_path(r"^ws/inbox/$", InboxConsumer.as_asgi()),
    re_path(
        r"^ws/crewder/(?P<crewder_id>[0-9a-fA-F-]{36})/$",
        CrewderChatConsumer.as_asgi(),
    ),
]
