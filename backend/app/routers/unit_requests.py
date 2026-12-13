from datetime import date, datetime

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_current_user, get_user_context, require_roles
from app.models.models import (
    AuditLog,
    CauLacBo,
    ChiDoan,
    SinhVien,
    TaiKhoan,
    ThanhVienCLB,
    ThongBao,
    VaiTro,
    YeuCauDonVi,
)

router = APIRouter(prefix="/api/unit-requests", tags=["unit-requests"])


class UnitRequestCreate(BaseModel):
    loai_yeu_cau: str  # THANH_LAP_CLB | TAM_DUNG | MO_LAI | GIAI_THE
    loai_don_vi: str = "CLB"  # CLB | CHI_DOAN
    ma_don_vi: int | None = None
    ten_don_vi_de_xuat: str | None = None
    loai_hinh: str | None = "HOC_THUAT"
    mo_ta: str | None = None
    ly_do: str = Field(..., min_length=5, max_length=1500)
    duong_dan_ho_so: str | None = None


class UnitRequestReview(BaseModel):
    action: str  # APPROVE | REJECT
    ly_do_tu_choi: str | None = None


class DirectUnitStatusRequest(BaseModel):
    loai_don_vi: str  # CLB | CHI_DOAN
    ma_don_vi: int
    trang_thai: str  # HOAT_DONG | TAM_DUNG | GIAI_THE
    ly_do: str = Field(..., min_length=3, max_length=1000)


def _notify_doan(db: Session, title: str, content: str) -> None:
    doan_role = db.query(VaiTro).filter(VaiTro.ten_vai_tro == "ADMIN_DOAN").first()
    if not doan_role:
        return
    for adm in db.query(TaiKhoan).filter(TaiKhoan.ma_vai_tro == doan_role.ma_vai_tro, TaiKhoan.trang_thai == "HOAT_DONG").all():
        db.add(ThongBao(ma_nguoi_nhan=adm.ma_tai_khoan, tieu_de=title, noi_dung=content, loai="HE_THONG"))


def _apply_unit_status(
    db: Session,
    *,
    loai_don_vi: str,
    unit_id: int,
    new_status: str,
    actor: TaiKhoan,
    reason: str,
) -> str:
    if new_status not in ("HOAT_DONG", "TAM_DUNG", "GIAI_THE"):
        raise HTTPException(status_code=400, detail="Trạng thái đơn vị phải là HOAT_DONG, TAM_DUNG hoặc GIAI_THE")

    if loai_don_vi == "CLB":
        clb = db.query(CauLacBo).filter(CauLacBo.ma_clb == unit_id).first()
        if not clb:
            raise HTTPException(status_code=404, detail="Không tìm thấy Câu lạc bộ")
        old_st = clb.trang_thai
        clb.trang_thai = new_status

        # Nếu giải thể CLB: giữ nguyên toàn bộ lịch sử dữ liệu, thu hồi quyền BCN_CLB của chủ nhiệm nếu không quản lý CLB nào khác
        if new_status == "GIAI_THE":
            bcn_role = db.query(VaiTro).filter(VaiTro.ten_vai_tro == "BCN_CLB").first()
            sv_role = db.query(VaiTro).filter(VaiTro.ten_vai_tro == "SINH_VIEN").first()
            if bcn_role and sv_role:
                chairs = (
                    db.query(ThanhVienCLB, SinhVien, TaiKhoan)
                    .join(SinhVien, ThanhVienCLB.ma_sinh_vien == SinhVien.ma_sinh_vien)
                    .join(TaiKhoan, SinhVien.ma_tai_khoan == TaiKhoan.ma_tai_khoan)
                    .filter(ThanhVienCLB.ma_clb == clb.ma_clb, TaiKhoan.ma_vai_tro == bcn_role.ma_vai_tro)
                    .all()
                )
                for _tv, sv, acc in chairs:
                    other_active = (
                        db.query(ThanhVienCLB)
                        .join(CauLacBo, ThanhVienCLB.ma_clb == CauLacBo.ma_clb)
                        .filter(
                            ThanhVienCLB.ma_sinh_vien == sv.ma_sinh_vien,
                            ThanhVienCLB.ma_clb != clb.ma_clb,
                            ThanhVienCLB.trang_thai == "DANG_HOAT_DONG",
                            CauLacBo.trang_thai == "HOAT_DONG",
                        )
                        .first()
                    )
                    if not other_active:
                        acc.ma_vai_tro = sv_role.ma_vai_tro

        db.add(
            AuditLog(
                ma_nguoi_thuc_hien=actor.ma_tai_khoan,
                hanh_dong=f"CAP_NHAT_TRANG_THAI_CLB_{new_status}",
                doi_tuong="cau_lac_bo",
                ma_doi_tuong=str(clb.ma_clb),
                chi_tiet=f"Đổi trạng thái CLB '{clb.ten}' từ {old_st} -> {new_status}. Lý do: {reason}",
            )
        )
        return f"Đã chuyển trạng thái CLB '{clb.ten}' sang {new_status} (giữ nguyên toàn bộ lịch sử dữ liệu)."

    if loai_don_vi == "CHI_DOAN":
        cd = db.query(ChiDoan).filter(ChiDoan.ma_chi_doan == unit_id).first()
        if not cd:
            raise HTTPException(status_code=404, detail="Không tìm thấy Liên Chi đoàn")
        old_st = cd.trang_thai
        cd.trang_thai = new_status
        db.add(
            AuditLog(
                ma_nguoi_thuc_hien=actor.ma_tai_khoan,
                hanh_dong=f"CAP_NHAT_TRANG_THAI_LCD_{new_status}",
                doi_tuong="chi_doan",
                ma_doi_tuong=str(cd.ma_chi_doan),
                chi_tiet=f"Đổi trạng thái '{cd.ten}' từ {old_st} -> {new_status}. Lý do: {reason}",
            )
        )
        return f"Đã chuyển trạng thái '{cd.ten}' sang {new_status} (giữ nguyên toàn bộ lịch sử dữ liệu)."

    raise HTTPException(status_code=400, detail="Loại đơn vị phải là CLB hoặc CHI_DOAN")


def _serialize(r: YeuCauDonVi, clb_map: dict[int, str], cd_map: dict[int, str], acc_map: dict[int, str]) -> dict:
    ten_dv = (
        r.ten_don_vi_de_xuat
        if r.loai_yeu_cau == "THANH_LAP_CLB"
        else (
            clb_map.get(r.ma_clb, f"CLB #{r.ma_clb}")
            if r.loai_don_vi == "CLB" and r.ma_clb
            else (cd_map.get(r.ma_chi_doan, f"LCĐ #{r.ma_chi_doan}") if r.ma_chi_doan else "")
        )
    )
    return {
        "ma_yeu_cau": r.ma_yeu_cau,
        "loai_yeu_cau": r.loai_yeu_cau,
        "loai_don_vi": r.loai_don_vi,
        "ma_clb": r.ma_clb,
        "ma_chi_doan": r.ma_chi_doan,
        "ten_don_vi": ten_dv,
        "loai_hinh": r.loai_hinh,
        "mo_ta": r.mo_ta,
        "ly_do": r.ly_do,
        "duong_dan_ho_so": r.duong_dan_ho_so,
        "nguoi_gui": acc_map.get(r.ma_nguoi_gui, f"#{r.ma_nguoi_gui}"),
        "trang_thai": r.trang_thai,
        "ly_do_tu_choi": r.ly_do_tu_choi,
        "thoi_diem_gui": r.thoi_diem_gui,
        "thoi_diem_xu_ly": r.thoi_diem_xu_ly,
    }


def _maps(db: Session):
    clb_map = {c.ma_clb: c.ten for c in db.query(CauLacBo).all()}
    cd_map = {c.ma_chi_doan: c.ten for c in db.query(ChiDoan).all()}
    sv_by_acc = {s.ma_tai_khoan: s for s in db.query(SinhVien).all() if s.ma_tai_khoan}
    acc_map = {
        a.ma_tai_khoan: (f"{sv_by_acc[a.ma_tai_khoan].ho_ten} ({sv_by_acc[a.ma_tai_khoan].mssv})" if a.ma_tai_khoan in sv_by_acc else a.ten_dang_nhap)
        for a in db.query(TaiKhoan).all()
    }
    return clb_map, cd_map, acc_map


@router.get("/me")
def list_my_unit_requests(user: TaiKhoan = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = (
        db.query(YeuCauDonVi)
        .filter(YeuCauDonVi.ma_nguoi_gui == user.ma_tai_khoan)
        .order_by(YeuCauDonVi.thoi_diem_gui.desc())
        .all()
    )
    clb_map, cd_map, acc_map = _maps(db)
    return [_serialize(r, clb_map, cd_map, acc_map) for r in rows]


@router.post("", status_code=status.HTTP_201_CREATED)
def create_unit_request(
    payload: UnitRequestCreate,
    user: TaiKhoan = Depends(require_roles("SINH_VIEN", "BCN_CLB", "BCH_LCD", "ADMIN_DOAN")),
    db: Session = Depends(get_db),
):
    ctx = get_user_context(db, user)
    role = ctx["vai_tro"]
    loai_yc = payload.loai_yeu_cau.upper()
    loai_dv = payload.loai_don_vi.upper()

    if loai_yc not in ("THANH_LAP_CLB", "TAM_DUNG", "MO_LAI", "GIAI_THE"):
        raise HTTPException(status_code=400, detail="Loại yêu cầu không hợp lệ")

    ma_clb = None
    ma_cd = None
    ten_de_xuat = None

    if loai_yc == "THANH_LAP_CLB":
        ten_de_xuat = (payload.ten_don_vi_de_xuat or "").strip()
        if len(ten_de_xuat) < 3:
            raise HTTPException(status_code=400, detail="Tên CLB đề xuất phải tối thiểu 3 ký tự")
        loai_dv = "CLB"
        label = f"thành lập CLB '{ten_de_xuat}'"
    else:
        if loai_dv == "CLB":
            target_id = payload.ma_don_vi or ctx.get("ma_clb")
            if not target_id:
                raise HTTPException(status_code=400, detail="Thiếu mã Câu lạc bộ")
            if role == "BCN_CLB" and target_id != ctx.get("ma_clb"):
                raise HTTPException(status_code=403, detail="Bạn chỉ được gửi yêu cầu cho CLB mình quản lý")
            if role == "SINH_VIEN":
                raise HTTPException(status_code=403, detail="Chỉ Ban Chủ nhiệm CLB mới được đề nghị tạm dừng/giải thể CLB")
            clb = db.query(CauLacBo).filter(CauLacBo.ma_clb == target_id).first()
            if not clb:
                raise HTTPException(status_code=404, detail="Không tìm thấy CLB")
            ma_clb = clb.ma_clb
            label = f"{loai_yc} CLB '{clb.ten}'"
        else:
            cd_ids = ctx.get("ma_chi_doan_list") or []
            target_id = payload.ma_don_vi or (cd_ids[0] if cd_ids else None)
            if not target_id:
                raise HTTPException(status_code=400, detail="Thiếu mã Liên Chi đoàn")
            if role == "BCH_LCD" and target_id not in cd_ids:
                raise HTTPException(status_code=403, detail="Bạn chỉ được gửi yêu cầu cho Liên Chi đoàn mình phụ trách")
            if role == "SINH_VIEN":
                raise HTTPException(status_code=403, detail="Chỉ BCH Liên Chi đoàn mới có quyền gửi đề nghị này")
            cd = db.query(ChiDoan).filter(ChiDoan.ma_chi_doan == target_id).first()
            if not cd:
                raise HTTPException(status_code=404, detail="Không tìm thấy Liên Chi đoàn")
            ma_cd = cd.ma_chi_doan
            label = f"{loai_yc} '{cd.ten}'"

    req = YeuCauDonVi(
        loai_yeu_cau=loai_yc,
        loai_don_vi=loai_dv,
        ma_clb=ma_clb,
        ma_chi_doan=ma_cd,
        ten_don_vi_de_xuat=ten_de_xuat,
        loai_hinh=payload.loai_hinh,
        mo_ta=(payload.mo_ta or "").strip() or None,
        ly_do=payload.ly_do.strip(),
        duong_dan_ho_so=(payload.duong_dan_ho_so or "").strip() or None,
        ma_nguoi_gui=user.ma_tai_khoan,
        trang_thai="CHO_DUYET",
    )
    db.add(req)
    db.flush()

    _notify_doan(
        db,
        f"Hồ sơ mới: Đề nghị {label}",
        f"Tài khoản {user.ten_dang_nhap} vừa gửi hồ sơ đề nghị {label}. Vui lòng xét duyệt tại mục Quản trị Hệ thống → CLB & Liên Chi đoàn.",
    )
    db.add(
        AuditLog(
            ma_nguoi_thuc_hien=user.ma_tai_khoan,
            hanh_dong=f"GUI_HO_SO_{loai_yc}",
            doi_tuong="yeu_cau_don_vi",
            ma_doi_tuong=str(req.ma_yeu_cau),
            chi_tiet=f"Gửi đề nghị {label}. Lý do: {payload.ly_do.strip()}",
        )
    )
    db.commit()
    return {"message": f"Đã gửi hồ sơ đề nghị {label} tới BCH Đoàn Học viện chờ xét duyệt!", "ma_yeu_cau": req.ma_yeu_cau}


@router.get("/manage")
def list_unit_requests_for_doan(
    user: TaiKhoan = Depends(require_roles("ADMIN_DOAN")),
    db: Session = Depends(get_db),
):
    rows = db.query(YeuCauDonVi).order_by(YeuCauDonVi.thoi_diem_gui.desc()).all()
    clb_map, cd_map, acc_map = _maps(db)
    return [_serialize(r, clb_map, cd_map, acc_map) for r in rows]


@router.post("/{req_id}/review")
def review_unit_request(
    req_id: int,
    payload: UnitRequestReview,
    user: TaiKhoan = Depends(require_roles("ADMIN_DOAN")),
    db: Session = Depends(get_db),
):
    req = db.query(YeuCauDonVi).filter(YeuCauDonVi.ma_yeu_cau == req_id).first()
    if not req:
        raise HTTPException(status_code=404, detail="Không tìm thấy hồ sơ yêu cầu")
    if req.trang_thai != "CHO_DUYET":
        raise HTTPException(status_code=400, detail="Hồ sơ này đã được xử lý trước đó")

    action = payload.action.upper()
    if action not in ("APPROVE", "REJECT"):
        raise HTTPException(status_code=400, detail="Hành động phải là APPROVE hoặc REJECT")

    req.ma_nguoi_duyet = user.ma_tai_khoan
    req.thoi_diem_xu_ly = datetime.now()

    if action == "REJECT":
        reason = (payload.ly_do_tu_choi or "").strip()
        if not reason:
            raise HTTPException(status_code=400, detail="Bắt buộc nhập lý do khi từ chối hồ sơ")
        req.trang_thai = "TU_CHOI"
        req.ly_do_tu_choi = reason
        db.add(
            ThongBao(
                ma_nguoi_nhan=req.ma_nguoi_gui,
                tieu_de="Hồ sơ Thành lập / Trạng thái đơn vị bị từ chối",
                noi_dung=f"Lý do từ chối: {reason}",
                loai="HE_THONG",
            )
        )
        db.add(
            AuditLog(
                ma_nguoi_thuc_hien=user.ma_tai_khoan,
                hanh_dong="TU_CHOI_HO_SO_DON_VI",
                doi_tuong="yeu_cau_don_vi",
                ma_doi_tuong=str(req.ma_yeu_cau),
                chi_tiet=f"Từ chối hồ sơ #{req.ma_yeu_cau} ({req.loai_yeu_cau}). Lý do: {reason}",
            )
        )
        db.commit()
        return {"message": "Đã từ chối hồ sơ yêu cầu.", "trang_thai": "TU_CHOI"}

    # APPROVE
    if req.loai_yeu_cau == "THANH_LAP_CLB":
        clb = CauLacBo(
            ten=(req.ten_don_vi_de_xuat or "CLB Mới").strip(),
            loai_hinh=req.loai_hinh or "HOC_THUAT",
            mo_ta=req.mo_ta,
            ma_chu_nhiem=req.ma_nguoi_gui,
            trang_thai="HOAT_DONG",
        )
        db.add(clb)
        db.flush()
        req.ma_clb = clb.ma_clb

        # Gán người đề xuất làm Chủ nhiệm CLB nếu có hồ sơ Sinh viên
        proposer = db.query(TaiKhoan).filter(TaiKhoan.ma_tai_khoan == req.ma_nguoi_gui).first()
        proposer_sv = db.query(SinhVien).filter(SinhVien.ma_tai_khoan == req.ma_nguoi_gui).first()
        bcn_role = db.query(VaiTro).filter(VaiTro.ten_vai_tro == "BCN_CLB").first()
        doan_role = db.query(VaiTro).filter(VaiTro.ten_vai_tro == "ADMIN_DOAN").first()
        if proposer and proposer_sv and bcn_role:
            if not doan_role or proposer.ma_vai_tro != doan_role.ma_vai_tro:
                proposer.ma_vai_tro = bcn_role.ma_vai_tro
            db.add(
                ThanhVienCLB(
                    ma_sinh_vien=proposer_sv.ma_sinh_vien,
                    ma_clb=clb.ma_clb,
                    chuc_vu="Chủ nhiệm CLB",
                    trang_thai="DANG_HOAT_DONG",
                    ngay_tham_gia=date.today(),
                )
            )
        db.add(
            AuditLog(
                ma_nguoi_thuc_hien=user.ma_tai_khoan,
                hanh_dong="PHE_DUYET_THANH_LAP_CLB",
                doi_tuong="cau_lac_bo",
                ma_doi_tuong=str(clb.ma_clb),
                chi_tiet=f"Phê duyệt thành lập CLB '{clb.ten}' từ hồ sơ #{req.ma_yeu_cau}",
            )
        )
        msg = f"Đã phê duyệt thành lập CLB '{clb.ten}' thành công!"
    else:
        target_status = {"TAM_DUNG": "TAM_DUNG", "MO_LAI": "HOAT_DONG", "GIAI_THE": "GIAI_THE"}[req.loai_yeu_cau]
        unit_id = req.ma_clb if req.loai_don_vi == "CLB" else req.ma_chi_doan
        assert unit_id is not None
        msg = _apply_unit_status(
            db,
            loai_don_vi=req.loai_don_vi,
            unit_id=unit_id,
            new_status=target_status,
            actor=user,
            reason=req.ly_do,
        )

    req.trang_thai = "DA_DUYET"
    req.ly_do_tu_choi = None
    db.add(
        ThongBao(
            ma_nguoi_nhan=req.ma_nguoi_gui,
            tieu_de="Hồ sơ đơn vị đã được BCH Đoàn Học viện phê duyệt",
            noi_dung=msg,
            loai="HE_THONG",
        )
    )
    db.commit()
    return {"message": msg, "trang_thai": "DA_DUYET"}


@router.put("/direct-status")
def direct_update_unit_status(
    payload: DirectUnitStatusRequest,
    user: TaiKhoan = Depends(require_roles("ADMIN_DOAN")),
    db: Session = Depends(get_db),
):
    msg = _apply_unit_status(
        db,
        loai_don_vi=payload.loai_don_vi.upper(),
        unit_id=payload.ma_don_vi,
        new_status=payload.trang_thai.upper(),
        actor=user,
        reason=payload.ly_do.strip(),
    )
    db.commit()
    return {"message": msg}
