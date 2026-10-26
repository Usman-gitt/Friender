from django.contrib import admin

from .models import PlanMessage


@admin.register(PlanMessage)
class PlanMessageAdmin(admin.ModelAdmin):
    list_display = ("plan", "author", "created_at", "body_preview")
    list_filter = ("created_at",)
    search_fields = ("body", "author__handle", "plan__title")
    readonly_fields = ("created_at",)

    @admin.display(description="Body")
    def body_preview(self, obj: PlanMessage) -> str:
        return obj.body[:60]
