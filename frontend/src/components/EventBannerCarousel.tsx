import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, resolveMediaUrl } from "../api";
import type { EventItem } from "../types";

interface SlideItem {
  id: string;
  subtitle: string;
  title: string;
  caption: string;
  to: string;
  imageUrl?: string | null;
  bgClass: string;
  titleClass: string;
}

const DEFAULT_SLIDES: SlideItem[] = [
  {
    id: "default-0",
    subtitle: "HỘI TRẠI TÌNH NGUYỆN 2026",
    title: "ƯƠM NẮNG ƯƠM MƠ",
    caption: "Hành trình kết nối trái tim sinh viên PTIT HCM",
    to: "/events",
    bgClass: "from-sky-400 via-sky-300 to-amber-200",
    titleClass: "text-amber-500 drop-shadow-[0_2px_2px_rgba(255,255,255,0.9)]",
  },
  {
    id: "default-1",
    subtitle: "PTIT HCM • SỰ KIỆN NỔI BẬT",
    title: "COMING SOON",
    caption: "Are you ready for what's next?",
    to: "/events",
    bgClass: "from-neutral-900 via-stone-800 to-amber-900/90",
    titleClass: "text-white tracking-wider",
  },
  {
    id: "default-2",
    subtitle: "TUYỂN THÀNH VIÊN GEN 21",
    title: "THE NEXT MATCH",
    caption: "Khám phá & gia nhập các Câu lạc bộ PTIT HCM",
    to: "/clubs",
    bgClass: "from-pink-400 via-rose-400 to-emerald-300",
    titleClass: "text-white italic",
  },
];

const BG_POOL = [
  "from-ptit-red via-rose-700 to-amber-600",
  "from-neutral-900 via-stone-800 to-amber-900/90",
  "from-sky-500 via-indigo-500 to-purple-500",
  "from-emerald-600 via-teal-500 to-cyan-400",
];

export default function EventBannerCarousel() {
  const [slides, setSlides] = useState<SlideItem[]>(DEFAULT_SLIDES);
  const [activeIdx, setActiveIdx] = useState(1);

  useEffect(() => {
    api
      .get<EventItem[]>("/events", { params: { filter: "ALL" } })
      .then((r) => {
        const dynamicSlides: SlideItem[] = r.data.slice(0, 5).map((ev, idx) => ({
          id: `ev-${ev.ma_hoat_dong}`,
          subtitle: ev.ten_don_vi.toUpperCase(),
          title: ev.ten,
          caption: `${new Date(ev.thoi_gian_bat_dau).toLocaleDateString("vi-VN")} • ${ev.dia_diem || "PTIT HCM"}`,
          to: `/events/${ev.ma_hoat_dong}`,
          imageUrl: resolveMediaUrl(ev.anh_bia_url),
          bgClass: BG_POOL[idx % BG_POOL.length],
          titleClass: "text-white drop-shadow",
        }));

        if (dynamicSlides.length >= 3) {
          setSlides(dynamicSlides);
          setActiveIdx(1);
        } else if (dynamicSlides.length > 0) {
          const merged = [...dynamicSlides, ...DEFAULT_SLIDES.slice(0, 3 - dynamicSlides.length)];
          setSlides(merged);
          setActiveIdx(0);
        }
      })
      .catch(() => {});
  }, []);

  const total = slides.length;
  const safeActive = activeIdx % total;
  const prevIdx = (safeActive - 1 + total) % total;
  const nextIdx = (safeActive + 1) % total;

  const goPrev = () => setActiveIdx((i) => (i - 1 + total) % total);
  const goNext = () => setActiveIdx((i) => (i + 1) % total);

  const renderCardBody = (slide: SlideItem, isCenter: boolean) => {
    if (slide.imageUrl) {
      return (
        <>
          <img
            src={slide.imageUrl}
            alt={slide.title}
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/30 to-black/15" />
          <div className="relative z-10 mt-auto w-full text-left pb-3">
            <span className="text-[10px] font-bold uppercase tracking-wider text-ptit-pink block">
              {slide.subtitle}
            </span>
            <span className={`${isCenter ? "text-lg sm:text-2xl" : "text-sm sm:text-base"} font-black text-white leading-tight line-clamp-2 block`}>
              {slide.title}
            </span>
            {isCenter && <span className="text-xs text-white/85 mt-0.5 block">{slide.caption}</span>}
          </div>
        </>
      );
    }
    return (
      <>
        <span className="text-[11px] font-bold uppercase tracking-widest text-white/85">{slide.subtitle}</span>
        <span
          className={`${
            isCenter ? "text-2xl sm:text-3xl lg:text-4xl" : "text-lg lg:text-xl"
          } font-black mt-1.5 leading-tight line-clamp-2 ${slide.titleClass}`}
        >
          {slide.title}
        </span>
        {isCenter && <p className="text-xs sm:text-sm text-white/85 mt-2 max-w-[320px]">{slide.caption}</p>}
      </>
    );
  };

  return (
    <section className="relative w-full px-3 sm:px-6 pt-1">
      <div className="relative flex items-center justify-center">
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

        {/* Left peek */}
        <button
          type="button"
          onClick={goPrev}
          className={`hidden md:flex relative overflow-hidden flex-col items-center justify-center text-center w-[32%] h-[165px] lg:h-[190px] rounded-xl bg-gradient-to-r ${slides[prevIdx].bgClass} p-5 shadow-sm hover:opacity-95 transition -mr-4 z-0`}
        >
          {renderCardBody(slides[prevIdx], false)}
        </button>

        {/* Center hero */}
        <Link
          to={slides[safeActive].to}
          className={`relative z-10 w-full md:w-[42%] h-[192px] lg:h-[228px] rounded-xl bg-gradient-to-br ${slides[safeActive].bgClass} p-6 flex flex-col items-center justify-center text-center shadow-xl overflow-hidden group`}
        >
          {renderCardBody(slides[safeActive], true)}
          <div
            className="absolute bottom-2.5 left-1/2 -translate-x-1/2 flex items-center gap-1.5 z-20"
            onClick={(e) => e.preventDefault()}
          >
            {slides.map((b, i) => (
              <button
                key={b.id}
                type="button"
                aria-label={`Slide ${i + 1}`}
                onClick={() => setActiveIdx(i)}
                className={`h-1.5 rounded-full transition-all ${
                  safeActive === i ? "w-7 bg-white" : "w-1.5 bg-white/60 hover:bg-white"
                }`}
              />
            ))}
          </div>
        </Link>

        {/* Right peek */}
        <button
          type="button"
          onClick={goNext}
          className={`hidden md:flex relative overflow-hidden flex-col items-center justify-center text-center w-[32%] h-[165px] lg:h-[190px] rounded-xl bg-gradient-to-r ${slides[nextIdx].bgClass} p-5 shadow-sm hover:opacity-95 transition -ml-4 z-0`}
        >
          {renderCardBody(slides[nextIdx], false)}
        </button>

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
  );
}
