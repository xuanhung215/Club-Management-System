import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api, resolveMediaUrl } from "../api";
import type { Club } from "../types";
import { CLUB_CATEGORY_LABELS, formatClubCategory } from "../utils/labels";

const CATEGORY_OPTIONS = [
  { key: "", label: "Tất cả" },
  ...Object.entries(CLUB_CATEGORY_LABELS).map(([key, label]) => ({ key, label })),
];

function getClubMonogram(name: string): string {
  const clean = name.replace(/^(CLB|ĐỘI|NHÓM|LIÊN CHI ĐOÀN)\s+/i, "").trim();
  return clean
    .split(/\s+/)
    .slice(0, 3)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
}

export default function ClubsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQ = searchParams.get("q") || "";
  const [clubs, setClubs] = useState<Club[]>([]);
  const [q, setQ] = useState(initialQ);
  const [category, setCategory] = useState("");
  const [filterOpen, setFilterOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback((keyword: string, loaiHinh: string) => {
    setLoading(true);
    const params: Record<string, string> = {};
    if (keyword.trim()) params.q = keyword.trim();
    if (loaiHinh) params.loai_hinh = loaiHinh;
    api
      .get<Club[]>("/clubs", { params })
      .then((r) => setClubs(r.data))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    setQ(initialQ);
    load(initialQ, category);
  }, [initialQ, category, load]);

  const onSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = q.trim();
    if (trimmed) setSearchParams({ q: trimmed });
    else setSearchParams({});
    load(trimmed, category);
  };

  const activeCategoryLabel =
    CATEGORY_OPTIONS.find((opt) => opt.key === category)?.label || "Tất cả";

  return (
    <div className="space-y-4 pb-8">
      {/* Thanh công cụ lọc + tìm kiếm viền đen sắc nét giống trang 11 mẫu thiết kế */}
      <div className="flex items-stretch gap-2.5">
        <div className="relative">
          <button
            type="button"
            onClick={() => setFilterOpen((o) => !o)}
            className="h-full min-w-[74px] border-2 border-gray-800 rounded-md px-2.5 py-1.5 bg-white hover:bg-ptit-pink/30 transition flex flex-col items-center justify-center"
          >
            <svg className="w-5 h-5 text-gray-900" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 4h18l-7 8v6l-4 2v-8L3 4z" />
            </svg>
            <span className="text-[11px] font-semibold text-gray-800 mt-0.5 whitespace-nowrap">
              {activeCategoryLabel}
            </span>
          </button>

          {filterOpen && (
            <div className="absolute left-0 top-full mt-1.5 w-48 bg-white border border-gray-300 rounded-xl shadow-lg py-1.5 z-20">
              {CATEGORY_OPTIONS.map((opt) => (
                <button
                  key={opt.key || "ALL"}
                  type="button"
                  onClick={() => {
                    setCategory(opt.key);
                    setFilterOpen(false);
                  }}
                  className={`w-full text-left px-3.5 py-2 text-sm transition ${
                    category === opt.key
                      ? "bg-ptit-pink text-ptit-red font-bold"
                      : "text-gray-800 hover:bg-gray-100"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <form
          onSubmit={onSearch}
          className="flex-1 border-2 border-gray-800 rounded-md bg-white flex items-center px-3.5 py-2 focus-within:border-ptit-red"
        >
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
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Tìm kiếm"
            className="w-full text-[15px] text-gray-900 placeholder:text-gray-500 focus:outline-none"
          />
          {q && (
            <button
              type="button"
              onClick={() => {
                setQ("");
                setSearchParams({});
                load("", category);
              }}
              className="text-xs text-gray-500 hover:text-ptit-red ml-2 shrink-0"
            >
              Xóa
            </button>
          )}
        </form>
      </div>

      {/* Khung hồng phấn #FAD7D7 chứa lưới 4 cột logo tròn trắng lớn */}
      <div className="bg-ptit-pink px-6 sm:px-10 py-10 min-h-[420px]">
        {loading ? (
          <div className="text-center text-gray-700 py-16 text-sm">Đang tải danh sách Câu lạc bộ...</div>
        ) : clubs.length === 0 ? (
          <div className="text-center text-gray-700 py-16 text-sm">
            Không tìm thấy Câu lạc bộ, Đội, Nhóm phù hợp.
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-x-8 gap-y-10">
            {clubs.map((c) => (
              <Link
                key={c.ma_clb}
                to={`/clubs/${c.ma_clb}`}
                className="flex flex-col items-center text-center group"
              >
                <div className="w-32 h-32 sm:w-36 sm:h-36 rounded-full bg-white shadow-sm flex flex-col items-center justify-center overflow-hidden border border-white group-hover:scale-105 group-hover:shadow-md transition-all duration-200">
                  {c.logo_url ? (
                    <img src={resolveMediaUrl(c.logo_url) || ""} alt={c.ten} className="w-full h-full object-cover" />
                  ) : (
                    <>
                      <span className="text-2xl sm:text-3xl font-black text-ptit-red tracking-tight">
                        {getClubMonogram(c.ten)}
                      </span>
                      <span className="text-[10px] font-semibold text-gray-500 uppercase mt-1 px-2 truncate max-w-full">
                        {formatClubCategory(c.loai_hinh)}
                      </span>
                    </>
                  )}
                </div>
                <h3 className="mt-3.5 text-[14px] sm:text-[16px] font-extrabold text-gray-900 uppercase tracking-tight leading-snug group-hover:text-ptit-red transition">
                  {c.ten}
                </h3>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
