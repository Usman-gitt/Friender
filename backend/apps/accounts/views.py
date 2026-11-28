from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken

from apps.accounts.achievements import achievements_for
from friender.exceptions import Conflict

from .avatars import AVATAR_EXTENSIONS, AVATAR_MIME_TYPES, MAX_AVATAR_BYTES
from .friends import friendship_between, friendship_state
from .models import (
    Friendship,
    FriendshipStatus,
    ProfileLike,
    ProfileView,
    User,
)
from .people import people_met
from .serializers import (
    LoginSerializer,
    MeUpdateSerializer,
    PublicUserSerializer,
    RegisterSerializer,
    UserSerializer,
    UserSummarySerializer,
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


class AvatarUploadView(APIView):
    """POST/DELETE /api/me/avatar/ — upload or clear the member's own photo."""

    parser_classes = (MultiPartParser, FormParser)

    def post(self, request):
        upload = request.FILES.get("avatar")
        if upload is None:
            raise ValidationError({"avatar": "Choose an image to upload."})

        extension = f".{upload.name.rsplit('.', 1)[-1].lower()}" if "." in upload.name else ""
        if extension not in AVATAR_EXTENSIONS:
            raise ValidationError(
                {"avatar": "Use a JPG, PNG, GIF or WebP image."}
            )
        if (upload.content_type or "").lower() not in AVATAR_MIME_TYPES:
            raise ValidationError({"avatar": "That file is not an image."})
        if upload.size > MAX_AVATAR_BYTES:
            raise ValidationError({"avatar": "Profile photos must be 5 MB or smaller."})

        previous = request.user.avatar
        request.user.avatar = upload
        request.user.save(update_fields=["avatar", "updated_at"])
        if previous and previous.name != request.user.avatar.name:
            previous.delete(save=False)

        return Response(
            UserSerializer(request.user, context={"request": request}).data
        )

    def delete(self, request):
        existing = request.user.avatar
        if existing:
            existing.delete(save=False)
            request.user.avatar = None
            request.user.save(update_fields=["avatar", "updated_at"])
        return Response(
            UserSerializer(request.user, context={"request": request}).data
        )


class FriendRequestView(APIView):
    """POST/DELETE /api/users/<uuid>/friend-request/ — ask, accept or remove."""

    def post(self, request, user_id):
        target = get_object_or_404(User, pk=user_id, is_active=True)
        if target.id == request.user.id:
            raise ValidationError({"detail": "You cannot add yourself as a friend."})

        row = friendship_between(request.user, target)
        if row is not None and row.status == FriendshipStatus.ACCEPTED:
            return Response({"state": "friends", "requestId": str(row.id)})

        if row is not None and row.status == FriendshipStatus.PENDING:
            if row.addressee_id == request.user.id:
                # Both people asked for the same thing: accept on their behalf.
                row.status = FriendshipStatus.ACCEPTED
                row.responded_at = timezone.now()
                row.save(update_fields=["status", "responded_at"])
                return Response({"state": "friends", "requestId": str(row.id)})
            return Response({"state": "outgoing", "requestId": str(row.id)})

        if row is not None:
            # A declined request can be retried; reuse the row.
            row.requester = request.user
            row.addressee = target
            row.status = FriendshipStatus.PENDING
            row.responded_at = None
            row.save(update_fields=["requester", "addressee", "status", "responded_at"])
        else:
            row = Friendship.objects.create(requester=request.user, addressee=target)

        return Response(
            {"state": "outgoing", "requestId": str(row.id)},
            status=status.HTTP_201_CREATED,
        )

    def delete(self, request, user_id):
        target = get_object_or_404(User, pk=user_id, is_active=True)
        row = friendship_between(request.user, target)
        if row is not None:
            row.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class FriendRequestDecisionView(APIView):
    """POST /api/friend-requests/<uuid>/ — accept or decline an incoming ask."""

    def post(self, request, request_id):
        row = get_object_or_404(Friendship, pk=request_id)
        if row.addressee_id != request.user.id:
            raise PermissionDenied(
                "This friend request is not addressed to you",
                code="not_request_recipient",
            )
        if row.status != FriendshipStatus.PENDING:
            raise Conflict(
                "This friend request is no longer pending",
                code="request_not_pending",
            )

        action = request.data.get("action")
        if action not in {"accept", "decline"}:
            raise ValidationError({"action": "action must be 'accept' or 'decline'."})

        row.status = (
            FriendshipStatus.ACCEPTED if action == "accept" else FriendshipStatus.DECLINED
        )
        row.responded_at = timezone.now()
        row.save(update_fields=["status", "responded_at"])

        return Response(
            {
                "decision": "accepted" if action == "accept" else "declined",
                "requestId": str(row.id),
                "user": UserSummarySerializer(row.requester).data,
            }
        )


class FriendListView(APIView):
    """GET /api/me/friends/ — accepted friends, alphabetical."""

    def get(self, request):
        rows = (
            Friendship.objects.filter(status=FriendshipStatus.ACCEPTED)
            .filter(Q(requester=request.user) | Q(addressee=request.user))
            .select_related("requester", "addressee")
        )
        friends = []
        for row in rows:
            other = row.addressee if row.requester_id == request.user.id else row.requester
            if not other.is_active:
                continue
            friends.append(
                {
                    **UserSummarySerializer(other).data,
                    "friendsSince": (row.responded_at or row.created_at).isoformat(),
                }
            )
        friends.sort(key=lambda friend: friend["displayName"].lower())
        return Response({"friends": friends})


class FriendRequestListView(APIView):
    """GET /api/me/friend-requests/ — incoming and outgoing pending asks."""

    def get(self, request):
        incoming = (
            Friendship.objects.filter(
                addressee=request.user,
                status=FriendshipStatus.PENDING,
            )
            .select_related("requester")
            .order_by("-created_at")
        )
        outgoing = (
            Friendship.objects.filter(
                requester=request.user,
                status=FriendshipStatus.PENDING,
            )
            .select_related("addressee")
            .order_by("-created_at")
        )

        def row_payload(row, person):
            return {
                "id": str(row.id),
                "user": UserSummarySerializer(person).data,
                "createdAt": row.created_at.isoformat(),
            }

        return Response(
            {
                "incoming": [
                    row_payload(row, row.requester) for row in incoming
                ],
                "outgoing": [
                    row_payload(row, row.addressee) for row in outgoing
                ],
            }
        )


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
