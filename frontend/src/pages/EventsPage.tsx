import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, resolveMediaUrl } from "../api";
import type { EventItem } from "../types";

const FILTERS = [
  { key: "ALL", label: "Tất cả" },
  { key: "UPCOMING", label: "Sắp diễn ra" },
  { key: "ONGOING", label: "Đang diễn ra" },
  { key: "REGISTERED", label: "Đã tham gia" },
] as const;

type FilterKey = (typeof FILTERS)[number]["key"];

const FALLBACK_BANNERS = [
  {
    id: -1,
    subtitle: "HỘI TRẠI TÌNH NGUYỆN 2026",
    title: "ƯƠM NẮNG ƯƠM MƠ",
    caption: "Hành trình kết nối trái tim sinh viên PTIT HCM",
    bgClass: "from-sky-400 via-sky-300 to-amber-200",
    titleClass: "text-amber-500 drop-shadow-[0_2px_2px_rgba(255,255,255,0.9)]",
  },
  {
    id: -2,
    subtitle: "PTIT HCM • SỰ KIỆN NỔI BẬT",
    title: "COMING SOON",
    caption: "Are you ready for what's next?",
    bgClass: "from-neutral-900 via-stone-800 to-amber-900/90",
    titleClass: "text-white tracking-wider",
  },
  {
    id: -3,
    subtitle: "TUYỂN THÀNH VIÊN GEN 21",
    title: "THE NEXT MATCH",
    caption: "Khám phá các sự kiện hấp dẫn tại PTIT HCM",
    bgClass: "from-pink-400 via-rose-400 to-emerald-300",
    titleClass: "text-white italic",
  },
];

function formatDate(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}

function formatTimeRange(startIso: string, endIso: string): string {
  const s = new Date(startIso);
  const e = new Date(endIso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(s.getHours())}:${pad(s.getMinutes())} - ${pad(e.getHours())}:${pad(e.getMinutes())}`;
}

function getStatusPill(ev: EventItem): { label: string; cls: string } {
  if (ev.da_dang_ky) {
    return { label: "Đã đăng ký", cls: "bg-[#A3F06D] text-gray-900" };
  }
  const now = Date.now();
  const start = new Date(ev.thoi_gian_bat_dau).getTime();
  const end = new Date(ev.thoi_gian_ket_thuc).getTime();
  if (ev.trang_thai === "DA_CHOT" || end < now) {
    return { label: "Đã kết thúc", cls: "bg-gray-200 text-gray-700" };
  }
  if (ev.trang_thai === "DANG_DIEN_RA" || (start <= now && now <= end)) {
    return { label: "Đang diễn ra", cls: "bg-[#7DD3FC] text-gray-900" };
  }
  return { label: "Sắp diễn ra", cls: "bg-[#FDE047] text-gray-900" };
}

export default function EventsPage() {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [filter, setFilter] = useState<FilterKey>("ALL");
  const [loading, setLoading] = useState(true);
  const [activeIdx, setActiveIdx] = useState(1);

  const load = useCallback((activeFilter: FilterKey) => {
    setLoading(true);
    api
      .get<EventItem[]>("/events", { params: { filter: activeFilter } })
      .then((r) => setEvents(r.data))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load(filter);
  }, [filter, load]);

  const total = FALLBACK_BANNERS.length;
  const prevIdx = (activeIdx - 1 + total) % total;
  const nextIdx = (activeIdx + 1) % total;

  return (
    <div className="space-y-6 pb-10">
      {/* 3-Panel Center-Focused Banner Carousel giống mẫu thiết kế trang 3 */}
      <section className="relative w-full px-3 sm:px-6 pt-1">
        <div className="relative flex items-center justify-center">
          <button
            type="button"
            onClick={() => setActiveIdx((i) => (i - 1 + total) % total)}
            aria-label="Banner trước"
            className="absolute left-0 z-20 w-8 h-8 rounded-full bg-white/95 border border-gray-500 text-gray-800 flex items-center justify-center shadow hover:bg-ptit-pink/40 transition"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
            </svg>
          </button>

          <button
            type="button"
            onClick={() => setActiveIdx((i) => (i - 1 + total) % total)}
            className={`hidden md:flex flex-col items-center justify-center text-center w-[32%] h-[160px] lg:h-[185px] rounded-xl bg-gradient-to-r ${FALLBACK_BANNERS[prevIdx].bgClass} p-5 shadow-sm hover:opacity-95 transition -mr-4 z-0`}
          >
            <span className="text-[11px] font-bold uppercase tracking-wider text-white/90">
              {FALLBACK_BANNERS[prevIdx].subtitle}
            </span>
            <span className={`text-xl lg:text-2xl font-black mt-1 leading-tight ${FALLBACK_BANNERS[prevIdx].titleClass}`}>
              {FALLBACK_BANNERS[prevIdx].title}
            </span>
          </button>

          <div
            className={`relative z-10 w-full md:w-[42%] h-[188px] lg:h-[220px] rounded-xl bg-gradient-to-br ${FALLBACK_BANNERS[activeIdx].bgClass} p-6 flex flex-col items-center justify-center text-center shadow-xl overflow-hidden`}
          >
            <span className="text-[11px] sm:text-xs font-bold uppercase tracking-widest text-white/85">
              {FALLBACK_BANNERS[activeIdx].subtitle}
            </span>
            <h2
              className={`text-3xl sm:text-4xl lg:text-5xl font-black mt-1.5 leading-none ${FALLBACK_BANNERS[activeIdx].titleClass}`}
            >
              {FALLBACK_BANNERS[activeIdx].title}
            </h2>
            <p className="text-xs sm:text-sm text-white/85 mt-2 max-w-[320px]">
              {FALLBACK_BANNERS[activeIdx].caption}
            </p>
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5">
              {FALLBACK_BANNERS.map((b, i) => (
                <button
                  key={b.id}
                  type="button"
                  aria-label={`Slide ${i + 1}`}
                  onClick={() => setActiveIdx(i)}
                  className={`h-1.5 rounded-full transition-all ${
                    activeIdx === i ? "w-7 bg-blue-500" : "w-1.5 bg-white/80 hover:bg-white"
                  }`}
                />
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setActiveIdx((i) => (i + 1) % total)}
            className={`hidden md:flex flex-col items-center justify-center text-center w-[32%] h-[160px] lg:h-[185px] rounded-xl bg-gradient-to-r ${FALLBACK_BANNERS[nextIdx].bgClass} p-5 shadow-sm hover:opacity-95 transition -ml-4 z-0`}
          >
            <span className="text-[11px] font-bold uppercase tracking-wider text-white/90">
              {FALLBACK_BANNERS[nextIdx].subtitle}
            </span>
            <span className={`text-xl lg:text-2xl font-black mt-1 leading-tight ${FALLBACK_BANNERS[nextIdx].titleClass}`}>
              {FALLBACK_BANNERS[nextIdx].title}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveIdx((i) => (i + 1) % total)}
            aria-label="Banner tiếp theo"
            className="absolute right-0 z-20 w-8 h-8 rounded-full bg-white/95 border border-gray-500 text-gray-800 flex items-center justify-center shadow hover:bg-ptit-pink/40 transition"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
            </svg>
          </button>
        </div>
      </section>

      {/* Hàng tiêu đề SỰ KIỆN NỔI BẬT + 4 nút lọc bên phải giống mẫu */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <h1 className="text-lg sm:text-xl font-extrabold text-gray-900 uppercase tracking-tight">
          SỰ KIỆN NỔI BẬT
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setFilter(f.key)}
              className={`px-4 py-1.5 rounded-full text-xs sm:text-sm font-semibold border transition ${
                filter === f.key
                  ? "bg-ptit-red text-white border-ptit-red shadow-xs"
                  : "bg-white text-gray-800 border-gray-400 hover:border-ptit-red hover:text-ptit-red"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Danh sách thẻ sự kiện dạng hàng ngang giống mẫu thiết kế */}
      {loading ? (
        <div className="bg-ptit-gray rounded-xl p-10 text-center text-gray-600 text-sm">
          Đang tải danh sách sự kiện...
        </div>
      ) : events.length === 0 ? (
        <div className="border border-gray-400 rounded-lg bg-white p-10 text-center text-gray-600 text-sm">
          Hiện chưa có sự kiện nào trong mục này.
        </div>
      ) : (
        <div className="space-y-4">
          {events.map((ev) => {
            const pill = getStatusPill(ev);
            const coverSrc = resolveMediaUrl(ev.anh_bia_url);

            return (
              <article
                key={ev.ma_hoat_dong}
                className="bg-white border border-gray-700 px-5 py-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-5 hover:border-ptit-red transition"
              >
                {/* Ảnh sự kiện bên trái */}
                <Link
                  to={`/events/${ev.ma_hoat_dong}`}
                  className="w-full sm:w-48 h-28 rounded-md overflow-hidden shrink-0 bg-gradient-to-br from-ptit-pink via-white to-ptit-gray border border-gray-200 flex flex-col items-center justify-center text-center p-3"
                >
                  {coverSrc ? (
                    <img src={coverSrc} alt={ev.ten} className="w-full h-full object-cover" />
                  ) : (
                    <>
                      <span className="text-[10px] font-bold uppercase text-ptit-red">{ev.ten_don_vi}</span>
                      <span className="text-xs font-extrabold text-gray-900 uppercase mt-1 line-clamp-2">
                        {ev.ten}
                      </span>
                    </>
                  )}
                </Link>

                {/* Thông tin sự kiện ở giữa */}
                <div className="flex-1 min-w-0 space-y-1.5">
                  <Link
                    to={`/events/${ev.ma_hoat_dong}`}
                    className="text-[15px] sm:text-[16px] font-bold text-gray-900 hover:text-ptit-red transition block leading-snug"
                  >
                    {ev.ten}
                  </Link>
                  <div className="text-xs text-gray-500">{ev.ten_don_vi}</div>

                  <div className="flex items-center gap-2 text-xs sm:text-sm text-gray-800 pt-1">
                    <svg className="w-4 h-4 text-gray-700 shrink-0" fill="none" stroke="currentColor" strokeWidth={1.7} viewBox="0 0 24 24">
                      <rect x="3" y="4" width="18" height="18" rx="2" />
                      <path d="M16 2v4M8 2v4M3 10h18" />
                    </svg>
                    <span>{formatDate(ev.thoi_gian_bat_dau)}</span>
                    <span className="text-gray-400">|</span>
                    <span>{formatTimeRange(ev.thoi_gian_bat_dau, ev.thoi_gian_ket_thuc)}</span>
                  </div>

                  <div className="flex items-center gap-2 text-xs sm:text-sm text-gray-800">
                    <svg className="w-4 h-4 text-gray-700 shrink-0" fill="none" stroke="currentColor" strokeWidth={1.7} viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 21s-6-5.686-6-10a6 6 0 1112 0c0 4.314-6 10-6 10z" />
                      <circle cx="12" cy="11" r="2.2" />
                    </svg>
                    <span className="truncate">{ev.dia_diem || "Đang cập nhật"}</span>
                  </div>
                </div>

                {/* Cột phải: Nhãn trạng thái ở trên + nút "Xem chi tiết" ở dưới */}
                <div className="flex sm:flex-col items-center sm:items-end justify-between gap-3 sm:min-w-[140px] shrink-0">
                  <span className={`text-xs font-semibold px-5 py-1.5 rounded-full whitespace-nowrap ${pill.cls}`}>
                    {pill.label}
                  </span>
                  <Link
                    to={`/events/${ev.ma_hoat_dong}`}
                    className="border border-gray-500 rounded-xl px-6 py-1.5 text-xs sm:text-sm font-semibold text-gray-900 hover:border-ptit-red hover:text-ptit-red hover:bg-ptit-pink/25 transition whitespace-nowrap"
                  >
                    Xem chi tiết
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
