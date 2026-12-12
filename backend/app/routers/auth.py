from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_current_user, get_user_context
from app.core.security import create_access_token, hash_password, verify_password
from app.models.models import SinhVien, TaiKhoan
from app.schemas.auth import (
    ChangePasswordRequest, ForgotPasswordRequest, LoginRequest,
    MessageResponse, TokenResponse, UserMe,
)

router = APIRouter(prefix="/api/auth", tags=["auth"])


def _find_user(db: Session, identifier: str) -> TaiKhoan | None:
    ident_lower = identifier.strip().lower()
    if not ident_lower:
        return None
    user = db.query(TaiKhoan).filter(func.lower(TaiKhoan.ten_dang_nhap) == ident_lower).first()
    if user:
        return user
    sv = (
        db.query(SinhVien)
        .filter((func.lower(SinhVien.mssv) == ident_lower) | (func.lower(SinhVien.email) == ident_lower))
        .first()
    )
    if sv and sv.ma_tai_khoan:
        return db.query(TaiKhoan).filter(TaiKhoan.ma_tai_khoan == sv.ma_tai_khoan).first()
    return None


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = _find_user(db, payload.identifier)
    if not user or not verify_password(payload.password, user.mat_khau_bam):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Sai tài khoản hoặc mật khẩu")
    if user.trang_thai != "HOAT_DONG":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Tài khoản đã bị khóa")

    ctx = get_user_context(db, user)
    if payload.expected_role and ctx["vai_tro"] != payload.expected_role:
        # Hỗ trợ kiêm nhiệm: BCN_CLB / BCH_LCD có hồ sơ sinh viên vẫn được đăng nhập bằng vai trò SINH_VIEN
        is_dual_student = (
            payload.expected_role == "SINH_VIEN"
            and ctx["vai_tro"] in ("BCN_CLB", "BCH_LCD")
            and ctx["ma_sinh_vien"] is not None
        )
        if not is_dual_student:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Tài khoản này không thuộc vai trò bạn đã chọn. Vui lòng chọn đúng vai trò.",
            )

    token = create_access_token({"sub": str(user.ma_tai_khoan), "role": ctx["vai_tro"]})
    return TokenResponse(access_token=token, **ctx)


@router.get("/me", response_model=UserMe)
def me(user: TaiKhoan = Depends(get_current_user), db: Session = Depends(get_db)):
    return UserMe(**get_user_context(db, user))


@router.post("/change-password", response_model=MessageResponse)
def change_password(payload: ChangePasswordRequest, user: TaiKhoan = Depends(get_current_user), db: Session = Depends(get_db)):
    if not verify_password(payload.old_password, user.mat_khau_bam):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Mật khẩu cũ không đúng")
    if len(payload.new_password) < 6:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Mật khẩu mới tối thiểu 6 ký tự")
    user.mat_khau_bam = hash_password(payload.new_password)
    db.commit()
    return MessageResponse(message="Đổi mật khẩu thành công")


@router.post("/forgot-password", response_model=MessageResponse)
def forgot_password(payload: ForgotPasswordRequest):
    # TODO (sau plan 1 tuần): tạo OTP, lưu DB, gửi email SMTP thật.
    return MessageResponse(message="Tính năng đặt lại mật khẩu qua OTP sẽ được triển khai sau. Vui lòng liên hệ quản trị viên.")
