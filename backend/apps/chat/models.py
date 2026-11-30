import uuid

from django.conf import settings
from django.db import models
from django.utils import timezone


class PlanMessage(models.Model):
    """A message in a plan's group chat, delivered over Channels."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    plan = models.ForeignKey(
        "plans.Plan",
        on_delete=models.CASCADE,
        related_name="messages",
    )
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="plan_messages",
    )
    body = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "plan_messages"
        ordering = ["created_at"]
        indexes = [
            models.Index(fields=["plan", "created_at"], name="plan_messages_plan_idx"),
        ]

    def __str__(self) -> str:
        return f"{self.author_id}: {self.body[:40]}"


class DirectConversation(models.Model):
    """A private one-to-one thread between two friends.

    `user_a`/`user_b` are stored in UUID order so a pair can never produce two
    conversations, whichever friend opens the chat first.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user_a = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="dm_conversations_a",
    )
    user_b = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="dm_conversations_b",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "direct_conversations"
        constraints = [
            models.UniqueConstraint(
                fields=("user_a", "user_b"),
                name="direct_conversations_unique",
            ),
            models.CheckConstraint(
                condition=~models.Q(user_a=models.F("user_b")),
                name="direct_conversations_no_self",
            ),
        ]
        indexes = [
            models.Index(fields=["user_a"], name="direct_conversations_a_idx"),
            models.Index(fields=["user_b"], name="direct_conversations_b_idx"),
        ]

    def other_user(self, user):
        return self.user_b if self.user_a_id == user.id else self.user_a

    def includes(self, user) -> bool:
        return user.id in (self.user_a_id, self.user_b_id)

    def __str__(self) -> str:
        return f"{self.user_a_id} ↔ {self.user_b_id}"


class DirectMessageKind(models.TextChoices):
    TEXT = "text", "Text"
    INVITE = "invite", "Plan invite"
    CREWDER = "crewder", "Crewder invite"


class DirectMessage(models.Model):
    """A private message, optionally carrying an event invite embed."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    conversation = models.ForeignKey(
        DirectConversation,
        on_delete=models.CASCADE,
        related_name="messages",
    )
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="direct_messages",
    )
    body = models.TextField(blank=True, default="")
    kind = models.CharField(
        max_length=8,
        choices=DirectMessageKind.choices,
        default=DirectMessageKind.TEXT,
    )
    plan = models.ForeignKey(
        "plans.Plan",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="direct_invites",
    )
    crewder = models.ForeignKey(
        "crewder.Crewder",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="direct_invites",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "direct_messages"
        ordering = ["created_at"]
        indexes = [
            models.Index(
                fields=["conversation", "created_at"],
                name="dm_messages_conv_idx",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.author_id}: {self.body[:40] or self.kind}"


class ConversationRead(models.Model):
    """How far a participant has read, used for unread badges."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    conversation = models.ForeignKey(
        DirectConversation,
        on_delete=models.CASCADE,
        related_name="reads",
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="conversation_reads",
    )
    last_read_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = "conversation_reads"
        constraints = [
            models.UniqueConstraint(
                fields=("conversation", "user"),
                name="conversation_reads_unique",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.user_id} read {self.conversation_id}"
