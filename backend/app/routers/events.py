from datetime import datetime
import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_current_user, get_user_context, require_roles
from app.models.models import (
    AuditLog,
    CauLacBo,
    ChiDoan,
    DangKy,
    HoatDong,
    KyRenLuyen,
    SinhVien,
    TaiKhoan,
    ThongBao,
    TieuChiRenLuyen,
)
from app.schemas.event import (
    ConflictInfo,
    EventCancelRequest,
    EventCreate,
    EventOut,
    EventPublishRequest,
    EventRegisterRequest,
    EventReviewRequest,
    EventUpdate,
    RegistrationResult,
)

router = APIRouter(prefix="/api/events", tags=["events"])

PUBLIC_EVENT_STATUSES = ("DA_DANG_TAI", "DANG_DIEN_RA", "DA_KET_THUC", "DA_CHOT")


def effective_event_status(
    trang_thai: str,
    start: datetime | None,
    end: datetime | None,
) -> str:
    """Đồng bộ trạng thái hiển thị theo thời gian thực cho sự kiện đã đăng tải."""
    if trang_thai not in ("DA_DANG_TAI", "DANG_DIEN_RA"):
        return trang_thai
    now = datetime.now()
    if end is not None and now > end:
        return "DA_KET_THUC"
    if start is not None and start <= now and (end is None or now <= end):
        return "DANG_DIEN_RA"
    return "DA_DANG_TAI"


def _naive(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is not None:
        return dt.astimezone().replace(tzinfo=None)
    return dt


def _validate_event_times(
    start: datetime,
    end: datetime,
    deadline: datetime | None,
) -> None:
    if end < start:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Thời gian kết thúc phải lớn hơn hoặc bằng thời gian bắt đầu",
        )
    if deadline is not None and deadline > start:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Hạn đăng ký phải nhỏ hơn hoặc bằng thời gian bắt đầu",
        )


def _find_schedule_conflicts(
    db: Session,
    dia_diem: str | None,
    start: datetime,
    end: datetime,
    exclude_event_id: int | None = None,
) -> list[ConflictInfo]:
    if not dia_diem or not dia_diem.strip():
        return []
    loc_norm = dia_diem.strip().lower()
    q = db.query(HoatDong).filter(
        HoatDong.trang_thai.in_(["DA_DUYET", "DA_DANG_TAI", "DANG_DIEN_RA"]),
        HoatDong.dia_diem.isnot(None),
        func.lower(func.trim(HoatDong.dia_diem)) == loc_norm,
        HoatDong.thoi_gian_bat_dau < end,
        HoatDong.thoi_gian_ket_thuc > start,
    )
    if exclude_event_id is not None:
        q = q.filter(HoatDong.ma_hoat_dong != exclude_event_id)
    rows = q.all()
    return [
        ConflictInfo(
            ma_hoat_dong=r.ma_hoat_dong,
            ten=r.ten,
            dia_diem=r.dia_diem,
            thoi_gian_bat_dau=r.thoi_gian_bat_dau,
            thoi_gian_ket_thuc=r.thoi_gian_ket_thuc,
        )
        for r in rows
    ]


def _serialize_event(
    db: Session,
    ev: HoatDong,
    sv_id: int | None = None,
    include_conflicts: bool = False,
    clubs_map: dict[int, str] | None = None,
    cd_map: dict[int, str] | None = None,
    ky_map: dict[int, str] | None = None,
    tc_map: dict[int, str] | None = None,
    reg_counts: dict[int, int] | None = None,
    my_regs: dict[int, DangKy] | None = None,
) -> EventOut:
    if clubs_map is not None:
        club_name = clubs_map.get(ev.ma_clb) if ev.ma_clb else None
    else:
        club = db.query(CauLacBo).filter(CauLacBo.ma_clb == ev.ma_clb).first() if ev.ma_clb else None
        club_name = club.ten if club else None

    if cd_map is not None:
        cd_name = cd_map.get(ev.ma_chi_doan) if ev.ma_chi_doan else None
    else:
        cd = db.query(ChiDoan).filter(ChiDoan.ma_chi_doan == ev.ma_chi_doan).first() if ev.ma_chi_doan else None
        cd_name = cd.ten if cd else None

    ten_don_vi = club_name or cd_name or "Đoàn Học viện PTIT HCM"

    if ky_map is not None:
        ten_ky = ky_map.get(ev.ma_ky_ren_luyen) if ev.ma_ky_ren_luyen else None
    else:
        ky = db.query(KyRenLuyen).filter(KyRenLuyen.ma_ky_ren_luyen == ev.ma_ky_ren_luyen).first() if ev.ma_ky_ren_luyen else None
        ten_ky = ky.ten if ky else None

    if tc_map is not None:
        ten_tc = tc_map.get(ev.ma_tieu_chi) if ev.ma_tieu_chi else None
    else:
        tc = db.query(TieuChiRenLuyen).filter(TieuChiRenLuyen.ma_tieu_chi == ev.ma_tieu_chi).first() if ev.ma_tieu_chi else None
        ten_tc = tc.ten if tc else None

    if reg_counts is not None:
        da_dk_count = reg_counts.get(ev.ma_hoat_dong, 0)
    else:
        da_dk_count = (
            db.query(func.count(DangKy.ma_dang_ky))
            .filter(DangKy.ma_hoat_dong == ev.ma_hoat_dong, DangKy.trang_thai == "DA_DANG_KY")
            .scalar()
            or 0
        )

    so_cho_con_lai = (
        max(0, ev.so_luong_toi_da - da_dk_count) if ev.so_luong_toi_da is not None else None
    )

    my_reg: DangKy | None = None
    if sv_id is not None:
        if my_regs is not None:
            my_reg = my_regs.get(ev.ma_hoat_dong)
        else:
            my_reg = (
                db.query(DangKy)
                .filter(DangKy.ma_hoat_dong == ev.ma_hoat_dong, DangKy.ma_sinh_vien == sv_id)
                .first()
            )

    is_registered = bool(my_reg and my_reg.trang_thai == "DA_DANG_KY")
    conflicts = (
        _find_schedule_conflicts(
            db, ev.dia_diem, ev.thoi_gian_bat_dau, ev.thoi_gian_ket_thuc, ev.ma_hoat_dong
        )
        if include_conflicts and ev.trang_thai in ("CHO_DUYET", "YEU_CAU_SUA", "NHAP")
        else []
    )

    eff_status = effective_event_status(ev.trang_thai, ev.thoi_gian_bat_dau, ev.thoi_gian_ket_thuc)

    return EventOut(
        ma_hoat_dong=ev.ma_hoat_dong,
        ma_clb=ev.ma_clb,
        ma_chi_doan=ev.ma_chi_doan,
        ma_nguoi_tao=ev.ma_nguoi_tao,
        ten_don_vi=ten_don_vi,
        ten=ev.ten,
        mo_ta=ev.mo_ta,
        thoi_gian_bat_dau=ev.thoi_gian_bat_dau,
        thoi_gian_ket_thuc=ev.thoi_gian_ket_thuc,
        dia_diem=ev.dia_diem,
        mo_dang_ky=ev.mo_dang_ky,
        han_dang_ky=ev.han_dang_ky,
        so_luong_toi_da=ev.so_luong_toi_da,
        so_luong_da_dang_ky=da_dk_count,
        so_cho_con_lai=so_cho_con_lai,
        diem_ren_luyen_quy_doi=float(ev.diem_ren_luyen_quy_doi) if ev.diem_ren_luyen_quy_doi is not None else None,
        ma_ky_ren_luyen=ev.ma_ky_ren_luyen,
        ten_ky_ren_luyen=ten_ky,
        ma_tieu_chi=ev.ma_tieu_chi,
        ten_tieu_chi=ten_tc,
        anh_bia_url=ev.anh_bia_url,
        frame_minh_chung_url=ev.frame_minh_chung_url,
        tags=ev.tags,
        dien_gia=ev.dien_gia,
        anh_dien_gia_url=ev.anh_dien_gia_url,
        kinh_phi_du_kien=float(ev.kinh_phi_du_kien) if ev.kinh_phi_du_kien is not None else None,
        teptin_ke_hoach_url=ev.teptin_ke_hoach_url,
        trang_thai=eff_status,
        ly_do_tu_choi=ev.ly_do_tu_choi,
        da_dang_ky=is_registered,
        trang_thai_dang_ky=my_reg.trang_thai if my_reg else None,
        ma_qr=my_reg.ma_qr if is_registered and my_reg else None,
        ghi_chu_dang_ky=my_reg.ghi_chu if is_registered and my_reg else None,
        canh_bao_trung_lich=conflicts,
    )


def _check_manage_permission(ev: HoatDong, ctx: dict) -> None:
    role = ctx["vai_tro"]
    if role == "ADMIN_DOAN":
        return
    if role == "BCN_CLB":
        if ctx["ma_clb"] is None or ev.ma_clb != ctx["ma_clb"]:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Bạn chỉ có thể quản lý sự kiện thuộc CLB của mình",
            )
        return
    if role == "BCH_LCD":
        if ev.ma_nguoi_tao == ctx["ma_tai_khoan"]:
            return
        if ev.ma_chi_doan is not None and ev.ma_chi_doan in ctx["ma_chi_doan_list"]:
            return
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Bạn chỉ có thể chỉnh sửa sự kiện thuộc Chi đoàn/LCĐ phụ trách",
        )
    raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Không có quyền thao tác")


@router.get("/meta")
def get_event_meta(
    user: TaiKhoan = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    kys = db.query(KyRenLuyen).order_by(KyRenLuyen.ma_ky_ren_luyen.desc()).all()
    tcs = db.query(TieuChiRenLuyen).order_by(TieuChiRenLuyen.thu_tu.asc()).all()
    clubs = db.query(CauLacBo).filter(CauLacBo.trang_thai == "HOAT_DONG").order_by(CauLacBo.ten.asc()).all()
    cds = db.query(ChiDoan).filter(ChiDoan.trang_thai == "HOAT_DONG").order_by(ChiDoan.ten.asc()).all()
    return {
        "ky_ren_luyen": [
            {"ma_ky_ren_luyen": k.ma_ky_ren_luyen, "ten": k.ten, "trang_thai": k.trang_thai}
            for k in kys
        ],
        "tieu_chi": [
            {
                "ma_tieu_chi": t.ma_tieu_chi,
                "ten": t.ten,
                "diem_toi_da": float(t.diem_toi_da),
                "ma_ky_ren_luyen": t.ma_ky_ren_luyen,
            }
            for t in tcs
        ],
        "clubs": [{"ma_clb": c.ma_clb, "ten": c.ten} for c in clubs],
        "chi_doans": [{"ma_chi_doan": c.ma_chi_doan, "ten": c.ten} for c in cds],
    }


@router.get("", response_model=list[EventOut])
def list_events(
    q: str | None = Query(default=None),
    filter: str = Query(default="ALL"),
    trang_thai: str | None = Query(default=None),
    scope: str = Query(default="PUBLIC"),
    user: TaiKhoan = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ctx = get_user_context(db, user)
    role = ctx["vai_tro"]
    sv_id = ctx["ma_sinh_vien"]

    query = db.query(HoatDong)

    if scope == "MANAGE" and role in ("BCN_CLB", "BCH_LCD", "ADMIN_DOAN"):
        if role == "BCN_CLB":
            if ctx["ma_clb"] is None:
                return []
            query = query.filter(HoatDong.ma_clb == ctx["ma_clb"])
        elif role == "BCH_LCD":
            # BCH LCĐ xem sự kiện của các CLB (để duyệt) và sự kiện Chi đoàn phụ trách
            query = query.filter(
                (HoatDong.ma_clb.isnot(None))
                | (HoatDong.ma_chi_doan.in_(ctx["ma_chi_doan_list"] or [-1]))
                | (HoatDong.ma_nguoi_tao == ctx["ma_tai_khoan"])
            )
        if trang_thai and trang_thai not in ("DA_DANG_TAI", "DANG_DIEN_RA", "DA_KET_THUC"):
            query = query.filter(HoatDong.trang_thai == trang_thai)
    else:
        # Cổng Sinh viên / Public: chỉ hiển thị sự kiện đã đăng tải, đang diễn ra hoặc đã chốt
        query = query.filter(HoatDong.trang_thai.in_(PUBLIC_EVENT_STATUSES))

    if q and q.strip():
        kw = f"%{q.strip()}%"
        query = query.filter((HoatDong.ten.ilike(kw)) | (HoatDong.dia_diem.ilike(kw)))

    events = query.order_by(HoatDong.thoi_gian_bat_dau.asc()).all()

    # Batch load lookup maps
    clubs_map = {c.ma_clb: c.ten for c in db.query(CauLacBo).all()}
    cd_map = {c.ma_chi_doan: c.ten for c in db.query(ChiDoan).all()}
    ky_map = {k.ma_ky_ren_luyen: k.ten for k in db.query(KyRenLuyen).all()}
    tc_map = {t.ma_tieu_chi: t.ten for t in db.query(TieuChiRenLuyen).all()}

    counts_rows = (
        db.query(DangKy.ma_hoat_dong, func.count(DangKy.ma_dang_ky))
        .filter(DangKy.trang_thai == "DA_DANG_KY")
        .group_by(DangKy.ma_hoat_dong)
        .all()
    )
    reg_counts = {row[0]: row[1] for row in counts_rows}

    my_regs: dict[int, DangKy] = {}
    if sv_id is not None:
        for r in db.query(DangKy).filter(DangKy.ma_sinh_vien == sv_id).all():
            my_regs[r.ma_hoat_dong] = r

    include_conflicts = scope == "MANAGE" and role in ("BCH_LCD", "ADMIN_DOAN")
    now = datetime.now()
    result: list[EventOut] = []

    for ev in events:
        out = _serialize_event(
            db,
            ev,
            sv_id=sv_id,
            include_conflicts=include_conflicts,
            clubs_map=clubs_map,
            cd_map=cd_map,
            ky_map=ky_map,
            tc_map=tc_map,
            reg_counts=reg_counts,
            my_regs=my_regs,
        )
        if scope == "MANAGE" and trang_thai in ("DA_DANG_TAI", "DANG_DIEN_RA", "DA_KET_THUC"):
            if out.trang_thai != trang_thai:
                continue
        if filter == "UPCOMING":
            if out.trang_thai == "DA_DANG_TAI" and ev.thoi_gian_bat_dau > now:
                result.append(out)
        elif filter == "ONGOING":
            if out.trang_thai == "DANG_DIEN_RA":
                result.append(out)
        elif filter == "REGISTERED":
            if out.da_dang_ky:
                result.append(out)
        elif filter == "PAST":
            if out.trang_thai in ("DA_KET_THUC", "DA_CHOT"):
                result.append(out)
        else:
            result.append(out)

    return result


@router.get("/{event_id}", response_model=EventOut)
def get_event_detail(
    event_id: int,
    user: TaiKhoan = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ev = db.query(HoatDong).filter(HoatDong.ma_hoat_dong == event_id).first()
    if not ev:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy sự kiện")

    ctx = get_user_context(db, user)
    role = ctx["vai_tro"]
    if role == "SINH_VIEN" and ev.trang_thai not in PUBLIC_EVENT_STATUSES:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Sự kiện chưa được đăng tải")

    return _serialize_event(
        db,
        ev,
        sv_id=ctx["ma_sinh_vien"],
        include_conflicts=role in ("BCH_LCD", "ADMIN_DOAN"),
    )


@router.post("", response_model=EventOut, status_code=status.HTTP_201_CREATED)
def create_event(
    payload: EventCreate,
    user: TaiKhoan = Depends(require_roles("BCN_CLB", "BCH_LCD", "ADMIN_DOAN")),
    db: Session = Depends(get_db),
):
    ctx = get_user_context(db, user)
    role = ctx["vai_tro"]

    start = _naive(payload.thoi_gian_bat_dau)
    end = _naive(payload.thoi_gian_ket_thuc)
    deadline = _naive(payload.han_dang_ky)
    assert start is not None and end is not None
    _validate_event_times(start, end, deadline)

    ma_clb = payload.ma_clb
    ma_chi_doan = payload.ma_chi_doan
    if role == "BCN_CLB":
        if ctx["ma_clb"] is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Tài khoản BCN chưa được gắn với Câu lạc bộ nào",
            )
        ma_clb = ctx["ma_clb"]
        ma_chi_doan = None
    elif role == "BCH_LCD":
        if not ctx["ma_chi_doan_list"]:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Tài khoản BCH LCĐ chưa được phân công Chi đoàn phụ trách",
            )
        ma_chi_doan = (
            payload.ma_chi_doan
            if payload.ma_chi_doan in ctx["ma_chi_doan_list"]
            else ctx["ma_chi_doan_list"][0]
        )
        ma_clb = None

    if payload.luu_nhap:
        initial_status = "NHAP"
    elif role in ("BCN_CLB", "BCH_LCD"):
        # Quy trình 2.3.1: cả BCN CLB và BCH LCĐ khi tạo sự kiện đều gửi xét duyệt lên cấp trên
        initial_status = "CHO_DUYET"
    else:
        # BCH Đoàn Học viện (ADMIN_DOAN) tạo sự kiện -> kiểm tra trùng lịch rồi chuyển DA_DUYET (sẵn sàng đăng tải)
        conflicts = _find_schedule_conflicts(db, payload.dia_diem, start, end)
        if conflicts:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Trùng lịch và địa điểm với sự kiện đã duyệt: {conflicts[0].ten}",
            )
        initial_status = "DA_DUYET"

    # Đảm bảo Kỳ rèn luyện đang mở và Tiêu chí ĐRL khớp đúng Kỳ rèn luyện đó
    resolved_ky = payload.ma_ky_ren_luyen
    if resolved_ky is None:
        open_ky = (
            db.query(KyRenLuyen)
            .filter(KyRenLuyen.trang_thai == "MO")
            .order_by(KyRenLuyen.ma_ky_ren_luyen.desc())
            .first()
        )
        resolved_ky = open_ky.ma_ky_ren_luyen if open_ky else None
    else:
        ky_obj = db.query(KyRenLuyen).filter(KyRenLuyen.ma_ky_ren_luyen == resolved_ky).first()
        if not ky_obj or ky_obj.trang_thai != "MO":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Chỉ được gắn sự kiện vào Kỳ rèn luyện đang mở",
            )

    resolved_tc = payload.ma_tieu_chi
    if resolved_ky and resolved_tc:
        tc_obj = db.query(TieuChiRenLuyen).filter(TieuChiRenLuyen.ma_tieu_chi == resolved_tc).first()
        if tc_obj and tc_obj.ma_ky_ren_luyen != resolved_ky:
            matched_tc = (
                db.query(TieuChiRenLuyen)
                .filter(TieuChiRenLuyen.ma_ky_ren_luyen == resolved_ky, TieuChiRenLuyen.thu_tu == tc_obj.thu_tu)
                .first()
            )
            resolved_tc = matched_tc.ma_tieu_chi if matched_tc else resolved_tc

    ev = HoatDong(
        ma_clb=ma_clb,
        ma_chi_doan=ma_chi_doan,
        ma_nguoi_tao=user.ma_tai_khoan,
        ten=payload.ten.strip(),
        mo_ta=payload.mo_ta.strip() if payload.mo_ta else None,
        thoi_gian_bat_dau=start,
        thoi_gian_ket_thuc=end,
        dia_diem=payload.dia_diem.strip(),
        mo_dang_ky=payload.mo_dang_ky,
        han_dang_ky=deadline,
        so_luong_toi_da=payload.so_luong_toi_da,
        diem_ren_luyen_quy_doi=payload.diem_ren_luyen_quy_doi,
        ma_ky_ren_luyen=resolved_ky,
        ma_tieu_chi=resolved_tc,
        anh_bia_url=payload.anh_bia_url.strip() if payload.anh_bia_url else None,
        frame_minh_chung_url=payload.frame_minh_chung_url.strip() if payload.frame_minh_chung_url else None,
        tags=payload.tags.strip() if payload.tags else None,
        dien_gia=payload.dien_gia.strip() if payload.dien_gia else None,
        anh_dien_gia_url=payload.anh_dien_gia_url.strip() if payload.anh_dien_gia_url else None,
        kinh_phi_du_kien=payload.kinh_phi_du_kien,
        teptin_ke_hoach_url=payload.teptin_ke_hoach_url.strip() if payload.teptin_ke_hoach_url else None,
        trang_thai=initial_status,
    )
    db.add(ev)
    db.flush()

    db.add(
        AuditLog(
            ma_nguoi_thuc_hien=user.ma_tai_khoan,
            hanh_dong="TAO_SU_KIEN",
            doi_tuong="hoat_dong",
            ma_doi_tuong=str(ev.ma_hoat_dong),
            chi_tiet=f"Tạo sự kiện '{ev.ten}' (trạng thái: {ev.trang_thai})",
        )
    )
    db.commit()
    db.refresh(ev)
    return _serialize_event(db, ev, include_conflicts=role in ("BCH_LCD", "ADMIN_DOAN"))


@router.put("/{event_id}", response_model=EventOut)
def update_event(
    event_id: int,
    payload: EventUpdate,
    user: TaiKhoan = Depends(require_roles("BCN_CLB", "BCH_LCD", "ADMIN_DOAN")),
    db: Session = Depends(get_db),
):
    ev = db.query(HoatDong).filter(HoatDong.ma_hoat_dong == event_id).first()
    if not ev:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy sự kiện")

    ctx = get_user_context(db, user)
    _check_manage_permission(ev, ctx)

    if ev.trang_thai in ("DA_CHOT", "DA_HUY"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Không thể chỉnh sửa sự kiện đã chốt hoặc đã hủy",
        )

    new_start = _naive(payload.thoi_gian_bat_dau) if payload.thoi_gian_bat_dau is not None else ev.thoi_gian_bat_dau
    new_end = _naive(payload.thoi_gian_ket_thuc) if payload.thoi_gian_ket_thuc is not None else ev.thoi_gian_ket_thuc
    new_deadline = _naive(payload.han_dang_ky) if payload.han_dang_ky is not None else ev.han_dang_ky
    _validate_event_times(new_start, new_end, new_deadline)

    if payload.ten is not None:
        ev.ten = payload.ten.strip()
    if payload.mo_ta is not None:
        ev.mo_ta = payload.mo_ta.strip() or None
    if payload.kinh_phi_du_kien is not None:
        ev.kinh_phi_du_kien = payload.kinh_phi_du_kien
    if payload.teptin_ke_hoach_url is not None:
        ev.teptin_ke_hoach_url = payload.teptin_ke_hoach_url.strip() or None
    ev.thoi_gian_bat_dau = new_start
    ev.thoi_gian_ket_thuc = new_end
    ev.han_dang_ky = new_deadline
    if payload.dia_diem is not None:
        ev.dia_diem = payload.dia_diem.strip()
    if payload.so_luong_toi_da is not None:
        ev.so_luong_toi_da = payload.so_luong_toi_da
    if payload.diem_ren_luyen_quy_doi is not None:
        ev.diem_ren_luyen_quy_doi = payload.diem_ren_luyen_quy_doi
    if payload.ma_ky_ren_luyen is not None:
        ev.ma_ky_ren_luyen = payload.ma_ky_ren_luyen
    if payload.ma_tieu_chi is not None:
        ev.ma_tieu_chi = payload.ma_tieu_chi
    if payload.anh_bia_url is not None:
        ev.anh_bia_url = payload.anh_bia_url.strip() or None
    if payload.frame_minh_chung_url is not None:
        ev.frame_minh_chung_url = payload.frame_minh_chung_url.strip() or None
    if payload.tags is not None:
        ev.tags = payload.tags.strip() or None
    if payload.dien_gia is not None:
        ev.dien_gia = payload.dien_gia.strip() or None
    if payload.anh_dien_gia_url is not None:
        ev.anh_dien_gia_url = payload.anh_dien_gia_url.strip() or None
    if payload.mo_dang_ky is not None:
        ev.mo_dang_ky = payload.mo_dang_ky

    # Nếu BCN hoặc BCH LCĐ sửa lại sau khi bị yêu cầu chỉnh sửa / nháp -> gửi lại duyệt
    if ctx["vai_tro"] in ("BCN_CLB", "BCH_LCD") and ev.trang_thai in ("YEU_CAU_SUA", "NHAP"):
        ev.trang_thai = "CHO_DUYET"
        ev.ly_do_tu_choi = None

    db.add(
        AuditLog(
            ma_nguoi_thuc_hien=user.ma_tai_khoan,
            hanh_dong="SUA_SU_KIEN",
            doi_tuong="hoat_dong",
            ma_doi_tuong=str(ev.ma_hoat_dong),
            chi_tiet=f"Cập nhật sự kiện '{ev.ten}'",
        )
    )
    db.commit()
    db.refresh(ev)
    return _serialize_event(db, ev, include_conflicts=ctx["vai_tro"] in ("BCH_LCD", "ADMIN_DOAN"))


@router.post("/{event_id}/review", response_model=EventOut)
def review_event(
    event_id: int,
    payload: EventReviewRequest,
    user: TaiKhoan = Depends(require_roles("BCH_LCD", "ADMIN_DOAN")),
    db: Session = Depends(get_db),
):
    ev = db.query(HoatDong).filter(HoatDong.ma_hoat_dong == event_id).first()
    if not ev:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy sự kiện")

    ctx = get_user_context(db, user)
    if ctx["vai_tro"] == "BCH_LCD" and ev.ma_clb is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Sự kiện cấp Chi đoàn/LCĐ phải do Ban Chấp hành Đoàn Học viện xét duyệt",
        )

    if ev.trang_thai not in ("CHO_DUYET", "YEU_CAU_SUA"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Chỉ có thể xét duyệt sự kiện đang ở trạng thái Chờ duyệt hoặc Yêu cầu chỉnh sửa",
        )

    reason = (payload.ly_do or "").strip()
    if payload.action in ("REQUEST_EDIT", "REJECT") and not reason:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Bắt buộc nhập lý do khi yêu cầu chỉnh sửa hoặc từ chối kế hoạch sự kiện",
        )

    if payload.action == "APPROVE":
        conflicts = _find_schedule_conflicts(
            db, ev.dia_diem, ev.thoi_gian_bat_dau, ev.thoi_gian_ket_thuc, ev.ma_hoat_dong
        )
        if conflicts:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Không thể duyệt: trùng lịch & địa điểm với sự kiện '{conflicts[0].ten}' ({conflicts[0].dia_diem})",
            )
        ev.trang_thai = "DA_DUYET"
        ev.ly_do_tu_choi = None
        tb_title = f"Yêu cầu tổ chức sự kiện '{ev.ten}' đã được duyệt"
        tb_body = "Vui lòng tải lên frame minh chứng, ảnh bìa, hoàn thiện nội dung và bấm Đăng tải sự kiện lên hệ thống."
    elif payload.action == "REQUEST_EDIT":
        ev.trang_thai = "YEU_CAU_SUA"
        ev.ly_do_tu_choi = reason
        tb_title = f"Yêu cầu chỉnh sửa sự kiện '{ev.ten}'"
        tb_body = f"Lý do: {reason}"
    else:
        ev.trang_thai = "TU_CHOI"
        ev.ly_do_tu_choi = reason
        ev.mo_dang_ky = False
        tb_title = f"Sự kiện '{ev.ten}' bị từ chối"
        tb_body = f"Lý do: {reason}"

    db.add(
        ThongBao(
            ma_nguoi_nhan=ev.ma_nguoi_tao,
            tieu_de=tb_title,
            noi_dung=tb_body,
            loai="SU_KIEN",
        )
    )
    db.add(
        AuditLog(
            ma_nguoi_thuc_hien=user.ma_tai_khoan,
            hanh_dong=f"DUYET_SU_KIEN_{payload.action}",
            doi_tuong="hoat_dong",
            ma_doi_tuong=str(ev.ma_hoat_dong),
            chi_tiet=f"{payload.action} sự kiện '{ev.ten}'" + (f" - {reason}" if reason else ""),
        )
    )
    db.commit()
    db.refresh(ev)
    return _serialize_event(db, ev, include_conflicts=True)


@router.post("/{event_id}/publish", response_model=EventOut)
def publish_event(
    event_id: int,
    payload: EventPublishRequest | None = None,
    user: TaiKhoan = Depends(require_roles("BCN_CLB", "BCH_LCD", "ADMIN_DOAN")),
    db: Session = Depends(get_db),
):
    ev = db.query(HoatDong).filter(HoatDong.ma_hoat_dong == event_id).first()
    if not ev:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy sự kiện")

    ctx = get_user_context(db, user)
    _check_manage_permission(ev, ctx)

    if ev.trang_thai != "DA_DUYET":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Chỉ có thể đăng tải sự kiện sau khi kế hoạch đã được phê duyệt",
        )

    if payload:
        if payload.mo_ta is not None:
            ev.mo_ta = payload.mo_ta.strip() or ev.mo_ta
        if payload.anh_bia_url is not None:
            ev.anh_bia_url = payload.anh_bia_url.strip() or ev.anh_bia_url
        if payload.frame_minh_chung_url is not None:
            ev.frame_minh_chung_url = payload.frame_minh_chung_url.strip() or ev.frame_minh_chung_url
        if payload.tags is not None:
            ev.tags = payload.tags.strip() or ev.tags
        if payload.dien_gia is not None:
            ev.dien_gia = payload.dien_gia.strip() or ev.dien_gia
        if payload.anh_dien_gia_url is not None:
            ev.anh_dien_gia_url = payload.anh_dien_gia_url.strip() or ev.anh_dien_gia_url

    ev.trang_thai = "DA_DANG_TAI"
    ev.mo_dang_ky = True

    db.add(
        AuditLog(
            ma_nguoi_thuc_hien=user.ma_tai_khoan,
            hanh_dong="DANG_TAI_SU_KIEN",
            doi_tuong="hoat_dong",
            ma_doi_tuong=str(ev.ma_hoat_dong),
            chi_tiet=f"Đăng tải sự kiện '{ev.ten}' lên cổng sinh viên",
        )
    )
    db.commit()
    db.refresh(ev)
    return _serialize_event(db, ev)


@router.post("/{event_id}/cancel-event", response_model=EventOut)
def cancel_event_by_manager(
    event_id: int,
    payload: EventCancelRequest,
    user: TaiKhoan = Depends(require_roles("BCN_CLB", "BCH_LCD", "ADMIN_DOAN")),
    db: Session = Depends(get_db),
):
    ev = db.query(HoatDong).filter(HoatDong.ma_hoat_dong == event_id).first()
    if not ev:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy sự kiện")

    ctx = get_user_context(db, user)
    _check_manage_permission(ev, ctx)

    if ev.trang_thai in ("DA_CHOT", "DA_HUY"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Sự kiện đã chốt hoặc đã hủy trước đó",
        )

    reason = (payload.ly_do or "").strip() or "Đơn vị tổ chức hủy sự kiện"
    ev.trang_thai = "DA_HUY"
    ev.mo_dang_ky = False
    ev.ly_do_tu_choi = reason

    # Gửi thông báo cho tất cả sinh viên đã đăng ký
    regs = (
        db.query(DangKy)
        .filter(DangKy.ma_hoat_dong == ev.ma_hoat_dong, DangKy.trang_thai == "DA_DANG_KY")
        .all()
    )
    if regs:
        sv_ids = [r.ma_sinh_vien for r in regs]
        svs = db.query(SinhVien).filter(SinhVien.ma_sinh_vien.in_(sv_ids)).all()
        for sv in svs:
            if sv.ma_tai_khoan:
                db.add(
                    ThongBao(
                        ma_nguoi_nhan=sv.ma_tai_khoan,
                        tieu_de=f"Sự kiện '{ev.ten}' đã bị hủy",
                        noi_dung=f"Lý do hủy: {reason}",
                        loai="SU_KIEN",
                    )
                )

    db.add(
        AuditLog(
            ma_nguoi_thuc_hien=user.ma_tai_khoan,
            hanh_dong="HUY_SU_KIEN",
            doi_tuong="hoat_dong",
            ma_doi_tuong=str(ev.ma_hoat_dong),
            chi_tiet=f"Hủy sự kiện '{ev.ten}' - {reason}",
        )
    )
    db.commit()
    db.refresh(ev)
    return _serialize_event(db, ev)


@router.post("/{event_id}/register", response_model=RegistrationResult)
def register_event(
    event_id: int,
    payload: EventRegisterRequest | None = None,
    user: TaiKhoan = Depends(require_roles("SINH_VIEN")),
    db: Session = Depends(get_db),
):
    sv = db.query(SinhVien).filter(SinhVien.ma_tai_khoan == user.ma_tai_khoan).first()
    if not sv:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy hồ sơ sinh viên")

    # Khóa dòng sự kiện trong transaction để đảm bảo an toàn chỉ tiêu (quota)
    ev = (
        db.query(HoatDong)
        .filter(HoatDong.ma_hoat_dong == event_id)
        .with_for_update()
        .first()
    )
    if not ev:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy sự kiện")

    if ev.trang_thai not in ("DA_DANG_TAI", "DANG_DIEN_RA") or not ev.mo_dang_ky:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Sự kiện hiện không mở đăng ký",
        )

    now = datetime.now()
    if ev.han_dang_ky is not None and now > ev.han_dang_ky:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Đã quá hạn đăng ký sự kiện",
        )
    if now >= ev.thoi_gian_ket_thuc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Sự kiện đã kết thúc",
        )

    existing = (
        db.query(DangKy)
        .filter(DangKy.ma_sinh_vien == sv.ma_sinh_vien, DangKy.ma_hoat_dong == ev.ma_hoat_dong)
        .first()
    )
    if existing and existing.trang_thai == "DA_DANG_KY":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Bạn đã đăng ký sự kiện này rồi",
        )

    # Kiểm tra trùng khung giờ với các sự kiện khác đã đăng ký
    overlapping = (
        db.query(HoatDong)
        .join(DangKy, DangKy.ma_hoat_dong == HoatDong.ma_hoat_dong)
        .filter(
            DangKy.ma_sinh_vien == sv.ma_sinh_vien,
            DangKy.trang_thai == "DA_DANG_KY",
            HoatDong.ma_hoat_dong != ev.ma_hoat_dong,
            HoatDong.trang_thai.in_(["DA_DANG_TAI", "DANG_DIEN_RA"]),
            HoatDong.thoi_gian_bat_dau < ev.thoi_gian_ket_thuc,
            HoatDong.thoi_gian_ket_thuc > ev.thoi_gian_bat_dau,
        )
        .first()
    )
    if overlapping:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Khung giờ bị trùng với sự kiện bạn đã đăng ký: '{overlapping.ten}'",
        )

    # Kiểm tra chỉ tiêu số lượng tối đa
    current_count = (
        db.query(func.count(DangKy.ma_dang_ky))
        .filter(DangKy.ma_hoat_dong == ev.ma_hoat_dong, DangKy.trang_thai == "DA_DANG_KY")
        .scalar()
        or 0
    )
    if ev.so_luong_toi_da is not None and current_count >= ev.so_luong_toi_da:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Sự kiện đã hết chỗ đăng ký",
        )

    ghi_chu = payload.ghi_chu.strip() if (payload and payload.ghi_chu) else None
    if payload and payload.so_dien_thoai and payload.so_dien_thoai.strip():
        phone = payload.so_dien_thoai.strip()
        if phone.isdigit() and len(phone) == 10:
            sv.so_dien_thoai = phone

    qr_token = f"PTIT-EV{ev.ma_hoat_dong}-SV{sv.ma_sinh_vien}-{uuid.uuid4().hex[:10].upper()}"
    if existing:
        existing.trang_thai = "DA_DANG_KY"
        existing.thoi_diem_dang_ky = now
        existing.ma_qr = qr_token
        existing.ghi_chu = ghi_chu
        reg = existing
    else:
        reg = DangKy(
            ma_sinh_vien=sv.ma_sinh_vien,
            ma_hoat_dong=ev.ma_hoat_dong,
            trang_thai="DA_DANG_KY",
            ma_qr=qr_token,
            ghi_chu=ghi_chu,
        )
        db.add(reg)

    db.commit()
    db.refresh(reg)

    new_count = current_count + 1
    remaining = max(0, ev.so_luong_toi_da - new_count) if ev.so_luong_toi_da is not None else None
    return RegistrationResult(
        message="Đăng ký tham gia sự kiện thành công!",
        ma_dang_ky=reg.ma_dang_ky,
        ma_hoat_dong=ev.ma_hoat_dong,
        trang_thai=reg.trang_thai,
        ma_qr=reg.ma_qr,
        so_luong_da_dang_ky=new_count,
        so_cho_con_lai=remaining,
    )


@router.post("/{event_id}/cancel", response_model=RegistrationResult)
def cancel_registration(
    event_id: int,
    user: TaiKhoan = Depends(require_roles("SINH_VIEN")),
    db: Session = Depends(get_db),
):
    sv = db.query(SinhVien).filter(SinhVien.ma_tai_khoan == user.ma_tai_khoan).first()
    if not sv:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy hồ sơ sinh viên")

    ev = (
        db.query(HoatDong)
        .filter(HoatDong.ma_hoat_dong == event_id)
        .with_for_update()
        .first()
    )
    if not ev:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy sự kiện")

    reg = (
        db.query(DangKy)
        .filter(
            DangKy.ma_sinh_vien == sv.ma_sinh_vien,
            DangKy.ma_hoat_dong == ev.ma_hoat_dong,
            DangKy.trang_thai == "DA_DANG_KY",
        )
        .first()
    )
    if not reg:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Bạn chưa đăng ký sự kiện này hoặc đã hủy trước đó",
        )

    if datetime.now() >= ev.thoi_gian_bat_dau:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Không thể hủy đăng ký sau khi sự kiện đã bắt đầu",
        )

    reg.trang_thai = "DA_HUY"
    db.commit()

    new_count = (
        db.query(func.count(DangKy.ma_dang_ky))
        .filter(DangKy.ma_hoat_dong == ev.ma_hoat_dong, DangKy.trang_thai == "DA_DANG_KY")
        .scalar()
        or 0
    )
    remaining = max(0, ev.so_luong_toi_da - new_count) if ev.so_luong_toi_da is not None else None
    return RegistrationResult(
        message="Đã hủy đăng ký sự kiện thành công.",
        ma_dang_ky=reg.ma_dang_ky,
        ma_hoat_dong=ev.ma_hoat_dong,
        trang_thai=reg.trang_thai,
        ma_qr=None,
        so_luong_da_dang_ky=new_count,
        so_cho_con_lai=remaining,
    )
