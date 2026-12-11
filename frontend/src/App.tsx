import { Navigate, Route, Routes } from "react-router-dom";
import Layout from "./components/Layout";
import ProtectedRoute from "./components/ProtectedRoute";
import { useAuth } from "./auth";
import LoginPage from "./pages/LoginPage";
import HomePage from "./pages/HomePage";
import ClubsPage from "./pages/ClubsPage";
import ClubDetailPage from "./pages/ClubDetailPage";
import ProfilePage from "./pages/ProfilePage";
import PlaceholderPage from "./pages/PlaceholderPage";
import AdminPlaceholder from "./pages/AdminPlaceholder";

function RoleRedirect() {
  const { user, loading } = useAuth();
  if (loading) return <div className="min-h-screen flex items-center justify-center">Đang tải...</div>;
  if (!user) return <Navigate to="/login" replace />;
  return user.vai_tro === "SINH_VIEN" ? <Navigate to="/" replace /> : <Navigate to="/admin" replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/redirect" element={<RoleRedirect />} />

      <Route element={<ProtectedRoute roles={["SINH_VIEN"]} />}>
        <Route element={<Layout />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/clubs" element={<ClubsPage />} />
          <Route path="/clubs/:id" element={<ClubDetailPage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/events" element={<PlaceholderPage title="Sự kiện" note="Danh sách/đăng ký sự kiện sẽ triển khai Ngày 3." />} />
          <Route path="/score" element={<PlaceholderPage title="Điểm rèn luyện" note="Chấm ĐRL 5 tiêu chí sẽ triển khai Ngày 5." />} />
          <Route path="/evidence" element={<PlaceholderPage title="Minh chứng" note="Nộp & quản lý minh chứng sẽ triển khai Ngày 5 (upload triển khai sau)." />} />
        </Route>
      </Route>

      <Route element={<ProtectedRoute roles={["BCN_CLB", "BCH_LCD", "ADMIN_DOAN"]} />}>
        <Route path="/admin" element={<AdminPlaceholder />} />
      </Route>

      <Route path="/unauthorized" element={<div className="min-h-screen flex items-center justify-center text-red-600">Không có quyền truy cập.</div>} />
      <Route path="*" element={<RoleRedirect />} />
    </Routes>
  );
}
