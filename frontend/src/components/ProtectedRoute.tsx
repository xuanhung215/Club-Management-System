import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../auth";
import type { Role } from "../types";

export default function ProtectedRoute({ roles }: { roles?: Role[] }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="min-h-screen flex items-center justify-center text-ptit-blue">Đang tải...</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.vai_tro)) return <Navigate to="/unauthorized" replace />;
  return <Outlet />;
}
