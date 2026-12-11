from pydantic import BaseModel


class LoginRequest(BaseModel):
    identifier: str
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    vai_tro: str
    ma_tai_khoan: int
    ho_ten: str | None = None
    ma_sinh_vien: int | None = None
    ma_clb: int | None = None
    ma_chi_doan: int | None = None


class UserMe(BaseModel):
    ma_tai_khoan: int
    ten_dang_nhap: str
    vai_tro: str
    trang_thai: str
    ho_ten: str | None = None
    email: str | None = None
    mssv: str | None = None
    ma_sinh_vien: int | None = None
    ma_clb: int | None = None
    ma_chi_doan: int | None = None


class ChangePasswordRequest(BaseModel):
    old_password: str
    new_password: str


class ForgotPasswordRequest(BaseModel):
    identifier: str


class MessageResponse(BaseModel):
    message: str
