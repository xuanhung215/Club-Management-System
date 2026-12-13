from pathlib import Path
import uuid

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status

from app.core.deps import get_current_user
from app.models.models import TaiKhoan
from app.utils.storage import save_file, validate_file_magic_bytes

router = APIRouter(prefix="/api/uploads", tags=["uploads"])

ALLOWED_FOLDERS = {"events", "clubs", "speakers", "posts", "review_requests", "general"}
ALLOWED_EXTS = {".jpg", ".jpeg", ".png", ".webp", ".pdf"}
MAX_SIZE_BYTES = 5 * 1024 * 1024  # 5MB


@router.post("/image")
async def upload_image(
    file: UploadFile = File(...),
    folder: str = Form(default="general"),
    user: TaiKhoan = Depends(get_current_user),
):
    safe_folder = folder if folder in ALLOWED_FOLDERS else "general"
    orig_name = file.filename or "image.png"
    ext = Path(orig_name).suffix.lower()
    if ext not in ALLOWED_EXTS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Chỉ chấp nhận tệp định dạng JPG, PNG, WEBP hoặc PDF",
        )

    content = await file.read()
    if len(content) == 0:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Tệp ảnh trống")
    if len(content) > MAX_SIZE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Kích thước ảnh không được vượt quá 5MB",
        )
    if not validate_file_magic_bytes(content, ext):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Nội dung tệp không khớp với định dạng JPG, PNG, WEBP hoặc PDF hợp lệ",
        )

    filename = f"{uuid.uuid4().hex}{ext}"
    try:
        file_url = save_file(content, safe_folder, filename)
    except RuntimeError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc))

    return {"url": file_url, "filename": filename}
