"""File validation (magic bytes) and hybrid storage (Cloudinary + local fallback).

When CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET are set,
uploaded files (images, PDFs, SVG certificates) are uploaded to Cloudinary via
signed REST API using Python's standard library (zero extra dependencies) and
stored permanently as HTTPS URLs. Otherwise, files are saved locally under
`backend/uploads/<folder>/<filename>`.
"""

import hashlib
import json
import logging
from pathlib import Path
import time
import urllib.error
import urllib.request
import uuid

from app.core.config import settings

logger = logging.getLogger(__name__)

UPLOAD_ROOT = Path(__file__).resolve().parents[2] / "uploads"

CONTENT_TYPES = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
    ".pdf": "application/pdf",
    ".svg": "image/svg+xml",
}


def validate_file_magic_bytes(content: bytes, ext: str) -> bool:
    """Verify the actual binary header matches the declared file extension."""
    ext = ext.lower()
    if not content:
        return False
    if ext in (".jpg", ".jpeg"):
        return content.startswith(b"\xff\xd8\xff")
    if ext == ".png":
        return content.startswith(b"\x89PNG\r\n\x1a\n")
    if ext == ".webp":
        return len(content) >= 12 and content[:4] == b"RIFF" and content[8:12] == b"WEBP"
    if ext == ".pdf":
        return content.startswith(b"%PDF-")
    if ext == ".svg":
        head = content[:512].lstrip()
        return head.startswith(b"<svg") or head.startswith(b"<?xml")
    return False


def is_cloudinary_enabled() -> bool:
    return bool(
        settings.cloudinary_cloud_name.strip()
        and settings.cloudinary_api_key.strip()
        and settings.cloudinary_api_secret.strip()
    )


def _upload_to_cloudinary(content: bytes, folder: str, filename: str) -> str:
    cloud_name = settings.cloudinary_cloud_name.strip()
    api_key = settings.cloudinary_api_key.strip()
    api_secret = settings.cloudinary_api_secret.strip()
    prefix = settings.cloudinary_folder_prefix.strip().strip("/") or "qlclb_ptit"
    full_folder = f"{prefix}/{folder}"

    ext = Path(filename).suffix.lower()
    content_type = CONTENT_TYPES.get(ext, "application/octet-stream")
    # PDF dùng resource_type=raw để tránh bị Cloudinary xử lý như ảnh raster; ảnh/SVG dùng image/auto
    resource_type = "raw" if ext == ".pdf" else "auto"
    timestamp = str(int(time.time()))

    params_to_sign = f"folder={full_folder}&timestamp={timestamp}{api_secret}"
    signature = hashlib.sha1(params_to_sign.encode("utf-8")).hexdigest()

    boundary = f"----QLCLBFormBoundary{uuid.uuid4().hex}"
    fields = {
        "api_key": api_key,
        "timestamp": timestamp,
        "folder": full_folder,
        "signature": signature,
    }

    body = bytearray()
    for name, value in fields.items():
        body.extend(f"--{boundary}\r\n".encode("utf-8"))
        body.extend(f'Content-Disposition: form-data; name="{name}"\r\n\r\n'.encode("utf-8"))
        body.extend(f"{value}\r\n".encode("utf-8"))

    body.extend(f"--{boundary}\r\n".encode("utf-8"))
    body.extend(
        f'Content-Disposition: form-data; name="file"; filename="{filename}"\r\n'.encode("utf-8")
    )
    body.extend(f"Content-Type: {content_type}\r\n\r\n".encode("utf-8"))
    body.extend(content)
    body.extend(f"\r\n--{boundary}--\r\n".encode("utf-8"))

    url = f"https://api.cloudinary.com/v1_1/{cloud_name}/{resource_type}/upload"
    req = urllib.request.Request(
        url,
        data=bytes(body),
        headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=25) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
            secure_url = payload.get("secure_url")
            if not secure_url:
                raise RuntimeError("Cloudinary không trả về secure_url")
            return str(secure_url)
    except urllib.error.HTTPError as exc:
        err_body = exc.read().decode("utf-8", errors="ignore")
        logger.error("Cloudinary HTTP error %s: %s", exc.code, err_body)
        raise RuntimeError("Tải tệp lên dịch vụ lưu trữ thất bại") from exc
    except Exception as exc:
        logger.exception("Cloudinary upload failed")
        raise RuntimeError("Tải tệp lên dịch vụ lưu trữ thất bại") from exc


def save_file(content: bytes, folder: str, filename: str) -> str:
    """Save file to Cloudinary (if configured) or local `uploads/<folder>/<filename>`."""
    if is_cloudinary_enabled():
        return _upload_to_cloudinary(content, folder, filename)

    target_dir = UPLOAD_ROOT / folder
    target_dir.mkdir(parents=True, exist_ok=True)
    (target_dir / filename).write_bytes(content)
    return f"/uploads/{folder}/{filename}"
