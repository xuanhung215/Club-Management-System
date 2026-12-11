import axios from "axios";

export const ROLE_LABELS: Record<string, string> = {
  SINH_VIEN: "Sinh viên",
  BCN_CLB: "Ban Chủ Nhiệm CLB",
  BCH_LCD: "BCH LCĐ / Bí thư Chi đoàn",
  ADMIN_DOAN: "BCH Đoàn Học viện",
};

export const CLUB_CATEGORY_LABELS: Record<string, string> = {
  HOC_THUAT: "Học thuật",
  TRUYEN_THONG: "Truyền thông",
  TINH_NGUYEN: "Tình nguyện",
  VAN_HOA: "Văn hóa - Nghệ thuật",
  THE_THAO: "Thể thao",
};

export const STATUS_LABELS: Record<string, string> = {
  HOAT_DONG: "Đang hoạt động",
  DANG_HOAT_DONG: "Đang hoạt động",
  TAM_DUNG: "Tạm dừng",
  KHOA: "Đã khóa",
  DANG_SINH_HOAT: "Đang sinh hoạt Đoàn",
  CHO_DUYET: "Đang chờ duyệt",
  DA_DUYET: "Đã duyệt",
  TU_CHOI: "Từ chối",
  YEU_CAU_SUA: "Yêu cầu chỉnh sửa",
  DANG_DIEN_RA: "Đang diễn ra",
  DA_CHOT: "Đã chốt",
  DA_KET_THUC: "Đã kết thúc",
  DA_HUY: "Đã hủy",
};

export function formatStatus(code?: string | null): string {
  if (!code) return "-";
  return STATUS_LABELS[code] || code;
}

export function formatClubCategory(code?: string | null): string {
  if (!code) return "Khác";
  return CLUB_CATEGORY_LABELS[code] || code;
}

export function getErrorMessage(err: unknown, fallback: string): string {
  if (axios.isAxiosError(err)) {
    const detail = err.response?.data?.detail;
    if (typeof detail === "string" && detail.trim()) return detail;
    if (Array.isArray(detail) && detail.length > 0) {
      const first = detail[0];
      if (typeof first?.msg === "string") return first.msg;
    }
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}
