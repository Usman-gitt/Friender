"""Turn DRF's many error shapes into one predictable envelope.

    { "error": { "code": "plan_full", "message": "This plan is full" } }
"""
from typing import Any

from rest_framework import status
from rest_framework.exceptions import APIException, ValidationError
from rest_framework.views import exception_handler


class Conflict(APIException):
    """HTTP 409 for requests that clash with the current state."""

    status_code = status.HTTP_409_CONFLICT
    default_code = "conflict"


def _flatten_message(data: Any) -> str:
    if isinstance(data, str):
        return data
    if isinstance(data, list):
        return _flatten_message(data[0]) if data else "Request failed"
    if isinstance(data, dict):
        if "detail" in data:
            return _flatten_message(data["detail"])
        for value in data.values():
            return _flatten_message(value)
    return "Request failed"


def _code_for(exc: Exception) -> str:
    if isinstance(exc, ValidationError):
        return "validation_error"
    if isinstance(exc, APIException):
        codes = exc.get_codes()
        if isinstance(codes, str):
            return codes
        if isinstance(codes, list) and codes:
            first = codes[0]
            return first if isinstance(first, str) else "error"
        if isinstance(codes, dict):
            for value in codes.values():
                nested = value[0] if isinstance(value, list) and value else value
                if isinstance(nested, str):
                    return nested
    return "error"


def api_exception_handler(exc: Exception, context: dict) -> Any:
    response = exception_handler(exc, context)
    if response is None:
        return None

    response.data = {
        "error": {
            "code": _code_for(exc),
            "message": _flatten_message(response.data),
        }
    }
    return response
