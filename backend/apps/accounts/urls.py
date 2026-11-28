from django.urls import path
from rest_framework_simplejwt.views import TokenRefreshView

from .views import (
    AchievementsView,
    AvatarUploadView,
    FriendListView,
    FriendRequestDecisionView,
    FriendRequestListView,
    FriendRequestView,
    LoginView,
    LogoutView,
    MeView,
    PeopleMetView,
    RegisterView,
    UserDetailView,
    UserLikeView,
)

urlpatterns = [
    path("auth/register/", RegisterView.as_view(), name="auth-register"),
    path("auth/login/", LoginView.as_view(), name="auth-login"),
    path("auth/refresh/", TokenRefreshView.as_view(), name="auth-refresh"),
    path("auth/logout/", LogoutView.as_view(), name="auth-logout"),
    path("me/", MeView.as_view(), name="me"),
    path("me/avatar/", AvatarUploadView.as_view(), name="me-avatar"),
    path("me/achievements/", AchievementsView.as_view(), name="my-achievements"),
    path("me/people/", PeopleMetView.as_view(), name="my-people"),
    path("me/friends/", FriendListView.as_view(), name="my-friends"),
    path("me/friend-requests/", FriendRequestListView.as_view(), name="my-friend-requests"),
    path(
        "friend-requests/<uuid:request_id>/",
        FriendRequestDecisionView.as_view(),
        name="friend-request-decision",
    ),
    path("users/<uuid:user_id>/", UserDetailView.as_view(), name="user-detail"),
    path("users/<uuid:user_id>/like/", UserLikeView.as_view(), name="user-like"),
    path(
        "users/<uuid:user_id>/friend-request/",
        FriendRequestView.as_view(),
        name="user-friend-request",
    ),
]
