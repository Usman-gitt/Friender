from django.urls import re_path

from .consumers import PlanChatConsumer

websocket_urlpatterns = [
    re_path(
        r"^ws/plans/(?P<plan_id>[0-9a-fA-F-]{36})/$",
        PlanChatConsumer.as_asgi(),
    ),
]
