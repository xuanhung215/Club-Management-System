import { useCallback, useEffect, useState } from "react";
import { api, resolveMediaUrl } from "../api";
import { formatStatus, getErrorMessage } from "../utils/labels";

interface RoleRequestItem {
  ma_yeu_cau: number;
  loai_don_vi: "CLB" | "CHI_DOAN";
  ma_clb: number | null;
  ma_chi_doan: number | null;
  ten_don_vi: string;
  ma_tai_khoan_gui: number;
  nguoi_gui: string;
  ma_tai_khoan_nhan: number;
  nguoi_nhan: string;
  chuc_vu_de_nghi: string;
  ly_do: string;
  duong_dan_minh_chung: string | null;
  trang_thai: string;
  ly_do_tu_choi: string | null;
  nguoi_duyet: string | null;
  thoi_diem_gui: string;
  thoi_diem_xu_ly: string | null;
}

interface RoleOptions {
  clubs: { ma_clb: number; ten: string }[];
  chi_doans: { ma_chi_doan: number; ten: string; ma_bi_thu: number | null }[];
  candidates: { ma_tai_khoan: number; ten_dang_nhap: string; ho_ten: string; mssv: string | null; has_sv: boolean; ma_chi_doan: number | null }[];
}

export default function AdminRoleRequestsPage() {
  const [items, setItems] = useState<RoleRequestItem[]>([]);
  const [options, setOptions] = useState<RoleOptions | null>(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("CHO_DUYET");
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<{ ok: boolean; text: string } | null>(null);

  // Reject modal
  const [rejectTarget, setRejectTarget] = useState<RoleRequestItem | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  // Direct handover form (Luồng 2)
  const [hoType, setHoType] = useState<"CLB" | "CHI_DOAN">("CHI_DOAN");
  const [hoUnitId, setHoUnitId] = useState("");
  const [hoTargetAcc, setHoTargetAcc] = useState("");
  const [hoSearch, setHoSearch] = useState("");
  const [hoReason, setHoReason] = useState("");

  const loadData = useCallback(() => {
    setLoading(true);
    Promise.all([
      api.get<RoleRequestItem[]>("/role-requests/manage"),
      api.get<RoleOptions>("/role-requests/options"),
    ])
      .then(([r1, r2]) => {
        setItems(r1.data);
        setOptions(r2.data);
      })
      .catch((e) => setBanner({ ok: false, text: getErrorMessage(e, "Không tải được danh sách yêu cầu chức vụ.") }))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleApprove = async (req: RoleRequestItem) => {
    const ok = window.confirm(
      `Phê duyệt chức vụ "${req.chuc_vu_de_nghi}" (${req.ten_don_vi}) cho ${req.nguoi_nhan}?\nHệ thống sẽ tự động nâng quyền người mới và thu hồi quyền của người đại diện cũ.`
    );
    if (!ok) return;
    setBusy(true);
    setBanner(null);
    try {
      const res = await api.post<{ message: string }>(`/role-requests/${req.ma_yeu_cau}/review`, {
        action: "APPROVE",
      });
      setBanner({ ok: true, text: res.data.message });
      loadData();
    } catch (e) {
      setBanner({ ok: false, text: getErrorMessage(e, "Phê duyệt thất bại.") });
    } finally {
      setBusy(false);
    }
  };

  const handleReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    if (!rejectReason.trim()) {
      setBanner({ ok: false, text: "Vui lòng nhập lý do từ chối." });
      return;
    }
    setBusy(true);
    setBanner(null);
    try {
      const res = await api.post<{ message: string }>(`/role-requests/${rejectTarget.ma_yeu_cau}/review`, {
        action: "REJECT",
        ly_do_tu_choi: rejectReason.trim(),
      });
      setBanner({ ok: true, text: res.data.message });
      setRejectTarget(null);
      setRejectReason("");
      loadData();
    } catch (err) {
      setBanner({ ok: false, text: getErrorMessage(err, "Từ chối thất bại.") });
    } finally {
      setBusy(false);
    }
  };

  const handleDirectHandover = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hoUnitId || !hoTargetAcc || hoReason.trim().length < 3) {
      setBanner({ ok: false, text: "Vui lòng chọn đầy đủ đơn vị, tài khoản nhận bàn giao và nhập lý do." });
      return;
    }
    if (!window.confirm("Xác nhận thực hiện bàn giao chức vụ trực tiếp? Quyền của người đại diện cũ sẽ tự động được thu hồi.")) {
      return;
    }
    setBusy(true);
    setBanner(null);
    try {
      const res = await api.post<{ message: string }>("/role-requests/direct-handover", {
        loai_don_vi: hoType,
        ma_don_vi: Number(hoUnitId),
        ma_tai_khoan_nhan: Number(hoTargetAcc),
        ly_do: hoReason.trim(),
      });
      setBanner({ ok: true, text: res.data.message });
      setHoUnitId("");
      setHoTargetAcc("");
      setHoReason("");
      loadData();
    } catch (err) {
      setBanner({ ok: false, text: getErrorMessage(err, "Bàn giao trực tiếp thất bại.") });
    } finally {
      setBusy(false);
    }
  };

  const filtered = filter === "ALL" ? items : items.filter((x) => x.trang_thai === filter);
  const pendingCount = items.filter((x) => x.trang_thai === "CHO_DUYET").length;
  const candidatePool = (options?.candidates || []).filter((c) => {
    if (hoType === "CLB" && !c.has_sv) return false;
    if (hoType === "CHI_DOAN" && hoUnitId && c.ma_chi_doan !== Number(hoUnitId)) return false;
    const kw = hoSearch.trim().toLowerCase();
    if (kw) {
      return `${c.ho_ten} ${c.mssv || ""} ${c.ten_dang_nhap}`.toLowerCase().includes(kw);
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-ptit-red uppercase">
            Xét duyệt Chức vụ & Bàn giao Nhiệm kỳ (BCH Đoàn)
          </h1>
          <p className="text-sm text-gray-600 mt-0.5">
            Phê duyệt đề nghị xác nhận/bàn giao chức vụ Chủ nhiệm CLB & Bí thư Liên Chi đoàn hoặc chủ động bàn giao khi thay đổi nhiệm kỳ.
          </p>
        </div>
        {pendingCount > 0 && (
          <span className="bg-ptit-pink text-ptit-redDark text-xs font-extrabold px-3.5 py-1.5 rounded-full border border-ptit-salmon">
            {pendingCount} yêu cầu chờ xét duyệt
          </span>
        )}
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

      {/* Phần 1: Danh sách chờ xét duyệt (Luồng 1 — Sơ đồ 2.4.1) */}
      <div className="bg-white border border-gray-300 rounded-2xl shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-200 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-extrabold text-gray-900 uppercase">
            1. Yêu cầu xác nhận / bàn giao chức vụ chờ xét duyệt
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {[
              { key: "CHO_DUYET", label: "Chờ duyệt" },
              { key: "ALL", label: "Tất cả" },
              { key: "DA_DUYET", label: "Đã duyệt" },
              { key: "TU_CHOI", label: "Từ chối" },
            ].map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => setFilter(f.key)}
                className={`px-3.5 py-1 rounded-full text-xs font-bold border transition ${
                  filter === f.key
                    ? "bg-ptit-red text-white border-ptit-red"
                    : "bg-white text-gray-700 border-gray-300 hover:border-ptit-red"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-gray-500">Đang tải danh sách...</div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-gray-500">Không có yêu cầu nào ở trạng thái này.</div>
        ) : (
          <div className="divide-y divide-gray-200">
            {filtered.map((req) => {
              const fileUrl = resolveMediaUrl(req.duong_dan_minh_chung);
              return (
                <div key={req.ma_yeu_cau} className="p-5 flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  <div className="space-y-1.5 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-ptit-pink text-ptit-redDark">
                        {req.chuc_vu_de_nghi}
                      </span>
                      <span className="font-extrabold text-gray-900">{req.ten_don_vi}</span>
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
                    <div className="text-sm text-gray-800">
                      Người đề nghị: <strong>{req.nguoi_gui}</strong> → Người nhận chức vụ:{" "}
                      <strong className="text-ptit-red">{req.nguoi_nhan}</strong>
                    </div>
                    <div className="text-sm text-gray-700 bg-ptit-surface/70 border border-gray-200 rounded-xl p-2.5">
                      Lý do: {req.ly_do}
                    </div>
                    {req.ly_do_tu_choi && (
                      <div className="text-xs text-ptit-red font-semibold">Lý do từ chối: {req.ly_do_tu_choi}</div>
                    )}
                    <div className="flex flex-wrap items-center gap-4 text-xs text-gray-500">
                      <span>Gửi lúc: {new Date(req.thoi_diem_gui).toLocaleString("vi-VN")}</span>
                      {req.thoi_diem_xu_ly && (
                        <span>Xử lý lúc: {new Date(req.thoi_diem_xu_ly).toLocaleString("vi-VN")}</span>
                      )}
                      {fileUrl && (
                        <a href={fileUrl} target="_blank" rel="noreferrer" className="text-ptit-red font-bold hover:underline">
                          Xem minh chứng đính kèm ↗
                        </a>
                      )}
                    </div>
                  </div>

                  {req.trang_thai === "CHO_DUYET" && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleApprove(req)}
                        className="bg-green-600 hover:bg-green-700 text-white text-xs sm:text-sm font-bold px-4 py-2 rounded-full transition disabled:opacity-50"
                      >
                        Phê duyệt & Cập nhật quyền
                      </button>
                      <button
                        type="button"
                        disabled={busy}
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

      {/* Phần 2: Bàn giao trực tiếp (Luồng 2 — BCH Đoàn chủ động khi đổi nhiệm kỳ) */}
      <div className="bg-white border border-gray-300 rounded-2xl p-5 shadow-sm space-y-4">
        <div>
          <h2 className="text-base font-extrabold text-gray-900 uppercase">
            2. Bàn giao chức vụ trực tiếp (BCH Đoàn Học viện chủ động)
          </h2>
          <p className="text-xs text-gray-600 mt-0.5">
            Dùng khi cán bộ cũ đã tốt nghiệp hoặc không còn hoạt động. Hệ thống tự động gán quyền mới, thu hồi quyền người cũ và ghi nhật ký kiểm toán.
          </p>
        </div>

        <form onSubmit={handleDirectHandover} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">Loại đơn vị</label>
            <select
              value={hoType}
              onChange={(e) => {
                setHoType(e.target.value as "CLB" | "CHI_DOAN");
                setHoUnitId("");
                setHoTargetAcc("");
              }}
              className="w-full border border-gray-400 rounded-xl px-3 py-2 text-sm bg-white"
            >
              <option value="CHI_DOAN">Liên Chi đoàn (Bí thư LCĐ)</option>
              <option value="CLB">Câu lạc bộ / Đội / Nhóm (Chủ nhiệm CLB)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">
              {hoType === "CLB" ? "Chọn Câu lạc bộ" : "Chọn Liên Chi đoàn"}
            </label>
            <select
              required
              value={hoUnitId}
              onChange={(e) => setHoUnitId(e.target.value)}
              className="w-full border border-gray-400 rounded-xl px-3 py-2 text-sm bg-white"
            >
              <option value="">-- Chọn đơn vị --</option>
              {hoType === "CLB"
                ? (options?.clubs || []).map((c) => (
                    <option key={c.ma_clb} value={c.ma_clb}>
                      {c.ten}
                    </option>
                  ))
                : (options?.chi_doans || []).map((cd) => (
                    <option key={cd.ma_chi_doan} value={cd.ma_chi_doan}>
                      {cd.ten}
                    </option>
                  ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">
              Tài khoản nhận chức vụ mới ({candidatePool.length})
            </label>
            <input
              value={hoSearch}
              onChange={(e) => setHoSearch(e.target.value)}
              placeholder="Tìm theo MSSV, họ tên, username..."
              className="w-full border border-gray-300 rounded-xl px-3 py-1.5 text-xs mb-1.5 focus:outline-none focus:border-ptit-red"
            />
            <select
              required
              value={hoTargetAcc}
              onChange={(e) => setHoTargetAcc(e.target.value)}
              className="w-full border border-gray-400 rounded-xl px-3 py-2 text-sm bg-white"
            >
              <option value="">-- Chọn tài khoản --</option>
              {candidatePool.map((c) => (
                <option key={c.ma_tai_khoan} value={c.ma_tai_khoan}>
                  {c.ho_ten} {c.mssv ? `(${c.mssv})` : `(@${c.ten_dang_nhap})`}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">Lý do bàn giao *</label>
            <input
              required
              value={hoReason}
              onChange={(e) => setHoReason(e.target.value)}
              placeholder="VD: Bàn giao nhiệm kỳ 2026 - 2027"
              className="w-full border border-gray-400 rounded-xl px-3 py-2 text-sm"
            />
          </div>

          <div className="md:col-span-2 lg:col-span-4 flex justify-end">
            <button
              type="submit"
              disabled={busy}
              className="bg-ptit-red hover:bg-ptit-redDark text-white text-sm font-bold px-6 py-2 rounded-full shadow-xs transition disabled:opacity-50"
            >
              {busy ? "Đang xử lý..." : "Thực hiện bàn giao trực tiếp"}
            </button>
          </div>
        </form>
      </div>

      {/* Modal nhập lý do từ chối */}
      {rejectTarget && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
            <h2 className="text-lg font-extrabold text-ptit-red uppercase">Từ chối yêu cầu chức vụ</h2>
            <p className="text-sm text-gray-700">
              {rejectTarget.chuc_vu_de_nghi} — <strong>{rejectTarget.ten_don_vi}</strong> ({rejectTarget.nguoi_nhan})
            </p>
            <form onSubmit={handleReject} className="space-y-3">
              <textarea
                rows={3}
                required
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Nhập lý do từ chối..."
                className="w-full border border-gray-400 rounded-xl px-3 py-2 text-sm"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRejectTarget(null)}
                  className="px-4 py-2 rounded-full text-xs font-bold border border-gray-400 text-gray-700"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2 rounded-full text-xs font-bold bg-ptit-red text-white disabled:opacity-50"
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
