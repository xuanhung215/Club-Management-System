from datetime import datetime
from pydantic import BaseModel


class ClubListItem(BaseModel):
    ma_clb: int
    ten: str
    mo_ta: str | None = None
    loai_hinh: str | None = None
    slogan: str | None = None
    logo_url: str | None = None
    trang_thai: str

    class Config:
        from_attributes = True


class ClubMemberOut(BaseModel):
    ho_ten: str
    mssv: str
    chuc_vu: str | None = None
    ten_ban: str | None = None
    trang_thai: str


class ClubEventOut(BaseModel):
    ma_hoat_dong: int
    ten: str
    thoi_gian_bat_dau: datetime | None = None
    thoi_gian_ket_thuc: datetime | None = None
    dia_diem: str | None = None
    trang_thai: str


class ClubDetail(BaseModel):
    ma_clb: int
    ten: str
    mo_ta: str | None = None
    su_menh: str | None = None
    nhiem_vu: str | None = None
    slogan: str | None = None
    loai_hinh: str | None = None
    logo_url: str | None = None
    trang_thai: str
    ban_chuyen_mon: list[dict]
    thanh_vien: list[ClubMemberOut]
    su_kien: list[ClubEventOut]


class PostOut(BaseModel):
    ma_bai_dang: int
    tieu_de: str
    noi_dung: str | None = None
    anh_bia_url: str | None = None
    thoi_diem_dang: datetime
    ten_clb: str | None = None

    class Config:
        from_attributes = True
