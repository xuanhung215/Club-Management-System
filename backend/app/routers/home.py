import json

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.models import BaiDangCLB, CauLacBo, ChiDoan
from app.schemas.club import PostOut

router = APIRouter(prefix="/api/home", tags=["home"])


def _extract_images(post: BaiDangCLB) -> list[str]:
    if post.anh_dinh_kem:
        try:
            parsed = json.loads(post.anh_dinh_kem)
            if isinstance(parsed, list):
                urls = [str(u).strip() for u in parsed if str(u).strip()]
                if urls:
                    return urls
        except Exception:
            pass
    return [post.anh_bia_url] if post.anh_bia_url else []


@router.get("", response_model=list[PostOut])
def get_home(db: Session = Depends(get_db)):
    rows = (
        db.query(BaiDangCLB, CauLacBo.ten, CauLacBo.logo_url, ChiDoan.ten, ChiDoan.logo_url)
        .outerjoin(CauLacBo, BaiDangCLB.ma_clb == CauLacBo.ma_clb)
        .outerjoin(ChiDoan, BaiDangCLB.ma_chi_doan == ChiDoan.ma_chi_doan)
        .filter(BaiDangCLB.trang_thai == "DA_DANG")
        .order_by(BaiDangCLB.thoi_diem_dang.desc())
        .limit(20)
        .all()
    )
    result = []
    for post, ten_clb, logo_clb, ten_cd, logo_cd in rows:
        imgs = _extract_images(post)
        result.append(
            PostOut(
                ma_bai_dang=post.ma_bai_dang,
                tieu_de=post.tieu_de,
                noi_dung=post.noi_dung,
                anh_bia_url=imgs[0] if imgs else post.anh_bia_url,
                anh_urls=imgs,
                thoi_diem_dang=post.thoi_diem_dang,
                ten_clb=ten_clb or ten_cd or "Đoàn Học viện PTIT HCM",
                logo_url=logo_clb or logo_cd,
            )
        )
    return result
