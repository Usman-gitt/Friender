"""REST endpoints for CREWDER groups, chat, invites and rankings."""
from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.db.models import Count, F, Q, Sum
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.exceptions import NotFound, PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import User
from apps.plans.models import MemberStatus, Plan, PlanStatus
from friender.exceptions import Conflict

from .models import (
    Crewder,
    CrewderBadge,
    CrewderInvite,
    CrewderMember,
    CrewderMessage,
    CrewderPromptDismissal,
    CrewderVisibility,
)
from .ranks import award_completed_event
from .rules import (
    INVITE_TTL,
    active_invites,
    assert_can_create,
    assert_can_join,
    clear_pending_invites,
    completed_event_count,
    membership_for,
    touch,
)
from .services import (
    MAX_CREWDER_DESCRIPTION,
    MAX_CREWDER_MESSAGE,
    MAX_CREWDER_NAME,
    crewder_detail_payload,
    crewder_group_name,
    crewder_message_payload,
    crewder_payload,
    crewder_snapshot,
    invite_payload,
    is_member,
    mark_crewder_read,
    notify_user,
    unread_crewder_count,
)


def _get_crewder(crewder_id) -> Crewder:
    try:
        return Crewder.objects.get(pk=crewder_id)
    except (Crewder.DoesNotExist, DjangoValidationError, ValueError):
        raise NotFound("CREWDER not found", code="crewder_not_found")


def _assert_owner(crewder: Crewder, user) -> None:
    if crewder.owner_id != user.id:
        raise PermissionDenied(
            "Only the CREWDER owner can do this", code="not_crewder_owner"
        )


def _assert_member(crewder: Crewder, user) -> None:
    if not is_member(crewder, user):
        raise PermissionDenied(
            "Join this CREWDER first", code="not_crewder_member"
        )


def _validate_text(value, field: str, max_length: int, allow_blank: bool) -> str:
    if value is None:
        raise ValidationError({field: "This field is required."})
    value = str(value).strip()
    if not value and not allow_blank:
        raise ValidationError({field: "This field cannot be empty."})
    if len(value) > max_length:
        raise ValidationError({field: f"Keep this under {max_length} characters."})
    return value


class CrewderListView(APIView):
    """GET/POST /api/crewders/ — browse or create a CREWDER."""

    def get(self, request):
        visibility = request.query_params.get("visibility", "all")
        scope = request.query_params.get("scope", "all")

        rows = Crewder.objects.select_related("owner").prefetch_related(
            "members__user", "invites__invitee"
        )
        if visibility in ("open", "invite"):
            rows = rows.filter(visibility=visibility)
        elif visibility != "all":
            raise ValidationError(
                {"visibility": "Use 'open', 'invite' or 'all'."}
            )

        if scope == "mine":
            rows = rows.filter(members__user=request.user).distinct()
        elif scope == "invites":
            rows = rows.filter(
                invites__invitee=request.user, invites__status="pending"
            ).distinct()
        elif scope != "all":
            raise ValidationError({"scope": "Use 'mine', 'invites' or 'all'."})

        results = [crewder_payload(row, request.user) for row in rows]
        results.sort(key=lambda row: (-row["rankPoints"], row["name"].lower()))
        return Response({"crewders": results})

    def post(self, request):
        assert_can_create(request.user)
        name = _validate_text(
            request.data.get("name"), "name", MAX_CREWDER_NAME, False
        )
        description = _validate_text(
            request.data.get("description", ""),
            "description",
            MAX_CREWDER_DESCRIPTION,
            True,
        )
        max_members = request.data.get("maxMembers", 8)
        try:
            max_members = int(max_members)
        except (TypeError, ValueError):
            raise ValidationError({"maxMembers": "Choose a number from 4 to 12."})
        if not 4 <= max_members <= 12:
            raise ValidationError({"maxMembers": "A CREWDER holds 4 to 12 members."})

        visibility = request.data.get("visibility", CrewderVisibility.OPEN)
        if visibility not in CrewderVisibility.values:
            raise ValidationError(
                {"visibility": "Use 'open' or 'invite'."}
            )
        badge = request.data.get("badge", "")
        if badge and badge not in CrewderBadge.values:
            raise ValidationError({"badge": "Choose one of the 12 CREWDER badges."})

        with transaction.atomic():
            crewder = Crewder.objects.create(
                owner=request.user,
                name=name,
                description=description,
                max_members=max_members,
                visibility=visibility,
                badge=badge,
            )
            CrewderMember.objects.create(
                crewder=crewder, user=request.user, is_owner=True
            )
            touch(request.user)
            clear_pending_invites(request.user)

        return Response(
            crewder_detail_payload(crewder, request.user), status=201
        )


class CrewderDetailView(APIView):
    """GET/PATCH/DELETE /api/crewders/{id}/ — owner-only edits."""

    def get(self, request, crewder_id):
        crewder = _get_crewder(crewder_id)
        return Response(crewder_detail_payload(crewder, request.user))

    def patch(self, request, crewder_id):
        crewder = _get_crewder(crewder_id)
        _assert_owner(crewder, request.user)

        changes = {}
        if "name" in request.data:
            changes["name"] = _validate_text(
                request.data["name"], "name", MAX_CREWDER_NAME, False
            )
        if "description" in request.data:
            changes["description"] = _validate_text(
                request.data["description"],
                "description",
                MAX_CREWDER_DESCRIPTION,
                True,
            )
        if "maxMembers" in request.data:
            try:
                size = int(request.data["maxMembers"])
            except (TypeError, ValueError):
                raise ValidationError({"maxMembers": "Choose a number from 4 to 12."})
            current = crewder.members.count()
            if not 4 <= size <= 12:
                raise ValidationError({"maxMembers": "A CREWDER holds 4 to 12 members."})
            if size < current:
                raise Conflict(
                    "This CREWDER already has more members than that.",
                    code="crewder_size_too_small",
                )
            changes["max_members"] = size
        if "visibility" in request.data:
            if request.data["visibility"] not in CrewderVisibility.values:
                raise ValidationError({"visibility": "Use 'open' or 'invite'."})
            changes["visibility"] = request.data["visibility"]
        if "badge" in request.data:
            badge = request.data["badge"] or ""
            if badge and badge not in CrewderBadge.values:
                raise ValidationError({"badge": "Choose one of the 12 CREWDER badges."})
            changes["badge"] = badge

        for field, value in changes.items():
            setattr(crewder, field, value)
        if changes:
            crewder.save(update_fields=[*changes.keys(), "updated_at"])
        return Response(crewder_detail_payload(crewder, request.user))

    def delete(self, request, crewder_id):
        crewder = _get_crewder(crewder_id)
        _assert_owner(crewder, request.user)
        crewder.delete()
        return Response(status=204)


class CrewderJoinView(APIView):
    """POST /api/crewders/{id}/join/ — join open or invited; DELETE leaves."""

    def post(self, request, crewder_id):
        crewder = _get_crewder(crewder_id)
        assert_can_join(request.user)
        invited = crewder.invites.filter(
            invitee=request.user, status="pending"
        ).exists()
        if crewder.visibility != CrewderVisibility.OPEN and not invited:
            raise PermissionDenied(
                "This CREWDER is invite only", code="crewder_invite_only"
            )
        if crewder.is_full():
            raise Conflict("This CREWDER is full", code="crewder_full")

        with transaction.atomic():
            CrewderMember.objects.create(crewder=crewder, user=request.user)
            crewder.invites.filter(invitee=request.user, status="pending").update(
                status="accepted"
            )
            touch(request.user)
            clear_pending_invites(request.user)
        return Response(crewder_detail_payload(crewder, request.user), status=201)

    def delete(self, request, crewder_id):
        crewder = _get_crewder(crewder_id)
        membership = CrewderMember.objects.filter(
            crewder=crewder, user=request.user
        ).first()
        if membership is None:
            return Response(status=204)
        if membership.is_owner:
            raise PermissionDenied(
                "The owner cannot leave their own CREWDER", code="owner_cannot_leave"
            )
        membership.delete()
        touch(request.user)
        return Response(status=204)


class CrewderInviteView(APIView):
    """POST /api/crewders/{id}/invite/ — owner invites a member by id."""

    def post(self, request, crewder_id):
        crewder = _get_crewder(crewder_id)
        _assert_owner(crewder, request.user)
        if crewder.is_full():
            raise Conflict("This CREWDER is full", code="crewder_full")

        try:
            invitee = User.objects.get(pk=request.data.get("userId"), is_active=True)
        except (User.DoesNotExist, DjangoValidationError, ValueError, TypeError):
            raise NotFound("Member not found", code="user_not_found")
        existing = membership_for(invitee)
        if existing:
            raise ValidationError(
                "You already own a CREWDER!" if existing.is_owner
                else "You are already a member of a CREWDER"
            )
        if invitee.id == request.user.id:
            raise ValidationError({"userId": "That member is already in the CREWDER."})

        invite, created = CrewderInvite.objects.update_or_create(
            crewder=crewder,
            invitee=invitee,
            defaults={
                "inviter": request.user,
                "status": "pending",
                "expires_at": timezone.now() + INVITE_TTL,
            },
        )
        payload = invite_payload(invite)
        notify_user(
            invitee.id,
            {"kind": "invite", "crewderId": str(crewder.id), "invite": payload},
        )
        return Response(payload, status=201 if created else 200)


class CrewderInviteDecisionView(APIView):
    """POST/DELETE /api/crewders/{id}/invites/{invite_id}/."""

    def post(self, request, crewder_id, invite_id):
        crewder = _get_crewder(crewder_id)
        invite = get_object_or_404(
            CrewderInvite, pk=invite_id, crewder=crewder, invitee=request.user
        )
        if invite.status != "pending":
            raise Conflict(
                "This invitation is no longer pending", code="invite_not_pending"
            )
        if invite.expires_at and invite.expires_at <= timezone.now():
            raise Conflict("This invitation has expired", code="invite_expired")
        action = request.data.get("action")
        if action not in ("accept", "decline"):
            raise ValidationError({"action": "Use 'accept' or 'decline'."})
        if action == "decline":
            invite.status = "declined"
            invite.save(update_fields=["status"])
            return Response(invite_payload(invite))

        if crewder.is_full():
            raise Conflict("This CREWDER is full", code="crewder_full")
        assert_can_join(request.user)
        with transaction.atomic():
            invite.status = "accepted"
            invite.save(update_fields=["status"])
            CrewderMember.objects.create(crewder=crewder, user=request.user)
            touch(request.user)
            clear_pending_invites(request.user)
        return Response(crewder_detail_payload(crewder, request.user))

    def delete(self, request, crewder_id, invite_id):
        crewder = _get_crewder(crewder_id)
        invite = get_object_or_404(CrewderInvite, pk=invite_id, crewder=crewder)
        if invite.invitee_id != request.user.id and crewder.owner_id != request.user.id:
            raise PermissionDenied("Not your invitation", code="not_invite_owner")
        invite.delete()
        return Response(status=204)


class CrewderKickView(APIView):
    """DELETE /api/crewders/{id}/members/{user_id}/ — owner only."""

    def delete(self, request, crewder_id, user_id):
        crewder = _get_crewder(crewder_id)
        _assert_owner(crewder, request.user)
        membership = get_object_or_404(CrewderMember, crewder=crewder, user_id=user_id)
        if membership.is_owner:
            raise ValidationError({"userId": "The owner cannot be removed."})
        membership.delete()
        return Response(status=204)


class CrewderMessagesView(APIView):
    """GET/POST /api/crewders/{id}/messages/ — member-only group chat."""

    def get(self, request, crewder_id):
        crewder = _get_crewder(crewder_id)
        _assert_member(crewder, request.user)
        rows = list(
            crewder.messages.select_related("author").order_by("-created_at")[:50]
        )
        rows.reverse()
        mark_crewder_read(crewder, request.user)
        return Response(
            {"messages": [crewder_message_payload(row) for row in rows]}
        )

    def post(self, request, crewder_id):
        crewder = _get_crewder(crewder_id)
        _assert_member(crewder, request.user)
        body = str(request.data.get("body") or "").strip()
        if not body:
            raise ValidationError({"body": "Message cannot be empty."})
        if len(body) > MAX_CREWDER_MESSAGE:
            raise ValidationError(
                {"body": f"Messages are limited to {MAX_CREWDER_MESSAGE} characters."}
            )
        message = CrewderMessage.objects.create(
            crewder=crewder, author=request.user, body=body
        )
        payload = crewder_message_payload(message)
        notification = {
            "kind": "message",
            "crewderId": str(crewder.id),
            "crewder": crewder_snapshot(crewder),
            "message": payload,
        }
        channel_layer = get_channel_layer()
        if channel_layer is not None:
            async_to_sync(channel_layer.group_send)(
                crewder_group_name(crewder.id),
                {"type": "crewder.message", "message": payload},
            )
        for member_id in crewder.members.values_list("user_id", flat=True):
            notify_user(member_id, notification)
        return Response(payload, status=201)


class CrewderInviteListView(APIView):
    """GET /api/me/crewder-invites/ — invitations waiting for this member."""

    def get(self, request):
        rows = active_invites(request.user).select_related("crewder", "inviter").order_by("-created_at")
        return Response({"invites": [invite_payload(row) for row in rows]})


class CrewderSuggestionView(APIView):
    """GET /api/crewder-suggestions/ — completed events worth forming a CREWDER for."""

    def get(self, request):
        count = completed_event_count(request.user)
        last = (
            CrewderPromptDismissal.objects.filter(user=request.user)
            .order_by("-completed_count", "-created_at")
            .first()
        )
        next_count = (last.completed_count + 5) if last else 5

        # Members already in a CREWDER do not need the prompt. Everyone else
        # sees it on every fifth completed event; "no thanks" pushes the next
        # prompt five completed events away.
        if (
            count < next_count
            or count % 5 != 0
            or CrewderMember.objects.filter(user=request.user).exists()
        ):
            return Response({"suggestions": [], "completionCount": count})

        dismissed = set(
            CrewderPromptDismissal.objects.filter(user=request.user).values_list(
                "plan_id", flat=True
            )
        )
        plans = (
            Plan.objects.filter(status=PlanStatus.COMPLETED)
            .filter(
                Q(host=request.user)
                | Q(members__user=request.user, members__status=MemberStatus.JOINED)
            )
            .distinct()
            .select_related("host")
            .order_by("-starts_at")[:20]
        )
        suggestions = []
        for plan in plans:
            if plan.id in dismissed:
                continue
            suggestions.append(
                {
                    "planId": str(plan.id),
                    "title": plan.title,
                    "city": plan.city,
                    "startsAt": plan.starts_at.isoformat(),
                    "categoryId": plan.category_id,
                }
            )
            if len(suggestions) >= 3:
                break
        return Response({"suggestions": suggestions, "completionCount": count})


class CrewderSuggestionDismissView(APIView):
    """POST /api/crewder-suggestions/{plan_id}/dismiss/ — 'No thanks', remembered."""

    def post(self, request, plan_id):
        get_object_or_404(Plan, pk=plan_id)
        CrewderPromptDismissal.objects.get_or_create(
            user=request.user,
            plan_id=plan_id,
            defaults={"completed_count": completed_event_count(request.user)},
        )
        return Response({"dismissed": True})


class CrewderNotificationView(APIView):
    """GET /api/me/crewder-notifications/ — invites + unread crew chat."""

    def get(self, request):
        invites = active_invites(request.user).count()
        messages = unread_crewder_count(request.user) - invites
        return Response(
            {
                "invites": invites,
                "unreadMessages": max(0, messages),
                "total": invites + max(0, messages),
            }
        )


class CrewderRankingView(APIView):
    """GET /api/rankings/crewders/ — top CREWDERs by total rank points."""

    def get(self, request):
        rows = (
            Crewder.objects.annotate(
                total_points=Sum("members__rank_points"),
                member_total=Count("members", distinct=True),
            )
            .filter(member_total__gt=0)
            .order_by("-total_points", "name")
            .select_related("owner")[:50]
        )
        return Response(
            {
                "rankings": [
                    {
                        **crewder_payload(row, request.user),
                        "rankPoints": row.total_points or 0,
                        "position": index,
                    }
                    for index, row in enumerate(rows, start=1)
                ]
            }
        )
