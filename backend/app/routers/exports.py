import csv
import io

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_user_context, require_roles
from app.models.models import (
    BanChuyenMon,
    CauLacBo,
    ChiDoan,
    DangKy,
    DiemDanh,
    DiemRenLuyen,
    HoatDong,
    KyRenLuyen,
    SinhVien,
    TaiKhoan,
    ThanhVienCLB,
)

router = APIRouter(prefix="/api/exports", tags=["exports"])


def _csv_response(rows: list[list[object]], headers: list[str], filename: str) -> StreamingResponse:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(headers)
    for row in rows:
        writer.writerow(["" if v is None else v for v in row])
    # UTF-8 with BOM so Microsoft Excel displays Vietnamese diacritics cleanly
    payload = ("\ufeff" + buf.getvalue()).encode("utf-8")
    return StreamingResponse(
        io.BytesIO(payload),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/club-members")
def export_club_members(
    user: TaiKhoan = Depends(require_roles("BCN_CLB")),
    db: Session = Depends(get_db),
):
    ctx = get_user_context(db, user)
    ma_clb = ctx.get("ma_clb")
    if not ma_clb:
        raise HTTPException(status_code=403, detail="Tài khoản không thuộc Ban Chủ nhiệm CLB nào")

    clb = db.query(CauLacBo).filter(CauLacBo.ma_clb == ma_clb).first()
    cd_map = {c.ma_chi_doan: c.ten for c in db.query(ChiDoan).all()}
    ban_map = {b.ma_ban: b.ten_ban for b in db.query(BanChuyenMon).filter(BanChuyenMon.ma_clb == ma_clb).all()}

    rows = (
        db.query(ThanhVienCLB, SinhVien)
        .join(SinhVien, ThanhVienCLB.ma_sinh_vien == SinhVien.ma_sinh_vien)
        .filter(ThanhVienCLB.ma_clb == ma_clb)
        .order_by(ThanhVienCLB.trang_thai.asc(), SinhVien.mssv.asc())
        .all()
    )

    data = [
        [
            idx,
            sv.mssv,
            sv.ho_ten,
            cd_map.get(sv.ma_chi_doan, "") if sv.ma_chi_doan else "",
            ban_map.get(tv.ma_ban, "") if tv.ma_ban else "",
            tv.chuc_vu or "Thành viên",
            tv.trang_thai,
            tv.ngay_tham_gia.strftime("%d/%m/%Y") if tv.ngay_tham_gia else "",
        ]
        for idx, (tv, sv) in enumerate(rows, start=1)
    ]
    slug = (clb.ma_clb if clb else ma_clb)
    return _csv_response(
        data,
        ["STT", "MSSV", "Họ và tên", "Chi đoàn", "Ban chuyên môn", "Chức vụ", "Trạng thái", "Ngày tham gia"],
        f"thanh_vien_clb_{slug}.csv",
    )


@router.get("/event-attendance/{event_id}")
def export_event_attendance(
    event_id: int,
    user: TaiKhoan = Depends(require_roles("BCN_CLB", "BCH_LCD", "ADMIN_DOAN")),
    db: Session = Depends(get_db),
):
    ev = db.query(HoatDong).filter(HoatDong.ma_hoat_dong == event_id).first()
    if not ev:
        raise HTTPException(status_code=404, detail="Không tìm thấy sự kiện")

    ctx = get_user_context(db, user)
    role = ctx["vai_tro"]
    if role == "BCN_CLB" and ev.ma_clb != ctx.get("ma_clb"):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Không có quyền xuất dữ liệu sự kiện của CLB khác")
    if role == "BCH_LCD" and ev.ma_chi_doan not in (ctx.get("ma_chi_doan_list") or []):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Không có quyền xuất dữ liệu sự kiện ngoài Chi đoàn phụ trách")

    cd_map = {c.ma_chi_doan: c.ten for c in db.query(ChiDoan).all()}
    rows = (
        db.query(DangKy, SinhVien, DiemDanh)
        .join(SinhVien, DangKy.ma_sinh_vien == SinhVien.ma_sinh_vien)
        .outerjoin(DiemDanh, DiemDanh.ma_dang_ky == DangKy.ma_dang_ky)
        .filter(DangKy.ma_hoat_dong == event_id, DangKy.trang_thai == "DA_DANG_KY")
        .order_by(SinhVien.mssv.asc())
        .all()
    )

    data = [
        [
            idx,
            sv.mssv,
            sv.ho_ten,
            cd_map.get(sv.ma_chi_doan, "") if sv.ma_chi_doan else "",
            "Đã điểm danh" if (dd and dd.trang_thai == "HOP_LE") else "Chưa điểm danh",
            dd.phuong_thuc if dd else "",
            dd.thoi_diem_diem_danh.strftime("%d/%m/%Y %H:%M:%S") if (dd and dd.thoi_diem_diem_danh) else "",
            reg.ma_qr or "",
        ]
        for idx, (reg, sv, dd) in enumerate(rows, start=1)
    ]
    return _csv_response(
        data,
        ["STT", "MSSV", "Họ và tên", "Chi đoàn", "Trạng thái điểm danh", "Phương thức", "Thời điểm điểm danh", "Mã QR"],
        f"diem_danh_su_kien_{event_id}.csv",
    )


@router.get("/training-scores")
def export_training_scores(
    ma_ky_ren_luyen: int | None = Query(default=None),
    ma_chi_doan: int | None = Query(default=None),
    user: TaiKhoan = Depends(require_roles("BCH_LCD", "ADMIN_DOAN")),
    db: Session = Depends(get_db),
):
    ctx = get_user_context(db, user)
    ky = (
        db.query(KyRenLuyen).filter(KyRenLuyen.ma_ky_ren_luyen == ma_ky_ren_luyen).first()
        if ma_ky_ren_luyen
        else db.query(KyRenLuyen).filter(KyRenLuyen.trang_thai == "MO").order_by(KyRenLuyen.ma_ky_ren_luyen.desc()).first()
    )
    if not ky:
        ky = db.query(KyRenLuyen).order_by(KyRenLuyen.ma_ky_ren_luyen.desc()).first()
    if not ky:
        raise HTTPException(status_code=404, detail="Chưa có kỳ rèn luyện nào")

    q_sv = db.query(SinhVien)
    if ctx["vai_tro"] == "BCH_LCD":
        allowed = ctx.get("ma_chi_doan_list") or [-1]
        if ma_chi_doan and ma_chi_doan not in allowed:
            raise HTTPException(status_code=403, detail="Bạn không có quyền xuất dữ liệu Chi đoàn này")
        q_sv = q_sv.filter(SinhVien.ma_chi_doan.in_([ma_chi_doan] if ma_chi_doan else allowed))
    elif ma_chi_doan:
        q_sv = q_sv.filter(SinhVien.ma_chi_doan == ma_chi_doan)

    students = q_sv.order_by(SinhVien.ma_chi_doan.asc(), SinhVien.mssv.asc()).all()
    cd_map = {c.ma_chi_doan: c.ten for c in db.query(ChiDoan).all()}
    drl_map = {
        d.ma_sinh_vien: d
        for d in db.query(DiemRenLuyen).filter(DiemRenLuyen.ma_ky_ren_luyen == ky.ma_ky_ren_luyen).all()
    }

    data = []
    for idx, sv in enumerate(students, start=1):
        d = drl_map.get(sv.ma_sinh_vien)
        data.append(
            [
                idx,
                sv.mssv,
                sv.ho_ten,
                cd_map.get(sv.ma_chi_doan, "") if sv.ma_chi_doan else "",
                ky.ten,
                float(d.tong_diem) if (d and d.tong_diem is not None) else 0,
                d.xep_loai if d else "Chưa đánh giá",
                d.trang_thai if d else "CHUA_NOP",
            ]
        )

    suffix = f"cd{ma_chi_doan}" if ma_chi_doan else "toan_truong"
    return _csv_response(
        data,
        ["STT", "MSSV", "Họ và tên", "Chi đoàn", "Kỳ rèn luyện", "Tổng điểm", "Xếp loại", "Trạng thái"],
        f"diem_ren_luyen_ky{ky.ma_ky_ren_luyen}_{suffix}.csv",
    )
