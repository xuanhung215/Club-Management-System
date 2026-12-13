import json

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_user_context, require_roles
from app.models.models import AuditLog, BaiDangCLB, CauLacBo, ChiDoan, TaiKhoan

router = APIRouter(prefix="/api/posts", tags=["posts"])

MAX_IMAGES_PER_POST = 5


class UnitPostCreate(BaseModel):
    tieu_de: str = Field(..., min_length=3, max_length=255)
    noi_dung: str = Field(..., min_length=5)
    anh_bia_url: str | None = None
    anh_urls: list[str] | None = None
    ma_chi_doan: int | None = None


def _parse_images(p: BaiDangCLB) -> list[str]:
    urls: list[str] = []
    if p.anh_dinh_kem:
        try:
            parsed = json.loads(p.anh_dinh_kem)
            if isinstance(parsed, list):
                urls = [str(u).strip() for u in parsed if str(u).strip()]
        except Exception:
            urls = []
    if not urls and p.anh_bia_url:
        urls = [p.anh_bia_url]
    return urls[:MAX_IMAGES_PER_POST]


def _normalize_images(anh_urls: list[str] | None, anh_bia_url: str | None) -> tuple[str | None, str | None]:
    cleaned: list[str] = []
    if anh_urls:
        for u in anh_urls:
            s = (u or "").strip()
            if s and s not in cleaned:
                cleaned.append(s)
    elif anh_bia_url and anh_bia_url.strip():
        cleaned.append(anh_bia_url.strip())
    if len(cleaned) > MAX_IMAGES_PER_POST:
        raise HTTPException(
            status_code=400,
            detail=f"Mỗi bài viết chỉ được đính kèm tối đa {MAX_IMAGES_PER_POST} ảnh",
        )
    cover = cleaned[0] if cleaned else None
    raw_json = json.dumps(cleaned) if cleaned else None
    return cover, raw_json


@router.get("/my")
def list_my_unit_posts(
    user: TaiKhoan = Depends(require_roles("BCN_CLB", "BCH_LCD")),
    db: Session = Depends(get_db),
):
    ctx = get_user_context(db, user)
    role = ctx["vai_tro"]

    clb_map = {c.ma_clb: c.ten for c in db.query(CauLacBo).all()}
    cd_map = {c.ma_chi_doan: c.ten for c in db.query(ChiDoan).all()}

    if role == "BCN_CLB":
        ma_clb = ctx.get("ma_clb")
        if not ma_clb:
            return {"don_vi_list": [], "posts": []}
        rows = (
            db.query(BaiDangCLB)
            .filter(BaiDangCLB.ma_clb == ma_clb)
            .order_by(BaiDangCLB.thoi_diem_dang.desc())
            .all()
        )
        don_vi_list = [{"id": ma_clb, "ten": clb_map.get(ma_clb, f"CLB #{ma_clb}"), "loai": "CLB"}]
    else:
        cd_ids = ctx.get("ma_chi_doan_list") or []
        if not cd_ids:
            return {"don_vi_list": [], "posts": []}
        rows = (
            db.query(BaiDangCLB)
            .filter(BaiDangCLB.ma_chi_doan.in_(cd_ids))
            .order_by(BaiDangCLB.thoi_diem_dang.desc())
            .all()
        )
        don_vi_list = [{"id": cid, "ten": cd_map.get(cid, f"LCĐ #{cid}"), "loai": "CHI_DOAN"} for cid in cd_ids]

    return {
        "don_vi_list": don_vi_list,
        "posts": [
            {
                "ma_bai_dang": p.ma_bai_dang,
                "tieu_de": p.tieu_de,
                "noi_dung": p.noi_dung,
                "anh_bia_url": p.anh_bia_url,
                "anh_urls": _parse_images(p),
                "trang_thai": p.trang_thai,
                "thoi_diem_dang": p.thoi_diem_dang,
                "ten_don_vi": (
                    clb_map.get(p.ma_clb)
                    if p.ma_clb
                    else (cd_map.get(p.ma_chi_doan) if p.ma_chi_doan else "Đơn vị")
                ),
            }
            for p in rows
        ],
    }


@router.post("/my", status_code=status.HTTP_201_CREATED)
def create_my_unit_post(
    payload: UnitPostCreate,
    user: TaiKhoan = Depends(require_roles("BCN_CLB", "BCH_LCD")),
    db: Session = Depends(get_db),
):
    ctx = get_user_context(db, user)
    role = ctx["vai_tro"]

    ma_clb = None
    ma_chi_doan = None
    ten_don_vi = ""

    if role == "BCN_CLB":
        ma_clb = ctx.get("ma_clb")
        if not ma_clb:
            raise HTTPException(status_code=403, detail="Tài khoản chưa gắn với CLB nào")
        clb = db.query(CauLacBo).filter(CauLacBo.ma_clb == ma_clb).first()
        ten_don_vi = clb.ten if clb else f"CLB #{ma_clb}"
    else:
        cd_ids = ctx.get("ma_chi_doan_list") or []
        if not cd_ids:
            raise HTTPException(status_code=403, detail="Tài khoản chưa được phân công Liên Chi đoàn nào")
        chosen = payload.ma_chi_doan if payload.ma_chi_doan in cd_ids else cd_ids[0]
        ma_chi_doan = chosen
        cd = db.query(ChiDoan).filter(ChiDoan.ma_chi_doan == ma_chi_doan).first()
        ten_don_vi = cd.ten if cd else f"LCĐ #{ma_chi_doan}"

    cover, raw_json = _normalize_images(payload.anh_urls, payload.anh_bia_url)
    post = BaiDangCLB(
        ma_clb=ma_clb,
        ma_chi_doan=ma_chi_doan,
        ma_nguoi_tao=user.ma_tai_khoan,
        tieu_de=payload.tieu_de.strip(),
        noi_dung=payload.noi_dung.strip(),
        anh_bia_url=cover,
        anh_dinh_kem=raw_json,
        trang_thai="DA_DANG",
    )
    db.add(post)
    db.flush()
    db.add(
        AuditLog(
            ma_nguoi_thuc_hien=user.ma_tai_khoan,
            hanh_dong="DANG_BAI_DON_VI",
            doi_tuong="bai_dang_clb",
            ma_doi_tuong=str(post.ma_bai_dang),
            chi_tiet=f"Đăng bài '{post.tieu_de}' cho {ten_don_vi}",
        )
    )
    db.commit()
    db.refresh(post)
    return {
        "message": f"Đã đăng bài viết lên Trang chủ ({ten_don_vi})!",
        "ma_bai_dang": post.ma_bai_dang,
    }


@router.put("/my/{post_id}")
def update_my_unit_post(
    post_id: int,
    payload: UnitPostCreate,
    user: TaiKhoan = Depends(require_roles("BCN_CLB", "BCH_LCD")),
    db: Session = Depends(get_db),
):
    ctx = get_user_context(db, user)
    role = ctx["vai_tro"]

    post = db.query(BaiDangCLB).filter(BaiDangCLB.ma_bai_dang == post_id).first()
    if not post:
        raise HTTPException(status_code=404, detail="Không tìm thấy bài viết")

    if role == "BCN_CLB" and post.ma_clb != ctx.get("ma_clb"):
        raise HTTPException(status_code=403, detail="Bạn chỉ được sửa bài viết của CLB mình")
    if role == "BCH_LCD" and post.ma_chi_doan not in (ctx.get("ma_chi_doan_list") or []):
        raise HTTPException(status_code=403, detail="Bạn chỉ được sửa bài viết của Liên Chi đoàn mình phụ trách")

    post.tieu_de = payload.tieu_de.strip()
    post.noi_dung = payload.noi_dung.strip()
    if payload.anh_urls is not None or payload.anh_bia_url is not None:
        cover, raw_json = _normalize_images(payload.anh_urls, payload.anh_bia_url)
        post.anh_bia_url = cover
        post.anh_dinh_kem = raw_json

    db.add(
        AuditLog(
            ma_nguoi_thuc_hien=user.ma_tai_khoan,
            hanh_dong="SUA_BAI_DON_VI",
            doi_tuong="bai_dang_clb",
            ma_doi_tuong=str(post_id),
            chi_tiet=f"Cập nhật bài đăng '{post.tieu_de}'",
        )
    )
    db.commit()
    return {"message": "Đã cập nhật bài viết thành công."}


@router.delete("/my/{post_id}")
def delete_my_unit_post(
    post_id: int,
    user: TaiKhoan = Depends(require_roles("BCN_CLB", "BCH_LCD")),
    db: Session = Depends(get_db),
):
    ctx = get_user_context(db, user)
    role = ctx["vai_tro"]

    post = db.query(BaiDangCLB).filter(BaiDangCLB.ma_bai_dang == post_id).first()
    if not post:
        raise HTTPException(status_code=404, detail="Không tìm thấy bài viết")

    if role == "BCN_CLB" and post.ma_clb != ctx.get("ma_clb"):
        raise HTTPException(status_code=403, detail="Bạn chỉ được xóa bài viết của CLB mình")
    if role == "BCH_LCD" and post.ma_chi_doan not in (ctx.get("ma_chi_doan_list") or []):
        raise HTTPException(status_code=403, detail="Bạn chỉ được xóa bài viết của Liên Chi đoàn mình phụ trách")

    title = post.tieu_de
    db.delete(post)
    db.add(
        AuditLog(
            ma_nguoi_thuc_hien=user.ma_tai_khoan,
            hanh_dong="XOA_BAI_DON_VI",
            doi_tuong="bai_dang_clb",
            ma_doi_tuong=str(post_id),
            chi_tiet=f"Xóa bài đăng '{title}'",
        )
    )
    db.commit()
    return {"message": "Đã xóa bài viết thành công."}
