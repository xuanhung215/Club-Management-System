import { useCallback, useEffect, useMemo, useState } from "react";
import { api, downloadFile, resolveMediaUrl } from "../api";
import { useAuth } from "../auth";
import type {
  ClassScoreSummary,
  EvidenceItem,
  ManageStudentScoreRow,
  TrainingScoreData,
} from "../types";
import { computeRankLabel, DRL_TEMPLATE } from "../utils/drlTemplate";
import { formatStatus, getErrorMessage } from "../utils/labels";

interface ManageListResponse {
  ky_hien_tai: { ma_ky_ren_luyen: number; ten: string; trang_thai: string };
  classes: ClassScoreSummary[];
  students: ManageStudentScoreRow[];
}

export default function AdminTrainingScoresPage() {
  const { user } = useAuth();
  const isDoan = user?.vai_tro === "ADMIN_DOAN";

  const [kyInfo, setKyInfo] = useState<{ ma_ky_ren_luyen: number; ten: string } | null>(null);
  const [classes, setClasses] = useState<ClassScoreSummary[]>([]);
  const [selectedClassId, setSelectedClassId] = useState<number | null>(null);
  const [students, setStudents] = useState<ManageStudentScoreRow[]>([]);
  const [svSearch, setSvSearch] = useState("");
  const [selectedSvId, setSelectedSvId] = useState<number | null>(null);
  const [detail, setDetail] = useState<TrainingScoreData | null>(null);
  const [selectedEvidence, setSelectedEvidence] = useState<EvidenceItem | null>(null);

  const [reviewInputs, setReviewInputs] = useState<Record<number, { score: number; reason: string }>>({});
  const [rejectModal, setRejectModal] = useState<EvidenceItem | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [supplementOpen, setSupplementOpen] = useState(false);
  const [supplementReason, setSupplementReason] = useState("");

  // Modal đề nghị bàn giao Bí thư LCĐ (gửi lên BCH Đoàn Học viện duyệt)
  const [handoverOpen, setHandoverOpen] = useState(false);
  const [handoverCandidates, setHandoverCandidates] = useState<
    { ma_tai_khoan: number; ten_dang_nhap: string; ho_ten: string; mssv: string | null; ma_chi_doan: number | null }[]
  >([]);
  const [handoverClassId, setHandoverClassId] = useState("");
  const [handoverTargetAcc, setHandoverTargetAcc] = useState("");
  const [handoverReason, setHandoverReason] = useState("");

  const [expandedCriteria, setExpandedCriteria] = useState<Record<number, boolean>>({});
  const [loadingList, setLoadingList] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const loadList = useCallback((classId?: number | null) => {
    setLoadingList(true);
    api
      .get<ManageListResponse>("/training-scores/manage", {
        params: classId ? { ma_chi_doan: classId } : {},
      })
      .then((r) => {
        setKyInfo(r.data.ky_hien_tai);
        setClasses(r.data.classes || []);
        setStudents(r.data.students);
        if (classId === undefined && r.data.classes.length > 0) {
          setSelectedClassId(r.data.classes[0].ma_chi_doan);
        }
        setSelectedSvId((prev) => {
          if (prev && r.data.students.some((s) => s.ma_sinh_vien === prev)) return prev;
          return r.data.students[0]?.ma_sinh_vien ?? null;
        });
      })
      .catch((e) => setErr(getErrorMessage(e, "Không tải được danh sách sinh viên.")))
      .finally(() => setLoadingList(false));
  }, []);

  useEffect(() => {
    loadList(selectedClassId);
  }, [selectedClassId, loadList]);

  const loadDetail = useCallback((svId: number) => {
    setLoadingDetail(true);
    setErr("");
    api
      .get<TrainingScoreData>(`/training-scores/manage/${svId}`)
      .then((r) => {
        setDetail(r.data);
        const init: Record<number, { score: number; reason: string }> = {};
        for (const tc of r.data.tieu_chi) {
          init[tc.ma_tieu_chi] = {
            score: tc.diem_duoc_xac_nhan != null ? tc.diem_duoc_xac_nhan : tc.tong_tu_cham,
            reason: tc.ly_do_dieu_chinh || "",
          };
        }
        setReviewInputs(init);
        const evs = r.data.minh_chung || [];
        setSelectedEvidence(evs[0] || null);
      })
      .catch((e) => setErr(getErrorMessage(e, "Không tải được hồ sơ ĐRL sinh viên.")))
      .finally(() => setLoadingDetail(false));
  }, []);

  useEffect(() => {
    if (selectedSvId) loadDetail(selectedSvId);
    else setDetail(null);
  }, [selectedSvId, loadDetail]);

  const liveTotal = useMemo(() => {
    if (!detail) return 0;
    const sum = detail.tieu_chi.reduce((acc, tc) => {
      const val = reviewInputs[tc.ma_tieu_chi]?.score ?? tc.tong_tu_cham;
      return acc + Math.min(tc.diem_toi_da, Math.max(0, Number(val) || 0));
    }, 0);
    return Math.min(100, Math.round(sum * 100) / 100);
  }, [detail, reviewInputs]);

  const activeClass = useMemo(
    () => classes.find((c) => c.ma_chi_doan === selectedClassId) || classes[0] || null,
    [classes, selectedClassId]
  );

  const runReviewAction = async (
    action: "SAVE" | "LCD_APPROVE" | "REQUEST_SUPPLEMENT" | "DOAN_FINALIZE",
    feedback?: string
  ) => {
    if (!detail || !selectedSvId) return;
    if (action === "DOAN_FINALIZE") {
      const ok = window.confirm(
        `Xác nhận CHỐT CHÍNH THỨC điểm rèn luyện cho ${detail.sinh_vien.ho_ten} (${detail.sinh_vien.mssv}) với tổng điểm ${liveTotal} (${computeRankLabel(liveTotal)})?`
      );
      if (!ok) return;
    }
    setBusy(true);
    setMsg("");
    setErr("");
    try {
      const items = detail.tieu_chi.map((tc) => ({
        ma_tieu_chi: tc.ma_tieu_chi,
        diem_duoc_xac_nhan: reviewInputs[tc.ma_tieu_chi]?.score ?? tc.tong_tu_cham,
        ly_do_dieu_chinh: reviewInputs[tc.ma_tieu_chi]?.reason || null,
      }));
      const res = await api.put<TrainingScoreData>(`/training-scores/manage/${selectedSvId}/review`, {
        ma_ky_ren_luyen: detail.ky_hien_tai.ma_ky_ren_luyen,
        items,
        action,
        ly_do_phan_hoi: feedback || null,
      });
      setDetail(res.data);
      setSupplementOpen(false);
      setSupplementReason("");
      if (action === "LCD_APPROVE") {
        setMsg(`Đã xác nhận ĐRL cấp Chi đoàn cho ${detail.sinh_vien.ho_ten} (${res.data.tong_diem}đ).`);
      } else if (action === "REQUEST_SUPPLEMENT") {
        setMsg(`Đã gửi yêu cầu bổ sung tới ${detail.sinh_vien.ho_ten}.`);
      } else if (action === "DOAN_FINALIZE") {
        setMsg(`Đã chốt chính thức ĐRL cho ${detail.sinh_vien.ho_ten} (${res.data.tong_diem}đ — ${res.data.xep_loai})!`);
      } else {
        setMsg("Đã lưu điều chỉnh điểm rèn luyện.");
      }
      loadList(selectedClassId);
    } catch (e: unknown) {
      setErr(getErrorMessage(e, "Lưu thẩm định thất bại."));
    } finally {
      setBusy(false);
    }
  };

  const submitClassToDoan = async (cls: ClassScoreSummary) => {
    if (
      !window.confirm(
        `Chuyển toàn bộ danh sách ĐRL lớp ${cls.ten} (${cls.lcd_approved_count}/${cls.total_students} SV) lên Ban Chấp hành Đoàn Học viện xét duyệt và chốt?`
      )
    ) {
      return;
    }
    setBusy(true);
    setMsg("");
    setErr("");
    try {
      const res = await api.post<{ message: string }>(
        `/training-scores/manage/classes/${cls.ma_chi_doan}/submit-to-doan`
      );
      setMsg(res.data.message);
      loadList(selectedClassId);
      if (selectedSvId) loadDetail(selectedSvId);
    } catch (e: unknown) {
      setErr(getErrorMessage(e, "Không thể chuyển danh sách lớp lên Đoàn Học viện."));
    } finally {
      setBusy(false);
    }
  };

  const finalizeWholeClass = async (cls: ClassScoreSummary) => {
    if (
      !window.confirm(
        `Xác nhận CHỐT CHÍNH THỨC điểm rèn luyện cho toàn bộ lớp ${cls.ten} (${cls.cho_doan_count} sinh viên chờ duyệt)?`
      )
    ) {
      return;
    }
    setBusy(true);
    setMsg("");
    setErr("");
    try {
      const res = await api.post<{ message: string }>(
        `/training-scores/manage/classes/${cls.ma_chi_doan}/finalize-class`
      );
      setMsg(res.data.message);
      loadList(selectedClassId);
      if (selectedSvId) loadDetail(selectedSvId);
    } catch (e: unknown) {
      setErr(getErrorMessage(e, "Chốt điểm cả lớp thất bại."));
    } finally {
      setBusy(false);
    }
  };

  const reviewEvidence = async (mc: EvidenceItem, action: "APPROVE" | "REJECT", reason?: string) => {
    setBusy(true);
    setMsg("");
    setErr("");
    try {
      const res = await api.post<{ message: string }>(`/evidences/${mc.ma_minh_chung}/review`, {
        action,
        ly_do_tu_choi: reason || null,
      });
      setMsg(res.data.message);
      setRejectModal(null);
      setRejectReason("");
      if (selectedSvId) loadDetail(selectedSvId);
      loadList(selectedClassId);
    } catch (e: unknown) {
      setErr(getErrorMessage(e, "Duyệt minh chứng thất bại."));
    } finally {
      setBusy(false);
    }
  };

  const isLocked = isDoan
    ? detail?.trang_thai === "DA_CHOT"
    : ["LCD_DA_DUYET", "CHO_DOAN_DUYET", "DA_CHOT"].includes(detail?.trang_thai || "");
  const evidences = detail?.minh_chung || [];

  const openLcdHandover = () => {
    setHandoverClassId(String(selectedClassId ?? classes[0]?.ma_chi_doan ?? ""));
    setHandoverTargetAcc("");
    setHandoverReason("");
    setHandoverOpen(true);
    if (handoverCandidates.length === 0) {
      api
        .get<{
          candidates: { ma_tai_khoan: number; ten_dang_nhap: string; ho_ten: string; mssv: string | null; ma_chi_doan: number | null }[];
        }>("/role-requests/options")
        .then((r) => setHandoverCandidates(r.data.candidates.filter((c) => c.ma_tai_khoan !== user?.ma_tai_khoan)))
        .catch(() => {});
    }
  };

  const submitLcdHandover = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!handoverClassId || !handoverTargetAcc || handoverReason.trim().length < 3) {
      setErr("Vui lòng chọn Chi đoàn, người nhận và nhập lý do bàn giao.");
      return;
    }
    setBusy(true);
    setMsg("");
    setErr("");
    try {
      const res = await api.post<{ message: string }>("/role-requests", {
        loai_don_vi: "CHI_DOAN",
        ma_don_vi: Number(handoverClassId),
        ma_tai_khoan_nhan: Number(handoverTargetAcc),
        ly_do: handoverReason.trim(),
      });
      setMsg(res.data.message);
      setHandoverOpen(false);
    } catch (error: unknown) {
      setErr(getErrorMessage(error, "Gửi đề nghị bàn giao Bí thư LCĐ thất bại."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-ptit-red uppercase">
            {isDoan
              ? "Xét duyệt & Chốt ĐRL Toàn trường (Theo Liên Chi đoàn)"
              : "Thẩm định ĐRL & Minh chứng (Liên Chi đoàn)"}
          </h1>
          <p className="text-sm text-gray-600 mt-0.5">
            {kyInfo ? `Kỳ đang mở: ${kyInfo.ten} • ` : ""}
            {isDoan
              ? "Tiếp nhận danh sách sinh viên của từng Liên Chi đoàn (LCĐ) chuyển lên để thẩm định và chốt chính thức."
              : "Duyệt hết toàn bộ sinh viên thuộc Liên Chi đoàn mình phụ trách rồi bấm chuyển danh sách lên BCH Đoàn Học viện."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!isDoan && classes.length > 0 && (
            <button
              type="button"
              onClick={openLcdHandover}
              className="border-2 border-ptit-red text-ptit-red hover:bg-ptit-pink/50 text-xs sm:text-sm font-bold px-4 py-2 rounded-full transition"
            >
              Đề nghị bàn giao Bí thư LCĐ
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              void downloadFile("/exports/training-scores", "tong_hop_drl.csv", {
                ma_ky_ren_luyen: kyInfo?.ma_ky_ren_luyen,
                ma_chi_doan: selectedClassId ?? undefined,
              }).catch((e) => setErr(getErrorMessage(e, "Xuất báo cáo ĐRL thất bại.")));
            }}
            className="border-2 border-green-700 text-green-800 hover:bg-green-50 text-xs sm:text-sm font-bold px-4 py-2 rounded-full transition"
          >
            ⬇ Xuất Excel ĐRL {activeClass ? `(${activeClass.ten})` : ""}
          </button>
        </div>
      </div>

      {/* Khối chọn Lớp / Chi đoàn + tiến độ duyệt cả lớp */}
      <div className="bg-white border border-gray-300 rounded-2xl p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-extrabold uppercase text-gray-600">
            1. Chọn Liên Chi đoàn ({classes.length})
          </div>
          {activeClass && !isDoan && (
            <button
              type="button"
              disabled={busy || !activeClass.ready_to_submit}
              onClick={() => submitClassToDoan(activeClass)}
              className="bg-ptit-red hover:bg-ptit-redDark text-white text-xs sm:text-sm font-bold px-5 py-2 rounded-full shadow-xs transition disabled:opacity-45 disabled:cursor-not-allowed"
            >
              Chuyển {activeClass.ten} lên Đoàn Học viện ({activeClass.lcd_approved_count}/{activeClass.total_students})
            </button>
          )}
          {activeClass && isDoan && activeClass.ready_to_finalize && (
            <button
              type="button"
              disabled={busy}
              onClick={() => finalizeWholeClass(activeClass)}
              className="bg-ptit-red hover:bg-ptit-redDark text-white text-xs sm:text-sm font-bold px-5 py-2 rounded-full shadow-xs transition disabled:opacity-50"
            >
              ✓ Chốt chính thức {activeClass.ten} ({activeClass.cho_doan_count} SV)
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-2.5">
          {classes.map((cls) => {
            const active = cls.ma_chi_doan === (selectedClassId ?? classes[0]?.ma_chi_doan);
            return (
              <button
                key={cls.ma_chi_doan}
                type="button"
                onClick={() => setSelectedClassId(cls.ma_chi_doan)}
                className={`rounded-xl px-4 py-2.5 text-left border-2 transition min-w-[200px] ${
                  active
                    ? "bg-ptit-red text-white border-ptit-red shadow-sm"
                    : "bg-white text-gray-900 border-ptit-salmon hover:bg-ptit-pink/40"
                }`}
              >
                <div className="font-extrabold text-sm">{cls.ten}</div>
                <div className={`text-[11px] mt-0.5 ${active ? "text-white/90" : "text-gray-600"}`}>
                  Sĩ số: {cls.total_students} • LCĐ duyệt: {cls.lcd_approved_count} • Chờ Đoàn: {cls.cho_doan_count} • Chốt: {cls.finalized_count}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Thanh chọn & tìm kiếm sinh viên thuộc LCĐ đang chọn */}
      <div className="bg-white border border-gray-300 rounded-2xl p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
          <div className="text-xs font-extrabold uppercase text-gray-600">
            2. Sinh viên thuộc {activeClass?.ten || "Liên Chi đoàn"} ({students.length})
          </div>
          <input
            value={svSearch}
            onChange={(e) => setSvSearch(e.target.value)}
            placeholder="Tìm nhanh theo MSSV hoặc họ tên..."
            className="border border-gray-400 rounded-xl px-3 py-1.5 text-xs w-64 focus:outline-none focus:border-ptit-red"
          />
        </div>
        {loadingList ? (
          <div className="text-sm text-gray-500">Đang tải danh sách sinh viên...</div>
        ) : students.length === 0 ? (
          <div className="text-sm text-gray-500">Chưa có sinh viên nào trong Liên Chi đoàn này.</div>
        ) : (
          <div className="flex gap-2.5 overflow-x-auto pb-1">
            {students
              .filter((s) => {
                const kw = svSearch.trim().toLowerCase();
                if (!kw) return true;
                return `${s.mssv} ${s.ho_ten}`.toLowerCase().includes(kw);
              })
              .map((s) => {
              const active = s.ma_sinh_vien === selectedSvId;
              return (
                <button
                  key={s.ma_sinh_vien}
                  type="button"
                  onClick={() => setSelectedSvId(s.ma_sinh_vien)}
                  className={`shrink-0 rounded-xl px-4 py-2.5 text-left border-2 transition min-w-[220px] ${
                    active
                      ? "bg-ptit-red text-white border-ptit-red shadow-sm"
                      : "bg-white text-gray-900 border-ptit-salmon hover:bg-ptit-pink/40"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-extrabold text-sm">{s.ho_ten}</span>
                    {s.so_minh_chung_cho_duyet > 0 && (
                      <span className="bg-[#FDE047] text-gray-900 text-[10px] font-extrabold px-2 py-0.5 rounded-full">
                        {s.so_minh_chung_cho_duyet} MC
                      </span>
                    )}
                  </div>
                  <div className={`text-xs mt-0.5 ${active ? "text-white/90" : "text-gray-500"}`}>
                    {s.mssv} • {s.tong_diem}đ • {formatStatus(s.trang_thai)}
                  </div>
                </button>
              );
            })}
          </div>
        )}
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

      {/* Split-Screen: Nửa trái Phiếu ĐRL — Nửa phải Preview Minh chứng */}
      {loadingDetail ? (
        <div className="py-12 text-center text-sm text-gray-500">Đang tải hồ sơ sinh viên...</div>
      ) : (
        detail && (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            {/* NỬA TRÁI (7/12): Phiếu ĐRL 5 tiêu chí */}
            <section className="xl:col-span-7 bg-white border-2 border-ptit-salmon rounded-2xl p-5 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3">
                <div>
                  <h2 className="text-base sm:text-lg font-extrabold text-ptit-red uppercase">
                    Phiếu ĐRL — {detail.sinh_vien.ho_ten} ({detail.sinh_vien.mssv})
                  </h2>
                  <div className="text-xs text-gray-600 mt-0.5">
                    Lớp/Chi đoàn: {detail.sinh_vien.ten_chi_doan || "-"} • Trạng thái:{" "}
                    <strong>{formatStatus(detail.trang_thai)}</strong>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xl font-black text-ptit-red">
                    {liveTotal} / 100{" "}
                    <span className="text-xs font-bold text-gray-700">({computeRankLabel(liveTotal)})</span>
                  </div>
                </div>
              </div>

              <div className="space-y-3.5">
                {detail.tieu_chi.map((tc) => {
                  const cur = reviewInputs[tc.ma_tieu_chi] || { score: tc.tong_tu_cham, reason: "" };
                  const isReduced = cur.score < tc.tong_tu_cham;
                  const tpl = DRL_TEMPLATE.find((t) => t.thu_tu === tc.thu_tu);

                  return (
                    <div key={tc.ma_tieu_chi} className="bg-ptit-surface border border-gray-300 rounded-xl p-4 space-y-2.5">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex-1 min-w-[200px]">
                          <div className="font-extrabold text-sm text-gray-900">
                            Tiêu chí {tc.thu_tu}: {tc.ten}
                          </div>
                          <div className="text-xs text-gray-600 mt-0.5">
                            Tối đa: <strong>{tc.diem_toi_da}đ</strong> • SV tự chấm:{" "}
                            <strong className="text-ptit-red">{tc.tong_tu_cham}đ</strong>
                            {tc.diem_su_kien > 0 && ` (gồm +${tc.diem_su_kien}đ từ QR sự kiện)`}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <label className="text-xs font-bold text-gray-700">Điểm duyệt:</label>
                          <input
                            type="number"
                            disabled={isLocked}
                            min={0}
                            max={tc.diem_toi_da}
                            step={1}
                            value={cur.score}
                            onChange={(e) =>
                              setReviewInputs((p) => ({
                                ...p,
                                [tc.ma_tieu_chi]: { ...cur, score: Number(e.target.value) },
                              }))
                            }
                            className="w-20 text-right border-2 border-gray-400 rounded-lg px-2 py-1 text-sm font-extrabold focus:outline-none focus:border-ptit-red disabled:bg-gray-100"
                          />
                        </div>
                      </div>

                      {tc.su_kien_cong_diem && tc.su_kien_cong_diem.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 text-[11px]">
                          {tc.su_kien_cong_diem.map((sk) => (
                            <span
                              key={sk.ma_hoat_dong}
                              className="bg-green-50 border border-green-400 text-green-900 rounded-md px-2.5 py-0.5 font-semibold"
                            >
                              ✓ Sự kiện đã chốt: +{sk.diem}đ — {sk.ten}
                            </span>
                          ))}
                        </div>
                      )}

                      {tpl && tpl.items.length > 0 && (() => {
                        const mainCount = tpl.items.filter((i) => !i.isDeduction).length;
                        const deductCount = tpl.items.length - mainCount;
                        return (
                        <div className="border border-gray-200 rounded-lg bg-white overflow-hidden">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedCriteria((prev) => ({
                                ...prev,
                                [tc.ma_tieu_chi]: !prev[tc.ma_tieu_chi],
                              }))
                            }
                            className="w-full px-3 py-2 flex items-center justify-between text-xs font-bold text-gray-800 hover:bg-ptit-pink/25 transition"
                          >
                            <span>
                              Chi tiết các mục con theo Mẫu 01-PL2 ({mainCount} mục{deductCount > 0 ? ` + ${deductCount} mục trừ điểm` : ""})
                            </span>
                            <span className="text-ptit-red text-[11px] font-extrabold">
                              {expandedCriteria[tc.ma_tieu_chi] ? "Thu gọn ▲" : "Xem chi tiết ▼"}
                            </span>
                          </button>

                          {expandedCriteria[tc.ma_tieu_chi] && (
                            <div className="border-t border-gray-200 divide-y divide-gray-100 text-xs">
                              {tpl.items.map((item) => {
                                const rawVal = tc.chi_tiet_muc?.[item.code];
                                const val = typeof rawVal === "number" ? rawVal : Number(rawVal ?? 0);
                                const cleanLabel = item.isDeduction
                                  ? item.label.replace(/^Trừ điểm:\s*/i, "")
                                  : item.label;
                                return (
                                  <div
                                    key={item.code}
                                    className={`px-3 py-2 flex items-start justify-between gap-3 hover:bg-gray-50 ${
                                      item.isDeduction ? "bg-ptit-pink/15" : ""
                                    }`}
                                  >
                                    <div className="flex-1 min-w-0">
                                      <div className="text-gray-900">
                                        {item.isDeduction ? (
                                          <span className="inline-block text-[10px] font-extrabold uppercase bg-ptit-pink text-ptit-red border border-ptit-salmon rounded px-1.5 py-0.5 mr-1.5">
                                            Trừ điểm
                                          </span>
                                        ) : (
                                          <span className="font-bold text-ptit-red mr-1.5">{item.code}</span>
                                        )}
                                        <span>{cleanLabel}</span>
                                      </div>
                                      {item.note && (
                                        <div className="text-[11px] text-gray-500 mt-0.5">{item.note}</div>
                                      )}
                                    </div>
                                    <div className="text-right shrink-0 whitespace-nowrap">
                                      <span
                                        className={`inline-block font-extrabold px-2 py-0.5 rounded-md border ${
                                          val > 0
                                            ? "bg-green-50 border-green-300 text-green-800"
                                            : val < 0
                                              ? "bg-ptit-pink/60 border-ptit-salmon text-ptit-red"
                                              : "bg-gray-100 border-gray-300 text-gray-600"
                                        }`}
                                      >
                                        {val}đ
                                      </span>
                                      <div className="text-[10px] text-gray-500 mt-0.5">
                                        {item.isDeduction ? `Trừ tối đa ${Math.abs(item.min)}đ` : `Tối đa ${item.max}đ`}
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                        );
                      })()}

                      <div>
                        <input
                          disabled={isLocked}
                          value={cur.reason}
                          onChange={(e) =>
                            setReviewInputs((p) => ({
                              ...p,
                              [tc.ma_tieu_chi]: { ...cur, reason: e.target.value },
                            }))
                          }
                          placeholder={
                            isReduced
                              ? "Bắt buộc nhập lý do giảm điểm..."
                              : "Ghi chú / lý do điều chỉnh (nếu có)..."
                          }
                          className={`w-full rounded-lg px-3 py-1.5 text-xs focus:outline-none disabled:bg-gray-100 ${
                            isReduced && !cur.reason.trim()
                              ? "border-2 border-ptit-red bg-ptit-pink/30 placeholder:text-ptit-red"
                              : "border border-gray-300 bg-white focus:border-ptit-red"
                          }`}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {isLocked ? (
                <div className="rounded-xl bg-green-50 border border-green-300 text-green-900 px-4 py-2.5 text-xs sm:text-sm font-bold">
                  {detail.trang_thai === "DA_CHOT"
                    ? "✓ Phiếu điểm đã được BCH Đoàn Học viện chốt chính thức và khóa."
                    : detail.trang_thai === "CHO_DOAN_DUYET"
                    ? "✓ Phiếu điểm đã được chuyển lên BCH Đoàn Học viện xét duyệt."
                    : "✓ Phiếu điểm đã được xác nhận cấp Liên Chi đoàn — Chờ chuyển cả LCĐ lên Đoàn Học viện."}
                </div>
              ) : (
                <div className="flex flex-wrap justify-end gap-2.5 pt-2 border-t">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setSupplementOpen(true);
                      setSupplementReason("");
                    }}
                    className="border-2 border-amber-500 text-amber-800 hover:bg-amber-50 font-bold text-xs sm:text-sm px-4 py-2 rounded-full transition"
                  >
                    Yêu cầu bổ sung
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => runReviewAction("SAVE")}
                    className="border-2 border-gray-700 text-gray-900 hover:bg-gray-100 font-bold text-xs sm:text-sm px-4 py-2 rounded-full transition"
                  >
                    Lưu điều chỉnh
                  </button>
                  {!isDoan ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => runReviewAction("LCD_APPROVE")}
                      className="bg-green-600 hover:bg-green-700 text-white font-bold text-xs sm:text-sm px-5 py-2 rounded-full shadow-sm transition"
                    >
                      ✓ Xác nhận cấp Liên Chi đoàn
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => runReviewAction("DOAN_FINALIZE")}
                      className="bg-ptit-red hover:bg-ptit-redDark text-white font-bold text-xs sm:text-sm px-6 py-2 rounded-full shadow-sm transition"
                    >
                      Chốt chính thức SV này
                    </button>
                  )}
                </div>
              )}
            </section>

            {/* NỬA PHẢI (5/12): Minh chứng & Preview Ảnh / PDF */}
            <aside className="xl:col-span-5 bg-white border-2 border-ptit-salmon rounded-2xl p-5 shadow-sm space-y-4">
              <h2 className="text-base font-extrabold text-ptit-red uppercase border-b pb-2.5">
                Minh chứng đính kèm ({evidences.length})
              </h2>

              {evidences.length === 0 ? (
                <div className="py-10 text-center text-sm text-gray-500">
                  Sinh viên chưa nộp tệp minh chứng nào trong kỳ này.
                </div>
              ) : (
                <>
                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                    {evidences.map((mc) => {
                      const active = selectedEvidence?.ma_minh_chung === mc.ma_minh_chung;
                      return (
                        <button
                          key={mc.ma_minh_chung}
                          type="button"
                          onClick={() => setSelectedEvidence(mc)}
                          className={`w-full text-left rounded-xl p-3 border transition ${
                            active
                              ? "bg-ptit-pink/50 border-ptit-red"
                              : "bg-ptit-surface border-gray-200 hover:border-ptit-salmon"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-xs text-gray-900 truncate">
                              {mc.ten_tap_tin || "Minh chứng"}
                            </span>
                            <span
                              className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full shrink-0 ${
                                mc.trang_thai === "DA_DUYET"
                                  ? "bg-[#A3F06D] text-gray-900"
                                  : mc.trang_thai === "TU_CHOI"
                                  ? "bg-ptit-pink text-ptit-red"
                                  : "bg-[#FDE047] text-gray-900"
                              }`}
                            >
                              {mc.trang_thai === "DA_DUYET" ? "Đã duyệt" : formatStatus(mc.trang_thai)}
                            </span>
                          </div>
                          <div className="text-[11px] text-ptit-red font-semibold mt-0.5 truncate">
                            {mc.ten_tieu_chi || "Chung"}
                          </div>
                          {mc.mo_ta && <div className="text-[11px] text-gray-600 line-clamp-1">{mc.mo_ta}</div>}
                        </button>
                      );
                    })}
                  </div>

                  {selectedEvidence && (
                    <div className="border-t pt-3 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-xs font-bold text-gray-800 truncate">
                          Xem trước: {selectedEvidence.ten_tap_tin}
                        </div>
                        <a
                          href={resolveMediaUrl(selectedEvidence.duong_dan_tap_tin) || "#"}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs font-bold text-ptit-red hover:underline shrink-0"
                        >
                          Mở tab mới ↗
                        </a>
                      </div>

                      <div className="bg-gray-100 rounded-xl border overflow-hidden flex items-center justify-center min-h-[260px]">
                        {selectedEvidence.duong_dan_tap_tin.toLowerCase().endsWith(".pdf") ? (
                          <iframe
                            title={selectedEvidence.ten_tap_tin || "PDF Preview"}
                            src={resolveMediaUrl(selectedEvidence.duong_dan_tap_tin) || ""}
                            className="w-full h-[360px] bg-white"
                          />
                        ) : (
                          <img
                            src={resolveMediaUrl(selectedEvidence.duong_dan_tap_tin) || ""}
                            alt={selectedEvidence.ten_tap_tin || "Minh chứng"}
                            className="max-w-full max-h-[360px] object-contain"
                          />
                        )}
                      </div>

                      {selectedEvidence.ly_do_tu_choi && (
                        <div className="text-xs text-ptit-red bg-ptit-pink/40 rounded-lg px-3 py-2">
                          <strong>Lý do từ chối:</strong> {selectedEvidence.ly_do_tu_choi}
                        </div>
                      )}

                      {selectedEvidence.trang_thai === "CHO_DUYET" ? (
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => reviewEvidence(selectedEvidence, "APPROVE")}
                            className="bg-green-600 hover:bg-green-700 text-white text-xs font-bold px-4 py-2 rounded-full transition"
                          >
                            ✓ Duyệt minh chứng
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              setRejectModal(selectedEvidence);
                              setRejectReason("");
                            }}
                            className="bg-ptit-red hover:bg-ptit-redDark text-white text-xs font-bold px-4 py-2 rounded-full transition"
                          >
                            ✕ Từ chối
                          </button>
                        </div>
                      ) : (
                        <div
                          className={`text-xs font-bold px-3.5 py-2 rounded-xl text-center ${
                            selectedEvidence.trang_thai === "DA_DUYET"
                              ? "bg-green-50 border border-green-300 text-green-800"
                              : "bg-ptit-pink/50 border border-ptit-salmon text-ptit-red"
                          }`}
                        >
                          {selectedEvidence.trang_thai === "DA_DUYET"
                            ? "✓ Minh chứng này đã được phê duyệt"
                            : "✕ Minh chứng này đã bị từ chối"}
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </aside>
          </div>
        )
      )}

      {/* Modal yêu cầu bổ sung ĐRL */}
      {supplementOpen && detail && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6 space-y-4">
            <h3 className="text-lg font-extrabold text-ptit-red uppercase">Yêu cầu sinh viên bổ sung</h3>
            <p className="text-sm text-gray-700">
              Sinh viên: <strong>{detail.sinh_vien.ho_ten}</strong> ({detail.sinh_vien.mssv})
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runReviewAction("REQUEST_SUPPLEMENT", supplementReason.trim());
              }}
              className="space-y-3"
            >
              <textarea
                rows={3}
                required
                value={supplementReason}
                onChange={(e) => setSupplementReason(e.target.value)}
                placeholder="Nhập lý do / nội dung cần sinh viên bổ sung..."
                className="w-full border border-gray-400 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:border-ptit-red"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSupplementOpen(false)}
                  className="px-4 py-2 rounded-full border border-gray-400 text-sm font-semibold text-gray-700"
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2 rounded-full bg-amber-500 hover:bg-amber-600 text-white text-sm font-bold"
                >
                  Gửi yêu cầu bổ sung
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal nhập lý do từ chối minh chứng */}
      {rejectModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6 space-y-4">
            <h3 className="text-lg font-extrabold text-ptit-red uppercase">Từ chối minh chứng</h3>
            <p className="text-sm text-gray-700">
              Tệp: <strong>{rejectModal.ten_tap_tin}</strong>
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void reviewEvidence(rejectModal, "REJECT", rejectReason.trim());
              }}
              className="space-y-3"
            >
              <textarea
                rows={3}
                required
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Nhập lý do từ chối minh chứng (bắt buộc)..."
                className="w-full border border-gray-400 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:border-ptit-red"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRejectModal(null)}
                  className="px-4 py-2 rounded-full border border-gray-400 text-sm font-semibold text-gray-700"
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2 rounded-full bg-ptit-red hover:bg-ptit-redDark text-white text-sm font-bold"
                >
                  Xác nhận từ chối
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal đề nghị bàn giao Bí thư Chi đoàn lên BCH Đoàn Học viện */}
      {handoverOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6 space-y-4">
            <h2 className="text-lg font-extrabold text-ptit-red uppercase">
              Đề nghị bàn giao Bí thư Chi đoàn
            </h2>
            <p className="text-xs text-gray-600 leading-relaxed">
              Đề nghị sẽ được gửi lên <strong>BCH Đoàn Học viện</strong> xét duyệt. Khi được duyệt, hệ thống tự động nâng quyền người mới và thu hồi quyền Bí thư cũ nếu không còn phụ trách Liên Chi đoàn nào.
            </p>
            <form onSubmit={submitLcdHandover} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Liên Chi đoàn bàn giao</label>
                <select
                  required
                  value={handoverClassId}
                  onChange={(e) => {
                    setHandoverClassId(e.target.value);
                    setHandoverTargetAcc("");
                  }}
                  className="w-full border border-gray-400 rounded-xl px-3 py-2 text-sm bg-white"
                >
                  {classes.map((c) => (
                    <option key={c.ma_chi_doan} value={c.ma_chi_doan}>
                      {c.ten}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Tài khoản Bí thư mới (chỉ SV thuộc LCĐ này)
                </label>
                <select
                  required
                  value={handoverTargetAcc}
                  onChange={(e) => setHandoverTargetAcc(e.target.value)}
                  className="w-full border border-gray-400 rounded-xl px-3 py-2 text-sm bg-white"
                >
                  <option value="">-- Chọn tài khoản sinh viên thuộc LCĐ --</option>
                  {handoverCandidates
                    .filter((c) => c.ma_chi_doan === Number(handoverClassId))
                    .map((c) => (
                      <option key={c.ma_tai_khoan} value={c.ma_tai_khoan}>
                        {c.ho_ten} {c.mssv ? `(${c.mssv})` : `(@${c.ten_dang_nhap})`}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Lý do bàn giao *</label>
                <textarea
                  rows={3}
                  required
                  value={handoverReason}
                  onChange={(e) => setHandoverReason(e.target.value)}
                  placeholder="VD: Bàn giao nhiệm kỳ mới 2026 - 2027..."
                  className="w-full border border-gray-400 rounded-xl px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setHandoverOpen(false)}
                  className="px-4 py-2 rounded-full border border-gray-400 text-xs font-bold text-gray-700"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2 rounded-full bg-ptit-red hover:bg-ptit-redDark text-white text-xs font-bold disabled:opacity-50"
                >
                  {busy ? "Đang gửi..." : "Gửi đề nghị lên Đoàn"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
