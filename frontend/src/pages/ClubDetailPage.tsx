import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api";
import type { ClubDetail } from "../types";

const tabs = ["Cơ cấu tổ chức", "Thành viên", "Sự kiện hoạt động"] as const;

export default function ClubDetailPage() {
  const { id } = useParams();
  const [club, setClub] = useState<ClubDetail | null>(null);
  const [tab, setTab] = useState<(typeof tabs)[number]>("Cơ cấu tổ chức");
  const [err, setErr] = useState("");

  useEffect(() => {
    api.get<ClubDetail>(`/clubs/${id}`).then((r) => setClub(r.data)).catch(() => setErr("Không tải được thông tin CLB."));
  }, [id]);

  if (err) return <div className="text-red-600">{err}</div>;
  if (!club) return <div>Đang tải...</div>;

  return (
    <div className="space-y-5">
      <div className="text-sm text-gray-500"><Link to="/clubs" className="text-ptit-blue hover:underline">Thông tin CLB</Link> / {club.ten}</div>
      <div className="bg-white rounded-2xl shadow-sm border p-6">
        <div className="flex items-start gap-4">
          <div className="w-16 h-16 rounded-2xl bg-ptit-blue text-white flex items-center justify-center text-xl font-bold shrink-0">
            {club.ten.split(" ").slice(0,2).map(w=>w[0]).join("")}
          </div>
          <div>
            <h1 className="text-2xl font-bold text-ptit-blueDark">{club.ten}</h1>
            <p className="text-gray-500 mt-1">{club.slogan}</p>
            <div className="mt-3 grid md:grid-cols-2 gap-3 text-sm">
              <div><span className="font-semibold text-gray-700">Sứ mệnh: </span><span className="text-gray-600">{club.su_menh || club.mo_ta}</span></div>
              <div><span className="font-semibold text-gray-700">Nhiệm vụ: </span><span className="text-gray-600">{club.nhiem_vu}</span></div>
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border">
        <div className="border-b flex">
          {tabs.map((t) => (
            <button key={t} onClick={() => setTab(t)}
              className={`px-5 py-3 text-sm font-medium border-b-2 -mb-px ${tab===t ? "border-ptit-blue text-ptit-blue" : "border-transparent text-gray-500 hover:text-gray-700"}`}>
              {t}
            </button>
          ))}
        </div>
        <div className="p-5">
          {tab === "Cơ cấu tổ chức" && (
            <div className="space-y-3">
              {club.ban_chuyen_mon.length === 0 ? <div className="text-gray-500">Chưa có ban chuyên môn.</div> :
                club.ban_chuyen_mon.map((b) => (
                  <div key={b.ma_ban} className="border rounded-lg p-4">
                    <div className="font-semibold text-gray-800">{b.ten_ban}</div>
                    <div className="text-sm text-gray-500 mt-1">{b.mo_ta}</div>
                  </div>
                ))}
            </div>
          )}
          {tab === "Thành viên" && (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="text-left text-gray-500 border-b"><th className="py-2 pr-4">Họ tên</th><th className="py-2 pr-4">MSSV</th><th className="py-2 pr-4">Ban</th><th className="py-2">Chức vụ</th></tr></thead>
                <tbody>
                  {club.thanh_vien.map((m, i) => (
                    <tr key={i} className="border-b last:border-0"><td className="py-2 pr-4">{m.ho_ten}</td><td className="py-2 pr-4">{m.mssv}</td><td className="py-2 pr-4">{m.ten_ban || "-"}</td><td className="py-2">{m.chuc_vu || "Thành viên"}</td></tr>
                  ))}
                  {club.thanh_vien.length === 0 && <tr><td colSpan={4} className="py-4 text-gray-500">Chưa có thành viên.</td></tr>}
                </tbody>
              </table>
            </div>
          )}
          {tab === "Sự kiện hoạt động" && (
            <div className="space-y-3">
              {club.su_kien.map((e) => (
                <div key={e.ma_hoat_dong} className="border rounded-lg p-4 flex items-center justify-between gap-4">
                  <div>
                    <div className="font-semibold text-gray-800">{e.ten}</div>
                    <div className="text-sm text-gray-500 mt-1">{e.dia_diem || "Chưa cập nhật địa điểm"} {e.thoi_gian_bat_dau ? `• ${new Date(e.thoi_gian_bat_dau).toLocaleString("vi-VN")}` : ""}</div>
                  </div>
                  <span className="text-xs px-2 py-1 rounded bg-blue-50 text-ptit-blue whitespace-nowrap">{e.trang_thai}</span>
                </div>
              ))}
              {club.su_kien.length === 0 && <div className="text-gray-500">Chưa có sự kiện.</div>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
