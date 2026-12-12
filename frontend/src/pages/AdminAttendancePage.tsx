import { useCallback, useEffect, useRef, useState } from "react";
import { Html5Qrcode } from "html5-qrcode";
import { api, downloadFile } from "../api";
import { useAuth } from "../auth";
import type { EventAttendanceData, EventItem } from "../types";
import { formatStatus, getErrorMessage } from "../utils/labels";

interface ScanLogItem {
  id: number;
  ok: boolean;
  text: string;
  time: string;
}

export default function AdminAttendancePage() {
  const { user } = useAuth();
  const [events, setEvents] = useState<EventItem[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [data, setData] = useState<EventAttendanceData | null>(null);
  const [loading, setLoading] = useState(true);

  const [manualQr, setManualQr] = useState("");
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<{ ok: boolean; text: string } | null>(null);
  const [logs, setLogs] = useState<ScanLogItem[]>([]);

  // Manual fallback check-in modal state
  const [manualTarget, setManualTarget] = useState<{ ma_dang_ky: number; ho_ten: string; mssv: string } | null>(null);
  const [manualReason, setManualReason] = useState("");

  // Camera scanner state
  const [cameraOn, setCameraOn] = useState(false);
  const [cameraErr, setCameraErr] = useState("");
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const lastScannedRef = useRef<{ code: string; at: number }>({ code: "", at: 0 });

  useEffect(() => {
    api
      .get<EventItem[]>("/events", { params: { scope: "MANAGE" } })
      .then((r) => {
        const eligible = r.data.filter((e) => {
          if (!["DA_DANG_TAI", "DANG_DIEN_RA", "DA_KET_THUC", "DA_CHOT"].includes(e.trang_thai)) {
            return false;
          }
          // Chỉ hiển thị sự kiện do chính đơn vị đang đăng nhập tổ chức
          if (user?.vai_tro === "BCN_CLB") return e.ma_clb === user.ma_clb;
          if (user?.vai_tro === "BCH_LCD") {
            return e.ma_chi_doan != null && (user.ma_chi_doan_list || []).includes(e.ma_chi_doan);
          }
          if (user?.vai_tro === "ADMIN_DOAN") return e.ma_clb == null && e.ma_chi_doan == null;
          return false;
        });
        setEvents(eligible);
        if (eligible.length > 0) setSelectedId(eligible[0].ma_hoat_dong);
      })
      .finally(() => setLoading(false));
  }, [user]);

  const loadAttendance = useCallback((eventId: number) => {
    api
      .get<EventAttendanceData>(`/attendance/events/${eventId}`)
      .then((r) => setData(r.data))
      .catch((e) => setBanner({ ok: false, text: getErrorMessage(e, "Không tải được danh sách điểm danh.") }));
  }, []);

  useEffect(() => {
    if (selectedId) loadAttendance(selectedId);
  }, [selectedId, loadAttendance]);

  const stopCamera = useCallback(async () => {
    if (scannerRef.current) {
      try {
        if (scannerRef.current.isScanning) {
          await scannerRef.current.stop();
        }
        scannerRef.current.clear();
      } catch {
        // ignore cleanup errors
      }
      scannerRef.current = null;
    }
    setCameraOn(false);
  }, []);

  useEffect(() => {
    return () => {
      void stopCamera();
    };
  }, [stopCamera]);

  const submitQr = useCallback(
    async (code: string) => {
      if (!selectedId || !code.trim()) return;
      const clean = code.trim();
      setBusy(true);
      try {
        const res = await api.post<{ message: string }>("/attendance/scan-qr", {
          ma_qr: clean,
          ma_hoat_dong: selectedId,
        });
        setBanner({ ok: true, text: res.data.message });
        setLogs((prev) => [
          { id: Date.now(), ok: true, text: res.data.message, time: new Date().toLocaleTimeString("vi-VN") },
          ...prev.slice(0, 14),
        ]);
        setManualQr("");
        loadAttendance(selectedId);
      } catch (err: unknown) {
        const msg = getErrorMessage(err, "Quét QR thất bại.");
        setBanner({ ok: false, text: msg });
        setLogs((prev) => [
          { id: Date.now(), ok: false, text: `${msg} (${clean})`, time: new Date().toLocaleTimeString("vi-VN") },
          ...prev.slice(0, 14),
        ]);
      } finally {
        setBusy(false);
      }
    },
    [selectedId, loadAttendance]
  );

  const startCamera = async () => {
    setCameraErr("");
    if (cameraOn) {
      await stopCamera();
      return;
    }
    try {
      const scanner = new Html5Qrcode("qr-camera-reader");
      scannerRef.current = scanner;
      await scanner.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 230, height: 230 } },
        (decodedText) => {
          const now = Date.now();
          if (
            lastScannedRef.current.code === decodedText &&
            now - lastScannedRef.current.at < 3000
          ) {
            return;
          }
          lastScannedRef.current = { code: decodedText, at: now };
          void submitQr(decodedText);
        },
        () => {
          // ignore per-frame scan miss
        }
      );
      setCameraOn(true);
    } catch (err: unknown) {
      setCameraErr(
        getErrorMessage(err, "Không thể mở camera. Bạn có thể dùng ô nhập/dán mã QR dự phòng bên dưới.")
      );
      scannerRef.current = null;
      setCameraOn(false);
    }
  };

  const openSession = async () => {
    if (!selectedId) return;
    setBusy(true);
    try {
      const res = await api.post<{ message: string }>(`/attendance/events/${selectedId}/open-session`, {
        duration_minutes: 120,
      });
      setBanner({ ok: true, text: res.data.message });
      loadAttendance(selectedId);
    } catch (err: unknown) {
      setBanner({ ok: false, text: getErrorMessage(err, "Không thể mở phiên QR.") });
    } finally {
      setBusy(false);
    }
  };

  const closeSession = async () => {
    if (!selectedId) return;
    setBusy(true);
    try {
      const res = await api.post<{ message: string }>(`/attendance/events/${selectedId}/close-session`);
      setBanner({ ok: true, text: res.data.message });
      loadAttendance(selectedId);
    } catch (err: unknown) {
      setBanner({ ok: false, text: getErrorMessage(err, "Không thể đóng phiên QR.") });
    } finally {
      setBusy(false);
    }
  };

  const finalizeEvent = async () => {
    if (!selectedId || !data) return;
    const confirmed = window.confirm(
      `Xác nhận chốt danh sách tham gia cho "${data.ten}"?\nHệ thống sẽ đóng phiên QR và tự động cộng +${data.diem_ren_luyen_quy_doi} ĐRL cho ${data.so_luong_diem_danh} sinh viên đã điểm danh.`
    );
    if (!confirmed) return;
    setBusy(true);
    try {
      await stopCamera();
      const res = await api.post<{ message: string }>(`/events/${selectedId}/finalize`);
      setBanner({ ok: true, text: res.data.message });
      loadAttendance(selectedId);
    } catch (err: unknown) {
      setBanner({ ok: false, text: getErrorMessage(err, "Chốt danh sách thất bại.") });
    } finally {
      setBusy(false);
    }
  };

  const submitManualAttendance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId || !manualTarget) return;
    if (manualReason.trim().length < 2) {
      setBanner({ ok: false, text: "Vui lòng nhập lý do điểm danh thủ công (tối thiểu 2 ký tự)." });
      return;
    }
    setBusy(true);
    try {
      const res = await api.post<{ message: string }>("/attendance/manual", {
        ma_hoat_dong: selectedId,
        ma_dang_ky: manualTarget.ma_dang_ky,
        ly_do: manualReason.trim(),
      });
      setBanner({ ok: true, text: res.data.message });
      setLogs((prev) => [
        {
          id: Date.now(),
          ok: true,
          text: `[Thủ công] ${res.data.message}`,
          time: new Date().toLocaleTimeString("vi-VN"),
        },
        ...prev.slice(0, 14),
      ]);
      setManualTarget(null);
      setManualReason("");
      loadAttendance(selectedId);
    } catch (err: unknown) {
      setBanner({ ok: false, text: getErrorMessage(err, "Điểm danh thủ công thất bại.") });
    } finally {
      setBusy(false);
    }
  };

  const isSessionOpen = data?.phien_qr?.trang_thai === "DANG_MO";
  const isFinalized = data?.raw_trang_thai === "DA_CHOT";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-ptit-red uppercase">Quét QR Điểm danh & Chốt ĐRL</h1>
          <p className="text-sm text-gray-600 mt-0.5">
            Mở phiên QR, quét mã vé của sinh viên bằng camera hoặc dán mã để kiểm thử, sau đó chốt danh sách tự động cộng điểm rèn luyện.
          </p>
        </div>
      </div>

      {/* Chọn sự kiện */}
      <div className="bg-white border border-gray-300 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-1 min-w-[260px]">
          <label className="text-sm font-bold text-gray-800 whitespace-nowrap">Chọn sự kiện:</label>
          <select
            value={selectedId ?? ""}
            onChange={(e) => {
              void stopCamera();
              setBanner(null);
              setSelectedId(e.target.value ? Number(e.target.value) : null);
            }}
            className="flex-1 border border-gray-400 rounded-xl px-3.5 py-2 text-sm bg-white font-semibold focus:outline-none focus:border-ptit-red"
          >
            {loading ? (
              <option value="">Đang tải...</option>
            ) : events.length === 0 ? (
              <option value="">Chưa có sự kiện đã đăng tải nào</option>
            ) : (
              events.map((ev) => (
                <option key={ev.ma_hoat_dong} value={ev.ma_hoat_dong}>
                  {ev.ten} ({formatStatus(ev.trang_thai)})
                </option>
              ))
            )}
          </select>
        </div>

        {data && !isFinalized && (
          <div className="flex flex-wrap items-center gap-2">
            {isSessionOpen ? (
              <button
                type="button"
                disabled={busy}
                onClick={closeSession}
                className="border-2 border-gray-600 text-gray-800 hover:bg-gray-100 text-xs sm:text-sm font-bold px-4 py-2 rounded-full transition"
              >
                Đóng phiên QR
              </button>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={openSession}
                className="bg-green-600 hover:bg-green-700 text-white text-xs sm:text-sm font-bold px-5 py-2 rounded-full transition"
              >
                Mở phiên điểm danh QR
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={finalizeEvent}
              className="bg-ptit-red hover:bg-ptit-redDark text-white text-xs sm:text-sm font-bold px-5 py-2 rounded-full shadow-xs transition"
            >
              Chốt danh sách & Cộng ĐRL
            </button>
          </div>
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

      {data && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Cột trái: Camera Scanner + Ô nhập mã QR dự phòng + Log quét */}
          <div className="lg:col-span-5 bg-white border border-gray-300 rounded-2xl p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold text-gray-900 uppercase">Trình quét QR</h2>
              <span
                className={`text-xs font-extrabold px-3 py-1 rounded-full ${
                  isFinalized
                    ? "bg-gray-200 text-gray-700"
                    : isSessionOpen
                    ? "bg-[#A3F06D] text-gray-900"
                    : "bg-[#FDE047] text-gray-900"
                }`}
              >
                {isFinalized
                  ? "Đã chốt"
                  : isSessionOpen
                  ? "Phiên QR đang mở"
                  : "Chưa mở phiên QR"}
              </span>
            </div>

            {data.phien_qr && isSessionOpen && (
              <div className="text-xs text-gray-600 bg-ptit-surface rounded-xl px-3 py-2 border">
                Hết hạn lúc: <strong>{new Date(data.phien_qr.thoi_diem_het_han).toLocaleString("vi-VN")}</strong>
              </div>
            )}

            {/* Khung camera html5-qrcode */}
            <div className="space-y-2.5">
              <div
                id="qr-camera-reader"
                className={`w-full rounded-xl overflow-hidden bg-gray-900 border-2 border-ptit-salmon ${
                  cameraOn ? "min-h-[260px]" : "h-[160px] flex items-center justify-center text-gray-400 text-xs"
                }`}
              >
                {!cameraOn && <span>Nhấn “Bật Camera Quét QR” để quét trực tiếp mã QR của sinh viên</span>}
              </div>
              {cameraErr && <div className="text-xs text-ptit-red font-medium">{cameraErr}</div>}
              {!isFinalized && (
                <button
                  type="button"
                  onClick={startCamera}
                  className={`w-full py-2.5 rounded-full text-sm font-bold transition ${
                    cameraOn
                      ? "bg-gray-800 hover:bg-gray-900 text-white"
                      : "bg-ptit-red hover:bg-ptit-redDark text-white"
                  }`}
                >
                  {cameraOn ? "Tắt Camera" : "Bật Camera Quét QR"}
                </button>
              )}
            </div>

            {/* Ô nhập / dán mã QR dự phòng */}
            {!isFinalized && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void submitQr(manualQr);
                }}
                className="border-t pt-4 space-y-2"
              >
                <label className="block text-xs font-bold text-gray-700">
                  Nhập / Dán mã QR dự phòng (khi test trên máy tính):
                </label>
                <div className="flex gap-2">
                  <input
                    value={manualQr}
                    onChange={(e) => setManualQr(e.target.value)}
                    placeholder="PTIT-EV...-SV...-..."
                    className="flex-1 border border-gray-400 rounded-xl px-3 py-2 text-xs font-mono focus:outline-none focus:border-ptit-red"
                  />
                  <button
                    type="submit"
                    disabled={busy || !manualQr.trim()}
                    className="bg-ptit-red hover:bg-ptit-redDark text-white text-xs font-bold px-4 py-2 rounded-xl disabled:opacity-50"
                  >
                    Điểm danh
                  </button>
                </div>
              </form>
            )}

            {/* Lịch sử quét gần nhất */}
            {logs.length > 0 && (
              <div className="border-t pt-3 space-y-1.5">
                <div className="text-xs font-bold text-gray-600 uppercase">Nhật ký quét vừa rồi</div>
                <div className="max-h-40 overflow-y-auto space-y-1.5">
                  {logs.map((l) => (
                    <div
                      key={l.id}
                      className={`text-xs px-3 py-1.5 rounded-lg flex justify-between gap-2 ${
                        l.ok ? "bg-green-50 text-green-800" : "bg-ptit-pink/50 text-ptit-red"
                      }`}
                    >
                      <span className="font-medium">{l.text}</span>
                      <span className="shrink-0 opacity-75">{l.time}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Cột phải: Danh sách sinh viên đăng ký & trạng thái điểm danh */}
          <div className="lg:col-span-7 bg-white border border-gray-300 rounded-2xl p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-extrabold text-gray-900 uppercase">
                Danh sách tham gia ({data.so_luong_diem_danh} / {data.so_luong_dang_ky} đã điểm danh)
              </h2>
              <div className="flex items-center gap-2">
                <span className="bg-ptit-pink text-ptit-redDark text-xs font-extrabold px-3 py-1 rounded-full">
                  Điểm quy đổi: +{data.diem_ren_luyen_quy_doi} ĐRL
                </span>
                {selectedId && (
                  <button
                    type="button"
                    onClick={() => {
                      void downloadFile(
                        `/exports/event-attendance/${selectedId}`,
                        `diem_danh_su_kien_${selectedId}.csv`
                      ).catch((e) =>
                        setBanner({ ok: false, text: getErrorMessage(e, "Xuất danh sách điểm danh thất bại.") })
                      );
                    }}
                    className="border border-green-700 text-green-800 hover:bg-green-50 text-xs font-bold px-3 py-1 rounded-full transition"
                  >
                    ⬇ Xuất Excel
                  </button>
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-ptit-pink text-gray-900 text-xs uppercase font-extrabold">
                  <tr>
                    <th className="py-2.5 px-3">Sinh viên</th>
                    <th className="py-2.5 px-3">MSSV</th>
                    <th className="py-2.5 px-3">Trạng thái</th>
                    <th className="py-2.5 px-3 text-right">Mã QR (Test)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {data.danh_sach.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-gray-500 text-xs">
                        Chưa có sinh viên nào đăng ký sự kiện này.
                      </td>
                    </tr>
                  ) : (
                    data.danh_sach.map((row) => (
                      <tr key={row.ma_dang_ky} className="hover:bg-ptit-surface/70">
                        <td className="py-2.5 px-3 font-semibold text-gray-900">{row.ho_ten}</td>
                        <td className="py-2.5 px-3 text-gray-700">{row.mssv}</td>
                        <td className="py-2.5 px-3">
                          {row.da_diem_danh ? (
                            <div>
                              <span className="inline-block bg-[#A3F06D] text-gray-900 text-xs font-bold px-2.5 py-0.5 rounded-full">
                                ✓ Đã điểm danh
                              </span>
                              {row.thoi_diem_diem_danh && (
                                <div className="text-[11px] text-gray-500 mt-0.5">
                                  {new Date(row.thoi_diem_diem_danh).toLocaleTimeString("vi-VN")}
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="inline-block bg-gray-200 text-gray-700 text-xs font-semibold px-2.5 py-0.5 rounded-full">
                              Chưa điểm danh
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          {!row.da_diem_danh && !isFinalized && (
                            <div className="flex items-center justify-end gap-2">
                              {row.ma_qr && (
                                <button
                                  type="button"
                                  onClick={() => setManualQr(row.ma_qr || "")}
                                  className="text-xs font-bold text-gray-600 hover:text-ptit-red hover:underline"
                                >
                                  Dán QR
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setManualTarget({
                                    ma_dang_ky: row.ma_dang_ky,
                                    ho_ten: row.ho_ten,
                                    mssv: row.mssv,
                                  });
                                  setManualReason("");
                                }}
                                className="text-xs font-bold text-ptit-red border border-ptit-salmon bg-ptit-pink/40 hover:bg-ptit-pink px-2.5 py-1 rounded-full transition"
                              >
                                Điểm danh tay
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Modal điểm danh thủ công dự phòng */}
      {manualTarget && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-gray-200 space-y-4">
            <h2 className="text-lg font-extrabold text-ptit-red uppercase">Điểm danh thủ công dự phòng</h2>
            <p className="text-sm text-gray-700">
              Xác nhận có mặt cho sinh viên <strong>{manualTarget.ho_ten}</strong> ({manualTarget.mssv}).
              Hành động này sẽ được ghi vào nhật ký hệ thống (Audit Log).
            </p>
            <form onSubmit={submitManualAttendance} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Lý do điểm danh tay <span className="text-ptit-red">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={manualReason}
                  onChange={(e) => setManualReason(e.target.value)}
                  placeholder="VD: Điện thoại sinh viên hết pin / Camera lỗi không quét được QR"
                  className="w-full border border-gray-400 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-ptit-red"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setManualTarget(null);
                    setManualReason("");
                  }}
                  className="px-4 py-2 rounded-full text-xs font-bold border border-gray-400 text-gray-700 hover:bg-gray-100"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2 rounded-full text-xs font-bold bg-ptit-red hover:bg-ptit-redDark text-white disabled:opacity-50"
                >
                  Xác nhận có mặt
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
