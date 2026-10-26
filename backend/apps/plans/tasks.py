from datetime import timedelta

from celery import shared_task
from django.db.models import DateTimeField, ExpressionWrapper, F
from django.utils import timezone

from .models import Plan, PlanStatus


@shared_task(name="apps.plans.tasks.mark_completed_plans")
def mark_completed_plans() -> int:
    """Move finished plans out of every feed. Run by Celery beat every 5 min."""
    now = timezone.now()
    queryset = Plan.objects.annotate(
        ends_at=ExpressionWrapper(
            F("starts_at") + F("duration_min") * timedelta(minutes=1),
            output_field=DateTimeField(),
        )
    )
    ids = list(
        queryset.filter(
            status__in=[PlanStatus.OPEN, PlanStatus.FULL],
            ends_at__lt=now,
        ).values_list("id", flat=True)
    )
    if not ids:
        return 0
    return Plan.objects.filter(id__in=ids).update(status=PlanStatus.COMPLETED)
