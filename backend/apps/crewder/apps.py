"""CREWDER — small groups built around completed plans."""
from django.apps import AppConfig


class CrewderConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.crewder"
    verbose_name = "CREWDER"
