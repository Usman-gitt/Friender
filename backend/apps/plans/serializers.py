from django.contrib.gis.geos import Point
from django.utils import timezone
from rest_framework import serializers

from apps.accounts.serializers import UserSummarySerializer
from apps.catalog.models import Category

from .models import MemberStatus, Plan, PlanMember


class PlanCardSerializer(serializers.ModelSerializer):
    hostId = serializers.UUIDField(source="host_id", read_only=True)
    categoryId = serializers.CharField(source="category_id", read_only=True)
    placeLabel = serializers.CharField(source="place_label", read_only=True)
    lat = serializers.SerializerMethodField()
    lng = serializers.SerializerMethodField()
    distanceM = serializers.SerializerMethodField()
    startsAt = serializers.DateTimeField(source="starts_at", read_only=True)
    durationMin = serializers.IntegerField(source="duration_min", read_only=True)
    maxPeople = serializers.IntegerField(source="max_people", read_only=True)
    memberCount = serializers.SerializerMethodField()
    spotsLeft = serializers.SerializerMethodField()
    isFull = serializers.SerializerMethodField()
    isDemo = serializers.BooleanField(source="is_demo", read_only=True)
    joined = serializers.BooleanField(read_only=True)
    hosting = serializers.BooleanField(read_only=True)
    host = UserSummarySerializer(read_only=True)
    membersPreview = serializers.SerializerMethodField()

    class Meta:
        model = Plan
        fields = (
            "id",
            "hostId",
            "title",
            "description",
            "categoryId",
            "placeLabel",
            "lat",
            "lng",
            "distanceM",
            "startsAt",
            "durationMin",
            "maxPeople",
            "memberCount",
            "spotsLeft",
            "isFull",
            "status",
            "isDemo",
            "joined",
            "hosting",
            "host",
            "membersPreview",
        )
        read_only_fields = fields

    def get_lat(self, obj: Plan):
        return obj.location.y

    def get_lng(self, obj: Plan):
        return obj.location.x

    def get_distanceM(self, obj: Plan):
        distance = getattr(obj, "distance", None)
        if distance is None:
            return 0.0
        return round(distance.m, 1)

    def _count(self, obj: Plan) -> int:
        annotated = getattr(obj, "member_count", None)
        if annotated is not None:
            return annotated
        return obj.members.filter(status=MemberStatus.JOINED).count()

    def get_memberCount(self, obj: Plan) -> int:
        return self._count(obj)

    def get_spotsLeft(self, obj: Plan) -> int:
        return max(0, obj.max_people - self._count(obj))

    def get_isFull(self, obj: Plan) -> bool:
        return self._count(obj) >= obj.max_people

    def get_membersPreview(self, obj: Plan):
        """A few avatars for the plan card, joined first."""
        rows = [
            member
            for member in obj.members.all()
            if member.status == MemberStatus.JOINED
        ]
        rows.sort(key=lambda row: row.joined_at)
        return UserSummarySerializer([row.user for row in rows[:4]], many=True).data


class PlanDetailSerializer(PlanCardSerializer):
    members = serializers.SerializerMethodField()

    class Meta(PlanCardSerializer.Meta):
        fields = PlanCardSerializer.Meta.fields + ("members",)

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
    placeLabel = serializers.CharField(
        source="place_label",
        required=False,
        allow_blank=True,
        max_length=60,
        default="Near you",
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

    def create(self, validated_data):
        lat = validated_data.pop("lat")
        lng = validated_data.pop("lng")
        request = self.context["request"]
        return Plan.objects.create(
            host=request.user,
            location=Point(lng, lat, srid=4326),
            **validated_data,
        )


class PlanMemberSerializer(serializers.ModelSerializer):
    userId = serializers.UUIDField(source="user_id", read_only=True)
    displayName = serializers.CharField(source="user.display_name", read_only=True)
    handle = serializers.CharField(source="user.handle", read_only=True)
    avatarEmoji = serializers.CharField(source="user.avatar_emoji", read_only=True)
    avatarColor = serializers.CharField(source="user.avatar_color", read_only=True)
    joinedAt = serializers.DateTimeField(source="joined_at", read_only=True)

    class Meta:
        model = PlanMember
        fields = (
            "userId",
            "handle",
            "displayName",
            "avatarEmoji",
            "avatarColor",
            "role",
            "status",
            "joinedAt",
        )
        read_only_fields = fields
