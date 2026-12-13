import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import { api, resolveMediaUrl, uploadImage } from "../api";
import { useAuth } from "../auth";
import type { MyEventTicket, ReviewRequest, StudentMe } from "../types";
import type { NotificationItem } from "../components/NotificationBell";
import { formatStatus, getErrorMessage } from "../utils/labels";

type Section = "info" | "review" | "my-events" | "notifications" | "security";

const VALID_SECTIONS: Section[] = ["info", "review", "my-events", "notifications", "security"];

export default function ProfilePage() {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get("tab") as Section | null;
  const [section, setSection] = useState<Section>(
    initialTab && VALID_SECTIONS.includes(initialTab) ? initialTab : "info"
  );

  const [me, setMe] = useState<StudentMe | null>(null);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ so_dien_thoai: "", email: "", dia_chi: "" });
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  // Gửi xét duyệt
  const [requests, setRequests] = useState<ReviewRequest[]>([]);
  const [reviewForm, setReviewForm] = useState({
    clb: "",
    chuc_vu: "",
    thoi_gian: "",
    noi_dung: "",
    ghi_chu: "",
    duong_dan_minh_chung: "",
  });
  const [uploadingReviewFile, setUploadingReviewFile] = useState(false);
  const [reviewMsg, setReviewMsg] = useState("");
  const [reviewErr, setReviewErr] = useState("");

  // Yêu cầu xác nhận chức vụ gửi BCH Đoàn Học viện (Sơ đồ 2.4.1)
  const [roleOpts, setRoleOpts] = useState<{
    clubs: { ma_clb: number; ten: string }[];
    chi_doans: { ma_chi_doan: number; ten: string }[];
  } | null>(null);
  const [myRoleReqs, setMyRoleReqs] = useState<
    { ma_yeu_cau: number; chuc_vu_de_nghi: string; ten_don_vi: string; ly_do: string; trang_thai: string; ly_do_tu_choi: string | null; thoi_diem_gui: string }[]
  >([]);
  const [roleReqType, setRoleReqType] = useState<"CLB" | "CHI_DOAN">("CLB");
  const [roleReqUnit, setRoleReqUnit] = useState("");
  const [roleReqReason, setRoleReqReason] = useState("");
  const [roleReqMsg, setRoleReqMsg] = useState("");
  const [roleReqErr, setRoleReqErr] = useState("");

  // Đổi mật khẩu
  const [pwForm, setPwForm] = useState({ old_password: "", new_password: "", confirm_password: "" });
  const [pwMsg, setPwMsg] = useState("");
  const [pwErr, setPwErr] = useState("");

  // Sự kiện của tôi (Vé QR)
  const [myEvents, setMyEvents] = useState<MyEventTicket[]>([]);
  const [zoomTicket, setZoomTicket] = useState<MyEventTicket | null>(null);
  const [ticketMsg, setTicketMsg] = useState("");
  const [ticketErr, setTicketErr] = useState("");
  const [cancelingId, setCancelingId] = useState<number | null>(null);

  const handleCancelTicket = async (ticket: MyEventTicket) => {
    const ok = window.confirm(`Bạn có chắc muốn hủy đăng ký sự kiện "${ticket.ten}"?`);
    if (!ok) return;
    setCancelingId(ticket.ma_hoat_dong);
    setTicketMsg("");
    setTicketErr("");
    try {
      const res = await api.post<{ message: string }>(`/events/${ticket.ma_hoat_dong}/cancel`);
      setTicketMsg(res.data.message);
      await load();
    } catch (e: unknown) {
      setTicketErr(getErrorMessage(e, "Không thể hủy đăng ký sự kiện."));
    } finally {
      setCancelingId(null);
    }
  };

  const handleDownloadPdf = (ticket: MyEventTicket) => {
    const qrEl = document.getElementById(`ticket-qr-${ticket.ma_dang_ky}`);
    const qrSvg = qrEl ? qrEl.innerHTML : "";
    const w = window.open("", "_blank", "width=720,height=640");
    if (!w) return;
    w.document.write(`<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>Vé tham gia - ${ticket.ten}</title>
  <style>
    body { font-family: "Segoe UI", sans-serif; padding: 32px; color: #111827; }
    .card { border: 2px solid #A61D21; border-radius: 16px; padding: 28px; max-width: 560px; margin: 0 auto; }
    .hdr { color: #A61D21; font-size: 13px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; }
    h1 { font-size: 20px; margin: 6px 0 14px; text-transform: uppercase; }
    .meta { font-size: 14px; line-height: 1.7; margin-bottom: 18px; }
    .qr-box { background: #FAD7D7; padding: 18px; border-radius: 12px; text-align: center; }
    .qr-inner { background: #fff; display: inline-block; padding: 12px; border-radius: 8px; }
    .code { font-family: monospace; font-size: 12px; font-weight: 700; color: #8A1619; margin-top: 8px; }
  </style>
</head>
<body>
  <div class="card">
    <div class="hdr">Học viện Công nghệ Bưu chính Viễn thông • Vé tham gia sự kiện</div>
    <h1>${ticket.ten}</h1>
    <div class="meta">
      <div><strong>Đơn vị tổ chức:</strong> ${ticket.ten_don_vi}</div>
      <div><strong>Sinh viên:</strong> ${me?.ho_ten || ""} (${me?.mssv || ""})</div>
      <div><strong>Thời gian:</strong> ${new Date(ticket.thoi_gian_bat_dau).toLocaleString("vi-VN")}</div>
      <div><strong>Địa điểm:</strong> ${ticket.dia_diem || "Đang cập nhật"}</div>
    </div>
    <div class="qr-box">
      <div style="font-weight:700;margin-bottom:8px;">Mã QR tham gia</div>
      <div class="qr-inner">${qrSvg}</div>
      <div class="code">${ticket.ma_qr || ""}</div>
    </div>
  </div>
  <script>window.onload = function() { window.print(); };</script>
</body>
</html>`);
    w.document.close();
  };

  // Thông báo in-app
  const [notifs, setNotifs] = useState<NotificationItem[]>([]);

  const load = async () => {
    const [meRes, rrRes, evRes, notifRes] = await Promise.all([
      api.get<StudentMe>("/students/me"),
      api.get<ReviewRequest[]>("/students/me/review-requests"),
      api.get<MyEventTicket[]>("/students/me/events"),
      api.get<{ unread_count: number; items: NotificationItem[] }>("/notifications/me"),
    ]);
    setMe(meRes.data);
    setForm({
      so_dien_thoai: meRes.data.so_dien_thoai || "",
      email: meRes.data.email || "",
      dia_chi: meRes.data.dia_chi || "",
    });
    setRequests(rrRes.data);
    setMyEvents(evRes.data);
    setNotifs(notifRes.data.items);
  };

  useEffect(() => {
    load().catch(() => setErr("Không tải được hồ sơ sinh viên."));
  }, []);

  const selectSection = (s: Section) => {
    setSection(s);
    if (s === "info") setSearchParams({});
    else setSearchParams({ tab: s });
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg("");
    setErr("");
    if (form.so_dien_thoai && !/^\d{10}$/.test(form.so_dien_thoai.trim())) {
      setErr("Số điện thoại phải đủ 10 chữ số.");
      return;
    }
    try {
      await api.put("/students/me", {
        so_dien_thoai: form.so_dien_thoai.trim() || null,
        email: form.email.trim() || null,
        dia_chi: form.dia_chi.trim() || null,
      });
      setMsg("Đã cập nhật thông tin liên hệ thành công.");
      setEditing(false);
      await load();
    } catch (e: unknown) {
      setErr(getErrorMessage(e, "Cập nhật thất bại."));
    }
  };

  const submitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    setReviewMsg("");
    setReviewErr("");
    const parts = [
      reviewForm.clb.trim() ? `CLB/Đội/Nhóm: ${reviewForm.clb.trim()}` : "",
      reviewForm.chuc_vu.trim() ? `Chức vụ: ${reviewForm.chuc_vu.trim()}` : "",
      reviewForm.thoi_gian.trim() ? `Thời gian: ${reviewForm.thoi_gian.trim()}` : "",
      reviewForm.noi_dung.trim() ? `Nội dung: ${reviewForm.noi_dung.trim()}` : "",
      reviewForm.ghi_chu.trim() ? `Ghi chú: ${reviewForm.ghi_chu.trim()}` : "",
    ].filter(Boolean);

    if (parts.length === 0) {
      setReviewErr("Vui lòng nhập ít nhất thông tin hoạt động hoặc nội dung cần xét duyệt.");
      return;
    }

    try {
      await api.post("/students/me/review-requests", {
        noi_dung: parts.join(" | "),
        duong_dan_minh_chung: reviewForm.duong_dan_minh_chung || null,
      });
      setReviewForm({ clb: "", chuc_vu: "", thoi_gian: "", noi_dung: "", ghi_chu: "", duong_dan_minh_chung: "" });
      setReviewMsg("Đã gửi yêu cầu xét duyệt thành công.");
      const rr = await api.get<ReviewRequest[]>("/students/me/review-requests");
      setRequests(rr.data);
    } catch (e: unknown) {
      setReviewErr(getErrorMessage(e, "Gửi yêu cầu thất bại."));
    }
  };

  useEffect(() => {
    if (section !== "review") return;
    api
      .get<{ clubs: { ma_clb: number; ten: string }[]; chi_doans: { ma_chi_doan: number; ten: string }[] }>("/role-requests/options")
      .then((r) => setRoleOpts(r.data))
      .catch(() => {});
    api
      .get<
        { ma_yeu_cau: number; chuc_vu_de_nghi: string; ten_don_vi: string; ly_do: string; trang_thai: string; ly_do_tu_choi: string | null; thoi_diem_gui: string }[]
      >("/role-requests/me")
      .then((r) => setMyRoleReqs(r.data))
      .catch(() => {});
  }, [section]);

  const submitRoleConfirmation = async (e: React.FormEvent) => {
    e.preventDefault();
    setRoleReqMsg("");
    setRoleReqErr("");
    if (!roleReqUnit || roleReqReason.trim().length < 3) {
      setRoleReqErr("Vui lòng chọn đơn vị và nhập lý do xác nhận chức vụ.");
      return;
    }
    try {
      const res = await api.post<{ message: string }>("/role-requests", {
        loai_don_vi: roleReqType,
        ma_don_vi: Number(roleReqUnit),
        ly_do: roleReqReason.trim(),
      });
      setRoleReqMsg(res.data.message);
      setRoleReqUnit("");
      setRoleReqReason("");
      const rr = await api.get<
        { ma_yeu_cau: number; chuc_vu_de_nghi: string; ten_don_vi: string; ly_do: string; trang_thai: string; ly_do_tu_choi: string | null; thoi_diem_gui: string }[]
      >("/role-requests/me");
      setMyRoleReqs(rr.data);
    } catch (errObj: unknown) {
      setRoleReqErr(getErrorMessage(errObj, "Gửi yêu cầu xác nhận chức vụ thất bại."));
    }
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwMsg("");
    setPwErr("");
    if (pwForm.new_password.length < 8 || !/[A-Za-z]/.test(pwForm.new_password) || !/\d/.test(pwForm.new_password)) {
      setPwErr("Mật khẩu mới tối thiểu 8 ký tự, gồm cả chữ cái và chữ số.");
      return;
    }
    if (pwForm.new_password !== pwForm.confirm_password) {
      setPwErr("Mật khẩu xác nhận không khớp.");
      return;
    }
    try {
      const res = await api.post<{ message: string }>("/auth/change-password", {
        old_password: pwForm.old_password,
        new_password: pwForm.new_password,
      });
      setPwMsg(res.data.message);
      setPwForm({ old_password: "", new_password: "", confirm_password: "" });
    } catch (e: unknown) {
      setPwErr(getErrorMessage(e, "Đổi mật khẩu thất bại."));
    }
  };

  const menu: { key: Section; label: string }[] = [
    { key: "info", label: "Thông tin sinh viên" },
    { key: "review", label: "Gửi xét duyệt" },
    { key: "my-events", label: "Sự kiện của tôi" },
    { key: "notifications", label: "Thông báo" },
    { key: "security", label: "Bảo mật và đăng nhập" },
  ];

  return (
    <div className="min-h-screen bg-ptit-surface flex flex-col">
      {/* Thanh tiêu đề đỏ thẫm trên cùng giống trang 16-18 mẫu thiết kế */}
      <header className="bg-ptit-red text-white h-[66px] px-4 sm:px-7 flex items-center justify-between shadow-sm sticky top-0 z-30">
        <Link
          to="/"
          className="flex items-center gap-2.5 text-white hover:bg-white/15 px-2.5 py-1.5 rounded-xl transition"
        >
          <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
          </svg>
          <span className="font-bold text-sm sm:text-base hidden sm:inline">Quay lại Trang chủ</span>
        </Link>

        {me && (
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-[#DCEEFF] text-[#9BC5EB] flex items-center justify-center overflow-hidden shrink-0 border-2 border-white/80">
              <svg className="w-7 h-7 translate-y-1" fill="currentColor" viewBox="0 0 24 24">
                <circle cx="12" cy="8" r="4" />
                <path d="M4 20c0-4 3.6-6 8-6s8 2 8 6" />
              </svg>
            </div>
            <div className="leading-tight text-right sm:text-left">
              <div className="text-[15px] font-extrabold tracking-wide">{me.mssv}</div>
              <div className="text-[12px] text-white/90">{me.ho_ten}</div>
            </div>
          </div>
        )}
      </header>

      <div className="flex-1 flex flex-col md:flex-row">
        {/* Sidebar trắng bên trái (cuộn ngang gọn trên mobile) */}
        <aside className="w-full md:w-[250px] bg-white border-b md:border-b-0 md:border-r border-gray-300 py-3 md:py-5 px-3.5 shrink-0">
          <nav className="flex md:flex-col gap-1.5 overflow-x-auto pb-1 md:pb-0">
            {menu.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => selectSection(item.key)}
                className={`text-left px-4 py-2 md:py-2.5 rounded-xl text-xs sm:text-[15px] whitespace-nowrap transition md:w-full ${
                  section === item.key
                    ? "bg-ptit-salmon/90 text-ptit-redDark font-bold shadow-xs"
                    : "text-ptit-red font-semibold hover:bg-ptit-pink/50"
                }`}
              >
                {item.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                logout();
                navigate("/login");
              }}
              className="text-left px-4 py-2 md:py-2.5 rounded-xl text-xs sm:text-[15px] whitespace-nowrap font-semibold text-ptit-red hover:bg-ptit-pink/60 transition md:w-full"
            >
              Đăng xuất
            </button>
          </nav>
        </aside>

        {/* Nội dung chính bên phải */}
        <main className="flex-1 p-5 sm:p-8 w-full">
          {!me ? (
            <div className="text-sm text-gray-600">{err || "Đang tải hồ sơ sinh viên..."}</div>
          ) : (
            <>
              {/* Mục 1: Thông tin sinh viên (PDF trang 16) */}
              {section === "info" && (
                <div className="space-y-5">
                  <h1 className="text-2xl font-extrabold text-ptit-red">Chào mừng {me.ho_ten}</h1>

                  {/* Banner hồ sơ đỏ thẫm */}
                  <div className="bg-ptit-red text-white rounded-2xl p-6 flex flex-wrap items-center gap-6 shadow-md">
                    <div className="w-24 h-24 rounded-full bg-[#DCEEFF] text-[#9BC5EB] border-4 border-white/85 flex items-center justify-center overflow-hidden shrink-0">
                      <svg className="w-16 h-16 translate-y-2" fill="currentColor" viewBox="0 0 24 24">
                        <circle cx="12" cy="8" r="4" />
                        <path d="M4 20c0-4 3.6-6 8-6s8 2 8 6" />
                      </svg>
                    </div>
                    <div className="space-y-1">
                      <div className="text-xl sm:text-2xl font-extrabold uppercase tracking-wide">
                        {me.ho_ten}
                      </div>
                      <div className="text-[15px] font-bold text-white/95">{me.mssv}</div>
                      <div className="flex flex-wrap items-center gap-2.5 pt-2">
                        <span className="bg-white/20 text-white text-xs font-semibold px-3.5 py-1 rounded-full">
                          Sinh viên PTIT
                        </span>
                        <span className="bg-ptit-pink text-ptit-redDark text-xs font-bold px-3.5 py-1 rounded-full">
                          {formatStatus(me.trang_thai_doan)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Thẻ chi tiết thông tin cá nhân */}
                  <div>
                    <div className="flex items-center justify-between mb-2.5">
                      <h2 className="text-[15px] font-extrabold text-ptit-red">Thông tin cá nhân</h2>
                      <button
                        type="button"
                        onClick={() => {
                          setEditing((v) => !v);
                          setMsg("");
                          setErr("");
                        }}
                        className="text-sm font-bold text-ptit-red hover:underline"
                      >
                        {editing ? "Hủy chỉnh sửa" : "Chỉnh sửa"}
                      </button>
                    </div>

                    <form
                      onSubmit={save}
                      className="bg-white border border-gray-300 rounded-2xl p-6 shadow-sm space-y-5"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                        <ReadOnlyPill label="Họ và tên" value={me.ho_ten} />
                        <ReadOnlyPill label="Mã số sinh viên" value={me.mssv} />
                        <ReadOnlyPill label="Chi đoàn" value={me.ten_chi_doan || "Chưa cập nhật"} />
                        <ReadOnlyPill label="Trạng thái Đoàn" value={formatStatus(me.trang_thai_doan)} />
                        <ReadOnlyPill label="Ngày vào Đoàn" value={me.ngay_vao_doan || "Chưa cập nhật"} />

                        {editing ? (
                          <>
                            <EditablePill
                              label="Số điện thoại"
                              value={form.so_dien_thoai}
                              onChange={(v) => setForm({ ...form, so_dien_thoai: v })}
                              placeholder="10 chữ số"
                            />
                            <EditablePill
                              label="Email liên hệ"
                              type="email"
                              value={form.email}
                              onChange={(v) => setForm({ ...form, email: v })}
                              placeholder="email@student.ptithcm.edu.vn"
                            />
                            <div className="sm:col-span-2">
                              <EditablePill
                                label="Địa chỉ"
                                value={form.dia_chi}
                                onChange={(v) => setForm({ ...form, dia_chi: v })}
                                placeholder="Nhập địa chỉ liên hệ"
                              />
                            </div>
                          </>
                        ) : (
                          <>
                            <ReadOnlyPill label="Số điện thoại" value={me.so_dien_thoai || "Chưa cập nhật"} />
                            <ReadOnlyPill label="Email liên hệ" value={me.email || "Chưa cập nhật"} />
                            <div className="sm:col-span-2">
                              <ReadOnlyPill label="Địa chỉ" value={me.dia_chi || "Chưa cập nhật"} />
                            </div>
                          </>
                        )}
                      </div>

                      {err && <div className="text-sm text-ptit-red font-medium">{err}</div>}
                      {msg && <div className="text-sm text-green-700 font-medium">{msg}</div>}

                      {editing ? (
                        <div className="flex justify-end gap-3 pt-2 border-t">
                          <button
                            type="button"
                            onClick={() => setEditing(false)}
                            className="px-5 py-2 rounded-full border border-gray-400 text-sm font-semibold text-gray-700 hover:bg-gray-50"
                          >
                            Hủy
                          </button>
                          <button
                            type="submit"
                            className="px-6 py-2 rounded-full bg-ptit-red hover:bg-ptit-redDark text-white text-sm font-bold transition"
                          >
                            Lưu thay đổi
                          </button>
                        </div>
                      ) : (
                        <p className="text-xs text-gray-500 pt-1">
                          * Các thông tin định danh cố định do nhà trường quản lý. Nếu cần đính chính, vui lòng chọn mục{" "}
                          <button
                            type="button"
                            onClick={() => selectSection("review")}
                            className="text-ptit-red font-semibold hover:underline"
                          >
                            Gửi xét duyệt
                          </button>
                          .
                        </p>
                      )}
                    </form>
                  </div>
                </div>
              )}

              {/* Mục 2: Gửi xét duyệt (PDF trang 17) */}
              {section === "review" && (
                <div className="space-y-5">
                  <div>
                    <h1 className="text-2xl font-extrabold text-ptit-red uppercase">GỬI XÉT DUYỆT</h1>
                    <p className="text-sm text-ptit-red/80 mt-0.5">
                      Gửi yêu cầu xác nhận thông tin tham gia Câu lạc bộ hoặc đính chính hồ sơ sinh viên
                    </p>
                  </div>

                  <form onSubmit={submitReview} className="space-y-5">
                    {/* Card 1: Thông tin hoạt động */}
                    <div className="bg-white border border-gray-300 rounded-2xl p-5 shadow-sm space-y-4">
                      <h2 className="text-[16px] font-extrabold text-gray-900">Thông tin hoạt động</h2>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-bold text-gray-700 mb-1">
                            Bạn thuộc CLB / Đội / Nhóm nào?
                          </label>
                          <input
                            value={reviewForm.clb}
                            onChange={(e) => setReviewForm({ ...reviewForm, clb: e.target.value })}
                            placeholder="Ví dụ: CLB Truyền thông C.MC"
                            className="w-full border border-gray-400 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:border-ptit-red"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-gray-700 mb-1">
                            Chức vụ của bạn là gì?
                          </label>
                          <input
                            value={reviewForm.chuc_vu}
                            onChange={(e) => setReviewForm({ ...reviewForm, chuc_vu: e.target.value })}
                            placeholder="Ví dụ: Thành viên Ban Nội dung"
                            className="w-full border border-gray-400 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:border-ptit-red"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-gray-700 mb-1">Thời gian tham gia</label>
                          <input
                            value={reviewForm.thoi_gian}
                            onChange={(e) => setReviewForm({ ...reviewForm, thoi_gian: e.target.value })}
                            placeholder="Ví dụ: Học kỳ 1 năm học 2025 - 2026"
                            className="w-full border border-gray-400 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:border-ptit-red"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-gray-700 mb-1">
                            Nội dung cần xét duyệt / đính chính
                          </label>
                          <input
                            value={reviewForm.noi_dung}
                            onChange={(e) => setReviewForm({ ...reviewForm, noi_dung: e.target.value })}
                            placeholder="Mô tả chi tiết yêu cầu của bạn..."
                            className="w-full border border-gray-400 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:border-ptit-red"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Card 2: Thông tin xác minh (2 khung xanh nhạt nét đứt giống trang 17) */}
                    <div className="bg-white border border-gray-300 rounded-2xl p-5 shadow-sm space-y-4">
                      <h2 className="text-[16px] font-extrabold text-gray-900">Thông tin xác minh</h2>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="bg-[#E0F5FE] border-2 border-dashed border-sky-400 rounded-2xl p-4 flex flex-col items-center justify-center text-center min-h-[115px] space-y-2">
                          <div className="text-sm font-bold text-sky-900">Tài liệu minh chứng (JPG/PNG/PDF ≤ 5MB)</div>
                          <label className="cursor-pointer bg-white border border-sky-500 text-sky-900 hover:bg-sky-50 text-xs font-bold px-4 py-1.5 rounded-full transition">
                            {uploadingReviewFile ? "Đang tải tệp..." : "Chọn tệp minh chứng"}
                            <input
                              type="file"
                              accept=".jpg,.jpeg,.png,.webp,.pdf"
                              className="hidden"
                              onChange={async (e) => {
                                const f = e.target.files?.[0];
                                if (!f) return;
                                setUploadingReviewFile(true);
                                setReviewErr("");
                                try {
                                  const url = await uploadImage(f, "review_requests");
                                  setReviewForm((p) => ({ ...p, duong_dan_minh_chung: url }));
                                } catch (err: unknown) {
                                  setReviewErr(getErrorMessage(err, "Tải tệp minh chứng thất bại."));
                                } finally {
                                  setUploadingReviewFile(false);
                                }
                              }}
                            />
                          </label>
                          {reviewForm.duong_dan_minh_chung && (
                            <div className="text-xs text-green-700 font-semibold">✓ Đã đính kèm tệp minh chứng</div>
                          )}
                        </div>
                        <div className="bg-[#E0F5FE] border-2 border-dashed border-sky-400 rounded-2xl p-4 flex flex-col">
                          <label className="text-sm font-bold text-sky-900 mb-1.5">Ghi chú thêm (nếu có)</label>
                          <textarea
                            rows={2}
                            value={reviewForm.ghi_chu}
                            onChange={(e) => setReviewForm({ ...reviewForm, ghi_chu: e.target.value })}
                            placeholder="Nhập ghi chú gửi Ban Chủ nhiệm / BCH Đoàn..."
                            className="w-full bg-white/80 border border-sky-300 rounded-xl px-3 py-2 text-xs text-gray-800 focus:outline-none focus:border-ptit-red"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Hộp Lưu ý màu đỏ thẫm giống trang 17 */}
                    <div className="bg-ptit-red text-white rounded-2xl p-4 text-sm space-y-1 shadow-sm">
                      <div className="font-extrabold">Lưu ý:</div>
                      <ul className="list-disc pl-5 text-white/95 text-xs sm:text-sm space-y-0.5">
                        <li>Vui lòng cung cấp thông tin chính xác để Ban Chủ nhiệm CLB và BCH Đoàn đối chiếu.</li>
                        <li>Thời gian xét duyệt dự kiến từ 3 – 5 ngày làm việc.</li>
                      </ul>
                    </div>

                    {reviewErr && <div className="text-sm text-ptit-red font-medium">{reviewErr}</div>}
                    {reviewMsg && <div className="text-sm text-green-700 font-medium">{reviewMsg}</div>}

                    <div className="flex justify-center">
                      <button
                        type="submit"
                        className="bg-ptit-red hover:bg-ptit-redDark text-white font-bold px-10 py-2.5 rounded-full shadow-sm transition"
                      >
                        Gửi xét duyệt
                      </button>
                    </div>
                  </form>

                  {/* Lịch sử yêu cầu đã gửi */}
                  <div className="bg-white border border-gray-300 rounded-2xl p-5 shadow-sm">
                    <h2 className="text-[15px] font-extrabold text-gray-900 mb-3">
                      Lịch sử yêu cầu ({requests.length})
                    </h2>
                    <div className="space-y-2.5">
                      {requests.map((r) => (
                        <div
                          key={r.ma_yeu_cau}
                          className="bg-ptit-gray rounded-xl px-4 py-3 text-sm flex items-center justify-between gap-3 flex-wrap"
                        >
                          <div>
                            <div className="font-medium text-gray-900">{r.noi_dung || "(Không có nội dung)"}</div>
                            <div className="text-xs text-gray-500 mt-0.5 flex flex-wrap items-center gap-3">
                              <span>{new Date(r.thoi_diem_gui).toLocaleString("vi-VN")}</span>
                              {r.duong_dan_minh_chung && (
                                <a
                                  href={resolveMediaUrl(r.duong_dan_minh_chung) || "#"}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-ptit-red font-bold hover:underline"
                                >
                                  Xem tệp đính kèm ↗
                                </a>
                              )}
                            </div>
                          </div>
                          <span className="text-xs px-3 py-1 rounded-full bg-ptit-pink text-ptit-redDark font-bold whitespace-nowrap">
                            {formatStatus(r.trang_thai)}
                          </span>
                        </div>
                      ))}
                      {requests.length === 0 && (
                        <div className="text-sm text-gray-500">Chưa có yêu cầu xét duyệt nào.</div>
                      )}
                    </div>
                  </div>

                  {/* Yêu cầu xác nhận chức vụ (Sơ đồ 2.4.1 — Gửi BCH Đoàn Học viện duyệt phân quyền) */}
                  <div className="bg-white border border-gray-300 rounded-2xl p-5 shadow-sm space-y-4">
                    <div>
                      <h2 className="text-[15px] font-extrabold text-ptit-red uppercase">
                        Yêu cầu xác nhận chức vụ (Chủ nhiệm CLB / Bí thư Chi đoàn)
                      </h2>
                      <p className="text-xs text-gray-600 mt-0.5">
                        Gửi yêu cầu tới BCH Đoàn Học viện để xác nhận chức vụ và cấp quyền quản trị đơn vị cho tài khoản của bạn.
                      </p>
                    </div>
                    <form onSubmit={submitRoleConfirmation} className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                      <div>
                        <label className="block text-xs font-bold text-gray-700 mb-1">Chức vụ đề nghị</label>
                        <select
                          value={roleReqType}
                          onChange={(e) => {
                            setRoleReqType(e.target.value as "CLB" | "CHI_DOAN");
                            setRoleReqUnit("");
                          }}
                          className="w-full border border-gray-400 rounded-xl px-3 py-2 text-sm bg-white"
                        >
                          <option value="CLB">Chủ nhiệm CLB</option>
                          <option value="CHI_DOAN">Bí thư Chi đoàn</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-gray-700 mb-1">Đơn vị</label>
                        <select
                          required
                          value={roleReqUnit}
                          onChange={(e) => setRoleReqUnit(e.target.value)}
                          className="w-full border border-gray-400 rounded-xl px-3 py-2 text-sm bg-white"
                        >
                          <option value="">-- Chọn đơn vị --</option>
                          {roleReqType === "CLB"
                            ? (roleOpts?.clubs || []).map((c) => (
                                <option key={c.ma_clb} value={c.ma_clb}>
                                  {c.ten}
                                </option>
                              ))
                            : (roleOpts?.chi_doans || []).map((cd) => (
                                <option key={cd.ma_chi_doan} value={cd.ma_chi_doan}>
                                  {cd.ten}
                                </option>
                              ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-gray-700 mb-1">Lý do / Số quyết định *</label>
                        <input
                          required
                          value={roleReqReason}
                          onChange={(e) => setRoleReqReason(e.target.value)}
                          placeholder="VD: Theo quyết định bổ nhiệm nhiệm kỳ 2026..."
                          className="w-full border border-gray-400 rounded-xl px-3 py-2 text-sm"
                        />
                      </div>
                      <div className="sm:col-span-3 flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs font-semibold">
                          {roleReqErr && <span className="text-ptit-red">{roleReqErr}</span>}
                          {roleReqMsg && <span className="text-green-700">✓ {roleReqMsg}</span>}
                        </div>
                        <button
                          type="submit"
                          className="bg-ptit-red hover:bg-ptit-redDark text-white text-xs font-bold px-6 py-2 rounded-full"
                        >
                          Gửi BCH Đoàn xét duyệt
                        </button>
                      </div>
                    </form>

                    {myRoleReqs.length > 0 && (
                      <div className="space-y-2 border-t pt-3">
                        <div className="text-xs font-bold text-gray-600 uppercase">Lịch sử yêu cầu chức vụ</div>
                        {myRoleReqs.map((mr) => (
                          <div key={mr.ma_yeu_cau} className="bg-ptit-gray rounded-xl px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <span className="font-bold text-gray-900">
                                {mr.chuc_vu_de_nghi} — {mr.ten_don_vi}
                              </span>
                              <div className="text-gray-600">{mr.ly_do}</div>
                              {mr.ly_do_tu_choi && <div className="text-ptit-red">Từ chối: {mr.ly_do_tu_choi}</div>}
                            </div>
                            <span className="px-3 py-1 rounded-full bg-ptit-pink text-ptit-redDark font-bold">
                              {formatStatus(mr.trang_thai)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Mục 3: Sự kiện của tôi (PDF trang 18 — Thẻ vé QR 4 cột giống mẫu thiết kế) */}
              {section === "my-events" && (
                <div className="space-y-5">
                  {ticketErr && (
                    <div className="bg-ptit-pink/60 border border-ptit-salmon text-ptit-red rounded-xl px-4 py-3 text-sm font-medium">
                      {ticketErr}
                    </div>
                  )}
                  {ticketMsg && (
                    <div className="bg-green-50 border border-green-300 text-green-800 rounded-xl px-4 py-3 text-sm font-medium">
                      {ticketMsg}
                    </div>
                  )}

                  {myEvents.length === 0 ? (
                    <div className="bg-white border-2 border-dashed border-ptit-salmon rounded-3xl p-10 text-center text-sm text-gray-600">
                      Bạn chưa đăng ký sự kiện nào. Hãy vào mục{" "}
                      <Link to="/events" className="text-ptit-red font-bold hover:underline">
                        Sự Kiện
                      </Link>{" "}
                      để đăng ký tham gia!
                    </div>
                  ) : (
                    <div className="space-y-5">
                      {myEvents.map((ticket) => {
                        const coverSrc = resolveMediaUrl(ticket.anh_bia_url);
                        const isStarted = Date.now() >= new Date(ticket.thoi_gian_bat_dau).getTime();
                        const canCancel = !ticket.da_diem_danh && !isStarted;

                        return (
                          <div
                            key={ticket.ma_dang_ky}
                            className="bg-white border-2 border-ptit-salmon rounded-[24px] px-5 py-4 shadow-sm flex flex-col lg:flex-row items-stretch lg:items-center gap-5"
                          >
                            {/* Cột 1: Ảnh bìa sự kiện */}
                            <Link
                              to={`/events/${ticket.ma_hoat_dong}`}
                              className="w-full lg:w-44 h-28 rounded-lg overflow-hidden shrink-0 bg-gradient-to-br from-ptit-pink via-white to-ptit-gray border border-gray-200 flex flex-col items-center justify-center text-center p-2.5"
                            >
                              {coverSrc ? (
                                <img src={coverSrc} alt={ticket.ten} className="w-full h-full object-cover" />
                              ) : (
                                <>
                                  <span className="text-[10px] font-bold uppercase text-ptit-red">
                                    {ticket.ten_don_vi}
                                  </span>
                                  <span className="text-xs font-extrabold text-gray-900 uppercase mt-1 line-clamp-2">
                                    {ticket.ten}
                                  </span>
                                </>
                              )}
                            </Link>

                            {/* Cột 2: Tên sự kiện, CLB, Thời gian, Địa điểm */}
                            <div className="flex-1 min-w-0 space-y-1">
                              <Link
                                to={`/events/${ticket.ma_hoat_dong}`}
                                className="text-[15px] sm:text-[16px] font-extrabold text-gray-900 uppercase hover:text-ptit-red transition block leading-snug"
                              >
                                {ticket.ten}
                              </Link>
                              <div className="text-xs sm:text-sm font-medium text-[#1D5B9B]">
                                {ticket.ten_don_vi}
                              </div>

                              <div className="pt-2 space-y-0.5 text-xs sm:text-sm text-[#1D5B9B]">
                                <div>
                                  Thời Gian: {new Date(ticket.thoi_gian_bat_dau).toLocaleString("vi-VN")}
                                </div>
                                <div>Địa Điểm: {ticket.dia_diem || "Đang cập nhật"}</div>
                              </div>

                              {ticket.da_diem_danh && (
                                <div className="pt-1">
                                  <span className="inline-block bg-[#A3F06D] text-gray-900 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full">
                                    ✓ Đã điểm danh
                                  </span>
                                </div>
                              )}
                            </div>

                            {/* Cột 3: Khối hồng "Mã QR tham gia" */}
                            {ticket.ma_qr && (
                              <button
                                type="button"
                                onClick={() => setZoomTicket(ticket)}
                                title="Nhấn để phóng to mã QR"
                                className="bg-ptit-pink px-5 py-3 flex flex-col items-center justify-center text-center shrink-0 min-w-[152px] hover:brightness-95 transition"
                              >
                                <span className="text-xs font-semibold text-gray-900 mb-2">
                                  Mã QR tham gia
                                </span>
                                <div
                                  id={`ticket-qr-${ticket.ma_dang_ky}`}
                                  className="bg-white p-1.5 rounded-sm shadow-2xs"
                                >
                                  <QRCodeSVG value={ticket.ma_qr} size={86} level="M" />
                                </div>
                              </button>
                            )}

                            {/* Cột 4: 3 nút dọc Chi tiết / Tải xuống PDF / Hủy đăng kí */}
                            <div className="flex flex-row lg:flex-col gap-2.5 lg:w-[150px] shrink-0">
                              <Link
                                to={`/events/${ticket.ma_hoat_dong}`}
                                className="flex-1 lg:flex-none border border-[#3B4A8B] text-gray-900 hover:bg-blue-50 text-xs sm:text-sm font-semibold py-1.5 px-3 text-center transition"
                              >
                                Chi tiết
                              </Link>
                              <button
                                type="button"
                                onClick={() => handleDownloadPdf(ticket)}
                                className="flex-1 lg:flex-none border border-[#43A047] text-[#2E7D32] hover:bg-green-50 text-xs sm:text-sm font-semibold py-1.5 px-3 text-center transition"
                              >
                                Tải xuống PDF
                              </button>
                              <button
                                type="button"
                                disabled={!canCancel || cancelingId === ticket.ma_hoat_dong}
                                onClick={() => handleCancelTicket(ticket)}
                                title={
                                  ticket.da_diem_danh
                                    ? "Đã điểm danh, không thể hủy"
                                    : isStarted
                                    ? "Sự kiện đã bắt đầu, không thể hủy"
                                    : "Hủy đăng ký sự kiện"
                                }
                                className="flex-1 lg:flex-none border border-[#D32F2F] text-[#C62828] hover:bg-red-50 text-xs sm:text-sm font-semibold py-1.5 px-3 text-center transition disabled:opacity-40 disabled:cursor-not-allowed"
                              >
                                {cancelingId === ticket.ma_hoat_dong ? "Đang hủy..." : "Hủy đăng kí"}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Modal phóng to mã QR khi nhấn vào khối Mã QR tham gia */}
                  {zoomTicket && zoomTicket.ma_qr && (
                    <div
                      className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
                      onClick={() => setZoomTicket(null)}
                    >
                      <div
                        className="bg-white rounded-3xl p-7 max-w-sm w-full text-center space-y-4 shadow-2xl border-4 border-ptit-red"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="text-xs font-bold uppercase text-ptit-red">{zoomTicket.ten_don_vi}</div>
                        <h3 className="text-lg font-extrabold text-gray-900 leading-snug">{zoomTicket.ten}</h3>
                        <div className="bg-ptit-pink/50 p-5 rounded-2xl inline-block">
                          <div className="bg-white p-3 rounded-xl">
                            <QRCodeSVG value={zoomTicket.ma_qr} size={220} level="H" />
                          </div>
                        </div>
                        <div className="text-sm font-bold text-gray-900">
                          {me.ho_ten} — {me.mssv}
                        </div>
                        <div className="font-mono text-xs bg-ptit-gray rounded-lg px-3 py-2 text-ptit-red font-bold break-all select-all">
                          {zoomTicket.ma_qr}
                        </div>
                        <button
                          type="button"
                          onClick={() => setZoomTicket(null)}
                          className="w-full bg-ptit-red hover:bg-ptit-redDark text-white font-bold py-2.5 rounded-full text-sm transition"
                        >
                          Đóng
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Mục 4: Thông báo in-app thật */}
              {section === "notifications" && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h1 className="text-2xl font-extrabold text-ptit-red uppercase">THÔNG BÁO ({notifs.length})</h1>
                    {notifs.some((n) => !n.da_doc) && (
                      <button
                        type="button"
                        onClick={async () => {
                          await api.post("/notifications/read-all");
                          setNotifs((p) => p.map((x) => ({ ...x, da_doc: true })));
                        }}
                        className="text-xs font-bold text-ptit-red hover:underline"
                      >
                        Đánh dấu tất cả đã đọc
                      </button>
                    )}
                  </div>
                  <div className="bg-white border border-gray-300 rounded-2xl overflow-hidden shadow-sm divide-y divide-gray-200">
                    {notifs.length === 0 ? (
                      <div className="p-8 text-center text-sm text-gray-500">Bạn chưa có thông báo nào.</div>
                    ) : (
                      notifs.map((n) => (
                        <div
                          key={n.ma_thong_bao}
                          onClick={async () => {
                            if (!n.da_doc) {
                              await api.post(`/notifications/${n.ma_thong_bao}/read`);
                              setNotifs((p) =>
                                p.map((x) => (x.ma_thong_bao === n.ma_thong_bao ? { ...x, da_doc: true } : x))
                              );
                            }
                          }}
                          className={`p-4 cursor-pointer transition ${
                            n.da_doc ? "bg-white hover:bg-gray-50" : "bg-ptit-pink/35 hover:bg-ptit-pink/50"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className={`text-sm ${n.da_doc ? "font-semibold text-gray-800" : "font-extrabold text-ptit-redDark"}`}>
                              {n.tieu_de}
                            </span>
                            <span className="text-xs text-gray-400 shrink-0">
                              {new Date(n.thoi_diem_tao).toLocaleString("vi-VN")}
                            </span>
                          </div>
                          {n.noi_dung && <p className="text-xs sm:text-sm text-gray-600 mt-1">{n.noi_dung}</p>}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* Mục 5: Bảo mật và đăng nhập */}
              {section === "security" && (
                <div className="space-y-4">
                  <h1 className="text-2xl font-extrabold text-ptit-red uppercase">BẢO MẬT VÀ ĐĂNG NHẬP</h1>
                  <div className="bg-white border border-gray-300 rounded-2xl p-6 shadow-sm max-w-lg">
                    <p className="text-sm text-gray-600 mb-4">
                      Đổi mật khẩu định kỳ để bảo vệ tài khoản sinh viên của bạn.
                    </p>
                    <form onSubmit={changePassword} className="space-y-3.5">
                      <div>
                        <label className="block text-sm font-semibold text-gray-800 mb-1">Mật khẩu hiện tại</label>
                        <input
                          type="password"
                          required
                          value={pwForm.old_password}
                          onChange={(e) => setPwForm({ ...pwForm, old_password: e.target.value })}
                          className="w-full border border-gray-400 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:border-ptit-red"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-semibold text-gray-800 mb-1">
                          Mật khẩu mới (≥8 ký tự, gồm chữ cái & chữ số)
                        </label>
                        <input
                          type="password"
                          required
                          value={pwForm.new_password}
                          onChange={(e) => setPwForm({ ...pwForm, new_password: e.target.value })}
                          className="w-full border border-gray-400 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:border-ptit-red"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-semibold text-gray-800 mb-1">Xác nhận mật khẩu mới</label>
                        <input
                          type="password"
                          required
                          value={pwForm.confirm_password}
                          onChange={(e) => setPwForm({ ...pwForm, confirm_password: e.target.value })}
                          className="w-full border border-gray-400 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:border-ptit-red"
                        />
                      </div>
                      {pwErr && <div className="text-sm text-ptit-red font-medium">{pwErr}</div>}
                      {pwMsg && <div className="text-sm text-green-700 font-medium">{pwMsg}</div>}
                      <button
                        type="submit"
                        className="bg-ptit-red hover:bg-ptit-redDark text-white font-bold px-7 py-2.5 rounded-full text-sm transition"
                      >
                        Cập nhật mật khẩu
                      </button>
                    </form>
                  </div>
                </div>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}

function ReadOnlyPill({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-xs font-bold text-gray-600 mb-1">{label}</div>
      <div className="bg-ptit-gray rounded-xl px-3.5 py-2.5 text-sm font-medium text-gray-900 border border-gray-200">
        {value}
      </div>
    </div>
  );
}

function EditablePill({
  label,
  value,
  onChange,
  placeholder,
  type = "text",
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
}) {
  return (
    <div>
      <label className="block text-xs font-bold text-ptit-red mb-1">{label}</label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full bg-white rounded-xl px-3.5 py-2.5 text-sm text-gray-900 border border-ptit-salmon focus:outline-none focus:border-ptit-red"
      />
    </div>
  );
}
