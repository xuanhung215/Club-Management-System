import { useCallback, useEffect, useState } from "react";
import { api, resolveMediaUrl } from "../api";
import { formatStatus, getErrorMessage } from "../utils/labels";

interface AdminReviewRequest {
  ma_yeu_cau: number;
  ma_sinh_vien: number;
  mssv: string;
  ho_ten: string;
  ten_chi_doan: string | null;
  noi_dung: string;
  duong_dan_minh_chung: string | null;
  trang_thai: string;
  thoi_diem_gui: string;
  thoi_diem_xu_ly: string | null;
}

const STATUS_FILTERS = [
  { key: "ALL", label: "Tất cả" },
  { key: "CHO_DUYET", label: "Chờ duyệt" },
  { key: "DA_DUYET", label: "Đã duyệt" },
  { key: "TU_CHOI", label: "Từ chối" },
];

export default function AdminReviewRequestsPage() {
  const [items, setItems] = useState<AdminReviewRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("CHO_DUYET");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [banner, setBanner] = useState<{ ok: boolean; text: string } | null>(null);

  // Reject modal state
  const [rejectTarget, setRejectTarget] = useState<AdminReviewRequest | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  const loadData = useCallback(() => {
    setLoading(true);
    api
      .get<AdminReviewRequest[]>("/students/review-requests/manage")
      .then((r) => setItems(r.data))
      .catch((e) => setBanner({ ok: false, text: getErrorMessage(e, "Không tải được danh sách yêu cầu hồ sơ.") }))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleApprove = async (req: AdminReviewRequest) => {
    if (!window.confirm(`Phê duyệt yêu cầu hồ sơ của ${req.ho_ten} (${req.mssv})?`)) return;
    setBusyId(req.ma_yeu_cau);
    setBanner(null);
    try {
      const res = await api.post<{ message: string }>(`/students/review-requests/${req.ma_yeu_cau}/review`, {
        action: "APPROVE",
      });
      setBanner({ ok: true, text: res.data.message });
      loadData();
    } catch (e) {
      setBanner({ ok: false, text: getErrorMessage(e, "Phê duyệt thất bại.") });
    } finally {
      setBusyId(null);
    }
  };

  const handleRejectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    if (!rejectReason.trim()) {
      setBanner({ ok: false, text: "Vui lòng nhập lý do từ chối." });
      return;
    }
    setBusyId(rejectTarget.ma_yeu_cau);
    setBanner(null);
    try {
      const res = await api.post<{ message: string }>(
        `/students/review-requests/${rejectTarget.ma_yeu_cau}/review`,
        {
          action: "REJECT",
          ly_do: rejectReason.trim(),
        }
      );
      setBanner({ ok: true, text: res.data.message });
      setRejectTarget(null);
      setRejectReason("");
      loadData();
    } catch (err) {
      setBanner({ ok: false, text: getErrorMessage(err, "Từ chối yêu cầu thất bại.") });
    } finally {
      setBusyId(null);
    }
  };

  const filtered = filter === "ALL" ? items : items.filter((x) => x.trang_thai === filter);
  const pendingCount = items.filter((x) => x.trang_thai === "CHO_DUYET").length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-ptit-red uppercase">Duyệt yêu cầu đính chính hồ sơ</h1>
          <p className="text-sm text-gray-600 mt-0.5">
            Tiếp nhận, kiểm tra tệp minh chứng đính kèm và phê duyệt hoặc từ chối yêu cầu cập nhật hồ sơ của sinh viên.
          </p>
        </div>
        {pendingCount > 0 && (
          <span className="bg-ptit-pink text-ptit-redDark text-xs font-extrabold px-3.5 py-1.5 rounded-full border border-ptit-salmon">
            {pendingCount} yêu cầu chờ duyệt
          </span>
        )}
      </div>

      {/* Bộ lọc trạng thái */}
      <div className="flex flex-wrap gap-2">
        {STATUS_FILTERS.map((f) => {
          const active = filter === f.key;
          return (
            <button
              key={f.key}
              type="button"
              onClick={() => setFilter(f.key)}
              className={`px-4 py-1.5 rounded-full text-xs sm:text-sm font-bold border transition ${
                active
                  ? "bg-ptit-red text-white border-ptit-red"
                  : "bg-white text-gray-800 border-gray-300 hover:border-ptit-red hover:text-ptit-red"
              }`}
            >
              {f.label}
            </button>
          );
        })}
      </div>

      {banner && (
        <div
          className={`rounded-xl px-4 py-3 text-sm font-bold border ${
            banner.ok
              ? "bg-green-50 border-green-400 text-green-800"
              : "bg-ptit-pink/60 border-ptit-salmon text-ptit-red"
          }`}
        >
          {banner.ok ? "✓ " : "✕ "}
          {banner.text}
        </div>
      )}

      {/* Danh sách yêu cầu */}
      <div className="bg-white border border-gray-300 rounded-2xl shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-gray-500">Đang tải danh sách yêu cầu...</div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-gray-500">
            Không có yêu cầu xét duyệt hồ sơ nào ở trạng thái này.
          </div>
        ) : (
          <div className="divide-y divide-gray-200">
            {filtered.map((req) => {
              const fileUrl = resolveMediaUrl(req.duong_dan_minh_chung);
              const isPdf = req.duong_dan_minh_chung?.toLowerCase().endsWith(".pdf");
              return (
                <div
                  key={req.ma_yeu_cau}
                  className="p-5 flex flex-col lg:flex-row lg:items-start justify-between gap-4 hover:bg-ptit-surface/40 transition"
                >
                  <div className="space-y-2 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-extrabold text-gray-900">{req.ho_ten}</span>
                      <span className="text-xs font-bold text-ptit-red bg-ptit-pink/70 px-2.5 py-0.5 rounded-full">
                        {req.mssv}
                      </span>
                      {req.ten_chi_doan && (
                        <span className="text-xs font-semibold text-gray-600 bg-gray-100 px-2.5 py-0.5 rounded-full">
                          {req.ten_chi_doan}
                        </span>
                      )}
                      <span
                        className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                          req.trang_thai === "DA_DUYET"
                            ? "bg-[#A3F06D] text-gray-900"
                            : req.trang_thai === "TU_CHOI"
                            ? "bg-red-100 text-red-700"
                            : "bg-[#FDE047] text-gray-900"
                        }`}
                      >
                        {formatStatus(req.trang_thai)}
                      </span>
                    </div>

                    <div className="text-sm text-gray-800 bg-ptit-surface/70 border border-gray-200 rounded-xl p-3 whitespace-pre-line">
                      {req.noi_dung}
                    </div>

                    <div className="flex flex-wrap items-center gap-4 text-xs text-gray-500">
                      <span>Gửi lúc: {new Date(req.thoi_diem_gui).toLocaleString("vi-VN")}</span>
                      {req.thoi_diem_xu_ly && (
                        <span>Xử lý lúc: {new Date(req.thoi_diem_xu_ly).toLocaleString("vi-VN")}</span>
                      )}
                      {fileUrl && (
                        <a
                          href={fileUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-ptit-red font-bold hover:underline inline-flex items-center gap-1"
                        >
                          {isPdf ? "📄 Xem tệp PDF đính kèm" : "🖼️ Xem ảnh minh chứng đính kèm"}
                        </a>
                      )}
                    </div>

                    {fileUrl && !isPdf && (
                      <a href={fileUrl} target="_blank" rel="noreferrer" className="inline-block mt-1">
                        <img
                          src={fileUrl}
                          alt="Minh chứng đính kèm"
                          className="h-28 w-auto rounded-lg border border-gray-300 object-cover hover:opacity-90 transition"
                        />
                      </a>
                    )}
                  </div>

                  {req.trang_thai === "CHO_DUYET" && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busyId === req.ma_yeu_cau}
                        onClick={() => handleApprove(req)}
                        className="bg-green-600 hover:bg-green-700 text-white text-xs sm:text-sm font-bold px-4 py-2 rounded-full transition disabled:opacity-50"
                      >
                        Phê duyệt
                      </button>
                      <button
                        type="button"
                        disabled={busyId === req.ma_yeu_cau}
                        onClick={() => {
                          setRejectTarget(req);
                          setRejectReason("");
                        }}
                        className="border-2 border-ptit-red text-ptit-red hover:bg-ptit-pink/50 text-xs sm:text-sm font-bold px-4 py-2 rounded-full transition disabled:opacity-50"
                      >
                        Từ chối
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal nhập lý do từ chối */}
      {rejectTarget && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-gray-200 space-y-4">
            <h2 className="text-lg font-extrabold text-ptit-red uppercase">Từ chối yêu cầu hồ sơ</h2>
            <p className="text-sm text-gray-700">
              Sinh viên: <strong>{rejectTarget.ho_ten}</strong> ({rejectTarget.mssv})
            </p>
            <form onSubmit={handleRejectSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Lý do từ chối <span className="text-ptit-red">*</span>
                </label>
                <textarea
                  rows={3}
                  required
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="Ví dụ: Ảnh minh chứng bị mờ, vui lòng chụp rõ thẻ sinh viên và gửi lại..."
                  className="w-full border border-gray-400 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-ptit-red"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setRejectTarget(null);
                    setRejectReason("");
                  }}
                  className="px-4 py-2 rounded-full text-xs font-bold border border-gray-400 text-gray-700 hover:bg-gray-100"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={busyId === rejectTarget.ma_yeu_cau}
                  className="px-5 py-2 rounded-full text-xs font-bold bg-ptit-red hover:bg-ptit-redDark text-white disabled:opacity-50"
                >
                  Xác nhận từ chối
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
