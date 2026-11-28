import uuid

from django.contrib.auth.models import AbstractBaseUser, PermissionsMixin
from django.contrib.gis.db import models as gis_models
from django.core.validators import RegexValidator, validate_image_file_extension
from django.db import models
from django.utils import timezone

from apps.catalog.models import Category

from .avatars import avatar_upload_path
from .managers import UserManager

handle_validator = RegexValidator(
    regex=r"^[a-z0-9._]{3,24}$",
    message="Handle must be 3–24 characters: lowercase letters, numbers, dots or underscores.",
)


class User(AbstractBaseUser, PermissionsMixin):
    """Friender account.

    `handle` is the public @name, `email` is the login identity. Location is a
    PostGIS geography point so distance filters stay in metres.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    email = models.EmailField(unique=True)
    handle = models.CharField(
        max_length=24,
        unique=True,
        validators=[handle_validator],
    )
    display_name = models.CharField(max_length=28)
    avatar_emoji = models.CharField(max_length=8, default="🙂")
    avatar_color = models.CharField(
        max_length=64,
        default="from-violet-500 to-fuchsia-500",
    )
    avatar = models.FileField(
        upload_to=avatar_upload_path,
        null=True,
        blank=True,
        validators=[validate_image_file_extension],
    )
    bio = models.CharField(max_length=120, blank=True, default="")
    birth_date = models.DateField(null=True, blank=True)
    location = gis_models.PointField(geography=True, srid=4326, null=True, blank=True)
    location_label = models.CharField(max_length=60, default="Your area")
    radius_m = models.PositiveIntegerField(default=5000)
    interests = models.ManyToManyField(
        Category,
        through="UserInterest",
        related_name="interested_users",
        blank=True,
    )
    is_active = models.BooleanField(default=True)
    is_staff = models.BooleanField(default=False)
    date_joined = models.DateTimeField(default=timezone.now)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    objects = UserManager()

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = ["handle", "display_name"]

    class Meta:
        db_table = "users"
        constraints = [
            models.CheckConstraint(
                condition=models.Q(radius_m__gte=500) & models.Q(radius_m__lte=20000),
                name="users_radius_range",
            ),
        ]

    def save(self, *args, **kwargs):
        self.email = self.email.strip().lower()
        self.handle = self.handle.strip().lower()
        super().save(*args, **kwargs)

    def get_full_name(self) -> str:
        return self.display_name

    def get_short_name(self) -> str:
        return self.display_name.split(" ")[0]

    def __str__(self) -> str:
        return f"@{self.handle} ({self.display_name})"


class UserInterest(models.Model):
    """Onboarding chips: which activities a person cares about."""

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="interest_links")
    category = models.ForeignKey(
        Category,
        on_delete=models.CASCADE,
        related_name="user_links",
    )

    class Meta:
        db_table = "user_interests"
        constraints = [
            models.UniqueConstraint(
                fields=("user", "category"),
                name="user_interests_unique",
            )
        ]

    def __str__(self) -> str:
        return f"{self.user_id} → {self.category_id}"


class FriendshipStatus(models.TextChoices):
    PENDING = "pending", "Pending"
    ACCEPTED = "accepted", "Accepted"
    DECLINED = "declined", "Declined"


class Friendship(models.Model):
    """A friend request and, once accepted, a mutual friendship.

    One row represents the pair. `requester` is the person who asked; the
    addressee accepts or declines. Accepted rows are friendships regardless of
    who asked first.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    requester = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name="friend_requests_sent",
    )
    addressee = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name="friend_requests_received",
    )
    status = models.CharField(
        max_length=10,
        choices=FriendshipStatus.choices,
        default=FriendshipStatus.PENDING,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    responded_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "friendships"
        constraints = [
            models.UniqueConstraint(
                fields=("requester", "addressee"),
                name="friendships_unique",
            ),
            models.CheckConstraint(
                condition=~models.Q(requester=models.F("addressee")),
                name="friendships_no_self",
            ),
        ]
        indexes = [
            models.Index(fields=["addressee", "status"], name="friendships_inbox_idx"),
            models.Index(fields=["requester", "status"], name="friendships_sent_idx"),
        ]

    def __str__(self) -> str:
        return f"{self.requester_id} → {self.addressee_id} ({self.status})"


class ProfileLike(models.Model):
    """One member liking another member's profile, once per pair."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    profile = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name="likes_received",
    )
    liker = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name="likes_given",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "profile_likes"
        constraints = [
            models.UniqueConstraint(
                fields=("profile", "liker"),
                name="profile_likes_unique",
            ),
            models.CheckConstraint(
                condition=~models.Q(profile=models.F("liker")),
                name="profile_likes_no_self",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.liker_id} likes {self.profile_id}"


class ProfileView(models.Model):
    """A distinct member viewing a profile; repeats refresh the timestamp."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    profile = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name="views_received",
    )
    viewer = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name="views_given",
    )
    viewed_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "profile_views"
        constraints = [
            models.UniqueConstraint(
                fields=("profile", "viewer"),
                name="profile_views_unique",
            ),
            models.CheckConstraint(
                condition=~models.Q(profile=models.F("viewer")),
                name="profile_views_no_self",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.viewer_id} viewed {self.profile_id}"
