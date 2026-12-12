import { useCallback, useEffect, useState } from "react";
import { api, resolveMediaUrl } from "../api";
import type { EventMeta, EvidenceItem, MyEventTicket } from "../types";
import { formatStatus, getErrorMessage } from "../utils/labels";

export default function EvidencesPage() {
  const [items, setItems] = useState<EvidenceItem[]>([]);
  const [meta, setMeta] = useState<EventMeta | null>(null);
  const [myEvents, setMyEvents] = useState<MyEventTicket[]>([]);
  const [loading, setLoading] = useState(true);

  const [file, setFile] = useState<File | null>(null);
  const [filePreview, setFilePreview] = useState<string | null>(null);
  const [maKy, setMaKy] = useState("");
  const [maTc, setMaTc] = useState("");
  const [selectedEventId, setSelectedEventId] = useState("");
  const [customActivity, setCustomActivity] = useState("");
  const [ghiChu, setGhiChu] = useState("");
  const [uploading, setUploading] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const [previewItem, setPreviewItem] = useState<EvidenceItem | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    api
      .get<EvidenceItem[]>("/evidences/me")
      .then((r) => setItems(r.data))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
    api.get<EventMeta>("/events/meta").then((r) => {
      setMeta(r.data);
      const openKy = r.data.ky_ren_luyen.find((k) => k.trang_thai === "MO");
      if (openKy) setMaKy(String(openKy.ma_ky_ren_luyen));
      if (r.data.tieu_chi[0]) setMaTc(String(r.data.tieu_chi[0].ma_tieu_chi));
    });
    api
      .get<MyEventTicket[]>("/students/me/events")
      .then((r) => setMyEvents(r.data))
      .catch(() => {});
  }, [load]);

  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] || null;
    setFile(f);
    if (f && f.type.startsWith("image/")) {
      setFilePreview(URL.createObjectURL(f));
    } else {
      setFilePreview(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg("");
    setErr("");
    if (!file) {
      setErr("Vui lòng chọn hình ảnh hoặc tệp PDF minh chứng (≤ 5MB).");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setErr("Tệp minh chứng vượt quá giới hạn 5MB.");
      return;
    }

    const pickedEv = myEvents.find((ev) => String(ev.ma_hoat_dong) === selectedEventId);
    const activityName = pickedEv ? `${pickedEv.ten} - ${pickedEv.ten_don_vi}` : customActivity.trim();
    const combinedDesc = [activityName, ghiChu.trim()].filter(Boolean).join(" — ");

    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      if (maKy) fd.append("ma_ky_ren_luyen", maKy);
      if (maTc) fd.append("ma_tieu_chi", maTc);
      if (selectedEventId) fd.append("ma_hoat_dong", selectedEventId);
      if (pickedEv?.ten_don_vi) fd.append("don_vi_cap", pickedEv.ten_don_vi);
      if (combinedDesc) fd.append("mo_ta", combinedDesc);

      await api.post("/evidences", fd, { headers: { "Content-Type": "multipart/form-data" } });
      setMsg("Đã gửi minh chứng thành công!");
      setFile(null);
      setFilePreview(null);
      setGhiChu("");
      setCustomActivity("");
      load();
    } catch (error: unknown) {
      setErr(getErrorMessage(error, "Gửi minh chứng thất bại."));
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm("Bạn có chắc muốn xóa minh chứng này?")) return;
    setMsg("");
    setErr("");
    try {
      await api.delete(`/evidences/${id}`);
      load();
    } catch (error: unknown) {
      setErr(getErrorMessage(error, "Xóa minh chứng thất bại."));
    }
  };

  return (
    <div className="pb-10">
      {/* Thanh tiêu đề nền trắng giống mẫu trang 10 */}
      <div className="bg-white border-b border-gray-500 pb-3 pt-1">
        <h1 className="text-[16px] sm:text-[18px] font-extrabold text-gray-900 uppercase tracking-tight">
          NỘP VÀ QUẢN LÝ MINH CHỨNG
        </h1>
      </div>

      {/* Khung xám nhạt giống hệt mẫu thiết kế */}
      <div className="bg-ptit-gray px-5 sm:px-8 py-5 space-y-5">
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* • Tiêu chí liên quan */}
          <div className="space-y-1.5">
            <label className="block text-[15px] font-extrabold text-gray-900">• Tiêu chí liên quan</label>
            <select
              required
              value={maTc}
              onChange={(e) => setMaTc(e.target.value)}
              className="w-full bg-white rounded-xl px-4 py-2.5 text-sm text-gray-900 border border-gray-200 focus:outline-none focus:border-ptit-red"
            >
              {meta?.tieu_chi.map((t, idx) => (
                <option key={t.ma_tieu_chi} value={t.ma_tieu_chi}>
                  Tiêu chí {idx + 1}: {t.ten}
                </option>
              ))}
            </select>
          </div>

          {/* • Tên hoạt động */}
          <div className="space-y-1.5">
            <label className="block text-[15px] font-extrabold text-gray-900">• Tên hoạt động</label>
            {myEvents.length > 0 ? (
              <div className="space-y-2">
                <select
                  value={selectedEventId}
                  onChange={(e) => setSelectedEventId(e.target.value)}
                  className="w-full bg-white rounded-xl px-4 py-2.5 text-sm text-gray-900 border border-gray-200 focus:outline-none focus:border-ptit-red"
                >
                  <option value="">-- Hoạt động khác (tự nhập tên bên dưới) --</option>
                  {myEvents.map((ev) => (
                    <option key={ev.ma_hoat_dong} value={ev.ma_hoat_dong}>
                      {ev.ten} - {ev.ten_don_vi}
                    </option>
                  ))}
                </select>
                {!selectedEventId && (
                  <input
                    value={customActivity}
                    onChange={(e) => setCustomActivity(e.target.value)}
                    placeholder="VD: Chiến dịch Nụ cười đến lớp 2026 - CLB Kết Nối"
                    className="w-full bg-white rounded-xl px-4 py-2.5 text-sm text-gray-900 border border-gray-200 focus:outline-none focus:border-ptit-red"
                  />
                )}
              </div>
            ) : (
              <input
                value={customActivity}
                onChange={(e) => setCustomActivity(e.target.value)}
                placeholder="VD: Chiến dịch Nụ cười đến lớp 2026 - CLB Kết Nối"
                className="w-full bg-white rounded-xl px-4 py-2.5 text-sm text-gray-900 border border-gray-200 focus:outline-none focus:border-ptit-red"
              />
            )}
          </div>

          {/* • Ghi chú */}
          <div className="space-y-1.5">
            <label className="block text-[15px] font-extrabold text-gray-900">• Ghi chú</label>
            <input
              value={ghiChu}
              onChange={(e) => setGhiChu(e.target.value)}
              placeholder="Nhập mô tả hoặc ghi chú minh chứng..."
              className="w-full bg-white rounded-xl px-4 py-2.5 text-sm text-gray-900 border border-gray-200 focus:outline-none focus:border-ptit-red"
            />
          </div>

          {/* Hộp trắng căn giữa tải lên hình ảnh/File minh chứng giống hệt mẫu */}
          <div className="max-w-[560px] mx-auto bg-white border border-gray-500 rounded-xl px-6 py-5 text-center space-y-3">
            <div>
              <div className="text-sm font-extrabold text-gray-900">Tải lên hình ảnh/File minh chứng</div>
              <div className="text-xs text-gray-400 mt-0.5">(PNG/JPG/PDF - Tối đa 5MB)</div>
            </div>

            <label className="block cursor-pointer">
              {filePreview ? (
                <img
                  src={filePreview}
                  alt="Xem trước"
                  className="h-24 w-auto mx-auto rounded-md object-cover border shadow-2xs"
                />
              ) : file ? (
                <div className="inline-block bg-ptit-gray rounded-lg px-4 py-2 text-xs font-bold text-gray-800">
                  📄 {file.name} ({(file.size / 1024).toFixed(0)} KB)
                </div>
              ) : (
                <div className="h-20 max-w-[240px] mx-auto rounded-lg border-2 border-dashed border-gray-300 flex flex-col items-center justify-center text-xs text-gray-500 hover:border-ptit-red hover:text-ptit-red transition">
                  <span>Nhấn để chọn ảnh / file PDF</span>
                </div>
              )}
              <input type="file" accept=".jpg,.jpeg,.png,.pdf" onChange={onFileChange} className="hidden" />
            </label>

            {err && <div className="text-xs text-ptit-red font-semibold">{err}</div>}
            {msg && <div className="text-xs text-green-700 font-semibold">{msg}</div>}

            <div>
              <button
                type="submit"
                disabled={uploading}
                className="bg-ptit-red hover:bg-ptit-redDark text-white font-bold text-sm px-8 py-2 rounded-full shadow-xs transition disabled:opacity-60"
              >
                {uploading ? "Đang gửi..." : "Gửi minh chứng"}
              </button>
            </div>
          </div>
        </form>

        {/* • Lịch sử minh chứng giống hệt mẫu */}
        <div className="pt-2 space-y-3">
          <h2 className="text-[15px] font-extrabold text-gray-900">
            • Lịch sử minh chứng ({items.length})
          </h2>

          {loading ? (
            <div className="text-sm text-gray-500 pl-3">Đang tải lịch sử minh chứng...</div>
          ) : items.length === 0 ? (
            <div className="text-sm text-gray-500 pl-3">Bạn chưa nộp minh chứng nào.</div>
          ) : (
            <div className="space-y-2.5 pl-1 sm:pl-3">
              {items.map((mc) => (
                <div
                  key={mc.ma_minh_chung}
                  className="flex flex-wrap items-center justify-between gap-3 py-1.5 border-b border-gray-300/60 last:border-b-0"
                >
                  <div className="flex flex-wrap items-center gap-4 min-w-0">
                    <span className="text-sm font-medium text-gray-700 truncate max-w-md">
                      {mc.mo_ta || mc.ten_hoat_dong || mc.ten_tap_tin || "Minh chứng"}
                    </span>
                    <span
                      className={`text-xs font-bold px-4 py-1 rounded-full whitespace-nowrap ${
                        mc.trang_thai === "DA_DUYET"
                          ? "bg-[#A3F06D] text-gray-900"
                          : mc.trang_thai === "TU_CHOI"
                          ? "bg-ptit-pink text-ptit-red"
                          : "bg-[#E5C94C] text-white"
                      }`}
                    >
                      {formatStatus(mc.trang_thai)}
                    </span>
                    {mc.ly_do_tu_choi && (
                      <span className="text-xs text-ptit-red font-medium">({mc.ly_do_tu_choi})</span>
                    )}
                  </div>

                  <div className="flex items-center gap-3 text-xs shrink-0">
                    <button
                      type="button"
                      onClick={() => setPreviewItem(mc)}
                      className="font-bold text-gray-700 hover:text-ptit-red hover:underline"
                    >
                      Xem tệp
                    </button>
                    {mc.trang_thai !== "DA_DUYET" && (
                      <button
                        type="button"
                        onClick={() => handleDelete(mc.ma_minh_chung)}
                        className="font-bold text-ptit-red hover:underline"
                      >
                        Xóa
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Modal Preview Ảnh / PDF */}
      {previewItem && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          onClick={() => setPreviewItem(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 bg-ptit-red text-white flex items-center justify-between gap-3">
              <div className="font-bold text-sm truncate">{previewItem.ten_tap_tin || "Xem minh chứng"}</div>
              <div className="flex items-center gap-3 shrink-0">
                <a
                  href={resolveMediaUrl(previewItem.duong_dan_tap_tin) || "#"}
                  download={previewItem.ten_tap_tin || "minh_chung"}
                  target="_blank"
                  rel="noreferrer"
                  className="bg-white/20 hover:bg-white/30 text-white text-xs font-bold px-3 py-1 rounded-full transition"
                >
                  ⬇ Tải xuống
                </a>
                <button type="button" onClick={() => setPreviewItem(null)} className="font-bold text-lg">
                  ✕
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto p-4 bg-gray-100 flex items-center justify-center min-h-[400px]">
              {previewItem.duong_dan_tap_tin.toLowerCase().endsWith(".pdf") ? (
                <iframe
                  title={previewItem.ten_tap_tin || "PDF Preview"}
                  src={resolveMediaUrl(previewItem.duong_dan_tap_tin) || ""}
                  className="w-full h-[70vh] rounded-lg bg-white"
                />
              ) : (
                <img
                  src={resolveMediaUrl(previewItem.duong_dan_tap_tin) || ""}
                  alt={previewItem.ten_tap_tin || "Minh chứng"}
                  className="max-w-full max-h-[75vh] object-contain rounded-lg shadow"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
