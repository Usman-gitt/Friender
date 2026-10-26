from rest_framework import serializers

from apps.accounts.serializers import UserSummarySerializer

from .models import PlanMessage


class PlanMessageSerializer(serializers.ModelSerializer):
    planId = serializers.UUIDField(source="plan_id", read_only=True)
    authorId = serializers.UUIDField(source="author_id", read_only=True)
    author = UserSummarySerializer(read_only=True)
    createdAt = serializers.DateTimeField(source="created_at", read_only=True)

    class Meta:
        model = PlanMessage
        fields = ("id", "planId", "authorId", "author", "body", "createdAt")
        read_only_fields = fields
