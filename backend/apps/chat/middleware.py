"""JWT authentication for Channels WebSocket connections."""
from urllib.parse import parse_qs

from channels.db import database_sync_to_async
from django.contrib.auth.models import AnonymousUser
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import AccessToken

from apps.accounts.models import User


@database_sync_to_async
def _get_user(user_id):
    try:
        return User.objects.get(pk=user_id, is_active=True)
    except (User.DoesNotExist, DjangoValidationError, ValueError, TypeError):
        return AnonymousUser()


class JWTAuthMiddleware:
    """Read `?token=<access>` or an Authorization: Bearer header."""

    def __init__(self, inner):
        self.inner = inner

    async def __call__(self, scope, receive, send):
        scope = dict(scope)
        token = None

        query = parse_qs(scope.get("query_string", b"").decode())
        values = query.get("token")
        if values:
            token = values[0]

        if not token:
            headers = dict(scope.get("headers", []))
            raw = headers.get(b"authorization", b"").decode()
            if raw.lower().startswith("bearer "):
                token = raw[7:].strip()

        if token:
            try:
                access = AccessToken(token)
                scope["user"] = await _get_user(access["user_id"])
            except (TokenError, KeyError):
                scope["user"] = AnonymousUser()
        else:
            scope["user"] = AnonymousUser()

        return await self.inner(scope, receive, send)
