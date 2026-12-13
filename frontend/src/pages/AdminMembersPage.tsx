import { useCallback, useEffect, useState } from "react";
import { api, downloadFile } from "../api";
import { useAuth } from "../auth";
import type { ClubApplicationAdmin, ClubMemberAdmin, ClubMembersResponse } from "../types";
import { formatStatus, getErrorMessage } from "../utils/labels";

export default function AdminMembersPage() {
  const { user } = useAuth();
  const [data, setData] = useState<ClubMembersResponse | null>(null);
  const [tab, setTab] = useState<"members" | "applications">("members");
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  // State chỉnh sửa nhanh thành viên
  const [edits, setEdits] = useState<Record<number, { ma_ban: string; chuc_vu: string; trang_thai: string }>>({});

  // Modal duyệt / từ chối đơn gia nhập
  const [reviewApp, setReviewApp] = useState<{ app: ClubApplicationAdmin; mode: "APPROVE" | "REJECT" } | null>(null);
  const [reviewBan, setReviewBan] = useState("");
  const [reviewRole, setReviewRole] = useState("Thành viên");
  const [rejectReason, setRejectReason] = useState("");
  const [busy, setBusy] = useState(false);

  // Modal chuyển giao chức vụ Ban Chủ nhiệm CLB
  const [transferTarget, setTransferTarget] = useState<ClubMemberAdmin | null>(null);
  // Modal xóa (kích) thành viên khỏi CLB
  const [kickTarget, setKickTarget] = useState<ClubMemberAdmin | null>(null);
  const [kickReason, setKickReason] = useState("");

  const submitKick = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!kickTarget) return;
    setBusy(true);
    setMsg("");
    setErr("");
    try {
      const res = await api.delete<{ message: string }>(`/clubs/my/members/${kickTarget.ma_thanh_vien_clb}`, {
        params: kickReason.trim() ? { ly_do: kickReason.trim() } : undefined,
      });
      setMsg(res.data.message);
      setKickTarget(null);
      setKickReason("");
      load();
    } catch (e: unknown) {
      setErr(getErrorMessage(e, "Xóa thành viên khỏi CLB thất bại."));
      setKickTarget(null);
    } finally {
      setBusy(false);
    }
  };

  const submitTransfer = async () => {
    if (!transferTarget) return;
    setBusy(true);
    setMsg("");
    setErr("");
    try {
      const res = await api.post<{ message: string }>("/clubs/my/transfer-leadership", {
        ma_thanh_vien_clb: transferTarget.ma_thanh_vien_clb,
        chuc_vu_cu: "Cựu Chủ nhiệm",
      });
      setMsg(res.data.message);
      setTransferTarget(null);
    } catch (e: unknown) {
      setErr(getErrorMessage(e, "Gửi đề nghị bàn giao Ban Chủ nhiệm thất bại."));
      setTransferTarget(null);
    } finally {
      setBusy(false);
    }
  };

  const load = useCallback(() => {
    setLoading(true);
    api
      .get<ClubMembersResponse>("/clubs/my/members")
      .then((r) => {
        setData(r.data);
        const init: Record<number, { ma_ban: string; chuc_vu: string; trang_thai: string }> = {};
        for (const m of r.data.members) {
          init[m.ma_thanh_vien_clb] = {
            ma_ban: m.ma_ban != null ? String(m.ma_ban) : "0",
            chuc_vu: m.chuc_vu || "Thành viên",
            trang_thai: m.trang_thai,
          };
        }
        setEdits(init);
      })
      .catch((e) => setErr(getErrorMessage(e, "Không tải được danh sách thành viên.")))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const saveMember = async (m: ClubMemberAdmin) => {
    const cur = edits[m.ma_thanh_vien_clb];
    if (!cur) return;
    setMsg("");
    setErr("");
    setBusy(true);
    try {
      const res = await api.put<{ message: string }>(`/clubs/my/members/${m.ma_thanh_vien_clb}`, {
        ma_ban: Number(cur.ma_ban),
        chuc_vu: cur.chuc_vu,
        trang_thai: cur.trang_thai,
      });
      setMsg(res.data.message);
      load();
    } catch (e: unknown) {
      setErr(getErrorMessage(e, "Cập nhật thành viên thất bại."));
    } finally {
      setBusy(false);
    }
  };

  const submitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewApp) return;
    setMsg("");
    setErr("");
    if (reviewApp.mode === "REJECT" && !rejectReason.trim()) {
      setErr("Vui lòng nhập lý do từ chối.");
      return;
    }
    setBusy(true);
    try {
      const res = await api.post<{ message: string }>(`/clubs/my/applications/${reviewApp.app.ma_don}/review`, {
        action: reviewApp.mode,
        ma_ban: reviewApp.mode === "APPROVE" && reviewBan ? Number(reviewBan) : null,
        chuc_vu: reviewApp.mode === "APPROVE" ? reviewRole.trim() || "Thành viên" : null,
        ly_do_tu_choi: reviewApp.mode === "REJECT" ? rejectReason.trim() : null,
      });
      setMsg(res.data.message);
      setReviewApp(null);
      setRejectReason("");
      load();
    } catch (e: unknown) {
      setErr(getErrorMessage(e, "Xử lý đơn thất bại."));
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return <div className="py-10 text-center text-sm text-gray-500">Đang tải danh sách nhân sự CLB...</div>;
  }

  if (!data) {
    return (
      <div className="bg-ptit-pink/60 border border-ptit-salmon text-ptit-red rounded-2xl p-6 text-sm font-medium">
        {err || "Không tải được dữ liệu CLB."}
      </div>
    );
  }

  const pendingApps = data.applications.filter((a) => a.trang_thai === "CHO_DUYET");

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold text-ptit-red uppercase">
          Thành viên & Tuyển quân — {data.ten_clb}
        </h1>
        <p className="text-sm text-gray-600 mt-0.5">
          Phân công ban chuyên môn, chức vụ, quản lý trạng thái thành viên và xét duyệt đơn xin gia nhập CLB.
        </p>
      </div>

      {/* Tabs + Xuất Excel */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="bg-ptit-red rounded-xl p-2 flex items-center gap-3 w-fit">
          <button
            type="button"
            onClick={() => setTab("members")}
            className={`px-5 py-1.5 rounded-lg text-sm font-bold transition ${
              tab === "members" ? "bg-white text-gray-900" : "text-white/95 hover:text-white"
            }`}
          >
            Thành viên chính thức ({data.members.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("applications")}
            className={`px-5 py-1.5 rounded-lg text-sm font-bold transition flex items-center gap-2 ${
              tab === "applications" ? "bg-white text-gray-900" : "text-white/95 hover:text-white"
            }`}
          >
            <span>Đơn xin gia nhập</span>
            {pendingApps.length > 0 && (
              <span className="bg-[#FDE047] text-gray-900 text-xs font-extrabold px-2 py-0.5 rounded-full">
                {pendingApps.length} chờ duyệt
              </span>
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            void downloadFile("/exports/club-members", "thanh_vien_clb.csv").catch((e) =>
              setErr(getErrorMessage(e, "Xuất danh sách thành viên thất bại."))
            );
          }}
          className="border-2 border-green-700 text-green-800 hover:bg-green-50 text-xs sm:text-sm font-bold px-4 py-2 rounded-full transition"
        >
          ⬇ Xuất Excel (CSV)
        </button>
      </div>

      {err && (
        <div className="bg-ptit-pink/60 border border-ptit-salmon text-ptit-red rounded-xl px-4 py-3 text-sm font-medium">
          {err}
        </div>
      )}
      {msg && (
        <div className="bg-green-50 border border-green-300 text-green-800 rounded-xl px-4 py-3 text-sm font-medium">
          {msg}
        </div>
      )}

      {/* Tab 1: Danh sách thành viên */}
      {tab === "members" && (
        <div className="bg-white border border-gray-300 rounded-2xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-ptit-pink text-gray-900 text-xs uppercase font-extrabold">
                <tr>
                  <th className="py-3 px-4">Sinh viên</th>
                  <th className="py-3 px-4">Ban chuyên môn</th>
                  <th className="py-3 px-4">Chức vụ</th>
                  <th className="py-3 px-4">Trạng thái</th>
                  <th className="py-3 px-4 text-right">Lưu</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {data.members.map((m) => {
                  const cur = edits[m.ma_thanh_vien_clb] || {
                    ma_ban: "0",
                    chuc_vu: m.chuc_vu || "Thành viên",
                    trang_thai: m.trang_thai,
                  };
                  return (
                    <tr key={m.ma_thanh_vien_clb} className="hover:bg-ptit-surface/60">
                      <td className="py-3 px-4">
                        <div className="font-bold text-gray-900">{m.ho_ten}</div>
                        <div className="text-xs text-gray-500">
                          {m.mssv} {m.email ? `• ${m.email}` : ""}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <select
                          value={cur.ma_ban}
                          onChange={(e) =>
                            setEdits((p) => ({
                              ...p,
                              [m.ma_thanh_vien_clb]: { ...cur, ma_ban: e.target.value },
                            }))
                          }
                          className="border border-gray-400 rounded-lg px-2.5 py-1.5 text-xs bg-white"
                        >
                          <option value="0">-- Chưa phân ban --</option>
                          {data.ban_chuyen_mon.map((b) => (
                            <option key={b.ma_ban} value={b.ma_ban}>
                              {b.ten_ban}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 px-4">
                        <input
                          value={cur.chuc_vu}
                          onChange={(e) =>
                            setEdits((p) => ({
                              ...p,
                              [m.ma_thanh_vien_clb]: { ...cur, chuc_vu: e.target.value },
                            }))
                          }
                          className="border border-gray-400 rounded-lg px-2.5 py-1.5 text-xs w-36"
                        />
                      </td>
                      <td className="py-3 px-4">
                        <select
                          value={cur.trang_thai}
                          onChange={(e) =>
                            setEdits((p) => ({
                              ...p,
                              [m.ma_thanh_vien_clb]: { ...cur, trang_thai: e.target.value },
                            }))
                          }
                          className="border border-gray-400 rounded-lg px-2.5 py-1.5 text-xs bg-white font-semibold"
                        >
                          <option value="DANG_HOAT_DONG">Đang hoạt động</option>
                          <option value="TAM_DUNG">Tạm dừng</option>
                          <option value="ROI_CLB">Rời CLB</option>
                          <option value="TOT_NGHIEP">Tốt nghiệp</option>
                        </select>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => saveMember(m)}
                            className="bg-ptit-red hover:bg-ptit-redDark text-white text-xs font-bold px-3.5 py-1.5 rounded-lg transition"
                          >
                            Lưu
                          </button>
                          {m.trang_thai === "DANG_HOAT_DONG" && m.ma_sinh_vien !== user?.ma_sinh_vien && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => setTransferTarget(m)}
                              className="border border-ptit-red text-ptit-red hover:bg-ptit-pink/40 text-xs font-bold px-3 py-1.5 rounded-lg transition"
                            >
                              Chuyển giao BCN
                            </button>
                          )}
                          {m.ma_sinh_vien !== user?.ma_sinh_vien && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => {
                                setKickTarget(m);
                                setKickReason("");
                              }}
                              className="border border-gray-300 text-gray-700 hover:border-ptit-red hover:text-ptit-red hover:bg-ptit-pink/30 text-xs font-bold px-3 py-1.5 rounded-lg transition"
                            >
                              Xóa khỏi CLB
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {data.members.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-gray-500 text-xs">
                      Chưa có thành viên nào trong Câu lạc bộ.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="bg-ptit-surface px-4 py-2.5 text-xs text-gray-600 border-t">
            * Lưu ý bảo mật: Khi chuyển trạng thái thành viên sang <strong>Rời CLB</strong> hoặc <strong>Tốt nghiệp</strong>, hệ thống sẽ tự động thu hồi quyền quản trị BCN CLB (nếu có).
          </div>
        </div>
      )}

      {/* Tab 2: Đơn xin gia nhập CLB */}
      {tab === "applications" && (
        <div className="space-y-3">
          {data.applications.length === 0 ? (
            <div className="bg-white border border-gray-300 rounded-2xl p-8 text-center text-sm text-gray-500">
              Chưa có đơn xin gia nhập nào.
            </div>
          ) : (
            data.applications.map((app) => (
              <div
                key={app.ma_don}
                className="bg-white border border-gray-300 rounded-2xl p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-extrabold text-gray-900">{app.ho_ten}</span>
                    <span className="text-xs font-semibold text-gray-600">({app.mssv})</span>
                    <span
                      className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                        app.trang_thai === "CHO_DUYET"
                          ? "bg-[#FDE047] text-gray-900"
                          : app.trang_thai === "DA_DUYET"
                          ? "bg-[#A3F06D] text-gray-900"
                          : "bg-ptit-pink text-ptit-red"
                      }`}
                    >
                      {formatStatus(app.trang_thai)}
                    </span>
                  </div>
                  <div className="text-sm text-gray-700">{app.ly_do || "(Không có lời giới thiệu)"}</div>
                  <div className="text-xs text-gray-500">
                    Gửi lúc: {new Date(app.thoi_diem_gui).toLocaleString("vi-VN")}
                    {app.ly_do_tu_choi && ` • Lý do từ chối: ${app.ly_do_tu_choi}`}
                  </div>
                </div>

                {app.trang_thai === "CHO_DUYET" && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setReviewApp({ app, mode: "APPROVE" });
                        setReviewBan(data.ban_chuyen_mon[0] ? String(data.ban_chuyen_mon[0].ma_ban) : "");
                        setReviewRole("Thành viên");
                      }}
                      className="bg-green-600 hover:bg-green-700 text-white text-xs font-bold px-4 py-2 rounded-full transition"
                    >
                      Phê duyệt
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setReviewApp({ app, mode: "REJECT" });
                        setRejectReason("");
                      }}
                      className="bg-ptit-red hover:bg-ptit-redDark text-white text-xs font-bold px-4 py-2 rounded-full transition"
                    >
                      Từ chối
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* Modal xác nhận chuyển giao chức vụ BCN CLB */}
      {transferTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6 space-y-4">
            <h2 className="text-lg font-extrabold text-ptit-red uppercase">
              Đề nghị bàn giao Chủ nhiệm CLB
            </h2>
            <p className="text-sm text-gray-700 leading-relaxed">
              Bạn sẽ gửi đề nghị bàn giao chức vụ <strong>Chủ nhiệm {data.ten_clb}</strong> cho thành viên{" "}
              <strong>
                {transferTarget.ho_ten} ({transferTarget.mssv})
              </strong>{" "}
              tới <strong>BCH Đoàn Học viện</strong> xét duyệt.
            </p>
            <div className="bg-ptit-pink/50 border border-ptit-salmon rounded-xl p-3 text-xs text-ptit-redDark space-y-1">
              <div>• Sau khi BCH Đoàn Học viện phê duyệt, tài khoản mới sẽ được nâng lên <strong>Ban Chủ Nhiệm CLB</strong>.</div>
              <div>• Quyền quản trị CLB của bạn sẽ được tự động thu hồi về vai trò <strong>Sinh viên</strong>.</div>
            </div>
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setTransferTarget(null)}
                className="px-4 py-2 rounded-full border border-gray-400 text-sm font-semibold text-gray-700"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={submitTransfer}
                className="px-5 py-2 rounded-full bg-ptit-red hover:bg-ptit-redDark text-white text-sm font-bold disabled:opacity-60"
              >
                {busy ? "Đang gửi..." : "Gửi đề nghị lên Đoàn"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Phê duyệt / Từ chối đơn */}
      {reviewApp && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6 space-y-4">
            <h2 className="text-lg font-extrabold text-ptit-red uppercase">
              {reviewApp.mode === "APPROVE" ? "Phê duyệt đơn gia nhập" : "Từ chối đơn gia nhập"}
            </h2>
            <p className="text-sm text-gray-700">
              Sinh viên: <strong>{reviewApp.app.ho_ten}</strong> ({reviewApp.app.mssv})
            </p>
            <form onSubmit={submitReview} className="space-y-3">
              {reviewApp.mode === "APPROVE" ? (
                <>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">Phân công Ban chuyên môn</label>
                    <select
                      value={reviewBan}
                      onChange={(e) => setReviewBan(e.target.value)}
                      className="w-full border border-gray-400 rounded-xl px-3 py-2 text-sm bg-white"
                    >
                      <option value="">-- Chưa phân ban --</option>
                      {data.ban_chuyen_mon.map((b) => (
                        <option key={b.ma_ban} value={b.ma_ban}>
                          {b.ten_ban}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">Chức vụ</label>
                    <input
                      value={reviewRole}
                      onChange={(e) => setReviewRole(e.target.value)}
                      className="w-full border border-gray-400 rounded-xl px-3.5 py-2 text-sm"
                    />
                  </div>
                </>
              ) : (
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Lý do từ chối *</label>
                  <textarea
                    rows={3}
                    required
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    placeholder="Nhập lý do gửi tới sinh viên..."
                    className="w-full border border-gray-400 rounded-xl px-3.5 py-2 text-sm"
                  />
                </div>
              )}

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setReviewApp(null)}
                  className="px-4 py-2 rounded-full border border-gray-400 text-sm font-semibold text-gray-700"
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-6 py-2 rounded-full bg-ptit-red hover:bg-ptit-redDark text-white text-sm font-bold disabled:opacity-60"
                >
                  {busy ? "Đang xử lý..." : "Xác nhận"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal xác nhận xóa thành viên khỏi CLB */}
      {kickTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          onClick={() => setKickTarget(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-ptit-red uppercase">Xóa thành viên khỏi CLB</h2>
              <button
                type="button"
                onClick={() => setKickTarget(null)}
                className="text-gray-500 hover:text-ptit-red font-bold"
              >
                ✕
              </button>
            </div>
            <p className="text-sm text-gray-700">
              Bạn có chắc muốn xóa sinh viên <strong>{kickTarget.ho_ten}</strong> ({kickTarget.mssv}) khỏi{" "}
              <strong>{data.ten_clb}</strong>? Thành viên sẽ nhận thông báo và bị thu hồi quyền BCN CLB (nếu có).
            </p>
            <form onSubmit={submitKick} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Lý do (tùy chọn)</label>
                <textarea
                  rows={2}
                  value={kickReason}
                  onChange={(e) => setKickReason(e.target.value)}
                  placeholder="Ví dụ: Không tham gia sinh hoạt định kỳ, vi phạm nội quy CLB..."
                  className="w-full border border-gray-400 rounded-xl px-3.5 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setKickTarget(null)}
                  className="px-4 py-2 rounded-full border border-gray-400 text-sm font-semibold text-gray-700"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-6 py-2 rounded-full bg-ptit-red hover:bg-ptit-redDark text-white text-sm font-bold disabled:opacity-60"
                >
                  {busy ? "Đang xóa..." : "Xác nhận xóa"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
