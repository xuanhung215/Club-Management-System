import { useCallback, useEffect, useState } from "react";
import { api, resolveMediaUrl } from "../api";
import { formatStatus, getErrorMessage, ROLE_LABELS } from "../utils/labels";

type Tab = "dashboard" | "terms" | "accounts" | "units" | "audit";

interface DashboardData {
  ky_hien_tai?: string | null;
  kpi: {
    total_clubs: number;
    total_students: number;
    total_events: number;
    total_checkins: number;
    pending_events: number;
    pending_evidences: number;
  };
  rank_distribution: Record<string, number>;
}

interface TermItem {
  ma_ky_ren_luyen: number;
  ten: string;
  nam_hoc: string;
  hoc_ky: string;
  trang_thai: string;
  tong_diem_toi_da: number;
  tieu_chi: { ma_tieu_chi: number; thu_tu: number; ten: string; diem_toi_da: number; mo_ta?: string | null }[];
}

interface AccountRow {
  ma_tai_khoan: number;
  ten_dang_nhap: string;
  vai_tro: string;
  trang_thai: string;
  ho_ten?: string | null;
  mssv?: string | null;
  email?: string | null;
  ma_clb?: number | null;
  ten_clb?: string | null;
  ma_chi_doan?: number | null;
  ten_chi_doan?: string | null;
  chi_doan_phu_trach: string[];
}

interface UnitsData {
  clubs: { ma_clb: number; ten: string; loai_hinh?: string | null; slogan?: string | null; trang_thai: string }[];
  chi_doans: { ma_chi_doan: number; ten: string; nam_hoc: string; ma_bi_thu?: number | null; ten_bi_thu?: string | null; trang_thai: string }[];
}

interface UnitRequestRow {
  ma_yeu_cau: number;
  loai_yeu_cau: string;
  loai_don_vi: string;
  ten_don_vi: string;
  loai_hinh?: string | null;
  mo_ta?: string | null;
  ly_do: string;
  duong_dan_ho_so?: string | null;
  nguoi_gui: string;
  trang_thai: string;
  ly_do_tu_choi?: string | null;
  thoi_diem_gui: string;
}

interface AuditRow {
  ma_log: number;
  nguoi_thuc_hien: string;
  hanh_dong: string;
  doi_tuong: string;
  ma_doi_tuong?: string | null;
  chi_tiet?: string | null;
  thoi_diem: string;
}

const DEFAULT_5_CRITERIA = [
  { thu_tu: 1, ten: "Đánh giá về ý thức tham gia học tập", diem_toi_da: 20 },
  { thu_tu: 2, ten: "Đánh giá về ý thức chấp hành nội quy", diem_toi_da: 25 },
  { thu_tu: 3, ten: "Đánh giá về ý thức tham gia phong trào", diem_toi_da: 20 },
  { thu_tu: 4, ten: "Đánh giá về ý thức công dân", diem_toi_da: 25 },
  { thu_tu: 5, ten: "Đánh giá về ý thức và kết quả tham gia Câu lạc bộ", diem_toi_da: 10 },
];

export default function AdminSystemPage() {
  const [tab, setTab] = useState<Tab>("dashboard");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  // Dashboard
  const [dash, setDash] = useState<DashboardData | null>(null);
  // Terms
  const [terms, setTerms] = useState<TermItem[]>([]);
  const [newTerm, setNewTerm] = useState({
    ten: "",
    nam_hoc: "2026-2027",
    hoc_ky: "HK2",
    trang_thai: "MO",
    tieu_chi: DEFAULT_5_CRITERIA,
  });
  // Accounts
  const [accounts, setAccounts] = useState<AccountRow[]>([]);
  const [accSearch, setAccSearch] = useState("");
  const [editAcc, setEditAcc] = useState<AccountRow | null>(null);
  const [editAccEmail, setEditAccEmail] = useState("");
  const [editAccPw, setEditAccPw] = useState("");
  const [newAcc, setNewAcc] = useState({
    ten_dang_nhap: "",
    password: "",
    vai_tro: "SINH_VIEN",
    ho_ten: "",
    mssv: "",
    email: "",
    ma_chi_doan: "",
    ma_clb: "",
  });
  // Units (hiển thị, tìm kiếm & duyệt hồ sơ thành lập/giải thể)
  const [units, setUnits] = useState<UnitsData>({ clubs: [], chi_doans: [] });
  const [unitRequests, setUnitRequests] = useState<UnitRequestRow[]>([]);
  const [clubSearch, setClubSearch] = useState("");
  const [lcdSearch, setLcdSearch] = useState("");
  // Audit logs
  const [logs, setLogs] = useState<AuditRow[]>([]);
  const [logSearch, setLogSearch] = useState("");

  const loadDashboard = useCallback(() => {
    api.get<DashboardData>("/admin/dashboard").then((r) => setDash(r.data)).catch(() => {});
  }, []);
  const loadTerms = useCallback(() => {
    api.get<TermItem[]>("/admin/terms").then((r) => setTerms(r.data)).catch(() => {});
  }, []);
  const loadAccounts = useCallback((kw = "") => {
    api.get<AccountRow[]>("/admin/accounts", { params: kw ? { q: kw } : {} }).then((r) => setAccounts(r.data)).catch(() => {});
  }, []);
  const loadUnits = useCallback(() => {
    api.get<UnitsData>("/admin/units").then((r) => setUnits(r.data)).catch(() => {});
    api.get<UnitRequestRow[]>("/unit-requests/manage").then((r) => setUnitRequests(r.data)).catch(() => {});
  }, []);
  const loadLogs = useCallback((kw = "") => {
    api.get<AuditRow[]>("/admin/audit-logs", { params: kw ? { q: kw } : {} }).then((r) => setLogs(r.data)).catch(() => {});
  }, []);

  useEffect(() => {
    loadDashboard();
    loadUnits();
  }, [loadDashboard, loadUnits]);

  useEffect(() => {
    setMsg("");
    setErr("");
    if (tab === "dashboard") loadDashboard();
    if (tab === "terms") loadTerms();
    if (tab === "accounts") loadAccounts(accSearch);
    if (tab === "units") {
      loadUnits();
      loadAccounts();
    }
    if (tab === "audit") loadLogs(logSearch);
  }, [tab, accSearch, logSearch, loadDashboard, loadTerms, loadAccounts, loadUnits, loadLogs]);

  const newTermSum = newTerm.tieu_chi.reduce((s, c) => s + (Number(c.diem_toi_da) || 0), 0);

  const handleCreateTerm = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg("");
    setErr("");
    setBusy(true);
    try {
      const res = await api.post<{ message: string }>("/admin/terms", newTerm);
      setMsg(res.data.message);
      setNewTerm({ ten: "", nam_hoc: "2026-2027", hoc_ky: "HK2", trang_thai: "MO", tieu_chi: DEFAULT_5_CRITERIA });
      loadTerms();
    } catch (e: unknown) {
      setErr(getErrorMessage(e, "Tạo kỳ rèn luyện thất bại."));
    } finally {
      setBusy(false);
    }
  };

  const toggleTermStatus = async (t: TermItem) => {
    setBusy(true);
    setMsg("");
    setErr("");
    try {
      const next = t.trang_thai === "MO" ? "DONG" : "MO";
      const res = await api.put<{ message: string }>(`/admin/terms/${t.ma_ky_ren_luyen}`, { trang_thai: next });
      setMsg(res.data.message);
      loadTerms();
    } catch (e: unknown) {
      setErr(getErrorMessage(e, "Cập nhật kỳ thất bại."));
    } finally {
      setBusy(false);
    }
  };

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg("");
    setErr("");
    try {
      const res = await api.post<{ message: string }>("/admin/accounts", {
        ten_dang_nhap: newAcc.ten_dang_nhap.trim(),
        password: newAcc.password,
        vai_tro: newAcc.vai_tro,
        ho_ten: newAcc.ho_ten.trim() || null,
        mssv: newAcc.mssv.trim() || null,
        email: newAcc.email.trim() || null,
        ma_chi_doan: newAcc.ma_chi_doan ? Number(newAcc.ma_chi_doan) : null,
        ma_clb: newAcc.ma_clb ? Number(newAcc.ma_clb) : null,
      });
      setMsg(res.data.message);
      setNewAcc({ ten_dang_nhap: "", password: "", vai_tro: "SINH_VIEN", ho_ten: "", mssv: "", email: "", ma_chi_doan: "", ma_clb: "" });
      loadAccounts(accSearch);
    } catch (e: unknown) {
      setErr(getErrorMessage(e, "Tạo tài khoản thất bại."));
    } finally {
      setBusy(false);
    }
  };

  const toggleLockAccount = async (a: AccountRow) => {
    setBusy(true);
    setMsg("");
    setErr("");
    try {
      const next = a.trang_thai === "HOAT_DONG" ? "KHOA" : "HOAT_DONG";
      const res = await api.put<{ message: string }>(`/admin/accounts/${a.ma_tai_khoan}`, { trang_thai: next });
      setMsg(res.data.message);
      loadAccounts(accSearch);
    } catch (e: unknown) {
      setErr(getErrorMessage(e, "Cập nhật trạng thái tài khoản thất bại."));
    } finally {
      setBusy(false);
    }
  };

  const changeAccountRole = async (a: AccountRow, role: string) => {
    setBusy(true);
    setMsg("");
    setErr("");
    try {
      const res = await api.put<{ message: string }>(`/admin/accounts/${a.ma_tai_khoan}`, { vai_tro: role });
      setMsg(res.data.message);
      loadAccounts(accSearch);
    } catch (e: unknown) {
      setErr(getErrorMessage(e, "Đổi vai trò thất bại."));
    } finally {
      setBusy(false);
    }
  };

  const changeAccountLcd = async (a: AccountRow, maChiDoanStr: string) => {
    setBusy(true);
    setMsg("");
    setErr("");
    try {
      const res = await api.put<{ message: string }>(`/admin/accounts/${a.ma_tai_khoan}`, {
        ma_chi_doan: maChiDoanStr ? Number(maChiDoanStr) : 0,
      });
      setMsg(res.data.message);
      loadAccounts(accSearch);
    } catch (e: unknown) {
      setErr(getErrorMessage(e, "Cập nhật Liên Chi đoàn thất bại."));
    } finally {
      setBusy(false);
    }
  };

  const submitEditAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editAcc) return;
    if (editAccPw && editAccPw.length < 6) {
      setErr("Mật khẩu mới tối thiểu 6 ký tự.");
      return;
    }
    setBusy(true);
    setMsg("");
    setErr("");
    try {
      const payload: Record<string, string> = { email: editAccEmail.trim() };
      if (editAccPw.trim()) payload.new_password = editAccPw.trim();
      const res = await api.put<{ message: string }>(`/admin/accounts/${editAcc.ma_tai_khoan}`, payload);
      setMsg(res.data.message);
      setEditAcc(null);
      setEditAccEmail("");
      setEditAccPw("");
      loadAccounts(accSearch);
    } catch (error: unknown) {
      setErr(getErrorMessage(error, "Cập nhật Email / Mật khẩu thất bại."));
    } finally {
      setBusy(false);
    }
  };

  const reviewUnitRequest = async (req: UnitRequestRow, action: "APPROVE" | "REJECT") => {
    let reason = "";
    if (action === "REJECT") {
      const inp = window.prompt(`Nhập lý do từ chối hồ sơ "${req.ten_don_vi}":`);
      if (!inp || !inp.trim()) return;
      reason = inp.trim();
    } else if (!window.confirm(`Phê duyệt hồ sơ ${req.loai_yeu_cau} cho "${req.ten_don_vi}"?`)) {
      return;
    }
    setBusy(true);
    setMsg("");
    setErr("");
    try {
      const res = await api.post<{ message: string }>(`/unit-requests/${req.ma_yeu_cau}/review`, {
        action,
        ly_do_tu_choi: reason || null,
      });
      setMsg(res.data.message);
      loadUnits();
    } catch (e: unknown) {
      setErr(getErrorMessage(e, "Xử lý hồ sơ đơn vị thất bại."));
    } finally {
      setBusy(false);
    }
  };

  const changeUnitStatus = async (loaiDonVi: "CLB" | "CHI_DOAN", maDonVi: number, tenDonVi: string, newStatus: string) => {
    const reason = window.prompt(`Nhập lý do chuyển "${tenDonVi}" sang trạng thái ${formatStatus(newStatus)}:`);
    if (!reason || reason.trim().length < 3) return;
    setBusy(true);
    setMsg("");
    setErr("");
    try {
      const res = await api.put<{ message: string }>("/unit-requests/direct-status", {
        loai_don_vi: loaiDonVi,
        ma_don_vi: maDonVi,
        trang_thai: newStatus,
        ly_do: reason.trim(),
      });
      setMsg(res.data.message);
      loadUnits();
    } catch (e: unknown) {
      setErr(getErrorMessage(e, "Cập nhật trạng thái đơn vị thất bại."));
    } finally {
      setBusy(false);
    }
  };

  const tabs: { key: Tab; label: string }[] = [
    { key: "dashboard", label: "Dashboard Toàn trường" },
    { key: "terms", label: "Kỳ & Khung ĐRL (100đ)" },
    { key: "accounts", label: "Tài khoản & Phân quyền" },
    { key: "units", label: "CLB & Liên Chi đoàn" },
    { key: "audit", label: "Nhật ký Hệ thống" },
  ];

  const filteredClubs = units.clubs.filter((c) => {
    const kw = clubSearch.trim().toLowerCase();
    if (!kw) return true;
    return `${c.ten} ${c.loai_hinh || ""}`.toLowerCase().includes(kw);
  });

  const filteredLcds = units.chi_doans.filter((cd) => {
    const kw = lcdSearch.trim().toLowerCase();
    if (!kw) return true;
    return `${cd.ten} ${cd.nam_hoc} ${cd.ten_bi_thu || ""}`.toLowerCase().includes(kw);
  });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold text-ptit-red uppercase">
          Quản trị Hệ thống — BCH Đoàn Học viện
        </h1>
        <p className="text-sm text-gray-600 mt-0.5">
          Thống kê toàn trường, cấu hình kỳ & khung điểm rèn luyện 100 điểm, quản lý tài khoản, đơn vị và nhật ký kiểm toán.
        </p>
      </div>

      {/* Thanh Tab đỏ PTIT */}
      <div className="bg-ptit-red rounded-xl p-2 flex items-center gap-2 overflow-x-auto shadow-sm">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`px-4 py-1.5 rounded-lg text-xs sm:text-sm font-bold whitespace-nowrap transition ${
              tab === t.key ? "bg-white text-gray-900 shadow-xs" : "text-white/95 hover:text-white"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {err && (
        <div className="bg-ptit-pink/60 border border-ptit-salmon text-ptit-red rounded-xl px-4 py-3 text-sm font-medium">
          {err}
        </div>
      )}
      {msg && (
        <div className="bg-green-50 border border-green-300 text-green-800 rounded-xl px-4 py-3 text-sm font-medium">
          {msg}
        </div>
      )}

      {/* TAB 1: DASHBOARD TOÀN TRƯỜNG */}
      {tab === "dashboard" && dash && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
            <StatCard label="CLB hoạt động" value={dash.kpi.total_clubs} />
            <StatCard label="Tổng Sinh viên" value={dash.kpi.total_students} />
            <StatCard label="Tổng Sự kiện" value={dash.kpi.total_events} />
            <StatCard label="Lượt điểm danh QR" value={dash.kpi.total_checkins} />
            <StatCard label="SK chờ duyệt" value={dash.kpi.pending_events} highlight />
            <StatCard label="Minh chứng chờ" value={dash.kpi.pending_evidences} highlight />
          </div>

          <div className="bg-white border-2 border-ptit-salmon rounded-2xl p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h2 className="text-base font-extrabold text-ptit-red uppercase">
                Phân bố xếp loại Điểm rèn luyện — {dash.ky_hien_tai || "Kỳ hiện tại"}
              </h2>
            </div>
            <div className="space-y-3">
              {Object.entries(dash.rank_distribution).map(([rank, count]) => {
                const maxVal = Math.max(1, ...Object.values(dash.rank_distribution));
                const pct = Math.round((count / maxVal) * 100);
                return (
                  <div key={rank} className="flex items-center gap-3">
                    <div className="w-24 text-xs sm:text-sm font-bold text-gray-800 shrink-0">{rank}</div>
                    <div className="flex-1 h-6 bg-ptit-gray rounded-full overflow-hidden">
                      <div
                        className="h-full bg-ptit-red rounded-full transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="w-12 text-right text-sm font-extrabold text-gray-900">{count} SV</div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: KỲ & KHUNG ĐRL (TỔNG BẮT BUỘC = 100Đ) */}
      {tab === "terms" && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <div className="xl:col-span-6 space-y-4">
            <h2 className="text-base font-extrabold text-gray-900 uppercase">Các kỳ rèn luyện hiện có</h2>
            {terms.map((t) => (
              <div key={t.ma_ky_ren_luyen} className="bg-white border border-gray-300 rounded-2xl p-5 shadow-sm space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="font-extrabold text-gray-900">{t.ten}</div>
                    <div className="text-xs text-gray-500">
                      Năm học: {t.nam_hoc} • {t.hoc_ky} • Tổng khung: <strong>{t.tong_diem_toi_da}đ</strong>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => toggleTermStatus(t)}
                    className={`text-xs font-bold px-3.5 py-1.5 rounded-full border ${
                      t.trang_thai === "MO"
                        ? "bg-[#A3F06D] border-gray-800 text-gray-900"
                        : "bg-gray-200 border-gray-500 text-gray-800"
                    }`}
                  >
                    {t.trang_thai === "MO" ? "Đang mở (Nhấn để đóng)" : "Đã đóng (Nhấn để mở)"}
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                  {t.tieu_chi.map((c) => (
                    <div key={c.ma_tieu_chi} className="bg-ptit-surface rounded-lg px-3 py-1.5 flex justify-between">
                      <span className="truncate pr-2">TC{c.thu_tu}: {c.ten}</span>
                      <strong className="text-ptit-red shrink-0">{c.diem_toi_da}đ</strong>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* Form tạo kỳ mới + kiểm tra tổng = 100 điểm live */}
          <form onSubmit={handleCreateTerm} className="xl:col-span-6 bg-white border-2 border-ptit-salmon rounded-2xl p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-extrabold text-ptit-red uppercase">Tạo Kỳ & Khung ĐRL mới</h2>
              <span
                className={`text-xs font-extrabold px-3 py-1 rounded-full ${
                  newTermSum === 100 ? "bg-[#A3F06D] text-gray-900" : "bg-ptit-pink text-ptit-red"
                }`}
              >
                Tổng: {newTermSum} / 100 điểm
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                required
                value={newTerm.ten}
                onChange={(e) => setNewTerm({ ...newTerm, ten: e.target.value })}
                placeholder="VD: Học kỳ II (2026 - 2027)"
                className="sm:col-span-2 border border-gray-400 rounded-xl px-3.5 py-2 text-sm"
              />
              <input
                required
                value={newTerm.nam_hoc}
                onChange={(e) => setNewTerm({ ...newTerm, nam_hoc: e.target.value })}
                placeholder="2026-2027"
                className="border border-gray-400 rounded-xl px-3.5 py-2 text-sm"
              />
            </div>

            <div className="space-y-2">
              <div className="text-xs font-bold text-gray-700">Cấu hình 5 tiêu chí (bắt buộc tổng = 100 điểm):</div>
              {newTerm.tieu_chi.map((c, idx) => (
                <div key={c.thu_tu} className="flex items-center gap-2">
                  <span className="text-xs font-extrabold text-ptit-red w-8">TC{c.thu_tu}</span>
                  <input
                    required
                    value={c.ten}
                    onChange={(e) => {
                      const next = [...newTerm.tieu_chi];
                      next[idx] = { ...c, ten: e.target.value };
                      setNewTerm({ ...newTerm, tieu_chi: next });
                    }}
                    className="flex-1 border border-gray-400 rounded-lg px-3 py-1.5 text-xs"
                  />
                  <input
                    type="number"
                    min={1}
                    max={100}
                    required
                    value={c.diem_toi_da}
                    onChange={(e) => {
                      const next = [...newTerm.tieu_chi];
                      next[idx] = { ...c, diem_toi_da: Number(e.target.value) };
                      setNewTerm({ ...newTerm, tieu_chi: next });
                    }}
                    className="w-20 text-right border border-gray-400 rounded-lg px-2 py-1.5 text-xs font-bold"
                  />
                </div>
              ))}
            </div>

            <button
              type="submit"
              disabled={busy || newTermSum !== 100}
              className="w-full bg-ptit-red hover:bg-ptit-redDark text-white font-bold py-2.5 rounded-full text-sm transition disabled:opacity-45 disabled:cursor-not-allowed"
            >
              {newTermSum !== 100 ? "Tổng điểm các tiêu chí phải đúng 100 điểm" : "Tạo Kỳ rèn luyện"}
            </button>
          </form>
        </div>
      )}

      {/* TAB 3: TÀI KHOẢN & PHÂN QUYỀN */}
      {tab === "accounts" && (
        <div className="space-y-5">
          <form onSubmit={handleCreateAccount} className="bg-white border border-gray-300 rounded-2xl p-5 shadow-sm space-y-3">
            <h2 className="text-sm font-extrabold text-ptit-red uppercase">+ Tạo tài khoản mới</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <input
                required
                value={newAcc.ten_dang_nhap}
                onChange={(e) => setNewAcc({ ...newAcc, ten_dang_nhap: e.target.value })}
                placeholder="Tên đăng nhập *"
                className="border border-gray-400 rounded-xl px-3 py-2 text-xs"
              />
              <input
                required
                type="password"
                value={newAcc.password}
                onChange={(e) => setNewAcc({ ...newAcc, password: e.target.value })}
                placeholder="Mật khẩu (≥6 ký tự) *"
                className="border border-gray-400 rounded-xl px-3 py-2 text-xs"
              />
              <select
                value={newAcc.vai_tro}
                onChange={(e) => setNewAcc({ ...newAcc, vai_tro: e.target.value })}
                className="border border-gray-400 rounded-xl px-3 py-2 text-xs bg-white font-semibold"
              >
                {Object.entries(ROLE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
              <input
                value={newAcc.ho_ten}
                onChange={(e) => setNewAcc({ ...newAcc, ho_ten: e.target.value })}
                placeholder="Họ và tên (nếu là SV/BCN)"
                className="border border-gray-400 rounded-xl px-3 py-2 text-xs"
              />
              <input
                value={newAcc.mssv}
                onChange={(e) => setNewAcc({ ...newAcc, mssv: e.target.value })}
                placeholder="Nhập mã số sinh viên (MSSV)"
                className="border border-gray-400 rounded-xl px-3 py-2 text-xs"
              />
              <input
                type="email"
                value={newAcc.email}
                onChange={(e) => setNewAcc({ ...newAcc, email: e.target.value })}
                placeholder="Email (VD: ...@gmail.com)"
                className="border border-gray-400 rounded-xl px-3 py-2 text-xs"
              />
              <select
                value={newAcc.ma_chi_doan}
                onChange={(e) => setNewAcc({ ...newAcc, ma_chi_doan: e.target.value })}
                className="border border-gray-400 rounded-xl px-3 py-2 text-xs bg-white"
              >
                <option value="">-- Liên Chi đoàn (LCĐ) --</option>
                {units.chi_doans.map((cd) => (
                  <option key={cd.ma_chi_doan} value={cd.ma_chi_doan}>
                    {cd.ten}
                  </option>
                ))}
              </select>
              <select
                value={newAcc.ma_clb}
                onChange={(e) => setNewAcc({ ...newAcc, ma_clb: e.target.value })}
                className="border border-gray-400 rounded-xl px-3 py-2 text-xs bg-white"
              >
                <option value="">-- CLB (nếu là BCN CLB) --</option>
                {units.clubs.map((c) => (
                  <option key={c.ma_clb} value={c.ma_clb}>
                    {c.ten}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={busy}
                className="bg-ptit-red hover:bg-ptit-redDark text-white font-bold rounded-xl py-2 text-xs transition"
              >
                Tạo tài khoản
              </button>
            </div>
          </form>

          <div className="bg-white border border-gray-300 rounded-2xl overflow-hidden shadow-sm">
            <div className="p-4 border-b flex items-center justify-between gap-3">
              <div className="font-extrabold text-sm text-gray-900">Danh sách tài khoản ({accounts.length})</div>
              <input
                value={accSearch}
                onChange={(e) => setAccSearch(e.target.value)}
                placeholder="Tìm theo tên đăng nhập, MSSV, họ tên..."
                className="border border-gray-400 rounded-xl px-3.5 py-1.5 text-xs w-64"
              />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs sm:text-sm text-left">
                <thead className="bg-ptit-pink text-gray-900 font-extrabold uppercase text-xs">
                  <tr>
                    <th className="py-3 px-4">Tài khoản / SV</th>
                    <th className="py-3 px-4">Vai trò</th>
                    <th className="py-3 px-4">Đơn vị gắn kết</th>
                    <th className="py-3 px-4">Trạng thái</th>
                    <th className="py-3 px-4 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {accounts.map((a) => (
                    <tr key={a.ma_tai_khoan} className="hover:bg-ptit-surface/70">
                      <td className="py-3 px-4">
                        <div className="font-bold text-gray-900">{a.ten_dang_nhap}</div>
                        {a.ho_ten && (
                          <div className="text-xs text-gray-500">
                            {a.ho_ten} {a.mssv ? `(${a.mssv})` : ""}
                          </div>
                        )}
                        {a.email && <div className="text-[11px] text-gray-500">{a.email}</div>}
                      </td>
                      <td className="py-3 px-4">
                        <select
                          value={a.vai_tro}
                          disabled={busy}
                          onChange={(e) => changeAccountRole(a, e.target.value)}
                          className="border border-gray-400 rounded-lg px-2 py-1 text-xs bg-white font-semibold"
                        >
                          {Object.entries(ROLE_LABELS).map(([k, v]) => (
                            <option key={k} value={k}>
                              {v}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 px-4 text-xs text-gray-700 space-y-1">
                        {a.ten_clb && <div className="font-semibold text-ptit-red">{a.ten_clb}</div>}
                        {a.chi_doan_phu_trach.length > 0 && (
                          <div className="font-semibold text-gray-900">Phụ trách: {a.chi_doan_phu_trach.join(", ")}</div>
                        )}
                        {a.mssv && (
                          <select
                            value={a.ma_chi_doan ?? ""}
                            disabled={busy}
                            onChange={(e) => changeAccountLcd(a, e.target.value)}
                            className="border border-gray-300 rounded-lg px-2 py-1 text-xs bg-white"
                          >
                            <option value="">-- Chưa gắn LCĐ --</option>
                            {units.chi_doans.map((cd) => (
                              <option key={cd.ma_chi_doan} value={cd.ma_chi_doan}>
                                {cd.ten}
                              </option>
                            ))}
                          </select>
                        )}
                        {!a.ten_clb && a.chi_doan_phu_trach.length === 0 && !a.mssv && <span>-</span>}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                            a.trang_thai === "HOAT_DONG" ? "bg-[#A3F06D] text-gray-900" : "bg-ptit-pink text-ptit-red"
                          }`}
                        >
                          {formatStatus(a.trang_thai)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              setEditAcc(a);
                              setEditAccEmail(a.email || "");
                              setEditAccPw("");
                            }}
                            className="border border-gray-500 text-gray-700 hover:border-ptit-red hover:text-ptit-red text-xs font-bold px-2.5 py-1 rounded-lg"
                          >
                            Email / MK
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => toggleLockAccount(a)}
                            className="border border-ptit-red text-ptit-red hover:bg-ptit-pink/40 text-xs font-bold px-3 py-1 rounded-lg"
                          >
                            {a.trang_thai === "HOAT_DONG" ? "Khóa" : "Mở khóa"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: DANH MỤC CLB & LIÊN CHI ĐOÀN + DUYỆT THÀNH LẬP / GIẢI THỂ */}
      {tab === "units" && (
        <div className="space-y-6">
          {/* Hồ sơ Thành lập / Tạm dừng / Giải thể chờ BCH Đoàn duyệt */}
          <div className="bg-white border-2 border-ptit-salmon rounded-2xl p-5 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-extrabold text-ptit-red uppercase">
                Hồ sơ Thành lập / Tạm dừng / Giải thể đơn vị ({unitRequests.filter((u) => u.trang_thai === "CHO_DUYET").length} chờ duyệt)
              </h2>
            </div>
            {unitRequests.length === 0 ? (
              <div className="text-xs text-gray-500">Chưa có hồ sơ thành lập / tạm dừng / giải thể nào.</div>
            ) : (
              <div className="divide-y divide-gray-200">
                {unitRequests.map((ur) => {
                  const fileUrl = resolveMediaUrl(ur.duong_dan_ho_so);
                  const typeLabel: Record<string, string> = {
                    THANH_LAP_CLB: "Thành lập CLB mới",
                    TAM_DUNG: "Tạm dừng hoạt động",
                    MO_LAI: "Mở lại hoạt động",
                    GIAI_THE: "Giải thể đơn vị",
                  };
                  return (
                    <div key={ur.ma_yeu_cau} className="py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                      <div className="space-y-1 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="bg-ptit-pink text-ptit-redDark font-extrabold px-2.5 py-0.5 rounded-full">
                            {typeLabel[ur.loai_yeu_cau] || ur.loai_yeu_cau}
                          </span>
                          <span className="font-extrabold text-sm text-gray-900">{ur.ten_don_vi}</span>
                          <span className="text-gray-500">• Người gửi: <strong>{ur.nguoi_gui}</strong></span>
                          <span
                            className={`font-bold px-2.5 py-0.5 rounded-full ${
                              ur.trang_thai === "DA_DUYET"
                                ? "bg-[#A3F06D] text-gray-900"
                                : ur.trang_thai === "TU_CHOI"
                                ? "bg-red-100 text-red-700"
                                : "bg-[#FDE047] text-gray-900"
                            }`}
                          >
                            {ur.trang_thai === "DA_DUYET" ? "Đã duyệt" : formatStatus(ur.trang_thai)}
                          </span>
                        </div>
                        <div className="text-gray-700">Lý do: {ur.ly_do}</div>
                        {ur.ly_do_tu_choi && <div className="text-ptit-red font-semibold">Từ chối: {ur.ly_do_tu_choi}</div>}
                        {fileUrl && (
                          <a href={fileUrl} target="_blank" rel="noreferrer" className="text-ptit-red font-bold hover:underline inline-block">
                            Xem hồ sơ đính kèm ↗
                          </a>
                        )}
                      </div>
                      {ur.trang_thai === "CHO_DUYET" && (
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => reviewUnitRequest(ur, "APPROVE")}
                            className="bg-green-600 hover:bg-green-700 text-white text-xs font-bold px-3.5 py-1.5 rounded-full"
                          >
                            ✓ Phê duyệt
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => reviewUnitRequest(ur, "REJECT")}
                            className="border border-ptit-red text-ptit-red hover:bg-ptit-pink/40 text-xs font-bold px-3.5 py-1.5 rounded-full"
                          >
                            Từ chối
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Câu lạc bộ */}
          <div className="bg-white border border-gray-300 rounded-2xl p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-extrabold text-ptit-red uppercase">
                Danh mục Câu lạc bộ ({filteredClubs.length}/{units.clubs.length})
              </h2>
              <input
                value={clubSearch}
                onChange={(e) => setClubSearch(e.target.value)}
                placeholder="Tìm kiếm CLB..."
                className="border border-gray-400 rounded-xl px-3 py-1.5 text-xs w-48 focus:outline-none focus:border-ptit-red"
              />
            </div>
            <div className="divide-y divide-gray-200">
              {filteredClubs.length === 0 ? (
                <div className="py-6 text-center text-xs text-gray-500">Không tìm thấy Câu lạc bộ phù hợp.</div>
              ) : (
                filteredClubs.map((c) => (
                  <div key={c.ma_clb} className="py-2.5 flex items-center justify-between gap-2 text-sm">
                    <div>
                      <div className="font-bold text-gray-900">{c.ten}</div>
                      <div className="text-xs text-gray-500">{c.loai_hinh}</div>
                    </div>
                    <select
                      value={c.trang_thai}
                      disabled={busy}
                      onChange={(e) => changeUnitStatus("CLB", c.ma_clb, c.ten, e.target.value)}
                      className="text-xs font-bold px-2.5 py-1 rounded-lg border border-gray-400 bg-white"
                    >
                      <option value="HOAT_DONG">Đang hoạt động</option>
                      <option value="TAM_DUNG">Tạm dừng</option>
                      <option value="GIAI_THE">Đã giải thể</option>
                    </select>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Liên Chi đoàn (LCĐ) */}
          <div className="bg-white border border-gray-300 rounded-2xl p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-extrabold text-ptit-red uppercase">
                Danh mục Liên Chi đoàn ({filteredLcds.length}/{units.chi_doans.length})
              </h2>
              <input
                value={lcdSearch}
                onChange={(e) => setLcdSearch(e.target.value)}
                placeholder="Tìm kiếm LCĐ, bí thư..."
                className="border border-gray-400 rounded-xl px-3 py-1.5 text-xs w-48 focus:outline-none focus:border-ptit-red"
              />
            </div>
            <div className="divide-y divide-gray-200">
              {filteredLcds.length === 0 ? (
                <div className="py-6 text-center text-xs text-gray-500">Không tìm thấy Liên Chi đoàn phù hợp.</div>
              ) : (
                filteredLcds.map((cd) => (
                  <div key={cd.ma_chi_doan} className="py-2.5 flex items-center justify-between gap-2 text-sm">
                    <div>
                      <div className="font-bold text-gray-900">{cd.ten}</div>
                      <div className="text-xs text-gray-500">
                        Năm học: {cd.nam_hoc} • Bí thư: <strong>{cd.ten_bi_thu || "Chưa phân công"}</strong>
                      </div>
                    </div>
                    <select
                      value={cd.trang_thai}
                      disabled={busy}
                      onChange={(e) => changeUnitStatus("CHI_DOAN", cd.ma_chi_doan, cd.ten, e.target.value)}
                      className="text-xs font-bold px-2.5 py-1 rounded-lg border border-gray-400 bg-white"
                    >
                      <option value="HOAT_DONG">Đang hoạt động</option>
                      <option value="TAM_DUNG">Tạm dừng</option>
                      <option value="GIAI_THE">Đã giải thể</option>
                    </select>
                  </div>
                ))
              )}
            </div>
          </div>
          </div>
        </div>
      )}

      {/* TAB 5: NHẬT KÝ HỆ THỐNG */}
      {tab === "audit" && (
        <div className="bg-white border border-gray-300 rounded-2xl overflow-hidden shadow-sm">
          <div className="p-4 border-b flex items-center justify-between gap-3">
            <div className="font-extrabold text-sm text-gray-900">Nhật ký thao tác quản trị ({logs.length})</div>
            <input
              value={logSearch}
              onChange={(e) => setLogSearch(e.target.value)}
              placeholder="Lọc theo hành động, đối tượng, chi tiết..."
              className="border border-gray-400 rounded-xl px-3.5 py-1.5 text-xs w-64"
            />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-ptit-pink text-gray-900 font-extrabold uppercase">
                <tr>
                  <th className="py-2.5 px-4">Thời điểm</th>
                  <th className="py-2.5 px-4">Người thực hiện</th>
                  <th className="py-2.5 px-4">Hành động</th>
                  <th className="py-2.5 px-4">Đối tượng</th>
                  <th className="py-2.5 px-4">Chi tiết</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {logs.map((l) => (
                  <tr key={l.ma_log} className="hover:bg-ptit-surface/70">
                    <td className="py-2.5 px-4 whitespace-nowrap text-gray-500">
                      {new Date(l.thoi_diem).toLocaleString("vi-VN")}
                    </td>
                    <td className="py-2.5 px-4 font-bold text-gray-900">{l.nguoi_thuc_hien}</td>
                    <td className="py-2.5 px-4 font-extrabold text-ptit-red">{l.hanh_dong}</td>
                    <td className="py-2.5 px-4 text-gray-700">
                      {l.doi_tuong} {l.ma_doi_tuong ? `#${l.ma_doi_tuong}` : ""}
                    </td>
                    <td className="py-2.5 px-4 text-gray-700">{l.chi_tiet || "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal cập nhật Email / Đặt lại mật khẩu cho tài khoản */}
      {editAcc && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <h2 className="text-lg font-extrabold text-ptit-red uppercase">Sửa Email & Đặt lại mật khẩu</h2>
            <p className="text-xs text-gray-600">
              Tài khoản: <strong>{editAcc.ten_dang_nhap}</strong>
              {editAcc.ho_ten ? ` — ${editAcc.ho_ten}` : ""}
            </p>
            <form onSubmit={submitEditAccount} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Email tài khoản (nhận OTP)</label>
                <input
                  type="email"
                  value={editAccEmail}
                  onChange={(e) => setEditAccEmail(e.target.value)}
                  placeholder="VD: example@gmail.com"
                  className="w-full border border-gray-400 rounded-xl px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Đặt lại mật khẩu mới (bỏ trống nếu không đổi)
                </label>
                <input
                  type="password"
                  minLength={6}
                  value={editAccPw}
                  onChange={(e) => setEditAccPw(e.target.value)}
                  placeholder="Nhập mật khẩu mới ≥6 ký tự..."
                  className="w-full border border-gray-400 rounded-xl px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditAcc(null)}
                  className="px-4 py-2 rounded-full border border-gray-400 text-xs font-bold text-gray-700"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2 rounded-full bg-ptit-red hover:bg-ptit-redDark text-white text-xs font-bold disabled:opacity-50"
                >
                  {busy ? "Đang lưu..." : "Lưu thay đổi"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function StatCard({ label, value, highlight }: { label: string; value: number; highlight?: boolean }) {
  return (
    <div
      className={`rounded-2xl p-4 border-2 shadow-xs ${
        highlight ? "border-ptit-salmon bg-ptit-pink/40 text-ptit-redDark" : "border-ptit-red bg-white text-ptit-red"
      }`}
    >
      <div className="text-[11px] font-bold uppercase tracking-wide opacity-85">{label}</div>
      <div className="text-3xl font-black mt-1">{value}</div>
    </div>
  );
}
