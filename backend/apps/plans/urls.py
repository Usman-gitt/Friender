from django.urls import path

from .views import (
    MyPlansView,
    NearbyPlansView,
    PlanDetailView,
    PlanJoinView,
    PlanListCreateView,
)

urlpatterns = [
    path("plans/nearby/", NearbyPlansView.as_view(), name="plan-nearby"),
    path("plans/", PlanListCreateView.as_view(), name="plan-list-create"),
    path("plans/<uuid:pk>/", PlanDetailView.as_view(), name="plan-detail"),
    path("plans/<uuid:pk>/join/", PlanJoinView.as_view(), name="plan-join"),
    path("me/plans/", MyPlansView.as_view(), name="my-plans"),
]
