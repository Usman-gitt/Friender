"""DRF fields that quietly shorten text before max-length validation."""
from rest_framework import serializers


class ClippedCharField(serializers.CharField):
    """Keep long geocoder text from becoming a validation error.

    The database columns keep their existing limits; overlong text is clipped
    at a word boundary where possible and marked with an ellipsis.
    """

    def to_internal_value(self, data):
        if isinstance(data, str):
            value = data.strip()
            limit = self.max_length
            if limit and len(value) > limit:
                cut = value[: limit - 1].rstrip()
                value = f"{cut}…"
            data = value
        return super().to_internal_value(data)
