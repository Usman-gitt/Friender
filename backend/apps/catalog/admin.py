from django.contrib import admin

from .models import Category


@admin.register(Category)
class CategoryAdmin(admin.ModelAdmin):
    list_display = ("id", "label", "emoji", "sort_order")
    ordering = ("sort_order", "id")
