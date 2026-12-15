import { useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../auth";
import { ROLE_LABELS } from "../utils/labels";
import ptitLogo from "../assets/logo-ptit.png";
import NotificationBell from "./NotificationBell";

const nav = [
  { to: "/", label: "Trang chủ" },
  { to: "/events", label: "Sự Kiện" },
  { to: "/clubs", label: "Thông tin" },
  { to: "/score", label: "Điểm rèn luyện" },
  { to: "/evidence", label: "Minh chứng" },
];

export default function Layout() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [search, setSearch] = useState("");

  const onSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = search.trim();
    navigate(q ? `/clubs?q=${encodeURIComponent(q)}` : "/clubs");
  };

  return (
    <div className="min-h-screen bg-white text-gray-900">
      <header className="bg-white sticky top-0 z-30">
        {/* Hàng 1: Logo PTIT + Thanh tìm kiếm + Chuông thông báo + Avatar & MSSV */}
        <div className="border-b border-gray-400">
          <div className="w-full px-4 sm:px-6 lg:px-8 h-[76px] flex items-center justify-between gap-4">
            {/* Logo & Tên cổng */}
            <Link to="/" className="flex items-center gap-3 shrink-0">
              <img
                src={ptitLogo}
                alt="Logo PTIT"
                className="h-12 sm:h-14 w-auto object-contain shrink-0"
              />
              <div className="leading-tight">
                <div className="text-[11px] sm:text-[12px] uppercase tracking-tight text-gray-600 font-medium">
                  Học viện Công nghệ Bưu chính Viễn thông
                </div>
                <div className="text-[15px] sm:text-[18px] font-extrabold text-ptit-red uppercase tracking-tight mt-0.5">
                  Cổng Quản Lý Câu Lạc Bộ
                </div>
              </div>
            </Link>

            {/* Thanh tìm kiếm + Chuông thông báo ở giữa */}
            <div className="hidden md:flex items-center gap-3 flex-1 max-w-[560px] mx-4">
              <form onSubmit={onSearch} className="relative flex-1">
                <svg
                  className="w-4 h-4 text-gray-600 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  viewBox="0 0 24 24"
                >
                  <circle cx="11" cy="11" r="7" />
                  <path strokeLinecap="round" d="M20 20l-3.5-3.5" />
                </svg>
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Tìm kiếm"
                  className="w-full border border-gray-500 rounded-xl pl-9 pr-4 py-1.5 text-[13px] text-gray-800 placeholder:text-gray-500 focus:outline-none focus:border-ptit-red"
                />
              </form>
              <NotificationBell tone="light" />
            </div>

            {/* Thông tin sinh viên (nhấn để vào Hồ sơ cá nhân) + nút chuyển nhanh Cổng Quản trị nếu kiêm nhiệm */}
            <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
              <div className="md:hidden">
                <NotificationBell tone="light" />
              </div>
              {(user?.vai_tro === "BCN_CLB" || user?.vai_tro === "BCH_LCD" || user?.vai_tro === "ADMIN_DOAN") && (
                <Link
                  to="/admin"
                  className="inline-block bg-ptit-red hover:bg-ptit-redDark text-white text-xs font-bold px-3.5 py-1.5 rounded-full transition whitespace-nowrap"
                >
                  Cổng Quản trị
                </Link>
              )}
              <Link to={user?.ma_sinh_vien ? "/profile" : "/admin"} className="flex items-center gap-3 group">
                <div className="w-11 h-11 rounded-full bg-[#DCEEFF] text-[#9BC5EB] flex items-center justify-center overflow-hidden shrink-0">
                  <svg className="w-8 h-8 translate-y-1" fill="currentColor" viewBox="0 0 24 24">
                    <circle cx="12" cy="8" r="4" />
                    <path d="M4 20c0-4 3.6-6 8-6s8 2 8 6" />
                  </svg>
                </div>
                <div className="text-center sm:text-left leading-tight">
                  <div className="text-[15px] sm:text-[16px] font-bold text-gray-900 group-hover:text-ptit-red transition">
                    {user?.mssv || user?.ten_dang_nhap}
                  </div>
                  <div className="text-[12px] text-gray-700 mt-0.5">
                    {user?.ho_ten || (user?.vai_tro ? ROLE_LABELS[user.vai_tro] : "")}
                  </div>
                </div>
              </Link>
            </div>
          </div>
        </div>

        {/* Hàng 2: Thanh điều hướng nền trắng + gạch chân đỏ dưới mục đang chọn */}
        <nav className="bg-white border-b border-gray-100">
          <div className="w-full px-4 sm:px-6 lg:px-8 flex items-center justify-between overflow-x-auto">
            {nav
              .filter((n) => user?.ma_sinh_vien || (n.to !== "/score" && n.to !== "/evidence"))
              .map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                end={n.to === "/"}
                className={({ isActive }) =>
                  `relative flex-1 text-center py-3 px-3 text-[15px] sm:text-[16px] whitespace-nowrap transition ${
                    isActive
                      ? "font-bold text-ptit-red after:content-[''] after:absolute after:left-1/2 after:-translate-x-1/2 after:bottom-0.5 after:w-28 after:h-[3px] after:bg-ptit-red after:rounded-full"
                      : "font-semibold text-gray-900 hover:text-ptit-red"
                  }`
                }
              >
                {n.label}
              </NavLink>
            ))}
          </div>
        </nav>
      </header>

      <main className="w-full px-4 sm:px-6 lg:px-8 py-4">
        <Outlet />
      </main>
    </div>
  );
}
