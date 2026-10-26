from rest_framework import serializers

from .models import Category


class CategorySerializer(serializers.ModelSerializer):
    sortOrder = serializers.IntegerField(source="sort_order", read_only=True)

    class Meta:
        model = Category
        fields = ("id", "label", "emoji", "accent", "sortOrder")
