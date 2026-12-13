import { useCallback, useEffect, useState } from "react";
import { api, resolveMediaUrl, uploadImage } from "../api";
import { useAuth } from "../auth";
import type { EventItem, EventMeta } from "../types";
import { formatStatus, getErrorMessage } from "../utils/labels";

function toLocalInput(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function statusPillClass(st: string): string {
  switch (st) {
    case "DA_DANG_TAI":
      return "bg-[#A3F06D] text-gray-900 border-gray-700";
    case "DA_DUYET":
      return "bg-sky-200 text-sky-900 border-sky-600";
    case "DANG_DIEN_RA":
      return "bg-[#34B233] text-gray-900 border-gray-700";
    case "CHO_DUYET":
      return "bg-[#FDE047] text-gray-900 border-gray-700";
    case "YEU_CAU_SUA":
      return "bg-orange-200 text-orange-900 border-orange-500";
    case "TU_CHOI":
    case "DA_HUY":
      return "bg-ptit-pink text-ptit-red border-ptit-salmon";
    default:
      return "bg-gray-200 text-gray-800 border-gray-400";
  }
}

interface FormState {
  ten: string;
  mo_ta: string;
  thoi_gian_bat_dau: string;
  thoi_gian_ket_thuc: string;
  han_dang_ky: string;
  dia_diem: string;
  so_luong_toi_da: string;
  diem_ren_luyen_quy_doi: string;
  ma_ky_ren_luyen: string;
  ma_tieu_chi: string;
  anh_bia_url: string;
  tags: string;
  dien_gia: string;
  anh_dien_gia_url: string;
  kinh_phi_du_kien: string;
  teptin_ke_hoach_url: string;
  mo_dang_ky: boolean;
}

const EMPTY_FORM: FormState = {
  ten: "",
  mo_ta: "",
  thoi_gian_bat_dau: "",
  thoi_gian_ket_thuc: "",
  han_dang_ky: "",
  dia_diem: "",
  so_luong_toi_da: "100",
  diem_ren_luyen_quy_doi: "5",
  ma_ky_ren_luyen: "",
  ma_tieu_chi: "",
  anh_bia_url: "",
  tags: "",
  dien_gia: "",
  anh_dien_gia_url: "",
  kinh_phi_du_kien: "",
  teptin_ke_hoach_url: "",
  mo_dang_ky: true,
};

export default function AdminEventsPage() {
  const { user } = useAuth();
  const role = user?.vai_tro || "";
  const canReview = role === "BCH_LCD" || role === "ADMIN_DOAN";

  const [events, setEvents] = useState<EventItem[]>([]);
  const [meta, setMeta] = useState<EventMeta | null>(null);
  const [statusFilter, setStatusFilter] = useState("");
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [bannerMsg, setBannerMsg] = useState("");
  const [bannerErr, setBannerErr] = useState("");

  // Modal tạo / sửa sự kiện
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [formErr, setFormErr] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [uploadingSpeaker, setUploadingSpeaker] = useState(false);
  const [uploadingPlan, setUploadingPlan] = useState(false);

  // Modal duyệt / yêu cầu sửa / từ chối / hủy sự kiện
  const [actionModal, setActionModal] = useState<{
    ev: EventItem;
    mode: "REQUEST_EDIT" | "REJECT" | "CANCEL_EVENT";
  } | null>(null);
  const [actionReason, setActionReason] = useState("");
  const [actionErr, setActionErr] = useState("");
  const [actionBusy, setActionBusy] = useState(false);

  // Modal Đăng tải sự kiện (bước cuối quy trình 2.3.1: tải frame minh chứng, ảnh bìa, nội dung -> Đăng tải)
  const [publishModal, setPublishModal] = useState<EventItem | null>(null);
  const [publishForm, setPublishForm] = useState({
    mo_ta: "",
    anh_bia_url: "",
    frame_minh_chung_url: "",
    tags: "",
    dien_gia: "",
  });
  const [publishBusy, setPublishBusy] = useState(false);
  const [publishErr, setPublishErr] = useState("");
  const [uploadingFrame, setUploadingFrame] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    const params: Record<string, string> = { scope: "MANAGE" };
    if (statusFilter) params.trang_thai = statusFilter;
    if (q.trim()) params.q = q.trim();
    api
      .get<EventItem[]>("/events", { params })
      .then((r) => setEvents(r.data))
      .catch((e) => setBannerErr(getErrorMessage(e, "Không tải được danh sách sự kiện.")))
      .finally(() => setLoading(false));
  }, [statusFilter, q]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    api
      .get<EventMeta>("/events/meta")
      .then((r) => setMeta(r.data))
      .catch(() => {});
  }, []);

  const openCreate = () => {
    const defaultKy = meta?.ky_ren_luyen.find((k) => k.trang_thai === "MO")?.ma_ky_ren_luyen;
    const defaultTc = meta?.tieu_chi.find((t) => t.ma_ky_ren_luyen === defaultKy)?.ma_tieu_chi;
    setEditingId(null);
    setForm({
      ...EMPTY_FORM,
      ma_ky_ren_luyen: defaultKy ? String(defaultKy) : "",
      ma_tieu_chi: defaultTc ? String(defaultTc) : "",
    });
    setFormErr("");
    setFormOpen(true);
  };

  const openEdit = (ev: EventItem) => {
    setEditingId(ev.ma_hoat_dong);
    setForm({
      ten: ev.ten,
      mo_ta: ev.mo_ta || "",
      thoi_gian_bat_dau: toLocalInput(ev.thoi_gian_bat_dau),
      thoi_gian_ket_thuc: toLocalInput(ev.thoi_gian_ket_thuc),
      han_dang_ky: toLocalInput(ev.han_dang_ky),
      dia_diem: ev.dia_diem || "",
      so_luong_toi_da: ev.so_luong_toi_da != null ? String(ev.so_luong_toi_da) : "",
      diem_ren_luyen_quy_doi: ev.diem_ren_luyen_quy_doi != null ? String(ev.diem_ren_luyen_quy_doi) : "",
      ma_ky_ren_luyen: ev.ma_ky_ren_luyen != null ? String(ev.ma_ky_ren_luyen) : "",
      ma_tieu_chi: ev.ma_tieu_chi != null ? String(ev.ma_tieu_chi) : "",
      anh_bia_url: ev.anh_bia_url || "",
      tags: ev.tags || "",
      dien_gia: ev.dien_gia || "",
      anh_dien_gia_url: ev.anh_dien_gia_url || "",
      kinh_phi_du_kien: ev.kinh_phi_du_kien != null ? String(ev.kinh_phi_du_kien) : "",
      teptin_ke_hoach_url: ev.teptin_ke_hoach_url || "",
      mo_dang_ky: ev.mo_dang_ky,
    });
    setFormErr("");
    setFormOpen(true);
  };

  const submitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr("");
    setSaving(true);
    try {
      const payload = {
        ten: form.ten.trim(),
        mo_ta: form.mo_ta.trim() || null,
        thoi_gian_bat_dau: form.thoi_gian_bat_dau,
        thoi_gian_ket_thuc: form.thoi_gian_ket_thuc,
        han_dang_ky: form.han_dang_ky || null,
        dia_diem: form.dia_diem.trim(),
        so_luong_toi_da: form.so_luong_toi_da ? Number(form.so_luong_toi_da) : null,
        diem_ren_luyen_quy_doi: form.diem_ren_luyen_quy_doi ? Number(form.diem_ren_luyen_quy_doi) : null,
        ma_ky_ren_luyen: form.ma_ky_ren_luyen ? Number(form.ma_ky_ren_luyen) : null,
        ma_tieu_chi: form.ma_tieu_chi ? Number(form.ma_tieu_chi) : null,
        anh_bia_url: form.anh_bia_url.trim() || null,
        tags: form.tags.trim() || null,
        dien_gia: form.dien_gia.trim() || null,
        anh_dien_gia_url: form.anh_dien_gia_url.trim() || null,
        kinh_phi_du_kien: form.kinh_phi_du_kien ? Number(form.kinh_phi_du_kien) : null,
        teptin_ke_hoach_url: form.teptin_ke_hoach_url.trim() || null,
        mo_dang_ky: form.mo_dang_ky,
      };
      if (editingId) {
        await api.put(`/events/${editingId}`, payload);
        setBannerMsg("Đã cập nhật sự kiện thành công.");
      } else {
        await api.post("/events", payload);
        setBannerMsg(
          role === "BCN_CLB"
            ? "Đã tạo kế hoạch sự kiện và gửi BCH LCĐ xét duyệt."
            : role === "BCH_LCD"
            ? "Đã tạo kế hoạch sự kiện và gửi Ban Chấp hành Đoàn Học viện xét duyệt."
            : "Đã tạo sự kiện (Đã duyệt). Bạn có thể bấm 'Đăng tải sự kiện' để công bố lên cổng sinh viên."
        );
      }
      setBannerErr("");
      setFormOpen(false);
      load();
    } catch (err: unknown) {
      setFormErr(getErrorMessage(err, "Lưu sự kiện thất bại."));
    } finally {
      setSaving(false);
    }
  };

  const approveEvent = async (ev: EventItem) => {
    setBannerMsg("");
    setBannerErr("");
    try {
      await api.post(`/events/${ev.ma_hoat_dong}/review`, { action: "APPROVE" });
      setBannerMsg(
        `Đã phê duyệt kế hoạch "${ev.ten}". Đơn vị tổ chức có thể tải ảnh/frame minh chứng và bấm Đăng tải sự kiện.`
      );
      load();
    } catch (err: unknown) {
      setBannerErr(getErrorMessage(err, "Phê duyệt thất bại."));
    }
  };

  const openPublishModal = (ev: EventItem) => {
    setPublishModal(ev);
    setPublishForm({
      mo_ta: ev.mo_ta || "",
      anh_bia_url: ev.anh_bia_url || "",
      frame_minh_chung_url: ev.frame_minh_chung_url || "",
      tags: ev.tags || "",
      dien_gia: ev.dien_gia || "",
    });
    setPublishErr("");
  };

  const submitPublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!publishModal) return;
    setPublishBusy(true);
    setPublishErr("");
    try {
      await api.post(`/events/${publishModal.ma_hoat_dong}/publish`, {
        mo_ta: publishForm.mo_ta.trim() || null,
        anh_bia_url: publishForm.anh_bia_url.trim() || null,
        frame_minh_chung_url: publishForm.frame_minh_chung_url.trim() || null,
        tags: publishForm.tags.trim() || null,
        dien_gia: publishForm.dien_gia.trim() || null,
      });
      setBannerMsg(`Đã đăng tải sự kiện "${publishModal.ten}" lên cổng Sinh viên!`);
      setBannerErr("");
      setPublishModal(null);
      load();
    } catch (err: unknown) {
      setPublishErr(getErrorMessage(err, "Đăng tải sự kiện thất bại."));
    } finally {
      setPublishBusy(false);
    }
  };

  const submitActionModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionModal) return;
    setActionErr("");
    if (actionModal.mode !== "CANCEL_EVENT" && !actionReason.trim()) {
      setActionErr("Vui lòng nhập lý do cụ thể.");
      return;
    }
    setActionBusy(true);
    try {
      if (actionModal.mode === "CANCEL_EVENT") {
        await api.post(`/events/${actionModal.ev.ma_hoat_dong}/cancel-event`, {
          ly_do: actionReason.trim() || null,
        });
        setBannerMsg(`Đã hủy sự kiện "${actionModal.ev.ten}".`);
      } else {
        await api.post(`/events/${actionModal.ev.ma_hoat_dong}/review`, {
          action: actionModal.mode,
          ly_do: actionReason.trim(),
        });
        setBannerMsg(
          actionModal.mode === "REJECT"
            ? `Đã từ chối sự kiện "${actionModal.ev.ten}".`
            : `Đã gửi yêu cầu chỉnh sửa cho sự kiện "${actionModal.ev.ten}".`
        );
      }
      setBannerErr("");
      setActionModal(null);
      setActionReason("");
      load();
    } catch (err: unknown) {
      setActionErr(getErrorMessage(err, "Thao tác thất bại."));
    } finally {
      setActionBusy(false);
    }
  };

  const canEditEvent = (ev: EventItem) => {
    if (ev.trang_thai === "DA_CHOT" || ev.trang_thai === "DA_HUY") return false;
    if (role === "ADMIN_DOAN") return true;
    if (role === "BCN_CLB") return ev.ma_clb === user?.ma_clb;
    if (role === "BCH_LCD") return ev.ma_nguoi_tao === user?.ma_tai_khoan || (ev.ma_chi_doan != null && (user?.ma_chi_doan_list || []).includes(ev.ma_chi_doan));
    return false;
  };

  const canReviewThisEvent = (ev: EventItem) => {
    if (ev.trang_thai !== "CHO_DUYET" && ev.trang_thai !== "YEU_CAU_SUA") return false;
    if (role === "ADMIN_DOAN") return true;
    // Theo quy trình 2.3.1: BCH LCĐ chỉ duyệt sự kiện CLB, sự kiện cấp LCĐ do BCH Đoàn Học viện duyệt
    if (role === "BCH_LCD") return ev.ma_clb != null;
    return false;
  };

  // KPI counters
  const countPending = events.filter((e) => e.trang_thai === "CHO_DUYET").length;
  const countApproved = events.filter(
    (e) => e.trang_thai === "DA_DUYET" || e.trang_thai === "DA_DANG_TAI" || e.trang_thai === "DANG_DIEN_RA"
  ).length;
  const countNeedsEdit = events.filter((e) => e.trang_thai === "YEU_CAU_SUA" || e.trang_thai === "TU_CHOI").length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-ptit-red uppercase">
            {canReview ? "Quản lý & Phê duyệt Sự kiện" : "Quản lý Sự kiện Câu lạc bộ"}
          </h1>
          <p className="text-sm text-gray-600 mt-0.5">
            {canReview
              ? "Xét duyệt kế hoạch sự kiện từ các CLB (tự động kiểm tra trùng lịch & địa điểm) và quản lý sự kiện đơn vị."
              : "Tạo kế hoạch sự kiện gửi duyệt, theo dõi trạng thái phê duyệt và số lượng sinh viên đăng ký."}
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="bg-ptit-red hover:bg-ptit-redDark text-white font-bold text-sm px-5 py-2.5 rounded-full shadow-sm transition"
        >
          + Tạo sự kiện mới
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard label="Tổng số sự kiện" value={events.length} tone="red" />
        <KpiCard label="Đang chờ duyệt" value={countPending} tone="yellow" />
        <KpiCard label="Đã duyệt / Đang diễn ra" value={countApproved} tone="green" />
        <KpiCard label="Yêu cầu sửa / Từ chối" value={countNeedsEdit} tone="pink" />
      </div>

      {/* Thanh lọc & tìm kiếm */}
      <div className="flex flex-wrap items-center gap-3 bg-white border border-gray-300 rounded-2xl p-3.5">
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="border border-gray-400 rounded-xl px-3 py-2 text-sm bg-white font-medium focus:outline-none focus:border-ptit-red"
        >
          <option value="">Tất cả trạng thái</option>
          <option value="CHO_DUYET">Đang chờ duyệt</option>
          <option value="DA_DUYET">Đã duyệt (Chờ đăng tải)</option>
          <option value="DA_DANG_TAI">Đã đăng tải</option>
          <option value="DANG_DIEN_RA">Đang diễn ra</option>
          <option value="DA_KET_THUC">Đã kết thúc</option>
          <option value="YEU_CAU_SUA">Yêu cầu chỉnh sửa</option>
          <option value="TU_CHOI">Từ chối</option>
          <option value="DA_HUY">Đã hủy</option>
          <option value="DA_CHOT">Đã chốt</option>
        </select>

        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Tìm theo tên sự kiện hoặc địa điểm..."
          className="flex-1 min-w-[220px] border border-gray-400 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:border-ptit-red"
        />
      </div>

      {bannerErr && (
        <div className="bg-ptit-pink/60 border border-ptit-salmon text-ptit-red rounded-xl px-4 py-3 text-sm font-medium">
          {bannerErr}
        </div>
      )}
      {bannerMsg && (
        <div className="bg-green-50 border border-green-300 text-green-800 rounded-xl px-4 py-3 text-sm font-medium">
          {bannerMsg}
        </div>
      )}

      {/* Bảng danh sách sự kiện */}
      <div className="bg-white border border-gray-300 rounded-2xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-ptit-pink text-gray-900 font-extrabold text-xs uppercase">
              <tr>
                <th className="py-3.5 px-4">Sự kiện & Đơn vị</th>
                <th className="py-3.5 px-4">Thời gian & Địa điểm</th>
                <th className="py-3.5 px-4">Chỉ tiêu / ĐRL</th>
                <th className="py-3.5 px-4">Trạng thái</th>
                <th className="py-3.5 px-4 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-gray-500">
                    Đang tải danh sách sự kiện...
                  </td>
                </tr>
              ) : events.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-gray-500">
                    Chưa có sự kiện nào trong danh sách.
                  </td>
                </tr>
              ) : (
                events.map((ev) => (
                  <tr key={ev.ma_hoat_dong} className="hover:bg-ptit-surface/70 align-top">
                    <td className="py-3.5 px-4 max-w-xs">
                      <div className="font-extrabold text-gray-900">{ev.ten}</div>
                      <div className="text-xs font-semibold text-ptit-red mt-0.5">{ev.ten_don_vi}</div>
                      {(ev.kinh_phi_du_kien != null || ev.teptin_ke_hoach_url) && (
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px]">
                          {ev.kinh_phi_du_kien != null && (
                            <span className="bg-blue-50 border border-blue-200 text-blue-800 font-bold px-2 py-0.5 rounded-md">
                              Dự trù: {ev.kinh_phi_du_kien.toLocaleString("vi-VN")} đ
                            </span>
                          )}
                          {ev.teptin_ke_hoach_url && (
                            <a
                              href={resolveMediaUrl(ev.teptin_ke_hoach_url) || "#"}
                              target="_blank"
                              rel="noreferrer"
                              className="text-ptit-red font-bold hover:underline"
                            >
                              📄 Xem tệp kế hoạch / Dự trù ↗
                            </a>
                          )}
                        </div>
                      )}
                      {ev.ly_do_tu_choi && (
                        <div className="mt-1.5 text-xs bg-ptit-pink/50 text-ptit-redDark rounded-lg px-2.5 py-1.5">
                          <strong>Ghi chú/Lý do:</strong> {ev.ly_do_tu_choi}
                        </div>
                      )}
                      {ev.canh_bao_trung_lich.length > 0 && (
                        <div className="mt-1.5 text-xs bg-amber-100 border border-amber-400 text-amber-900 rounded-lg px-2.5 py-1.5 font-semibold">
                          ⚠ Trùng lịch & địa điểm với: {ev.canh_bao_trung_lich.map((c) => c.ten).join(", ")}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-gray-700 space-y-1 whitespace-nowrap">
                      <div>
                        <strong>Bắt đầu:</strong> {new Date(ev.thoi_gian_bat_dau).toLocaleString("vi-VN")}
                      </div>
                      <div>
                        <strong>Kết thúc:</strong> {new Date(ev.thoi_gian_ket_thuc).toLocaleString("vi-VN")}
                      </div>
                      <div>
                        <strong>Địa điểm:</strong> {ev.dia_diem || "-"}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-gray-700 space-y-1 whitespace-nowrap">
                      <div>
                        <strong>Đăng ký:</strong> {ev.so_luong_da_dang_ky} / {ev.so_luong_toi_da ?? "∞"}
                      </div>
                      <div>
                        <strong>ĐRL:</strong> {ev.diem_ren_luyen_quy_doi != null ? `+${ev.diem_ren_luyen_quy_doi} đ` : "-"}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span
                        className={`inline-block text-xs font-extrabold px-3 py-1 rounded-full border ${statusPillClass(
                          ev.trang_thai
                        )}`}
                      >
                        {formatStatus(ev.trang_thai)}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="flex flex-wrap justify-end gap-1.5">
                        {canReviewThisEvent(ev) && (
                          <>
                            <button
                              type="button"
                              onClick={() => approveEvent(ev)}
                              className="bg-green-600 hover:bg-green-700 text-white text-xs font-bold px-3 py-1.5 rounded-lg transition"
                            >
                              Phê duyệt
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setActionModal({ ev, mode: "REQUEST_EDIT" });
                                setActionReason("");
                                setActionErr("");
                              }}
                              className="bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold px-3 py-1.5 rounded-lg transition"
                            >
                              Yêu cầu sửa
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setActionModal({ ev, mode: "REJECT" });
                                setActionReason("");
                                setActionErr("");
                              }}
                              className="bg-ptit-red hover:bg-ptit-redDark text-white text-xs font-bold px-3 py-1.5 rounded-lg transition"
                            >
                              Từ chối
                            </button>
                          </>
                        )}

                        {ev.trang_thai === "DA_DUYET" && canEditEvent(ev) && (
                          <button
                            type="button"
                            onClick={() => openPublishModal(ev)}
                            className="bg-ptit-red hover:bg-ptit-redDark text-white text-xs font-bold px-3 py-1.5 rounded-lg shadow-xs transition"
                          >
                            Đăng tải sự kiện
                          </button>
                        )}

                        {canEditEvent(ev) && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEdit(ev)}
                              className="border border-gray-500 hover:bg-gray-100 text-gray-800 text-xs font-bold px-3 py-1.5 rounded-lg transition"
                            >
                              Sửa
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setActionModal({ ev, mode: "CANCEL_EVENT" });
                                setActionReason("");
                                setActionErr("");
                              }}
                              className="border border-ptit-red text-ptit-red hover:bg-ptit-pink/40 text-xs font-bold px-3 py-1.5 rounded-lg transition"
                            >
                              Hủy SK
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Tạo / Sửa Sự kiện */}
      {formOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl p-6 space-y-4 my-8">
            <div className="flex items-center justify-between border-b pb-3">
              <h2 className="text-lg font-extrabold text-ptit-red uppercase">
                {editingId ? "Chỉnh sửa sự kiện" : "Tạo kế hoạch sự kiện mới"}
              </h2>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="text-gray-500 hover:text-gray-800 font-bold text-lg"
              >
                ✕
              </button>
            </div>

            <form onSubmit={submitForm} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Tên sự kiện *</label>
                <input
                  required
                  value={form.ten}
                  onChange={(e) => setForm({ ...form, ten: e.target.value })}
                  placeholder="Ví dụ: Workshop Kỹ năng thiết kế truyền thông 2026"
                  className="w-full border border-gray-400 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:border-ptit-red"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Thời gian bắt đầu *</label>
                  <input
                    type="datetime-local"
                    required
                    value={form.thoi_gian_bat_dau}
                    onChange={(e) => setForm({ ...form, thoi_gian_bat_dau: e.target.value })}
                    className="w-full border border-gray-400 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-ptit-red"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Thời gian kết thúc *</label>
                  <input
                    type="datetime-local"
                    required
                    value={form.thoi_gian_ket_thuc}
                    onChange={(e) => setForm({ ...form, thoi_gian_ket_thuc: e.target.value })}
                    className="w-full border border-gray-400 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-ptit-red"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Hạn chót đăng ký</label>
                  <input
                    type="datetime-local"
                    value={form.han_dang_ky}
                    onChange={(e) => setForm({ ...form, han_dang_ky: e.target.value })}
                    className="w-full border border-gray-400 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-ptit-red"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Địa điểm *</label>
                  <input
                    required
                    value={form.dia_diem}
                    onChange={(e) => setForm({ ...form, dia_diem: e.target.value })}
                    placeholder="Ví dụ: Hội trường A - PTIT HCM"
                    className="w-full border border-gray-400 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:border-ptit-red"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Số lượng tối đa</label>
                  <input
                    type="number"
                    min={1}
                    value={form.so_luong_toi_da}
                    onChange={(e) => setForm({ ...form, so_luong_toi_da: e.target.value })}
                    className="w-full border border-gray-400 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:border-ptit-red"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Điểm rèn luyện quy đổi</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="0.5"
                    value={form.diem_ren_luyen_quy_doi}
                    onChange={(e) => setForm({ ...form, diem_ren_luyen_quy_doi: e.target.value })}
                    className="w-full border border-gray-400 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:border-ptit-red"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Dự trù kinh phí (VNĐ)</label>
                  <input
                    type="number"
                    min={0}
                    step={10000}
                    value={form.kinh_phi_du_kien}
                    onChange={(e) => setForm({ ...form, kinh_phi_du_kien: e.target.value })}
                    placeholder="VD: 2000000"
                    className="w-full border border-gray-400 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:border-ptit-red"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    Tệp kế hoạch & Dự trù ngân sách (PDF / Ảnh ≤ 5MB)
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="cursor-pointer border border-ptit-red text-ptit-red hover:bg-ptit-pink/40 text-xs font-bold px-3.5 py-2 rounded-xl transition">
                      {uploadingPlan ? "Đang tải lên..." : "📄 Tải tệp kế hoạch (PDF/Ảnh)"}
                      <input
                        type="file"
                        accept=".pdf,image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          setUploadingPlan(true);
                          setFormErr("");
                          try {
                            const url = await uploadImage(f, "events");
                            setForm((p) => ({ ...p, teptin_ke_hoach_url: url }));
                          } catch (errObj: unknown) {
                            setFormErr(getErrorMessage(errObj, "Tải tệp kế hoạch thất bại."));
                          } finally {
                            setUploadingPlan(false);
                          }
                        }}
                      />
                    </label>
                    {form.teptin_ke_hoach_url && (
                      <a
                        href={resolveMediaUrl(form.teptin_ke_hoach_url) || "#"}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs font-bold text-green-700 hover:underline"
                      >
                        ✓ Đã đính kèm (Xem) ↗
                      </a>
                    )}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Kỳ rèn luyện (chỉ kỳ đang mở)</label>
                  <select
                    value={form.ma_ky_ren_luyen}
                    onChange={(e) => {
                      const nextKy = e.target.value;
                      const firstTc = meta?.tieu_chi.find((t) => String(t.ma_ky_ren_luyen) === nextKy)?.ma_tieu_chi;
                      setForm({
                        ...form,
                        ma_ky_ren_luyen: nextKy,
                        ma_tieu_chi: firstTc ? String(firstTc) : "",
                      });
                    }}
                    className="w-full border border-gray-400 rounded-xl px-3 py-2 text-sm bg-white focus:outline-none focus:border-ptit-red"
                  >
                    <option value="">-- Chọn kỳ đang mở --</option>
                    {meta?.ky_ren_luyen
                      .filter((k) => k.trang_thai === "MO" || String(k.ma_ky_ren_luyen) === form.ma_ky_ren_luyen)
                      .map((k) => (
                        <option key={k.ma_ky_ren_luyen} value={k.ma_ky_ren_luyen}>
                          {k.ten} {k.trang_thai === "MO" ? "(Đang mở)" : "(Đã đóng)"}
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Tiêu chí ĐRL (theo kỳ đã chọn)</label>
                  <select
                    value={form.ma_tieu_chi}
                    onChange={(e) => setForm({ ...form, ma_tieu_chi: e.target.value })}
                    className="w-full border border-gray-400 rounded-xl px-3 py-2 text-sm bg-white focus:outline-none focus:border-ptit-red"
                  >
                    <option value="">-- Chọn tiêu chí --</option>
                    {meta?.tieu_chi
                      .filter((t) => !form.ma_ky_ren_luyen || String(t.ma_ky_ren_luyen) === form.ma_ky_ren_luyen)
                      .map((t) => (
                        <option key={t.ma_tieu_chi} value={t.ma_tieu_chi}>
                          {t.ten}
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Mô tả chi tiết</label>
                <textarea
                  rows={3}
                  value={form.mo_ta}
                  onChange={(e) => setForm({ ...form, mo_ta: e.target.value })}
                  placeholder="Nội dung chương trình, đối tượng tham gia, lưu ý..."
                  className="w-full border border-gray-400 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:border-ptit-red"
                />
              </div>

              {/* Ảnh bìa sự kiện, Tags & Diễn giả */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-ptit-surface rounded-xl p-4 border border-gray-200">
                <div className="space-y-2">
                  <label className="block text-xs font-bold text-gray-700">Ảnh bìa sự kiện</label>
                  {form.anh_bia_url && (
                    <img
                      src={resolveMediaUrl(form.anh_bia_url) || ""}
                      alt="Preview ảnh bìa"
                      className="w-full h-28 object-cover rounded-lg border"
                    />
                  )}
                  <label className="inline-block cursor-pointer bg-white border border-ptit-red text-ptit-red hover:bg-ptit-pink/40 text-xs font-bold px-3.5 py-1.5 rounded-full transition">
                    {uploadingCover ? "Đang tải ảnh..." : "Tải ảnh bìa (JPG/PNG ≤ 5MB)"}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        setUploadingCover(true);
                        setFormErr("");
                        try {
                          const url = await uploadImage(file, "events");
                          setForm((prev) => ({ ...prev, anh_bia_url: url }));
                        } catch (err: unknown) {
                          setFormErr(getErrorMessage(err, "Tải ảnh bìa thất bại."));
                        } finally {
                          setUploadingCover(false);
                        }
                      }}
                    />
                  </label>
                </div>

                <div className="space-y-2.5">
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">
                      Thẻ phân loại (ngăn cách dấu phẩy)
                    </label>
                    <input
                      value={form.tags}
                      onChange={(e) => setForm({ ...form, tags: e.target.value })}
                      placeholder="VD: Kỹ năng mềm, Workshop, HSSV"
                      className="w-full bg-white border border-gray-400 rounded-xl px-3 py-1.5 text-sm focus:outline-none focus:border-ptit-red"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">Tên diễn giả / Khách mời</label>
                    <input
                      value={form.dien_gia}
                      onChange={(e) => setForm({ ...form, dien_gia: e.target.value })}
                      placeholder="VD: ThS. Nguyễn Văn A"
                      className="w-full bg-white border border-gray-400 rounded-xl px-3 py-1.5 text-sm focus:outline-none focus:border-ptit-red"
                    />
                  </div>
                  <div className="flex items-center gap-3">
                    {form.anh_dien_gia_url && (
                      <img
                        src={resolveMediaUrl(form.anh_dien_gia_url) || ""}
                        alt="Diễn giả"
                        className="w-10 h-10 rounded-full object-cover border"
                      />
                    )}
                    <label className="inline-block cursor-pointer bg-white border border-gray-500 text-gray-800 hover:border-ptit-red text-xs font-semibold px-3 py-1.5 rounded-full transition">
                      {uploadingSpeaker ? "Đang tải..." : "Tải ảnh diễn giả"}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          setUploadingSpeaker(true);
                          setFormErr("");
                          try {
                            const url = await uploadImage(file, "speakers");
                            setForm((prev) => ({ ...prev, anh_dien_gia_url: url }));
                          } catch (err: unknown) {
                            setFormErr(getErrorMessage(err, "Tải ảnh diễn giả thất bại."));
                          } finally {
                            setUploadingSpeaker(false);
                          }
                        }}
                      />
                    </label>
                  </div>
                </div>
              </div>

              <label className="flex items-center gap-2 text-sm text-gray-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.mo_dang_ky}
                  onChange={(e) => setForm({ ...form, mo_dang_ky: e.target.checked })}
                  className="w-4 h-4 accent-ptit-red"
                />
                Cho phép sinh viên đăng ký ngay sau khi được duyệt
              </label>

              {formErr && (
                <div className="text-xs sm:text-sm text-ptit-red bg-ptit-pink/60 border border-ptit-salmon rounded-xl px-3.5 py-2">
                  {formErr}
                </div>
              )}

              <div className="flex justify-end gap-3 pt-2 border-t">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="px-5 py-2 rounded-full border border-gray-400 text-sm font-semibold text-gray-700 hover:bg-gray-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-6 py-2 rounded-full bg-ptit-red hover:bg-ptit-redDark text-white text-sm font-bold transition disabled:opacity-60"
                >
                  {saving ? "Đang lưu..." : editingId ? "Lưu cập nhật" : "Tạo sự kiện"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Đăng tải sự kiện (Tải ảnh bìa, frame minh chứng & nội dung -> Đăng tải lên hệ thống) */}
      {publishModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-xl p-6 space-y-4 my-8">
            <div className="flex items-center justify-between border-b pb-3">
              <h2 className="text-lg font-extrabold text-ptit-red uppercase">
                Đăng tải sự kiện lên hệ thống
              </h2>
              <button
                type="button"
                onClick={() => setPublishModal(null)}
                className="text-gray-500 hover:text-gray-800 font-bold text-lg"
              >
                ✕
              </button>
            </div>
            <p className="text-sm text-gray-700">
              Kế hoạch <strong>{publishModal.ten}</strong> đã được phê duyệt. Hoàn thiện ảnh bìa, frame minh chứng và nội dung trước khi công bố cho sinh viên đăng ký.
            </p>
            <form onSubmit={submitPublish} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="bg-ptit-surface rounded-xl p-3.5 border space-y-2">
                  <div className="text-xs font-bold text-gray-700">Ảnh bìa sự kiện</div>
                  {publishForm.anh_bia_url && (
                    <img
                      src={resolveMediaUrl(publishForm.anh_bia_url) || ""}
                      alt="Ảnh bìa"
                      className="w-full h-24 object-cover rounded-lg border"
                    />
                  )}
                  <label className="inline-block cursor-pointer bg-white border border-ptit-red text-ptit-red hover:bg-ptit-pink/40 text-xs font-bold px-3 py-1.5 rounded-full">
                    {uploadingCover ? "Đang tải..." : "Tải ảnh bìa"}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        setUploadingCover(true);
                        try {
                          const url = await uploadImage(file, "events");
                          setPublishForm((p) => ({ ...p, anh_bia_url: url }));
                        } catch (err: unknown) {
                          setPublishErr(getErrorMessage(err, "Tải ảnh bìa thất bại."));
                        } finally {
                          setUploadingCover(false);
                        }
                      }}
                    />
                  </label>
                </div>

                <div className="bg-ptit-surface rounded-xl p-3.5 border space-y-2">
                  <div className="text-xs font-bold text-gray-700">Frame minh chứng</div>
                  {publishForm.frame_minh_chung_url && (
                    <img
                      src={resolveMediaUrl(publishForm.frame_minh_chung_url) || ""}
                      alt="Frame minh chứng"
                      className="w-full h-24 object-cover rounded-lg border"
                    />
                  )}
                  <label className="inline-block cursor-pointer bg-white border border-gray-600 text-gray-800 hover:border-ptit-red text-xs font-bold px-3 py-1.5 rounded-full">
                    {uploadingFrame ? "Đang tải..." : "Tải frame minh chứng"}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        setUploadingFrame(true);
                        try {
                          const url = await uploadImage(file, "events");
                          setPublishForm((p) => ({ ...p, frame_minh_chung_url: url }));
                        } catch (err: unknown) {
                          setPublishErr(getErrorMessage(err, "Tải frame thất bại."));
                        } finally {
                          setUploadingFrame(false);
                        }
                      }}
                    />
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Thẻ phân loại (Tags)</label>
                  <input
                    value={publishForm.tags}
                    onChange={(e) => setPublishForm({ ...publishForm, tags: e.target.value })}
                    placeholder="Kỹ năng mềm, Workshop, HSSV"
                    className="w-full border border-gray-400 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-ptit-red"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Diễn giả</label>
                  <input
                    value={publishForm.dien_gia}
                    onChange={(e) => setPublishForm({ ...publishForm, dien_gia: e.target.value })}
                    placeholder="Tên diễn giả / khách mời"
                    className="w-full border border-gray-400 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-ptit-red"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Nội dung sự kiện</label>
                <textarea
                  rows={3}
                  value={publishForm.mo_ta}
                  onChange={(e) => setPublishForm({ ...publishForm, mo_ta: e.target.value })}
                  className="w-full border border-gray-400 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:border-ptit-red"
                />
              </div>

              {publishErr && <div className="text-xs text-ptit-red font-medium">{publishErr}</div>}

              <div className="flex justify-end gap-2.5 pt-2 border-t">
                <button
                  type="button"
                  onClick={() => setPublishModal(null)}
                  className="px-4 py-2 rounded-full border border-gray-400 text-sm font-semibold text-gray-700"
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  disabled={publishBusy}
                  className="px-6 py-2 rounded-full bg-ptit-red hover:bg-ptit-redDark text-white text-sm font-bold disabled:opacity-60"
                >
                  {publishBusy ? "Đang đăng tải..." : "Đăng tải sự kiện"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Nhập lý do (Yêu cầu sửa / Từ chối / Hủy sự kiện) */}
      {actionModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6 space-y-4">
            <h2 className="text-lg font-extrabold text-ptit-red uppercase">
              {actionModal.mode === "REQUEST_EDIT"
                ? "Yêu cầu chỉnh sửa kế hoạch"
                : actionModal.mode === "REJECT"
                ? "Từ chối kế hoạch sự kiện"
                : "Xác nhận hủy sự kiện"}
            </h2>
            <p className="text-sm text-gray-700">
              Sự kiện: <strong>{actionModal.ev.ten}</strong>
            </p>
            <form onSubmit={submitActionModal} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Lý do {actionModal.mode !== "CANCEL_EVENT" ? "(bắt buộc) *" : "(gửi thông báo tới SV đã đăng ký)"}
                </label>
                <textarea
                  rows={3}
                  required={actionModal.mode !== "CANCEL_EVENT"}
                  value={actionReason}
                  onChange={(e) => setActionReason(e.target.value)}
                  placeholder="Nhập lý do chi tiết..."
                  className="w-full border border-gray-400 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:border-ptit-red"
                />
              </div>
              {actionErr && <div className="text-xs text-ptit-red font-medium">{actionErr}</div>}
              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setActionModal(null)}
                  className="px-4 py-2 rounded-full border border-gray-400 text-sm font-semibold text-gray-700"
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  disabled={actionBusy}
                  className="px-5 py-2 rounded-full bg-ptit-red hover:bg-ptit-redDark text-white text-sm font-bold disabled:opacity-60"
                >
                  {actionBusy ? "Đang xử lý..." : "Xác nhận"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function KpiCard({ label, value, tone }: { label: string; value: number; tone: "red" | "yellow" | "green" | "pink" }) {
  const styles = {
    red: "border-ptit-red bg-white text-ptit-red",
    yellow: "border-amber-400 bg-amber-50/50 text-amber-800",
    green: "border-green-500 bg-green-50/50 text-green-800",
    pink: "border-ptit-salmon bg-ptit-pink/40 text-ptit-redDark",
  };
  return (
    <div className={`border-2 rounded-2xl p-4 shadow-xs ${styles[tone]}`}>
      <div className="text-xs font-bold uppercase tracking-wide opacity-85">{label}</div>
      <div className="text-3xl font-black mt-1">{value}</div>
    </div>
  );
}
