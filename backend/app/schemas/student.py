from datetime import date, datetime
from pydantic import BaseModel, EmailStr, Field, field_validator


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
    email: EmailStr | None = None
    dia_chi: str | None = None

    @field_validator("so_dien_thoai", "email", "dia_chi", mode="before")
    @classmethod
    def empty_str_to_none(cls, v):
        if isinstance(v, str):
            v = v.strip()
            return v or None
        return v


class ReviewRequestCreate(BaseModel):
    noi_dung: str = Field(..., min_length=1, max_length=2000)
    duong_dan_minh_chung: str | None = None

    @field_validator("noi_dung", mode="before")
    @classmethod
    def strip_content(cls, v):
        if isinstance(v, str):
            return v.strip()
        return v


class ReviewRequestOut(BaseModel):
    ma_yeu_cau: int
    noi_dung: str | None = None
    duong_dan_minh_chung: str | None = None
    trang_thai: str
    thoi_diem_gui: datetime

    class Config:
        from_attributes = True


class ReviewRequestAction(BaseModel):
    action: str  # APPROVE | REJECT
    ly_do: str | None = None
