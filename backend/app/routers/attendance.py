from datetime import date, datetime, timedelta
from decimal import Decimal
import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_user_context, require_roles
from app.models.models import (
    AuditLog,
    CauLacBo,
    ChiDoan,
    ChiTietDiemRenLuyen,
    DangKy,
    DiemDanh,
    DiemRenLuyen,
    HoatDong,
    KyRenLuyen,
    MinhChung,
    PhienQR,
    SinhVien,
    TaiKhoan,
    ThongBao,
    TieuChiRenLuyen,
)
from app.routers.events import effective_event_status
from app.utils.certificate import generate_certificate_svg

router = APIRouter(tags=["attendance"])


def _check_organizer_attendance_permission(ev: HoatDong, ctx: dict) -> None:
    """Chỉ đơn vị trực tiếp tổ chức sự kiện mới được mở phiên QR, quét điểm danh và chốt danh sách."""
    role = ctx["vai_tro"]
    if role == "BCN_CLB":
        if ctx["ma_clb"] is None or ev.ma_clb != ctx["ma_clb"]:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Bạn chỉ có quyền điểm danh sự kiện do CLB mình tổ chức",
            )
        return
    if role == "BCH_LCD":
        if ev.ma_chi_doan is None or ev.ma_chi_doan not in (ctx["ma_chi_doan_list"] or []):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Bạn chỉ có quyền điểm danh sự kiện do Chi đoàn/LCĐ mình tổ chức",
            )
        return
    if role == "ADMIN_DOAN":
        if ev.ma_clb is not None or ev.ma_chi_doan is not None:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Đoàn Học viện chỉ mở phiên và điểm danh cho sự kiện cấp Học viện do Đoàn tổ chức (sự kiện CLB/LCĐ do đơn vị tổ chức tự điểm danh)",
            )
        return
    raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Không có quyền điểm danh")


class OpenSessionRequest(BaseModel):
    duration_minutes: int = Field(default=120, ge=5, le=1440)


class ScanQRRequest(BaseModel):
    ma_qr: str = Field(..., min_length=3)
    ma_hoat_dong: int | None = None


class ManualAttendanceRequest(BaseModel):
    ma_hoat_dong: int
    ma_dang_ky: int
    ly_do: str = Field(..., min_length=2, max_length=255)


def _compute_rank(total: Decimal) -> str:
    if total >= Decimal("90"):
        return "Xuất sắc"
    if total >= Decimal("80"):
        return "Tốt"
    if total >= Decimal("65"):
        return "Khá"
    if total >= Decimal("50"):
        return "Trung bình"
    return "Yếu"


@router.get("/api/attendance/events/{event_id}")
def get_event_attendance(
    event_id: int,
    user: TaiKhoan = Depends(require_roles("BCN_CLB", "BCH_LCD", "ADMIN_DOAN")),
    db: Session = Depends(get_db),
):
    ev = db.query(HoatDong).filter(HoatDong.ma_hoat_dong == event_id).first()
    if not ev:
        raise HTTPException(status_code=404, detail="Không tìm thấy sự kiện")

    ctx = get_user_context(db, user)
    _check_organizer_attendance_permission(ev, ctx)

    now = datetime.now()
    open_session = (
        db.query(PhienQR)
        .filter(PhienQR.ma_hoat_dong == event_id, PhienQR.trang_thai == "DANG_MO")
        .order_by(PhienQR.ma_phien_qr.desc())
        .first()
    )
    session_info = None
    if open_session:
        is_expired = open_session.thoi_diem_het_han < now
        session_info = {
            "ma_phien_qr": open_session.ma_phien_qr,
            "ma_xac_thuc_qr": open_session.ma_xac_thuc_qr,
            "thoi_diem_tao": open_session.thoi_diem_tao,
            "thoi_diem_het_han": open_session.thoi_diem_het_han,
            "trang_thai": "HET_HAN" if is_expired else open_session.trang_thai,
        }

    rows = (
        db.query(DangKy, SinhVien, DiemDanh)
        .join(SinhVien, DangKy.ma_sinh_vien == SinhVien.ma_sinh_vien)
        .outerjoin(DiemDanh, DiemDanh.ma_dang_ky == DangKy.ma_dang_ky)
        .filter(DangKy.ma_hoat_dong == event_id, DangKy.trang_thai == "DA_DANG_KY")
        .order_by(DiemDanh.thoi_diem_diem_danh.desc().nullslast(), DangKy.thoi_diem_dang_ky.asc())
        .all()
    )

    attendees = []
    checked_in_count = 0
    for reg, sv, dd in rows:
        is_checked = dd is not None and dd.trang_thai == "HOP_LE"
        if is_checked:
            checked_in_count += 1
        attendees.append(
            {
                "ma_dang_ky": reg.ma_dang_ky,
                "ma_sinh_vien": sv.ma_sinh_vien,
                "mssv": sv.mssv,
                "ho_ten": sv.ho_ten,
                "email": sv.email,
                "ma_qr": reg.ma_qr,
                "da_diem_danh": is_checked,
                "thoi_diem_diem_danh": dd.thoi_diem_diem_danh if dd else None,
            }
        )

    return {
        "ma_hoat_dong": ev.ma_hoat_dong,
        "ten": ev.ten,
        "trang_thai": effective_event_status(ev.trang_thai, ev.thoi_gian_bat_dau, ev.thoi_gian_ket_thuc),
        "raw_trang_thai": ev.trang_thai,
        "diem_ren_luyen_quy_doi": float(ev.diem_ren_luyen_quy_doi) if ev.diem_ren_luyen_quy_doi is not None else 0.0,
        "so_luong_dang_ky": len(attendees),
        "so_luong_diem_danh": checked_in_count,
        "phien_qr": session_info,
        "danh_sach": attendees,
    }


@router.post("/api/attendance/events/{event_id}/open-session")
def open_qr_session(
    event_id: int,
    payload: OpenSessionRequest | None = None,
    user: TaiKhoan = Depends(require_roles("BCN_CLB", "BCH_LCD", "ADMIN_DOAN")),
    db: Session = Depends(get_db),
):
    ev = db.query(HoatDong).filter(HoatDong.ma_hoat_dong == event_id).first()
    if not ev:
        raise HTTPException(status_code=404, detail="Không tìm thấy sự kiện")

    ctx = get_user_context(db, user)
    _check_organizer_attendance_permission(ev, ctx)

    if ev.trang_thai not in ("DA_DANG_TAI", "DANG_DIEN_RA"):
        raise HTTPException(
            status_code=400,
            detail="Chỉ có thể mở phiên QR cho sự kiện đã đăng tải hoặc đang diễn ra",
        )

    # Đóng các phiên cũ (nếu có) trước khi mở phiên mới
    db.query(PhienQR).filter(
        PhienQR.ma_hoat_dong == event_id, PhienQR.trang_thai == "DANG_MO"
    ).update({"trang_thai": "DA_DONG"})

    duration = payload.duration_minutes if payload else 120
    now = datetime.now()
    session = PhienQR(
        ma_hoat_dong=event_id,
        ma_xac_thuc_qr=f"SES-EV{event_id}-{uuid.uuid4().hex[:12].upper()}",
        thoi_diem_het_han=now + timedelta(minutes=duration),
        trang_thai="DANG_MO",
    )
    db.add(session)
    db.add(
        AuditLog(
            ma_nguoi_thuc_hien=user.ma_tai_khoan,
            hanh_dong="MO_PHIEN_QR",
            doi_tuong="hoat_dong",
            ma_doi_tuong=str(event_id),
            chi_tiet=f"Mở phiên điểm danh QR ({duration} phút) cho sự kiện '{ev.ten}'",
        )
    )
    db.commit()
    db.refresh(session)
    return {
        "message": f"Đã mở phiên điểm danh QR trong {duration} phút.",
        "ma_phien_qr": session.ma_phien_qr,
        "thoi_diem_het_han": session.thoi_diem_het_han,
        "trang_thai": session.trang_thai,
    }


@router.post("/api/attendance/events/{event_id}/close-session")
def close_qr_session(
    event_id: int,
    user: TaiKhoan = Depends(require_roles("BCN_CLB", "BCH_LCD", "ADMIN_DOAN")),
    db: Session = Depends(get_db),
):
    ev = db.query(HoatDong).filter(HoatDong.ma_hoat_dong == event_id).first()
    if not ev:
        raise HTTPException(status_code=404, detail="Không tìm thấy sự kiện")

    ctx = get_user_context(db, user)
    _check_organizer_attendance_permission(ev, ctx)

    db.query(PhienQR).filter(
        PhienQR.ma_hoat_dong == event_id, PhienQR.trang_thai == "DANG_MO"
    ).update({"trang_thai": "DA_DONG"})
    db.commit()
    return {"message": "Đã đóng phiên điểm danh QR."}


@router.post("/api/attendance/scan-qr")
def scan_qr_attendance(
    payload: ScanQRRequest,
    user: TaiKhoan = Depends(require_roles("BCN_CLB", "BCH_LCD", "ADMIN_DOAN")),
    db: Session = Depends(get_db),
):
    token = payload.ma_qr.strip()
    reg = db.query(DangKy).filter(DangKy.ma_qr == token).first()
    if not reg or reg.trang_thai != "DA_DANG_KY":
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Mã QR không hợp lệ hoặc sinh viên đã hủy đăng ký",
        )

    if payload.ma_hoat_dong is not None and reg.ma_hoat_dong != payload.ma_hoat_dong:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Mã QR này thuộc sự kiện khác, không khớp với sự kiện đang điểm danh",
        )

    ev = db.query(HoatDong).filter(HoatDong.ma_hoat_dong == reg.ma_hoat_dong).first()
    if not ev:
        raise HTTPException(status_code=404, detail="Không tìm thấy sự kiện")

    ctx = get_user_context(db, user)
    _check_organizer_attendance_permission(ev, ctx)

    if ev.trang_thai == "DA_CHOT":
        raise HTTPException(status_code=400, detail="Sự kiện đã chốt danh sách, không thể điểm danh thêm")

    session = (
        db.query(PhienQR)
        .filter(PhienQR.ma_hoat_dong == ev.ma_hoat_dong, PhienQR.trang_thai == "DANG_MO")
        .order_by(PhienQR.ma_phien_qr.desc())
        .first()
    )
    if not session:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Sự kiện chưa mở phiên điểm danh QR. Vui lòng bấm 'Mở phiên QR' trước.",
        )
    if session.thoi_diem_het_han < datetime.now():
        session.trang_thai = "HET_HAN"
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Phiên điểm danh QR đã hết hạn. Vui lòng mở phiên mới.",
        )

    existing_dd = db.query(DiemDanh).filter(DiemDanh.ma_dang_ky == reg.ma_dang_ky).first()
    if existing_dd:
        sv_dup = db.query(SinhVien).filter(SinhVien.ma_sinh_vien == reg.ma_sinh_vien).first()
        who = f"{sv_dup.ho_ten} ({sv_dup.mssv})" if sv_dup else "Sinh viên"
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"{who} đã điểm danh trước đó rồi!",
        )

    dd = DiemDanh(
        ma_dang_ky=reg.ma_dang_ky,
        ma_phien_qr=session.ma_phien_qr,
        phuong_thuc="QR",
        trang_thai="HOP_LE",
    )
    db.add(dd)
    db.commit()
    db.refresh(dd)

    sv = db.query(SinhVien).filter(SinhVien.ma_sinh_vien == reg.ma_sinh_vien).first()
    return {
        "message": f"Điểm danh thành công: {sv.ho_ten} ({sv.mssv})" if sv else "Điểm danh thành công",
        "ma_luot_diem_danh": dd.ma_luot_diem_danh,
        "ma_dang_ky": reg.ma_dang_ky,
        "ma_hoat_dong": ev.ma_hoat_dong,
        "mssv": sv.mssv if sv else "",
        "ho_ten": sv.ho_ten if sv else "",
        "thoi_diem_diem_danh": dd.thoi_diem_diem_danh,
    }


@router.post("/api/attendance/manual")
def manual_attendance(
    payload: ManualAttendanceRequest,
    user: TaiKhoan = Depends(require_roles("BCN_CLB", "BCH_LCD", "ADMIN_DOAN")),
    db: Session = Depends(get_db),
):
    ev = db.query(HoatDong).filter(HoatDong.ma_hoat_dong == payload.ma_hoat_dong).first()
    if not ev:
        raise HTTPException(status_code=404, detail="Không tìm thấy sự kiện")

    ctx = get_user_context(db, user)
    _check_organizer_attendance_permission(ev, ctx)

    if ev.trang_thai == "DA_CHOT":
        raise HTTPException(status_code=400, detail="Sự kiện đã chốt danh sách, không thể điểm danh thêm")

    reg = (
        db.query(DangKy)
        .filter(
            DangKy.ma_dang_ky == payload.ma_dang_ky,
            DangKy.ma_hoat_dong == ev.ma_hoat_dong,
            DangKy.trang_thai == "DA_DANG_KY",
        )
        .first()
    )
    if not reg:
        raise HTTPException(status_code=404, detail="Không tìm thấy lượt đăng ký hợp lệ của sinh viên")

    if db.query(DiemDanh).filter(DiemDanh.ma_dang_ky == reg.ma_dang_ky).first():
        raise HTTPException(status_code=409, detail="Sinh viên này đã được điểm danh trước đó rồi")

    # Dùng phiên QR hiện có hoặc tự tạo phiên điểm danh thủ công
    session = (
        db.query(PhienQR)
        .filter(PhienQR.ma_hoat_dong == ev.ma_hoat_dong)
        .order_by(PhienQR.ma_phien_qr.desc())
        .first()
    )
    if not session:
        session = PhienQR(
            ma_hoat_dong=ev.ma_hoat_dong,
            ma_xac_thuc_qr=f"MAN-EV{ev.ma_hoat_dong}-{uuid.uuid4().hex[:10].upper()}",
            thoi_diem_het_han=datetime.now() + timedelta(hours=2),
            trang_thai="DA_DONG",
        )
        db.add(session)
        db.flush()

    dd = DiemDanh(
        ma_dang_ky=reg.ma_dang_ky,
        ma_phien_qr=session.ma_phien_qr,
        phuong_thuc="THU_CONG",
        trang_thai="HOP_LE",
    )
    db.add(dd)
    sv = db.query(SinhVien).filter(SinhVien.ma_sinh_vien == reg.ma_sinh_vien).first()
    db.add(
        AuditLog(
            ma_nguoi_thuc_hien=user.ma_tai_khoan,
            hanh_dong="DIEM_DANH_THU_CONG",
            doi_tuong="hoat_dong",
            ma_doi_tuong=str(ev.ma_hoat_dong),
            chi_tiet=f"Điểm danh thủ công SV {sv.mssv if sv else reg.ma_sinh_vien} — Lý do: {payload.ly_do.strip()}",
        )
    )
    db.commit()
    db.refresh(dd)
    return {
        "message": f"Đã điểm danh thủ công: {sv.ho_ten} ({sv.mssv})" if sv else "Đã điểm danh thủ công",
        "ma_luot_diem_danh": dd.ma_luot_diem_danh,
        "thoi_diem_diem_danh": dd.thoi_diem_diem_danh,
    }


@router.post("/api/events/{event_id}/finalize")
def finalize_event_attendance(
    event_id: int,
    user: TaiKhoan = Depends(require_roles("BCN_CLB", "BCH_LCD", "ADMIN_DOAN")),
    db: Session = Depends(get_db),
):
    ev = db.query(HoatDong).filter(HoatDong.ma_hoat_dong == event_id).with_for_update().first()
    if not ev:
        raise HTTPException(status_code=404, detail="Không tìm thấy sự kiện")

    ctx = get_user_context(db, user)
    _check_organizer_attendance_permission(ev, ctx)

    if ev.trang_thai == "DA_CHOT":
        raise HTTPException(status_code=400, detail="Sự kiện đã được chốt danh sách trước đó")
    if ev.trang_thai in ("NHAP", "CHO_DUYET", "YEU_CAU_SUA", "TU_CHOI", "DA_HUY"):
        raise HTTPException(status_code=400, detail="Không thể chốt sự kiện chưa được đăng tải")

    # 1) Đóng toàn bộ phiên QR đang mở
    db.query(PhienQR).filter(
        PhienQR.ma_hoat_dong == event_id, PhienQR.trang_thai == "DANG_MO"
    ).update({"trang_thai": "DA_DONG"})

    # 2) Chốt sự kiện
    ev.trang_thai = "DA_CHOT"
    ev.mo_dang_ky = False

    # 3) Xác định kỳ rèn luyện & tiêu chí để tự động cộng ĐRL
    ma_ky = ev.ma_ky_ren_luyen
    if not ma_ky:
        open_ky = db.query(KyRenLuyen).filter(KyRenLuyen.trang_thai == "MO").order_by(KyRenLuyen.ma_ky_ren_luyen.desc()).first()
        ma_ky = open_ky.ma_ky_ren_luyen if open_ky else None

    ma_tc = ev.ma_tieu_chi
    if ma_ky and ma_tc:
        tc_cur = db.query(TieuChiRenLuyen).filter(TieuChiRenLuyen.ma_tieu_chi == ma_tc).first()
        if tc_cur and tc_cur.ma_ky_ren_luyen != ma_ky:
            tc_match = (
                db.query(TieuChiRenLuyen)
                .filter(TieuChiRenLuyen.ma_ky_ren_luyen == ma_ky, TieuChiRenLuyen.thu_tu == tc_cur.thu_tu)
                .first()
            )
            if tc_match:
                ma_tc = tc_match.ma_tieu_chi
    if not ma_tc and ma_ky:
        tc = (
            db.query(TieuChiRenLuyen)
            .filter(TieuChiRenLuyen.ma_ky_ren_luyen == ma_ky)
            .order_by(TieuChiRenLuyen.thu_tu.desc())
            .first()
        )
        ma_tc = tc.ma_tieu_chi if tc else None

    points = ev.diem_ren_luyen_quy_doi or Decimal("0")

    checked_rows = (
        db.query(DangKy, SinhVien)
        .join(DiemDanh, DiemDanh.ma_dang_ky == DangKy.ma_dang_ky)
        .join(SinhVien, SinhVien.ma_sinh_vien == DangKy.ma_sinh_vien)
        .filter(DangKy.ma_hoat_dong == event_id, DiemDanh.trang_thai == "HOP_LE")
        .all()
    )

    # Xác định tên đơn vị tổ chức để cấp Giấy chứng nhận điện tử
    ten_don_vi = "Đoàn Học viện PTIT HCM"
    if ev.ma_clb:
        clb_obj = db.query(CauLacBo).filter(CauLacBo.ma_clb == ev.ma_clb).first()
        if clb_obj:
            ten_don_vi = clb_obj.ten
    elif ev.ma_chi_doan:
        cd_obj = db.query(ChiDoan).filter(ChiDoan.ma_chi_doan == ev.ma_chi_doan).first()
        if cd_obj:
            ten_don_vi = cd_obj.ten

    event_date_str = ev.thoi_gian_bat_dau.strftime("%d/%m/%Y") if ev.thoi_gian_bat_dau else date.today().strftime("%d/%m/%Y")

    credited_count = 0
    cert_count = 0
    for _reg, sv in checked_rows:
        # 3a) Tự động cấp Giấy chứng nhận điện tử (MinhChung DA_DUYET)
        existing_cert = (
            db.query(MinhChung)
            .filter(
                MinhChung.ma_sinh_vien == sv.ma_sinh_vien,
                MinhChung.ma_hoat_dong == ev.ma_hoat_dong,
                MinhChung.trang_thai == "DA_DUYET",
            )
            .first()
        )
        if not existing_cert:
            cert_url, cert_filename, cert_code = generate_certificate_svg(
                event_id=ev.ma_hoat_dong,
                student_id=sv.ma_sinh_vien,
                student_name=sv.ho_ten,
                mssv=sv.mssv,
                event_name=ev.ten,
                unit_name=ten_don_vi,
                event_date=event_date_str,
                location=ev.dia_diem or "PTIT Cơ sở tại TP.HCM",
                points=float(points),
            )
            db.add(
                MinhChung(
                    ma_sinh_vien=sv.ma_sinh_vien,
                    ma_hoat_dong=ev.ma_hoat_dong,
                    ma_ky_ren_luyen=ma_ky,
                    ma_tieu_chi=ma_tc,
                    duong_dan_tap_tin=cert_url,
                    ten_tap_tin=cert_filename,
                    mo_ta=f"Giấy chứng nhận điện tử: {ev.ten} (Mã xác thực: {cert_code})",
                    ngay_cap=date.today(),
                    don_vi_cap=ten_don_vi,
                    trang_thai="DA_DUYET",
                    ma_nguoi_xac_nhan=user.ma_tai_khoan,
                    thoi_diem_xu_ly=datetime.now(),
                )
            )
            cert_count += 1

        # 3b) Tự động cộng điểm rèn luyện (nếu có kỳ, tiêu chí & điểm > 0)
        if ma_ky and ma_tc and points > Decimal("0"):
            drl = (
                db.query(DiemRenLuyen)
                .filter(
                    DiemRenLuyen.ma_sinh_vien == sv.ma_sinh_vien,
                    DiemRenLuyen.ma_ky_ren_luyen == ma_ky,
                )
                .first()
            )
            if not drl:
                drl = DiemRenLuyen(
                    ma_sinh_vien=sv.ma_sinh_vien,
                    ma_ky_ren_luyen=ma_ky,
                    tong_diem=Decimal("0"),
                    trang_thai="NHAP",
                )
                db.add(drl)
                db.flush()

            already = (
                db.query(ChiTietDiemRenLuyen)
                .filter(
                    ChiTietDiemRenLuyen.ma_bang_diem == drl.ma_bang_diem,
                    ChiTietDiemRenLuyen.loai_nguon_diem == "SU_KIEN",
                    ChiTietDiemRenLuyen.ma_du_lieu_nguon == ev.ma_hoat_dong,
                )
                .first()
            )
            if not already:
                db.add(
                    ChiTietDiemRenLuyen(
                        ma_bang_diem=drl.ma_bang_diem,
                        ma_tieu_chi=ma_tc,
                        loai_nguon_diem="SU_KIEN",
                        ma_du_lieu_nguon=ev.ma_hoat_dong,
                        diem_tu_danh_gia=points,
                        diem_duoc_xac_nhan=points,
                        ma_nguoi_xac_nhan=user.ma_tai_khoan,
                    )
                )
                db.flush()
                credited_count += 1

            # Tính lại tổng điểm & xếp loại (không vượt quá 100)
            details = (
                db.query(ChiTietDiemRenLuyen)
                .filter(ChiTietDiemRenLuyen.ma_bang_diem == drl.ma_bang_diem)
                .all()
            )
            total = sum(
                (d.diem_duoc_xac_nhan if d.diem_duoc_xac_nhan is not None else (d.diem_tu_danh_gia or Decimal("0")))
                for d in details
            )
            if total > Decimal("100"):
                total = Decimal("100")
            drl.tong_diem = total
            drl.xep_loai = _compute_rank(total)

            if sv.ma_tai_khoan:
                db.add(
                    ThongBao(
                        ma_nguoi_nhan=sv.ma_tai_khoan,
                        tieu_de=f"Đã cấp GCN & cộng +{float(points):g} ĐRL từ sự kiện '{ev.ten}'",
                        noi_dung=f"Sự kiện '{ev.ten}' đã chốt danh sách tham gia. Giấy chứng nhận điện tử đã được lưu tại mục Minh chứng. Tổng ĐRL hiện tại: {float(total):g} ({drl.xep_loai}).",
                        loai="DIEM_REN_LUYEN",
                    )
                )

    db.add(
        AuditLog(
            ma_nguoi_thuc_hien=user.ma_tai_khoan,
            hanh_dong="CHOT_SU_KIEN",
            doi_tuong="hoat_dong",
            ma_doi_tuong=str(event_id),
            chi_tiet=f"Chốt sự kiện '{ev.ten}': {len(checked_rows)} SV điểm danh, cấp {cert_count} GCN điện tử, cộng +{float(points):g} ĐRL cho {credited_count} SV",
        )
    )
    db.commit()

    return {
        "message": f"Đã chốt danh sách ({len(checked_rows)} SV điểm danh), cấp {cert_count} Giấy chứng nhận điện tử và tự động cộng +{float(points):g} ĐRL cho {credited_count} sinh viên.",
        "ma_hoat_dong": ev.ma_hoat_dong,
        "trang_thai": ev.trang_thai,
        "so_luong_diem_danh": len(checked_rows),
        "so_luong_gcn": cert_count,
        "so_luong_cong_diem": credited_count,
        "diem_quy_doi": float(points),
    }
