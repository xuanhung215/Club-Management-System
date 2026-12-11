import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api";
import type { ClubDetail } from "../types";
import { formatClubCategory, formatStatus } from "../utils/labels";

type EventSummary = ClubDetail["su_kien"][number];

const tabs = [
  { key: "Cơ cấu tổ chức", label: "CƠ CẤU TỔ CHỨC" },
  { key: "Thành viên", label: "THÀNH VIÊN" },
  { key: "Sự kiện hoạt động", label: "SỰ KIỆN HOẠT ĐỘNG" },
] as const;

type TabKey = (typeof tabs)[number]["key"];

function getClubMonogram(name: string): string {
  const clean = name.replace(/^(CLB|ĐỘI|NHÓM|LIÊN CHI ĐOÀN)\s+/i, "").trim();
  return clean
    .split(/\s+/)
    .slice(0, 3)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
}

function EventCard({ ev }: { ev: EventSummary }) {
  return (
    <div className="border-2 border-ptit-salmon rounded-2xl bg-white p-4 shadow-sm hover:shadow-md transition space-y-3">
      <div className="h-36 rounded-xl bg-gradient-to-br from-ptit-pink/60 via-white to-ptit-gray border border-ptit-pink flex flex-col items-center justify-center text-center px-4">
        <span className="text-[11px] font-bold uppercase tracking-wider text-ptit-red">
          {formatStatus(ev.trang_thai)}
        </span>
        <span className="text-base font-extrabold text-gray-900 uppercase mt-1 line-clamp-2">
          {ev.ten}
        </span>
      </div>
      <div>
        <h4 className="font-extrabold text-[15px] text-gray-900 uppercase leading-snug">{ev.ten}</h4>
        <div className="text-xs text-gray-600 mt-1.5 space-y-0.5">
          <div>Địa điểm: {ev.dia_diem || "Đang cập nhật"}</div>
          {ev.thoi_gian_bat_dau && (
            <div>Thời gian: {new Date(ev.thoi_gian_bat_dau).toLocaleString("vi-VN")}</div>
          )}
        </div>
        <div className="mt-2.5 flex justify-end">
          <Link to="/events" className="text-xs font-bold text-ptit-red hover:underline">
            Xem chi tiết →
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function ClubDetailPage() {
  const { id } = useParams();
  const [club, setClub] = useState<ClubDetail | null>(null);
  const [tab, setTab] = useState<TabKey>("Cơ cấu tổ chức");
  const [err, setErr] = useState("");
  const [memberSearch, setMemberSearch] = useState("");
  const [memberBan, setMemberBan] = useState("");
  const [eventSearch, setEventSearch] = useState("");

  useEffect(() => {
    setErr("");
    setClub(null);
    api
      .get<ClubDetail>(`/clubs/${id}`)
      .then((r) => setClub(r.data))
      .catch(() => setErr("Không tải được thông tin Câu lạc bộ."));
  }, [id]);

  const filteredMembers = useMemo(() => {
    if (!club) return [];
    const kw = memberSearch.trim().toLowerCase();
    return club.thanh_vien.filter((m) => {
      const matchKw =
        !kw ||
        m.ho_ten.toLowerCase().includes(kw) ||
        m.mssv.toLowerCase().includes(kw) ||
        (m.chuc_vu || "").toLowerCase().includes(kw);
      const matchBan = !memberBan || (m.ten_ban || "") === memberBan;
      return matchKw && matchBan;
    });
  }, [club, memberSearch, memberBan]);

  const { upcomingEvents, ongoingEvents } = useMemo(() => {
    if (!club) return { upcomingEvents: [] as EventSummary[], ongoingEvents: [] as EventSummary[] };
    const kw = eventSearch.trim().toLowerCase();
    const now = Date.now();
    const upcoming: EventSummary[] = [];
    const ongoing: EventSummary[] = [];

    for (const e of club.su_kien) {
      if (kw && !e.ten.toLowerCase().includes(kw) && !(e.dia_diem || "").toLowerCase().includes(kw)) {
        continue;
      }
      const start = e.thoi_gian_bat_dau ? new Date(e.thoi_gian_bat_dau).getTime() : 0;
      const end = e.thoi_gian_ket_thuc ? new Date(e.thoi_gian_ket_thuc).getTime() : 0;
      if (e.trang_thai === "DANG_DIEN_RA" || (start > 0 && start <= now && (end === 0 || end >= now))) {
        ongoing.push(e);
      } else {
        upcoming.push(e);
      }
    }
    return { upcomingEvents: upcoming, ongoingEvents: ongoing };
  }, [club, eventSearch]);

  if (err) {
    return (
      <div className="bg-ptit-pink/50 border border-ptit-salmon text-ptit-red rounded-xl p-5 text-sm font-medium">
        {err}
      </div>
    );
  }
  if (!club) return <div className="text-gray-500 text-sm py-8 text-center">Đang tải thông tin CLB...</div>;

  return (
    <div className="space-y-5 pb-10">
      {/* Thanh tiêu đề đỏ thẫm trên cùng giống trang 12 mẫu thiết kế */}
      <div className="bg-ptit-red text-white px-5 py-3 flex items-center justify-between gap-4 rounded-sm shadow-sm">
        <div className="flex items-center gap-3.5 min-w-0">
          <Link
            to="/clubs"
            aria-label="Quay lại danh sách CLB"
            className="p-1 rounded-full hover:bg-white/15 transition shrink-0"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
            </svg>
          </Link>
          <h1 className="text-lg sm:text-xl font-extrabold uppercase tracking-wide truncate">{club.ten}</h1>
        </div>
        <span className="hidden sm:inline-block text-xs font-semibold bg-white/15 px-3 py-1 rounded-full shrink-0">
          {formatClubCategory(club.loai_hinh)}
        </span>
      </div>

      {/* Khối thông tin tổng quan: Logo tròn trái + Sứ mệnh / Nhiệm vụ / Slogan phải */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
        <div className="md:col-span-4 bg-ptit-gray rounded-2xl p-6 flex flex-col items-center justify-center">
          <div className="w-40 h-40 sm:w-44 sm:h-44 rounded-full bg-white border-2 border-gray-800 flex flex-col items-center justify-center overflow-hidden shadow-sm">
            {club.logo_url ? (
              <img src={club.logo_url} alt={club.ten} className="w-full h-full object-cover" />
            ) : (
              <>
                <span className="text-3xl font-black text-ptit-red">{getClubMonogram(club.ten)}</span>
                <span className="text-[11px] font-semibold text-gray-500 uppercase mt-1 px-3 text-center">
                  {club.ten}
                </span>
              </>
            )}
          </div>
        </div>

        <div className="md:col-span-8 bg-ptit-gray rounded-2xl p-6 flex flex-col justify-between">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <h2 className="text-[15px] font-extrabold text-gray-900 uppercase text-center mb-2">
                SỨ MỆNH
              </h2>
              <div className="bg-ptit-pink rounded-2xl p-4 min-h-[125px] text-[14px] text-gray-900 leading-relaxed">
                {club.su_menh || club.mo_ta || "Đang cập nhật sứ mệnh câu lạc bộ."}
              </div>
            </div>
            <div>
              <h2 className="text-[15px] font-extrabold text-gray-900 uppercase text-center mb-2">
                NHIỆM VỤ
              </h2>
              <div className="bg-ptit-pink rounded-2xl p-4 min-h-[125px] text-[14px] text-gray-900 leading-relaxed">
                {club.nhiem_vu || "Đang cập nhật nhiệm vụ câu lạc bộ."}
              </div>
            </div>
          </div>

          {club.slogan && (
            <div className="mt-4 text-center text-[15px] font-bold text-gray-900">
              Slogan: “{club.slogan}”
            </div>
          )}
        </div>
      </div>

      {/* Thanh Tab đỏ thẫm với pill trắng cho tab đang chọn */}
      <div className="bg-ptit-red rounded-xl px-4 py-2.5 flex items-center justify-around gap-3 overflow-x-auto shadow-sm">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`px-5 py-1.5 rounded-xl text-[14px] sm:text-[15px] whitespace-nowrap transition ${
              tab === t.key
                ? "bg-white text-gray-900 font-extrabold shadow-sm"
                : "text-white/95 hover:text-white font-bold"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab 1: CƠ CẤU TỔ CHỨC (PDF trang 13) */}
      {tab === "Cơ cấu tổ chức" && (
        <div className="bg-ptit-gray rounded-3xl p-6">
          {club.ban_chuyen_mon.length === 0 ? (
            <div className="text-center text-gray-600 text-sm py-8">Chưa có thông tin ban chuyên môn.</div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {club.ban_chuyen_mon.map((b) => (
                <div key={b.ma_ban} className="flex flex-col">
                  <div className="bg-ptit-salmon text-gray-900 font-extrabold text-[15px] text-center py-4 px-3 rounded-2xl shadow-sm min-h-[68px] flex items-center justify-center">
                    {b.ten_ban}
                  </div>
                  <p className="mt-3 text-[13.5px] text-gray-800 leading-relaxed text-justify px-1">
                    {b.mo_ta || "Chưa cập nhật mô tả chức năng, nhiệm vụ của ban."}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 2: THÀNH VIÊN (PDF trang 14) */}
      {tab === "Thành viên" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="bg-ptit-salmon text-gray-900 font-extrabold text-[15px] px-6 py-2 rounded-full">
              Tổng: {filteredMembers.length}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 flex-1 max-w-2xl">
              {club.ban_chuyen_mon.length > 0 && (
                <select
                  value={memberBan}
                  onChange={(e) => setMemberBan(e.target.value)}
                  className="border-2 border-gray-800 rounded-md px-3 py-2 text-sm bg-white font-medium text-gray-900 focus:outline-none focus:border-ptit-red"
                >
                  <option value="">Tất cả các ban</option>
                  {club.ban_chuyen_mon.map((b) => (
                    <option key={b.ma_ban} value={b.ten_ban}>
                      {b.ten_ban}
                    </option>
                  ))}
                </select>
              )}

              <div className="flex-1 min-w-[200px] border-2 border-gray-800 rounded-md bg-white flex items-center px-3 py-2 focus-within:border-ptit-red">
                <svg
                  className="w-4 h-4 text-gray-700 mr-2 shrink-0"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  viewBox="0 0 24 24"
                >
                  <circle cx="11" cy="11" r="7" />
                  <path strokeLinecap="round" d="M20 20l-3.5-3.5" />
                </svg>
                <input
                  value={memberSearch}
                  onChange={(e) => setMemberSearch(e.target.value)}
                  placeholder="Tìm kiếm"
                  className="w-full text-sm text-gray-900 placeholder:text-gray-500 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Bảng thành viên: Header hồng phấn bo tròn + các hàng xám nhạt */}
          <div className="overflow-x-auto">
            <div className="min-w-[600px]">
              <div className="bg-ptit-pink rounded-2xl grid grid-cols-12 px-5 py-3 text-[14px] font-extrabold text-gray-900">
                <div className="col-span-4">Họ và tên</div>
                <div className="col-span-3">MSSV</div>
                <div className="col-span-3">Ban chuyên môn</div>
                <div className="col-span-2">Chức vụ</div>
              </div>

              <div className="space-y-2.5 mt-3">
                {filteredMembers.map((m, i) => (
                  <div
                    key={`${m.mssv}-${i}`}
                    className="bg-ptit-gray grid grid-cols-12 px-5 py-3 text-[14px] text-gray-900 items-center rounded-sm"
                  >
                    <div className="col-span-4 font-semibold">{m.ho_ten}</div>
                    <div className="col-span-3 text-gray-700">{m.mssv}</div>
                    <div className="col-span-3 text-gray-700">{m.ten_ban || "-"}</div>
                    <div className="col-span-2 font-medium text-ptit-redDark">{m.chuc_vu || "Thành viên"}</div>
                  </div>
                ))}
                {filteredMembers.length === 0 && (
                  <div className="bg-ptit-gray rounded-sm py-8 text-center text-sm text-gray-600">
                    Không tìm thấy thành viên phù hợp.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: SỰ KIỆN HOẠT ĐỘNG (PDF trang 15 - 2 cột Sắp diễn ra & Đang diễn ra) */}
      {tab === "Sự kiện hoạt động" && (
        <div className="space-y-5">
          <div className="border-2 border-gray-800 rounded-md bg-white flex items-center px-3.5 py-2.5 focus-within:border-ptit-red">
            <svg
              className="w-5 h-5 text-gray-800 mr-2.5 shrink-0"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              viewBox="0 0 24 24"
            >
              <circle cx="11" cy="11" r="7" />
              <path strokeLinecap="round" d="M20 20l-3.5-3.5" />
            </svg>
            <input
              value={eventSearch}
              onChange={(e) => setEventSearch(e.target.value)}
              placeholder="Tìm kiếm tên sự kiện hoạt động"
              className="w-full text-[15px] text-gray-900 placeholder:text-gray-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Cột trái: Sắp diễn ra */}
            <div>
              <div className="inline-block bg-[#FDE047] border border-gray-800 text-gray-900 font-extrabold text-xs uppercase px-5 py-1.5 rounded-full mb-4">
                SẮP DIỄN RA
              </div>
              <div className="space-y-4">
                {upcomingEvents.length === 0 ? (
                  <div className="border-2 border-dashed border-ptit-salmon rounded-2xl p-6 text-center text-sm text-gray-500">
                    Chưa có sự kiện sắp diễn ra.
                  </div>
                ) : (
                  upcomingEvents.map((e) => <EventCard key={e.ma_hoat_dong} ev={e} />)
                )}
              </div>
            </div>

            {/* Cột phải: Đang diễn ra */}
            <div>
              <div className="inline-block bg-[#34B233] border border-gray-800 text-gray-900 font-extrabold text-xs uppercase px-5 py-1.5 rounded-full mb-4">
                ĐANG DIỄN RA
              </div>
              <div className="space-y-4">
                {ongoingEvents.length === 0 ? (
                  <div className="border-2 border-dashed border-ptit-salmon rounded-2xl p-6 text-center text-sm text-gray-500">
                    Hiện chưa có sự kiện đang diễn ra.
                  </div>
                ) : (
                  ongoingEvents.map((e) => <EventCard key={e.ma_hoat_dong} ev={e} />)
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
