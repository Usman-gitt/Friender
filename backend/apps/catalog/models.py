from django.db import models


class Category(models.Model):
    """Fixed list of activities used by the feed and onboarding chips."""

    id = models.CharField(primary_key=True, max_length=32)
    label = models.CharField(max_length=40)
    emoji = models.CharField(max_length=8)
    accent = models.CharField(max_length=9, help_text="Hex colour used for map pins.")
    sort_order = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = "categories"
        ordering = ["sort_order", "id"]
        verbose_name_plural = "categories"

    def __str__(self) -> str:
        return self.label
