from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_current_user
from app.models.models import ChiDoan, SinhVien, TaiKhoan, YeuCauHoSo
from app.schemas.student import ReviewRequestCreate, ReviewRequestOut, StudentMe, StudentMeUpdate

router = APIRouter(prefix="/api/students", tags=["students"])


def _get_sv(db: Session, user: TaiKhoan) -> SinhVien:
    sv = db.query(SinhVien).filter(SinhVien.ma_tai_khoan == user.ma_tai_khoan).first()
    if not sv:
        raise HTTPException(status_code=404, detail="Không tìm thấy hồ sơ sinh viên")
    return sv


@router.get("/me", response_model=StudentMe)
def get_me(user: TaiKhoan = Depends(get_current_user), db: Session = Depends(get_db)):
    sv = _get_sv(db, user)
    ten_cd = None
    if sv.ma_chi_doan:
        cd = db.query(ChiDoan).filter(ChiDoan.ma_chi_doan == sv.ma_chi_doan).first()
        ten_cd = cd.ten if cd else None
    return StudentMe(
        ma_sinh_vien=sv.ma_sinh_vien, mssv=sv.mssv, ho_ten=sv.ho_ten, email=sv.email,
        so_dien_thoai=sv.so_dien_thoai, dia_chi=sv.dia_chi, ma_chi_doan=sv.ma_chi_doan,
        ten_chi_doan=ten_cd, ngay_vao_doan=sv.ngay_vao_doan, trang_thai_doan=sv.trang_thai_doan,
    )


@router.put("/me", response_model=StudentMe)
def update_me(payload: StudentMeUpdate, user: TaiKhoan = Depends(get_current_user), db: Session = Depends(get_db)):
    sv = _get_sv(db, user)
    if payload.so_dien_thoai is not None:
        sv.so_dien_thoai = payload.so_dien_thoai
    if payload.email is not None:
        sv.email = payload.email.strip() or None
    if payload.dia_chi is not None:
        sv.dia_chi = payload.dia_chi.strip() or None
    db.commit()
    db.refresh(sv)
    return get_me(user, db)


@router.post("/me/review-requests", response_model=ReviewRequestOut)
def create_review_request(payload: ReviewRequestCreate, user: TaiKhoan = Depends(get_current_user), db: Session = Depends(get_db)):
    sv = _get_sv(db, user)
    # TODO (sau plan 1 tuần): đính kèm file minh chứng upload <=5MB.
    yc = YeuCauHoSo(ma_sinh_vien=sv.ma_sinh_vien, noi_dung=payload.noi_dung, trang_thai="CHO_DUYET")
    db.add(yc)
    db.commit()
    db.refresh(yc)
    return yc


@router.get("/me/review-requests", response_model=list[ReviewRequestOut])
def list_review_requests(user: TaiKhoan = Depends(get_current_user), db: Session = Depends(get_db)):
    sv = _get_sv(db, user)
    return (
        db.query(YeuCauHoSo)
        .filter(YeuCauHoSo.ma_sinh_vien == sv.ma_sinh_vien)
        .order_by(YeuCauHoSo.thoi_diem_gui.desc())
        .all()
    )
