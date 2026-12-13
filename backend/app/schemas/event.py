from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, Field


class EventCreate(BaseModel):
    ten: str = Field(..., min_length=3, max_length=200)
    mo_ta: str | None = None
    thoi_gian_bat_dau: datetime
    thoi_gian_ket_thuc: datetime
    dia_diem: str = Field(..., min_length=2, max_length=255)
    han_dang_ky: datetime | None = None
    so_luong_toi_da: int | None = Field(default=None, gt=0)
    diem_ren_luyen_quy_doi: Decimal | None = Field(default=None, ge=0, le=100)
    ma_ky_ren_luyen: int | None = None
    ma_tieu_chi: int | None = None
    anh_bia_url: str | None = None
    frame_minh_chung_url: str | None = None
    tags: str | None = None
    dien_gia: str | None = None
    anh_dien_gia_url: str | None = None
    kinh_phi_du_kien: Decimal | None = Field(default=None, ge=0)
    teptin_ke_hoach_url: str | None = None
    mo_dang_ky: bool = True
    ma_clb: int | None = None
    ma_chi_doan: int | None = None
    luu_nhap: bool = False


class EventUpdate(BaseModel):
    ten: str | None = Field(default=None, min_length=3, max_length=200)
    mo_ta: str | None = None
    thoi_gian_bat_dau: datetime | None = None
    thoi_gian_ket_thuc: datetime | None = None
    dia_diem: str | None = Field(default=None, min_length=2, max_length=255)
    han_dang_ky: datetime | None = None
    so_luong_toi_da: int | None = Field(default=None, gt=0)
    diem_ren_luyen_quy_doi: Decimal | None = Field(default=None, ge=0, le=100)
    ma_ky_ren_luyen: int | None = None
    ma_tieu_chi: int | None = None
    anh_bia_url: str | None = None
    frame_minh_chung_url: str | None = None
    tags: str | None = None
    dien_gia: str | None = None
    anh_dien_gia_url: str | None = None
    kinh_phi_du_kien: Decimal | None = Field(default=None, ge=0)
    teptin_ke_hoach_url: str | None = None
    mo_dang_ky: bool | None = None


class EventRegisterRequest(BaseModel):
    so_dien_thoai: str | None = None
    ghi_chu: str | None = None


class EventReviewRequest(BaseModel):
    action: Literal["APPROVE", "REQUEST_EDIT", "REJECT"]
    ly_do: str | None = None


class EventCancelRequest(BaseModel):
    ly_do: str | None = None


class EventPublishRequest(BaseModel):
    mo_ta: str | None = None
    anh_bia_url: str | None = None
    frame_minh_chung_url: str | None = None
    tags: str | None = None
    dien_gia: str | None = None
    anh_dien_gia_url: str | None = None


class ConflictInfo(BaseModel):
    ma_hoat_dong: int
    ten: str
    dia_diem: str | None = None
    thoi_gian_bat_dau: datetime
    thoi_gian_ket_thuc: datetime


class EventOut(BaseModel):
    ma_hoat_dong: int
    ma_clb: int | None = None
    ma_chi_doan: int | None = None
    ma_nguoi_tao: int
    ten_don_vi: str
    ten: str
    mo_ta: str | None = None
    thoi_gian_bat_dau: datetime
    thoi_gian_ket_thuc: datetime
    dia_diem: str | None = None
    mo_dang_ky: bool
    han_dang_ky: datetime | None = None
    so_luong_toi_da: int | None = None
    so_luong_da_dang_ky: int = 0
    so_cho_con_lai: int | None = None
    diem_ren_luyen_quy_doi: float | None = None
    ma_ky_ren_luyen: int | None = None
    ten_ky_ren_luyen: str | None = None
    ma_tieu_chi: int | None = None
    ten_tieu_chi: str | None = None
    anh_bia_url: str | None = None
    frame_minh_chung_url: str | None = None
    tags: str | None = None
    dien_gia: str | None = None
    anh_dien_gia_url: str | None = None
    kinh_phi_du_kien: float | None = None
    teptin_ke_hoach_url: str | None = None
    trang_thai: str
    ly_do_tu_choi: str | None = None
    da_dang_ky: bool = False
    trang_thai_dang_ky: str | None = None
    ma_qr: str | None = None
    ghi_chu_dang_ky: str | None = None
    canh_bao_trung_lich: list[ConflictInfo] = []


class RegistrationResult(BaseModel):
    message: str
    ma_dang_ky: int
    ma_hoat_dong: int
    trang_thai: str
    ma_qr: str | None = None
    so_luong_da_dang_ky: int
    so_cho_con_lai: int | None = None
