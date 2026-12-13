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
    anh_bia_url: str | None = None
    trang_thai: str


class ClubUpdate(BaseModel):
    ten: str | None = None
    mo_ta: str | None = None
    su_menh: str | None = None
    nhiem_vu: str | None = None
    slogan: str | None = None
    loai_hinh: str | None = None
    logo_url: str | None = None
    anh_bia_url: str | None = None
    lien_he: str | None = None
    dia_diem: str | None = None


class DepartmentCreate(BaseModel):
    ten_ban: str
    mo_ta: str | None = None


class DepartmentUpdate(BaseModel):
    ten_ban: str | None = None
    mo_ta: str | None = None


class JoinClubRequest(BaseModel):
    ly_do: str | None = None


class ApplicationReviewRequest(BaseModel):
    action: str  # APPROVE | REJECT
    ma_ban: int | None = None
    chuc_vu: str | None = None
    ly_do_tu_choi: str | None = None


class MemberUpdateRequest(BaseModel):
    ma_ban: int | None = None
    chuc_vu: str | None = None
    trang_thai: str | None = None  # DANG_HOAT_DONG | TAM_DUNG | ROI_CLB | TOT_NGHIEP


class TransferLeadershipRequest(BaseModel):
    ma_thanh_vien_clb: int
    chuc_vu_cu: str = "Cựu Chủ nhiệm"


class ClubPostCreate(BaseModel):
    tieu_de: str
    noi_dung: str | None = None
    anh_bia_url: str | None = None


class ClubPostUpdate(BaseModel):
    tieu_de: str | None = None
    noi_dung: str | None = None
    anh_bia_url: str | None = None


class ClubDetail(BaseModel):
    ma_clb: int
    ten: str
    mo_ta: str | None = None
    su_menh: str | None = None
    nhiem_vu: str | None = None
    slogan: str | None = None
    loai_hinh: str | None = None
    logo_url: str | None = None
    anh_bia_url: str | None = None
    lien_he: str | None = None
    dia_diem: str | None = None
    trang_thai: str
    ban_chuyen_mon: list[dict]
    thanh_vien: list[ClubMemberOut]
    su_kien: list[ClubEventOut]


class PostOut(BaseModel):
    ma_bai_dang: int
    tieu_de: str
    noi_dung: str | None = None
    anh_bia_url: str | None = None
    anh_urls: list[str] = []
    thoi_diem_dang: datetime
    ten_clb: str | None = None
    logo_url: str | None = None

    class Config:
        from_attributes = True
