import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../auth";
import { api } from "../api";
import type { Role } from "../types";

const roles: { key: Role; label: string }[] = [
  { key: "SINH_VIEN", label: "Sinh viên" },
  { key: "BCN_CLB", label: "Ban Chủ Nhiệm CLB" },
  { key: "BCH_LCD", label: "Bí thư Chi đoàn" },
  { key: "ADMIN_DOAN", label: "BCH Đoàn Học viện" },
];

export default function LoginPage() {
  const [role, setRole] = useState<Role>("SINH_VIEN");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState("");
  const [forgot, setForgot] = useState(false);
  const [forgotId, setForgotId] = useState("");
  const [forgotMsg, setForgotMsg] = useState("");
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(""); setLoading(true);
    try {
      const u = await login(identifier.trim(), password);
      if (!remember) {
        // token still in localStorage for session; keep simple for MVP
      }
      if (u.vai_tro === "SINH_VIEN") navigate("/");
      else navigate("/admin");
    } catch (err: any) {
      setError(err?.response?.data?.detail || "Đăng nhập thất bại");
    } finally { setLoading(false); }
  };

  const onForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotMsg("");
    try {
      const res = await api.post("/auth/forgot-password", { identifier: forgotId });
      setForgotMsg(res.data.message);
    } catch (err: any) {
      setForgotMsg(err?.response?.data?.detail || "Có lỗi xảy ra");
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-blue-50 to-ptit-bg flex items-center justify-center p-4">
      <div className="w-full max-w-lg">
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-ptit-blue text-white font-bold text-xl mb-3">PTIT</div>
          <div className="text-sm text-ptit-blue font-semibold uppercase tracking-wide">Học viện Công nghệ Bưu chính Viễn thông</div>
          <h1 className="text-2xl font-bold text-ptit-blueDark mt-1">Cổng Quản Lý Câu Lạc Bộ</h1>
          <p className="text-gray-500 text-sm mt-1">Chào mừng bạn! Vui lòng chọn vai trò để đăng nhập</p>
        </div>

        <div className="bg-white rounded-2xl shadow-lg p-6">
          <div className="flex gap-2 mb-5">
            {roles.map((r) => (
              <button key={r.key} type="button" onClick={() => setRole(r.key)}
                className={`flex-1 py-2 px-2 rounded-lg text-xs font-semibold border transition ${role === r.key ? "bg-ptit-blue text-white border-ptit-blue" : "bg-white text-gray-600 border-gray-200 hover:border-ptit-blue"}`}>
                {r.label}
              </button>
            ))}
          </div>

          {!forgot ? (
            <form onSubmit={onSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  {role === "SINH_VIEN" ? "Email sinh viên / MSSV" : "Tên đăng nhập / Email"}
                </label>
                <input value={identifier} onChange={(e) => setIdentifier(e.target.value)} required
                  className="w-full border rounded-lg px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-ptit-blue/30 focus:border-ptit-blue"
                  placeholder={role === "SINH_VIEN" ? "n24dcpt015@student.ptithcm.edu.vn" : "Tên đăng nhập"} />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Mật khẩu</label>
                <div className="relative">
                  <input type={showPw ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} required
                    className="w-full border rounded-lg px-3 py-2.5 pr-12 focus:outline-none focus:ring-2 focus:ring-ptit-blue/30 focus:border-ptit-blue"
                    placeholder="Nhập mật khẩu" />
                  <button type="button" onClick={() => setShowPw(!showPw)} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm">
                    {showPw ? "Ẩn" : "Hiện"}
                  </button>
                </div>
              </div>
              <div className="flex items-center justify-between text-sm">
                <label className="flex items-center gap-2 text-gray-600">
                  <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="rounded" />
                  Nhớ mật khẩu
                </label>
                <button type="button" onClick={() => { setForgot(true); setForgotMsg(""); }} className="text-ptit-blue hover:underline">Quên mật khẩu?</button>
              </div>
              {error && <div className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">{error}</div>}
              <button type="submit" disabled={loading}
                className="w-full bg-ptit-blue hover:bg-ptit-blueDark text-white font-semibold py-2.5 rounded-lg transition disabled:opacity-60">
                {loading ? "Đang đăng nhập..." : "Đăng nhập"}
              </button>
              <p className="text-xs text-center text-gray-500">Bạn chưa có tài khoản? Liên hệ quản trị viên.</p>
            </form>
          ) : (
            <form onSubmit={onForgot} className="space-y-4">
              <div>
                <h2 className="font-semibold text-ptit-blueDark">Quên mật khẩu</h2>
                <p className="text-sm text-gray-500 mt-1">Nhập MSSV hoặc email để nhận hướng dẫn đặt lại mật khẩu.</p>
              </div>
              <input value={forgotId} onChange={(e) => setForgotId(e.target.value)} required
                className="w-full border rounded-lg px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-ptit-blue/30 focus:border-ptit-blue"
                placeholder="MSSV / Email" />
              {forgotMsg && <div className="text-sm text-blue-700 bg-blue-50 border border-blue-100 rounded-lg px-3 py-2">{forgotMsg}</div>}
              <div className="flex gap-2">
                <button type="button" onClick={() => setForgot(false)} className="flex-1 border rounded-lg py-2.5 text-gray-600 hover:bg-gray-50">Quay lại</button>
                <button type="submit" className="flex-1 bg-ptit-blue text-white rounded-lg py-2.5 font-semibold hover:bg-ptit-blueDark">Gửi yêu cầu</button>
              </div>
              <p className="text-xs text-gray-400">* OTP/email sẽ được triển khai ở giai đoạn sau.</p>
            </form>
          )}
        </div>
        <p className="text-center text-xs text-gray-400 mt-4">Hotline: ... | Email: ...</p>
      </div>
    </div>
  );
}
