import uuid

import django.db.models.deletion
from django.conf import settings
from django.contrib.gis.db.models.fields import PointField
from django.contrib.postgres.indexes import GistIndex
from django.db import migrations, models


class Migration(migrations.Migration):
    initial = True

    dependencies = [
        ("catalog", "0001_initial"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name="Plan",
            fields=[
                (
                    "id",
                    models.UUIDField(
                        default=uuid.uuid4,
                        editable=False,
                        primary_key=True,
                        serialize=False,
                    ),
                ),
                ("title", models.CharField(max_length=70)),
                (
                    "description",
                    models.CharField(blank=True, default="", max_length=240),
                ),
                ("location", PointField(geography=True, srid=4326)),
                (
                    "place_label",
                    models.CharField(default="Near you", max_length=60),
                ),
                ("starts_at", models.DateTimeField()),
                ("duration_min", models.PositiveSmallIntegerField(default=120)),
                ("max_people", models.PositiveSmallIntegerField(default=6)),
                (
                    "status",
                    models.CharField(
                        choices=[
                            ("open", "Open"),
                            ("full", "Full"),
                            ("cancelled", "Cancelled"),
                            ("completed", "Completed"),
                        ],
                        default="open",
                        max_length=16,
                    ),
                ),
                ("is_demo", models.BooleanField(default=False)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                (
                    "category",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.PROTECT,
                        related_name="plans",
                        to="catalog.category",
                    ),
                ),
                (
                    "host",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="hosted_plans",
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
            ],
            options={
                "db_table": "plans",
                "ordering": ["starts_at"],
                "indexes": [
                    GistIndex(fields=["location"], name="plans_location_gix"),
                    models.Index(
                        condition=models.Q(("status__in", ["open", "full"])),
                        fields=["starts_at"],
                        name="plans_upcoming_idx",
                    ),
                    models.Index(
                        fields=["host", "-starts_at"], name="plans_host_idx"
                    ),
                    models.Index(
                        condition=models.Q(("status__in", ["open", "full"])),
                        fields=["category", "starts_at"],
                        name="plans_category_idx",
                    ),
                ],
                "constraints": [
                    models.CheckConstraint(
                        condition=models.Q(
                            ("duration_min__gte", 15), ("duration_min__lte", 720)
                        ),
                        name="plans_duration_range",
                    ),
                    models.CheckConstraint(
                        condition=models.Q(
                            ("max_people__gte", 2), ("max_people__lte", 50)
                        ),
                        name="plans_max_people_range",
                    ),
                    models.CheckConstraint(
                        condition=models.Q(
                            (
                                "status__in",
                                ["open", "full", "cancelled", "completed"],
                            )
                        ),
                        name="plans_status_valid",
                    ),
                ],
            },
        ),
        migrations.CreateModel(
            name="PlanMember",
            fields=[
                (
                    "id",
                    models.BigAutoField(
                        auto_created=True,
                        primary_key=True,
                        serialize=False,
                        verbose_name="ID",
                    ),
                ),
                (
                    "role",
                    models.CharField(
                        choices=[("host", "Host"), ("member", "Member")],
                        default="member",
                        max_length=8,
                    ),
                ),
                (
                    "status",
                    models.CharField(
                        choices=[
                            ("joined", "Joined"),
                            ("waitlisted", "Waitlisted"),
                            ("left", "Left"),
                        ],
                        default="joined",
                        max_length=12,
                    ),
                ),
                ("joined_at", models.DateTimeField(auto_now_add=True)),
                (
                    "plan",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="members",
                        to="plans.plan",
                    ),
                ),
                (
                    "user",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="plan_memberships",
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
            ],
            options={
                "db_table": "plan_members",
                "constraints": [
                    models.UniqueConstraint(
                        fields=("plan", "user"),
                        name="plan_members_unique",
                    ),
                    models.UniqueConstraint(
                        condition=models.Q(("role", "host")),
                        fields=("plan",),
                        name="plan_members_one_host_idx",
                    ),
                ],
                "indexes": [
                    models.Index(
                        fields=["user", "status"], name="plan_members_user_idx"
                    )
                ],
            },
        ),
    ]
