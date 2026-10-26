from django.db.models.signals import post_save
from django.dispatch import receiver

from .models import MemberRole, MemberStatus, Plan, PlanMember


@receiver(post_save, sender=Plan)
def add_host_as_member(sender, instance: Plan, created: bool, **kwargs):
    """The host always counts as a member, so capacity maths stays simple."""
    if not created:
        return
    PlanMember.objects.get_or_create(
        plan=instance,
        user=instance.host,
        defaults={"role": MemberRole.HOST, "status": MemberStatus.JOINED},
    )
