import { useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import { getErrorMessage, ROLE_LABELS } from "../utils/labels";
import ptitLogo from "../assets/logo-ptit.png";
import NotificationBell from "./NotificationBell";

interface AdminNavItem {
  to: string;
  label: string;
  end?: boolean;
  roles: string[];
}

const ADMIN_NAV: AdminNavItem[] = [
  {
    to: "/admin",
    label: "Quản lý & Duyệt Sự kiện",
    end: true,
    roles: ["BCN_CLB", "BCH_LCD", "ADMIN_DOAN"],
  },
  {
    to: "/admin/club",
    label: "Thông tin & Cơ cấu CLB",
    roles: ["BCN_CLB"],
  },
  {
    to: "/admin/club",
    label: "Thông tin & Logo LCĐ",
    roles: ["BCH_LCD"],
  },
  {
    to: "/admin/posts",
    label: "Quản lý Bài đăng",
    roles: ["BCN_CLB", "BCH_LCD"],
  },
  {
    to: "/admin/attendance",
    label: "Quét QR Điểm danh",
    roles: ["BCN_CLB", "BCH_LCD", "ADMIN_DOAN"],
  },
  {
    to: "/admin/members",
    label: "Thành viên & Tuyển quân",
    roles: ["BCN_CLB"],
  },
  {
    to: "/admin/training-scores",
    label: "Duyệt ĐRL & Minh chứng",
    roles: ["BCH_LCD", "ADMIN_DOAN"],
  },
  {
    to: "/admin/review-requests",
    label: "Duyệt yêu cầu hồ sơ",
    roles: ["BCH_LCD", "ADMIN_DOAN"],
  },
  {
    to: "/admin/role-requests",
    label: "Duyệt chức vụ & Bàn giao",
    roles: ["ADMIN_DOAN"],
  },
  {
    to: "/admin/system",
    label: "Quản trị Hệ thống",
    roles: ["ADMIN_DOAN"],
  },
];

export default function AdminLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const role = user?.vai_tro || "";

  const [pwOpen, setPwOpen] = useState(false);
  const [emailInput, setEmailInput] = useState(user?.email || "");
  const [emailMsg, setEmailMsg] = useState("");
  const [emailErr, setEmailErr] = useState("");
  const [emailBusy, setEmailBusy] = useState(false);
  const [pwForm, setPwForm] = useState({ old_password: "", new_password: "", confirm_password: "" });
  const [pwBusy, setPwBusy] = useState(false);
  const [pwMsg, setPwMsg] = useState("");
  const [pwErr, setPwErr] = useState("");

  const submitUpdateEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailMsg("");
    setEmailErr("");
    setEmailBusy(true);
    try {
      const res = await api.put<{ message: string; email: string }>("/auth/me/email", {
        email: emailInput.trim(),
      });
      setEmailMsg(res.data.message);
      setEmailInput(res.data.email);
    } catch (error: unknown) {
      setEmailErr(getErrorMessage(error, "Cập nhật email thất bại."));
    } finally {
      setEmailBusy(false);
    }
  };

  const submitChangePw = async (e: React.FormEvent) => {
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
    setPwBusy(true);
    try {
      const res = await api.post<{ message: string }>("/auth/change-password", {
        old_password: pwForm.old_password,
        new_password: pwForm.new_password,
      });
      setPwMsg(res.data.message);
      setPwForm({ old_password: "", new_password: "", confirm_password: "" });
    } catch (error: unknown) {
      setPwErr(getErrorMessage(error, "Đổi mật khẩu thất bại."));
    } finally {
      setPwBusy(false);
    }
  };

  const visibleNav = ADMIN_NAV.filter((n) => n.roles.includes(role));

  return (
    <div className="min-h-screen bg-ptit-surface flex flex-col">
      {/* Header đỏ PTIT toàn chiều ngang */}
      <header className="bg-ptit-red text-white h-[70px] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 shadow-sm sticky top-0 z-30">
        <Link
          to={role === "ADMIN_DOAN" || user?.ma_sinh_vien ? "/" : "/admin"}
          className="flex items-center gap-3 min-w-0 hover:opacity-95 transition"
        >
          <div className="bg-white rounded-lg p-1 shrink-0">
            <img src={ptitLogo} alt="Logo PTIT" className="h-9 w-auto object-contain" />
          </div>
          <div className="leading-tight min-w-0">
            <div className="text-[11px] uppercase tracking-wide text-white/85 truncate">
              Học viện Công nghệ Bưu chính Viễn thông
            </div>
            <div className="text-[15px] sm:text-[17px] font-extrabold uppercase tracking-tight truncate">
              Cổng Quản Trị — {ROLE_LABELS[role] || role}
            </div>
          </div>
        </Link>

        <div className="flex items-center gap-2.5 sm:gap-4 shrink-0">
          {(role === "ADMIN_DOAN" || Boolean(user?.ma_sinh_vien)) && (
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 bg-white text-ptit-red hover:bg-ptit-pink text-xs font-extrabold px-3.5 py-1.5 rounded-full transition shadow-xs"
            >
              {role === "ADMIN_DOAN" ? "Trang chủ" : "Cổng Sinh viên"}
            </Link>
          )}
          <NotificationBell tone="dark" />
          <div className="text-right hidden sm:block leading-tight">
            <div className="text-sm font-bold">{user?.ho_ten || user?.ten_dang_nhap}</div>
            <div className="text-xs text-white/85">{ROLE_LABELS[role] || role}</div>
          </div>
          <button
            type="button"
            onClick={() => {
              setPwOpen(true);
              setEmailInput(user?.email || "");
              setEmailMsg("");
              setEmailErr("");
              setPwMsg("");
              setPwErr("");
              setPwForm({ old_password: "", new_password: "", confirm_password: "" });
            }}
            className="hidden sm:inline-block bg-white/15 hover:bg-white/25 border border-white/30 text-white text-xs font-bold px-3.5 py-2 rounded-full transition"
          >
            Email & MK
          </button>
          <button
            type="button"
            onClick={() => {
              logout();
              navigate("/login");
            }}
            className="bg-white/15 hover:bg-white/25 border border-white/30 text-white text-xs sm:text-sm font-bold px-4 py-2 rounded-full transition"
          >
            Đăng xuất
          </button>
        </div>
      </header>

      <div className="flex-1 flex flex-col md:flex-row w-full">
        {/* Sidebar điều hướng trái (cuộn ngang gọn trên mobile) */}
        <aside className="w-full md:w-[260px] bg-white border-b md:border-b-0 md:border-r border-gray-300 py-3 md:py-5 px-3.5 shrink-0">
          <div className="hidden md:block text-xs font-extrabold uppercase tracking-wider text-gray-500 px-3 mb-2">
            Chức năng quản trị
          </div>
          <nav className="flex md:flex-col gap-1.5 overflow-x-auto pb-1 md:pb-0">
            {visibleNav.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `block px-4 py-2 md:py-2.5 rounded-xl text-xs sm:text-sm whitespace-nowrap transition ${
                    isActive
                      ? "bg-ptit-salmon/90 text-ptit-redDark font-bold shadow-xs"
                      : "text-ptit-red font-semibold hover:bg-ptit-pink/50"
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
        </aside>

        {/* Nội dung chính full-width responsive */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 w-full min-w-0">
          <Outlet />
        </main>
      </div>

      {/* Modal cập nhật Email thật & đổi mật khẩu cho tài khoản Quản trị */}
      {pwOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-ptit-red uppercase">Tài khoản: Email & Mật khẩu</h2>
              <button type="button" onClick={() => setPwOpen(false)} className="text-gray-500 hover:text-ptit-red font-bold">
                ✕
              </button>
            </div>
            <p className="text-xs text-gray-600 -mt-2">
              Tài khoản: <strong>{user?.ten_dang_nhap}</strong> ({ROLE_LABELS[role] || role})
            </p>

            {/* 1. Tự cập nhật Email thật nhận OTP */}
            <form onSubmit={submitUpdateEmail} className="space-y-2.5 border-b pb-4">
              <div className="text-xs font-extrabold uppercase text-gray-800">1. Cập nhật Email nhận OTP</div>
              <div className="flex gap-2">
                <input
                  type="email"
                  required
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="Nhập email thật (VD: tenban@gmail.com)"
                  className="flex-1 border border-gray-400 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-ptit-red"
                />
                <button
                  type="submit"
                  disabled={emailBusy}
                  className="px-4 py-2 rounded-xl bg-ptit-red hover:bg-ptit-redDark text-white text-xs font-bold disabled:opacity-50 shrink-0"
                >
                  {emailBusy ? "Lưu..." : "Lưu Email"}
                </button>
              </div>
              {emailErr && <div className="text-xs text-ptit-red font-semibold">{emailErr}</div>}
              {emailMsg && <div className="text-xs text-green-700 font-semibold">✓ {emailMsg}</div>}
            </form>

            {/* 2. Đổi mật khẩu */}
            <form onSubmit={submitChangePw} className="space-y-3">
              <div className="text-xs font-extrabold uppercase text-gray-800">2. Đổi mật khẩu</div>
              <input
                type="password"
                required
                value={pwForm.old_password}
                onChange={(e) => setPwForm({ ...pwForm, old_password: e.target.value })}
                placeholder="Mật khẩu hiện tại *"
                className="w-full border border-gray-400 rounded-xl px-3.5 py-2 text-sm"
              />
              <input
                type="password"
                required
                minLength={6}
                value={pwForm.new_password}
                onChange={(e) => setPwForm({ ...pwForm, new_password: e.target.value })}
                placeholder="Mật khẩu mới (≥8 ký tự, gồm chữ & số) *"
                className="w-full border border-gray-400 rounded-xl px-3.5 py-2 text-sm"
              />
              <input
                type="password"
                required
                minLength={6}
                value={pwForm.confirm_password}
                onChange={(e) => setPwForm({ ...pwForm, confirm_password: e.target.value })}
                placeholder="Xác nhận mật khẩu mới *"
                className="w-full border border-gray-400 rounded-xl px-3.5 py-2 text-sm"
              />
              {pwErr && <div className="text-xs text-ptit-red font-semibold">{pwErr}</div>}
              {pwMsg && <div className="text-xs text-green-700 font-semibold">✓ {pwMsg}</div>}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPwOpen(false)}
                  className="px-4 py-2 rounded-full border border-gray-400 text-xs font-bold text-gray-700"
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  disabled={pwBusy}
                  className="px-5 py-2 rounded-full bg-ptit-red hover:bg-ptit-redDark text-white text-xs font-bold disabled:opacity-50"
                >
                  {pwBusy ? "Đang lưu..." : "Cập nhật mật khẩu"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
