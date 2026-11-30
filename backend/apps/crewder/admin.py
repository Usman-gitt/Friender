from django.contrib import admin

from .models import (
    Crewder,
    CrewderInvite,
    CrewderMember,
    CrewderMessage,
    CrewderPromptDismissal,
    CrewderRead,
)


@admin.register(Crewder)
class CrewderAdmin(admin.ModelAdmin):
    list_display = ("name", "owner", "visibility", "max_members", "badge", "created_at")
    list_filter = ("visibility", "badge")
    search_fields = ("name", "owner__handle")


@admin.register(CrewderMember)
class CrewderMemberAdmin(admin.ModelAdmin):
    list_display = ("crewder", "user", "is_owner", "rank_points", "joined_at")
    search_fields = ("crewder__name", "user__handle")


@admin.register(CrewderInvite)
class CrewderInviteAdmin(admin.ModelAdmin):
    list_display = ("crewder", "invitee", "inviter", "status", "created_at")


@admin.register(CrewderMessage)
class CrewderMessageAdmin(admin.ModelAdmin):
    list_display = ("crewder", "author", "created_at", "body_preview")

    @admin.display(description="Body")
    def body_preview(self, obj):
        return obj.body[:60]


@admin.register(CrewderPromptDismissal)
class CrewderPromptDismissalAdmin(admin.ModelAdmin):
    list_display = ("user", "plan", "completed_count", "created_at")


@admin.register(CrewderRead)
class CrewderReadAdmin(admin.ModelAdmin):
    list_display = ("crewder", "user", "last_read_at")
