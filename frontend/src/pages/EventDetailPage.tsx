import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api, resolveMediaUrl } from "../api";
import { useAuth } from "../auth";
import type { EventItem, RegistrationResult, StudentMe } from "../types";
import { getErrorMessage } from "../utils/labels";

const TAG_STYLES = [
  "bg-[#CCF0FE] text-sky-900",
  "bg-[#E3B5F2] text-purple-900",
  "bg-[#FEF08A] text-amber-900",
  "bg-ptit-pink text-ptit-redDark",
];

function formatDate(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}

function formatTimeRange(startIso: string, endIso: string): string {
  const s = new Date(startIso);
  const e = new Date(endIso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(s.getHours())}:${pad(s.getMinutes())} - ${pad(e.getHours())}:${pad(e.getMinutes())}`;
}

function formatDeadline(iso?: string | null): string {
  if (!iso) return "Trước giờ bắt đầu sự kiện";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `Trước ${pad(d.getHours())}:${pad(d.getMinutes())} Ngày ${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}

export default function EventDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const [ev, setEv] = useState<EventItem | null>(null);
  const [me, setMe] = useState<StudentMe | null>(null);
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");
  const [committed, setCommitted] = useState(false);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const load = useCallback(() => {
    setLoading(true);
    setErr("");
    const mePromise = user?.ma_sinh_vien
      ? api.get<StudentMe>("/students/me").catch(() => null)
      : Promise.resolve(null);
    Promise.all([api.get<EventItem>(`/events/${id}`), mePromise])
      .then(([evRes, meRes]) => {
        setEv(evRes.data);
        setMe(meRes ? meRes.data : null);
        setPhone(meRes?.data.so_dien_thoai || "");
        setNote(evRes.data.ghi_chu_dang_ky || "");
      })
      .catch((e) => setErr(getErrorMessage(e, "Không tải được thông tin sự kiện.")))
      .finally(() => setLoading(false));
  }, [id, user?.ma_sinh_vien]);

  useEffect(() => {
    load();
  }, [load]);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ev) return;
    if (!committed) {
      setErr("Vui lòng xác nhận cam kết tham gia đúng giờ và chấp hành nội quy sự kiện.");
      return;
    }
    setBusy(true);
    setMsg("");
    setErr("");
    try {
      const res = await api.post<RegistrationResult>(`/events/${ev.ma_hoat_dong}/register`, {
        so_dien_thoai: phone.trim() || null,
        ghi_chu: note.trim() || null,
      });
      setMsg(res.data.message);
      load();
    } catch (error: unknown) {
      setErr(getErrorMessage(error, "Đăng ký thất bại."));
    } finally {
      setBusy(false);
    }
  };

  const handleCancel = async () => {
    if (!ev) return;
    setBusy(true);
    setMsg("");
    setErr("");
    try {
      const res = await api.post<RegistrationResult>(`/events/${ev.ma_hoat_dong}/cancel`);
      setMsg(res.data.message);
      setCommitted(false);
      load();
    } catch (error: unknown) {
      setErr(getErrorMessage(error, "Hủy đăng ký thất bại."));
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return <div className="py-12 text-center text-gray-500 text-sm">Đang tải thông tin sự kiện...</div>;
  }

  if (!ev) {
    return (
      <div className="bg-ptit-pink/50 border border-ptit-salmon text-ptit-red rounded-xl p-6 text-sm font-medium">
        {err || "Không tìm thấy sự kiện."}
      </div>
    );
  }

  const now = Date.now();
  const startMs = new Date(ev.thoi_gian_bat_dau).getTime();
  const endMs = new Date(ev.thoi_gian_ket_thuc).getTime();
  const deadlineMs = ev.han_dang_ky ? new Date(ev.han_dang_ky).getTime() : null;

  const isStarted = now >= startMs;
  const isEnded = now >= endMs || ev.trang_thai === "DA_CHOT";
  const isPastDeadline = deadlineMs !== null && now > deadlineMs;
  const isFull = ev.so_cho_con_lai !== null && ev.so_cho_con_lai !== undefined && ev.so_cho_con_lai <= 0;
  const canRegister = !ev.da_dang_ky && ev.mo_dang_ky && !isEnded && !isPastDeadline && !isFull;
  const canCancel = ev.da_dang_ky && !isStarted;

  const coverSrc = resolveMediaUrl(ev.anh_bia_url);
  const speakerSrc = resolveMediaUrl(ev.anh_dien_gia_url);
  const tagList = (ev.tags || "")
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
  if (tagList.length === 0) {
    tagList.push(ev.ten_don_vi);
    if (ev.diem_ren_luyen_quy_doi && ev.diem_ren_luyen_quy_doi > 0) {
      tagList.push(`+${ev.diem_ren_luyen_quy_doi} ĐRL`);
    }
  }

  return (
    <div className="space-y-4 pb-10">
      {/* Breadcrumb giống trang 4 mẫu thiết kế */}
      <div className="text-xs sm:text-sm text-gray-600 flex flex-wrap items-center gap-1.5">
        <Link to="/events" className="hover:text-ptit-red hover:underline">
          Sự kiện
        </Link>
        <span>&gt;</span>
        <span>{ev.ten_don_vi}</span>
        <span>&gt;</span>
        <span className="font-bold text-gray-900">{ev.ten}</span>
      </div>

      {/* Bố cục 2 cột giống mẫu thiết kế */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Cột trái: Ảnh bìa + Thông tin sự kiện + Diễn giả */}
        <section className="lg:col-span-8 bg-white border border-gray-500 rounded-xl p-5 sm:p-6 space-y-6">
          <div className="flex flex-col md:flex-row gap-5">
            {/* Ảnh bìa sự kiện */}
            <div className="w-full md:w-[320px] h-[190px] rounded-lg overflow-hidden shrink-0 bg-gradient-to-br from-ptit-pink via-white to-ptit-gray border border-gray-200 flex flex-col items-center justify-center text-center p-4">
              {coverSrc ? (
                <img src={coverSrc} alt={ev.ten} className="w-full h-full object-cover" />
              ) : (
                <>
                  <span className="text-xs font-bold uppercase text-ptit-red">{ev.ten_don_vi}</span>
                  <span className="text-base font-extrabold text-gray-900 uppercase mt-1">{ev.ten}</span>
                </>
              )}
            </div>

            {/* Tiêu đề, thời gian, địa điểm, tag phân loại */}
            <div className="flex-1 space-y-2.5">
              <h1 className="text-lg sm:text-xl font-bold text-gray-900 leading-snug">{ev.ten}</h1>

              <div className="flex items-center gap-2 text-sm text-gray-800">
                <svg className="w-4 h-4 text-gray-700 shrink-0" fill="none" stroke="currentColor" strokeWidth={1.7} viewBox="0 0 24 24">
                  <rect x="3" y="4" width="18" height="18" rx="2" />
                  <path d="M16 2v4M8 2v4M3 10h18" />
                </svg>
                <span>{formatDate(ev.thoi_gian_bat_dau)}</span>
                <span className="ml-2">{formatTimeRange(ev.thoi_gian_bat_dau, ev.thoi_gian_ket_thuc)}</span>
              </div>

              <div className="flex items-center gap-2 text-sm text-gray-800">
                <svg className="w-4 h-4 text-gray-700 shrink-0" fill="none" stroke="currentColor" strokeWidth={1.7} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 21s-6-5.686-6-10a6 6 0 1112 0c0 4.314-6 10-6 10z" />
                  <circle cx="12" cy="11" r="2.2" />
                </svg>
                <span>{ev.dia_diem || "Đang cập nhật"}</span>
              </div>

              {/* Tag pills nhiều màu giống mẫu */}
              <div className="flex flex-wrap gap-2 pt-2">
                {tagList.map((tag, idx) => (
                  <span
                    key={`${tag}-${idx}`}
                    className={`px-4 py-1.5 rounded-lg text-xs font-semibold ${TAG_STYLES[idx % TAG_STYLES.length]}`}
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Thông tin sự kiện */}
          <div className="space-y-2">
            <h2 className="text-base font-bold text-gray-900">Thông tin sự kiện</h2>
            <p className="text-sm text-gray-800 whitespace-pre-line leading-relaxed">
              {ev.mo_ta || "Đơn vị tổ chức chưa cập nhật mô tả chi tiết cho sự kiện này."}
            </p>
          </div>

          {/* Diễn giả */}
          <div className="space-y-2.5">
            <h2 className="text-base font-bold text-gray-900">Diễn giả</h2>
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-full overflow-hidden bg-ptit-gray border border-gray-300 flex items-center justify-center shrink-0">
                {speakerSrc ? (
                  <img src={speakerSrc} alt={ev.dien_gia || "Diễn giả"} className="w-full h-full object-cover" />
                ) : (
                  <svg className="w-10 h-10 text-gray-400" fill="currentColor" viewBox="0 0 24 24">
                    <circle cx="12" cy="8" r="4" />
                    <path d="M4 20c0-4 3.6-6 8-6s8 2 8 6" />
                  </svg>
                )}
              </div>
              <div>
                <div className="text-sm font-bold text-gray-900">{ev.dien_gia || ev.ten_don_vi}</div>
                <div className="text-xs text-gray-500 mt-0.5">
                  {ev.ten_tieu_chi ? `Quy đổi: ${ev.ten_tieu_chi}` : "Ban tổ chức sự kiện PTIT HCM"}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Cột phải: Form ĐĂNG KÝ THAM GIA SỰ KIỆN giống mẫu thiết kế */}
        <aside className="lg:col-span-4 bg-white border border-gray-500 rounded-xl p-5 sm:p-6 space-y-4">
          <h2 className="text-base sm:text-lg font-extrabold text-gray-900 uppercase">
            {me ? "ĐĂNG KÝ THAM GIA SỰ KIỆN" : "THÔNG TIN ĐĂNG KÝ SỰ KIỆN"}
          </h2>

          {!me ? (
            <div className="space-y-3 text-sm text-gray-700">
              <div className="bg-ptit-surface border border-gray-200 rounded-xl p-4 space-y-2">
                <div>
                  <strong>Đơn vị tổ chức:</strong> {ev.ten_don_vi || "PTIT HCM"}
                </div>
                <div>
                  <strong>Hạn đăng ký:</strong> {formatDeadline(ev.han_dang_ky)}
                </div>
                <div>
                  <strong>Số lượng đã đăng ký:</strong> {ev.so_luong_da_dang_ky}
                  {ev.so_luong_toi_da ? ` / ${ev.so_luong_toi_da}` : ""} sinh viên
                </div>
                {ev.diem_ren_luyen_quy_doi != null && (
                  <div>
                    <strong>Điểm rèn luyện quy đổi:</strong>{" "}
                    <span className="text-ptit-red font-bold">+{ev.diem_ren_luyen_quy_doi} điểm</span>
                  </div>
                )}
              </div>
              <p className="text-xs text-gray-500 leading-relaxed">
                Bạn đang xem chi tiết sự kiện bằng tài khoản quản trị. Chức năng đăng ký tham gia và nhận vé QR chỉ áp dụng cho tài khoản có hồ sơ Sinh viên.
              </p>
              <Link
                to="/admin"
                className="inline-block w-full text-center bg-ptit-red hover:bg-ptit-redDark text-white text-xs font-bold py-2.5 px-4 rounded-full transition"
              >
                Quay lại Cổng Quản trị
              </Link>
            </div>
          ) : (
            <form onSubmit={handleRegister} className="space-y-3.5">
            <div>
              <label className="block text-sm font-bold text-gray-900 mb-1">* Họ và tên</label>
              <div className="bg-ptit-gray rounded-lg px-3.5 py-2.5 text-sm text-gray-900">
                {me?.ho_ten || "-"}
              </div>
            </div>

            <div>
              <label className="block text-sm font-bold text-gray-900 mb-1">* Mã số sinh viên</label>
              <div className="bg-ptit-gray rounded-lg px-3.5 py-2.5 text-sm text-gray-900">
                {me?.mssv || "-"}
              </div>
            </div>

            <div>
              <label className="block text-sm font-bold text-gray-900 mb-1">* Số điện thoại</label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                disabled={ev.da_dang_ky}
                placeholder="Nhập số điện thoại liên hệ"
                className="w-full bg-ptit-gray rounded-lg px-3.5 py-2.5 text-sm text-gray-900 focus:outline-none focus:ring-1 focus:ring-ptit-red disabled:opacity-80"
              />
            </div>

            <div>
              <label className="block text-sm font-bold text-gray-900 mb-1">* Ghi chú (nếu có)</label>
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                disabled={ev.da_dang_ky}
                placeholder="Câu hỏi cho diễn giả hoặc ghi chú..."
                className="w-full bg-ptit-gray rounded-lg px-3.5 py-2.5 text-sm text-gray-900 focus:outline-none focus:ring-1 focus:ring-ptit-red disabled:opacity-80"
              />
            </div>

            {!ev.da_dang_ky && (
              <label className="flex items-start gap-2 text-xs text-gray-800 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={committed}
                  onChange={(e) => setCommitted(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-ptit-red shrink-0"
                />
                <span>Tôi cam kết tham gia đúng giờ và chấp hành nội quy sự kiện.</span>
              </label>
            )}

            {ev.da_dang_ky && ev.ma_qr && (
              <div className="bg-[#A3F06D]/25 border border-[#34B233] rounded-xl p-3 text-center space-y-1">
                <div className="text-xs font-extrabold text-green-900 uppercase">Đã đăng ký thành công</div>
                <div className="font-mono text-xs font-bold text-ptit-red break-all">{ev.ma_qr}</div>
              </div>
            )}

            {err && (
              <div className="text-xs text-ptit-red bg-ptit-pink/60 border border-ptit-salmon rounded-lg px-3 py-2 font-medium">
                {err}
              </div>
            )}
            {msg && (
              <div className="text-xs text-green-800 bg-green-50 border border-green-300 rounded-lg px-3 py-2 font-medium">
                {msg}
              </div>
            )}

            {!ev.da_dang_ky ? (
              <button
                type="submit"
                disabled={!canRegister || busy}
                className="w-full bg-ptit-red hover:bg-ptit-redDark text-white font-bold py-2.5 rounded-full text-sm transition disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {busy
                  ? "Đang xử lý..."
                  : isEnded
                  ? "Sự kiện đã kết thúc"
                  : isPastDeadline
                  ? "Đã hết hạn đăng ký"
                  : isFull
                  ? "Đã hết chỗ"
                  : !ev.mo_dang_ky
                  ? "Tạm đóng đăng ký"
                  : "Xác nhận đăng ký"}
              </button>
            ) : (
              <button
                type="button"
                disabled={!canCancel || busy}
                onClick={handleCancel}
                className="w-full border-2 border-ptit-red text-ptit-red hover:bg-ptit-pink/40 font-bold py-2 rounded-full text-sm transition disabled:opacity-50"
              >
                {busy
                  ? "Đang xử lý..."
                  : isStarted
                  ? "Không thể hủy (sự kiện đã bắt đầu)"
                  : "Hủy đăng ký"}
              </button>
            )}
          </form>
          )}

          <div className="border-t border-gray-300 pt-3 text-center text-xs text-gray-600 space-y-1">
            <div>Hạn đăng ký: {formatDeadline(ev.han_dang_ky)}</div>
            <div>
              Đã đăng ký: <strong>{ev.so_luong_da_dang_ky}</strong>
              {ev.so_luong_toi_da ? ` / ${ev.so_luong_toi_da} chỗ` : " (Không giới hạn)"}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
