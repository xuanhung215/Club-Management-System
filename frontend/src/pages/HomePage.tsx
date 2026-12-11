import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import type { Post } from "../types";

export default function HomePage() {
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get<Post[]>("/home").then((r) => setPosts(r.data)).finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <div className="rounded-2xl overflow-hidden bg-gradient-to-r from-ptit-blue to-blue-500 text-white p-8 shadow">
        <p className="text-sm uppercase tracking-wide opacity-90">PTIT HCM</p>
        <h1 className="text-3xl font-bold mt-2">Chào mừng đến Cổng Quản Lý Câu Lạc Bộ</h1>
        <p className="mt-2 text-blue-100 max-w-2xl">Theo dõi hoạt động CLB, đăng ký sự kiện, quản lý điểm rèn luyện và minh chứng ngay trên một hệ thống.</p>
        <div className="mt-4 flex gap-3">
          <Link to="/clubs" className="bg-ptit-yellow text-ptit-blueDark font-semibold px-4 py-2 rounded-lg">Khám phá CLB</Link>
          <Link to="/events" className="bg-white/20 border border-white/30 px-4 py-2 rounded-lg">Xem sự kiện</Link>
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-xl font-semibold text-ptit-blueDark">Tin mới từ CLB</h2>
        </div>
        {loading ? <div className="text-gray-500">Đang tải...</div> : posts.length === 0 ? (
          <div className="bg-white rounded-xl p-6 text-gray-500 shadow-sm">Chưa có bài đăng.</div>
        ) : (
          <div className="grid md:grid-cols-2 gap-4">
            {posts.map((p) => (
              <article key={p.ma_bai_dang} className="bg-white rounded-xl shadow-sm border p-5">
                <div className="text-xs text-ptit-blue font-semibold mb-1">{p.ten_clb}</div>
                <h3 className="font-semibold text-lg text-gray-800">{p.tieu_de}</h3>
                <p className="text-sm text-gray-600 mt-2 whitespace-pre-line">{p.noi_dung}</p>
                <div className="text-xs text-gray-400 mt-3">{new Date(p.thoi_diem_dang).toLocaleString("vi-VN")}</div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
