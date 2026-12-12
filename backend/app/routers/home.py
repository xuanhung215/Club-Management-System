from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.models import BaiDangCLB, CauLacBo, ChiDoan
from app.schemas.club import PostOut

router = APIRouter(prefix="/api/home", tags=["home"])


@router.get("", response_model=list[PostOut])
def get_home(db: Session = Depends(get_db)):
    rows = (
        db.query(BaiDangCLB, CauLacBo.ten, ChiDoan.ten)
        .outerjoin(CauLacBo, BaiDangCLB.ma_clb == CauLacBo.ma_clb)
        .outerjoin(ChiDoan, BaiDangCLB.ma_chi_doan == ChiDoan.ma_chi_doan)
        .filter(BaiDangCLB.trang_thai == "DA_DANG")
        .order_by(BaiDangCLB.thoi_diem_dang.desc())
        .limit(20)
        .all()
    )
    result = []
    for post, ten_clb, ten_cd in rows:
        result.append(
            PostOut(
                ma_bai_dang=post.ma_bai_dang,
                tieu_de=post.tieu_de,
                noi_dung=post.noi_dung,
                anh_bia_url=post.anh_bia_url,
                thoi_diem_dang=post.thoi_diem_dang,
                ten_clb=ten_clb or ten_cd or "Đoàn Học viện PTIT HCM",
            )
        )
    return result
