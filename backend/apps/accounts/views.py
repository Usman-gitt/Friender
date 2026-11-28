from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken

from .achievements import achievements_for
from .models import ProfileLike, ProfileView, User
from .people import people_met
from .serializers import (
    LoginSerializer,
    MeUpdateSerializer,
    PublicUserSerializer,
    RegisterSerializer,
    UserSerializer,
)


def _token_pair(user) -> dict[str, str]:
    refresh = RefreshToken.for_user(user)
    return {"access": str(refresh.access_token), "refresh": str(refresh)}


class RegisterView(APIView):
    """POST /api/auth/register/ — create the account and return JWTs."""

    permission_classes = [AllowAny]

    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        return Response(
            {"user": UserSerializer(user).data, **_token_pair(user)},
            status=status.HTTP_201_CREATED,
        )


class LoginView(APIView):
    """POST /api/auth/login/ — email or @handle plus password."""

    permission_classes = [AllowAny]

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data["user"]
        return Response({"user": UserSerializer(user).data, **_token_pair(user)})


class LogoutView(APIView):
    """POST /api/auth/logout/ — blacklist the supplied refresh token."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        token = request.data.get("refresh")
        if not token:
            return Response(
                {"error": {"code": "refresh_required", "message": "A refresh token is required."}},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            RefreshToken(token).blacklist()
        except TokenError:
            return Response(
                {"error": {"code": "invalid_token", "message": "This refresh token is invalid."}},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response(status=status.HTTP_204_NO_CONTENT)


class MeView(APIView):
    """GET / PATCH /api/me/ — the authenticated user's profile."""

    def get(self, request):
        return Response(UserSerializer(request.user).data)

    def patch(self, request):
        serializer = MeUpdateSerializer(request.user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        return Response(UserSerializer(user).data)


class AchievementsView(APIView):
    """GET /api/me/achievements/ — every milestone with live progress."""

    def get(self, request):
        return Response(achievements_for(request.user))


class PeopleMetView(APIView):
    """GET /api/me/people/ — members from your confirmed events."""

    def get(self, request):
        return Response({"people": people_met(request.user)})


class UserDetailView(APIView):
    """GET /api/users/<uuid>/ — public profile card, records a distinct view."""

    def get(self, request, user_id):
        user = get_object_or_404(User, pk=user_id, is_active=True)
        if user.id != request.user.id:
            ProfileView.objects.update_or_create(profile=user, viewer=request.user)
        return Response(PublicUserSerializer(user, context={"request": request}).data)


class UserLikeView(APIView):
    """POST /api/users/<uuid>/like/ — toggle a like on someone's profile."""

    def post(self, request, user_id):
        profile = get_object_or_404(User, pk=user_id, is_active=True)
        if profile.id == request.user.id:
            raise ValidationError({"detail": "You cannot like your own profile."})

        like, created = ProfileLike.objects.get_or_create(
            profile=profile,
            liker=request.user,
        )
        if not created:
            like.delete()

        return Response(
            {
                "liked": created,
                "likes": ProfileLike.objects.filter(profile=profile).count(),
            }
        )
