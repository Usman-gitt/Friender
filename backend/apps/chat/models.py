import uuid

from django.conf import settings
from django.db import models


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
