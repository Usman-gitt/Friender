import math

from django.contrib.gis.geos import Point
from django.utils import timezone
from rest_framework import serializers

from apps.accounts.avatars import avatar_url
from apps.accounts.serializers import UserSummarySerializer
from apps.catalog.models import Category
from friender.fields import ClippedCharField

from .models import JoinPolicy, MemberStatus, Plan, PlanMember
from .photos import photo_payload
from .services import has_started, needs_outcome


def approximate_point(plan: Plan) -> Point:
    """A stable point 140-260 m from the exact spot, for accepted members."""
    seed = plan.pk.int
    angle = math.radians(seed % 360)
    distance_m = 140 + ((seed >> 8) % 121)
    lat = plan.location.y + (distance_m * math.cos(angle)) / 111_320
    lng = plan.location.x + (distance_m * math.sin(angle)) / (
        111_320 * max(0.2, math.cos(math.radians(plan.location.y)))
    )
    return Point(round(lng, 6), round(lat, 6), srid=4326)


class PlanCardSerializer(serializers.ModelSerializer):
    hostId = serializers.UUIDField(source="host_id", read_only=True)
    categoryId = serializers.CharField(source="category_id", read_only=True)
    placeLabel = serializers.SerializerMethodField()
    address = serializers.SerializerMethodField()
    areaLabel = serializers.SerializerMethodField()
    city = serializers.CharField(read_only=True)
    country = serializers.CharField(read_only=True)
    joinPolicy = serializers.CharField(source="join_policy", read_only=True)
    locationLevel = serializers.SerializerMethodField()
    lat = serializers.SerializerMethodField()
    lng = serializers.SerializerMethodField()
    distanceM = serializers.SerializerMethodField()
    startsAt = serializers.DateTimeField(source="starts_at", read_only=True)
    durationMin = serializers.IntegerField(source="duration_min", read_only=True)
    maxPeople = serializers.IntegerField(source="max_people", read_only=True)
    memberCount = serializers.SerializerMethodField()
    pendingCount = serializers.SerializerMethodField()
    spotsLeft = serializers.SerializerMethodField()
    isFull = serializers.SerializerMethodField()
    isDemo = serializers.BooleanField(source="is_demo", read_only=True)
    joined = serializers.BooleanField(read_only=True)
    hosting = serializers.BooleanField(read_only=True)
    requestPending = serializers.SerializerMethodField()
    needsOutcome = serializers.SerializerMethodField()
    hasStarted = serializers.SerializerMethodField()
    host = UserSummarySerializer(read_only=True)
    membersPreview = serializers.SerializerMethodField()
    photos = serializers.SerializerMethodField()

    class Meta:
        model = Plan
        fields = (
            "id",
            "hostId",
            "title",
            "description",
            "categoryId",
            "city",
            "country",
            "placeLabel",
            "address",
            "areaLabel",
            "joinPolicy",
            "locationLevel",
            "lat",
            "lng",
            "distanceM",
            "startsAt",
            "durationMin",
            "maxPeople",
            "memberCount",
            "pendingCount",
            "spotsLeft",
            "isFull",
            "status",
            "isDemo",
            "joined",
            "hosting",
            "requestPending",
            "needsOutcome",
            "hasStarted",
            "host",
            "membersPreview",
            "photos",
        )
        read_only_fields = fields

    def _is_host(self, obj: Plan) -> bool:
        viewer = self.context.get("viewer")
        return bool(viewer and obj.host_id == viewer.id)

    def _has_joined(self, obj: Plan) -> bool:
        return bool(getattr(obj, "joined", False))

    def get_placeLabel(self, obj: Plan):
        return obj.place_label if self._is_host(obj) else ""

    def get_address(self, obj: Plan):
        return obj.address if self._is_host(obj) else ""

    def get_areaLabel(self, obj: Plan):
        return obj.area_label if self._is_host(obj) or self._has_joined(obj) else ""

    def get_locationLevel(self, obj: Plan):
        if self._is_host(obj):
            return "exact"
        if self._has_joined(obj):
            return "approximate"
        return "city"

    def get_lat(self, obj: Plan):
        if self._is_host(obj):
            return obj.location.y
        if self._has_joined(obj):
            return approximate_point(obj).y
        return None

    def get_lng(self, obj: Plan):
        if self._is_host(obj):
            return obj.location.x
        if self._has_joined(obj):
            return approximate_point(obj).x
        return None

    def get_distanceM(self, obj: Plan):
        distance = getattr(obj, "distance", None)
        if distance is None:
            return 0.0
        if self._is_host(obj):
            return round(distance.m, 1)
        # Rounded so the exact location cannot be triangulated from the feed.
        return float(round(distance.m / 100) * 100)

    def _count(self, obj: Plan) -> int:
        annotated = getattr(obj, "member_count", None)
        if annotated is not None:
            return annotated
        return obj.members.filter(status=MemberStatus.JOINED).count()

    def get_memberCount(self, obj: Plan) -> int:
        return self._count(obj)

    def get_pendingCount(self, obj: Plan) -> int:
        if not self._is_host(obj):
            return 0
        annotated = getattr(obj, "pending_count", None)
        if annotated is not None:
            return annotated
        return obj.members.filter(status=MemberStatus.PENDING).count()

    def get_spotsLeft(self, obj: Plan) -> int:
        return max(0, obj.max_people - self._count(obj))

    def get_isFull(self, obj: Plan) -> bool:
        return self._count(obj) >= obj.max_people

    def get_requestPending(self, obj: Plan) -> bool:
        annotated = getattr(obj, "request_pending", None)
        if annotated is not None:
            return bool(annotated)
        viewer = self.context.get("viewer")
        if viewer is None:
            return False
        return obj.members.filter(
            user=viewer,
            status=MemberStatus.PENDING,
        ).exists()

    def get_needsOutcome(self, obj: Plan) -> bool:
        return needs_outcome(obj)

    def get_hasStarted(self, obj: Plan) -> bool:
        return has_started(obj)

    def get_membersPreview(self, obj: Plan):
        """A few avatars for the plan card, joined first."""
        rows = [
            member
            for member in obj.members.all()
            if member.status == MemberStatus.JOINED
        ]
        rows.sort(key=lambda row: row.joined_at)
        return UserSummarySerializer([row.user for row in rows[:4]], many=True).data

    def get_photos(self, obj: Plan):
        """Host photos of the place; public so people see what they are joining."""
        return [photo_payload(photo) for photo in obj.photos.all()]


class PlanDetailSerializer(PlanCardSerializer):
    members = serializers.SerializerMethodField()
    joinRequests = serializers.SerializerMethodField()

    class Meta(PlanCardSerializer.Meta):
        fields = PlanCardSerializer.Meta.fields + ("members", "joinRequests")

    def get_members(self, obj: Plan):
        rows = [
            member
            for member in obj.members.all()
            if member.status == MemberStatus.JOINED
        ]
        rows.sort(key=lambda row: row.joined_at)
        return [
            {
                **UserSummarySerializer(row.user).data,
                "role": row.role,
            }
            for row in rows
        ]

    def get_joinRequests(self, obj: Plan):
        if not self._is_host(obj):
            return []
        rows = [
            member
            for member in obj.members.all()
            if member.status == MemberStatus.PENDING
        ]
        rows.sort(key=lambda row: row.joined_at)
        return PlanMemberSerializer(rows, many=True).data


class PlanCreateSerializer(serializers.Serializer):
    title = serializers.CharField(min_length=3, max_length=70)
    description = serializers.CharField(
        required=False,
        allow_blank=True,
        max_length=240,
        default="",
    )
    categoryId = serializers.SlugRelatedField(
        source="category",
        slug_field="id",
        queryset=Category.objects.all(),
    )
    placeLabel = ClippedCharField(
        source="place_label",
        required=False,
        allow_blank=True,
        max_length=60,
        default="",
    )
    city = ClippedCharField(max_length=80)
    country = ClippedCharField(max_length=80)
    areaLabel = ClippedCharField(
        source="area_label",
        required=False,
        allow_blank=True,
        max_length=80,
        default="",
    )
    address = ClippedCharField(
        required=False,
        allow_blank=True,
        max_length=160,
        default="",
    )
    joinPolicy = serializers.ChoiceField(
        source="join_policy",
        choices=JoinPolicy.choices,
        default=JoinPolicy.OPEN,
    )
    lat = serializers.FloatField(min_value=-90, max_value=90)
    lng = serializers.FloatField(min_value=-180, max_value=180)
    startsAt = serializers.DateTimeField(source="starts_at")
    durationMin = serializers.IntegerField(
        source="duration_min",
        min_value=15,
        max_value=720,
        default=120,
    )
    maxPeople = serializers.IntegerField(
        source="max_people",
        min_value=2,
        max_value=50,
        default=6,
    )

    def validate_startsAt(self, value):
        if value <= timezone.now():
            raise serializers.ValidationError("Pick a start time in the future.")
        return value

    def validate_title(self, value: str) -> str:
        value = value.strip()
        if len(value) < 3:
            raise serializers.ValidationError("Title must be at least 3 characters.")
        return value

    def validate_city(self, value: str) -> str:
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Select a city on the map.")
        return value

    def validate_country(self, value: str) -> str:
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Select a country on the map.")
        return value

    def create(self, validated_data):
        lat = validated_data.pop("lat")
        lng = validated_data.pop("lng")
        if not validated_data.get("place_label"):
            validated_data["place_label"] = (
                validated_data.get("area_label")
                or validated_data.get("city")
                or "Meeting point"
            )
        request = self.context["request"]
        return Plan.objects.create(
            host=request.user,
            location=Point(lng, lat, srid=4326),
            **validated_data,
        )


class PlanMemberSerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(source="user_id", read_only=True)
    displayName = serializers.CharField(source="user.display_name", read_only=True)
    handle = serializers.CharField(source="user.handle", read_only=True)
    avatarEmoji = serializers.CharField(source="user.avatar_emoji", read_only=True)
    avatarColor = serializers.CharField(source="user.avatar_color", read_only=True)
    avatarUrl = serializers.SerializerMethodField()
    joinedAt = serializers.DateTimeField(source="joined_at", read_only=True)

    class Meta:
        model = PlanMember
        fields = (
            "id",
            "handle",
            "displayName",
            "avatarEmoji",
            "avatarColor",
            "avatarUrl",
            "role",
            "status",
            "joinedAt",
        )
        read_only_fields = fields

    def get_avatarUrl(self, obj: PlanMember):
        return avatar_url(obj.user)
