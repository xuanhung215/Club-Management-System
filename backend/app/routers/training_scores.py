from datetime import datetime
from decimal import Decimal
import json

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_user_context, require_roles
from app.models.models import (
    AuditLog,
    ChiDoan,
    ChiTietDiemRenLuyen,
    DiemRenLuyen,
    HoatDong,
    KyRenLuyen,
    MinhChung,
    SinhVien,
    TaiKhoan,
    ThongBao,
    TieuChiRenLuyen,
)

router = APIRouter(prefix="/api/training-scores", tags=["training-scores"])


class SelfScoreItem(BaseModel):
    ma_tieu_chi: int
    diem_tu_danh_gia: Decimal
    chi_tiet_muc: dict[str, float] | None = None


class SelfScoreUpdateRequest(BaseModel):
    ma_ky_ren_luyen: int | None = None
    items: list[SelfScoreItem]
    submit: bool = False


class ReviewScoreItem(BaseModel):
    ma_tieu_chi: int
    diem_duoc_xac_nhan: Decimal
    ly_do_dieu_chinh: str | None = None


class ReviewScoreRequest(BaseModel):
    ma_ky_ren_luyen: int | None = None
    items: list[ReviewScoreItem]
    action: str = "SAVE"  # SAVE | LCD_APPROVE | REQUEST_SUPPLEMENT | DOAN_FINALIZE
    ly_do_phan_hoi: str | None = None
    finalize: bool = False  # backward-compatible alias for DOAN_FINALIZE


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


def _resolve_ky(db: Session, ma_ky: int | None) -> KyRenLuyen:
    if ma_ky is not None:
        ky = db.query(KyRenLuyen).filter(KyRenLuyen.ma_ky_ren_luyen == ma_ky).first()
        if not ky:
            raise HTTPException(status_code=404, detail="Không tìm thấy kỳ rèn luyện")
        return ky
    ky = (
        db.query(KyRenLuyen)
        .filter(KyRenLuyen.trang_thai == "MO")
        .order_by(KyRenLuyen.ma_ky_ren_luyen.desc())
        .first()
    )
    if not ky:
        ky = db.query(KyRenLuyen).order_by(KyRenLuyen.ma_ky_ren_luyen.desc()).first()
    if not ky:
        raise HTTPException(status_code=404, detail="Chưa có kỳ rèn luyện nào trong hệ thống")
    return ky


def _build_student_score_payload(db: Session, sv: SinhVien, ky: KyRenLuyen) -> dict:
    kys = db.query(KyRenLuyen).order_by(KyRenLuyen.ma_ky_ren_luyen.desc()).all()
    criteria = (
        db.query(TieuChiRenLuyen)
        .filter(TieuChiRenLuyen.ma_ky_ren_luyen == ky.ma_ky_ren_luyen)
        .order_by(TieuChiRenLuyen.thu_tu.asc())
        .all()
    )
    drl = (
        db.query(DiemRenLuyen)
        .filter(
            DiemRenLuyen.ma_sinh_vien == sv.ma_sinh_vien,
            DiemRenLuyen.ma_ky_ren_luyen == ky.ma_ky_ren_luyen,
        )
        .first()
    )
    details = (
        db.query(ChiTietDiemRenLuyen)
        .filter(ChiTietDiemRenLuyen.ma_bang_diem == drl.ma_bang_diem)
        .all()
        if drl
        else []
    )

    ev_ids = [d.ma_du_lieu_nguon for d in details if d.loai_nguon_diem == "SU_KIEN" and d.ma_du_lieu_nguon]
    ev_map = (
        {e.ma_hoat_dong: e.ten for e in db.query(HoatDong).filter(HoatDong.ma_hoat_dong.in_(ev_ids)).all()}
        if ev_ids
        else {}
    )

    evidences = (
        db.query(MinhChung)
        .filter(
            MinhChung.ma_sinh_vien == sv.ma_sinh_vien,
            MinhChung.ma_ky_ren_luyen == ky.ma_ky_ren_luyen,
        )
        .order_by(MinhChung.thoi_diem_nop.desc())
        .all()
    )
    ev_count_by_tc: dict[int, int] = {}
    for mc in evidences:
        if mc.ma_tieu_chi:
            ev_count_by_tc[mc.ma_tieu_chi] = ev_count_by_tc.get(mc.ma_tieu_chi, 0) + 1

    tc_items = []
    computed_self_total = Decimal("0")
    computed_confirmed_total = Decimal("0")
    has_any_confirmed = False

    for tc in criteria:
        su_kien_rows = [d for d in details if d.ma_tieu_chi == tc.ma_tieu_chi and d.loai_nguon_diem == "SU_KIEN"]
        tu_cham_row = next(
            (d for d in details if d.ma_tieu_chi == tc.ma_tieu_chi and d.loai_nguon_diem == "TU_CHAM"),
            None,
        )

        diem_su_kien = sum((d.diem_duoc_xac_nhan or d.diem_tu_danh_gia or Decimal("0")) for d in su_kien_rows)
        diem_tu_cham = tu_cham_row.diem_tu_danh_gia if (tu_cham_row and tu_cham_row.diem_tu_danh_gia is not None) else Decimal("0")
        tong_tu_cham_tc = min(tc.diem_toi_da, max(Decimal("0"), diem_tu_cham + diem_su_kien))

        if tu_cham_row and tu_cham_row.diem_duoc_xac_nhan is not None:
            diem_duoc_xac_nhan = min(tc.diem_toi_da, max(Decimal("0"), tu_cham_row.diem_duoc_xac_nhan))
            has_any_confirmed = True
        else:
            diem_duoc_xac_nhan = None

        parsed_sub: dict[str, float] = {}
        if tu_cham_row and tu_cham_row.chi_tiet_muc:
            try:
                parsed_sub = json.loads(tu_cham_row.chi_tiet_muc)
            except Exception:
                parsed_sub = {}

        computed_self_total += tong_tu_cham_tc
        computed_confirmed_total += diem_duoc_xac_nhan if diem_duoc_xac_nhan is not None else tong_tu_cham_tc

        tc_items.append(
            {
                "ma_tieu_chi": tc.ma_tieu_chi,
                "thu_tu": tc.thu_tu,
                "ten": tc.ten,
                "diem_toi_da": float(tc.diem_toi_da),
                "diem_su_kien": float(diem_su_kien),
                "su_kien_cong_diem": [
                    {
                        "ma_hoat_dong": d.ma_du_lieu_nguon,
                        "ten": ev_map.get(d.ma_du_lieu_nguon, f"Sự kiện #{d.ma_du_lieu_nguon}"),
                        "diem": float(d.diem_duoc_xac_nhan or d.diem_tu_danh_gia or 0),
                    }
                    for d in su_kien_rows
                ],
                "diem_tu_danh_gia": float(diem_tu_cham),
                "tong_tu_cham": float(tong_tu_cham_tc),
                "diem_duoc_xac_nhan": float(diem_duoc_xac_nhan) if diem_duoc_xac_nhan is not None else None,
                "ly_do_dieu_chinh": tu_cham_row.ly_do_dieu_chinh if tu_cham_row else None,
                "chi_tiet_muc": parsed_sub,
                "so_minh_chung": ev_count_by_tc.get(tc.ma_tieu_chi, 0),
            }
        )

    final_total = min(Decimal("100"), computed_confirmed_total if has_any_confirmed else computed_self_total)
    cd = db.query(ChiDoan).filter(ChiDoan.ma_chi_doan == sv.ma_chi_doan).first() if sv.ma_chi_doan else None

    return {
        "sinh_vien": {
            "ma_sinh_vien": sv.ma_sinh_vien,
            "mssv": sv.mssv,
            "ho_ten": sv.ho_ten,
            "ten_chi_doan": cd.ten if cd else None,
        },
        "ky_hien_tai": {
            "ma_ky_ren_luyen": ky.ma_ky_ren_luyen,
            "ten": ky.ten,
            "nam_hoc": ky.nam_hoc,
            "hoc_ky": ky.hoc_ky,
            "trang_thai": ky.trang_thai,
        },
        "danh_sach_ky": [
            {"ma_ky_ren_luyen": k.ma_ky_ren_luyen, "ten": k.ten, "trang_thai": k.trang_thai}
            for k in kys
        ],
        "trang_thai": drl.trang_thai if drl else "NHAP",
        "ly_do_phan_hoi": drl.ly_do_phan_hoi if drl else None,
        "tong_diem_tu_cham": float(min(Decimal("100"), computed_self_total)),
        "tong_diem": float(final_total),
        "xep_loai": _compute_rank(final_total),
        "thoi_diem_xac_nhan": drl.thoi_diem_xac_nhan if drl else None,
        "tieu_chi": tc_items,
    }


@router.get("/me")
def get_my_training_score(
    ma_ky_ren_luyen: int | None = Query(default=None),
    user: TaiKhoan = Depends(require_roles("SINH_VIEN")),
    db: Session = Depends(get_db),
):
    sv = db.query(SinhVien).filter(SinhVien.ma_tai_khoan == user.ma_tai_khoan).first()
    if not sv:
        raise HTTPException(status_code=404, detail="Không tìm thấy hồ sơ sinh viên")
    ky = _resolve_ky(db, ma_ky_ren_luyen)
    return _build_student_score_payload(db, sv, ky)


@router.put("/me")
def save_my_training_score(
    payload: SelfScoreUpdateRequest,
    user: TaiKhoan = Depends(require_roles("SINH_VIEN")),
    db: Session = Depends(get_db),
):
    sv = db.query(SinhVien).filter(SinhVien.ma_tai_khoan == user.ma_tai_khoan).first()
    if not sv:
        raise HTTPException(status_code=404, detail="Không tìm thấy hồ sơ sinh viên")

    ky = _resolve_ky(db, payload.ma_ky_ren_luyen)
    if ky.trang_thai != "MO":
        raise HTTPException(status_code=400, detail="Kỳ rèn luyện này hiện đã đóng chấm điểm")

    drl = (
        db.query(DiemRenLuyen)
        .filter(
            DiemRenLuyen.ma_sinh_vien == sv.ma_sinh_vien,
            DiemRenLuyen.ma_ky_ren_luyen == ky.ma_ky_ren_luyen,
        )
        .first()
    )
    if drl and drl.trang_thai in ("DA_NOP", "LCD_DA_DUYET", "CHO_DOAN_DUYET", "DA_CHOT"):
        raise HTTPException(
            status_code=400,
            detail="Phiếu điểm rèn luyện đã nộp hoặc đã được xét duyệt, không thể chỉnh sửa (chỉ sửa được khi ở bản nháp hoặc khi có yêu cầu bổ sung)",
        )

    if not drl:
        drl = DiemRenLuyen(
            ma_sinh_vien=sv.ma_sinh_vien,
            ma_ky_ren_luyen=ky.ma_ky_ren_luyen,
            tong_diem=Decimal("0"),
            trang_thai="NHAP",
        )
        db.add(drl)
        db.flush()

    tc_map = {
        t.ma_tieu_chi: t
        for t in db.query(TieuChiRenLuyen).filter(TieuChiRenLuyen.ma_ky_ren_luyen == ky.ma_ky_ren_luyen).all()
    }

    for item in payload.items:
        tc = tc_map.get(item.ma_tieu_chi)
        if not tc:
            raise HTTPException(status_code=400, detail=f"Tiêu chí #{item.ma_tieu_chi} không thuộc kỳ rèn luyện này")
        if item.diem_tu_danh_gia < Decimal("0") or item.diem_tu_danh_gia > tc.diem_toi_da:
            raise HTTPException(
                status_code=400,
                detail=f"Điểm tự chấm Tiêu chí {tc.thu_tu} phải nằm trong khoảng 0 đến {float(tc.diem_toi_da):g}",
            )

        row = (
            db.query(ChiTietDiemRenLuyen)
            .filter(
                ChiTietDiemRenLuyen.ma_bang_diem == drl.ma_bang_diem,
                ChiTietDiemRenLuyen.ma_tieu_chi == tc.ma_tieu_chi,
                ChiTietDiemRenLuyen.loai_nguon_diem == "TU_CHAM",
            )
            .first()
        )
        sub_json = json.dumps(item.chi_tiet_muc, ensure_ascii=False) if item.chi_tiet_muc is not None else None
        if row:
            row.diem_tu_danh_gia = item.diem_tu_danh_gia
            if sub_json is not None:
                row.chi_tiet_muc = sub_json
        else:
            db.add(
                ChiTietDiemRenLuyen(
                    ma_bang_diem=drl.ma_bang_diem,
                    ma_tieu_chi=tc.ma_tieu_chi,
                    loai_nguon_diem="TU_CHAM",
                    diem_tu_danh_gia=item.diem_tu_danh_gia,
                    chi_tiet_muc=sub_json,
                )
            )

    db.flush()

    # Tính tổng điểm (mỗi tiêu chí tối đa = diem_toi_da, tổng tối đa = 100)
    all_details = db.query(ChiTietDiemRenLuyen).filter(ChiTietDiemRenLuyen.ma_bang_diem == drl.ma_bang_diem).all()
    total = Decimal("0")
    for tc in tc_map.values():
        sk = sum(
            (d.diem_duoc_xac_nhan or d.diem_tu_danh_gia or Decimal("0"))
            for d in all_details
            if d.ma_tieu_chi == tc.ma_tieu_chi and d.loai_nguon_diem == "SU_KIEN"
        )
        tc_row = next(
            (d for d in all_details if d.ma_tieu_chi == tc.ma_tieu_chi and d.loai_nguon_diem == "TU_CHAM"),
            None,
        )
        self_pt = tc_row.diem_tu_danh_gia if (tc_row and tc_row.diem_tu_danh_gia is not None) else Decimal("0")
        total += min(tc.diem_toi_da, max(Decimal("0"), sk + self_pt))

    total = min(Decimal("100"), total)
    drl.tong_diem = total
    drl.xep_loai = _compute_rank(total)
    if payload.submit:
        drl.trang_thai = "DA_NOP"
        drl.ly_do_phan_hoi = None

    db.commit()
    return _build_student_score_payload(db, sv, ky)


@router.get("/manage")
def list_students_for_review(
    ma_ky_ren_luyen: int | None = Query(default=None),
    ma_chi_doan: int | None = Query(default=None),
    user: TaiKhoan = Depends(require_roles("BCH_LCD", "ADMIN_DOAN")),
    db: Session = Depends(get_db),
):
    ctx = get_user_context(db, user)
    ky = _resolve_ky(db, ma_ky_ren_luyen)

    cd_query = db.query(ChiDoan).filter(ChiDoan.trang_thai == "HOAT_DONG")
    if ctx["vai_tro"] == "BCH_LCD":
        cd_list = ctx["ma_chi_doan_list"] or [-1]
        cd_query = cd_query.filter(ChiDoan.ma_chi_doan.in_(cd_list))
    chi_doans = cd_query.order_by(ChiDoan.ten.asc()).all()
    allowed_cd_ids = [c.ma_chi_doan for c in chi_doans]
    cd_map = {c.ma_chi_doan: c.ten for c in chi_doans}

    q = db.query(SinhVien)
    if ma_chi_doan is not None:
        if ctx["vai_tro"] == "BCH_LCD" and ma_chi_doan not in allowed_cd_ids:
            raise HTTPException(status_code=403, detail="Bạn không quản lý Liên Chi đoàn này")
        q = q.filter(SinhVien.ma_chi_doan == ma_chi_doan)
    else:
        effective_cd = allowed_cd_ids[0] if allowed_cd_ids else -1
        q = q.filter(SinhVien.ma_chi_doan == effective_cd)

    students = q.order_by(SinhVien.ma_chi_doan.asc(), SinhVien.mssv.asc()).all()

    # Tính tổng hợp theo từng lớp / Chi đoàn
    all_scope_svs = (
        db.query(SinhVien).filter(SinhVien.ma_chi_doan.in_(allowed_cd_ids)).all()
        if allowed_cd_ids
        else []
    )
    all_scope_ids = [s.ma_sinh_vien for s in all_scope_svs]
    drl_map = (
        {
            d.ma_sinh_vien: d
            for d in db.query(DiemRenLuyen)
            .filter(DiemRenLuyen.ma_ky_ren_luyen == ky.ma_ky_ren_luyen, DiemRenLuyen.ma_sinh_vien.in_(all_scope_ids))
            .all()
        }
        if all_scope_ids
        else {}
    )
    pending_mc: dict[int, int] = {}
    if all_scope_ids:
        for mc in (
            db.query(MinhChung)
            .filter(
                MinhChung.ma_ky_ren_luyen == ky.ma_ky_ren_luyen,
                MinhChung.ma_sinh_vien.in_(all_scope_ids),
                MinhChung.trang_thai == "CHO_DUYET",
            )
            .all()
        ):
            pending_mc[mc.ma_sinh_vien] = pending_mc.get(mc.ma_sinh_vien, 0) + 1

    classes_summary = []
    for cd in chi_doans:
        cls_svs = [s for s in all_scope_svs if s.ma_chi_doan == cd.ma_chi_doan]
        total_sv = len(cls_svs)
        lcd_approved = sum(1 for s in cls_svs if s.ma_sinh_vien in drl_map and drl_map[s.ma_sinh_vien].trang_thai == "LCD_DA_DUYET")
        cho_doan = sum(1 for s in cls_svs if s.ma_sinh_vien in drl_map and drl_map[s.ma_sinh_vien].trang_thai == "CHO_DOAN_DUYET")
        finalized = sum(1 for s in cls_svs if s.ma_sinh_vien in drl_map and drl_map[s.ma_sinh_vien].trang_thai == "DA_CHOT")
        classes_summary.append(
            {
                "ma_chi_doan": cd.ma_chi_doan,
                "ten": cd.ten,
                "total_students": total_sv,
                "lcd_approved_count": lcd_approved,
                "cho_doan_count": cho_doan,
                "finalized_count": finalized,
                "ready_to_submit": total_sv > 0 and lcd_approved > 0 and (lcd_approved + cho_doan + finalized) == total_sv,
                "ready_to_finalize": cho_doan > 0,
            }
        )

    return {
        "ky_hien_tai": {"ma_ky_ren_luyen": ky.ma_ky_ren_luyen, "ten": ky.ten, "trang_thai": ky.trang_thai},
        "classes": classes_summary,
        "students": [
            {
                "ma_sinh_vien": s.ma_sinh_vien,
                "mssv": s.mssv,
                "ho_ten": s.ho_ten,
                "ma_chi_doan": s.ma_chi_doan,
                "ten_chi_doan": cd_map.get(s.ma_chi_doan) if s.ma_chi_doan else None,
                "trang_thai": drl_map[s.ma_sinh_vien].trang_thai if s.ma_sinh_vien in drl_map else "CHUA_NOP",
                "tong_diem": float(drl_map[s.ma_sinh_vien].tong_diem) if s.ma_sinh_vien in drl_map else 0.0,
                "xep_loai": drl_map[s.ma_sinh_vien].xep_loai if s.ma_sinh_vien in drl_map else None,
                "so_minh_chung_cho_duyet": pending_mc.get(s.ma_sinh_vien, 0),
            }
            for s in students
        ],
    }


@router.get("/manage/{student_id}")
def get_student_score_for_review(
    student_id: int,
    ma_ky_ren_luyen: int | None = Query(default=None),
    user: TaiKhoan = Depends(require_roles("BCH_LCD", "ADMIN_DOAN")),
    db: Session = Depends(get_db),
):
    sv = db.query(SinhVien).filter(SinhVien.ma_sinh_vien == student_id).first()
    if not sv:
        raise HTTPException(status_code=404, detail="Không tìm thấy sinh viên")

    ctx = get_user_context(db, user)
    if ctx["vai_tro"] == "BCH_LCD" and sv.ma_chi_doan not in (ctx["ma_chi_doan_list"] or []):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Bạn chỉ có quyền xem và duyệt ĐRL sinh viên thuộc Chi đoàn phụ trách",
        )

    ky = _resolve_ky(db, ma_ky_ren_luyen)
    score_data = _build_student_score_payload(db, sv, ky)

    tc_map = {t.ma_tieu_chi: f"Tiêu chí {t.thu_tu}: {t.ten}" for t in db.query(TieuChiRenLuyen).all()}
    evidences = (
        db.query(MinhChung)
        .filter(
            MinhChung.ma_sinh_vien == sv.ma_sinh_vien,
            MinhChung.ma_ky_ren_luyen == ky.ma_ky_ren_luyen,
        )
        .order_by(MinhChung.thoi_diem_nop.desc())
        .all()
    )
    score_data["minh_chung"] = [
        {
            "ma_minh_chung": mc.ma_minh_chung,
            "ma_tieu_chi": mc.ma_tieu_chi,
            "ten_tieu_chi": tc_map.get(mc.ma_tieu_chi) if mc.ma_tieu_chi else None,
            "duong_dan_tap_tin": mc.duong_dan_tap_tin,
            "ten_tap_tin": mc.ten_tap_tin,
            "mo_ta": mc.mo_ta,
            "don_vi_cap": mc.don_vi_cap,
            "ngay_cap": mc.ngay_cap.isoformat() if mc.ngay_cap else None,
            "trang_thai": mc.trang_thai,
            "thoi_diem_nop": mc.thoi_diem_nop,
            "ly_do_tu_choi": mc.ly_do_tu_choi,
        }
        for mc in evidences
    ]
    return score_data


@router.put("/manage/{student_id}/review")
def review_student_training_score(
    student_id: int,
    payload: ReviewScoreRequest,
    user: TaiKhoan = Depends(require_roles("BCH_LCD", "ADMIN_DOAN")),
    db: Session = Depends(get_db),
):
    sv = db.query(SinhVien).filter(SinhVien.ma_sinh_vien == student_id).first()
    if not sv:
        raise HTTPException(status_code=404, detail="Không tìm thấy sinh viên")

    ctx = get_user_context(db, user)
    if ctx["vai_tro"] == "BCH_LCD" and sv.ma_chi_doan not in (ctx["ma_chi_doan_list"] or []):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Bạn chỉ có quyền duyệt ĐRL sinh viên thuộc Chi đoàn phụ trách",
        )

    ky = _resolve_ky(db, payload.ma_ky_ren_luyen)
    drl = (
        db.query(DiemRenLuyen)
        .filter(
            DiemRenLuyen.ma_sinh_vien == sv.ma_sinh_vien,
            DiemRenLuyen.ma_ky_ren_luyen == ky.ma_ky_ren_luyen,
        )
        .first()
    )
    if drl and drl.trang_thai == "DA_CHOT":
        raise HTTPException(status_code=400, detail="Bảng điểm sinh viên này đã được chốt và khóa")
    if ctx["vai_tro"] == "BCH_LCD" and drl and drl.trang_thai in ("LCD_DA_DUYET", "CHO_DOAN_DUYET"):
        raise HTTPException(
            status_code=400,
            detail="Phiếu điểm này đã được xác nhận cấp Liên Chi đoàn hoặc đã chuyển lên Đoàn Học viện, không thể sửa lại",
        )

    if not drl:
        drl = DiemRenLuyen(
            ma_sinh_vien=sv.ma_sinh_vien,
            ma_ky_ren_luyen=ky.ma_ky_ren_luyen,
            tong_diem=Decimal("0"),
            trang_thai="DA_NOP",
        )
        db.add(drl)
        db.flush()

    tc_map = {
        t.ma_tieu_chi: t
        for t in db.query(TieuChiRenLuyen).filter(TieuChiRenLuyen.ma_ky_ren_luyen == ky.ma_ky_ren_luyen).all()
    }
    all_details = db.query(ChiTietDiemRenLuyen).filter(ChiTietDiemRenLuyen.ma_bang_diem == drl.ma_bang_diem).all()

    for item in payload.items:
        tc = tc_map.get(item.ma_tieu_chi)
        if not tc:
            raise HTTPException(status_code=400, detail=f"Tiêu chí #{item.ma_tieu_chi} không hợp lệ")
        if item.diem_duoc_xac_nhan < Decimal("0") or item.diem_duoc_xac_nhan > tc.diem_toi_da:
            raise HTTPException(
                status_code=400,
                detail=f"Điểm duyệt Tiêu chí {tc.thu_tu} phải nằm trong khoảng 0 đến {float(tc.diem_toi_da):g}",
            )

        sk = sum(
            (d.diem_duoc_xac_nhan or d.diem_tu_danh_gia or Decimal("0"))
            for d in all_details
            if d.ma_tieu_chi == tc.ma_tieu_chi and d.loai_nguon_diem == "SU_KIEN"
        )
        row = next(
            (d for d in all_details if d.ma_tieu_chi == tc.ma_tieu_chi and d.loai_nguon_diem == "TU_CHAM"),
            None,
        )
        self_total = min(tc.diem_toi_da, max(Decimal("0"), (row.diem_tu_danh_gia if (row and row.diem_tu_danh_gia is not None) else Decimal("0")) + sk))

        reason = (item.ly_do_dieu_chinh or "").strip()
        if item.diem_duoc_xac_nhan < self_total and not reason:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Bắt buộc nhập lý do điều chỉnh khi giảm điểm Tiêu chí {tc.thu_tu} (SV tự chấm {float(self_total):g} → duyệt {float(item.diem_duoc_xac_nhan):g})",
            )

        if row:
            row.diem_duoc_xac_nhan = item.diem_duoc_xac_nhan
            row.ma_nguoi_xac_nhan = user.ma_tai_khoan
            row.ly_do_dieu_chinh = reason or None
        else:
            new_row = ChiTietDiemRenLuyen(
                ma_bang_diem=drl.ma_bang_diem,
                ma_tieu_chi=tc.ma_tieu_chi,
                loai_nguon_diem="TU_CHAM",
                diem_tu_danh_gia=Decimal("0"),
                diem_duoc_xac_nhan=item.diem_duoc_xac_nhan,
                ma_nguoi_xac_nhan=user.ma_tai_khoan,
                ly_do_dieu_chinh=reason or None,
            )
            db.add(new_row)
            all_details.append(new_row)

    db.flush()

    total = Decimal("0")
    for tc in tc_map.values():
        row = next(
            (d for d in all_details if d.ma_tieu_chi == tc.ma_tieu_chi and d.loai_nguon_diem == "TU_CHAM"),
            None,
        )
        sk = sum(
            (d.diem_duoc_xac_nhan or d.diem_tu_danh_gia or Decimal("0"))
            for d in all_details
            if d.ma_tieu_chi == tc.ma_tieu_chi and d.loai_nguon_diem == "SU_KIEN"
        )
        if row and row.diem_duoc_xac_nhan is not None:
            total += min(tc.diem_toi_da, max(Decimal("0"), row.diem_duoc_xac_nhan))
        else:
            total += min(tc.diem_toi_da, max(Decimal("0"), (row.diem_tu_danh_gia if (row and row.diem_tu_danh_gia is not None) else Decimal("0")) + sk))

    total = min(Decimal("100"), total)
    drl.tong_diem = total
    drl.xep_loai = _compute_rank(total)

    action = "DOAN_FINALIZE" if payload.finalize else payload.action.upper()
    if action not in ("SAVE", "LCD_APPROVE", "REQUEST_SUPPLEMENT", "DOAN_FINALIZE"):
        raise HTTPException(status_code=400, detail="Hành động xét duyệt không hợp lệ")

    if action == "DOAN_FINALIZE" and ctx["vai_tro"] != "ADMIN_DOAN":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Chỉ Ban Chấp hành Đoàn Học viện mới có quyền chốt chính thức ĐRL. BCH LCĐ vui lòng duyệt hết lớp rồi chuyển lên Đoàn Học viện.",
        )

    if action == "REQUEST_SUPPLEMENT":
        fb = (payload.ly_do_phan_hoi or "").strip()
        if not fb:
            raise HTTPException(status_code=400, detail="Bắt buộc nhập lý do yêu cầu sinh viên bổ sung")
        drl.trang_thai = "YEU_CAU_BO_SUNG"
        drl.ly_do_phan_hoi = fb
        if sv.ma_tai_khoan:
            db.add(
                ThongBao(
                    ma_nguoi_nhan=sv.ma_tai_khoan,
                    tieu_de=f"Yêu cầu bổ sung phiếu ĐRL {ky.ten}",
                    noi_dung=f"Phản hồi từ BCH: {fb}",
                    loai="DIEM_REN_LUYEN",
                )
            )
    elif action == "LCD_APPROVE":
        drl.trang_thai = "LCD_DA_DUYET"
        drl.ly_do_phan_hoi = None
        drl.ma_nguoi_xac_nhan = user.ma_tai_khoan
    elif action == "DOAN_FINALIZE":
        drl.trang_thai = "DA_CHOT"
        drl.ly_do_phan_hoi = None
        drl.ma_nguoi_xac_nhan = user.ma_tai_khoan
        drl.thoi_diem_xac_nhan = datetime.now()
        if sv.ma_tai_khoan:
            db.add(
                ThongBao(
                    ma_nguoi_nhan=sv.ma_tai_khoan,
                    tieu_de=f"Đã chốt Điểm rèn luyện chính thức {ky.ten}",
                    noi_dung=f"Điểm rèn luyện chính thức của bạn là {float(total):g} điểm — Xếp loại: {drl.xep_loai}.",
                    loai="DIEM_REN_LUYEN",
                )
            )
        db.add(
            AuditLog(
                ma_nguoi_thuc_hien=user.ma_tai_khoan,
                hanh_dong="CHOT_DRL",
                doi_tuong="diem_ren_luyen",
                ma_doi_tuong=str(drl.ma_bang_diem),
                chi_tiet=f"Chốt ĐRL SV {sv.mssv} ({ky.ten}): {float(total):g}đ ({drl.xep_loai})",
            )
        )

    db.commit()
    return get_student_score_for_review(student_id, ky.ma_ky_ren_luyen, user, db)


@router.post("/manage/classes/{chi_doan_id}/submit-to-doan")
def submit_class_to_doan(
    chi_doan_id: int,
    ma_ky_ren_luyen: int | None = Query(default=None),
    user: TaiKhoan = Depends(require_roles("BCH_LCD")),
    db: Session = Depends(get_db),
):
    ctx = get_user_context(db, user)
    if chi_doan_id not in (ctx["ma_chi_doan_list"] or []):
        raise HTTPException(status_code=403, detail="Bạn không quản lý Chi đoàn này")

    cd = db.query(ChiDoan).filter(ChiDoan.ma_chi_doan == chi_doan_id).first()
    if not cd:
        raise HTTPException(status_code=404, detail="Không tìm thấy Chi đoàn")

    ky = _resolve_ky(db, ma_ky_ren_luyen)
    students = db.query(SinhVien).filter(SinhVien.ma_chi_doan == chi_doan_id).all()
    if not students:
        raise HTTPException(status_code=400, detail="Chi đoàn chưa có sinh viên nào")

    sv_ids = [s.ma_sinh_vien for s in students]
    drls = (
        db.query(DiemRenLuyen)
        .filter(DiemRenLuyen.ma_ky_ren_luyen == ky.ma_ky_ren_luyen, DiemRenLuyen.ma_sinh_vien.in_(sv_ids))
        .all()
    )
    drl_map = {d.ma_sinh_vien: d for d in drls}

    unapproved = [
        s.mssv
        for s in students
        if s.ma_sinh_vien not in drl_map
        or drl_map[s.ma_sinh_vien].trang_thai not in ("LCD_DA_DUYET", "CHO_DOAN_DUYET", "DA_CHOT")
    ]
    if unapproved:
        raise HTTPException(
            status_code=400,
            detail=f"Chưa thể chuyển lên Đoàn Học viện: còn {len(unapproved)} sinh viên trong lớp {cd.ten} chưa được BCH LCĐ duyệt ({', '.join(unapproved[:5])})",
        )

    moved = 0
    for d in drls:
        if d.trang_thai == "LCD_DA_DUYET":
            d.trang_thai = "CHO_DOAN_DUYET"
            moved += 1

    db.add(
        AuditLog(
            ma_nguoi_thuc_hien=user.ma_tai_khoan,
            hanh_dong="CHUYEN_DRL_LEN_DOAN",
            doi_tuong="chi_doan",
            ma_doi_tuong=str(chi_doan_id),
            chi_tiet=f"Chuyển danh sách ĐRL lớp {cd.ten} ({moved} SV, {ky.ten}) lên BCH Đoàn Học viện duyệt",
        )
    )
    db.commit()
    return {
        "message": f"Đã chuyển danh sách ĐRL cả lớp {cd.ten} ({moved} sinh viên) lên Ban Chấp hành Đoàn Học viện xét duyệt và chốt!",
        "moved_count": moved,
    }


@router.post("/manage/classes/{chi_doan_id}/finalize-class")
def finalize_class_scores(
    chi_doan_id: int,
    ma_ky_ren_luyen: int | None = Query(default=None),
    user: TaiKhoan = Depends(require_roles("ADMIN_DOAN")),
    db: Session = Depends(get_db),
):
    cd = db.query(ChiDoan).filter(ChiDoan.ma_chi_doan == chi_doan_id).first()
    if not cd:
        raise HTTPException(status_code=404, detail="Không tìm thấy Chi đoàn")

    ky = _resolve_ky(db, ma_ky_ren_luyen)
    students = db.query(SinhVien).filter(SinhVien.ma_chi_doan == chi_doan_id).all()
    sv_map = {s.ma_sinh_vien: s for s in students}
    if not sv_map:
        raise HTTPException(status_code=400, detail="Chi đoàn chưa có sinh viên nào")

    drls = (
        db.query(DiemRenLuyen)
        .filter(
            DiemRenLuyen.ma_ky_ren_luyen == ky.ma_ky_ren_luyen,
            DiemRenLuyen.ma_sinh_vien.in_(list(sv_map.keys())),
            DiemRenLuyen.trang_thai == "CHO_DOAN_DUYET",
        )
        .all()
    )
    if not drls:
        raise HTTPException(status_code=400, detail="Không có hồ sơ nào của lớp này đang ở trạng thái Chờ Đoàn duyệt")

    now = datetime.now()
    for d in drls:
        d.trang_thai = "DA_CHOT"
        d.ma_nguoi_xac_nhan = user.ma_tai_khoan
        d.thoi_diem_xac_nhan = now
        sv = sv_map.get(d.ma_sinh_vien)
        if sv and sv.ma_tai_khoan:
            db.add(
                ThongBao(
                    ma_nguoi_nhan=sv.ma_tai_khoan,
                    tieu_de=f"Đã chốt Điểm rèn luyện chính thức {ky.ten}",
                    noi_dung=f"BCH Đoàn Học viện đã chốt kết quả ĐRL lớp {cd.ten}: {float(d.tong_diem):g} điểm — Xếp loại: {d.xep_loai}.",
                    loai="DIEM_REN_LUYEN",
                )
            )

    db.add(
        AuditLog(
            ma_nguoi_thuc_hien=user.ma_tai_khoan,
            hanh_dong="CHOT_DRL_LOP",
            doi_tuong="chi_doan",
            ma_doi_tuong=str(chi_doan_id),
            chi_tiet=f"BCH Đoàn Học viện chốt ĐRL chính thức cho lớp {cd.ten} ({len(drls)} SV, {ky.ten})",
        )
    )
    db.commit()
    return {
        "message": f"Đã chốt & khóa ĐRL chính thức cho cả lớp {cd.ten} ({len(drls)} sinh viên)!",
        "finalized_count": len(drls),
    }
