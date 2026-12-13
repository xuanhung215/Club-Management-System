from datetime import date, datetime
from pathlib import Path
import uuid

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_user_context, require_roles
from app.utils.storage import save_file, validate_file_magic_bytes
from app.models.models import (
    AuditLog,
    HoatDong,
    KyRenLuyen,
    MinhChung,
    SinhVien,
    TaiKhoan,
    ThongBao,
    TieuChiRenLuyen,
)

router = APIRouter(prefix="/api/evidences", tags=["evidences"])

UPLOAD_EVIDENCE_DIR = Path(__file__).resolve().parents[2] / "uploads" / "evidences"
ALLOWED_EXTS = {".jpg", ".jpeg", ".png", ".pdf"}
MAX_SIZE_BYTES = 5 * 1024 * 1024  # 5MB


class EvidenceReviewRequest(BaseModel):
    action: str  # APPROVE | REJECT
    ly_do_tu_choi: str | None = None


def _serialize_evidence(
    mc: MinhChung,
    tc_map: dict[int, str],
    ky_map: dict[int, str],
    ev_map: dict[int, str],
) -> dict:
    return {
        "ma_minh_chung": mc.ma_minh_chung,
        "ma_sinh_vien": mc.ma_sinh_vien,
        "ma_hoat_dong": mc.ma_hoat_dong,
        "ten_hoat_dong": ev_map.get(mc.ma_hoat_dong) if mc.ma_hoat_dong else None,
        "ma_ky_ren_luyen": mc.ma_ky_ren_luyen,
        "ten_ky_ren_luyen": ky_map.get(mc.ma_ky_ren_luyen) if mc.ma_ky_ren_luyen else None,
        "ma_tieu_chi": mc.ma_tieu_chi,
        "ten_tieu_chi": tc_map.get(mc.ma_tieu_chi) if mc.ma_tieu_chi else None,
        "duong_dan_tap_tin": mc.duong_dan_tap_tin,
        "ten_tap_tin": mc.ten_tap_tin,
        "mo_ta": mc.mo_ta,
        "ngay_cap": mc.ngay_cap.isoformat() if mc.ngay_cap else None,
        "don_vi_cap": mc.don_vi_cap,
        "trang_thai": mc.trang_thai,
        "thoi_diem_nop": mc.thoi_diem_nop,
        "thoi_diem_xu_ly": mc.thoi_diem_xu_ly,
        "ly_do_tu_choi": mc.ly_do_tu_choi,
    }


@router.get("/me")
def list_my_evidences(
    ma_ky_ren_luyen: int | None = Query(default=None),
    ma_tieu_chi: int | None = Query(default=None),
    trang_thai: str | None = Query(default=None),
    user: TaiKhoan = Depends(require_roles("SINH_VIEN")),
    db: Session = Depends(get_db),
):
    sv = db.query(SinhVien).filter(SinhVien.ma_tai_khoan == user.ma_tai_khoan).first()
    if not sv:
        raise HTTPException(status_code=404, detail="Không tìm thấy hồ sơ sinh viên")

    q = db.query(MinhChung).filter(MinhChung.ma_sinh_vien == sv.ma_sinh_vien)
    if ma_ky_ren_luyen is not None:
        q = q.filter(MinhChung.ma_ky_ren_luyen == ma_ky_ren_luyen)
    if ma_tieu_chi is not None:
        q = q.filter(MinhChung.ma_tieu_chi == ma_tieu_chi)
    if trang_thai:
        q = q.filter(MinhChung.trang_thai == trang_thai)

    rows = q.order_by(MinhChung.thoi_diem_nop.desc()).all()
    tc_map = {t.ma_tieu_chi: f"Tiêu chí {t.thu_tu}: {t.ten}" for t in db.query(TieuChiRenLuyen).all()}
    ky_map = {k.ma_ky_ren_luyen: k.ten for k in db.query(KyRenLuyen).all()}
    ev_map = {e.ma_hoat_dong: e.ten for e in db.query(HoatDong).all()}

    return [_serialize_evidence(mc, tc_map, ky_map, ev_map) for mc in rows]


@router.post("", status_code=status.HTTP_201_CREATED)
async def upload_evidence(
    file: UploadFile = File(...),
    ma_ky_ren_luyen: int | None = Form(default=None),
    ma_tieu_chi: int | None = Form(default=None),
    mo_ta: str = Form(default=""),
    don_vi_cap: str = Form(default=""),
    ngay_cap: str = Form(default=""),
    ma_hoat_dong: int | None = Form(default=None),
    user: TaiKhoan = Depends(require_roles("SINH_VIEN")),
    db: Session = Depends(get_db),
):
    sv = db.query(SinhVien).filter(SinhVien.ma_tai_khoan == user.ma_tai_khoan).first()
    if not sv:
        raise HTTPException(status_code=404, detail="Không tìm thấy hồ sơ sinh viên")

    orig_name = file.filename or "minh_chung.pdf"
    ext = Path(orig_name).suffix.lower()
    if ext not in ALLOWED_EXTS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Chỉ chấp nhận tệp minh chứng định dạng JPG, PNG hoặc PDF",
        )

    content = await file.read()
    if len(content) == 0:
        raise HTTPException(status_code=400, detail="Tệp minh chứng trống")
    if len(content) > MAX_SIZE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Kích thước tệp minh chứng không được vượt quá 5MB",
        )
    if not validate_file_magic_bytes(content, ext):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Nội dung tệp minh chứng không khớp với định dạng JPG, PNG hoặc PDF hợp lệ",
        )

    ky_id = ma_ky_ren_luyen
    if ky_id is None:
        open_ky = db.query(KyRenLuyen).filter(KyRenLuyen.trang_thai == "MO").order_by(KyRenLuyen.ma_ky_ren_luyen.desc()).first()
        ky_id = open_ky.ma_ky_ren_luyen if open_ky else None

    parsed_date: date | None = None
    if ngay_cap and ngay_cap.strip():
        try:
            parsed_date = date.fromisoformat(ngay_cap.strip())
        except ValueError:
            raise HTTPException(status_code=400, detail="Định dạng ngày cấp không hợp lệ (YYYY-MM-DD)")

    safe_filename = f"sv{sv.ma_sinh_vien}_{uuid.uuid4().hex[:12]}{ext}"
    try:
        file_url = save_file(content, "evidences", safe_filename)
    except RuntimeError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc))

    mc = MinhChung(
        ma_sinh_vien=sv.ma_sinh_vien,
        ma_hoat_dong=ma_hoat_dong,
        ma_ky_ren_luyen=ky_id,
        ma_tieu_chi=ma_tieu_chi,
        duong_dan_tap_tin=file_url,
        ten_tap_tin=orig_name[:255],
        mo_ta=mo_ta.strip() or None,
        ngay_cap=parsed_date,
        don_vi_cap=don_vi_cap.strip() or None,
        trang_thai="CHO_DUYET",
    )
    db.add(mc)
    db.commit()
    db.refresh(mc)

    tc_map = {t.ma_tieu_chi: f"Tiêu chí {t.thu_tu}: {t.ten}" for t in db.query(TieuChiRenLuyen).all()}
    ky_map = {k.ma_ky_ren_luyen: k.ten for k in db.query(KyRenLuyen).all()}
    ev_map = {e.ma_hoat_dong: e.ten for e in db.query(HoatDong).all()}
    return _serialize_evidence(mc, tc_map, ky_map, ev_map)


@router.delete("/{evidence_id}")
def delete_my_evidence(
    evidence_id: int,
    user: TaiKhoan = Depends(require_roles("SINH_VIEN")),
    db: Session = Depends(get_db),
):
    sv = db.query(SinhVien).filter(SinhVien.ma_tai_khoan == user.ma_tai_khoan).first()
    if not sv:
        raise HTTPException(status_code=404, detail="Không tìm thấy hồ sơ sinh viên")

    mc = (
        db.query(MinhChung)
        .filter(MinhChung.ma_minh_chung == evidence_id, MinhChung.ma_sinh_vien == sv.ma_sinh_vien)
        .first()
    )
    if not mc:
        raise HTTPException(status_code=404, detail="Không tìm thấy minh chứng")
    if mc.trang_thai == "DA_DUYET":
        raise HTTPException(status_code=400, detail="Không thể xóa minh chứng đã được phê duyệt")

    db.delete(mc)
    db.commit()
    return {"message": "Đã xóa minh chứng thành công."}


@router.post("/{evidence_id}/review")
def review_evidence(
    evidence_id: int,
    payload: EvidenceReviewRequest,
    user: TaiKhoan = Depends(require_roles("BCH_LCD", "ADMIN_DOAN")),
    db: Session = Depends(get_db),
):
    mc = db.query(MinhChung).filter(MinhChung.ma_minh_chung == evidence_id).first()
    if not mc:
        raise HTTPException(status_code=404, detail="Không tìm thấy minh chứng")

    sv = db.query(SinhVien).filter(SinhVien.ma_sinh_vien == mc.ma_sinh_vien).first()
    ctx = get_user_context(db, user)
    if ctx["vai_tro"] == "BCH_LCD":
        if not sv or sv.ma_chi_doan not in (ctx["ma_chi_doan_list"] or []):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Bạn chỉ có quyền duyệt minh chứng của sinh viên thuộc Chi đoàn phụ trách",
            )

    action = payload.action.upper()
    if action not in ("APPROVE", "REJECT"):
        raise HTTPException(status_code=400, detail="Hành động không hợp lệ (APPROVE hoặc REJECT)")

    if action == "REJECT":
        reason = (payload.ly_do_tu_choi or "").strip()
        if not reason:
            raise HTTPException(status_code=400, detail="Bắt buộc nhập lý do khi từ chối minh chứng")
        mc.trang_thai = "TU_CHOI"
        mc.ly_do_tu_choi = reason
        tb_title = "Minh chứng điểm rèn luyện bị từ chối"
        tb_body = f"Tệp '{mc.ten_tap_tin or 'Minh chứng'}' bị từ chối. Lý do: {reason}"
    else:
        mc.trang_thai = "DA_DUYET"
        mc.ly_do_tu_choi = None
        tb_title = "Minh chứng điểm rèn luyện đã được duyệt"
        tb_body = f"Tệp '{mc.ten_tap_tin or 'Minh chứng'}' của bạn đã được phê duyệt."

    mc.ma_nguoi_xac_nhan = user.ma_tai_khoan
    mc.thoi_diem_xu_ly = datetime.now()

    if sv and sv.ma_tai_khoan:
        db.add(
            ThongBao(
                ma_nguoi_nhan=sv.ma_tai_khoan,
                tieu_de=tb_title,
                noi_dung=tb_body,
                loai="MINH_CHUNG",
            )
        )
    db.add(
        AuditLog(
            ma_nguoi_thuc_hien=user.ma_tai_khoan,
            hanh_dong=f"DUYET_MINH_CHUNG_{action}",
            doi_tuong="minh_chung",
            ma_doi_tuong=str(mc.ma_minh_chung),
            chi_tiet=f"{action} minh chứng #{mc.ma_minh_chung} của SV {sv.mssv if sv else mc.ma_sinh_vien}",
        )
    )
    db.commit()
    db.refresh(mc)
    return {"message": "Đã phê duyệt minh chứng." if action == "APPROVE" else "Đã từ chối minh chứng.", "trang_thai": mc.trang_thai}
