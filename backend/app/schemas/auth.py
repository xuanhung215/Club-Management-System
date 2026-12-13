from pydantic import BaseModel


class LoginRequest(BaseModel):
    identifier: str
    password: str
    expected_role: str | None = None


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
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
    ma_chi_doan_list: list[int] = []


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
    ma_chi_doan_list: list[int] = []


class ChangePasswordRequest(BaseModel):
    old_password: str
    new_password: str


class UpdateMyEmailRequest(BaseModel):
    email: str


class ForgotPasswordRequest(BaseModel):
    identifier: str


class ResetPasswordRequest(BaseModel):
    identifier: str
    otp: str
    new_password: str


class MessageResponse(BaseModel):
    message: str
