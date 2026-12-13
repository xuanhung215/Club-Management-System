from datetime import date, datetime

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_user_context, require_roles
from app.models.models import (
    AuditLog,
    BaiDangCLB,
    BanChuyenMon,
    CauLacBo,
    DonGiaNhapCLB,
    HoatDong,
    SinhVien,
    TaiKhoan,
    ThanhVienCLB,
    ThongBao,
    VaiTro,
    YeuCauChucVu,
)
from app.routers.events import effective_event_status
from app.schemas.club import (
    ApplicationReviewRequest,
    ClubDetail,
    ClubEventOut,
    ClubListItem,
    ClubMemberOut,
    ClubPostCreate,
    ClubPostUpdate,
    ClubUpdate,
    DepartmentCreate,
    DepartmentUpdate,
    JoinClubRequest,
    MemberUpdateRequest,
    TransferLeadershipRequest,
)

router = APIRouter(prefix="/api/clubs", tags=["clubs"])


PUBLIC_EVENT_STATUSES = ("DA_DANG_TAI", "DANG_DIEN_RA", "DA_CHOT", "DA_KET_THUC")


def _build_club_detail(db: Session, clb: CauLacBo) -> ClubDetail:
    bans = db.query(BanChuyenMon).filter(BanChuyenMon.ma_clb == clb.ma_clb).order_by(BanChuyenMon.ma_ban.asc()).all()
    members = (
        db.query(ThanhVienCLB, SinhVien, BanChuyenMon.ten_ban)
        .join(SinhVien, ThanhVienCLB.ma_sinh_vien == SinhVien.ma_sinh_vien)
        .outerjoin(BanChuyenMon, ThanhVienCLB.ma_ban == BanChuyenMon.ma_ban)
        .filter(ThanhVienCLB.ma_clb == clb.ma_clb, ThanhVienCLB.trang_thai == "DANG_HOAT_DONG")
        .all()
    )
    events = (
        db.query(HoatDong)
        .filter(HoatDong.ma_clb == clb.ma_clb, HoatDong.trang_thai.in_(PUBLIC_EVENT_STATUSES))
        .order_by(HoatDong.thoi_gian_bat_dau.desc())
        .limit(20)
        .all()
    )

    return ClubDetail(
        ma_clb=clb.ma_clb,
        ten=clb.ten,
        mo_ta=clb.mo_ta,
        su_menh=clb.su_menh,
        nhiem_vu=clb.nhiem_vu,
        slogan=clb.slogan,
        loai_hinh=clb.loai_hinh,
        logo_url=clb.logo_url,
        anh_bia_url=clb.anh_bia_url,
        lien_he=clb.lien_he,
        dia_diem=clb.dia_diem,
        trang_thai=clb.trang_thai,
        ban_chuyen_mon=[{"ma_ban": b.ma_ban, "ten_ban": b.ten_ban, "mo_ta": b.mo_ta} for b in bans],
        thanh_vien=[
            ClubMemberOut(
                ho_ten=sv.ho_ten,
                mssv=sv.mssv,
                chuc_vu=tv.chuc_vu,
                ten_ban=ten_ban,
                trang_thai=tv.trang_thai,
            )
            for tv, sv, ten_ban in members
        ],
        su_kien=[
            ClubEventOut(
                ma_hoat_dong=e.ma_hoat_dong,
                ten=e.ten,
                thoi_gian_bat_dau=e.thoi_gian_bat_dau,
                thoi_gian_ket_thuc=e.thoi_gian_ket_thuc,
                dia_diem=e.dia_diem,
                anh_bia_url=e.anh_bia_url,
                trang_thai=effective_event_status(e.trang_thai, e.thoi_gian_bat_dau, e.thoi_gian_ket_thuc),
            )
            for e in events
        ],
    )


def _get_bcn_club(db: Session, user: TaiKhoan) -> CauLacBo:
    ctx = get_user_context(db, user)
    if not ctx["ma_clb"]:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Tài khoản Ban Chủ nhiệm chưa được gắn với Câu lạc bộ nào",
        )
    clb = db.query(CauLacBo).filter(CauLacBo.ma_clb == ctx["ma_clb"]).first()
    if not clb:
        raise HTTPException(status_code=404, detail="Không tìm thấy Câu lạc bộ")
    return clb


@router.get("", response_model=list[ClubListItem])
def list_clubs(q: str | None = None, loai_hinh: str | None = None, db: Session = Depends(get_db)):
    query = db.query(CauLacBo).filter(CauLacBo.trang_thai == "HOAT_DONG")
    if q and q.strip():
        query = query.filter(CauLacBo.ten.ilike(f"%{q.strip()}%"))
    if loai_hinh and loai_hinh.strip():
        query = query.filter(CauLacBo.loai_hinh == loai_hinh.strip())
    return query.order_by(CauLacBo.ten).all()


@router.get("/lcds")
def list_public_lcds(q: str | None = None, db: Session = Depends(get_db)):
    from app.models.models import ChiDoan

    query = db.query(ChiDoan).filter(ChiDoan.trang_thai == "HOAT_DONG")
    if q and q.strip():
        query = query.filter(ChiDoan.ten.ilike(f"%{q.strip()}%"))
    cds = query.order_by(ChiDoan.ten.asc()).all()

    acc_map = {a.ma_tai_khoan: a for a in db.query(TaiKhoan).all()}
    sv_by_acc = {s.ma_tai_khoan: s for s in db.query(SinhVien).filter(SinhVien.ma_tai_khoan.isnot(None)).all()}
    sv_counts: dict[int, int] = {}
    for s in db.query(SinhVien).filter(SinhVien.ma_chi_doan.isnot(None)).all():
        sv_counts[s.ma_chi_doan] = sv_counts.get(s.ma_chi_doan, 0) + 1
    ev_counts: dict[int, int] = {}
    for e in db.query(HoatDong).filter(HoatDong.ma_chi_doan.isnot(None), HoatDong.trang_thai.in_(PUBLIC_EVENT_STATUSES)).all():
        ev_counts[e.ma_chi_doan] = ev_counts.get(e.ma_chi_doan, 0) + 1

    result = []
    for cd in cds:
        bt_acc = acc_map.get(cd.ma_bi_thu) if cd.ma_bi_thu else None
        bt_sv = sv_by_acc.get(cd.ma_bi_thu) if cd.ma_bi_thu else None
        result.append(
            {
                "ma_chi_doan": cd.ma_chi_doan,
                "ten": cd.ten,
                "nam_hoc": cd.nam_hoc,
                "logo_url": cd.logo_url,
                "ten_bi_thu": (bt_sv.ho_ten if bt_sv else (bt_acc.ten_dang_nhap if bt_acc else None)),
                "email_bi_thu": (bt_sv.email if (bt_sv and bt_sv.email) else (bt_acc.email if bt_acc else None)),
                "so_sinh_vien": sv_counts.get(cd.ma_chi_doan, 0),
                "so_su_kien": ev_counts.get(cd.ma_chi_doan, 0),
                "trang_thai": cd.trang_thai,
            }
        )
    return result


@router.get("/my-lcd")
def get_my_lcd(
    user: TaiKhoan = Depends(require_roles("BCH_LCD")),
    db: Session = Depends(get_db),
):
    from app.models.models import ChiDoan

    ctx = get_user_context(db, user)
    cd_ids = ctx.get("ma_chi_doan_list") or []
    if not cd_ids:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Tài khoản BCH Liên Chi đoàn chưa được gắn với Liên Chi đoàn nào",
        )
    cds = db.query(ChiDoan).filter(ChiDoan.ma_chi_doan.in_(cd_ids)).order_by(ChiDoan.ten.asc()).all()
    if not cds:
        raise HTTPException(status_code=404, detail="Không tìm thấy Liên Chi đoàn")
    return [
        {
            "ma_chi_doan": cd.ma_chi_doan,
            "ten": cd.ten,
            "nam_hoc": cd.nam_hoc,
            "logo_url": cd.logo_url,
            "trang_thai": cd.trang_thai,
        }
        for cd in cds
    ]


@router.put("/my-lcd")
def update_my_lcd(
    payload: dict,
    user: TaiKhoan = Depends(require_roles("BCH_LCD")),
    db: Session = Depends(get_db),
):
    from app.models.models import ChiDoan

    ctx = get_user_context(db, user)
    cd_ids = ctx.get("ma_chi_doan_list") or []
    if not cd_ids:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Tài khoản BCH Liên Chi đoàn chưa được gắn với Liên Chi đoàn nào",
        )
    target_id = payload.get("ma_chi_doan") or cd_ids[0]
    if target_id not in cd_ids:
        raise HTTPException(status_code=403, detail="Bạn không có quyền chỉnh sửa Liên Chi đoàn này")

    cd = db.query(ChiDoan).filter(ChiDoan.ma_chi_doan == target_id).first()
    if not cd:
        raise HTTPException(status_code=404, detail="Không tìm thấy Liên Chi đoàn")

    logo_url = payload.get("logo_url")
    cd.logo_url = str(logo_url).strip() if logo_url and str(logo_url).strip() else None
    db.add(
        AuditLog(
            ma_nguoi_thuc_hien=user.ma_tai_khoan,
            hanh_dong="CAP_NHAT_LOGO_LCD",
            doi_tuong="chi_doan",
            ma_doi_tuong=str(cd.ma_chi_doan),
            chi_tiet=f"Cập nhật logo cho {cd.ten}",
        )
    )
    db.commit()
    db.refresh(cd)
    return {
        "ma_chi_doan": cd.ma_chi_doan,
        "ten": cd.ten,
        "nam_hoc": cd.nam_hoc,
        "logo_url": cd.logo_url,
        "trang_thai": cd.trang_thai,
        "message": f"Đã cập nhật logo cho {cd.ten}.",
    }


@router.get("/my", response_model=ClubDetail)
def get_my_club(
    user: TaiKhoan = Depends(require_roles("BCN_CLB")),
    db: Session = Depends(get_db),
):
    clb = _get_bcn_club(db, user)
    return _build_club_detail(db, clb)


@router.put("/my", response_model=ClubDetail)
def update_my_club(
    payload: ClubUpdate,
    user: TaiKhoan = Depends(require_roles("BCN_CLB")),
    db: Session = Depends(get_db),
):
    clb = _get_bcn_club(db, user)
    if payload.ten is not None:
        cleaned_ten = payload.ten.strip()
        if len(cleaned_ten) < 3:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Tên Câu lạc bộ phải có ít nhất 3 ký tự",
            )
        clb.ten = cleaned_ten
    if payload.mo_ta is not None:
        clb.mo_ta = payload.mo_ta.strip() or None
    if payload.su_menh is not None:
        clb.su_menh = payload.su_menh.strip() or None
    if payload.nhiem_vu is not None:
        clb.nhiem_vu = payload.nhiem_vu.strip() or None
    if payload.slogan is not None:
        clb.slogan = payload.slogan.strip() or None
    if payload.loai_hinh is not None:
        clb.loai_hinh = payload.loai_hinh.strip() or None
    if payload.logo_url is not None:
        clb.logo_url = payload.logo_url.strip() or None
    if payload.anh_bia_url is not None:
        clb.anh_bia_url = payload.anh_bia_url.strip() or None
    if payload.lien_he is not None:
        clb.lien_he = payload.lien_he.strip() or None
    if payload.dia_diem is not None:
        clb.dia_diem = payload.dia_diem.strip() or None

    db.add(
        AuditLog(
            ma_nguoi_thuc_hien=user.ma_tai_khoan,
            hanh_dong="CAP_NHAT_CLB",
            doi_tuong="cau_lac_bo",
            ma_doi_tuong=str(clb.ma_clb),
            chi_tiet=f"Cập nhật thông tin CLB '{clb.ten}'",
        )
    )
    db.commit()
    db.refresh(clb)
    return _build_club_detail(db, clb)


@router.post("/my/departments", status_code=status.HTTP_201_CREATED)
def add_my_club_department(
    payload: DepartmentCreate,
    user: TaiKhoan = Depends(require_roles("BCN_CLB")),
    db: Session = Depends(get_db),
):
    clb = _get_bcn_club(db, user)
    name = payload.ten_ban.strip()
    if not name:
        raise HTTPException(status_code=400, detail="Tên ban chuyên môn không được để trống")
    ban = BanChuyenMon(
        ma_clb=clb.ma_clb,
        ten_ban=name,
        mo_ta=payload.mo_ta.strip() if payload.mo_ta else None,
    )
    db.add(ban)
    db.commit()
    db.refresh(ban)
    return {"ma_ban": ban.ma_ban, "ten_ban": ban.ten_ban, "mo_ta": ban.mo_ta}


@router.put("/my/departments/{ban_id}")
def update_my_club_department(
    ban_id: int,
    payload: DepartmentUpdate,
    user: TaiKhoan = Depends(require_roles("BCN_CLB")),
    db: Session = Depends(get_db),
):
    clb = _get_bcn_club(db, user)
    ban = (
        db.query(BanChuyenMon)
        .filter(BanChuyenMon.ma_ban == ban_id, BanChuyenMon.ma_clb == clb.ma_clb)
        .first()
    )
    if not ban:
        raise HTTPException(status_code=404, detail="Không tìm thấy ban chuyên môn")
    if payload.ten_ban is not None and payload.ten_ban.strip():
        ban.ten_ban = payload.ten_ban.strip()
    if payload.mo_ta is not None:
        ban.mo_ta = payload.mo_ta.strip() or None
    db.commit()
    db.refresh(ban)
    return {"ma_ban": ban.ma_ban, "ten_ban": ban.ten_ban, "mo_ta": ban.mo_ta}


@router.delete("/my/departments/{ban_id}")
def delete_my_club_department(
    ban_id: int,
    user: TaiKhoan = Depends(require_roles("BCN_CLB")),
    db: Session = Depends(get_db),
):
    clb = _get_bcn_club(db, user)
    ban = (
        db.query(BanChuyenMon)
        .filter(BanChuyenMon.ma_ban == ban_id, BanChuyenMon.ma_clb == clb.ma_clb)
        .first()
    )
    if not ban:
        raise HTTPException(status_code=404, detail="Không tìm thấy ban chuyên môn")
    db.query(ThanhVienCLB).filter(ThanhVienCLB.ma_ban == ban.ma_ban).update({"ma_ban": None})
    db.delete(ban)
    db.commit()
    return {"message": "Đã xóa ban chuyên môn"}


@router.get("/my/members")
def list_my_club_members_and_applications(
    user: TaiKhoan = Depends(require_roles("BCN_CLB")),
    db: Session = Depends(get_db),
):
    clb = _get_bcn_club(db, user)
    bans = (
        db.query(BanChuyenMon)
        .filter(BanChuyenMon.ma_clb == clb.ma_clb)
        .order_by(BanChuyenMon.ma_ban.asc())
        .all()
    )
    member_rows = (
        db.query(ThanhVienCLB, SinhVien, BanChuyenMon.ten_ban)
        .join(SinhVien, ThanhVienCLB.ma_sinh_vien == SinhVien.ma_sinh_vien)
        .outerjoin(BanChuyenMon, ThanhVienCLB.ma_ban == BanChuyenMon.ma_ban)
        .filter(ThanhVienCLB.ma_clb == clb.ma_clb)
        .order_by(ThanhVienCLB.ma_thanh_vien_clb.asc())
        .all()
    )
    app_rows = (
        db.query(DonGiaNhapCLB, SinhVien)
        .join(SinhVien, DonGiaNhapCLB.ma_sinh_vien == SinhVien.ma_sinh_vien)
        .filter(DonGiaNhapCLB.ma_clb == clb.ma_clb)
        .order_by(DonGiaNhapCLB.thoi_diem_gui.desc())
        .all()
    )
    return {
        "ma_clb": clb.ma_clb,
        "ten_clb": clb.ten,
        "ban_chuyen_mon": [{"ma_ban": b.ma_ban, "ten_ban": b.ten_ban, "mo_ta": b.mo_ta} for b in bans],
        "members": [
            {
                "ma_thanh_vien_clb": tv.ma_thanh_vien_clb,
                "ma_sinh_vien": sv.ma_sinh_vien,
                "mssv": sv.mssv,
                "ho_ten": sv.ho_ten,
                "email": sv.email,
                "so_dien_thoai": sv.so_dien_thoai,
                "ma_ban": tv.ma_ban,
                "ten_ban": ten_ban,
                "chuc_vu": tv.chuc_vu,
                "trang_thai": tv.trang_thai,
                "ngay_tham_gia": tv.ngay_tham_gia,
            }
            for tv, sv, ten_ban in member_rows
        ],
        "applications": [
            {
                "ma_don": don.ma_don,
                "ma_sinh_vien": sv.ma_sinh_vien,
                "mssv": sv.mssv,
                "ho_ten": sv.ho_ten,
                "email": sv.email,
                "so_dien_thoai": sv.so_dien_thoai,
                "ly_do": don.ly_do,
                "trang_thai": don.trang_thai,
                "thoi_diem_gui": don.thoi_diem_gui,
                "thoi_diem_xu_ly": don.thoi_diem_xu_ly,
                "ly_do_tu_choi": don.ly_do_tu_choi,
            }
            for don, sv in app_rows
        ],
    }


@router.post("/my/applications/{don_id}/review")
def review_club_application(
    don_id: int,
    payload: ApplicationReviewRequest,
    user: TaiKhoan = Depends(require_roles("BCN_CLB")),
    db: Session = Depends(get_db),
):
    clb = _get_bcn_club(db, user)
    don = (
        db.query(DonGiaNhapCLB)
        .filter(DonGiaNhapCLB.ma_don == don_id, DonGiaNhapCLB.ma_clb == clb.ma_clb)
        .first()
    )
    if not don:
        raise HTTPException(status_code=404, detail="Không tìm thấy đơn xin gia nhập")
    if don.trang_thai != "CHO_DUYET":
        raise HTTPException(status_code=400, detail="Đơn này đã được xử lý trước đó")

    action = payload.action.upper()
    if action not in ("APPROVE", "REJECT"):
        raise HTTPException(status_code=400, detail="Hành động không hợp lệ (APPROVE hoặc REJECT)")

    sv = db.query(SinhVien).filter(SinhVien.ma_sinh_vien == don.ma_sinh_vien).first()
    now = datetime.now()

    if action == "REJECT":
        reason = (payload.ly_do_tu_choi or "").strip()
        if not reason:
            raise HTTPException(status_code=400, detail="Bắt buộc nhập lý do khi từ chối đơn gia nhập")
        don.trang_thai = "TU_CHOI"
        don.ly_do_tu_choi = reason
        don.thoi_diem_xu_ly = now
        don.ma_nguoi_xu_ly = user.ma_tai_khoan
        if sv and sv.ma_tai_khoan:
            db.add(
                ThongBao(
                    ma_nguoi_nhan=sv.ma_tai_khoan,
                    tieu_de=f"Đơn gia nhập {clb.ten} chưa được duyệt",
                    noi_dung=f"Lý do: {reason}",
                    loai="CLB",
                )
            )
    else:
        don.trang_thai = "DA_DUYET"
        don.ly_do_tu_choi = None
        don.thoi_diem_xu_ly = now
        don.ma_nguoi_xu_ly = user.ma_tai_khoan

        # Xác thực ma_ban thuộc CLB này nếu có
        ma_ban = payload.ma_ban
        if ma_ban is not None:
            ban_ok = (
                db.query(BanChuyenMon)
                .filter(BanChuyenMon.ma_ban == ma_ban, BanChuyenMon.ma_clb == clb.ma_clb)
                .first()
            )
            if not ban_ok:
                raise HTTPException(status_code=400, detail="Ban chuyên môn không thuộc CLB của bạn")

        chuc_vu = (payload.chuc_vu or "").strip() or "Thành viên"
        existing_tv = (
            db.query(ThanhVienCLB)
            .filter(ThanhVienCLB.ma_sinh_vien == don.ma_sinh_vien, ThanhVienCLB.ma_clb == clb.ma_clb)
            .first()
        )
        if existing_tv:
            existing_tv.trang_thai = "DANG_HOAT_DONG"
            existing_tv.ma_ban = ma_ban
            existing_tv.chuc_vu = chuc_vu
            existing_tv.ngay_tham_gia = date.today()
        else:
            db.add(
                ThanhVienCLB(
                    ma_sinh_vien=don.ma_sinh_vien,
                    ma_clb=clb.ma_clb,
                    ma_ban=ma_ban,
                    chuc_vu=chuc_vu,
                    trang_thai="DANG_HOAT_DONG",
                    ngay_tham_gia=date.today(),
                )
            )
        if sv and sv.ma_tai_khoan:
            db.add(
                ThongBao(
                    ma_nguoi_nhan=sv.ma_tai_khoan,
                    tieu_de=f"Chúc mừng bạn đã trở thành thành viên {clb.ten}!",
                    noi_dung=f"Đơn gia nhập của bạn đã được Ban Chủ nhiệm {clb.ten} phê duyệt (Chức vụ: {chuc_vu}).",
                    loai="CLB",
                )
            )

    db.add(
        AuditLog(
            ma_nguoi_thuc_hien=user.ma_tai_khoan,
            hanh_dong=f"DUYET_DON_CLB_{action}",
            doi_tuong="don_gia_nhap_clb",
            ma_doi_tuong=str(don.ma_don),
            chi_tiet=f"{action} đơn gia nhập CLB '{clb.ten}' của SV #{don.ma_sinh_vien}",
        )
    )
    db.commit()
    return {"message": "Đã phê duyệt đơn gia nhập thành công." if action == "APPROVE" else "Đã từ chối đơn gia nhập."}


@router.put("/my/members/{member_id}")
def update_my_club_member(
    member_id: int,
    payload: MemberUpdateRequest,
    user: TaiKhoan = Depends(require_roles("BCN_CLB")),
    db: Session = Depends(get_db),
):
    clb = _get_bcn_club(db, user)
    tv = (
        db.query(ThanhVienCLB)
        .filter(ThanhVienCLB.ma_thanh_vien_clb == member_id, ThanhVienCLB.ma_clb == clb.ma_clb)
        .first()
    )
    if not tv:
        raise HTTPException(status_code=404, detail="Không tìm thấy thành viên trong CLB")

    if payload.ma_ban is not None:
        if payload.ma_ban == 0:
            tv.ma_ban = None
        else:
            ban_ok = (
                db.query(BanChuyenMon)
                .filter(BanChuyenMon.ma_ban == payload.ma_ban, BanChuyenMon.ma_clb == clb.ma_clb)
                .first()
            )
            if not ban_ok:
                raise HTTPException(status_code=400, detail="Ban chuyên môn không thuộc CLB của bạn")
            tv.ma_ban = payload.ma_ban

    if payload.chuc_vu is not None:
        tv.chuc_vu = payload.chuc_vu.strip() or "Thành viên"

    revoked_role = False
    if payload.trang_thai is not None:
        allowed_st = ("DANG_HOAT_DONG", "TAM_DUNG", "ROI_CLB", "TOT_NGHIEP")
        if payload.trang_thai not in allowed_st:
            raise HTTPException(status_code=400, detail="Trạng thái thành viên không hợp lệ")
        tv.trang_thai = payload.trang_thai

        # Quy tắc bảo mật (UC06): Khi chuyển Rời CLB / Tốt nghiệp -> tự động thu hồi quyền BCN_CLB nếu không còn quản lý CLB khác
        if payload.trang_thai in ("ROI_CLB", "TOT_NGHIEP"):
            sv = db.query(SinhVien).filter(SinhVien.ma_sinh_vien == tv.ma_sinh_vien).first()
            if sv and sv.ma_tai_khoan:
                acc = db.query(TaiKhoan).filter(TaiKhoan.ma_tai_khoan == sv.ma_tai_khoan).first()
                bcn_role = db.query(VaiTro).filter(VaiTro.ten_vai_tro == "BCN_CLB").first()
                sv_role = db.query(VaiTro).filter(VaiTro.ten_vai_tro == "SINH_VIEN").first()
                if acc and bcn_role and sv_role and acc.ma_vai_tro == bcn_role.ma_vai_tro:
                    other_active = (
                        db.query(ThanhVienCLB)
                        .filter(
                            ThanhVienCLB.ma_sinh_vien == tv.ma_sinh_vien,
                            ThanhVienCLB.ma_thanh_vien_clb != tv.ma_thanh_vien_clb,
                            ThanhVienCLB.trang_thai == "DANG_HOAT_DONG",
                        )
                        .first()
                    )
                    if not other_active:
                        acc.ma_vai_tro = sv_role.ma_vai_tro
                        revoked_role = True
                        db.add(
                            AuditLog(
                                ma_nguoi_thuc_hien=user.ma_tai_khoan,
                                hanh_dong="THU_HOI_QUYEN_BCN",
                                doi_tuong="tai_khoan",
                                ma_doi_tuong=str(acc.ma_tai_khoan),
                                chi_tiet=f"Tự động thu hồi quyền BCN_CLB của {acc.ten_dang_nhap} khi chuyển trạng thái {payload.trang_thai}",
                            )
                        )

    db.add(
        AuditLog(
            ma_nguoi_thuc_hien=user.ma_tai_khoan,
            hanh_dong="CAP_NHAT_THANH_VIEN",
            doi_tuong="thanh_vien_clb",
            ma_doi_tuong=str(tv.ma_thanh_vien_clb),
            chi_tiet=f"Cập nhật thành viên #{tv.ma_thanh_vien_clb}: chức vụ={tv.chuc_vu}, trạng thái={tv.trang_thai}",
        )
    )
    db.commit()
    return {
        "message": "Đã cập nhật thành viên" + (" (đã tự động thu hồi quyền BCN CLB)" if revoked_role else "."),
        "revoked_role": revoked_role,
    }


@router.delete("/my/members/{member_id}")
def remove_my_club_member(
    member_id: int,
    ly_do: str | None = None,
    user: TaiKhoan = Depends(require_roles("BCN_CLB")),
    db: Session = Depends(get_db),
):
    clb = _get_bcn_club(db, user)
    tv = (
        db.query(ThanhVienCLB)
        .filter(ThanhVienCLB.ma_thanh_vien_clb == member_id, ThanhVienCLB.ma_clb == clb.ma_clb)
        .first()
    )
    if not tv:
        raise HTTPException(status_code=404, detail="Không tìm thấy thành viên trong CLB")

    sv = db.query(SinhVien).filter(SinhVien.ma_sinh_vien == tv.ma_sinh_vien).first()
    if sv and sv.ma_tai_khoan == user.ma_tai_khoan:
        raise HTTPException(
            status_code=400,
            detail="Bạn không thể tự xóa chính mình khỏi CLB. Hãy bàn giao chức vụ Chủ nhiệm trước.",
        )

    revoked_role = False
    if sv and sv.ma_tai_khoan:
        acc = db.query(TaiKhoan).filter(TaiKhoan.ma_tai_khoan == sv.ma_tai_khoan).first()
        bcn_role = db.query(VaiTro).filter(VaiTro.ten_vai_tro == "BCN_CLB").first()
        sv_role = db.query(VaiTro).filter(VaiTro.ten_vai_tro == "SINH_VIEN").first()
        if acc and bcn_role and sv_role and acc.ma_vai_tro == bcn_role.ma_vai_tro:
            other_active = (
                db.query(ThanhVienCLB)
                .filter(
                    ThanhVienCLB.ma_sinh_vien == tv.ma_sinh_vien,
                    ThanhVienCLB.ma_thanh_vien_clb != tv.ma_thanh_vien_clb,
                    ThanhVienCLB.trang_thai == "DANG_HOAT_DONG",
                )
                .first()
            )
            if not other_active:
                acc.ma_vai_tro = sv_role.ma_vai_tro
                revoked_role = True

        reason_note = f" Lý do: {ly_do.strip()}." if ly_do and ly_do.strip() else ""
        db.add(
            ThongBao(
                ma_tai_khoan=sv.ma_tai_khoan,
                tieu_de=f"Thông báo rời {clb.ten}",
                noi_dung=f"Ban Chủ nhiệm {clb.ten} đã xóa bạn khỏi danh sách thành viên CLB.{reason_note}",
                loai="CLB",
                duong_dan="/clubs",
            )
        )

    sv_label = f"{sv.ho_ten} ({sv.mssv})" if sv else f"TV #{member_id}"
    db.delete(tv)
    db.add(
        AuditLog(
            ma_nguoi_thuc_hien=user.ma_tai_khoan,
            hanh_dong="XOA_THANH_VIEN_CLB",
            doi_tuong="thanh_vien_clb",
            ma_doi_tuong=str(member_id),
            chi_tiet=f"Xóa {sv_label} khỏi {clb.ten}" + (f" (Lý do: {ly_do.strip()})" if ly_do and ly_do.strip() else ""),
        )
    )
    db.commit()
    return {
        "message": f"Đã xóa {sv_label} khỏi {clb.ten}." + (" (Đã thu hồi quyền BCN CLB)" if revoked_role else ""),
        "revoked_role": revoked_role,
    }


@router.post("/my/transfer-leadership")
def transfer_club_leadership(
    payload: TransferLeadershipRequest,
    user: TaiKhoan = Depends(require_roles("BCN_CLB")),
    db: Session = Depends(get_db),
):
    clb = _get_bcn_club(db, user)
    target_tv = (
        db.query(ThanhVienCLB)
        .filter(
            ThanhVienCLB.ma_thanh_vien_clb == payload.ma_thanh_vien_clb,
            ThanhVienCLB.ma_clb == clb.ma_clb,
            ThanhVienCLB.trang_thai == "DANG_HOAT_DONG",
        )
        .first()
    )
    if not target_tv:
        raise HTTPException(
            status_code=404,
            detail="Không tìm thấy thành viên đang hoạt động trong CLB để chuyển giao",
        )

    target_sv = db.query(SinhVien).filter(SinhVien.ma_sinh_vien == target_tv.ma_sinh_vien).first()
    if not target_sv or not target_sv.ma_tai_khoan:
        raise HTTPException(status_code=400, detail="Thành viên này chưa có tài khoản đăng nhập hệ thống")
    if target_sv.ma_tai_khoan == user.ma_tai_khoan:
        raise HTTPException(status_code=400, detail="Không thể tự chuyển giao cho chính mình")

    target_acc = db.query(TaiKhoan).filter(TaiKhoan.ma_tai_khoan == target_sv.ma_tai_khoan).first()
    if not target_acc or target_acc.trang_thai != "HOAT_DONG":
        raise HTTPException(status_code=400, detail="Tài khoản người nhận chuyển giao đang bị khóa hoặc không tồn tại")

    dup = (
        db.query(YeuCauChucVu)
        .filter(
            YeuCauChucVu.loai_don_vi == "CLB",
            YeuCauChucVu.ma_clb == clb.ma_clb,
            YeuCauChucVu.trang_thai == "CHO_DUYET",
        )
        .first()
    )
    if dup:
        raise HTTPException(
            status_code=409,
            detail="CLB đã có một đề nghị bàn giao Chủ nhiệm đang chờ BCH Đoàn Học viện phê duyệt",
        )

    req = YeuCauChucVu(
        loai_don_vi="CLB",
        ma_clb=clb.ma_clb,
        ma_tai_khoan_gui=user.ma_tai_khoan,
        ma_tai_khoan_nhan=target_acc.ma_tai_khoan,
        chuc_vu_de_nghi="Chủ nhiệm CLB",
        ly_do=f"Đề nghị bàn giao Chủ nhiệm {clb.ten} cho {target_sv.ho_ten} ({target_sv.mssv})",
        trang_thai="CHO_DUYET",
    )
    db.add(req)
    db.flush()

    doan_role = db.query(VaiTro).filter(VaiTro.ten_vai_tro == "ADMIN_DOAN").first()
    if doan_role:
        for adm in db.query(TaiKhoan).filter(TaiKhoan.ma_vai_tro == doan_role.ma_vai_tro, TaiKhoan.trang_thai == "HOAT_DONG").all():
            db.add(
                ThongBao(
                    ma_nguoi_nhan=adm.ma_tai_khoan,
                    tieu_de=f"Đề nghị bàn giao Chủ nhiệm {clb.ten}",
                    noi_dung=f"BCN {clb.ten} đề nghị bàn giao chức vụ Chủ nhiệm cho {target_sv.ho_ten} ({target_sv.mssv}). Vui lòng xét duyệt tại mục Quản trị Hệ thống.",
                    loai="CLB",
                )
            )
    db.add(
        AuditLog(
            ma_nguoi_thuc_hien=user.ma_tai_khoan,
            hanh_dong="DE_NGHI_BAN_GIAO_BCN",
            doi_tuong="yeu_cau_chuc_vu",
            ma_doi_tuong=str(req.ma_yeu_cau),
            chi_tiet=f"Đề nghị bàn giao Chủ nhiệm '{clb.ten}' từ {user.ten_dang_nhap} sang {target_acc.ten_dang_nhap} ({target_sv.mssv}) — chờ BCH Đoàn duyệt",
        )
    )
    db.commit()
    return {
        "message": f"Đã gửi đề nghị bàn giao Chủ nhiệm {clb.ten} cho {target_sv.ho_ten} ({target_sv.mssv}) tới BCH Đoàn Học viện chờ phê duyệt!",
        "ma_yeu_cau": req.ma_yeu_cau,
        "trang_thai": "CHO_DUYET",
    }


@router.get("/my/posts")
def list_my_club_posts(
    user: TaiKhoan = Depends(require_roles("BCN_CLB")),
    db: Session = Depends(get_db),
):
    clb = _get_bcn_club(db, user)
    rows = (
        db.query(BaiDangCLB)
        .filter(BaiDangCLB.ma_clb == clb.ma_clb)
        .order_by(BaiDangCLB.thoi_diem_dang.desc())
        .all()
    )
    return [
        {
            "ma_bai_dang": p.ma_bai_dang,
            "tieu_de": p.tieu_de,
            "noi_dung": p.noi_dung,
            "anh_bia_url": p.anh_bia_url,
            "trang_thai": p.trang_thai,
            "thoi_diem_dang": p.thoi_diem_dang,
        }
        for p in rows
    ]


@router.post("/my/posts", status_code=status.HTTP_201_CREATED)
def create_my_club_post(
    payload: ClubPostCreate,
    user: TaiKhoan = Depends(require_roles("BCN_CLB")),
    db: Session = Depends(get_db),
):
    clb = _get_bcn_club(db, user)
    title = payload.tieu_de.strip()
    if len(title) < 3:
        raise HTTPException(status_code=400, detail="Tiêu đề bài đăng phải có ít nhất 3 ký tự")
    post = BaiDangCLB(
        ma_clb=clb.ma_clb,
        ma_nguoi_tao=user.ma_tai_khoan,
        tieu_de=title,
        noi_dung=payload.noi_dung.strip() if payload.noi_dung else None,
        anh_bia_url=payload.anh_bia_url.strip() if payload.anh_bia_url else None,
        trang_thai="DA_DANG",
    )
    db.add(post)
    db.flush()
    db.add(
        AuditLog(
            ma_nguoi_thuc_hien=user.ma_tai_khoan,
            hanh_dong="DANG_BAI_CLB",
            doi_tuong="bai_dang_clb",
            ma_doi_tuong=str(post.ma_bai_dang),
            chi_tiet=f"Đăng bài viết '{post.tieu_de}' cho {clb.ten}",
        )
    )
    db.commit()
    db.refresh(post)
    return {
        "message": "Đã đăng bài viết lên Trang chủ thành công!",
        "ma_bai_dang": post.ma_bai_dang,
    }


@router.put("/my/posts/{post_id}")
def update_my_club_post(
    post_id: int,
    payload: ClubPostUpdate,
    user: TaiKhoan = Depends(require_roles("BCN_CLB")),
    db: Session = Depends(get_db),
):
    clb = _get_bcn_club(db, user)
    post = (
        db.query(BaiDangCLB)
        .filter(BaiDangCLB.ma_bai_dang == post_id, BaiDangCLB.ma_clb == clb.ma_clb)
        .first()
    )
    if not post:
        raise HTTPException(status_code=404, detail="Không tìm thấy bài đăng")
    if payload.tieu_de is not None:
        title = payload.tieu_de.strip()
        if len(title) < 3:
            raise HTTPException(status_code=400, detail="Tiêu đề bài đăng phải có ít nhất 3 ký tự")
        post.tieu_de = title
    if payload.noi_dung is not None:
        post.noi_dung = payload.noi_dung.strip() or None
    if payload.anh_bia_url is not None:
        post.anh_bia_url = payload.anh_bia_url.strip() or None
    db.commit()
    return {"message": "Đã cập nhật bài đăng."}


@router.delete("/my/posts/{post_id}")
def delete_my_club_post(
    post_id: int,
    user: TaiKhoan = Depends(require_roles("BCN_CLB")),
    db: Session = Depends(get_db),
):
    clb = _get_bcn_club(db, user)
    post = (
        db.query(BaiDangCLB)
        .filter(BaiDangCLB.ma_bai_dang == post_id, BaiDangCLB.ma_clb == clb.ma_clb)
        .first()
    )
    if not post:
        raise HTTPException(status_code=404, detail="Không tìm thấy bài đăng")
    db.delete(post)
    db.commit()
    return {"message": "Đã xóa bài đăng."}


@router.get("/{club_id}/my-membership")
def get_my_membership_status(
    club_id: int,
    user: TaiKhoan = Depends(require_roles("SINH_VIEN")),
    db: Session = Depends(get_db),
):
    sv = db.query(SinhVien).filter(SinhVien.ma_tai_khoan == user.ma_tai_khoan).first()
    if not sv:
        return {"status": "NONE"}
    tv = (
        db.query(ThanhVienCLB)
        .filter(
            ThanhVienCLB.ma_sinh_vien == sv.ma_sinh_vien,
            ThanhVienCLB.ma_clb == club_id,
            ThanhVienCLB.trang_thai == "DANG_HOAT_DONG",
        )
        .first()
    )
    if tv:
        ban = db.query(BanChuyenMon).filter(BanChuyenMon.ma_ban == tv.ma_ban).first() if tv.ma_ban else None
        return {"status": "MEMBER", "chuc_vu": tv.chuc_vu, "ten_ban": ban.ten_ban if ban else None}

    latest_app = (
        db.query(DonGiaNhapCLB)
        .filter(DonGiaNhapCLB.ma_sinh_vien == sv.ma_sinh_vien, DonGiaNhapCLB.ma_clb == club_id)
        .order_by(DonGiaNhapCLB.thoi_diem_gui.desc())
        .first()
    )
    if latest_app and latest_app.trang_thai == "CHO_DUYET":
        return {"status": "PENDING", "ma_don": latest_app.ma_don, "thoi_diem_gui": latest_app.thoi_diem_gui}
    if latest_app and latest_app.trang_thai == "TU_CHOI":
        return {"status": "REJECTED", "ly_do_tu_choi": latest_app.ly_do_tu_choi}
    return {"status": "NONE"}


@router.post("/{club_id}/join", status_code=status.HTTP_201_CREATED)
def join_club(
    club_id: int,
    payload: JoinClubRequest,
    user: TaiKhoan = Depends(require_roles("SINH_VIEN")),
    db: Session = Depends(get_db),
):
    clb = db.query(CauLacBo).filter(CauLacBo.ma_clb == club_id, CauLacBo.trang_thai == "HOAT_DONG").first()
    if not clb:
        raise HTTPException(status_code=404, detail="Không tìm thấy Câu lạc bộ")

    sv = db.query(SinhVien).filter(SinhVien.ma_tai_khoan == user.ma_tai_khoan).first()
    if not sv:
        raise HTTPException(status_code=404, detail="Không tìm thấy hồ sơ sinh viên")

    active_member = (
        db.query(ThanhVienCLB)
        .filter(
            ThanhVienCLB.ma_sinh_vien == sv.ma_sinh_vien,
            ThanhVienCLB.ma_clb == club_id,
            ThanhVienCLB.trang_thai == "DANG_HOAT_DONG",
        )
        .first()
    )
    if active_member:
        raise HTTPException(status_code=400, detail="Bạn hiện đã là thành viên của Câu lạc bộ này")

    pending_app = (
        db.query(DonGiaNhapCLB)
        .filter(
            DonGiaNhapCLB.ma_sinh_vien == sv.ma_sinh_vien,
            DonGiaNhapCLB.ma_clb == club_id,
            DonGiaNhapCLB.trang_thai == "CHO_DUYET",
        )
        .first()
    )
    if pending_app:
        raise HTTPException(status_code=400, detail="Bạn đã gửi đơn gia nhập và đang chờ Ban Chủ nhiệm xét duyệt")

    don = DonGiaNhapCLB(
        ma_sinh_vien=sv.ma_sinh_vien,
        ma_clb=club_id,
        ly_do=payload.ly_do.strip() if payload.ly_do else None,
        trang_thai="CHO_DUYET",
    )
    db.add(don)
    db.commit()
    db.refresh(don)
    return {
        "message": f"Đã gửi đơn đăng ký gia nhập {clb.ten} thành công! Vui lòng chờ Ban Chủ nhiệm xét duyệt.",
        "ma_don": don.ma_don,
        "trang_thai": don.trang_thai,
    }


@router.get("/{club_id}", response_model=ClubDetail)
def club_detail(club_id: int, db: Session = Depends(get_db)):
    clb = db.query(CauLacBo).filter(CauLacBo.ma_clb == club_id).first()
    if not clb:
        raise HTTPException(status_code=404, detail="Không tìm thấy CLB")
    return _build_club_detail(db, clb)
