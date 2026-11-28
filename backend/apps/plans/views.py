from django.contrib.gis.geos import Point
from django.contrib.gis.measure import D
from django.db import transaction
from django.utils import timezone
from rest_framework import status
from rest_framework.exceptions import APIException, NotFound, PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import User

from .models import JoinPolicy, MemberRole, MemberStatus, Plan, PlanMember, PlanStatus
from .serializers import (
    PlanCardSerializer,
    PlanCreateSerializer,
    PlanDetailSerializer,
    PlanMemberSerializer,
)
from .services import base_queryset, city_options, has_finished, sync_plan_status, upcoming_queryset

MAX_OPEN_PLANS_PER_HOST = 3
DEFAULT_LIMIT = 50


class Conflict(APIException):
    status_code = status.HTTP_409_CONFLICT
    default_code = "conflict"


def _point_from_request(viewer, request) -> Point:
    lat = request.query_params.get("lat")
    lng = request.query_params.get("lng")
    if (lat is None) != (lng is None):
        raise ValidationError({"lat": "Provide both lat and lng, or neither."})
    if lat is not None and lng is not None:
        try:
            lat_value = float(lat)
            lng_value = float(lng)
        except (TypeError, ValueError):
            raise ValidationError({"lat": "lat and lng must be decimal degrees."})
        if not (-90 <= lat_value <= 90 and -180 <= lng_value <= 180):
            raise ValidationError({"lat": "lat and lng are outside the valid range."})
        return Point(lng_value, lat_value, srid=4326)
    if viewer.location is None:
        raise ValidationError(
            {"location": "Add a location to your profile or pass lat and lng."}
        )
    return viewer.location


class NearbyPlansView(APIView):
    """GET /api/plans/nearby/ — radius-limited feed, or a city feed.

    Passing `city` (optionally with `country`) browses that city directly and
    ignores the radius, so someone travelling can find plans far from home.
    Distances are still measured from the viewer's own location.
    """

    def get(self, request):
        viewer = request.user
        origin = _point_from_request(viewer, request)

        try:
            limit = int(request.query_params.get("limit", DEFAULT_LIMIT))
        except (TypeError, ValueError):
            raise ValidationError({"limit": "limit must be an integer."})
        limit = max(1, min(limit, DEFAULT_LIMIT))

        city = (request.query_params.get("city") or "").strip()
        country = (request.query_params.get("country") or "").strip()

        queryset = upcoming_queryset(viewer, origin)
        if city or country:
            if city:
                queryset = queryset.filter(city__iexact=city)
            if country:
                queryset = queryset.filter(country__iexact=country)
        else:
            try:
                requested_radius = int(
                    request.query_params.get("radius", viewer.radius_m)
                )
            except (TypeError, ValueError):
                raise ValidationError(
                    {"radius": "radius must be an integer number of metres."}
                )
            radius = max(100, min(requested_radius, viewer.radius_m))
            queryset = queryset.filter(location__dwithin=(origin, D(m=radius)))

        category = request.query_params.get("category")
        if category:
            queryset = queryset.filter(category_id=category)

        sort = request.query_params.get("sort", "soonest")
        if sort == "nearest":
            queryset = queryset.order_by("distance", "starts_at")
        elif sort == "soonest":
            queryset = queryset.order_by("starts_at")
        else:
            raise ValidationError({"sort": "sort must be 'soonest' or 'nearest'."})

        plans = list(queryset[:limit])
        serializer = PlanCardSerializer(
            plans,
            many=True,
            context={"request": request, "viewer": viewer},
        )
        return Response({"plans": serializer.data, "nextCursor": None})


class PlanCitiesView(APIView):
    """GET /api/plans/cities/ — upcoming plan counts per city, busiest first."""

    def get(self, request):
        cities = [
            {"city": row["city"], "country": row["country"], "count": row["count"]}
            for row in city_options()
        ]
        return Response({"cities": cities})


class PlanListCreateView(APIView):
    """POST /api/plans/ — create a plan, max three open plans per host."""

    def post(self, request):
        serializer = PlanCreateSerializer(
            data=request.data,
            context={"request": request},
        )
        serializer.is_valid(raise_exception=True)

        with transaction.atomic():
            # Serialise plan creation for this host without locking the plans table.
            User.objects.select_for_update().get(pk=request.user.pk)
            open_plans = Plan.objects.filter(
                host=request.user,
                status__in=[PlanStatus.OPEN, PlanStatus.FULL],
            ).count()
            if open_plans >= MAX_OPEN_PLANS_PER_HOST:
                raise Conflict(
                    f"You can only have {MAX_OPEN_PLANS_PER_HOST} open plans at a time.",
                    code="plan_limit_reached",
                )
            plan = serializer.save()

        plan = base_queryset(request.user, request.user.location).get(pk=plan.pk)
        return Response(
            PlanDetailSerializer(plan, context={"request": request, "viewer": request.user}).data,
            status=status.HTTP_201_CREATED,
        )


class PlanDetailView(APIView):
    """GET /api/plans/<id>/ and DELETE (host cancels)."""

    def _get_plan(self, request, pk):
        origin = request.user.location
        try:
            plan = base_queryset(request.user, origin).get(pk=pk)
        except Plan.DoesNotExist:
            raise NotFound("Plan not found", code="plan_not_found")
        if plan.status == PlanStatus.CANCELLED:
            raise NotFound("Plan not found", code="plan_not_found")
        return plan

    def get(self, request, pk):
        plan = self._get_plan(request, pk)
        return Response(
            PlanDetailSerializer(
                plan,
                context={"request": request, "viewer": request.user},
            ).data
        )

    def delete(self, request, pk):
        with transaction.atomic():
            try:
                plan = Plan.objects.select_for_update().get(pk=pk)
            except Plan.DoesNotExist:
                raise NotFound("Plan not found", code="plan_not_found")

            if plan.host_id != request.user.id:
                raise PermissionDenied(
                    "Only the host can cancel this plan",
                    code="not_plan_host",
                )
            if plan.status not in (PlanStatus.OPEN, PlanStatus.FULL):
                raise Conflict("This plan is no longer active", code="plan_not_active")

            plan.status = PlanStatus.CANCELLED
            plan.save(update_fields=["status", "updated_at"])

        return Response(status=status.HTTP_204_NO_CONTENT)


class PlanJoinView(APIView):
    """POST /api/plans/<id>/join/ and DELETE to leave or cancel a request."""

    def post(self, request, pk):
        with transaction.atomic():
            try:
                plan = Plan.objects.select_for_update().get(pk=pk)
            except Plan.DoesNotExist:
                raise NotFound("Plan not found", code="plan_not_found")

            if plan.status == PlanStatus.CANCELLED:
                raise NotFound("Plan not found", code="plan_not_found")
            if plan.status == PlanStatus.COMPLETED or has_finished(plan):
                raise Conflict("This plan has already finished", code="plan_finished")

            count = plan.members.filter(status=MemberStatus.JOINED).count()

            if plan.host_id == request.user.id:
                PlanMember.objects.get_or_create(
                    plan=plan,
                    user=request.user,
                    defaults={"role": MemberRole.HOST, "status": MemberStatus.JOINED},
                )
                count = plan.members.filter(status=MemberStatus.JOINED).count()
                return Response(
                    {
                        "spotsLeft": max(0, plan.max_people - count),
                        "status": plan.status,
                        "alreadyMember": True,
                        "requestPending": False,
                        "joinPolicy": plan.join_policy,
                        "role": MemberRole.HOST,
                    }
                )

            membership = PlanMember.objects.filter(plan=plan, user=request.user).first()
            if membership and membership.status == MemberStatus.JOINED:
                return Response(
                    {
                        "spotsLeft": max(0, plan.max_people - count),
                        "status": plan.status,
                        "alreadyMember": True,
                        "requestPending": False,
                        "joinPolicy": plan.join_policy,
                        "role": membership.role,
                    }
                )
            if membership and membership.status == MemberStatus.PENDING:
                return Response(
                    {
                        "spotsLeft": max(0, plan.max_people - count),
                        "status": plan.status,
                        "alreadyMember": False,
                        "requestPending": True,
                        "joinPolicy": plan.join_policy,
                        "role": membership.role,
                    }
                )

            if count >= plan.max_people:
                raise Conflict("This plan is full", code="plan_full")

            if plan.join_policy == JoinPolicy.APPROVAL:
                if membership:
                    membership.status = MemberStatus.PENDING
                    membership.role = MemberRole.MEMBER
                    membership.joined_at = timezone.now()
                    membership.save(update_fields=["status", "role", "joined_at"])
                else:
                    PlanMember.objects.create(
                        plan=plan,
                        user=request.user,
                        role=MemberRole.MEMBER,
                        status=MemberStatus.PENDING,
                    )
                return Response(
                    {
                        "spotsLeft": max(0, plan.max_people - count),
                        "status": plan.status,
                        "alreadyMember": False,
                        "requestPending": True,
                        "joinPolicy": plan.join_policy,
                        "role": MemberRole.MEMBER,
                    }
                )

            if membership:
                membership.status = MemberStatus.JOINED
                membership.role = MemberRole.MEMBER
                membership.joined_at = timezone.now()
                membership.save(update_fields=["status", "role", "joined_at"])
            else:
                PlanMember.objects.create(
                    plan=plan,
                    user=request.user,
                    role=MemberRole.MEMBER,
                    status=MemberStatus.JOINED,
                )

            count = sync_plan_status(plan)
        return Response(
            {
                "spotsLeft": max(0, plan.max_people - count),
                "status": plan.status,
                "alreadyMember": False,
                "requestPending": False,
                "joinPolicy": plan.join_policy,
                "role": MemberRole.MEMBER,
            }
        )

    def delete(self, request, pk):
        with transaction.atomic():
            try:
                plan = Plan.objects.select_for_update().get(pk=pk)
            except Plan.DoesNotExist:
                raise NotFound("Plan not found", code="plan_not_found")

            if plan.host_id == request.user.id:
                raise Conflict(
                    "Hosts cancel a plan instead of leaving it",
                    code="host_must_cancel",
                )

            membership = (
                PlanMember.objects.filter(plan=plan, user=request.user)
                .exclude(status__in=[MemberStatus.LEFT, MemberStatus.DECLINED])
                .first()
            )
            if membership is None:
                return Response(status=status.HTTP_204_NO_CONTENT)

            was_joined = membership.status == MemberStatus.JOINED
            membership.status = MemberStatus.LEFT
            membership.save(update_fields=["status"])
            if was_joined:
                sync_plan_status(plan)

        return Response(status=status.HTTP_204_NO_CONTENT)


class PlanRequestDecisionView(APIView):
    """POST /api/plans/<id>/requests/<user_id>/ with approve or decline."""

    def post(self, request, pk, user_id):
        action = request.data.get("action")
        if action not in {"approve", "decline"}:
            raise ValidationError({"action": "action must be 'approve' or 'decline'."})

        with transaction.atomic():
            try:
                plan = Plan.objects.select_for_update().get(pk=pk)
            except Plan.DoesNotExist:
                raise NotFound("Plan not found", code="plan_not_found")

            if plan.host_id != request.user.id:
                raise PermissionDenied(
                    "Only the host can review join requests",
                    code="not_plan_host",
                )
            if plan.status in (PlanStatus.CANCELLED, PlanStatus.COMPLETED) or has_finished(plan):
                raise Conflict("This plan is no longer active", code="plan_not_active")

            membership = (
                PlanMember.objects.select_for_update()
                .filter(
                    plan=plan,
                    user_id=user_id,
                    status=MemberStatus.PENDING,
                )
                .first()
            )
            if membership is None:
                raise NotFound("Join request not found", code="join_request_not_found")

            if action == "decline":
                membership.status = MemberStatus.DECLINED
                membership.save(update_fields=["status"])
                pending_count = plan.members.filter(status=MemberStatus.PENDING).count()
                return Response(
                    {
                        "decision": "declined",
                        "userId": str(user_id),
                        "pendingCount": pending_count,
                    }
                )

            count = plan.members.filter(status=MemberStatus.JOINED).count()
            if count >= plan.max_people:
                raise Conflict("This plan is full", code="plan_full")

            membership.status = MemberStatus.JOINED
            membership.role = MemberRole.MEMBER
            membership.joined_at = timezone.now()
            membership.save(update_fields=["status", "role", "joined_at"])
            count = sync_plan_status(plan)

        return Response(
            {
                "decision": "approved",
                "userId": str(user_id),
                "member": PlanMemberSerializer(membership).data,
                "memberCount": count,
                "spotsLeft": max(0, plan.max_people - count),
                "pendingCount": plan.members.filter(
                    status=MemberStatus.PENDING
                ).count(),
            }
        )


class MyPlansView(APIView):
    """GET /api/me/plans/?role=going|hosting."""

    def get(self, request):
        role = request.query_params.get("role", "going")
        if role not in {"going", "hosting", "requested"}:
            raise ValidationError(
                {"role": "role must be 'going', 'hosting', or 'requested'."}
            )

        queryset = upcoming_queryset(request.user, request.user.location)

        if role == "hosting":
            queryset = queryset.filter(host=request.user)
        elif role == "requested":
            requested_plan_ids = PlanMember.objects.filter(
                user=request.user,
                status=MemberStatus.PENDING,
            ).values("plan_id")
            queryset = queryset.filter(pk__in=requested_plan_ids).exclude(
                host=request.user
            )
        else:
            joined_plan_ids = PlanMember.objects.filter(
                user=request.user,
                status=MemberStatus.JOINED,
            ).values("plan_id")
            queryset = queryset.filter(pk__in=joined_plan_ids).exclude(host=request.user)

        serializer = PlanCardSerializer(
            queryset.order_by("starts_at"),
            many=True,
            context={"request": request, "viewer": request.user},
        )
        return Response({"plans": serializer.data})
