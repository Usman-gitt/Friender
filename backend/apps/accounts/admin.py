from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin
from django.contrib.auth.forms import UserChangeForm, UserCreationForm

from .models import Friendship, User, UserInterest


class UserInterestInline(admin.TabularInline):
    model = UserInterest
    extra = 0
    fields = ("category",)


class FrienderUserCreationForm(UserCreationForm):
    class Meta(UserCreationForm.Meta):
        model = User
        fields = ("email", "handle", "display_name")


class FrienderUserChangeForm(UserChangeForm):
    class Meta(UserChangeForm.Meta):
        model = User
        fields = "__all__"


@admin.register(User)
class UserAdmin(BaseUserAdmin):
    form = FrienderUserChangeForm
    add_form = FrienderUserCreationForm
    inlines = (UserInterestInline,)
    ordering = ("handle",)
    list_display = ("handle", "display_name", "email", "radius_m", "is_active", "is_staff")
    search_fields = ("handle", "display_name", "email")
    readonly_fields = ("created_at", "updated_at", "date_joined", "last_login")
    fieldsets = (
        (None, {"fields": ("email", "password")}),
        (
            "Friender profile",
            {
                "fields": (
                    "handle",
                    "display_name",
                    "avatar_emoji",
                    "avatar_color",
                    "bio",
                    "birth_date",
                    "location",
                    "location_label",
                    "radius_m",
                )
            },
        ),
        ("Permissions", {"fields": ("is_active", "is_staff", "is_superuser", "groups", "user_permissions")}),
        ("Dates", {"fields": ("date_joined", "last_login", "created_at", "updated_at")}),
    )
    add_fieldsets = (
        (
            None,
            {
                "classes": ("wide",),
                "fields": ("email", "handle", "display_name", "password1", "password2"),
            },
        ),
    )


@admin.register(UserInterest)
class UserInterestAdmin(admin.ModelAdmin):
    list_display = ("user", "category")
    autocomplete_fields = ("user",)


@admin.register(Friendship)
class FriendshipAdmin(admin.ModelAdmin):
    list_display = ("requester", "addressee", "status", "created_at", "responded_at")
    list_filter = ("status", "created_at")
    search_fields = ("requester__handle", "addressee__handle")
    autocomplete_fields = ("requester", "addressee")
    readonly_fields = ("created_at", "responded_at")
