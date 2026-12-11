from datetime import date, datetime
from pydantic import BaseModel, Field


class StudentMe(BaseModel):
    ma_sinh_vien: int
    mssv: str
    ho_ten: str
    email: str | None = None
    so_dien_thoai: str | None = None
    dia_chi: str | None = None
    ma_chi_doan: int | None = None
    ten_chi_doan: str | None = None
    ngay_vao_doan: date | None = None
    trang_thai_doan: str

    class Config:
        from_attributes = True


class StudentMeUpdate(BaseModel):
    so_dien_thoai: str | None = Field(default=None, pattern=r"^\d{10}$")
    email: str | None = None
    dia_chi: str | None = None


class ReviewRequestCreate(BaseModel):
    noi_dung: str | None = None


class ReviewRequestOut(BaseModel):
    ma_yeu_cau: int
    noi_dung: str | None = None
    trang_thai: str
    thoi_diem_gui: datetime

    class Config:
        from_attributes = True
