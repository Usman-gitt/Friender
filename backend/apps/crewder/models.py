import uuid

from django.conf import settings
from django.db import models
from django.utils import timezone


class CrewderVisibility(models.TextChoices):
    OPEN = "open", "Open to everyone"
    INVITE = "invite", "Invite only"


class CrewderBadge(models.TextChoices):
    LEAF = "leaf", "Leaf"
    FLAME = "flame", "Flame"
    STAR = "star", "Star"
    MOON = "moon", "Moon"
    BOLT = "bolt", "Bolt"
    WAVE = "wave", "Wave"
    PEAK = "peak", "Peak"
    COFFEE = "coffee", "Coffee"
    COMPASS = "compass", "Compass"
    SPARK = "spark", "Spark"
    SHIELD = "shield", "Shield"
    CROWN = "crown", "Crown"


class Crewder(models.Model):
    """A group of 4–12 people who meet at plans together."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="crewder_owned",
    )
    name = models.CharField(max_length=32)
    description = models.CharField(max_length=160, blank=True, default="")
    max_members = models.PositiveSmallIntegerField(default=8)
    visibility = models.CharField(
        max_length=10,
        choices=CrewderVisibility.choices,
        default=CrewderVisibility.OPEN,
    )
    badge = models.CharField(
        max_length=12,
        choices=CrewderBadge.choices,
        blank=True,
        default="",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "crewders"
        constraints = [
            models.CheckConstraint(
                condition=models.Q(max_members__gte=4) & models.Q(max_members__lte=12),
                name="crewder_size_bounds",
            ),
        ]
        indexes = [
            models.Index(fields=["visibility"], name="crewder_visibility_idx"),
        ]

    def __str__(self) -> str:
        return self.name

    def is_full(self) -> bool:
        return self.members.count() >= self.max_members


class CrewderMember(models.Model):
    """Membership, rank points and role inside one CREWDER."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    crewder = models.ForeignKey(Crewder, on_delete=models.CASCADE, related_name="members")
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="crewder_memberships",
    )
    is_owner = models.BooleanField(default=False)
    rank_points = models.PositiveIntegerField(default=0)
    joined_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "crewder_members"
        constraints = [
            models.UniqueConstraint(
                fields=("crewder", "user"), name="crewder_member_unique"
            ),
        ]

    def __str__(self) -> str:
        return f"{self.user_id} in {self.crewder_id}"


class CrewderInvite(models.Model):
    """Owner-issued invitation to a specific member."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    crewder = models.ForeignKey(Crewder, on_delete=models.CASCADE, related_name="invites")
    inviter = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="crewder_invites_sent",
    )
    invitee = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="crewder_invites_received",
    )
    status = models.CharField(
        max_length=10,
        default="pending",
        choices=(
            ("pending", "Pending"),
            ("accepted", "Accepted"),
            ("declined", "Declined"),
        ),
    )
    expires_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "crewder_invites"
        constraints = [
            models.UniqueConstraint(
                fields=("crewder", "invitee"), name="crewder_invite_unique"
            ),
        ]


class CrewderMessage(models.Model):
    """Group chat for one CREWDER. Never counted towards achievements."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    crewder = models.ForeignKey(Crewder, on_delete=models.CASCADE, related_name="messages")
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="crewder_messages",
    )
    body = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "crewder_messages"
        ordering = ["created_at"]
        indexes = [
            models.Index(
                fields=["crewder", "created_at"], name="crewder_messages_idx"
            ),
        ]

    def __str__(self) -> str:
        return f"{self.author_id}: {self.body[:40]}"


class CrewderRead(models.Model):
    """How far a member has read their CREWDER's chat."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    crewder = models.ForeignKey(Crewder, on_delete=models.CASCADE, related_name="reads")
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="crewder_reads"
    )
    last_read_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = "crewder_reads"
        constraints = [
            models.UniqueConstraint(
                fields=("crewder", "user"), name="crewder_read_unique"
            ),
        ]

    def __str__(self) -> str:
        return f"{self.user_id} read {self.crewder_id}"


class CrewderCooldown(models.Model):
    """Last membership-changing action, used for the 1-hour cool-down."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="crewder_cooldown",
    )
    last_change_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "crewder_cooldowns"

    def __str__(self) -> str:
        return f"{self.user_id} cooldown"


class CrewderPromptDismissal(models.Model):
    """A member said 'no thanks' at a given completed-event count."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="crewder_prompt_dismissals",
    )
    plan = models.ForeignKey(
        "plans.Plan",
        on_delete=models.CASCADE,
        related_name="crewder_prompt_dismissals",
    )
    completed_count = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "crewder_prompt_dismissals"
        constraints = [
            models.UniqueConstraint(fields=("user", "plan"), name="crewder_prompt_dismiss_unique"),
        ]
