import { useAuth } from "../auth";
import { ROLE_LABELS } from "../utils/labels";

export default function AdminPlaceholder() {
  const { user, logout } = useAuth();
  return (
    <div className="min-h-screen bg-ptit-surface flex items-center justify-center p-6">
      <div className="bg-white rounded-2xl shadow-md border-t-4 border-ptit-red p-8 max-w-lg w-full">
        <div className="text-xs font-bold uppercase tracking-wider text-ptit-red">
          Cổng Quản Lý Câu Lạc Bộ • PTIT HCM
        </div>
        <h1 className="text-2xl font-extrabold text-gray-900 mt-1">Khu vực quản trị</h1>
        <p className="mt-3 text-gray-700 text-sm">
          Xin chào <span className="font-bold text-ptit-red">{user?.ho_ten || user?.ten_dang_nhap}</span> (
          {user?.vai_tro ? ROLE_LABELS[user.vai_tro] || user.vai_tro : ""}).
        </p>
        <p className="mt-2 text-gray-500 text-sm">
          Dashboard cho BCN CLB / Bí thư Chi đoàn / BCH Đoàn Học viện sẽ được triển khai ở Ngày 3–6 theo kế hoạch.
        </p>
        <button
          onClick={logout}
          className="mt-6 bg-ptit-red hover:bg-ptit-redDark text-white font-bold px-6 py-2.5 rounded-full text-sm transition"
        >
          Đăng xuất
        </button>
      </div>
    </div>
  );
}
