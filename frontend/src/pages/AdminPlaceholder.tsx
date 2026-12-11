import { useAuth } from "../auth";

export default function AdminPlaceholder() {
  const { user, logout } = useAuth();
  return (
    <div className="min-h-screen bg-ptit-bg flex items-center justify-center p-6">
      <div className="bg-white rounded-2xl shadow p-8 max-w-lg w-full">
        <h1 className="text-2xl font-bold text-ptit-blueDark">Khu vực quản trị</h1>
        <p className="mt-2 text-gray-600">Xin chào <span className="font-semibold">{user?.ho_ten || user?.ten_dang_nhap}</span> ({user?.vai_tro}).</p>
        <p className="mt-2 text-gray-500 text-sm">Dashboard cho BCN CLB / BCH LCĐ / Admin Đoàn sẽ được triển khai ở Ngày 3-6 theo kế hoạch.</p>
        <button onClick={logout} className="mt-6 bg-ptit-blue text-white px-4 py-2 rounded-lg">Đăng xuất</button>
      </div>
    </div>
  );
}
