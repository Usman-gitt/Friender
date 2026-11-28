from django.contrib import admin

from .models import (
    ConversationRead,
    DirectConversation,
    DirectMessage,
    PlanMessage,
)


@admin.register(PlanMessage)
class PlanMessageAdmin(admin.ModelAdmin):
    list_display = ("plan", "author", "created_at", "body_preview")
    list_filter = ("created_at",)
    search_fields = ("body", "author__handle", "plan__title")
    readonly_fields = ("created_at",)

    @admin.display(description="Body")
    def body_preview(self, obj: PlanMessage) -> str:
        return obj.body[:60]


@admin.register(DirectConversation)
class DirectConversationAdmin(admin.ModelAdmin):
    list_display = ("user_a", "user_b", "created_at", "updated_at")
    search_fields = ("user_a__handle", "user_b__handle")
    autocomplete_fields = ("user_a", "user_b")
    readonly_fields = ("created_at", "updated_at")


@admin.register(DirectMessage)
class DirectMessageAdmin(admin.ModelAdmin):
    list_display = ("conversation", "author", "kind", "created_at", "body_preview")
    list_filter = ("kind", "created_at")
    search_fields = ("body", "author__handle")
    autocomplete_fields = ("conversation", "author", "plan")
    readonly_fields = ("created_at",)

    @admin.display(description="Body")
    def body_preview(self, obj: DirectMessage) -> str:
        return obj.body[:60] or "—"


@admin.register(ConversationRead)
class ConversationReadAdmin(admin.ModelAdmin):
    list_display = ("conversation", "user", "last_read_at")
    autocomplete_fields = ("conversation", "user")
