export type Role = "SINH_VIEN" | "BCN_CLB" | "BCH_LCD" | "ADMIN_DOAN";

export interface AuthUser {
  ma_tai_khoan: number;
  ten_dang_nhap: string;
  vai_tro: Role;
  trang_thai: string;
  ho_ten?: string | null;
  email?: string | null;
  mssv?: string | null;
  ma_sinh_vien?: number | null;
  ma_clb?: number | null;
  ma_chi_doan?: number | null;
  ma_chi_doan_list?: number[];
}

export interface LoginResponse extends AuthUser {
  access_token: string;
  token_type: string;
}

export interface Post {
  ma_bai_dang: number;
  tieu_de: string;
  noi_dung?: string | null;
  anh_bia_url?: string | null;
  thoi_diem_dang: string;
  ten_clb?: string | null;
}

export interface Club {
  ma_clb: number;
  ten: string;
  mo_ta?: string | null;
  loai_hinh?: string | null;
  slogan?: string | null;
  logo_url?: string | null;
  trang_thai: string;
}

export interface ClubDetail extends Club {
  su_menh?: string | null;
  nhiem_vu?: string | null;
  ban_chuyen_mon: { ma_ban: number; ten_ban: string; mo_ta?: string | null }[];
  thanh_vien: { ho_ten: string; mssv: string; chuc_vu?: string | null; ten_ban?: string | null; trang_thai: string }[];
  su_kien: { ma_hoat_dong: number; ten: string; thoi_gian_bat_dau?: string; thoi_gian_ket_thuc?: string; dia_diem?: string | null; trang_thai: string }[];
}

export interface StudentMe {
  ma_sinh_vien: number;
  mssv: string;
  ho_ten: string;
  email?: string | null;
  so_dien_thoai?: string | null;
  dia_chi?: string | null;
  ma_chi_doan?: number | null;
  ten_chi_doan?: string | null;
  ngay_vao_doan?: string | null;
  trang_thai_doan: string;
}

export interface ReviewRequest {
  ma_yeu_cau: number;
  noi_dung?: string | null;
  trang_thai: string;
  thoi_diem_gui: string;
}
