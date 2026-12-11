import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import type { Club } from "../types";

export default function ClubsPage() {
  const [clubs, setClubs] = useState<Club[]>([]);
  const [q, setQ] = useState("");

  const load = () => {
    api.get<Club[]>("/clubs", { params: q ? { q } : {} }).then((r) => setClubs(r.data));
  };
  useEffect(() => { load(); }, []); // initial

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-ptit-blueDark">Thông tin Câu lạc bộ</h1>
          <p className="text-gray-500 text-sm">Khám phá các CLB đang hoạt động tại PTIT HCM.</p>
        </div>
        <div className="flex gap-2">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm kiếm CLB..."
            className="border rounded-lg px-3 py-2 w-64 focus:outline-none focus:ring-2 focus:ring-ptit-blue/30" />
          <button onClick={load} className="bg-ptit-blue text-white px-4 py-2 rounded-lg">Tìm</button>
        </div>
      </div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {clubs.map((c) => (
          <Link key={c.ma_clb} to={`/clubs/${c.ma_clb}`} className="bg-white rounded-xl border shadow-sm p-5 hover:shadow-md transition block">
            <div className="w-12 h-12 rounded-xl bg-blue-50 text-ptit-blue flex items-center justify-center font-bold mb-3">
              {c.ten.split(" ").slice(0,2).map(w=>w[0]).join("")}
            </div>
            <h3 className="font-semibold text-gray-800">{c.ten}</h3>
            <p className="text-sm text-gray-500 mt-1 line-clamp-2">{c.slogan || c.mo_ta}</p>
            <span className="inline-block mt-3 text-xs px-2 py-1 rounded bg-green-50 text-green-700">{c.trang_thai}</span>
          </Link>
        ))}
      </div>
      {clubs.length === 0 && <div className="text-gray-500">Không tìm thấy CLB.</div>}
    </div>
  );
}
