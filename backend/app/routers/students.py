from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_current_user, get_user_context, require_roles
from app.models.models import (
    AuditLog,
    CauLacBo,
    ChiDoan,
    DangKy,
    DiemDanh,
    HoatDong,
    SinhVien,
    TaiKhoan,
    ThongBao,
    YeuCauHoSo,
)
from app.routers.events import effective_event_status
from app.schemas.student import (
    ReviewRequestAction,
    ReviewRequestCreate,
    ReviewRequestOut,
    StudentMe,
    StudentMeUpdate,
)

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
    yc = YeuCauHoSo(
        ma_sinh_vien=sv.ma_sinh_vien,
        noi_dung=payload.noi_dung,
        duong_dan_minh_chung=payload.duong_dan_minh_chung.strip() if payload.duong_dan_minh_chung else None,
        trang_thai="CHO_DUYET",
    )
    db.add(yc)
    db.commit()
    db.refresh(yc)
    return yc


@router.get("/review-requests/manage")
def list_review_requests_for_admin(
    user: TaiKhoan = Depends(require_roles("BCH_LCD", "ADMIN_DOAN")),
    db: Session = Depends(get_db),
):
    ctx = get_user_context(db, user)
    q = (
        db.query(YeuCauHoSo, SinhVien)
        .join(SinhVien, YeuCauHoSo.ma_sinh_vien == SinhVien.ma_sinh_vien)
        .order_by(YeuCauHoSo.thoi_diem_gui.desc())
    )
    if ctx["vai_tro"] == "BCH_LCD":
        q = q.filter(SinhVien.ma_chi_doan.in_(ctx["ma_chi_doan_list"] or [-1]))

    cd_map = {c.ma_chi_doan: c.ten for c in db.query(ChiDoan).all()}
    return [
        {
            "ma_yeu_cau": yc.ma_yeu_cau,
            "ma_sinh_vien": sv.ma_sinh_vien,
            "mssv": sv.mssv,
            "ho_ten": sv.ho_ten,
            "ten_chi_doan": cd_map.get(sv.ma_chi_doan) if sv.ma_chi_doan else None,
            "noi_dung": yc.noi_dung,
            "duong_dan_minh_chung": yc.duong_dan_minh_chung,
            "trang_thai": yc.trang_thai,
            "thoi_diem_gui": yc.thoi_diem_gui,
            "thoi_diem_xu_ly": yc.thoi_diem_xu_ly,
        }
        for yc, sv in q.all()
    ]


@router.post("/review-requests/{req_id}/review")
def review_student_profile_request(
    req_id: int,
    payload: ReviewRequestAction,
    user: TaiKhoan = Depends(require_roles("BCH_LCD", "ADMIN_DOAN")),
    db: Session = Depends(get_db),
):
    yc = db.query(YeuCauHoSo).filter(YeuCauHoSo.ma_yeu_cau == req_id).first()
    if not yc:
        raise HTTPException(status_code=404, detail="Không tìm thấy yêu cầu xét duyệt")

    sv = db.query(SinhVien).filter(SinhVien.ma_sinh_vien == yc.ma_sinh_vien).first()
    ctx = get_user_context(db, user)
    if ctx["vai_tro"] == "BCH_LCD" and (not sv or sv.ma_chi_doan not in (ctx["ma_chi_doan_list"] or [])):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Bạn chỉ duyệt yêu cầu của SV trong Chi đoàn phụ trách")

    action = payload.action.upper()
    if action not in ("APPROVE", "REJECT"):
        raise HTTPException(status_code=400, detail="Hành động không hợp lệ (APPROVE hoặc REJECT)")

    reason = (payload.ly_do or "").strip()
    if action == "REJECT" and not reason:
        raise HTTPException(status_code=400, detail="Bắt buộc nhập lý do khi từ chối yêu cầu")

    yc.trang_thai = "DA_DUYET" if action == "APPROVE" else "TU_CHOI"
    yc.thoi_diem_xu_ly = datetime.now()
    yc.ma_nguoi_xu_ly = user.ma_tai_khoan

    if sv and sv.ma_tai_khoan:
        db.add(
            ThongBao(
                ma_nguoi_nhan=sv.ma_tai_khoan,
                tieu_de="Yêu cầu xét duyệt hồ sơ " + ("đã được duyệt" if action == "APPROVE" else "bị từ chối"),
                noi_dung=(
                    "Yêu cầu đính chính / xác nhận hồ sơ của bạn đã được phê duyệt."
                    if action == "APPROVE"
                    else f"Lý do từ chối: {reason}"
                ),
                loai="HO_SO",
            )
        )
    db.add(
        AuditLog(
            ma_nguoi_thuc_hien=user.ma_tai_khoan,
            hanh_dong=f"DUYET_YEU_CAU_HO_SO_{action}",
            doi_tuong="yeu_cau_ho_so",
            ma_doi_tuong=str(yc.ma_yeu_cau),
            chi_tiet=f"{action} yêu cầu hồ sơ #{yc.ma_yeu_cau} của SV {sv.mssv if sv else yc.ma_sinh_vien}",
        )
    )
    db.commit()
    return {"message": "Đã phê duyệt yêu cầu hồ sơ." if action == "APPROVE" else "Đã từ chối yêu cầu hồ sơ.", "trang_thai": yc.trang_thai}


@router.get("/me/review-requests", response_model=list[ReviewRequestOut])
def list_review_requests(user: TaiKhoan = Depends(get_current_user), db: Session = Depends(get_db)):
    sv = _get_sv(db, user)
    return (
        db.query(YeuCauHoSo)
        .filter(YeuCauHoSo.ma_sinh_vien == sv.ma_sinh_vien)
        .order_by(YeuCauHoSo.thoi_diem_gui.desc())
        .all()
    )


@router.get("/me/events")
def list_my_events(user: TaiKhoan = Depends(get_current_user), db: Session = Depends(get_db)):
    sv = _get_sv(db, user)
    rows = (
        db.query(DangKy, HoatDong, DiemDanh)
        .join(HoatDong, DangKy.ma_hoat_dong == HoatDong.ma_hoat_dong)
        .outerjoin(DiemDanh, DiemDanh.ma_dang_ky == DangKy.ma_dang_ky)
        .filter(DangKy.ma_sinh_vien == sv.ma_sinh_vien, DangKy.trang_thai == "DA_DANG_KY")
        .order_by(HoatDong.thoi_gian_bat_dau.desc())
        .all()
    )
    clubs_map = {c.ma_clb: c.ten for c in db.query(CauLacBo).all()}
    cd_map = {c.ma_chi_doan: c.ten for c in db.query(ChiDoan).all()}

    items = []
    for reg, ev, dd in rows:
        ten_don_vi = (
            clubs_map.get(ev.ma_clb)
            if ev.ma_clb
            else (cd_map.get(ev.ma_chi_doan) if ev.ma_chi_doan else "Đoàn Học viện PTIT HCM")
        ) or "Đoàn Học viện PTIT HCM"
        items.append(
            {
                "ma_dang_ky": reg.ma_dang_ky,
                "ma_hoat_dong": ev.ma_hoat_dong,
                "ten": ev.ten,
                "ten_don_vi": ten_don_vi,
                "dia_diem": ev.dia_diem,
                "thoi_gian_bat_dau": ev.thoi_gian_bat_dau,
                "thoi_gian_ket_thuc": ev.thoi_gian_ket_thuc,
                "anh_bia_url": ev.anh_bia_url,
                "diem_ren_luyen_quy_doi": float(ev.diem_ren_luyen_quy_doi)
                if ev.diem_ren_luyen_quy_doi is not None
                else None,
                "trang_thai_su_kien": effective_event_status(
                    ev.trang_thai, ev.thoi_gian_bat_dau, ev.thoi_gian_ket_thuc
                ),
                "ma_qr": reg.ma_qr,
                "thoi_diem_dang_ky": reg.thoi_diem_dang_ky,
                "da_diem_danh": dd is not None and dd.trang_thai == "HOP_LE",
                "thoi_diem_diem_danh": dd.thoi_diem_diem_danh if dd else None,
            }
        )
    return items
