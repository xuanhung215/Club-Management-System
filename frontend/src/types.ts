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
  anh_urls?: string[];
  thoi_diem_dang: string;
  ten_clb?: string | null;
  logo_url?: string | null;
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
  anh_bia_url?: string | null;
  lien_he?: string | null;
  dia_diem?: string | null;
  ban_chuyen_mon: { ma_ban: number; ten_ban: string; mo_ta?: string | null }[];
  thanh_vien: { ho_ten: string; mssv: string; chuc_vu?: string | null; ten_ban?: string | null; trang_thai: string }[];
  su_kien: { ma_hoat_dong: number; ten: string; thoi_gian_bat_dau?: string; thoi_gian_ket_thuc?: string; dia_diem?: string | null; anh_bia_url?: string | null; trang_thai: string }[];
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
  duong_dan_minh_chung?: string | null;
  trang_thai: string;
  thoi_diem_gui: string;
}

export interface ConflictInfo {
  ma_hoat_dong: number;
  ten: string;
  dia_diem?: string | null;
  thoi_gian_bat_dau: string;
  thoi_gian_ket_thuc: string;
}

export interface EventItem {
  ma_hoat_dong: number;
  ma_clb?: number | null;
  ma_chi_doan?: number | null;
  ma_nguoi_tao: number;
  ten_don_vi: string;
  ten: string;
  mo_ta?: string | null;
  thoi_gian_bat_dau: string;
  thoi_gian_ket_thuc: string;
  dia_diem?: string | null;
  mo_dang_ky: boolean;
  han_dang_ky?: string | null;
  so_luong_toi_da?: number | null;
  so_luong_da_dang_ky: number;
  so_cho_con_lai?: number | null;
  diem_ren_luyen_quy_doi?: number | null;
  ma_ky_ren_luyen?: number | null;
  ten_ky_ren_luyen?: string | null;
  ma_tieu_chi?: number | null;
  ten_tieu_chi?: string | null;
  anh_bia_url?: string | null;
  frame_minh_chung_url?: string | null;
  tags?: string | null;
  dien_gia?: string | null;
  anh_dien_gia_url?: string | null;
  kinh_phi_du_kien?: number | null;
  teptin_ke_hoach_url?: string | null;
  trang_thai: string;
  ly_do_tu_choi?: string | null;
  da_dang_ky: boolean;
  trang_thai_dang_ky?: string | null;
  ma_qr?: string | null;
  ghi_chu_dang_ky?: string | null;
  canh_bao_trung_lich: ConflictInfo[];
}

export interface EventMeta {
  ky_ren_luyen: { ma_ky_ren_luyen: number; ten: string; trang_thai: string }[];
  tieu_chi: { ma_tieu_chi: number; ten: string; diem_toi_da: number; ma_ky_ren_luyen?: number | null }[];
  clubs: { ma_clb: number; ten: string }[];
  chi_doans: { ma_chi_doan: number; ten: string }[];
}

export interface RegistrationResult {
  message: string;
  ma_dang_ky: number;
  ma_hoat_dong: number;
  trang_thai: string;
  ma_qr?: string | null;
  so_luong_da_dang_ky: number;
  so_cho_con_lai?: number | null;
}

export interface MyEventTicket {
  ma_dang_ky: number;
  ma_hoat_dong: number;
  ten: string;
  ten_don_vi: string;
  dia_diem?: string | null;
  thoi_gian_bat_dau: string;
  thoi_gian_ket_thuc: string;
  anh_bia_url?: string | null;
  diem_ren_luyen_quy_doi?: number | null;
  trang_thai_su_kien: string;
  ma_qr?: string | null;
  thoi_diem_dang_ky: string;
  da_diem_danh: boolean;
  thoi_diem_diem_danh?: string | null;
}

export interface MembershipStatus {
  status: "NONE" | "PENDING" | "MEMBER" | "REJECTED";
  chuc_vu?: string | null;
  ten_ban?: string | null;
  ly_do_tu_choi?: string | null;
}

export interface EventAttendanceRow {
  ma_dang_ky: number;
  ma_sinh_vien: number;
  mssv: string;
  ho_ten: string;
  email?: string | null;
  ma_qr?: string | null;
  da_diem_danh: boolean;
  thoi_diem_diem_danh?: string | null;
}

export interface EventAttendanceData {
  ma_hoat_dong: number;
  ten: string;
  trang_thai: string;
  raw_trang_thai: string;
  diem_ren_luyen_quy_doi: number;
  so_luong_dang_ky: number;
  so_luong_diem_danh: number;
  phien_qr?: {
    ma_phien_qr: number;
    ma_xac_thuc_qr: string;
    thoi_diem_tao: string;
    thoi_diem_het_han: string;
    trang_thai: string;
  } | null;
  danh_sach: EventAttendanceRow[];
}

export interface ClubMemberAdmin {
  ma_thanh_vien_clb: number;
  ma_sinh_vien: number;
  mssv: string;
  ho_ten: string;
  email?: string | null;
  so_dien_thoai?: string | null;
  ma_ban?: number | null;
  ten_ban?: string | null;
  chuc_vu?: string | null;
  trang_thai: string;
  ngay_tham_gia?: string | null;
}

export interface ClubApplicationAdmin {
  ma_don: number;
  ma_sinh_vien: number;
  mssv: string;
  ho_ten: string;
  email?: string | null;
  so_dien_thoai?: string | null;
  ly_do?: string | null;
  trang_thai: string;
  thoi_diem_gui: string;
  thoi_diem_xu_ly?: string | null;
  ly_do_tu_choi?: string | null;
}

export interface ClubMembersResponse {
  ma_clb: number;
  ten_clb: string;
  ban_chuyen_mon: { ma_ban: number; ten_ban: string; mo_ta?: string | null }[];
  members: ClubMemberAdmin[];
  applications: ClubApplicationAdmin[];
}

export interface EvidenceItem {
  ma_minh_chung: number;
  ma_sinh_vien?: number;
  ma_hoat_dong?: number | null;
  ten_hoat_dong?: string | null;
  ma_ky_ren_luyen?: number | null;
  ten_ky_ren_luyen?: string | null;
  ma_tieu_chi?: number | null;
  ten_tieu_chi?: string | null;
  duong_dan_tap_tin: string;
  ten_tap_tin?: string | null;
  mo_ta?: string | null;
  ngay_cap?: string | null;
  don_vi_cap?: string | null;
  trang_thai: string;
  thoi_diem_nop: string;
  thoi_diem_xu_ly?: string | null;
  ly_do_tu_choi?: string | null;
}

export interface TrainingScoreCriterion {
  ma_tieu_chi: number;
  thu_tu: number;
  ten: string;
  diem_toi_da: number;
  diem_su_kien: number;
  su_kien_cong_diem: { ma_hoat_dong: number; ten: string; diem: number }[];
  diem_tu_danh_gia: number;
  tong_tu_cham: number;
  diem_duoc_xac_nhan?: number | null;
  ly_do_dieu_chinh?: string | null;
  chi_tiet_muc: Record<string, number>;
  so_minh_chung: number;
}

export interface TrainingScoreData {
  sinh_vien: {
    ma_sinh_vien: number;
    mssv: string;
    ho_ten: string;
    ten_chi_doan?: string | null;
  };
  ky_hien_tai: {
    ma_ky_ren_luyen: number;
    ten: string;
    nam_hoc: string;
    hoc_ky: string;
    trang_thai: string;
  };
  danh_sach_ky: { ma_ky_ren_luyen: number; ten: string; trang_thai: string }[];
  trang_thai: string;
  ly_do_phan_hoi?: string | null;
  tong_diem_tu_cham: number;
  tong_diem: number;
  xep_loai: string;
  thoi_diem_xac_nhan?: string | null;
  tieu_chi: TrainingScoreCriterion[];
  minh_chung?: EvidenceItem[];
}

export interface ClassScoreSummary {
  ma_chi_doan: number;
  ten: string;
  total_students: number;
  lcd_approved_count: number;
  cho_doan_count: number;
  finalized_count: number;
  ready_to_submit: boolean;
  ready_to_finalize: boolean;
}

export interface ManageStudentScoreRow {
  ma_sinh_vien: number;
  mssv: string;
  ho_ten: string;
  ma_chi_doan?: number | null;
  ten_chi_doan?: string | null;
  trang_thai: string;
  tong_diem: number;
  xep_loai?: string | null;
  so_minh_chung_cho_duyet: number;
}
