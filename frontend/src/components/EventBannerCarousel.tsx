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
}

const BG_POOL = [
  "from-ptit-red via-rose-700 to-amber-600",
  "from-neutral-900 via-stone-800 to-amber-900/90",
  "from-sky-600 via-indigo-600 to-slate-800",
  "from-emerald-700 via-teal-600 to-cyan-700",
];

export default function EventBannerCarousel() {
  const [slides, setSlides] = useState<SlideItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);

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
        }));
        setSlides(dynamicSlides);
        setActiveIdx(dynamicSlides.length >= 3 ? 1 : 0);
      })
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, []);

  if (!loaded) {
    return (
      <section className="w-full px-3 sm:px-6 pt-1">
        <div className="h-[192px] lg:h-[220px] rounded-xl bg-ptit-gray animate-pulse" />
      </section>
    );
  }

  // Khi chưa có sự kiện nào trong hệ thống -> hiển thị banner trạng thái trống gọn gàng, không dùng dữ liệu mẫu giả
  if (slides.length === 0) {
    return (
      <section className="w-full px-3 sm:px-6 pt-1">
        <div className="w-full rounded-2xl bg-gradient-to-r from-ptit-redDark via-ptit-red to-rose-700 text-white px-6 py-10 sm:py-12 text-center shadow-sm">
          <div className="text-[11px] font-bold uppercase tracking-widest text-white/80">
            Học viện Công nghệ Bưu chính Viễn thông — Cơ sở tại TP.HCM
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold uppercase tracking-wide mt-1.5">
            Cổng Quản lý Câu lạc bộ & Sự kiện Sinh viên
          </h2>
          <p className="text-xs sm:text-sm text-white/85 mt-2">
            Hiện chưa có sự kiện nổi bật nào được đăng tải. Các sự kiện mới từ CLB và Liên Chi đoàn sẽ hiển thị tại đây.
          </p>
        </div>
      </section>
    );
  }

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
            <span
              className={`${
                isCenter ? "text-lg sm:text-2xl" : "text-sm sm:text-base"
              } font-black text-white leading-tight line-clamp-2 block`}
            >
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
          } font-black mt-1.5 leading-tight line-clamp-2 text-white drop-shadow`}
        >
          {slide.title}
        </span>
        {isCenter && <p className="text-xs sm:text-sm text-white/85 mt-2 max-w-[360px]">{slide.caption}</p>}
      </>
    );
  };

  // Khi có 1 hoặc 2 sự kiện thật -> hiển thị banner trung tâm sạch sẽ, không chèn slide giả
  if (total < 3) {
    return (
      <section className="relative w-full px-3 sm:px-6 pt-1">
        <div className="relative flex items-center justify-center">
          {total > 1 && (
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
          )}
          <Link
            to={slides[safeActive].to}
            className={`relative z-10 w-full max-w-3xl h-[192px] lg:h-[228px] rounded-xl bg-gradient-to-br ${slides[safeActive].bgClass} p-6 flex flex-col items-center justify-center text-center shadow-lg overflow-hidden`}
          >
            {renderCardBody(slides[safeActive], true)}
          </Link>
          {total > 1 && (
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
          )}
        </div>
      </section>
    );
  }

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

        <button
          type="button"
          onClick={goPrev}
          className={`hidden md:flex relative overflow-hidden flex-col items-center justify-center text-center w-[32%] h-[165px] lg:h-[190px] rounded-xl bg-gradient-to-r ${slides[prevIdx].bgClass} p-5 shadow-sm hover:opacity-95 transition -mr-4 z-0`}
        >
          {renderCardBody(slides[prevIdx], false)}
        </button>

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
