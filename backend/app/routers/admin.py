from datetime import date
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload

from app.core.database import get_db
from app.core.deps import get_user_context, require_roles
from app.core.security import hash_password
from app.models.models import (
    AuditLog,
    CauLacBo,
    ChiDoan,
    DiemDanh,
    DiemRenLuyen,
    HoatDong,
    KyRenLuyen,
    MinhChung,
    SinhVien,
    TaiKhoan,
    ThanhVienCLB,
    TieuChiRenLuyen,
    VaiTro,
)

router = APIRouter(prefix="/api/admin", tags=["admin"])


# === SCHEMAS ===
class CriterionInput(BaseModel):
    ma_tieu_chi: int | None = None
    thu_tu: int = Field(..., ge=1, le=20)
    ten: str = Field(..., min_length=2, max_length=150)
    diem_toi_da: Decimal = Field(..., gt=0, le=100)
    mo_ta: str | None = None


class TermCreateRequest(BaseModel):
    ten: str = Field(..., min_length=3, max_length=100)
    nam_hoc: str = Field(..., min_length=4, max_length=20)
    hoc_ky: str = Field(..., min_length=1, max_length=20)
    trang_thai: str = "MO"
    tieu_chi: list[CriterionInput] = Field(..., min_length=1)


class TermUpdateRequest(BaseModel):
    ten: str | None = None
    trang_thai: str | None = None
    tieu_chi: list[CriterionInput] | None = None


class AccountCreateRequest(BaseModel):
    ten_dang_nhap: str = Field(..., min_length=3, max_length=50)
    password: str = Field(..., min_length=6)
    vai_tro: str  # SINH_VIEN | BCN_CLB | BCH_LCD | ADMIN_DOAN
    ho_ten: str | None = None
    mssv: str | None = None
    email: str | None = None
    ma_chi_doan: int | None = None
    ma_clb: int | None = None


class AccountUpdateRequest(BaseModel):
    trang_thai: str | None = None  # HOAT_DONG | KHOA
    vai_tro: str | None = None
    ma_clb: int | None = None
    ma_chi_doan: int | None = None
    email: str | None = None
    new_password: str | None = None


class ClubAdminCreate(BaseModel):
    ten: str = Field(..., min_length=3, max_length=150)
    loai_hinh: str | None = "HOC_THUAT"
    slogan: str | None = None
    mo_ta: str | None = None


class ClubAdminUpdate(BaseModel):
    ten: str | None = None
    loai_hinh: str | None = None
    trang_thai: str | None = None  # HOAT_DONG | TAM_DUNG


class ChiDoanCreate(BaseModel):
    ten: str = Field(..., min_length=2, max_length=100)
    nam_hoc: str = Field(..., min_length=4, max_length=20)
    ma_bi_thu: int | None = None


class ChiDoanUpdate(BaseModel):
    ten: str | None = None
    nam_hoc: str | None = None
    ma_bi_thu: int | None = None
    trang_thai: str | None = None


def _validate_criteria_sum_100(items: list[CriterionInput]) -> None:
    total = sum((c.diem_toi_da for c in items), Decimal("0"))
    if total != Decimal("100"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Tổng điểm tối đa các tiêu chí bắt buộc phải bằng đúng 100 điểm (hiện tại: {float(total):g} điểm)",
        )


# === 1. DASHBOARD THỐNG KÊ ===
@router.get("/dashboard")
def get_dashboard_stats(
    user: TaiKhoan = Depends(require_roles("BCN_CLB", "BCH_LCD", "ADMIN_DOAN")),
    db: Session = Depends(get_db),
):
    ctx = get_user_context(db, user)
    open_ky = (
        db.query(KyRenLuyen)
        .filter(KyRenLuyen.trang_thai == "MO")
        .order_by(KyRenLuyen.ma_ky_ren_luyen.desc())
        .first()
    )

    total_clubs = db.query(func.count(CauLacBo.ma_clb)).filter(CauLacBo.trang_thai == "HOAT_DONG").scalar() or 0
    total_students = db.query(func.count(SinhVien.ma_sinh_vien)).scalar() or 0
    total_events = db.query(func.count(HoatDong.ma_hoat_dong)).scalar() or 0
    total_checkins = db.query(func.count(DiemDanh.ma_luot_diem_danh)).scalar() or 0
    pending_events = db.query(func.count(HoatDong.ma_hoat_dong)).filter(HoatDong.trang_thai == "CHO_DUYET").scalar() or 0
    pending_evidences = db.query(func.count(MinhChung.ma_minh_chung)).filter(MinhChung.trang_thai == "CHO_DUYET").scalar() or 0

    rank_dist = {"Xuất sắc": 0, "Tốt": 0, "Khá": 0, "Trung bình": 0, "Yếu": 0}
    if open_ky:
        drls = db.query(DiemRenLuyen).filter(DiemRenLuyen.ma_ky_ren_luyen == open_ky.ma_ky_ren_luyen).all()
        for d in drls:
            if d.xep_loai in rank_dist:
                rank_dist[d.xep_loai] += 1

    return {
        "vai_tro": ctx["vai_tro"],
        "ky_hien_tai": open_ky.ten if open_ky else None,
        "kpi": {
            "total_clubs": total_clubs,
            "total_students": total_students,
            "total_events": total_events,
            "total_checkins": total_checkins,
            "pending_events": pending_events,
            "pending_evidences": pending_evidences,
        },
        "rank_distribution": rank_dist,
    }


# === 2. CẤU HÌNH KỲ & KHUNG ĐRL (BẮT BUỘC TỔNG = 100 ĐIỂM) ===
@router.get("/terms")
def list_terms_and_criteria(
    user: TaiKhoan = Depends(require_roles("ADMIN_DOAN")),
    db: Session = Depends(get_db),
):
    kys = db.query(KyRenLuyen).order_by(KyRenLuyen.ma_ky_ren_luyen.desc()).all()
    tcs = db.query(TieuChiRenLuyen).order_by(TieuChiRenLuyen.thu_tu.asc()).all()
    tc_by_ky: dict[int, list] = {}
    for t in tcs:
        if t.ma_ky_ren_luyen:
            tc_by_ky.setdefault(t.ma_ky_ren_luyen, []).append(
                {
                    "ma_tieu_chi": t.ma_tieu_chi,
                    "thu_tu": t.thu_tu,
                    "ten": t.ten,
                    "diem_toi_da": float(t.diem_toi_da),
                    "mo_ta": t.mo_ta,
                }
            )
    return [
        {
            "ma_ky_ren_luyen": k.ma_ky_ren_luyen,
            "ten": k.ten,
            "nam_hoc": k.nam_hoc,
            "hoc_ky": k.hoc_ky,
            "trang_thai": k.trang_thai,
            "tieu_chi": tc_by_ky.get(k.ma_ky_ren_luyen, []),
            "tong_diem_toi_da": sum(item["diem_toi_da"] for item in tc_by_ky.get(k.ma_ky_ren_luyen, [])),
        }
        for k in kys
    ]


@router.post("/terms", status_code=status.HTTP_201_CREATED)
def create_term(
    payload: TermCreateRequest,
    user: TaiKhoan = Depends(require_roles("ADMIN_DOAN")),
    db: Session = Depends(get_db),
):
    _validate_criteria_sum_100(payload.tieu_chi)
    if payload.trang_thai not in ("MO", "DONG"):
        raise HTTPException(status_code=400, detail="Trạng thái kỳ phải là MO hoặc DONG")

    ky = KyRenLuyen(
        ten=payload.ten.strip(),
        nam_hoc=payload.nam_hoc.strip(),
        hoc_ky=payload.hoc_ky.strip(),
        trang_thai=payload.trang_thai,
    )
    db.add(ky)
    db.flush()

    for c in payload.tieu_chi:
        db.add(
            TieuChiRenLuyen(
                ma_ky_ren_luyen=ky.ma_ky_ren_luyen,
                thu_tu=c.thu_tu,
                ten=c.ten.strip(),
                diem_toi_da=c.diem_toi_da,
                mo_ta=c.mo_ta.strip() if c.mo_ta else None,
            )
        )

    db.add(
        AuditLog(
            ma_nguoi_thuc_hien=user.ma_tai_khoan,
            hanh_dong="TAO_KY_DRL",
            doi_tuong="ky_ren_luyen",
            ma_doi_tuong=str(ky.ma_ky_ren_luyen),
            chi_tiet=f"Tạo kỳ rèn luyện '{ky.ten}' với {len(payload.tieu_chi)} tiêu chí (tổng 100đ)",
        )
    )
    db.commit()
    return {"message": f"Đã tạo kỳ rèn luyện '{ky.ten}' thành công!", "ma_ky_ren_luyen": ky.ma_ky_ren_luyen}


@router.put("/terms/{ky_id}")
def update_term(
    ky_id: int,
    payload: TermUpdateRequest,
    user: TaiKhoan = Depends(require_roles("ADMIN_DOAN")),
    db: Session = Depends(get_db),
):
    ky = db.query(KyRenLuyen).filter(KyRenLuyen.ma_ky_ren_luyen == ky_id).first()
    if not ky:
        raise HTTPException(status_code=404, detail="Không tìm thấy kỳ rèn luyện")

    if payload.tieu_chi is not None:
        _validate_criteria_sum_100(payload.tieu_chi)
        existing_map = {
            t.ma_tieu_chi: t
            for t in db.query(TieuChiRenLuyen).filter(TieuChiRenLuyen.ma_ky_ren_luyen == ky_id).all()
        }
        for c in payload.tieu_chi:
            if c.ma_tieu_chi and c.ma_tieu_chi in existing_map:
                obj = existing_map[c.ma_tieu_chi]
                obj.thu_tu = c.thu_tu
                obj.ten = c.ten.strip()
                obj.diem_toi_da = c.diem_toi_da
                obj.mo_ta = c.mo_ta.strip() if c.mo_ta else obj.mo_ta
            else:
                db.add(
                    TieuChiRenLuyen(
                        ma_ky_ren_luyen=ky_id,
                        thu_tu=c.thu_tu,
                        ten=c.ten.strip(),
                        diem_toi_da=c.diem_toi_da,
                        mo_ta=c.mo_ta.strip() if c.mo_ta else None,
                    )
                )

    if payload.ten is not None and payload.ten.strip():
        ky.ten = payload.ten.strip()
    if payload.trang_thai is not None:
        if payload.trang_thai not in ("MO", "DONG"):
            raise HTTPException(status_code=400, detail="Trạng thái kỳ phải là MO hoặc DONG")
        ky.trang_thai = payload.trang_thai

    db.add(
        AuditLog(
            ma_nguoi_thuc_hien=user.ma_tai_khoan,
            hanh_dong="CAP_NHAT_KY_DRL",
            doi_tuong="ky_ren_luyen",
            ma_doi_tuong=str(ky.ma_ky_ren_luyen),
            chi_tiet=f"Cập nhật kỳ rèn luyện '{ky.ten}' (trạng thái: {ky.trang_thai})",
        )
    )
    db.commit()
    return {"message": f"Đã cập nhật kỳ rèn luyện '{ky.ten}' thành công!"}


# === 3. QUẢN LÝ TÀI KHOẢN & PHÂN QUYỀN / CHUYỂN GIAO ===
@router.get("/accounts")
def list_accounts(
    q: str | None = Query(default=None),
    vai_tro: str | None = Query(default=None),
    user: TaiKhoan = Depends(require_roles("ADMIN_DOAN")),
    db: Session = Depends(get_db),
):
    query = db.query(TaiKhoan).options(joinedload(TaiKhoan.vai_tro)).order_by(TaiKhoan.ma_tai_khoan.asc())
    accounts = query.all()

    sv_by_acc = {s.ma_tai_khoan: s for s in db.query(SinhVien).filter(SinhVien.ma_tai_khoan.isnot(None)).all()}
    all_clubs = db.query(CauLacBo).all()
    clubs_map = {c.ma_clb: c.ten for c in all_clubs}
    clb_by_chu_nhiem = {c.ma_chu_nhiem: (c.ma_clb, c.ten) for c in all_clubs if c.ma_chu_nhiem}
    all_cds = db.query(ChiDoan).all()
    cd_map = {cd.ma_chi_doan: cd.ten for cd in all_cds}
    cd_by_bi_thu: dict[int, list[str]] = {}
    for cd in all_cds:
        if cd.ma_bi_thu:
            cd_by_bi_thu.setdefault(cd.ma_bi_thu, []).append(cd.ten)

    tv_by_sv: dict[int, tuple[int, str]] = {}
    for tv in db.query(ThanhVienCLB).filter(ThanhVienCLB.trang_thai == "DANG_HOAT_DONG").all():
        if tv.ma_sinh_vien not in tv_by_sv:
            tv_by_sv[tv.ma_sinh_vien] = (tv.ma_clb, clubs_map.get(tv.ma_clb, ""))

    kw = (q or "").strip().lower()
    result = []
    for a in accounts:
        role_code = a.vai_tro.ten_vai_tro if a.vai_tro else ""
        if vai_tro and role_code != vai_tro:
            continue
        sv = sv_by_acc.get(a.ma_tai_khoan)
        if kw:
            hay = " ".join(
                filter(None, [a.ten_dang_nhap, sv.ho_ten if sv else None, sv.mssv if sv else None, sv.email if sv else None])
            ).lower()
            if kw not in hay:
                continue
        club_pair = clb_by_chu_nhiem.get(a.ma_tai_khoan) or (tv_by_sv.get(sv.ma_sinh_vien) if sv else None)
        result.append(
            {
                "ma_tai_khoan": a.ma_tai_khoan,
                "ten_dang_nhap": a.ten_dang_nhap,
                "vai_tro": role_code,
                "trang_thai": a.trang_thai,
                "thoi_diem_tao": a.thoi_diem_tao,
                "ho_ten": sv.ho_ten if sv else None,
                "mssv": sv.mssv if sv else None,
                "email": sv.email if (sv and sv.email) else a.email,
                "ma_clb": club_pair[0] if club_pair else None,
                "ten_clb": club_pair[1] if club_pair else None,
                "ma_chi_doan": sv.ma_chi_doan if sv else None,
                "ten_chi_doan": cd_map.get(sv.ma_chi_doan) if (sv and sv.ma_chi_doan) else None,
                "chi_doan_phu_trach": cd_by_bi_thu.get(a.ma_tai_khoan, []),
            }
        )
    return result


@router.post("/accounts", status_code=status.HTTP_201_CREATED)
def create_account(
    payload: AccountCreateRequest,
    user: TaiKhoan = Depends(require_roles("ADMIN_DOAN")),
    db: Session = Depends(get_db),
):
    username = payload.ten_dang_nhap.strip()
    if db.query(TaiKhoan).filter(func.lower(TaiKhoan.ten_dang_nhap) == username.lower()).first():
        raise HTTPException(status_code=400, detail="Tên đăng nhập đã tồn tại")

    if payload.email and payload.email.strip():
        em_low = payload.email.strip().lower()
        if (
            db.query(TaiKhoan).filter(func.lower(TaiKhoan.email) == em_low).first()
            or db.query(SinhVien).filter(func.lower(SinhVien.email) == em_low).first()
        ):
            raise HTTPException(status_code=400, detail="Email này đã được sử dụng bởi một tài khoản khác")

    role_obj = db.query(VaiTro).filter(VaiTro.ten_vai_tro == payload.vai_tro).first()
    if not role_obj:
        raise HTTPException(status_code=400, detail="Vai trò không hợp lệ")

    acc = TaiKhoan(
        ten_dang_nhap=username,
        email=payload.email.strip() if payload.email else None,
        mat_khau_bam=hash_password(payload.password),
        ma_vai_tro=role_obj.ma_vai_tro,
        trang_thai="HOAT_DONG",
    )
    db.add(acc)
    db.flush()

    if payload.mssv and payload.ho_ten:
        mssv_clean = payload.mssv.strip().upper()
        if db.query(SinhVien).filter(SinhVien.mssv == mssv_clean).first():
            raise HTTPException(status_code=400, detail="MSSV đã tồn tại")
        sv = SinhVien(
            ma_tai_khoan=acc.ma_tai_khoan,
            mssv=mssv_clean,
            ho_ten=payload.ho_ten.strip(),
            email=payload.email.strip() if payload.email else None,
            ma_chi_doan=payload.ma_chi_doan,
            trang_thai_doan="DANG_SINH_HOAT",
        )
        db.add(sv)
        db.flush()
        if payload.vai_tro == "BCN_CLB" and payload.ma_clb:
            db.add(
                ThanhVienCLB(
                    ma_sinh_vien=sv.ma_sinh_vien,
                    ma_clb=payload.ma_clb,
                    chuc_vu="Chủ nhiệm CLB",
                    trang_thai="DANG_HOAT_DONG",
                    ngay_tham_gia=date.today(),
                )
            )

    if payload.vai_tro == "BCN_CLB" and payload.ma_clb:
        clb_assign = db.query(CauLacBo).filter(CauLacBo.ma_clb == payload.ma_clb).first()
        if clb_assign:
            clb_assign.ma_chu_nhiem = acc.ma_tai_khoan

    if payload.vai_tro == "BCH_LCD" and payload.ma_chi_doan:
        cd = db.query(ChiDoan).filter(ChiDoan.ma_chi_doan == payload.ma_chi_doan).first()
        if cd:
            cd.ma_bi_thu = acc.ma_tai_khoan

    db.add(
        AuditLog(
            ma_nguoi_thuc_hien=user.ma_tai_khoan,
            hanh_dong="TAO_TAI_KHOAN",
            doi_tuong="tai_khoan",
            ma_doi_tuong=str(acc.ma_tai_khoan),
            chi_tiet=f"Tạo tài khoản '{username}' (vai trò: {payload.vai_tro})",
        )
    )
    db.commit()
    return {"message": f"Đã tạo tài khoản '{username}' thành công!", "ma_tai_khoan": acc.ma_tai_khoan}


@router.put("/accounts/{account_id}")
def update_account(
    account_id: int,
    payload: AccountUpdateRequest,
    user: TaiKhoan = Depends(require_roles("ADMIN_DOAN")),
    db: Session = Depends(get_db),
):
    acc = db.query(TaiKhoan).filter(TaiKhoan.ma_tai_khoan == account_id).first()
    if not acc:
        raise HTTPException(status_code=404, detail="Không tìm thấy tài khoản")

    if account_id == user.ma_tai_khoan and payload.trang_thai == "KHOA":
        raise HTTPException(status_code=400, detail="Không thể tự khóa tài khoản của chính mình")

    changes = []
    if payload.trang_thai is not None:
        if payload.trang_thai not in ("HOAT_DONG", "KHOA"):
            raise HTTPException(status_code=400, detail="Trạng thái phải là HOAT_DONG hoặc KHOA")
        acc.trang_thai = payload.trang_thai
        changes.append(f"trạng thái={payload.trang_thai}")

    if payload.vai_tro is not None:
        role_obj = db.query(VaiTro).filter(VaiTro.ten_vai_tro == payload.vai_tro).first()
        if not role_obj:
            raise HTTPException(status_code=400, detail="Vai trò không hợp lệ")
        acc.ma_vai_tro = role_obj.ma_vai_tro
        changes.append(f"vai trò={payload.vai_tro}")

    if payload.ma_clb is not None:
        sv = db.query(SinhVien).filter(SinhVien.ma_tai_khoan == acc.ma_tai_khoan).first()
        if sv:
            tv = (
                db.query(ThanhVienCLB)
                .filter(ThanhVienCLB.ma_sinh_vien == sv.ma_sinh_vien, ThanhVienCLB.ma_clb == payload.ma_clb)
                .first()
            )
            if tv:
                tv.trang_thai = "DANG_HOAT_DONG"
                tv.chuc_vu = "Chủ nhiệm CLB"
            else:
                db.add(
                    ThanhVienCLB(
                        ma_sinh_vien=sv.ma_sinh_vien,
                        ma_clb=payload.ma_clb,
                        chuc_vu="Chủ nhiệm CLB",
                        trang_thai="DANG_HOAT_DONG",
                        ngay_tham_gia=date.today(),
                    )
                )
            changes.append(f"gán CLB #{payload.ma_clb}")

    if payload.ma_chi_doan is not None:
        sv = db.query(SinhVien).filter(SinhVien.ma_tai_khoan == acc.ma_tai_khoan).first()
        if sv:
            sv.ma_chi_doan = payload.ma_chi_doan if payload.ma_chi_doan > 0 else None
            cd_sv = db.query(ChiDoan).filter(ChiDoan.ma_chi_doan == sv.ma_chi_doan).first() if sv.ma_chi_doan else None
            changes.append(f"thuộc LCĐ {cd_sv.ten}" if cd_sv else "bỏ gán LCĐ")
        cur_role = db.query(VaiTro).filter(VaiTro.ma_vai_tro == acc.ma_vai_tro).first()
        if cur_role and cur_role.ten_vai_tro == "BCH_LCD" and payload.ma_chi_doan > 0:
            cd = db.query(ChiDoan).filter(ChiDoan.ma_chi_doan == payload.ma_chi_doan).first()
            if cd:
                cd.ma_bi_thu = acc.ma_tai_khoan
                changes.append(f"phụ trách {cd.ten}")

    if payload.email is not None:
        clean_email = payload.email.strip()
        if clean_email:
            em_low = clean_email.lower()
            if (
                db.query(TaiKhoan)
                .filter(func.lower(TaiKhoan.email) == em_low, TaiKhoan.ma_tai_khoan != acc.ma_tai_khoan)
                .first()
                or db.query(SinhVien)
                .filter(func.lower(SinhVien.email) == em_low, SinhVien.ma_tai_khoan != acc.ma_tai_khoan)
                .first()
            ):
                raise HTTPException(status_code=400, detail="Email này đã được sử dụng bởi một tài khoản khác")
        acc.email = clean_email or None
        sv_em = db.query(SinhVien).filter(SinhVien.ma_tai_khoan == acc.ma_tai_khoan).first()
        if sv_em:
            sv_em.email = clean_email or None
        changes.append(f"email={clean_email or 'trống'}")

    if payload.new_password is not None and payload.new_password != "":
        if len(payload.new_password) < 6:
            raise HTTPException(status_code=400, detail="Mật khẩu mới tối thiểu 6 ký tự")
        acc.mat_khau_bam = hash_password(payload.new_password)
        changes.append("đặt lại mật khẩu")

    db.add(
        AuditLog(
            ma_nguoi_thuc_hien=user.ma_tai_khoan,
            hanh_dong="CAP_NHAT_TAI_KHOAN",
            doi_tuong="tai_khoan",
            ma_doi_tuong=str(acc.ma_tai_khoan),
            chi_tiet=f"Cập nhật '{acc.ten_dang_nhap}': {', '.join(changes) or 'không đổi'}",
        )
    )
    db.commit()
    return {"message": f"Đã cập nhật tài khoản '{acc.ten_dang_nhap}' thành công."}


# === 4. QUẢN LÝ DANH MỤC ĐƠN VỊ (CLB & CHI ĐOÀN) ===
@router.get("/units")
def list_units(
    user: TaiKhoan = Depends(require_roles("ADMIN_DOAN")),
    db: Session = Depends(get_db),
):
    clubs = db.query(CauLacBo).order_by(CauLacBo.ma_clb.asc()).all()
    cds = db.query(ChiDoan).order_by(ChiDoan.ma_chi_doan.asc()).all()
    acc_map = {a.ma_tai_khoan: a.ten_dang_nhap for a in db.query(TaiKhoan).all()}
    return {
        "clubs": [
            {
                "ma_clb": c.ma_clb,
                "ten": c.ten,
                "loai_hinh": c.loai_hinh,
                "slogan": c.slogan,
                "trang_thai": c.trang_thai,
            }
            for c in clubs
        ],
        "chi_doans": [
            {
                "ma_chi_doan": cd.ma_chi_doan,
                "ten": cd.ten,
                "nam_hoc": cd.nam_hoc,
                "ma_bi_thu": cd.ma_bi_thu,
                "ten_bi_thu": acc_map.get(cd.ma_bi_thu) if cd.ma_bi_thu else None,
                "trang_thai": cd.trang_thai,
            }
            for cd in cds
        ],
    }


@router.post("/clubs", status_code=status.HTTP_201_CREATED)
def admin_create_club(
    payload: ClubAdminCreate,
    user: TaiKhoan = Depends(require_roles("ADMIN_DOAN")),
    db: Session = Depends(get_db),
):
    clb = CauLacBo(
        ten=payload.ten.strip(),
        loai_hinh=payload.loai_hinh,
        slogan=payload.slogan.strip() if payload.slogan else None,
        mo_ta=payload.mo_ta.strip() if payload.mo_ta else None,
        trang_thai="HOAT_DONG",
    )
    db.add(clb)
    db.flush()
    db.add(
        AuditLog(
            ma_nguoi_thuc_hien=user.ma_tai_khoan,
            hanh_dong="TAO_CLB",
            doi_tuong="cau_lac_bo",
            ma_doi_tuong=str(clb.ma_clb),
            chi_tiet=f"Thêm Câu lạc bộ mới '{clb.ten}'",
        )
    )
    db.commit()
    return {"message": f"Đã thêm CLB '{clb.ten}' thành công!", "ma_clb": clb.ma_clb}


@router.put("/clubs/{club_id}")
def admin_update_club(
    club_id: int,
    payload: ClubAdminUpdate,
    user: TaiKhoan = Depends(require_roles("ADMIN_DOAN")),
    db: Session = Depends(get_db),
):
    clb = db.query(CauLacBo).filter(CauLacBo.ma_clb == club_id).first()
    if not clb:
        raise HTTPException(status_code=404, detail="Không tìm thấy CLB")
    if payload.ten is not None and payload.ten.strip():
        clb.ten = payload.ten.strip()
    if payload.loai_hinh is not None:
        clb.loai_hinh = payload.loai_hinh
    if payload.trang_thai is not None:
        clb.trang_thai = payload.trang_thai
    db.add(
        AuditLog(
            ma_nguoi_thuc_hien=user.ma_tai_khoan,
            hanh_dong="CAP_NHAT_CLB_ADMIN",
            doi_tuong="cau_lac_bo",
            ma_doi_tuong=str(clb.ma_clb),
            chi_tiet=f"Cập nhật CLB '{clb.ten}' (trạng thái: {clb.trang_thai})",
        )
    )
    db.commit()
    return {"message": f"Đã cập nhật CLB '{clb.ten}'."}


@router.post("/chi-doans", status_code=status.HTTP_201_CREATED)
def admin_create_chidoan(
    payload: ChiDoanCreate,
    user: TaiKhoan = Depends(require_roles("ADMIN_DOAN")),
    db: Session = Depends(get_db),
):
    cd = ChiDoan(
        ten=payload.ten.strip(),
        nam_hoc=payload.nam_hoc.strip(),
        ma_bi_thu=payload.ma_bi_thu,
        trang_thai="HOAT_DONG",
    )
    db.add(cd)
    db.flush()
    db.add(
        AuditLog(
            ma_nguoi_thuc_hien=user.ma_tai_khoan,
            hanh_dong="TAO_CHI_DOAN",
            doi_tuong="chi_doan",
            ma_doi_tuong=str(cd.ma_chi_doan),
            chi_tiet=f"Thêm Chi đoàn '{cd.ten}' ({cd.nam_hoc})",
        )
    )
    db.commit()
    return {"message": f"Đã thêm Chi đoàn '{cd.ten}' thành công!", "ma_chi_doan": cd.ma_chi_doan}


@router.put("/chi-doans/{cd_id}")
def admin_update_chidoan(
    cd_id: int,
    payload: ChiDoanUpdate,
    user: TaiKhoan = Depends(require_roles("ADMIN_DOAN")),
    db: Session = Depends(get_db),
):
    cd = db.query(ChiDoan).filter(ChiDoan.ma_chi_doan == cd_id).first()
    if not cd:
        raise HTTPException(status_code=404, detail="Không tìm thấy Chi đoàn")
    if payload.ten is not None and payload.ten.strip():
        cd.ten = payload.ten.strip()
    if payload.nam_hoc is not None and payload.nam_hoc.strip():
        cd.nam_hoc = payload.nam_hoc.strip()
    if payload.ma_bi_thu is not None:
        cd.ma_bi_thu = payload.ma_bi_thu if payload.ma_bi_thu > 0 else None
    if payload.trang_thai is not None:
        cd.trang_thai = payload.trang_thai
    db.add(
        AuditLog(
            ma_nguoi_thuc_hien=user.ma_tai_khoan,
            hanh_dong="CAP_NHAT_CHI_DOAN",
            doi_tuong="chi_doan",
            ma_doi_tuong=str(cd.ma_chi_doan),
            chi_tiet=f"Cập nhật Chi đoàn '{cd.ten}'",
        )
    )
    db.commit()
    return {"message": f"Đã cập nhật Chi đoàn '{cd.ten}'."}


# === 5. NHẬT KÝ HỆ THỐNG (AUDIT LOGS) ===
@router.get("/audit-logs")
def list_audit_logs(
    q: str | None = Query(default=None),
    limit: int = Query(default=100, ge=1, le=300),
    user: TaiKhoan = Depends(require_roles("ADMIN_DOAN")),
    db: Session = Depends(get_db),
):
    query = db.query(AuditLog).order_by(AuditLog.thoi_diem.desc())
    if q and q.strip():
        kw = f"%{q.strip()}%"
        query = query.filter(
            (AuditLog.hanh_dong.ilike(kw))
            | (AuditLog.doi_tuong.ilike(kw))
            | (AuditLog.chi_tiet.ilike(kw))
        )
    rows = query.limit(limit).all()
    acc_map = {a.ma_tai_khoan: a.ten_dang_nhap for a in db.query(TaiKhoan).all()}
    return [
        {
            "ma_log": r.ma_log,
            "nguoi_thuc_hien": acc_map.get(r.ma_nguoi_thuc_hien, "Hệ thống") if r.ma_nguoi_thuc_hien else "Hệ thống",
            "hanh_dong": r.hanh_dong,
            "doi_tuong": r.doi_tuong,
            "ma_doi_tuong": r.ma_doi_tuong,
            "chi_tiet": r.chi_tiet,
            "thoi_diem": r.thoi_diem,
        }
        for r in rows
    ]
