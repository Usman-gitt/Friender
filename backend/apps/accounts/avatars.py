"""Profile photo URLs and upload constraints."""
import os

MAX_AVATAR_BYTES = 5 * 1024 * 1024
AVATAR_EXTENSIONS = {".jpg", ".jpeg", ".png", ".gif", ".webp"}
AVATAR_MIME_TYPES = {
    "image/jpeg",
    "image/png",
    "image/gif",
    "image/webp",
}


def avatar_upload_path(instance, filename: str) -> str:
    """One stable file name per account; the old file is deleted on replace."""
    extension = os.path.splitext(filename)[1].lower() or ".jpg"
    return f"avatars/{instance.id}{extension}"


def avatar_url(user) -> str | None:
    """Return a cache-busted same-origin media path, or null for the default.

    The file name is stable per account, so a version query is essential:
    otherwise the browser keeps showing the previous photo after an upload.
    """
    if not user.avatar:
        return None
    version = int(user.updated_at.timestamp()) if user.updated_at else 0
    return f"{user.avatar.url}?v={version}"
