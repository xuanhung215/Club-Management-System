from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session, joinedload

from app.core.database import get_db
from app.core.security import decode_access_token
from app.models.models import CauLacBo, ChiDoan, SinhVien, TaiKhoan, ThanhVienCLB

bearer = HTTPBearer(auto_error=False)


def get_current_user(
    creds: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: Session = Depends(get_db),
) -> TaiKhoan:
    if not creds:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Chưa đăng nhập")
    payload = decode_access_token(creds.credentials)
    if not payload or not payload.get("sub"):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token không hợp lệ")
    try:
        user_id = int(payload["sub"])
    except (ValueError, TypeError):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token không hợp lệ")
    user = (
        db.query(TaiKhoan)
        .options(joinedload(TaiKhoan.vai_tro))
        .filter(TaiKhoan.ma_tai_khoan == user_id)
        .first()
    )
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Tài khoản không tồn tại")
    if user.trang_thai != "HOAT_DONG":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Tài khoản đã bị khóa")
    return user


def require_roles(*roles: str):
    def checker(user: TaiKhoan = Depends(get_current_user), db: Session = Depends(get_db)) -> TaiKhoan:
        role = user.vai_tro.ten_vai_tro if user.vai_tro else None
        if role in roles:
            return user
        # Hỗ trợ kiêm nhiệm: BCN_CLB / BCH_LCD có hồ sơ sinh viên vẫn được dùng chức năng cổng Sinh viên
        if "SINH_VIEN" in roles and role in ("BCN_CLB", "BCH_LCD"):
            has_sv = db.query(SinhVien.ma_sinh_vien).filter(SinhVien.ma_tai_khoan == user.ma_tai_khoan).first()
            if has_sv:
                return user
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Không có quyền truy cập")

    return checker


def get_user_context(db: Session, user: TaiKhoan) -> dict:
    role = user.vai_tro.ten_vai_tro if user.vai_tro else None
    sv = db.query(SinhVien).filter(SinhVien.ma_tai_khoan == user.ma_tai_khoan).first()
    ma_clb = None
    ma_chi_doan = sv.ma_chi_doan if sv else None
    ma_chi_doan_list: list[int] = [ma_chi_doan] if ma_chi_doan is not None else []
    if role == "BCN_CLB":
        clb_owned = (
            db.query(CauLacBo)
            .filter(CauLacBo.ma_chu_nhiem == user.ma_tai_khoan)
            .order_by(CauLacBo.ma_clb.asc())
            .first()
        )
        if clb_owned:
            ma_clb = clb_owned.ma_clb
        elif sv:
            tv = (
                db.query(ThanhVienCLB)
                .filter(ThanhVienCLB.ma_sinh_vien == sv.ma_sinh_vien, ThanhVienCLB.trang_thai == "DANG_HOAT_DONG")
                .first()
            )
            if tv:
                ma_clb = tv.ma_clb
    if role == "BCH_LCD":
        cds = db.query(ChiDoan).filter(ChiDoan.ma_bi_thu == user.ma_tai_khoan).all()
        if cds:
            ma_chi_doan_list = [cd.ma_chi_doan for cd in cds]
            ma_chi_doan = ma_chi_doan_list[0]
    return {
        "ma_tai_khoan": user.ma_tai_khoan,
        "ten_dang_nhap": user.ten_dang_nhap,
        "vai_tro": role,
        "trang_thai": user.trang_thai,
        "ho_ten": sv.ho_ten if sv else None,
        "email": (sv.email if sv and sv.email else user.email),
        "mssv": sv.mssv if sv else None,
        "ma_sinh_vien": sv.ma_sinh_vien if sv else None,
        "ma_clb": ma_clb,
        "ma_chi_doan": ma_chi_doan,
        "ma_chi_doan_list": ma_chi_doan_list,
    }
