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
    YeuCauChucVu,
)

router = APIRouter(prefix="/api/role-requests", tags=["role-requests"])


class RoleRequestCreate(BaseModel):
    loai_don_vi: str  # CLB | CHI_DOAN
    ma_don_vi: int
    ma_tai_khoan_nhan: int | None = None  # Nếu SINH_VIEN tự yêu cầu xác nhận -> mặc định chính mình
    ly_do: str = Field(..., min_length=3, max_length=1000)
    duong_dan_minh_chung: str | None = None


class RoleRequestReview(BaseModel):
    action: str  # APPROVE | REJECT
    ly_do_tu_choi: str | None = None


class DirectHandoverRequest(BaseModel):
    loai_don_vi: str  # CLB | CHI_DOAN
    ma_don_vi: int
    ma_tai_khoan_nhan: int
    ly_do: str = Field(..., min_length=3, max_length=1000)


def _notify_doan_admins(db: Session, title: str, content: str) -> None:
    doan_role = db.query(VaiTro).filter(VaiTro.ten_vai_tro == "ADMIN_DOAN").first()
    if not doan_role:
        return
    admins = (
        db.query(TaiKhoan)
        .filter(TaiKhoan.ma_vai_tro == doan_role.ma_vai_tro, TaiKhoan.trang_thai == "HOAT_DONG")
        .all()
    )
    for adm in admins:
        db.add(ThongBao(ma_nguoi_nhan=adm.ma_tai_khoan, tieu_de=title, noi_dung=content, loai="HE_THONG"))


def execute_role_handover(
    db: Session,
    *,
    loai_don_vi: str,
    unit_id: int,
    target_account_id: int,
    actor_user: TaiKhoan,
    ly_do: str,
    proposer_id: int | None = None,
) -> str:
    """Thực thi bàn giao / xác nhận chức vụ cấp đại diện đơn vị (Chủ nhiệm CLB hoặc Bí thư LCĐ):
    - Nâng vai trò người nhận (`BCN_CLB` / `BCH_LCD`) và gắn đúng đơn vị.
    - Tự động thu hồi vai trò của người đại diện cũ về `SINH_VIEN` nếu không còn quản lý đơn vị nào khác.
    - Gửi thông báo & ghi AuditLog đầy đủ.
    """
    target_acc = db.query(TaiKhoan).filter(TaiKhoan.ma_tai_khoan == target_account_id).first()
    if not target_acc or target_acc.trang_thai != "HOAT_DONG":
        raise HTTPException(status_code=400, detail="Tài khoản người nhận không tồn tại hoặc đang bị khóa")

    sv_role = db.query(VaiTro).filter(VaiTro.ten_vai_tro == "SINH_VIEN").first()
    bcn_role = db.query(VaiTro).filter(VaiTro.ten_vai_tro == "BCN_CLB").first()
    lcd_role = db.query(VaiTro).filter(VaiTro.ten_vai_tro == "BCH_LCD").first()
    doan_role = db.query(VaiTro).filter(VaiTro.ten_vai_tro == "ADMIN_DOAN").first()
    if not (sv_role and bcn_role and lcd_role and doan_role):
        raise HTTPException(status_code=500, detail="Thiếu cấu hình vai trò hệ thống")

    target_sv = db.query(SinhVien).filter(SinhVien.ma_tai_khoan == target_acc.ma_tai_khoan).first()
    target_label = f"{target_sv.ho_ten} ({target_sv.mssv})" if target_sv else target_acc.ten_dang_nhap

    if loai_don_vi == "CLB":
        clb = db.query(CauLacBo).filter(CauLacBo.ma_clb == unit_id).first()
        if not clb:
            raise HTTPException(status_code=404, detail="Không tìm thấy Câu lạc bộ")
        if not target_sv:
            raise HTTPException(status_code=400, detail="Người nhận chức vụ Chủ nhiệm CLB bắt buộc phải có hồ sơ Sinh viên")

        # 1) Tìm & thu hồi quyền Chủ nhiệm cũ của CLB này
        old_chairs = (
            db.query(ThanhVienCLB, SinhVien, TaiKhoan)
            .join(SinhVien, ThanhVienCLB.ma_sinh_vien == SinhVien.ma_sinh_vien)
            .join(TaiKhoan, SinhVien.ma_tai_khoan == TaiKhoan.ma_tai_khoan)
            .filter(
                ThanhVienCLB.ma_clb == clb.ma_clb,
                ThanhVienCLB.trang_thai == "DANG_HOAT_DONG",
                TaiKhoan.ma_vai_tro == bcn_role.ma_vai_tro,
                TaiKhoan.ma_tai_khoan != target_acc.ma_tai_khoan,
            )
            .all()
        )
        old_names: list[str] = []
        for old_tv, old_sv, old_acc in old_chairs:
            old_tv.chuc_vu = "Cựu Chủ nhiệm"
            other_club = (
                db.query(ThanhVienCLB)
                .filter(
                    ThanhVienCLB.ma_sinh_vien == old_sv.ma_sinh_vien,
                    ThanhVienCLB.ma_clb != clb.ma_clb,
                    ThanhVienCLB.trang_thai == "DANG_HOAT_DONG",
                )
                .first()
            )
            if not other_club:
                old_acc.ma_vai_tro = sv_role.ma_vai_tro
            old_names.append(f"{old_sv.ho_ten} ({old_sv.mssv})")
            db.add(
                ThongBao(
                    ma_nguoi_nhan=old_acc.ma_tai_khoan,
                    tieu_de=f"Hoàn tất bàn giao Chủ nhiệm {clb.ten}",
                    noi_dung=f"BCH Đoàn Học viện đã xác nhận bàn giao chức vụ Chủ nhiệm {clb.ten} cho {target_label}. Quyền quản trị CLB cũ của bạn đã được thu hồi.",
                    loai="CLB",
                )
            )

        # 1b) Nếu CLB đang có ma_chu_nhiem là tài khoản đơn vị cũ (không có SinhVien) -> thu hồi quyền BCN_CLB
        if clb.ma_chu_nhiem and clb.ma_chu_nhiem != target_acc.ma_tai_khoan:
            old_owner = db.query(TaiKhoan).filter(TaiKhoan.ma_tai_khoan == clb.ma_chu_nhiem).first()
            if old_owner and old_owner.ma_vai_tro == bcn_role.ma_vai_tro:
                other_owned = (
                    db.query(CauLacBo)
                    .filter(CauLacBo.ma_chu_nhiem == old_owner.ma_tai_khoan, CauLacBo.ma_clb != clb.ma_clb)
                    .first()
                )
                if not other_owned:
                    old_owner.ma_vai_tro = sv_role.ma_vai_tro
                    has_sv_profile = (
                        db.query(SinhVien.ma_sinh_vien)
                        .filter(SinhVien.ma_tai_khoan == old_owner.ma_tai_khoan)
                        .first()
                    )
                    if not has_sv_profile:
                        old_owner.trang_thai = "KHOA"
                    if old_owner.ten_dang_nhap not in old_names:
                        old_names.append(
                            f"{old_owner.ten_dang_nhap} (đã khóa TK tạm)" if not has_sv_profile else old_owner.ten_dang_nhap
                        )

        # 2) Nâng quyền người mới & cập nhật CauLacBo.ma_chu_nhiem + ThanhVienCLB
        clb.ma_chu_nhiem = target_acc.ma_tai_khoan
        if target_acc.ma_vai_tro != doan_role.ma_vai_tro:
            target_acc.ma_vai_tro = bcn_role.ma_vai_tro
        tv = (
            db.query(ThanhVienCLB)
            .filter(ThanhVienCLB.ma_sinh_vien == target_sv.ma_sinh_vien, ThanhVienCLB.ma_clb == clb.ma_clb)
            .first()
        )
        if tv:
            tv.chuc_vu = "Chủ nhiệm CLB"
            tv.trang_thai = "DANG_HOAT_DONG"
        else:
            db.add(
                ThanhVienCLB(
                    ma_sinh_vien=target_sv.ma_sinh_vien,
                    ma_clb=clb.ma_clb,
                    chuc_vu="Chủ nhiệm CLB",
                    trang_thai="DANG_HOAT_DONG",
                    ngay_tham_gia=date.today(),
                )
            )

        db.add(
            ThongBao(
                ma_nguoi_nhan=target_acc.ma_tai_khoan,
                tieu_de=f"Bạn đã được phê duyệt chức vụ Chủ nhiệm {clb.ten}",
                noi_dung=f"BCH Đoàn Học viện đã phê duyệt chức vụ Chủ nhiệm {clb.ten} cho bạn. Vui lòng đăng nhập lại bằng vai trò Ban Chủ Nhiệm CLB.",
                loai="CLB",
            )
        )
        old_info = f" (thu hồi quyền từ: {', '.join(old_names)})" if old_names else ""
        db.add(
            AuditLog(
                ma_nguoi_thuc_hien=actor_user.ma_tai_khoan,
                hanh_dong="BAN_GIAO_CHU_NHIEM_CLB",
                doi_tuong="cau_lac_bo",
                ma_doi_tuong=str(clb.ma_clb),
                chi_tiet=f"Bàn giao Chủ nhiệm '{clb.ten}' cho {target_label}{old_info}. Người đề nghị: #{proposer_id or actor_user.ma_tai_khoan}. Lý do: {ly_do}",
            )
        )
        return f"Đã bàn giao chức vụ Chủ nhiệm {clb.ten} cho {target_label} thành công!"

    if loai_don_vi == "CHI_DOAN":
        cd = db.query(ChiDoan).filter(ChiDoan.ma_chi_doan == unit_id).first()
        if not cd:
            raise HTTPException(status_code=404, detail="Không tìm thấy Chi đoàn")

        old_bi_thu_id = cd.ma_bi_thu
        old_info = ""
        # 1) Cập nhật Bí thư mới cho Chi đoàn
        cd.ma_bi_thu = target_acc.ma_tai_khoan
        if target_acc.ma_vai_tro != doan_role.ma_vai_tro:
            target_acc.ma_vai_tro = lcd_role.ma_vai_tro

        # 2) Thu hồi quyền BCH_LCD của Bí thư cũ nếu không còn phụ trách Chi đoàn nào khác
        if old_bi_thu_id and old_bi_thu_id != target_acc.ma_tai_khoan:
            old_acc = db.query(TaiKhoan).filter(TaiKhoan.ma_tai_khoan == old_bi_thu_id).first()
            if old_acc:
                still_other_cd = (
                    db.query(ChiDoan)
                    .filter(ChiDoan.ma_bi_thu == old_acc.ma_tai_khoan, ChiDoan.ma_chi_doan != cd.ma_chi_doan)
                    .first()
                )
                if not still_other_cd and old_acc.ma_vai_tro == lcd_role.ma_vai_tro:
                    old_acc.ma_vai_tro = sv_role.ma_vai_tro
                    has_sv_profile = (
                        db.query(SinhVien.ma_sinh_vien)
                        .filter(SinhVien.ma_tai_khoan == old_acc.ma_tai_khoan)
                        .first()
                    )
                    if not has_sv_profile:
                        old_acc.trang_thai = "KHOA"
                        old_info = f" (đã thu hồi quyền & tự động khóa tài khoản tạm {old_acc.ten_dang_nhap})"
                    else:
                        old_info = f" (đã thu hồi quyền BCH_LCD của {old_acc.ten_dang_nhap})"
                else:
                    old_info = f" (chuyển từ {old_acc.ten_dang_nhap})"
                db.add(
                    ThongBao(
                        ma_nguoi_nhan=old_acc.ma_tai_khoan,
                        tieu_de=f"Hoàn tất bàn giao Bí thư Chi đoàn {cd.ten}",
                        noi_dung=f"BCH Đoàn Học viện đã xác nhận bàn giao quyền phụ trách Chi đoàn {cd.ten} cho {target_label}.",
                        loai="HE_THONG",
                    )
                )

        db.add(
            ThongBao(
                ma_nguoi_nhan=target_acc.ma_tai_khoan,
                tieu_de=f"Bạn đã được phê duyệt chức vụ Bí thư Chi đoàn {cd.ten}",
                noi_dung=f"BCH Đoàn Học viện đã gán quyền Bí thư Chi đoàn {cd.ten} cho bạn. Vui lòng đăng nhập lại bằng vai trò Bí thư Chi đoàn.",
                loai="HE_THONG",
            )
        )
        db.add(
            AuditLog(
                ma_nguoi_thuc_hien=actor_user.ma_tai_khoan,
                hanh_dong="BAN_GIAO_BI_THU_LCD",
                doi_tuong="chi_doan",
                ma_doi_tuong=str(cd.ma_chi_doan),
                chi_tiet=f"Bàn giao Bí thư Chi đoàn '{cd.ten}' cho {target_label}{old_info}. Người đề nghị: #{proposer_id or actor_user.ma_tai_khoan}. Lý do: {ly_do}",
            )
        )
        return f"Đã bàn giao chức vụ Bí thư Chi đoàn {cd.ten} cho {target_label} thành công!"

    raise HTTPException(status_code=400, detail="Loại đơn vị phải là CLB hoặc CHI_DOAN")


def _serialize_request(
    r: YeuCauChucVu,
    clb_map: dict[int, str],
    cd_map: dict[int, str],
    acc_map: dict[int, tuple[str, str | None, str | None]],
) -> dict:
    gui_u, gui_name, gui_mssv = acc_map.get(r.ma_tai_khoan_gui, ("", None, None))
    nhan_u, nhan_name, nhan_mssv = acc_map.get(r.ma_tai_khoan_nhan, ("", None, None))
    duyet_u = acc_map.get(r.ma_nguoi_duyet, ("", None, None))[0] if r.ma_nguoi_duyet else None
    ten_don_vi = (
        clb_map.get(r.ma_clb, f"CLB #{r.ma_clb}")
        if r.loai_don_vi == "CLB" and r.ma_clb
        else (cd_map.get(r.ma_chi_doan, f"Chi đoàn #{r.ma_chi_doan}") if r.ma_chi_doan else "")
    )
    return {
        "ma_yeu_cau": r.ma_yeu_cau,
        "loai_don_vi": r.loai_don_vi,
        "ma_clb": r.ma_clb,
        "ma_chi_doan": r.ma_chi_doan,
        "ten_don_vi": ten_don_vi,
        "ma_tai_khoan_gui": r.ma_tai_khoan_gui,
        "nguoi_gui": f"{gui_name} ({gui_mssv})" if gui_name else gui_u,
        "ma_tai_khoan_nhan": r.ma_tai_khoan_nhan,
        "nguoi_nhan": f"{nhan_name} ({nhan_mssv})" if nhan_name else nhan_u,
        "chuc_vu_de_nghi": r.chuc_vu_de_nghi,
        "ly_do": r.ly_do,
        "duong_dan_minh_chung": r.duong_dan_minh_chung,
        "trang_thai": r.trang_thai,
        "ly_do_tu_choi": r.ly_do_tu_choi,
        "nguoi_duyet": duyet_u,
        "thoi_diem_gui": r.thoi_diem_gui,
        "thoi_diem_xu_ly": r.thoi_diem_xu_ly,
    }


def _build_maps(db: Session):
    clb_map = {c.ma_clb: c.ten for c in db.query(CauLacBo).all()}
    cd_map = {c.ma_chi_doan: c.ten for c in db.query(ChiDoan).all()}
    sv_by_acc = {s.ma_tai_khoan: s for s in db.query(SinhVien).all() if s.ma_tai_khoan}
    acc_map: dict[int, tuple[str, str | None, str | None]] = {}
    for a in db.query(TaiKhoan).all():
        sv = sv_by_acc.get(a.ma_tai_khoan)
        acc_map[a.ma_tai_khoan] = (a.ten_dang_nhap, sv.ho_ten if sv else None, sv.mssv if sv else None)
    return clb_map, cd_map, acc_map


@router.get("/options")
def get_role_request_options(
    user: TaiKhoan = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ctx = get_user_context(db, user)
    clubs = db.query(CauLacBo).filter(CauLacBo.trang_thai == "HOAT_DONG").order_by(CauLacBo.ten.asc()).all()
    chi_doans = db.query(ChiDoan).filter(ChiDoan.trang_thai == "HOAT_DONG").order_by(ChiDoan.ten.asc()).all()

    # Danh sách tài khoản ứng viên (có tài khoản hoạt động, không phải ADMIN_DOAN)
    doan_role = db.query(VaiTro).filter(VaiTro.ten_vai_tro == "ADMIN_DOAN").first()
    sv_by_acc = {s.ma_tai_khoan: s for s in db.query(SinhVien).all() if s.ma_tai_khoan}
    q_acc = db.query(TaiKhoan).filter(TaiKhoan.trang_thai == "HOAT_DONG")
    if doan_role:
        q_acc = q_acc.filter(TaiKhoan.ma_vai_tro != doan_role.ma_vai_tro)
    candidates = []
    for a in q_acc.order_by(TaiKhoan.ma_tai_khoan.asc()).all():
        sv = sv_by_acc.get(a.ma_tai_khoan)
        candidates.append(
            {
                "ma_tai_khoan": a.ma_tai_khoan,
                "ten_dang_nhap": a.ten_dang_nhap,
                "ho_ten": sv.ho_ten if sv else a.ten_dang_nhap,
                "mssv": sv.mssv if sv else None,
                "has_sv": sv is not None,
                "ma_chi_doan": sv.ma_chi_doan if sv else None,
            }
        )

    return {
        "vai_tro": ctx["vai_tro"],
        "my_clb": ctx["ma_clb"],
        "my_chi_doan_list": ctx["ma_chi_doan_list"],
        "clubs": [{"ma_clb": c.ma_clb, "ten": c.ten} for c in clubs],
        "chi_doans": [{"ma_chi_doan": c.ma_chi_doan, "ten": c.ten, "ma_bi_thu": c.ma_bi_thu} for c in chi_doans],
        "candidates": candidates,
    }


@router.get("/me")
def list_my_role_requests(
    user: TaiKhoan = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(YeuCauChucVu)
        .filter(
            (YeuCauChucVu.ma_tai_khoan_gui == user.ma_tai_khoan)
            | (YeuCauChucVu.ma_tai_khoan_nhan == user.ma_tai_khoan)
        )
        .order_by(YeuCauChucVu.thoi_diem_gui.desc())
        .all()
    )
    clb_map, cd_map, acc_map = _build_maps(db)
    return [_serialize_request(r, clb_map, cd_map, acc_map) for r in rows]


@router.post("", status_code=status.HTTP_201_CREATED)
def create_role_request(
    payload: RoleRequestCreate,
    user: TaiKhoan = Depends(require_roles("SINH_VIEN", "BCN_CLB", "BCH_LCD")),
    db: Session = Depends(get_db),
):
    ctx = get_user_context(db, user)
    role = ctx["vai_tro"]
    loai = payload.loai_don_vi.upper()
    if loai not in ("CLB", "CHI_DOAN"):
        raise HTTPException(status_code=400, detail="Loại đơn vị phải là CLB hoặc CHI_DOAN")

    target_acc_id = payload.ma_tai_khoan_nhan or user.ma_tai_khoan

    if loai == "CLB":
        clb = db.query(CauLacBo).filter(CauLacBo.ma_clb == payload.ma_don_vi).first()
        if not clb:
            raise HTTPException(status_code=404, detail="Không tìm thấy Câu lạc bộ")
        if role == "BCN_CLB" and target_acc_id != user.ma_tai_khoan and ctx["ma_clb"] != clb.ma_clb:
            raise HTTPException(status_code=403, detail="Bạn chỉ được đề nghị bàn giao cho CLB mình đang phụ trách")
        if role == "SINH_VIEN" and target_acc_id != user.ma_tai_khoan:
            raise HTTPException(status_code=403, detail="Sinh viên chỉ có thể gửi yêu cầu xác nhận chức vụ cho chính mình")
        dup = (
            db.query(YeuCauChucVu)
            .filter(YeuCauChucVu.loai_don_vi == "CLB", YeuCauChucVu.ma_clb == clb.ma_clb, YeuCauChucVu.trang_thai == "CHO_DUYET")
            .first()
        )
        if dup:
            raise HTTPException(status_code=409, detail="CLB này đang có một yêu cầu bàn giao/xác nhận chức vụ chờ BCH Đoàn duyệt")
        chuc_vu = "Chủ nhiệm CLB"
        ten_dv = clb.ten
    else:
        cd = db.query(ChiDoan).filter(ChiDoan.ma_chi_doan == payload.ma_don_vi).first()
        if not cd:
            raise HTTPException(status_code=404, detail="Không tìm thấy Chi đoàn")
        if role == "BCH_LCD" and target_acc_id != user.ma_tai_khoan and cd.ma_chi_doan not in (ctx["ma_chi_doan_list"] or []):
            raise HTTPException(status_code=403, detail="Bạn chỉ được đề nghị bàn giao Liên Chi đoàn mình đang phụ trách")
        if role == "BCH_LCD" and target_acc_id != user.ma_tai_khoan:
            target_sv_chk = db.query(SinhVien).filter(SinhVien.ma_tai_khoan == target_acc_id).first()
            if not target_sv_chk or target_sv_chk.ma_chi_doan != cd.ma_chi_doan:
                raise HTTPException(
                    status_code=400,
                    detail=f"Chỉ được bàn giao Bí thư cho tài khoản sinh viên thuộc quản lý của {cd.ten}",
                )
        if role == "SINH_VIEN" and target_acc_id != user.ma_tai_khoan:
            raise HTTPException(status_code=403, detail="Sinh viên chỉ có thể gửi yêu cầu xác nhận chức vụ cho chính mình")
        dup = (
            db.query(YeuCauChucVu)
            .filter(
                YeuCauChucVu.loai_don_vi == "CHI_DOAN",
                YeuCauChucVu.ma_chi_doan == cd.ma_chi_doan,
                YeuCauChucVu.trang_thai == "CHO_DUYET",
            )
            .first()
        )
        if dup:
            raise HTTPException(status_code=409, detail="Chi đoàn này đang có một yêu cầu bàn giao/xác nhận chức vụ chờ BCH Đoàn duyệt")
        chuc_vu = "Bí thư Chi đoàn"
        ten_dv = cd.ten

    target_acc = db.query(TaiKhoan).filter(TaiKhoan.ma_tai_khoan == target_acc_id, TaiKhoan.trang_thai == "HOAT_DONG").first()
    if not target_acc:
        raise HTTPException(status_code=404, detail="Tài khoản người nhận chức vụ không hợp lệ")

    req = YeuCauChucVu(
        loai_don_vi=loai,
        ma_clb=payload.ma_don_vi if loai == "CLB" else None,
        ma_chi_doan=payload.ma_don_vi if loai == "CHI_DOAN" else None,
        ma_tai_khoan_gui=user.ma_tai_khoan,
        ma_tai_khoan_nhan=target_acc.ma_tai_khoan,
        chuc_vu_de_nghi=chuc_vu,
        ly_do=payload.ly_do.strip(),
        duong_dan_minh_chung=(payload.duong_dan_minh_chung or "").strip() or None,
        trang_thai="CHO_DUYET",
    )
    db.add(req)
    db.flush()

    _notify_doan_admins(
        db,
        f"Yêu cầu xác nhận / bàn giao {chuc_vu} — {ten_dv}",
        f"Tài khoản {user.ten_dang_nhap} vừa gửi yêu cầu gán chức vụ {chuc_vu} ({ten_dv}) cho {target_acc.ten_dang_nhap}. Vui lòng xét duyệt tại mục Quản trị Hệ thống.",
    )
    db.add(
        AuditLog(
            ma_nguoi_thuc_hien=user.ma_tai_khoan,
            hanh_dong="GUI_YEU_CAU_CHUC_VU",
            doi_tuong="yeu_cau_chuc_vu",
            ma_doi_tuong=str(req.ma_yeu_cau),
            chi_tiet=f"Gửi yêu cầu {chuc_vu} ({ten_dv}) cho {target_acc.ten_dang_nhap}: {payload.ly_do.strip()}",
        )
    )
    db.commit()
    return {
        "message": f"Đã gửi yêu cầu xác nhận / bàn giao {chuc_vu} ({ten_dv}) tới BCH Đoàn Học viện chờ phê duyệt.",
        "ma_yeu_cau": req.ma_yeu_cau,
        "trang_thai": req.trang_thai,
    }


@router.get("/manage")
def list_all_role_requests(
    user: TaiKhoan = Depends(require_roles("ADMIN_DOAN")),
    db: Session = Depends(get_db),
):
    rows = db.query(YeuCauChucVu).order_by(YeuCauChucVu.thoi_diem_gui.desc()).all()
    clb_map, cd_map, acc_map = _build_maps(db)
    return [_serialize_request(r, clb_map, cd_map, acc_map) for r in rows]


@router.post("/{req_id}/review")
def review_role_request(
    req_id: int,
    payload: RoleRequestReview,
    user: TaiKhoan = Depends(require_roles("ADMIN_DOAN")),
    db: Session = Depends(get_db),
):
    req = db.query(YeuCauChucVu).filter(YeuCauChucVu.ma_yeu_cau == req_id).first()
    if not req:
        raise HTTPException(status_code=404, detail="Không tìm thấy yêu cầu chức vụ")
    if req.trang_thai != "CHO_DUYET":
        raise HTTPException(status_code=400, detail="Yêu cầu này đã được xử lý trước đó")

    action = payload.action.upper()
    if action not in ("APPROVE", "REJECT"):
        raise HTTPException(status_code=400, detail="Hành động không hợp lệ (APPROVE hoặc REJECT)")

    req.ma_nguoi_duyet = user.ma_tai_khoan
    req.thoi_diem_xu_ly = datetime.now()

    if action == "REJECT":
        reason = (payload.ly_do_tu_choi or "").strip()
        if not reason:
            raise HTTPException(status_code=400, detail="Bắt buộc nhập lý do khi từ chối yêu cầu chức vụ")
        req.trang_thai = "TU_CHOI"
        req.ly_do_tu_choi = reason
        db.add(
            ThongBao(
                ma_nguoi_nhan=req.ma_tai_khoan_gui,
                tieu_de=f"Yêu cầu {req.chuc_vu_de_nghi} bị từ chối",
                noi_dung=f"BCH Đoàn Học viện đã từ chối yêu cầu chức vụ. Lý do: {reason}",
                loai="HE_THONG",
            )
        )
        db.add(
            AuditLog(
                ma_nguoi_thuc_hien=user.ma_tai_khoan,
                hanh_dong="TU_CHOI_YEU_CAU_CHUC_VU",
                doi_tuong="yeu_cau_chuc_vu",
                ma_doi_tuong=str(req.ma_yeu_cau),
                chi_tiet=f"Từ chối yêu cầu #{req.ma_yeu_cau} ({req.chuc_vu_de_nghi}). Lý do: {reason}",
            )
        )
        db.commit()
        return {"message": "Đã từ chối yêu cầu chức vụ.", "trang_thai": req.trang_thai}

    unit_id = req.ma_clb if req.loai_don_vi == "CLB" else req.ma_chi_doan
    assert unit_id is not None
    msg = execute_role_handover(
        db,
        loai_don_vi=req.loai_don_vi,
        unit_id=unit_id,
        target_account_id=req.ma_tai_khoan_nhan,
        actor_user=user,
        ly_do=req.ly_do,
        proposer_id=req.ma_tai_khoan_gui,
    )
    req.trang_thai = "DA_DUYET"
    req.ly_do_tu_choi = None
    db.commit()
    return {"message": msg, "trang_thai": req.trang_thai}


@router.post("/direct-handover")
def direct_handover_by_doan(
    payload: DirectHandoverRequest,
    user: TaiKhoan = Depends(require_roles("ADMIN_DOAN")),
    db: Session = Depends(get_db),
):
    loai = payload.loai_don_vi.upper()
    msg = execute_role_handover(
        db,
        loai_don_vi=loai,
        unit_id=payload.ma_don_vi,
        target_account_id=payload.ma_tai_khoan_nhan,
        actor_user=user,
        ly_do=payload.ly_do.strip(),
        proposer_id=user.ma_tai_khoan,
    )
    db.commit()
    return {"message": msg}
