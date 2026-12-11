from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.models import BanChuyenMon, CauLacBo, HoatDong, SinhVien, ThanhVienCLB
from app.schemas.club import ClubDetail, ClubEventOut, ClubListItem, ClubMemberOut

router = APIRouter(prefix="/api/clubs", tags=["clubs"])


PUBLIC_EVENT_STATUSES = ("DA_DUYET", "DANG_DIEN_RA", "DA_CHOT", "DA_KET_THUC")


@router.get("", response_model=list[ClubListItem])
def list_clubs(q: str | None = None, loai_hinh: str | None = None, db: Session = Depends(get_db)):
    query = db.query(CauLacBo).filter(CauLacBo.trang_thai == "HOAT_DONG")
    if q and q.strip():
        query = query.filter(CauLacBo.ten.ilike(f"%{q.strip()}%"))
    if loai_hinh and loai_hinh.strip():
        query = query.filter(CauLacBo.loai_hinh == loai_hinh.strip())
    return query.order_by(CauLacBo.ten).all()


@router.get("/{club_id}", response_model=ClubDetail)
def club_detail(club_id: int, db: Session = Depends(get_db)):
    clb = db.query(CauLacBo).filter(CauLacBo.ma_clb == club_id).first()
    if not clb:
        raise HTTPException(status_code=404, detail="Không tìm thấy CLB")

    bans = db.query(BanChuyenMon).filter(BanChuyenMon.ma_clb == club_id).all()
    members = (
        db.query(ThanhVienCLB, SinhVien, BanChuyenMon.ten_ban)
        .join(SinhVien, ThanhVienCLB.ma_sinh_vien == SinhVien.ma_sinh_vien)
        .outerjoin(BanChuyenMon, ThanhVienCLB.ma_ban == BanChuyenMon.ma_ban)
        .filter(ThanhVienCLB.ma_clb == club_id, ThanhVienCLB.trang_thai == "DANG_HOAT_DONG")
        .all()
    )
    events = (
        db.query(HoatDong)
        .filter(HoatDong.ma_clb == club_id, HoatDong.trang_thai.in_(PUBLIC_EVENT_STATUSES))
        .order_by(HoatDong.thoi_gian_bat_dau.desc())
        .limit(20)
        .all()
    )

    return ClubDetail(
        ma_clb=clb.ma_clb, ten=clb.ten, mo_ta=clb.mo_ta, su_menh=clb.su_menh,
        nhiem_vu=clb.nhiem_vu, slogan=clb.slogan, loai_hinh=clb.loai_hinh,
        logo_url=clb.logo_url, trang_thai=clb.trang_thai,
        ban_chuyen_mon=[{"ma_ban": b.ma_ban, "ten_ban": b.ten_ban, "mo_ta": b.mo_ta} for b in bans],
        thanh_vien=[
            ClubMemberOut(ho_ten=sv.ho_ten, mssv=sv.mssv, chuc_vu=tv.chuc_vu, ten_ban=ten_ban, trang_thai=tv.trang_thai)
            for tv, sv, ten_ban in members
        ],
        su_kien=[
            ClubEventOut(ma_hoat_dong=e.ma_hoat_dong, ten=e.ten, thoi_gian_bat_dau=e.thoi_gian_bat_dau,
                         thoi_gian_ket_thuc=e.thoi_gian_ket_thuc, dia_diem=e.dia_diem, trang_thai=e.trang_thai)
            for e in events
        ],
    )
