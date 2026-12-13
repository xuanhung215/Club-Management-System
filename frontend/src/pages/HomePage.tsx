import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, resolveMediaUrl } from "../api";
import EventBannerCarousel from "../components/EventBannerCarousel";
import type { Post } from "../types";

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
  const [expanded, setExpanded] = useState<Record<number, boolean>>({});

  useEffect(() => {
    api
      .get<Post[]>("/home")
      .then((r) => setPosts(r.data))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6 pb-8">
      {/* Banner Carousel động lấy từ các Sự kiện đã đăng tải */}
      <EventBannerCarousel />

      {/* Bảng tin bài đăng từ các Câu lạc bộ */}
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
            const rawImgs = p.anh_urls && p.anh_urls.length > 0 ? p.anh_urls : p.anh_bia_url ? [p.anh_bia_url] : [];
            const galleryUrls = rawImgs.map((u) => resolveMediaUrl(u)).filter(Boolean) as string[];
            const logoSrc = resolveMediaUrl(p.logo_url);

            return (
              <article key={p.ma_bai_dang} className="bg-ptit-gray overflow-hidden">
                <div className="px-6 pt-5 pb-3 flex items-center gap-3.5">
                  <Link
                    to={p.ten_clb ? `/clubs?q=${encodeURIComponent(p.ten_clb)}` : "/clubs"}
                    className={`w-12 h-12 rounded-full overflow-hidden flex items-center justify-center shrink-0 hover:ring-2 hover:ring-ptit-red transition ${
                      logoSrc ? "bg-white border border-gray-300" : "bg-gray-900 text-white font-extrabold text-sm"
                    }`}
                  >
                    {logoSrc ? (
                      <img src={logoSrc} alt={p.ten_clb || "Logo"} className="w-full h-full object-cover" />
                    ) : (
                      getInitials(p.ten_clb || "CLB")
                    )}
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

                {galleryUrls.length === 1 ? (
                  <a href={galleryUrls[0]} target="_blank" rel="noreferrer" className="block w-full bg-white">
                    <img
                      src={galleryUrls[0]}
                      alt={p.tieu_de}
                      className="w-full max-h-[460px] object-cover block"
                    />
                  </a>
                ) : galleryUrls.length > 1 ? (
                  <div
                    className={`grid gap-1 bg-white p-1 ${
                      galleryUrls.length === 2 ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-3"
                    }`}
                  >
                    {galleryUrls.map((src, idx) => (
                      <a
                        key={`${src}-${idx}`}
                        href={src}
                        target="_blank"
                        rel="noreferrer"
                        className="block overflow-hidden bg-gray-100"
                      >
                        <img
                          src={src}
                          alt={`${p.tieu_de} - Ảnh ${idx + 1}`}
                          className="w-full h-56 sm:h-64 object-cover hover:opacity-95 transition"
                        />
                      </a>
                    ))}
                  </div>
                ) : null}
              </article>
            );
          })
        )}
      </section>
    </div>
  );
}
