import { Navigate, Route, Routes } from "react-router-dom";
import Layout from "./components/Layout";
import AdminLayout from "./components/AdminLayout";
import ProtectedRoute from "./components/ProtectedRoute";
import { useAuth } from "./auth";
import LoginPage from "./pages/LoginPage";
import HomePage from "./pages/HomePage";
import ClubsPage from "./pages/ClubsPage";
import ClubDetailPage from "./pages/ClubDetailPage";
import EventsPage from "./pages/EventsPage";
import EventDetailPage from "./pages/EventDetailPage";
import ProfilePage from "./pages/ProfilePage";
import PlaceholderPage from "./pages/PlaceholderPage";
import AdminEventsPage from "./pages/AdminEventsPage";
import AdminClubInfoPage from "./pages/AdminClubInfoPage";
import AdminAttendancePage from "./pages/AdminAttendancePage";
import AdminMembersPage from "./pages/AdminMembersPage";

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

      {/* Cổng Sinh viên */}
      <Route element={<ProtectedRoute roles={["SINH_VIEN"]} />}>
        <Route element={<Layout />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/clubs" element={<ClubsPage />} />
          <Route path="/clubs/:id" element={<ClubDetailPage />} />
          <Route path="/events" element={<EventsPage />} />
          <Route path="/events/:id" element={<EventDetailPage />} />
          <Route path="/score" element={<PlaceholderPage title="Điểm rèn luyện" note="Chấm ĐRL 5 tiêu chí sẽ triển khai Ngày 5." />} />
          <Route path="/evidence" element={<PlaceholderPage title="Minh chứng" note="Nộp & quản lý minh chứng sẽ triển khai Ngày 5 (upload triển khai sau)." />} />
        </Route>
        <Route path="/profile" element={<ProfilePage />} />
      </Route>

      {/* Cổng Quản trị (BCN CLB / BCH LCĐ / BCH Đoàn Học viện) */}
      <Route element={<ProtectedRoute roles={["BCN_CLB", "BCH_LCD", "ADMIN_DOAN"]} />}>
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<AdminEventsPage />} />
          <Route path="club" element={<AdminClubInfoPage />} />
          <Route path="attendance" element={<AdminAttendancePage />} />
          <Route path="members" element={<AdminMembersPage />} />
          <Route
            path="training-scores"
            element={<PlaceholderPage title="Duyệt ĐRL & Minh chứng" note="Giao diện Split-screen thẩm định ĐRL & minh chứng sẽ triển khai Ngày 5." />}
          />
          <Route
            path="system"
            element={<PlaceholderPage title="Quản trị Hệ thống" note="Cấu hình khung ĐRL 100đ, quản lý tài khoản & nhật ký hệ thống sẽ triển khai Ngày 6." />}
          />
        </Route>
      </Route>

      <Route path="/unauthorized" element={<div className="min-h-screen flex items-center justify-center text-ptit-red font-bold">Không có quyền truy cập.</div>} />
      <Route path="*" element={<RoleRedirect />} />
    </Routes>
  );
}
