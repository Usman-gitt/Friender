import uuid

from django.conf import settings
from django.contrib.gis.db import models as gis_models
from django.contrib.postgres.indexes import GistIndex
from django.core.validators import validate_image_file_extension
from django.db import models

from .photos import plan_photo_upload_path


class PlanStatus(models.TextChoices):
    OPEN = "open", "Open"
    FULL = "full", "Full"
    CANCELLED = "cancelled", "Cancelled"
    COMPLETED = "completed", "Completed"


class JoinPolicy(models.TextChoices):
    OPEN = "open", "Open to everyone"
    APPROVAL = "approval", "Ask to join"


class MemberRole(models.TextChoices):
    HOST = "host", "Host"
    MEMBER = "member", "Member"


class MemberStatus(models.TextChoices):
    PENDING = "pending", "Pending"
    JOINED = "joined", "Joined"
    WAITLISTED = "waitlisted", "Waitlisted"
    DECLINED = "declined", "Declined"
    LEFT = "left", "Left"


class Plan(models.Model):
    """An activity posted by a host for people nearby to join."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    host = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="hosted_plans",
    )
    category = models.ForeignKey(
        "catalog.Category",
        on_delete=models.PROTECT,
        related_name="plans",
    )
    title = models.CharField(max_length=70)
    description = models.CharField(max_length=240, blank=True, default="")
    location = gis_models.PointField(geography=True, srid=4326)
    place_label = models.CharField(max_length=60, default="Near you")
    city = models.CharField(max_length=80, default="Warsaw")
    country = models.CharField(max_length=80, default="Poland")
    area_label = models.CharField(max_length=80, blank=True, default="")
    address = models.CharField(max_length=160, blank=True, default="")
    join_policy = models.CharField(
        max_length=12,
        choices=JoinPolicy.choices,
        default=JoinPolicy.OPEN,
    )
    starts_at = models.DateTimeField()
    duration_min = models.PositiveSmallIntegerField(default=120)
    max_people = models.PositiveSmallIntegerField(default=6)
    status = models.CharField(
        max_length=16,
        choices=PlanStatus.choices,
        default=PlanStatus.OPEN,
    )
    # Set when the host answers "still on" in the completion prompt: the
    # question is hidden until this moment, then asked again.
    host_prompt_snoozed_until = models.DateTimeField(null=True, blank=True)
    is_demo = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "plans"
        ordering = ["starts_at"]
        indexes = [
            GistIndex(fields=["location"], name="plans_location_gix"),
            models.Index(
                fields=["starts_at"],
                name="plans_upcoming_idx",
                condition=models.Q(status__in=["open", "full"]),
            ),
            models.Index(fields=["host", "-starts_at"], name="plans_host_idx"),
            models.Index(
                fields=["category", "starts_at"],
                name="plans_category_idx",
                condition=models.Q(status__in=["open", "full"]),
            ),
            models.Index(fields=["city", "starts_at"], name="plans_city_idx"),
        ]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(duration_min__gte=15) & models.Q(duration_min__lte=720),
                name="plans_duration_range",
            ),
            models.CheckConstraint(
                condition=models.Q(max_people__gte=2) & models.Q(max_people__lte=50),
                name="plans_max_people_range",
            ),
            models.CheckConstraint(
                condition=models.Q(status__in=["open", "full", "cancelled", "completed"]),
                name="plans_status_valid",
            ),
            models.CheckConstraint(
                condition=models.Q(join_policy__in=["open", "approval"]),
                name="plans_join_policy_valid",
            ),
        ]

    def __str__(self) -> str:
        return self.title


class PlanMember(models.Model):
    """Join table. The host always has a row with role='host'."""

    plan = models.ForeignKey(Plan, on_delete=models.CASCADE, related_name="members")
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="plan_memberships",
    )
    role = models.CharField(
        max_length=8,
        choices=MemberRole.choices,
        default=MemberRole.MEMBER,
    )
    status = models.CharField(
        max_length=12,
        choices=MemberStatus.choices,
        default=MemberStatus.JOINED,
    )
    joined_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "plan_members"
        constraints = [
            models.UniqueConstraint(
                fields=("plan", "user"),
                name="plan_members_unique",
            ),
            models.UniqueConstraint(
                fields=("plan",),
                condition=models.Q(role="host"),
                name="plan_members_one_host_idx",
            ),
        ]
        indexes = [
            models.Index(fields=["user", "status"], name="plan_members_user_idx"),
            models.Index(fields=["plan", "status"], name="plan_members_plan_idx"),
        ]

    def __str__(self) -> str:
        return f"{self.user_id} in {self.plan_id} ({self.status})"


class PlanPhoto(models.Model):
    """A photo of the event/place, uploaded by the host (max 5)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    plan = models.ForeignKey(Plan, on_delete=models.CASCADE, related_name="photos")
    image = models.FileField(
        upload_to=plan_photo_upload_path,
        validators=[validate_image_file_extension],
    )
    position = models.PositiveSmallIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "plan_photos"
        ordering = ["position", "created_at"]
        indexes = [
            models.Index(fields=["plan", "position"], name="plan_photos_plan_idx"),
        ]

    def __str__(self) -> str:
        return f"photo {self.position} of {self.plan_id}"
