import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../auth";

const nav = [
  { to: "/", label: "Trang chủ" },
  { to: "/events", label: "Sự kiện" },
  { to: "/clubs", label: "Thông tin" },
  { to: "/score", label: "Điểm rèn luyện" },
  { to: "/evidence", label: "Minh chứng" },
];

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  return (
    <div className="min-h-screen bg-ptit-bg">
      <header className="bg-white border-b">
        <div className="max-w-6xl mx-auto px-4 py-2 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-ptit-blue text-white flex items-center justify-center font-bold text-sm">PTIT</div>
            <div>
              <div className="text-[11px] uppercase tracking-wide text-ptit-blue font-semibold">Học viện Công nghệ Bưu chính Viễn thông</div>
              <div className="text-lg font-bold text-ptit-blue leading-tight">Cổng Quản Lý Câu Lạc Bộ</div>
            </div>
          </div>
          <div className="flex items-center gap-4 text-sm">
            <span className="text-gray-500 hidden md:inline">🔔</span>
            <div className="text-right">
              <div className="font-semibold text-ptit-blueDark">{user?.ho_ten || user?.ten_dang_nhap}</div>
              <div className="text-xs text-gray-500">{user?.mssv || user?.vai_tro}</div>
            </div>
            <button onClick={() => { logout(); navigate("/login"); }} className="text-sm text-red-600 hover:underline">Đăng xuất</button>
          </div>
        </div>
        <nav className="bg-ptit-blue">
          <div className="max-w-6xl mx-auto px-4 flex gap-1 overflow-x-auto">
            {nav.map((n) => (
              <NavLink key={n.to} to={n.to} end={n.to === "/"}
                className={({ isActive }) => `px-4 py-3 text-sm font-medium whitespace-nowrap ${isActive ? "bg-ptit-blueDark text-white" : "text-blue-100 hover:bg-ptit-blueDark/60"}`}>
                {n.label}
              </NavLink>
            ))}
            <Link to="/profile" className="ml-auto px-4 py-3 text-sm text-blue-100 hover:bg-ptit-blueDark/60 whitespace-nowrap">Hồ sơ cá nhân</Link>
          </div>
        </nav>
      </header>
      <main className="max-w-6xl mx-auto px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
}
