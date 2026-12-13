"""Plan photo URLs and upload constraints."""
import os
import uuid

MAX_PLAN_PHOTOS = 5
MAX_PLAN_PHOTO_BYTES = 8 * 1024 * 1024
PLAN_PHOTO_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
PLAN_PHOTO_MIME_TYPES = {
    "image/jpeg",
    "image/png",
    "image/webp",
}


def plan_photo_upload_path(instance, filename: str) -> str:
    """One file per upload; the plan id groups the folder."""
    extension = os.path.splitext(filename)[1].lower() or ".jpg"
    return f"plans/{instance.plan_id}/{uuid.uuid4().hex}{extension}"


def photo_url(photo) -> str | None:
    """Same-origin media path with a version so replacements show up."""
    if not photo.image:
        return None
    version = int(photo.created_at.timestamp()) if photo.created_at else 0
    return f"{photo.image.url}?v={version}"


def photo_payload(photo) -> dict:
    return {
        "id": str(photo.id),
        "url": photo_url(photo),
        "position": photo.position,
    }
