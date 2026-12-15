import { Suspense, lazy } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import Layout from "./components/Layout";
import AdminLayout from "./components/AdminLayout";
import ProtectedRoute from "./components/ProtectedRoute";
import { useAuth } from "./auth";
import LoginPage from "./pages/LoginPage";
import HomePage from "./pages/HomePage";

// Code-splitting (lazy loading) cho các trang nặng để tối ưu kích thước bundle ban đầu
const ClubsPage = lazy(() => import("./pages/ClubsPage"));
const ClubDetailPage = lazy(() => import("./pages/ClubDetailPage"));
const EventsPage = lazy(() => import("./pages/EventsPage"));
const EventDetailPage = lazy(() => import("./pages/EventDetailPage"));
const ProfilePage = lazy(() => import("./pages/ProfilePage"));
const TrainingScorePage = lazy(() => import("./pages/TrainingScorePage"));
const EvidencesPage = lazy(() => import("./pages/EvidencesPage"));
const AdminEventsPage = lazy(() => import("./pages/AdminEventsPage"));
const AdminClubInfoPage = lazy(() => import("./pages/AdminClubInfoPage"));
const AdminPostsPage = lazy(() => import("./pages/AdminPostsPage"));
const AdminAttendancePage = lazy(() => import("./pages/AdminAttendancePage"));
const AdminMembersPage = lazy(() => import("./pages/AdminMembersPage"));
const AdminTrainingScoresPage = lazy(() => import("./pages/AdminTrainingScoresPage"));
const AdminReviewRequestsPage = lazy(() => import("./pages/AdminReviewRequestsPage"));
const AdminRoleRequestsPage = lazy(() => import("./pages/AdminRoleRequestsPage"));
const AdminSystemPage = lazy(() => import("./pages/AdminSystemPage"));

function PageLoader() {
  return (
    <div className="min-h-[260px] flex items-center justify-center text-sm font-semibold text-gray-500">
      Đang tải trang...
    </div>
  );
}

function RoleRedirect() {
  const { user, loading } = useAuth();
  if (loading) return <div className="min-h-screen flex items-center justify-center">Đang tải...</div>;
  if (!user) return <Navigate to="/login" replace />;
  return user.vai_tro === "SINH_VIEN" ? <Navigate to="/" replace /> : <Navigate to="/admin" replace />;
}

export default function App() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/redirect" element={<RoleRedirect />} />

        {/* Cổng Trang chủ & Sinh viên (cho phép tất cả vai trò xem Trang chủ, Sự kiện, Thông tin) */}
        <Route element={<ProtectedRoute roles={["SINH_VIEN", "BCN_CLB", "BCH_LCD", "ADMIN_DOAN"]} />}>
          <Route element={<Layout />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/clubs" element={<ClubsPage />} />
            <Route path="/clubs/:id" element={<ClubDetailPage />} />
            <Route path="/events" element={<EventsPage />} />
            <Route path="/events/:id" element={<EventDetailPage />} />
          </Route>
        </Route>

        {/* Các trang nghiệp vụ riêng của Sinh viên (và BCN CLB / BCH LCĐ kiêm nhiệm) */}
        <Route element={<ProtectedRoute roles={["SINH_VIEN", "BCN_CLB", "BCH_LCD"]} />}>
          <Route element={<Layout />}>
            <Route path="/score" element={<TrainingScorePage />} />
            <Route path="/evidence" element={<EvidencesPage />} />
          </Route>
          <Route path="/profile" element={<ProfilePage />} />
        </Route>

        {/* Cổng Quản trị (BCN CLB / BCH LCĐ / BCH Đoàn Học viện) */}
        <Route element={<ProtectedRoute roles={["BCN_CLB", "BCH_LCD", "ADMIN_DOAN"]} />}>
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<AdminEventsPage />} />
            <Route path="club" element={<AdminClubInfoPage />} />
            <Route path="posts" element={<AdminPostsPage />} />
            <Route path="attendance" element={<AdminAttendancePage />} />
            <Route path="members" element={<AdminMembersPage />} />
            <Route path="training-scores" element={<AdminTrainingScoresPage />} />
            <Route path="review-requests" element={<AdminReviewRequestsPage />} />
            <Route path="role-requests" element={<AdminRoleRequestsPage />} />
            <Route path="system" element={<AdminSystemPage />} />
          </Route>
        </Route>

        <Route
          path="/unauthorized"
          element={<div className="min-h-screen flex items-center justify-center text-ptit-red font-bold">Không có quyền truy cập.</div>}
        />
        <Route path="*" element={<RoleRedirect />} />
      </Routes>
    </Suspense>
  );
}
