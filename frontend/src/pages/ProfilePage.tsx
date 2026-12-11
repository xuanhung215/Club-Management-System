import { useEffect, useState } from "react";
import { api } from "../api";
import type { ReviewRequest, StudentMe } from "../types";

export default function ProfilePage() {
  const [me, setMe] = useState<StudentMe | null>(null);
  const [form, setForm] = useState({ so_dien_thoai: "", email: "", dia_chi: "" });
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [requests, setRequests] = useState<ReviewRequest[]>([]);
  const [reviewContent, setReviewContent] = useState("");
  const [reviewMsg, setReviewMsg] = useState("");

  const load = async () => {
    const [meRes, rrRes] = await Promise.all([api.get<StudentMe>("/students/me"), api.get<ReviewRequest[]>("/students/me/review-requests")]);
    setMe(meRes.data);
    setForm({ so_dien_thoai: meRes.data.so_dien_thoai || "", email: meRes.data.email || "", dia_chi: meRes.data.dia_chi || "" });
    setRequests(rrRes.data);
  };

  useEffect(() => { load().catch(() => setErr("Không tải được hồ sơ.")); }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setMsg(""); setErr("");
    if (form.so_dien_thoai && !/^\d{10}$/.test(form.so_dien_thoai)) { setErr("Số điện thoại phải đủ 10 chữ số."); return; }
    try {
      await api.put("/students/me", { so_dien_thoai: form.so_dien_thoai || null, email: form.email || null, dia_chi: form.dia_chi || null });
      setMsg("Đã cập nhật thông tin liên hệ.");
      load();
    } catch (e: any) { setErr(e?.response?.data?.detail || "Cập nhật thất bại."); }
  };

  const submitReview = async (e: React.FormEvent) => {
    e.preventDefault(); setReviewMsg("");
    try {
      await api.post("/students/me/review-requests", { noi_dung: reviewContent || null });
      setReviewContent("");
      setReviewMsg("Đã gửi yêu cầu xét duyệt.");
      const rr = await api.get<ReviewRequest[]>("/students/me/review-requests");
      setRequests(rr.data);
    } catch (e: any) { setReviewMsg(e?.response?.data?.detail || "Gửi thất bại."); }
  };

  if (!me) return <div>{err || "Đang tải..."}</div>;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-ptit-blueDark">Hồ sơ cá nhân</h1>
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border shadow-sm p-5 space-y-4">
          <h2 className="font-semibold text-gray-800">Thông tin sinh viên</h2>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <Field label="Họ và tên" value={me.ho_ten} />
            <Field label="MSSV" value={me.mssv} />
            <Field label="Chi đoàn" value={me.ten_chi_doan || "-"} />
            <Field label="Trạng thái Đoàn" value={me.trang_thai_doan} />
            <Field label="Ngày vào Đoàn" value={me.ngay_vao_doan || "-"} />
          </div>
          <p className="text-xs text-gray-400">* Các trường định danh (Họ tên, MSSV, Chi đoàn) do hệ thống quản lý.</p>

          <form onSubmit={save} className="space-y-3 border-t pt-4">
            <h3 className="font-medium text-gray-800">Cập nhật thông tin liên hệ</h3>
            <label className="block text-sm">Số điện thoại
              <input value={form.so_dien_thoai} onChange={(e) => setForm({ ...form, so_dien_thoai: e.target.value })} className="mt-1 w-full border rounded-lg px-3 py-2" placeholder="10 chữ số" />
            </label>
            <label className="block text-sm">Email cá nhân
              <input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="mt-1 w-full border rounded-lg px-3 py-2" placeholder="email@example.com" />
            </label>
            <label className="block text-sm">Địa chỉ
              <input value={form.dia_chi} onChange={(e) => setForm({ ...form, dia_chi: e.target.value })} className="mt-1 w-full border rounded-lg px-3 py-2" />
            </label>
            {err && <div className="text-sm text-red-600">{err}</div>}
            {msg && <div className="text-sm text-green-700">{msg}</div>}
            <button className="bg-ptit-blue text-white px-4 py-2 rounded-lg">Lưu thay đổi</button>
          </form>
        </div>

        <div className="bg-white rounded-xl border shadow-sm p-5 space-y-4">
          <h2 className="font-semibold text-gray-800">Gửi xét duyệt hồ sơ</h2>
          <form onSubmit={submitReview} className="space-y-3">
            <label className="block text-sm">Nội dung / ghi chú
              <textarea value={reviewContent} onChange={(e) => setReviewContent(e.target.value)} rows={4} className="mt-1 w-full border rounded-lg px-3 py-2" placeholder="Mô tả nội dung cần xét duyệt..." />
            </label>
            <div className="text-sm text-gray-500 border rounded-lg px-3 py-3 bg-gray-50">
              Đính kèm minh chứng (JPG/PNG/PDF ≤ 5MB): <span className="text-amber-600 font-medium">Sẽ triển khai ở giai đoạn sau.</span>
            </div>
            {reviewMsg && <div className="text-sm text-blue-700">{reviewMsg}</div>}
            <button className="bg-ptit-yellow text-ptit-blueDark font-semibold px-4 py-2 rounded-lg">Gửi xét duyệt</button>
          </form>

          <div className="border-t pt-4">
            <h3 className="font-medium text-gray-800 mb-2">Lịch sử yêu cầu</h3>
            <div className="space-y-2">
              {requests.map((r) => (
                <div key={r.ma_yeu_cau} className="border rounded-lg px-3 py-2 text-sm flex items-center justify-between gap-3">
                  <div>
                    <div className="text-gray-700">{r.noi_dung || "(Không có nội dung)"}</div>
                    <div className="text-xs text-gray-400">{new Date(r.thoi_diem_gui).toLocaleString("vi-VN")}</div>
                  </div>
                  <span className="text-xs px-2 py-1 rounded bg-blue-50 text-ptit-blue">{r.trang_thai}</span>
                </div>
              ))}
              {requests.length === 0 && <div className="text-sm text-gray-500">Chưa có yêu cầu.</div>}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return <div><div className="text-gray-500">{label}</div><div className="font-medium text-gray-800">{value}</div></div>;
}
