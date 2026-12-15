import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../auth";
import { api } from "../api";
import type { Role } from "../types";
import { getErrorMessage } from "../utils/labels";
import ptitLogo from "../assets/logo-ptit.png";
import ptitBg from "../assets/ptitbg.jpeg";

const roles: { key: Role; label: string }[] = [
  { key: "SINH_VIEN", label: "Sinh viên" },
  { key: "BCN_CLB", label: "Ban Chủ Nhiệm CLB" },
  { key: "BCH_LCD", label: "BCH Liên Chi đoàn" },
  { key: "ADMIN_DOAN", label: "BCH Đoàn Học viện" },
];

export default function LoginPage() {
  const [role, setRole] = useState<Role>("SINH_VIEN");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState("");
  const [loginSuccess, setLoginSuccess] = useState("");
  const [forgot, setForgot] = useState(false);
  const [forgotStep, setForgotStep] = useState<1 | 2>(1);
  const [forgotId, setForgotId] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [forgotMsg, setForgotMsg] = useState("");
  const [forgotErr, setForgotErr] = useState("");
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const u = await login(identifier.trim(), password, role);
      if (role === "SINH_VIEN" || u.vai_tro === "SINH_VIEN") navigate("/");
      else navigate("/admin");
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Đăng nhập thất bại"));
    } finally {
      setLoading(false);
    }
  };

  const onForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotMsg("");
    setForgotErr("");
    setLoading(true);
    try {
      const res = await api.post<{ message: string }>("/auth/forgot-password", {
        identifier: forgotId.trim(),
      });
      setForgotMsg(res.data.message);
      setForgotStep(2);
    } catch (err: unknown) {
      setForgotErr(getErrorMessage(err, "Có lỗi xảy ra khi gửi mã OTP"));
    } finally {
      setLoading(false);
    }
  };

  const onResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotErr("");
    if (newPassword.length < 8 || !/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
      setForgotErr("Mật khẩu mới tối thiểu 8 ký tự, gồm cả chữ cái và chữ số.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setForgotErr("Mật khẩu xác nhận không khớp.");
      return;
    }
    setLoading(true);
    try {
      const res = await api.post<{ message: string }>("/auth/reset-password", {
        identifier: forgotId.trim(),
        otp: otpCode.trim(),
        new_password: newPassword,
      });
      setForgot(false);
      setForgotStep(1);
      setOtpCode("");
      setNewPassword("");
      setConfirmPassword("");
      setForgotMsg("");
      setLoginSuccess(res.data.message);
      setIdentifier(forgotId.trim());
      setPassword("");
    } catch (err: unknown) {
      setForgotErr(getErrorMessage(err, "Đặt lại mật khẩu thất bại"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen relative overflow-hidden flex items-center justify-center p-4 bg-[#e8dcd5]">
      {/* Ảnh nền tòa nhà PTIT zoom & căn đúng mặt tiền cam + làm mờ nhẹ giống mẫu */}
      <img
        src={ptitBg}
        alt=""
        aria-hidden="true"
        className="absolute inset-0 w-full h-full object-cover object-[50%_80%] origin-bottom scale-x-[1.3] scale-y-[1.22] blur-[1px] opacity-80 select-none pointer-events-none"
      />
      {/* Lớp phủ sáng mờ nhẹ giúp nổi bật khung đăng nhập */}
      <div className="absolute inset-0 bg-white/30" />

      <div className="relative z-10 w-full max-w-[800px] bg-white rounded-[24px] shadow-2xl px-7 sm:px-14 py-9 sm:py-11">
        {/* Header logo & tiêu đề */}
        <div className="text-center">
          <img
            src={ptitLogo}
            alt="Logo PTIT"
            className="h-20 sm:h-[88px] w-auto mx-auto object-contain"
          />
          <div className="text-[14px] sm:text-[15px] text-gray-700 uppercase tracking-wide mt-3 font-medium">
            Học viện Công nghệ Bưu chính Viễn thông
          </div>
          <h1 className="text-[21px] sm:text-[20px] font-extrabold text-ptit-red uppercase tracking-wide mt-1">
            Cổng Quản Lý Câu Lạc Bộ
          </h1>
          <p className="text-[14px] sm:text-[16px] text-gray-700 mt-1.5">
            Chào mừng bạn! Vui lòng chọn vai trò để đăng nhập
          </p>
        </div>

        {/* Thanh chọn vai trò nền xám bo tròn giống mẫu thiết kế */}
        <div className="bg-ptit-gray rounded-2xl p-2.5 mt-6 mb-6 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {roles.map((r) => (
            <button
              key={r.key}
              type="button"
              onClick={() => {
                setRole(r.key);
                setError("");
              }}
              className={`py-2.5 px-2 rounded-xl text-[13px] sm:text-[14px] transition leading-tight ${
                role === r.key
                  ? "bg-ptit-red text-white shadow-sm"
                  : "bg-white text-gray-900 hover:bg-gray-50"
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>

        {!forgot ? (
          <form onSubmit={onSubmit} className="space-y-5">
            <div>
              <label className="block text-[15px] sm:text-[17px] font-medium text-gray-900 mb-2">
                {role === "SINH_VIEN" ? "Email sinh viên/ MSSV" : "Tên đăng nhập/ Email"}
              </label>
              <input
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                required
                className="w-full border border-gray-500 rounded-xl px-4 py-3 text-[15px] sm:text-[16px] text-gray-900 placeholder:text-gray-400 focus:outline-none focus:border-ptit-red focus:ring-1 focus:ring-ptit-red"
                placeholder={role === "SINH_VIEN" ? "Nhập email sinh viên hoặc MSSV" : "Nhập tên đăng nhập"}
              />
            </div>

            <div>
              <label className="block text-[15px] sm:text-[17px] font-medium text-gray-900 mb-2">Mật khẩu</label>
              <div className="relative">
                <input
                  type={showPw ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="w-full border border-gray-500 rounded-xl px-4 py-3 pr-12 text-[15px] sm:text-[16px] text-gray-900 placeholder:text-gray-400 focus:outline-none focus:border-ptit-red focus:ring-1 focus:ring-ptit-red"
                  placeholder="••••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowPw(!showPw)}
                  aria-label={showPw ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-800"
                >
                  {showPw ? (
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={1.7} viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M3 3l18 18M10.58 10.58A3 3 0 0013.42 13.42M9.88 5.09A9.77 9.77 0 0112 4.88c5.05 0 9.27 3.11 10.5 7.12a10.45 10.45 0 01-2.56 4.19M6.61 6.61A10.48 10.48 0 001.5 12c1.23 4.01 5.45 7.12 10.5 7.12 1.66 0 3.24-.34 4.66-.95" />
                    </svg>
                  ) : (
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={1.7} viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 12s3.75-7.125 9.75-7.125S21.75 12 21.75 12s-3.75 7.125-9.75 7.125S2.25 12 2.25 12z" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                  )}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between text-[14px] sm:text-[15px] pt-0.5">
              <label className="flex items-center gap-2 text-gray-800 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(e) => setRemember(e.target.checked)}
                  className="w-4 h-4 accent-ptit-red rounded border-gray-400"
                />
                Nhớ mật khẩu
              </label>
              <button
                type="button"
                onClick={() => {
                  setForgot(true);
                  setForgotStep(1);
                  setForgotMsg("");
                  setForgotErr("");
                  setLoginSuccess("");
                }}
                className="text-ptit-red font-bold hover:underline"
              >
                Quên mật khẩu?
              </button>
            </div>

            {loginSuccess && (
              <div className="text-[14px] text-green-800 bg-green-50 border border-green-400 rounded-xl px-4 py-2.5 font-semibold">
                ✓ {loginSuccess}
              </div>
            )}

            {error && (
              <div className="text-[14px] text-ptit-red bg-ptit-pink/50 border border-ptit-salmon rounded-xl px-4 py-2.5">
                {error}
              </div>
            )}

            <div className="flex justify-center pt-2">
              <button
                type="submit"
                disabled={loading}
                className="w-56 bg-ptit-red hover:bg-ptit-redDark text-white font-bold text-[17px] py-3 rounded-full transition shadow-sm disabled:opacity-60"
              >
                {loading ? "Đang đăng nhập..." : "Đăng Nhập"}
              </button>
            </div>

            <div className="text-center text-[13px] sm:text-[14px] text-gray-700 pt-1 leading-relaxed">
              <div>
                Bạn chưa có tài khoản? Vui lòng liên hệ <strong>Ban Chấp hành Đoàn Học viện</strong> để được cấp tài khoản.
              </div>
              <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-1 mt-1 text-gray-700">
                <span>
                  Hotline phòng Công tác Sinh viên:{" "}
                  <a href="tel:02838966675" className="font-semibold text-ptit-red hover:underline">
                    (028) 38.966.675
                  </a>
                </span>
                <span>
                  Email:{" "}
                  <a href="mailto:doanthanhnien@ptithcm.edu.vn" className="font-semibold text-ptit-red hover:underline">
                    doanthanhnien@ptithcm.edu.vn
                  </a>
                </span>
              </div>
            </div>
          </form>
        ) : forgotStep === 1 ? (
          <form onSubmit={onForgot} className="space-y-4">
            <div>
              <h2 className="font-bold text-ptit-red text-[16px]">Quên mật khẩu — Bước 1/2</h2>
              <p className="text-[13px] text-gray-600 mt-1">
                Nhập MSSV, email sinh viên hoặc tên đăng nhập để nhận mã OTP 6 số qua email.
              </p>
            </div>
            <input
              value={forgotId}
              onChange={(e) => setForgotId(e.target.value)}
              required
              className="w-full border border-gray-500 rounded-xl px-4 py-2.5 text-[14px] focus:outline-none focus:border-ptit-red focus:ring-1 focus:ring-ptit-red"
              placeholder="Nhập MSSV, email hoặc tên đăng nhập"
            />
            {forgotErr && (
              <div className="text-[13px] text-ptit-red bg-ptit-pink/50 border border-ptit-salmon rounded-xl px-3.5 py-2">
                {forgotErr}
              </div>
            )}
            <div className="flex gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  setForgot(false);
                  setForgotErr("");
                }}
                className="flex-1 border border-gray-400 rounded-full py-2.5 text-[14px] font-semibold text-gray-700 hover:bg-gray-50"
              >
                Quay lại
              </button>
              <button
                type="submit"
                disabled={loading}
                className="flex-1 bg-ptit-red hover:bg-ptit-redDark text-white rounded-full py-2.5 text-[14px] font-bold disabled:opacity-60"
              >
                {loading ? "Đang gửi..." : "Gửi mã OTP"}
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={onResetPassword} className="space-y-4">
            <div>
              <h2 className="font-bold text-ptit-red text-[16px]">Đặt lại mật khẩu — Bước 2/2</h2>
              <p className="text-[13px] text-gray-600 mt-1">
                Nhập mã OTP 6 số vừa nhận và mật khẩu mới cho tài khoản <strong>{forgotId}</strong>.
              </p>
            </div>
            {forgotMsg && (
              <div className="text-[13px] text-green-800 bg-green-50 border border-green-400 rounded-xl px-3.5 py-2">
                ✓ {forgotMsg}
              </div>
            )}
            <div className="space-y-3">
              <input
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                required
                inputMode="numeric"
                maxLength={6}
                className="w-full border border-gray-500 rounded-xl px-4 py-2.5 text-[15px] font-mono tracking-widest text-center focus:outline-none focus:border-ptit-red focus:ring-1 focus:ring-ptit-red"
                placeholder="Nhập mã OTP 6 số"
              />
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                minLength={6}
                className="w-full border border-gray-500 rounded-xl px-4 py-2.5 text-[14px] focus:outline-none focus:border-ptit-red focus:ring-1 focus:ring-ptit-red"
                placeholder="Mật khẩu mới (≥8 ký tự, gồm chữ & số)"
              />
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                minLength={6}
                className="w-full border border-gray-500 rounded-xl px-4 py-2.5 text-[14px] focus:outline-none focus:border-ptit-red focus:ring-1 focus:ring-ptit-red"
                placeholder="Xác nhận mật khẩu mới"
              />
            </div>
            {forgotErr && (
              <div className="text-[13px] text-ptit-red bg-ptit-pink/50 border border-ptit-salmon rounded-xl px-3.5 py-2">
                {forgotErr}
              </div>
            )}
            <div className="flex gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  setForgotStep(1);
                  setForgotErr("");
                }}
                className="flex-1 border border-gray-400 rounded-full py-2.5 text-[14px] font-semibold text-gray-700 hover:bg-gray-50"
              >
                Gửi lại OTP
              </button>
              <button
                type="submit"
                disabled={loading}
                className="flex-1 bg-ptit-red hover:bg-ptit-redDark text-white rounded-full py-2.5 text-[14px] font-bold disabled:opacity-60"
              >
                {loading ? "Đang xử lý..." : "Đặt lại mật khẩu"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
