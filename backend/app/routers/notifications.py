from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_current_user
from app.models.models import TaiKhoan, ThongBao

router = APIRouter(prefix="/api/notifications", tags=["notifications"])


@router.get("/me")
def list_my_notifications(
    user: TaiKhoan = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(ThongBao)
        .filter(ThongBao.ma_nguoi_nhan == user.ma_tai_khoan)
        .order_by(ThongBao.thoi_diem_tao.desc())
        .limit(50)
        .all()
    )
    unread = sum(1 for r in rows if not r.da_doc)
    return {
        "unread_count": unread,
        "items": [
            {
                "ma_thong_bao": r.ma_thong_bao,
                "tieu_de": r.tieu_de,
                "noi_dung": r.noi_dung,
                "loai": r.loai,
                "da_doc": r.da_doc,
                "thoi_diem_tao": r.thoi_diem_tao,
            }
            for r in rows
        ],
    }


@router.post("/{notif_id}/read")
def mark_notification_read(
    notif_id: int,
    user: TaiKhoan = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    tb = (
        db.query(ThongBao)
        .filter(ThongBao.ma_thong_bao == notif_id, ThongBao.ma_nguoi_nhan == user.ma_tai_khoan)
        .first()
    )
    if not tb:
        raise HTTPException(status_code=404, detail="Không tìm thấy thông báo")
    tb.da_doc = True
    db.commit()
    return {"message": "Đã đánh dấu đã đọc"}


@router.post("/read-all")
def mark_all_notifications_read(
    user: TaiKhoan = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    db.query(ThongBao).filter(
        ThongBao.ma_nguoi_nhan == user.ma_tai_khoan, ThongBao.da_doc.is_(False)
    ).update({"da_doc": True})
    db.commit()
    return {"message": "Đã đánh dấu tất cả thông báo là đã đọc"}
