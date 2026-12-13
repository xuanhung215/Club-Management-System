from datetime import datetime, timedelta
import logging
import re
import secrets

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_current_user, get_user_context
from app.core.rate_limit import forgot_pw_limiter, get_client_ip, login_fail_limiter, otp_fail_limiter
from app.core.security import create_access_token, hash_password, verify_password
from app.models.models import AuditLog, MaOTP, SinhVien, TaiKhoan
from app.schemas.auth import (
    ChangePasswordRequest,
    ForgotPasswordRequest,
    LoginRequest,
    MessageResponse,
    ResetPasswordRequest,
    TokenResponse,
    UpdateMyEmailRequest,
    UserMe,
)
from app.utils.mailer import send_otp_email

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/auth", tags=["auth"])


def _validate_strong_password(password: str) -> None:
    if len(password) < 8 or not re.search(r"[A-Za-z]", password) or not re.search(r"\d", password):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Mật khẩu mới phải có tối thiểu 8 ký tự, gồm cả chữ cái và chữ số",
        )


def _find_user(db: Session, identifier: str) -> TaiKhoan | None:
    ident_lower = identifier.strip().lower()
    if not ident_lower:
        return None
    user = (
        db.query(TaiKhoan)
        .filter((func.lower(TaiKhoan.ten_dang_nhap) == ident_lower) | (func.lower(TaiKhoan.email) == ident_lower))
        .first()
    )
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
def login(payload: LoginRequest, request: Request, db: Session = Depends(get_db)):
    ip = get_client_ip(request)
    ident_key = payload.identifier.strip().lower()
    rate_key = f"{ip}:{ident_key}"
    login_fail_limiter.check(
        rate_key,
        "Bạn đã nhập sai thông tin đăng nhập quá nhiều lần.",
    )

    user = _find_user(db, payload.identifier)
    if not user or not verify_password(payload.password, user.mat_khau_bam):
        login_fail_limiter.record(rate_key)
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

    login_fail_limiter.reset(rate_key)
    token = create_access_token({"sub": str(user.ma_tai_khoan), "role": ctx["vai_tro"]})
    return TokenResponse(access_token=token, **ctx)


@router.get("/me", response_model=UserMe)
def me(user: TaiKhoan = Depends(get_current_user), db: Session = Depends(get_db)):
    return UserMe(**get_user_context(db, user))


@router.post("/change-password", response_model=MessageResponse)
def change_password(payload: ChangePasswordRequest, user: TaiKhoan = Depends(get_current_user), db: Session = Depends(get_db)):
    if not verify_password(payload.old_password, user.mat_khau_bam):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Mật khẩu cũ không đúng")
    _validate_strong_password(payload.new_password)
    if payload.old_password == payload.new_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Mật khẩu mới phải khác mật khẩu hiện tại",
        )
    user.mat_khau_bam = hash_password(payload.new_password)
    db.add(
        AuditLog(
            ma_nguoi_thuc_hien=user.ma_tai_khoan,
            hanh_dong="DOI_MAT_KHAU",
            doi_tuong="tai_khoan",
            ma_doi_tuong=str(user.ma_tai_khoan),
            chi_tiet=f"Tài khoản {user.ten_dang_nhap} tự đổi mật khẩu",
        )
    )
    db.commit()
    return MessageResponse(message="Đổi mật khẩu thành công")


@router.put("/me/email")
def update_my_email(
    payload: UpdateMyEmailRequest,
    user: TaiKhoan = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    clean = payload.email.strip()
    if "@" not in clean or "." not in clean.split("@")[-1] or len(clean) < 5:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Địa chỉ email không hợp lệ")

    dup_tk = (
        db.query(TaiKhoan)
        .filter(func.lower(TaiKhoan.email) == clean.lower(), TaiKhoan.ma_tai_khoan != user.ma_tai_khoan)
        .first()
    )
    dup_sv = (
        db.query(SinhVien)
        .filter(func.lower(SinhVien.email) == clean.lower(), SinhVien.ma_tai_khoan != user.ma_tai_khoan)
        .first()
    )
    if dup_tk or dup_sv:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email này đã được sử dụng bởi một tài khoản khác",
        )

    user.email = clean
    sv = db.query(SinhVien).filter(SinhVien.ma_tai_khoan == user.ma_tai_khoan).first()
    if sv:
        sv.email = clean
    db.add(
        AuditLog(
            ma_nguoi_thuc_hien=user.ma_tai_khoan,
            hanh_dong="CAP_NHAT_EMAIL_CA_NHAN",
            doi_tuong="tai_khoan",
            ma_doi_tuong=str(user.ma_tai_khoan),
            chi_tiet=f"Tài khoản {user.ten_dang_nhap} tự cập nhật email thành {clean}",
        )
    )
    db.commit()
    return {"message": f"Đã cập nhật email thành {clean}!", "email": clean}


def _mask_email(email: str) -> str:
    if "@" not in email:
        return email
    local, domain = email.split("@", 1)
    prefix = local[:3] if len(local) > 3 else local[:1]
    return f"{prefix}***@{domain}"


@router.post("/forgot-password", response_model=MessageResponse)
def forgot_password(payload: ForgotPasswordRequest, request: Request, db: Session = Depends(get_db)):
    ip = get_client_ip(request)
    ident_key = payload.identifier.strip().lower()
    forgot_pw_limiter.hit_or_raise(
        f"ip:{ip}",
        "Bạn đã yêu cầu gửi mã OTP quá nhiều lần.",
    )
    if ident_key:
        forgot_pw_limiter.hit_or_raise(
            f"id:{ident_key}",
            "Tài khoản này đã yêu cầu gửi mã OTP quá nhiều lần.",
        )

    user = _find_user(db, payload.identifier)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Không tìm thấy tài khoản khớp với MSSV / Email / Tên đăng nhập này",
        )
    if user.trang_thai != "HOAT_DONG":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Tài khoản đang bị khóa")

    sv = db.query(SinhVien).filter(SinhVien.ma_tai_khoan == user.ma_tai_khoan).first()
    target_email = (
        (sv.email if sv and sv.email else None)
        or user.email
        or (user.ten_dang_nhap if "@" in user.ten_dang_nhap else None)
    )
    if not target_email:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Tài khoản này chưa có email liên kết. Vui lòng liên hệ Ban Chấp hành Đoàn Học viện để cấp lại mật khẩu.",
        )

    # Vô hiệu hóa các mã OTP cũ chưa dùng của tài khoản này
    db.query(MaOTP).filter(
        MaOTP.ma_tai_khoan == user.ma_tai_khoan,
        MaOTP.da_dung == False,  # noqa: E712
    ).update({"da_dung": True})

    otp_code = f"{secrets.randbelow(1_000_000):06d}"
    expires_at = datetime.now() + timedelta(minutes=10)
    db.add(
        MaOTP(
            ma_tai_khoan=user.ma_tai_khoan,
            email=target_email,
            ma_otp=otp_code,
            het_han=expires_at,
            da_dung=False,
        )
    )
    db.commit()

    display_name = sv.ho_ten if sv else user.ten_dang_nhap
    try:
        sent_smtp, _channel = send_otp_email(target_email, otp_code, display_name)
    except Exception:
        logger.exception("Failed to send OTP email for account %s", user.ma_tai_khoan)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Không thể gửi email OTP lúc này. Vui lòng thử lại sau hoặc liên hệ BCH Đoàn Học viện.",
        )

    masked = _mask_email(target_email)
    if sent_smtp:
        return MessageResponse(
            message=f"Mã OTP 6 số đã được gửi tới email {masked} (có hiệu lực trong 10 phút)."
        )
    return MessageResponse(
        message=f"Đã tạo mã OTP cho {masked} (chế độ local chưa cấu hình SMTP — xem mã OTP trên terminal backend)."
    )


@router.post("/reset-password", response_model=MessageResponse)
def reset_password(payload: ResetPasswordRequest, request: Request, db: Session = Depends(get_db)):
    ip = get_client_ip(request)
    ident_key = payload.identifier.strip().lower()
    otp_key = f"{ip}:{ident_key}"
    otp_fail_limiter.check(
        otp_key,
        "Bạn đã nhập sai mã OTP quá nhiều lần.",
    )

    user = _find_user(db, payload.identifier)
    if not user:
        otp_fail_limiter.record(otp_key)
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy tài khoản")

    clean_otp = payload.otp.strip()
    if len(clean_otp) != 6 or not clean_otp.isdigit():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Mã OTP phải gồm đúng 6 chữ số")
    _validate_strong_password(payload.new_password)

    record = (
        db.query(MaOTP)
        .filter(
            MaOTP.ma_tai_khoan == user.ma_tai_khoan,
            MaOTP.ma_otp == clean_otp,
            MaOTP.da_dung == False,  # noqa: E712
        )
        .order_by(MaOTP.id.desc())
        .first()
    )
    if not record:
        fails = otp_fail_limiter.record(otp_key)
        if fails >= otp_fail_limiter.max_hits:
            # Vô hiệu hóa mã OTP hiện tại để chống dò mã
            db.query(MaOTP).filter(
                MaOTP.ma_tai_khoan == user.ma_tai_khoan,
                MaOTP.da_dung == False,  # noqa: E712
            ).update({"da_dung": True})
            db.commit()
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Nhập sai mã OTP quá 5 lần. Mã OTP hiện tại đã bị hủy, vui lòng yêu cầu mã mới.",
            )
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Mã OTP không đúng hoặc đã được sử dụng")
    if record.het_han < datetime.now():
        record.da_dung = True
        db.commit()
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Mã OTP đã hết hạn. Vui lòng yêu cầu mã mới.")

    otp_fail_limiter.reset(otp_key)
    record.da_dung = True
    user.mat_khau_bam = hash_password(payload.new_password)
    db.add(
        AuditLog(
            ma_nguoi_thuc_hien=user.ma_tai_khoan,
            hanh_dong="DAT_LAI_MAT_KHAU_OTP",
            doi_tuong="tai_khoan",
            ma_doi_tuong=str(user.ma_tai_khoan),
            chi_tiet=f"Đặt lại mật khẩu thành công bằng OTP qua email {record.email}",
        )
    )
    db.commit()
    return MessageResponse(message="Đặt lại mật khẩu thành công! Bạn có thể đăng nhập bằng mật khẩu mới.")
