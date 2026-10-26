from django.urls import path

from .views import PlanMessagesView

urlpatterns = [
    path(
        "plans/<uuid:plan_id>/messages/",
        PlanMessagesView.as_view(),
        name="plan-messages",
    ),
]
