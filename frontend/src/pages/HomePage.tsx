import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import type { Post } from "../types";

interface BannerItem {
  id: number;
  subtitle: string;
  title: string;
  caption: string;
  to: string;
  bgClass: string;
  titleClass: string;
}

const BANNERS: BannerItem[] = [
  {
    id: 0,
    subtitle: "HỘI TRẠI TÌNH NGUYỆN 2026",
    title: "ƯƠM NẮNG ƯƠM MƠ",
    caption: "Hành trình kết nối trái tim sinh viên PTIT HCM",
    to: "/events",
    bgClass: "from-sky-400 via-sky-300 to-amber-200",
    titleClass: "text-amber-500 drop-shadow-[0_2px_2px_rgba(255,255,255,0.9)]",
  },
  {
    id: 1,
    subtitle: "PTIT HCM • SỰ KIỆN NỔI BẬT",
    title: "COMING SOON",
    caption: "Are you ready for what's next?",
    to: "/events",
    bgClass: "from-neutral-900 via-stone-800 to-amber-900/90",
    titleClass: "text-white tracking-wider",
  },
  {
    id: 2,
    subtitle: "TUYỂN THÀNH VIÊN GEN 21",
    title: "THE NEXT MATCH",
    caption: "Khám phá & gia nhập các Câu lạc bộ PTIT HCM",
    to: "/clubs",
    bgClass: "from-pink-400 via-rose-400 to-emerald-300",
    titleClass: "text-white italic",
  },
];

function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 60) return `${Math.max(1, mins)} phút`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} giờ`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} ngày`;
  return new Date(iso).toLocaleDateString("vi-VN");
}

function getInitials(name: string): string {
  return name
    .replace(/^CLB\s+/i, "")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
}

export default function HomePage() {
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeIdx, setActiveIdx] = useState(1);
  const [expanded, setExpanded] = useState<Record<number, boolean>>({});

  useEffect(() => {
    api
      .get<Post[]>("/home")
      .then((r) => setPosts(r.data))
      .finally(() => setLoading(false));
  }, []);

  const total = BANNERS.length;
  const prevIdx = (activeIdx - 1 + total) % total;
  const nextIdx = (activeIdx + 1) % total;

  const goPrev = () => setActiveIdx((i) => (i - 1 + total) % total);
  const goNext = () => setActiveIdx((i) => (i + 1) % total);

  return (
    <div className="space-y-6 pb-8">
      {/* 3-Panel Center-Focused Banner Carousel full-width responsive */}
      <section className="relative w-full px-3 sm:px-6 pt-1">
        <div className="relative flex items-center justify-center">
          {/* Nút mũi tên trái */}
          <button
            type="button"
            onClick={goPrev}
            aria-label="Banner trước"
            className="absolute left-0 z-20 w-8 h-8 rounded-full bg-white/95 border border-gray-500 text-gray-800 flex items-center justify-center shadow hover:bg-ptit-pink/40 transition"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
            </svg>
          </button>

          {/* Left peek banner */}
          <button
            type="button"
            onClick={goPrev}
            className={`hidden md:flex flex-col items-center justify-center text-center w-[32%] h-[165px] lg:h-[195px] rounded-xl bg-gradient-to-r ${BANNERS[prevIdx].bgClass} p-5 shadow-sm hover:opacity-95 transition -mr-4 z-0`}
          >
            <span className="text-[11px] font-bold uppercase tracking-wider text-white/90">
              {BANNERS[prevIdx].subtitle}
            </span>
            <span className={`text-xl lg:text-2xl font-black mt-1 leading-tight ${BANNERS[prevIdx].titleClass}`}>
              {BANNERS[prevIdx].title}
            </span>
          </button>

          {/* Center elevated hero banner */}
          <Link
            to={BANNERS[activeIdx].to}
            className={`relative z-10 w-full md:w-[42%] h-[195px] lg:h-[235px] rounded-xl bg-gradient-to-br ${BANNERS[activeIdx].bgClass} p-6 flex flex-col items-center justify-center text-center shadow-xl overflow-hidden group`}
          >
            <span className="text-[11px] sm:text-xs font-bold uppercase tracking-widest text-white/85">
              {BANNERS[activeIdx].subtitle}
            </span>
            <h2
              className={`text-3xl sm:text-4xl lg:text-5xl font-black mt-1.5 leading-none group-hover:scale-105 transition-transform ${BANNERS[activeIdx].titleClass}`}
            >
              {BANNERS[activeIdx].title}
            </h2>
            <p className="text-xs sm:text-sm text-white/85 mt-2 max-w-[320px]">{BANNERS[activeIdx].caption}</p>

            {/* Indicator dots phía dưới trung tâm banner */}
            <div
              className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5"
              onClick={(e) => e.preventDefault()}
            >
              {BANNERS.map((b, i) => (
                <button
                  key={b.id}
                  type="button"
                  aria-label={`Slide ${i + 1}`}
                  onClick={() => setActiveIdx(i)}
                  className={`h-1.5 rounded-full transition-all ${
                    activeIdx === i ? "w-7 bg-gray-200" : "w-1.5 bg-white/75 hover:bg-white"
                  }`}
                />
              ))}
            </div>
          </Link>

          {/* Right peek banner */}
          <button
            type="button"
            onClick={goNext}
            className={`hidden md:flex flex-col items-center justify-center text-center w-[32%] h-[165px] lg:h-[195px] rounded-xl bg-gradient-to-r ${BANNERS[nextIdx].bgClass} p-5 shadow-sm hover:opacity-95 transition -ml-4 z-0`}
          >
            <span className="text-[11px] font-bold uppercase tracking-wider text-white/90">
              {BANNERS[nextIdx].subtitle}
            </span>
            <span className={`text-xl lg:text-2xl font-black mt-1 leading-tight ${BANNERS[nextIdx].titleClass}`}>
              {BANNERS[nextIdx].title}
            </span>
          </button>

          {/* Nút mũi tên phải */}
          <button
            type="button"
            onClick={goNext}
            aria-label="Banner tiếp theo"
            className="absolute right-0 z-20 w-8 h-8 rounded-full bg-white/95 border border-gray-500 text-gray-800 flex items-center justify-center shadow hover:bg-ptit-pink/40 transition"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
            </svg>
          </button>
        </div>
      </section>

      {/* Bảng tin bài đăng từ các Câu lạc bộ (dạng Facebook feed nền xám #EFEFEF giống mẫu) */}
      <section className="space-y-6">
        {loading ? (
          <div className="bg-ptit-gray rounded-sm p-8 text-center text-gray-500 text-sm">
            Đang tải bài đăng từ các Câu lạc bộ...
          </div>
        ) : posts.length === 0 ? (
          <div className="bg-ptit-gray rounded-sm p-8 text-center text-gray-500 text-sm">
            Chưa có bài đăng nào từ các Câu lạc bộ.
          </div>
        ) : (
          posts.map((p) => {
            const isOpen = !!expanded[p.ma_bai_dang];
            const hasMore = (p.noi_dung || "").length > 90;

            return (
              <article key={p.ma_bai_dang} className="bg-ptit-gray overflow-hidden">
                {/* Header bài đăng: Avatar tròn CLB + Tên CLB in hoa đậm + Thời gian & icon địa cầu */}
                <div className="px-6 pt-5 pb-3 flex items-center gap-3.5">
                  <Link
                    to={p.ten_clb ? `/clubs?q=${encodeURIComponent(p.ten_clb)}` : "/clubs"}
                    className="w-12 h-12 rounded-full bg-gray-900 text-white font-extrabold text-sm flex items-center justify-center shrink-0 hover:ring-2 hover:ring-ptit-red transition"
                  >
                    {getInitials(p.ten_clb || "CLB")}
                  </Link>
                  <div>
                    <Link
                      to={p.ten_clb ? `/clubs?q=${encodeURIComponent(p.ten_clb)}` : "/clubs"}
                      className="text-[17px] sm:text-[19px] font-extrabold text-gray-900 uppercase tracking-tight hover:text-ptit-red transition block leading-tight"
                    >
                      {p.ten_clb || "CÂU LẠC BỘ PTIT"}
                    </Link>
                    <div className="text-[13px] text-gray-500 flex items-center gap-1.5 mt-0.5">
                      <span>{formatRelativeTime(p.thoi_diem_dang)}</span>
                      <span>·</span>
                      <svg className="w-3.5 h-3.5 text-gray-500" fill="none" stroke="currentColor" strokeWidth={1.6} viewBox="0 0 24 24">
                        <circle cx="12" cy="12" r="9" />
                        <path d="M3.6 9h16.8M3.6 15h16.8M12 3a13.5 13.5 0 000 18M12 3a13.5 13.5 0 010 18" />
                      </svg>
                    </div>
                  </div>
                </div>

                {/* Dòng tiêu đề + nội dung mở rộng "Xem thêm" */}
                <div className="px-6 pb-4 text-[15px] sm:text-[16px] text-gray-900 leading-relaxed">
                  <span className="font-semibold">{p.tieu_de}</span>
                  {p.noi_dung && (
                    <>
                      {isOpen ? (
                        <p className="mt-2 text-[14px] text-gray-700 whitespace-pre-line">{p.noi_dung}</p>
                      ) : (
                        <span className="text-gray-700">
                          {" — "}
                          {hasMore ? `${p.noi_dung.slice(0, 90)} ... ` : p.noi_dung}
                        </span>
                      )}
                      {hasMore && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpanded((prev) => ({ ...prev, [p.ma_bai_dang]: !prev[p.ma_bai_dang] }))
                          }
                          className="font-bold text-gray-900 hover:text-ptit-red ml-1"
                        >
                          {isOpen ? "Thu gọn" : "Xem thêm"}
                        </button>
                      )}
                    </>
                  )}
                </div>

                {/* Khu vực ảnh bìa do CLB đăng tải */}
                {p.anh_bia_url ? (
                  <div className="w-full bg-white">
                    <img
                      src={p.anh_bia_url}
                      alt={p.tieu_de}
                      className="w-full max-h-[460px] object-cover block"
                    />
                  </div>
                ) : (
                  <div className="h-44 bg-gradient-to-r from-gray-200 via-gray-100 to-gray-200 border-t border-gray-300/60 flex flex-col items-center justify-center text-gray-500 text-xs">
                    <svg className="w-8 h-8 text-gray-400 mb-1.5" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
                      <rect x="3" y="5" width="18" height="14" rx="2" />
                      <circle cx="8.5" cy="10" r="1.5" />
                      <path strokeLinecap="round" strokeLinejoin="round" d="M21 15l-5-5-6 6-3-3-4 4" />
                    </svg>
                    <span>Hình ảnh hoạt động do {p.ten_clb} đăng tải</span>
                  </div>
                )}
              </article>
            );
          })
        )}
      </section>
    </div>
  );
}
