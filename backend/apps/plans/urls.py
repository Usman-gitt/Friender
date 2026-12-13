from django.urls import path

from .views import (
    MyPlansView,
    NearbyPlansView,
    PlanCitiesView,
    PlanDetailView,
    PlanJoinView,
    PlanListCreateView,
    PlanOutcomeView,
    PlanPhotoDetailView,
    PlanPhotoView,
    PlanPromptView,
    PlanRequestDecisionView,
)

urlpatterns = [
    path("plans/nearby/", NearbyPlansView.as_view(), name="plan-nearby"),
    path("plans/cities/", PlanCitiesView.as_view(), name="plan-cities"),
    path("plans/", PlanListCreateView.as_view(), name="plan-list-create"),
    path("plans/<uuid:pk>/", PlanDetailView.as_view(), name="plan-detail"),
    path("plans/<uuid:pk>/photos/", PlanPhotoView.as_view(), name="plan-photos"),
    path(
        "plans/<uuid:pk>/photos/<uuid:photo_id>/",
        PlanPhotoDetailView.as_view(),
        name="plan-photo-detail",
    ),
    path("plans/<uuid:pk>/join/", PlanJoinView.as_view(), name="plan-join"),
    path("plans/<uuid:pk>/outcome/", PlanOutcomeView.as_view(), name="plan-outcome"),
    path(
        "plans/<uuid:pk>/requests/<uuid:user_id>/",
        PlanRequestDecisionView.as_view(),
        name="plan-request-decision",
    ),
    path("me/plans/", MyPlansView.as_view(), name="my-plans"),
    path("me/plans/prompt/", PlanPromptView.as_view(), name="my-plans-prompt"),
]
