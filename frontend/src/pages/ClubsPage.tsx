import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api, resolveMediaUrl, uploadImage } from "../api";
import type { Club } from "../types";
import { CLUB_CATEGORY_LABELS, formatClubCategory, getErrorMessage } from "../utils/labels";

const CATEGORY_OPTIONS = [
  { key: "", label: "Tất cả" },
  ...Object.entries(CLUB_CATEGORY_LABELS).map(([key, label]) => ({ key, label })),
  { key: "LCD", label: "Liên Chi đoàn" },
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

interface LcdItem {
  ma_chi_doan: number;
  ten: string;
  nam_hoc: string;
  logo_url?: string | null;
  ten_bi_thu: string | null;
  email_bi_thu: string | null;
  so_sinh_vien: number;
  so_su_kien: number;
  trang_thai: string;
}

export default function ClubsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQ = searchParams.get("q") || "";
  const [clubs, setClubs] = useState<Club[]>([]);
  const [lcds, setLcds] = useState<LcdItem[]>([]);
  const [selectedLcd, setSelectedLcd] = useState<LcdItem | null>(null);
  const [q, setQ] = useState(initialQ);
  const [category, setCategory] = useState("");
  const [filterOpen, setFilterOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  // Modal đề xuất thành lập CLB mới (gửi BCH Đoàn Học viện duyệt)
  const [proposeOpen, setProposeOpen] = useState(false);
  const [proposeForm, setProposeForm] = useState({
    ten: "",
    loai_hinh: "HOC_THUAT",
    mo_ta: "",
    ly_do: "",
    duong_dan_ho_so: "",
  });
  const [uploadingProposal, setUploadingProposal] = useState(false);
  const [proposeBusy, setProposeBusy] = useState(false);
  const [proposeMsg, setProposeMsg] = useState("");
  const [proposeErr, setProposeErr] = useState("");

  const submitProposal = async (e: React.FormEvent) => {
    e.preventDefault();
    setProposeMsg("");
    setProposeErr("");
    setProposeBusy(true);
    try {
      const res = await api.post<{ message: string }>("/unit-requests", {
        loai_yeu_cau: "THANH_LAP_CLB",
        loai_don_vi: "CLB",
        ten_don_vi_de_xuat: proposeForm.ten.trim(),
        loai_hinh: proposeForm.loai_hinh,
        mo_ta: proposeForm.mo_ta.trim() || null,
        ly_do: proposeForm.ly_do.trim(),
        duong_dan_ho_so: proposeForm.duong_dan_ho_so || null,
      });
      setProposeMsg(res.data.message);
      setProposeForm({ ten: "", loai_hinh: "HOC_THUAT", mo_ta: "", ly_do: "", duong_dan_ho_so: "" });
    } catch (error: unknown) {
      setProposeErr(getErrorMessage(error, "Gửi đề xuất thành lập CLB thất bại."));
    } finally {
      setProposeBusy(false);
    }
  };

  const load = useCallback((keyword: string, loaiHinh: string) => {
    setLoading(true);
    const clubParams: Record<string, string> = {};
    if (keyword.trim()) clubParams.q = keyword.trim();
    if (loaiHinh && loaiHinh !== "LCD") clubParams.loai_hinh = loaiHinh;
    const lcdParams: Record<string, string> = {};
    if (keyword.trim()) lcdParams.q = keyword.trim();
    Promise.all([
      loaiHinh === "LCD" ? Promise.resolve({ data: [] as Club[] }) : api.get<Club[]>("/clubs", { params: clubParams }),
      loaiHinh && loaiHinh !== "LCD"
        ? Promise.resolve({ data: [] as LcdItem[] })
        : api.get<LcdItem[]>("/clubs/lcds", { params: lcdParams }),
    ])
      .then(([rClubs, rLcds]) => {
        setClubs(rClubs.data);
        setLcds(rLcds.data);
      })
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

        <button
          type="button"
          onClick={() => {
            setProposeOpen(true);
            setProposeMsg("");
            setProposeErr("");
          }}
          className="bg-ptit-red hover:bg-ptit-redDark text-white text-xs sm:text-sm font-bold px-4 rounded-md whitespace-nowrap transition shadow-xs"
        >
          + Đề xuất thành lập CLB
        </button>
      </div>

      {/* Khung hồng phấn #FAD7D7 chứa lưới 4 cột logo tròn trắng lớn (CLB & Liên Chi đoàn) */}
      <div className="bg-ptit-pink px-6 sm:px-10 py-10 min-h-[420px]">
        {loading ? (
          <div className="text-center text-gray-700 py-16 text-sm">Đang tải danh sách đơn vị...</div>
        ) : clubs.length === 0 && lcds.length === 0 ? (
          <div className="text-center text-gray-700 py-16 text-sm">
            Không tìm thấy Câu lạc bộ, Đội, Nhóm hoặc Liên Chi đoàn phù hợp.
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-x-6 lg:gap-x-10 gap-y-10">
            {clubs.map((c) => (
              <Link
                key={`clb-${c.ma_clb}`}
                to={`/clubs/${c.ma_clb}`}
                className="flex flex-col items-center text-center group"
              >
                <div className="w-36 h-36 sm:w-44 sm:h-44 lg:w-52 lg:h-52 rounded-full bg-white shadow-sm flex flex-col items-center justify-center overflow-hidden border border-white group-hover:scale-105 group-hover:shadow-md transition-all duration-200">
                  {c.logo_url ? (
                    <img src={resolveMediaUrl(c.logo_url) || ""} alt={c.ten} className="w-full h-full object-cover" />
                  ) : (
                    <>
                      <span className="text-3xl sm:text-4xl font-black text-ptit-red tracking-tight">
                        {getClubMonogram(c.ten)}
                      </span>
                      <span className="text-[11px] font-semibold text-gray-500 uppercase mt-1.5 px-2 truncate max-w-full">
                        {formatClubCategory(c.loai_hinh)}
                      </span>
                    </>
                  )}
                </div>
                <h3 className="mt-4 text-[15px] sm:text-[17px] font-extrabold text-gray-900 uppercase tracking-tight leading-snug group-hover:text-ptit-red transition">
                  {c.ten}
                </h3>
              </Link>
            ))}

            {lcds.map((cd) => (
              <button
                key={`lcd-${cd.ma_chi_doan}`}
                type="button"
                onClick={() => setSelectedLcd(cd)}
                className="flex flex-col items-center text-center group"
              >
                <div className="w-36 h-36 sm:w-44 sm:h-44 lg:w-52 lg:h-52 rounded-full bg-white shadow-sm flex flex-col items-center justify-center overflow-hidden border border-white group-hover:scale-105 group-hover:shadow-md transition-all duration-200">
                  {cd.logo_url ? (
                    <img src={resolveMediaUrl(cd.logo_url) || ""} alt={cd.ten} className="w-full h-full object-cover" />
                  ) : (
                    <>
                      <span className="text-3xl sm:text-4xl font-black text-ptit-red tracking-tight">
                        {getClubMonogram(cd.ten.replace(/^LCĐ\s+/i, ""))}
                      </span>
                      <span className="text-[11px] font-semibold text-gray-500 uppercase mt-1.5 px-2 truncate max-w-full">
                        Liên Chi đoàn
                      </span>
                    </>
                  )}
                </div>
                <h3 className="mt-4 text-[15px] sm:text-[17px] font-extrabold text-gray-900 uppercase tracking-tight leading-snug group-hover:text-ptit-red transition">
                  {cd.ten}
                </h3>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Modal xem thông tin nhanh Liên Chi đoàn */}
      {selectedLcd && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          onClick={() => setSelectedLcd(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {selectedLcd.logo_url && (
                  <img
                    src={resolveMediaUrl(selectedLcd.logo_url) || ""}
                    alt={selectedLcd.ten}
                    className="w-11 h-11 rounded-full object-cover border border-gray-200 shrink-0"
                  />
                )}
                <h2 className="text-lg font-extrabold text-ptit-red uppercase truncate">{selectedLcd.ten}</h2>
              </div>
              <button type="button" onClick={() => setSelectedLcd(null)} className="text-gray-500 hover:text-ptit-red font-bold shrink-0">
                ✕
              </button>
            </div>
            <div className="space-y-2 text-sm text-gray-700 bg-ptit-surface rounded-xl p-4 border">
              <div>
                <strong>Năm học:</strong> {selectedLcd.nam_hoc}
              </div>
              <div>
                <strong>Bí thư phụ trách:</strong> {selectedLcd.ten_bi_thu || "Chưa phân công"}
              </div>
              {selectedLcd.email_bi_thu && (
                <div>
                  <strong>Email liên hệ:</strong> {selectedLcd.email_bi_thu}
                </div>
              )}
              <div>
                <strong>Quy mô:</strong> {selectedLcd.so_sinh_vien} sinh viên • {selectedLcd.so_su_kien} sự kiện công khai
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedLcd(null)}
                className="px-5 py-2 rounded-full bg-ptit-red text-white text-xs font-bold"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Đề xuất thành lập CLB mới gửi BCH Đoàn Học viện */}
      {proposeOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-ptit-red uppercase">Đề xuất thành lập CLB mới</h2>
              <button type="button" onClick={() => setProposeOpen(false)} className="text-gray-500 hover:text-ptit-red font-bold">
                ✕
              </button>
            </div>
            <p className="text-xs text-gray-600">
              Hồ sơ đề xuất sẽ được gửi lên <strong>BCH Đoàn Học viện</strong> xét duyệt. Nếu được phê duyệt, CLB sẽ được khởi tạo và bạn sẽ trở thành Chủ nhiệm sáng lập.
            </p>
            <form onSubmit={submitProposal} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Tên CLB đề xuất *</label>
                  <input
                    required
                    minLength={3}
                    value={proposeForm.ten}
                    onChange={(e) => setProposeForm({ ...proposeForm, ten: e.target.value })}
                    placeholder="VD: CLB Trí tuệ Nhân tạo PTIT"
                    className="w-full border border-gray-400 rounded-xl px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Lĩnh vực hoạt động</label>
                  <select
                    value={proposeForm.loai_hinh}
                    onChange={(e) => setProposeForm({ ...proposeForm, loai_hinh: e.target.value })}
                    className="w-full border border-gray-400 rounded-xl px-3 py-2 text-sm bg-white"
                  >
                    {Object.entries(CLUB_CATEGORY_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Mô tả tôn chỉ, mục đích</label>
                <textarea
                  rows={2}
                  value={proposeForm.mo_ta}
                  onChange={(e) => setProposeForm({ ...proposeForm, mo_ta: e.target.value })}
                  placeholder="Giới thiệu ngắn về định hướng hoạt động của CLB..."
                  className="w-full border border-gray-400 rounded-xl px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Lý do & Kế hoạch thành lập *</label>
                <textarea
                  rows={3}
                  required
                  minLength={5}
                  value={proposeForm.ly_do}
                  onChange={(e) => setProposeForm({ ...proposeForm, ly_do: e.target.value })}
                  placeholder="Nêu rõ sự cần thiết, số lượng thành viên sáng lập dự kiến..."
                  className="w-full border border-gray-400 rounded-xl px-3 py-2 text-sm"
                />
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <label className="cursor-pointer border border-ptit-red text-ptit-red hover:bg-ptit-pink/40 text-xs font-bold px-3.5 py-1.5 rounded-full">
                  {uploadingProposal ? "Đang tải..." : "Đính kèm Đề án thành lập (PDF/Ảnh)"}
                  <input
                    type="file"
                    accept=".pdf,image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      setUploadingProposal(true);
                      try {
                        const url = await uploadImage(f, "clubs");
                        setProposeForm((p) => ({ ...p, duong_dan_ho_so: url }));
                      } catch (errObj: unknown) {
                        setProposeErr(getErrorMessage(errObj, "Tải hồ sơ thất bại."));
                      } finally {
                        setUploadingProposal(false);
                      }
                    }}
                  />
                </label>
                {proposeForm.duong_dan_ho_so && (
                  <a
                    href={resolveMediaUrl(proposeForm.duong_dan_ho_so) || "#"}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs font-bold text-green-700 hover:underline"
                  >
                    ✓ Đã đính kèm ↗
                  </a>
                )}
              </div>
              {proposeErr && <div className="text-xs text-ptit-red font-semibold">{proposeErr}</div>}
              {proposeMsg && <div className="text-xs text-green-700 font-semibold">✓ {proposeMsg}</div>}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setProposeOpen(false)}
                  className="px-4 py-2 rounded-full border border-gray-400 text-xs font-bold text-gray-700"
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  disabled={proposeBusy || uploadingProposal}
                  className="px-5 py-2 rounded-full bg-ptit-red hover:bg-ptit-redDark text-white text-xs font-bold disabled:opacity-50"
                >
                  {proposeBusy ? "Đang gửi..." : "Gửi hồ sơ lên BCH Đoàn"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
