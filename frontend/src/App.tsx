import { useEffect, useState } from "react";
import { api } from "./api";

function App() {
  const [health, setHealth] = useState<string>("Đang kiểm tra kết nối API...");

  useEffect(() => {
    api.get("/health")
      .then((res) => setHealth(`Kết nối OK: ${res.data.app}`))
      .catch(() => setHealth("Chưa kết nối được API backend."));
  }, []);

  return (
    <div className="min-h-screen bg-ptit-bg">
      <div className="bg-ptit-blue text-white px-6 py-4 shadow">
        <div className="max-w-5xl mx-auto flex items-center justify-between">
          <div>
            <div className="text-xs uppercase tracking-wide opacity-90">Học viện Công nghệ Bưu chính Viễn thông - Cơ sở TP.HCM</div>
            <h1 className="text-2xl font-bold">Cổng Quản Lý Câu Lạc Bộ</h1>
          </div>
          <div className="bg-ptit-yellow text-ptit-blueDark font-semibold px-3 py-1 rounded">PTIT HCM</div>
        </div>
      </div>
      <main className="max-w-5xl mx-auto p-6">
        <div className="bg-white rounded-xl shadow p-6">
          <h2 className="text-xl font-semibold text-ptit-blue mb-2">Khởi tạo dự án (Ngày 1)</h2>
          <p className="text-gray-700">Frontend React + Vite + Tailwind đã sẵn sàng.</p>
          <p className="mt-3 text-sm px-3 py-2 rounded bg-blue-50 text-ptit-blueDark inline-block">{health}</p>
        </div>
      </main>
    </div>
  );
}

export default App;
