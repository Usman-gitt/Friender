from django.contrib import admin

from .models import Plan, PlanMember


class PlanMemberInline(admin.TabularInline):
    model = PlanMember
    extra = 0
    autocomplete_fields = ("user",)
    fields = ("user", "role", "status", "joined_at")
    readonly_fields = ("joined_at",)


@admin.register(Plan)
class PlanAdmin(admin.ModelAdmin):
    list_display = (
        "title",
        "category",
        "host",
        "city",
        "starts_at",
        "join_policy",
        "status",
        "max_people",
        "is_demo",
    )
    list_filter = ("status", "join_policy", "category", "is_demo")
    search_fields = ("title", "host__handle", "place_label", "city", "country")
    date_hierarchy = "starts_at"
    autocomplete_fields = ("host",)
    inlines = (PlanMemberInline,)


@admin.register(PlanMember)
class PlanMemberAdmin(admin.ModelAdmin):
    list_display = ("plan", "user", "role", "status", "joined_at")
    list_filter = ("role", "status")
    autocomplete_fields = ("plan", "user")
    search_fields = ("plan__title", "user__handle", "user__display_name")
