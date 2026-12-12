import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../auth";
import { ROLE_LABELS } from "../utils/labels";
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
    label: "Quản trị Hệ thống & Dashboard",
    roles: ["ADMIN_DOAN"],
  },
];

export default function AdminLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const role = user?.vai_tro || "";

  const visibleNav = ADMIN_NAV.filter((n) => n.roles.includes(role));

  return (
    <div className="min-h-screen bg-ptit-surface flex flex-col">
      {/* Header đỏ PTIT toàn chiều ngang */}
      <header className="bg-ptit-red text-white h-[70px] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 shadow-sm sticky top-0 z-30">
        <div className="flex items-center gap-3 min-w-0">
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
        </div>

        <div className="flex items-center gap-3 sm:gap-4 shrink-0">
          {user?.ma_sinh_vien && (role === "BCN_CLB" || role === "BCH_LCD") && (
            <Link
              to="/"
              className="hidden sm:inline-block bg-white text-ptit-red hover:bg-ptit-pink text-xs font-extrabold px-3.5 py-1.5 rounded-full transition"
            >
              Cổng Sinh viên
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
    </div>
  );
}
