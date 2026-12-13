from datetime import datetime, date
from decimal import Decimal

from sqlalchemy import (
    BigInteger, Boolean, CheckConstraint, Date, DateTime, ForeignKey,
    Index, Integer, Numeric, String, Text, UniqueConstraint, func, text
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class VaiTro(Base):
    __tablename__ = "vai_tro"
    ma_vai_tro: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    ten_vai_tro: Mapped[str] = mapped_column(String(50), unique=True, nullable=False)
    mo_ta: Mapped[str | None] = mapped_column(Text)

    tai_khoans = relationship("TaiKhoan", back_populates="vai_tro")


class TaiKhoan(Base):
    __tablename__ = "tai_khoan"
    ma_tai_khoan: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    ten_dang_nhap: Mapped[str] = mapped_column(String(50), unique=True, nullable=False)
    email: Mapped[str | None] = mapped_column(String(255))
    mat_khau_bam: Mapped[str] = mapped_column(Text, nullable=False)
    ma_vai_tro: Mapped[int] = mapped_column(ForeignKey("vai_tro.ma_vai_tro"), nullable=False, index=True)
    trang_thai: Mapped[str] = mapped_column(String(20), nullable=False, default="HOAT_DONG")
    thoi_diem_tao: Mapped[datetime] = mapped_column(DateTime, nullable=False, server_default=func.now())

    vai_tro = relationship("VaiTro", back_populates="tai_khoans")
    sinh_vien = relationship("SinhVien", back_populates="tai_khoan", uselist=False)


class ChiDoan(Base):
    __tablename__ = "chi_doan"
    ma_chi_doan: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    ten: Mapped[str] = mapped_column(String(100), nullable=False)
    nam_hoc: Mapped[str] = mapped_column(String(20), nullable=False)
    logo_url: Mapped[str | None] = mapped_column(String(500))
    ma_bi_thu: Mapped[int | None] = mapped_column(ForeignKey("tai_khoan.ma_tai_khoan"), index=True)
    trang_thai: Mapped[str] = mapped_column(String(20), nullable=False, default="HOAT_DONG")

    bi_thu = relationship("TaiKhoan", foreign_keys=[ma_bi_thu])
    sinh_viens = relationship("SinhVien", back_populates="chi_doan")


class SinhVien(Base):
    __tablename__ = "sinh_vien"
    ma_sinh_vien: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    ma_tai_khoan: Mapped[int | None] = mapped_column(ForeignKey("tai_khoan.ma_tai_khoan"), unique=True, index=True)
    mssv: Mapped[str] = mapped_column(String(20), unique=True, nullable=False)
    ho_ten: Mapped[str] = mapped_column(String(100), nullable=False)
    email: Mapped[str | None] = mapped_column(String(150))
    so_dien_thoai: Mapped[str | None] = mapped_column(String(15))
    dia_chi: Mapped[str | None] = mapped_column(String(255))
    ma_lop: Mapped[int | None] = mapped_column(BigInteger)
    ma_chi_doan: Mapped[int | None] = mapped_column(ForeignKey("chi_doan.ma_chi_doan"), index=True)
    ngay_vao_doan: Mapped[date | None] = mapped_column(Date)
    trang_thai_doan: Mapped[str] = mapped_column(String(30), nullable=False, default="DANG_SINH_HOAT")

    tai_khoan = relationship("TaiKhoan", back_populates="sinh_vien")
    chi_doan = relationship("ChiDoan", back_populates="sinh_viens")


class CauLacBo(Base):
    __tablename__ = "cau_lac_bo"
    ma_clb: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    ten: Mapped[str] = mapped_column(String(150), nullable=False)
    mo_ta: Mapped[str | None] = mapped_column(Text)
    su_menh: Mapped[str | None] = mapped_column(Text)
    nhiem_vu: Mapped[str | None] = mapped_column(Text)
    slogan: Mapped[str | None] = mapped_column(String(255))
    loai_hinh: Mapped[str | None] = mapped_column(String(50))
    logo_url: Mapped[str | None] = mapped_column(String(500))
    anh_bia_url: Mapped[str | None] = mapped_column(String(500))
    lien_he: Mapped[str | None] = mapped_column(String(255))
    dia_diem: Mapped[str | None] = mapped_column(String(255))
    ma_chu_nhiem: Mapped[int | None] = mapped_column(ForeignKey("tai_khoan.ma_tai_khoan"), index=True)
    trang_thai: Mapped[str] = mapped_column(String(20), nullable=False, default="HOAT_DONG")


class BanChuyenMon(Base):
    __tablename__ = "ban_chuyen_mon"
    ma_ban: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    ma_clb: Mapped[int] = mapped_column(ForeignKey("cau_lac_bo.ma_clb"), nullable=False, index=True)
    ten_ban: Mapped[str] = mapped_column(String(150), nullable=False)
    mo_ta: Mapped[str | None] = mapped_column(Text)


class ThanhVienCLB(Base):
    __tablename__ = "thanh_vien_clb"
    __table_args__ = (UniqueConstraint("ma_sinh_vien", "ma_clb", name="uq_thanh_vien_clb_sv_clb"),)
    ma_thanh_vien_clb: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    ma_sinh_vien: Mapped[int] = mapped_column(ForeignKey("sinh_vien.ma_sinh_vien"), nullable=False, index=True)
    ma_clb: Mapped[int] = mapped_column(ForeignKey("cau_lac_bo.ma_clb"), nullable=False, index=True)
    ma_ban: Mapped[int | None] = mapped_column(ForeignKey("ban_chuyen_mon.ma_ban"), index=True)
    chuc_vu: Mapped[str | None] = mapped_column(String(50))
    trang_thai: Mapped[str] = mapped_column(String(20), nullable=False, default="DANG_HOAT_DONG")
    ngay_tham_gia: Mapped[date | None] = mapped_column(Date)


class DonGiaNhapCLB(Base):
    __tablename__ = "don_gia_nhap_clb"
    __table_args__ = (
        Index(
            "uq_don_gia_nhap_cho_duyet",
            "ma_sinh_vien",
            "ma_clb",
            unique=True,
            postgresql_where=text("trang_thai = 'CHO_DUYET'"),
        ),
    )
    ma_don: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    ma_sinh_vien: Mapped[int] = mapped_column(ForeignKey("sinh_vien.ma_sinh_vien"), nullable=False, index=True)
    ma_clb: Mapped[int] = mapped_column(ForeignKey("cau_lac_bo.ma_clb"), nullable=False, index=True)
    ly_do: Mapped[str | None] = mapped_column(Text)
    trang_thai: Mapped[str] = mapped_column(String(20), nullable=False, default="CHO_DUYET")
    thoi_diem_gui: Mapped[datetime] = mapped_column(DateTime, nullable=False, server_default=func.now())
    thoi_diem_xu_ly: Mapped[datetime | None] = mapped_column(DateTime)
    ma_nguoi_xu_ly: Mapped[int | None] = mapped_column(ForeignKey("tai_khoan.ma_tai_khoan"), index=True)
    ly_do_tu_choi: Mapped[str | None] = mapped_column(Text)


class KyRenLuyen(Base):
    __tablename__ = "ky_ren_luyen"
    ma_ky_ren_luyen: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    ten: Mapped[str] = mapped_column(String(100), nullable=False)
    nam_hoc: Mapped[str] = mapped_column(String(20), nullable=False)
    hoc_ky: Mapped[str] = mapped_column(String(20), nullable=False)
    trang_thai: Mapped[str] = mapped_column(String(20), nullable=False, default="MO")


class TieuChiRenLuyen(Base):
    __tablename__ = "tieu_chi_ren_luyen"
    ma_tieu_chi: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    ten: Mapped[str] = mapped_column(String(150), nullable=False)
    diem_toi_da: Mapped[Decimal] = mapped_column(Numeric(5, 2), nullable=False)
    mo_ta: Mapped[str | None] = mapped_column(Text)
    thu_tu: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    ma_ky_ren_luyen: Mapped[int | None] = mapped_column(ForeignKey("ky_ren_luyen.ma_ky_ren_luyen"), index=True)


class HoatDong(Base):
    __tablename__ = "hoat_dong"
    __table_args__ = (
        CheckConstraint("thoi_gian_ket_thuc >= thoi_gian_bat_dau", name="ck_hoat_dong_thoi_gian"),
    )
    ma_hoat_dong: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    ma_clb: Mapped[int | None] = mapped_column(ForeignKey("cau_lac_bo.ma_clb"), index=True)
    ma_chi_doan: Mapped[int | None] = mapped_column(ForeignKey("chi_doan.ma_chi_doan"), index=True)
    ma_nguoi_tao: Mapped[int] = mapped_column(ForeignKey("tai_khoan.ma_tai_khoan"), nullable=False, index=True)
    ten: Mapped[str] = mapped_column(String(200), nullable=False)
    mo_ta: Mapped[str | None] = mapped_column(Text)
    thoi_gian_bat_dau: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    thoi_gian_ket_thuc: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    dia_diem: Mapped[str | None] = mapped_column(String(255))
    mo_dang_ky: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    han_dang_ky: Mapped[datetime | None] = mapped_column(DateTime)
    so_luong_toi_da: Mapped[int | None] = mapped_column(Integer)
    diem_ren_luyen_quy_doi: Mapped[Decimal | None] = mapped_column(Numeric(5, 2))
    ma_ky_ren_luyen: Mapped[int | None] = mapped_column(ForeignKey("ky_ren_luyen.ma_ky_ren_luyen"), index=True)
    ma_tieu_chi: Mapped[int | None] = mapped_column(ForeignKey("tieu_chi_ren_luyen.ma_tieu_chi"), index=True)
    anh_bia_url: Mapped[str | None] = mapped_column(String(500))
    frame_minh_chung_url: Mapped[str | None] = mapped_column(String(500))
    tags: Mapped[str | None] = mapped_column(String(255))
    dien_gia: Mapped[str | None] = mapped_column(String(255))
    anh_dien_gia_url: Mapped[str | None] = mapped_column(String(500))
    kinh_phi_du_kien: Mapped[Decimal | None] = mapped_column(Numeric(14, 0))
    teptin_ke_hoach_url: Mapped[str | None] = mapped_column(String(500))
    trang_thai: Mapped[str] = mapped_column(String(30), nullable=False, default="CHO_DUYET")
    ly_do_tu_choi: Mapped[str | None] = mapped_column(Text)


class DangKy(Base):
    __tablename__ = "dang_ky"
    __table_args__ = (UniqueConstraint("ma_sinh_vien", "ma_hoat_dong", name="uq_dang_ky_sv_hd"),)
    ma_dang_ky: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    ma_sinh_vien: Mapped[int] = mapped_column(ForeignKey("sinh_vien.ma_sinh_vien"), nullable=False, index=True)
    ma_hoat_dong: Mapped[int] = mapped_column(ForeignKey("hoat_dong.ma_hoat_dong"), nullable=False, index=True)
    thoi_diem_dang_ky: Mapped[datetime] = mapped_column(DateTime, nullable=False, server_default=func.now())
    trang_thai: Mapped[str] = mapped_column(String(30), nullable=False, default="DA_DANG_KY")
    ma_qr: Mapped[str | None] = mapped_column(String(120), unique=True)
    ghi_chu: Mapped[str | None] = mapped_column(Text)


class PhienQR(Base):
    __tablename__ = "phien_qr"
    ma_phien_qr: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    ma_hoat_dong: Mapped[int] = mapped_column(ForeignKey("hoat_dong.ma_hoat_dong"), nullable=False, index=True)
    ma_xac_thuc_qr: Mapped[str] = mapped_column(Text, unique=True, nullable=False)
    thoi_diem_tao: Mapped[datetime] = mapped_column(DateTime, nullable=False, server_default=func.now())
    thoi_diem_het_han: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    trang_thai: Mapped[str] = mapped_column(String(20), nullable=False, default="DANG_MO")


class DiemDanh(Base):
    __tablename__ = "diem_danh"
    ma_luot_diem_danh: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    ma_dang_ky: Mapped[int] = mapped_column(ForeignKey("dang_ky.ma_dang_ky"), nullable=False, unique=True, index=True)
    ma_phien_qr: Mapped[int] = mapped_column(ForeignKey("phien_qr.ma_phien_qr"), nullable=False, index=True)
    thoi_diem_diem_danh: Mapped[datetime] = mapped_column(DateTime, nullable=False, server_default=func.now())
    phuong_thuc: Mapped[str] = mapped_column(String(30), nullable=False, default="QR")
    trang_thai: Mapped[str] = mapped_column(String(20), nullable=False, default="HOP_LE")


class MinhChung(Base):
    __tablename__ = "minh_chung"
    ma_minh_chung: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    ma_sinh_vien: Mapped[int] = mapped_column(ForeignKey("sinh_vien.ma_sinh_vien"), nullable=False, index=True)
    ma_hoat_dong: Mapped[int | None] = mapped_column(ForeignKey("hoat_dong.ma_hoat_dong"), index=True)
    ma_ky_ren_luyen: Mapped[int | None] = mapped_column(ForeignKey("ky_ren_luyen.ma_ky_ren_luyen"), index=True)
    ma_tieu_chi: Mapped[int | None] = mapped_column(ForeignKey("tieu_chi_ren_luyen.ma_tieu_chi"), index=True)
    duong_dan_tap_tin: Mapped[str] = mapped_column(Text, nullable=False)
    ten_tap_tin: Mapped[str | None] = mapped_column(String(255))
    mo_ta: Mapped[str | None] = mapped_column(Text)
    ngay_cap: Mapped[date | None] = mapped_column(Date)
    don_vi_cap: Mapped[str | None] = mapped_column(String(150))
    trang_thai: Mapped[str] = mapped_column(String(20), nullable=False, default="CHO_DUYET")
    thoi_diem_nop: Mapped[datetime] = mapped_column(DateTime, nullable=False, server_default=func.now())
    ma_nguoi_xac_nhan: Mapped[int | None] = mapped_column(ForeignKey("tai_khoan.ma_tai_khoan"), index=True)
    thoi_diem_xu_ly: Mapped[datetime | None] = mapped_column(DateTime)
    ly_do_tu_choi: Mapped[str | None] = mapped_column(Text)


class DiemRenLuyen(Base):
    __tablename__ = "diem_ren_luyen"
    __table_args__ = (
        UniqueConstraint("ma_sinh_vien", "ma_ky_ren_luyen", name="uq_diem_rl_sv_ky"),
        CheckConstraint("tong_diem >= 0", name="ck_diem_rl_tong_duong"),
    )
    ma_bang_diem: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    ma_sinh_vien: Mapped[int] = mapped_column(ForeignKey("sinh_vien.ma_sinh_vien"), nullable=False, index=True)
    ma_ky_ren_luyen: Mapped[int] = mapped_column(ForeignKey("ky_ren_luyen.ma_ky_ren_luyen"), nullable=False, index=True)
    tong_diem: Mapped[Decimal] = mapped_column(Numeric(5, 2), nullable=False, default=0)
    xep_loai: Mapped[str | None] = mapped_column(String(30))
    trang_thai: Mapped[str] = mapped_column(String(20), nullable=False, default="NHAP")
    ly_do_phan_hoi: Mapped[str | None] = mapped_column(Text)
    ma_nguoi_xac_nhan: Mapped[int | None] = mapped_column(ForeignKey("tai_khoan.ma_tai_khoan"), index=True)
    thoi_diem_xac_nhan: Mapped[datetime | None] = mapped_column(DateTime)


class ChiTietDiemRenLuyen(Base):
    __tablename__ = "chi_tiet_diem_ren_luyen"
    ma_chi_tiet: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    ma_bang_diem: Mapped[int] = mapped_column(ForeignKey("diem_ren_luyen.ma_bang_diem"), nullable=False, index=True)
    ma_tieu_chi: Mapped[int] = mapped_column(ForeignKey("tieu_chi_ren_luyen.ma_tieu_chi"), nullable=False, index=True)
    loai_nguon_diem: Mapped[str] = mapped_column(String(30), nullable=False, default="TU_CHAM")
    ma_du_lieu_nguon: Mapped[int | None] = mapped_column(BigInteger)
    diem_tu_danh_gia: Mapped[Decimal | None] = mapped_column(Numeric(5, 2))
    diem_duoc_xac_nhan: Mapped[Decimal | None] = mapped_column(Numeric(5, 2))
    ma_nguoi_xac_nhan: Mapped[int | None] = mapped_column(ForeignKey("tai_khoan.ma_tai_khoan"), index=True)
    ly_do_dieu_chinh: Mapped[str | None] = mapped_column(Text)
    chi_tiet_muc: Mapped[str | None] = mapped_column(Text)


class YeuCauHoSo(Base):
    __tablename__ = "yeu_cau_ho_so"
    ma_yeu_cau: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    ma_sinh_vien: Mapped[int] = mapped_column(ForeignKey("sinh_vien.ma_sinh_vien"), nullable=False, index=True)
    noi_dung: Mapped[str | None] = mapped_column(Text)
    duong_dan_minh_chung: Mapped[str | None] = mapped_column(Text)
    trang_thai: Mapped[str] = mapped_column(String(20), nullable=False, default="CHO_DUYET")
    thoi_diem_gui: Mapped[datetime] = mapped_column(DateTime, nullable=False, server_default=func.now())
    thoi_diem_xu_ly: Mapped[datetime | None] = mapped_column(DateTime)
    ma_nguoi_xu_ly: Mapped[int | None] = mapped_column(ForeignKey("tai_khoan.ma_tai_khoan"), index=True)


class BaiDangCLB(Base):
    __tablename__ = "bai_dang_clb"
    ma_bai_dang: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    ma_clb: Mapped[int | None] = mapped_column(ForeignKey("cau_lac_bo.ma_clb"), index=True)
    ma_chi_doan: Mapped[int | None] = mapped_column(ForeignKey("chi_doan.ma_chi_doan"), index=True)
    ma_nguoi_tao: Mapped[int] = mapped_column(ForeignKey("tai_khoan.ma_tai_khoan"), nullable=False, index=True)
    tieu_de: Mapped[str] = mapped_column(String(255), nullable=False)
    noi_dung: Mapped[str | None] = mapped_column(Text)
    anh_bia_url: Mapped[str | None] = mapped_column(String(500))
    anh_dinh_kem: Mapped[str | None] = mapped_column(Text)  # JSON array of image URLs
    trang_thai: Mapped[str] = mapped_column(String(20), nullable=False, default="DA_DANG")
    thoi_diem_dang: Mapped[datetime] = mapped_column(DateTime, nullable=False, server_default=func.now())


class ThongBao(Base):
    __tablename__ = "thong_bao"
    ma_thong_bao: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    ma_nguoi_nhan: Mapped[int] = mapped_column(ForeignKey("tai_khoan.ma_tai_khoan"), nullable=False, index=True)
    tieu_de: Mapped[str] = mapped_column(String(255), nullable=False)
    noi_dung: Mapped[str | None] = mapped_column(Text)
    loai: Mapped[str] = mapped_column(String(50), nullable=False, default="HE_THONG")
    da_doc: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    thoi_diem_tao: Mapped[datetime] = mapped_column(DateTime, nullable=False, server_default=func.now())


class AuditLog(Base):
    __tablename__ = "audit_logs"
    ma_log: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    ma_nguoi_thuc_hien: Mapped[int | None] = mapped_column(ForeignKey("tai_khoan.ma_tai_khoan"), index=True)
    hanh_dong: Mapped[str] = mapped_column(String(100), nullable=False)
    doi_tuong: Mapped[str] = mapped_column(String(100), nullable=False)
    ma_doi_tuong: Mapped[str | None] = mapped_column(String(100))
    chi_tiet: Mapped[str | None] = mapped_column(Text)
    thoi_diem: Mapped[datetime] = mapped_column(DateTime, nullable=False, server_default=func.now())


class MaOTP(Base):
    __tablename__ = "ma_otp"
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    ma_tai_khoan: Mapped[int] = mapped_column(ForeignKey("tai_khoan.ma_tai_khoan"), nullable=False, index=True)
    email: Mapped[str] = mapped_column(String(255), nullable=False)
    ma_otp: Mapped[str] = mapped_column(String(10), nullable=False, index=True)
    het_han: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    da_dung: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    thoi_diem_tao: Mapped[datetime] = mapped_column(DateTime, nullable=False, server_default=func.now())


class YeuCauChucVu(Base):
    __tablename__ = "yeu_cau_chuc_vu"
    ma_yeu_cau: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    loai_don_vi: Mapped[str] = mapped_column(String(20), nullable=False)  # CLB | CHI_DOAN
    ma_clb: Mapped[int | None] = mapped_column(ForeignKey("cau_lac_bo.ma_clb"), index=True)
    ma_chi_doan: Mapped[int | None] = mapped_column(ForeignKey("chi_doan.ma_chi_doan"), index=True)
    ma_tai_khoan_gui: Mapped[int] = mapped_column(ForeignKey("tai_khoan.ma_tai_khoan"), nullable=False, index=True)
    ma_tai_khoan_nhan: Mapped[int] = mapped_column(ForeignKey("tai_khoan.ma_tai_khoan"), nullable=False, index=True)
    chuc_vu_de_nghi: Mapped[str] = mapped_column(String(100), nullable=False)
    ly_do: Mapped[str] = mapped_column(Text, nullable=False)
    duong_dan_minh_chung: Mapped[str | None] = mapped_column(Text)
    trang_thai: Mapped[str] = mapped_column(String(20), nullable=False, default="CHO_DUYET")
    ly_do_tu_choi: Mapped[str | None] = mapped_column(Text)
    ma_nguoi_duyet: Mapped[int | None] = mapped_column(ForeignKey("tai_khoan.ma_tai_khoan"), index=True)
    thoi_diem_gui: Mapped[datetime] = mapped_column(DateTime, nullable=False, server_default=func.now())
    thoi_diem_xu_ly: Mapped[datetime | None] = mapped_column(DateTime)


class YeuCauDonVi(Base):
    __tablename__ = "yeu_cau_don_vi"
    ma_yeu_cau: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    loai_yeu_cau: Mapped[str] = mapped_column(String(30), nullable=False)  # THANH_LAP_CLB | TAM_DUNG | MO_LAI | GIAI_THE
    loai_don_vi: Mapped[str] = mapped_column(String(20), nullable=False)  # CLB | CHI_DOAN
    ma_clb: Mapped[int | None] = mapped_column(ForeignKey("cau_lac_bo.ma_clb"), index=True)
    ma_chi_doan: Mapped[int | None] = mapped_column(ForeignKey("chi_doan.ma_chi_doan"), index=True)
    ten_don_vi_de_xuat: Mapped[str | None] = mapped_column(String(150))
    loai_hinh: Mapped[str | None] = mapped_column(String(50))
    mo_ta: Mapped[str | None] = mapped_column(Text)
    ly_do: Mapped[str] = mapped_column(Text, nullable=False)
    duong_dan_ho_so: Mapped[str | None] = mapped_column(String(500))
    ma_nguoi_gui: Mapped[int] = mapped_column(ForeignKey("tai_khoan.ma_tai_khoan"), nullable=False, index=True)
    trang_thai: Mapped[str] = mapped_column(String(20), nullable=False, default="CHO_DUYET")
    ly_do_tu_choi: Mapped[str | None] = mapped_column(Text)
    ma_nguoi_duyet: Mapped[int | None] = mapped_column(ForeignKey("tai_khoan.ma_tai_khoan"), index=True)
    thoi_diem_gui: Mapped[datetime] = mapped_column(DateTime, nullable=False, server_default=func.now())
    thoi_diem_xu_ly: Mapped[datetime | None] = mapped_column(DateTime)
