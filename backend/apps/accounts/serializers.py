from django.contrib.auth.password_validation import validate_password
from django.contrib.gis.geos import Point
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.validators import validate_email
from django.db import transaction
from django.db.models import Q
from django.utils.text import slugify
from rest_framework import serializers
from rest_framework.exceptions import AuthenticationFailed

from apps.catalog.models import Category

from .friends import friend_ids, friendship_state, pending_request
from .models import User


class UserSummarySerializer(serializers.ModelSerializer):
    displayName = serializers.CharField(source="display_name", read_only=True)
    avatarEmoji = serializers.CharField(source="avatar_emoji", read_only=True)
    avatarColor = serializers.CharField(source="avatar_color", read_only=True)

    class Meta:
        model = User
        fields = ("id", "handle", "displayName", "avatarEmoji", "avatarColor")


class UserSerializer(serializers.ModelSerializer):
    displayName = serializers.CharField(source="display_name", read_only=True)
    avatarEmoji = serializers.CharField(source="avatar_emoji", read_only=True)
    avatarColor = serializers.CharField(source="avatar_color", read_only=True)
    locationLabel = serializers.CharField(source="location_label", read_only=True)
    radiusM = serializers.IntegerField(source="radius_m", read_only=True)
    birthDate = serializers.DateField(source="birth_date", read_only=True)
    lat = serializers.SerializerMethodField()
    lng = serializers.SerializerMethodField()
    interests = serializers.SerializerMethodField()
    createdAt = serializers.DateTimeField(source="created_at", read_only=True)

    class Meta:
        model = User
        fields = (
            "id",
            "email",
            "handle",
            "displayName",
            "avatarEmoji",
            "avatarColor",
            "bio",
            "birthDate",
            "locationLabel",
            "radiusM",
            "lat",
            "lng",
            "interests",
            "createdAt",
        )
        read_only_fields = fields

    def get_lat(self, obj: User):
        return obj.location.y if obj.location else None

    def get_lng(self, obj: User):
        return obj.location.x if obj.location else None

    def get_interests(self, obj: User):
        return list(obj.interests.values_list("id", flat=True))


class PublicUserSerializer(serializers.ModelSerializer):
    """Profile shown to other people. Email and exact coordinates stay private."""

    displayName = serializers.CharField(source="display_name", read_only=True)
    avatarEmoji = serializers.CharField(source="avatar_emoji", read_only=True)
    avatarColor = serializers.CharField(source="avatar_color", read_only=True)
    locationLabel = serializers.CharField(source="location_label", read_only=True)
    createdAt = serializers.DateTimeField(source="created_at", read_only=True)
    interests = serializers.SerializerMethodField()
    likesCount = serializers.SerializerMethodField()
    viewsCount = serializers.SerializerMethodField()
    likedByMe = serializers.SerializerMethodField()
    friendsCount = serializers.SerializerMethodField()
    friendship = serializers.SerializerMethodField()
    friendRequestId = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = (
            "id",
            "handle",
            "displayName",
            "avatarEmoji",
            "avatarColor",
            "bio",
            "locationLabel",
            "interests",
            "createdAt",
            "likesCount",
            "viewsCount",
            "likedByMe",
            "friendsCount",
            "friendship",
            "friendRequestId",
        )
        read_only_fields = fields

    def get_interests(self, obj: User):
        return list(obj.interests.values_list("id", flat=True))

    def get_likesCount(self, obj: User):
        return obj.likes_received.count()

    def get_viewsCount(self, obj: User):
        return obj.views_received.count()

    def get_likedByMe(self, obj: User):
        request = self.context.get("request")
        if request is None or not request.user.is_authenticated:
            return False
        return obj.likes_received.filter(liker=request.user).exists()

    def get_friendsCount(self, obj: User):
        return len(friend_ids(obj))

    def get_friendship(self, obj: User):
        request = self.context.get("request")
        if request is None or not request.user.is_authenticated:
            return "none"
        return friendship_state(request.user, obj)

    def get_friendRequestId(self, obj: User):
        request = self.context.get("request")
        if request is None or not request.user.is_authenticated:
            return None
        row = pending_request(request.user, obj)
        return str(row.id) if row is not None else None


class RegisterSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, validators=[validate_password])
    handle = serializers.RegexField(
        r"^[a-z0-9._]{3,24}$",
        required=False,
        allow_blank=True,
    )
    displayName = serializers.CharField(max_length=28, source="display_name")
    avatarEmoji = serializers.CharField(
        max_length=8,
        required=False,
        default="🙂",
        source="avatar_emoji",
    )
    avatarColor = serializers.CharField(
        max_length=64,
        required=False,
        default="from-[#4a7a9e] to-[#3b6382]",
        source="avatar_color",
    )
    bio = serializers.CharField(
        max_length=120,
        required=False,
        allow_blank=True,
        default="",
    )
    birthDate = serializers.DateField(required=False, allow_null=True, source="birth_date")
    radiusM = serializers.IntegerField(
        min_value=500,
        max_value=20000,
        default=5000,
        source="radius_m",
    )
    lat = serializers.FloatField(min_value=-90, max_value=90)
    lng = serializers.FloatField(min_value=-180, max_value=180)
    locationLabel = serializers.CharField(
        max_length=60,
        required=False,
        allow_blank=True,
        default="Your area",
        source="location_label",
    )
    interests = serializers.ListField(
        child=serializers.CharField(),
        required=False,
        default=list,
    )

    def validate_email(self, value: str) -> str:
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return value.strip().lower()

    def validate_handle(self, value: str) -> str:
        if not value:
            return value
        value = value.strip().lower()
        if User.objects.filter(handle__iexact=value).exists():
            raise serializers.ValidationError("That handle is already taken.")
        return value

    def validate_displayName(self, value: str) -> str:
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Display name cannot be empty.")
        return value

    def validate_interests(self, value: list[str]) -> list[str]:
        found = set(Category.objects.filter(id__in=value).values_list("id", flat=True))
        missing = sorted(set(value) - found)
        if missing:
            raise serializers.ValidationError(f"Unknown categories: {', '.join(missing)}")
        return list(found)

    def _unique_handle(self, display_name: str) -> str:
        base = slugify(display_name).replace("-", "").replace("_", "")[:16]
        base = base or "friender"
        if len(base) < 3:
            base = f"{base}friend"
        candidate = base
        counter = 1
        while User.objects.filter(handle__iexact=candidate).exists():
            counter += 1
            suffix = str(counter)
            candidate = f"{base[: 24 - len(suffix)]}{suffix}"
        return candidate

    @transaction.atomic
    def create(self, validated_data):
        interests = validated_data.pop("interests", [])
        lat = validated_data.pop("lat")
        lng = validated_data.pop("lng")
        password = validated_data.pop("password")
        display_name = validated_data.pop("display_name")
        handle = validated_data.pop("handle", "") or self._unique_handle(display_name)

        user = User.objects.create_user(
            email=validated_data.pop("email"),
            handle=handle,
            display_name=display_name,
            password=password,
            location=Point(lng, lat, srid=4326),
            **validated_data,
        )
        user.interests.set(interests)
        return user


class LoginSerializer(serializers.Serializer):
    """Accept either the email address or the public handle as identifier."""

    identifier = serializers.CharField()
    password = serializers.CharField(write_only=True)

    def validate(self, attrs):
        identifier = attrs["identifier"].strip()
        if identifier.startswith("@"):
            identifier = identifier[1:]
        if "@" in identifier:
            try:
                validate_email(identifier)
            except DjangoValidationError:
                raise AuthenticationFailed(
                    "Please enter a valid email address, for example name@example.com.",
                    code="invalid_identifier",
                )
        user = (
            User.objects.filter(
                Q(email__iexact=identifier) | Q(handle__iexact=identifier)
            )
            .order_by("id")
            .first()
        )
        if user is None:
            raise AuthenticationFailed(
                "No account is associated with this email address or handle. "
                "Please check the details you entered or create an account.",
                code="account_not_found",
            )
        if not user.is_active:
            raise AuthenticationFailed(
                "This account has been disabled. Please contact support for assistance.",
                code="account_disabled",
            )
        if not user.check_password(attrs["password"]):
            raise AuthenticationFailed(
                "The password you entered is incorrect. Please try again.",
                code="invalid_password",
            )

        attrs["user"] = user
        return attrs


class MeUpdateSerializer(serializers.ModelSerializer):
    displayName = serializers.CharField(source="display_name", max_length=28, required=False)
    avatarEmoji = serializers.CharField(source="avatar_emoji", max_length=8, required=False)
    avatarColor = serializers.CharField(source="avatar_color", max_length=64, required=False)
    bio = serializers.CharField(max_length=120, required=False, allow_blank=True)
    birthDate = serializers.DateField(source="birth_date", required=False, allow_null=True)
    locationLabel = serializers.CharField(
        source="location_label",
        max_length=60,
        required=False,
    )
    radiusM = serializers.IntegerField(source="radius_m", min_value=500, max_value=20000, required=False)
    lat = serializers.FloatField(min_value=-90, max_value=90, required=False)
    lng = serializers.FloatField(min_value=-180, max_value=180, required=False)
    interests = serializers.ListField(
        child=serializers.CharField(),
        required=False,
    )

    class Meta:
        model = User
        fields = (
            "displayName",
            "avatarEmoji",
            "avatarColor",
            "bio",
            "birthDate",
            "locationLabel",
            "radiusM",
            "lat",
            "lng",
            "interests",
        )

    def validate_displayName(self, value: str) -> str:
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Display name cannot be empty.")
        return value

    def validate_interests(self, value: list[str]) -> list[str]:
        found = set(Category.objects.filter(id__in=value).values_list("id", flat=True))
        missing = sorted(set(value) - found)
        if missing:
            raise serializers.ValidationError(f"Unknown categories: {', '.join(missing)}")
        return list(found)

    def validate(self, attrs):
        # Updating one axis without the other would silently move the user to
        # latitude/longitude 0 on the missing axis.
        if ("lat" in attrs) != ("lng" in attrs):
            raise serializers.ValidationError(
                {"location": "Send both lat and lng to update your location."}
            )
        return attrs

    def update(self, instance: User, validated_data):
        lat = validated_data.pop("lat", None)
        lng = validated_data.pop("lng", None)
        interests = validated_data.pop("interests", None)

        if lat is not None or lng is not None:
            current = instance.location
            instance.location = Point(
                lng if lng is not None else current.x if current else 0,
                lat if lat is not None else current.y if current else 0,
                srid=4326,
            )

        for attr, value in validated_data.items():
            setattr(instance, attr, value)

        try:
            instance.full_clean(exclude=["password"])
        except DjangoValidationError as exc:
            raise serializers.ValidationError(exc.message_dict)

        instance.save()

        if interests is not None:
            instance.interests.set(interests)

        return instance
