import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "../api";
import type { TrainingScoreData } from "../types";
import { computeRankLabel, DRL_TEMPLATE } from "../utils/drlTemplate";
import { formatStatus, getErrorMessage } from "../utils/labels";

export default function TrainingScorePage() {
  const [data, setData] = useState<TrainingScoreData | null>(null);
  const [selectedKy, setSelectedKy] = useState<number | undefined>(undefined);
  const [activeStep, setActiveStep] = useState(1);

  const [subScores, setSubScores] = useState<Record<number, Record<string, number>>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const load = useCallback((kyId?: number) => {
    setLoading(true);
    setErr("");
    api
      .get<TrainingScoreData>("/training-scores/me", {
        params: kyId ? { ma_ky_ren_luyen: kyId } : {},
      })
      .then((r) => {
        setData(r.data);
        const init: Record<number, Record<string, number>> = {};
        for (const tc of r.data.tieu_chi) {
          const tpl = DRL_TEMPLATE.find((t) => t.thu_tu === tc.thu_tu);
          const sub: Record<string, number> = {};
          if (tpl) {
            for (const item of tpl.items) {
              sub[item.code] = tc.chi_tiet_muc?.[item.code] ?? 0;
            }
          }
          init[tc.ma_tieu_chi] = sub;
        }
        setSubScores(init);
      })
      .catch((e) => setErr(getErrorMessage(e, "Không tải được bảng điểm rèn luyện.")))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load(selectedKy);
  }, [selectedKy, load]);

  const setSubValue = (maTieuChi: number, code: string, rawVal: number, min: number, max: number) => {
    const clamped = Math.min(max, Math.max(min, Number.isNaN(rawVal) ? 0 : rawVal));
    setSubScores((prev) => ({
      ...prev,
      [maTieuChi]: {
        ...(prev[maTieuChi] || {}),
        [code]: clamped,
      },
    }));
  };

  const criterionTotals = useMemo(() => {
    const res: Record<number, { selfOnly: number; withEvents: number }> = {};
    if (!data) return res;
    for (const tc of data.tieu_chi) {
      const sub = subScores[tc.ma_tieu_chi] || {};
      const sumSub = Object.values(sub).reduce((acc, v) => acc + (Number(v) || 0), 0);
      const selfOnly = Math.min(tc.diem_toi_da, Math.max(0, Math.round(sumSub * 100) / 100));
      const withEvents = Math.min(tc.diem_toi_da, Math.max(0, Math.round((selfOnly + tc.diem_su_kien) * 100) / 100));
      res[tc.ma_tieu_chi] = { selfOnly, withEvents };
    }
    return res;
  }, [data, subScores]);

  const liveTotal = useMemo(() => {
    if (!data) return 0;
    const sum = data.tieu_chi.reduce((acc, tc) => {
      if (tc.diem_duoc_xac_nhan != null) return acc + tc.diem_duoc_xac_nhan;
      return acc + (criterionTotals[tc.ma_tieu_chi]?.withEvents ?? 0);
    }, 0);
    return Math.min(100, Math.round(sum * 100) / 100);
  }, [data, criterionTotals]);

  const liveRank = computeRankLabel(liveTotal);

  const saveScores = async (submit: boolean) => {
    if (!data) return;
    setSaving(true);
    setMsg("");
    setErr("");
    try {
      const items = data.tieu_chi.map((tc) => ({
        ma_tieu_chi: tc.ma_tieu_chi,
        diem_tu_danh_gia: criterionTotals[tc.ma_tieu_chi]?.selfOnly ?? 0,
        chi_tiet_muc: subScores[tc.ma_tieu_chi] || {},
      }));
      const res = await api.put<TrainingScoreData>("/training-scores/me", {
        ma_ky_ren_luyen: data.ky_hien_tai.ma_ky_ren_luyen,
        items,
        submit,
      });
      setData(res.data);
      setMsg(
        submit
          ? "Đã nộp phiếu đánh giá điểm rèn luyện thành công!"
          : "Đã lưu nháp điểm rèn luyện."
      );
    } catch (e: unknown) {
      setErr(getErrorMessage(e, "Lưu điểm rèn luyện thất bại."));
    } finally {
      setSaving(false);
    }
  };

  const handlePrintPdf = () => {
    if (!data) return;
    const w = window.open("", "_blank", "width=900,height=720");
    if (!w) return;
    const rowsHtml = data.tieu_chi
      .map((tc) => {
        const tpl = DRL_TEMPLATE.find((t) => t.thu_tu === tc.thu_tu);
        const sub = subScores[tc.ma_tieu_chi] || {};
        const subHtml = (tpl?.items || [])
          .map(
            (it) =>
              `<tr>
                <td style="padding:5px 8px;border:1px solid #333;">${it.code} ${it.label}</td>
                <td style="padding:5px 8px;border:1px solid #333;text-align:center;">${it.isDeduction ? it.min : it.max}đ</td>
                <td style="padding:5px 8px;border:1px solid #333;text-align:center;">${sub[it.code] ?? 0}</td>
              </tr>`
          )
          .join("");
        const tcSelf = criterionTotals[tc.ma_tieu_chi]?.withEvents ?? 0;
        const tcApproved = tc.diem_duoc_xac_nhan != null ? tc.diem_duoc_xac_nhan : "—";
        return `
          <tr style="background:#f3f4f6;font-weight:bold;">
            <td style="padding:6px 8px;border:1px solid #333;">Tiêu chí ${tc.thu_tu}: ${tc.ten}</td>
            <td style="padding:6px 8px;border:1px solid #333;text-align:center;">${tc.diem_toi_da}đ</td>
            <td style="padding:6px 8px;border:1px solid #333;text-align:center;">Tự chấm: ${tcSelf}đ | Duyệt: ${tcApproved}</td>
          </tr>
          ${subHtml}
        `;
      })
      .join("");

    w.document.write(`<!doctype html>
<html><head><meta charset="utf-8"><title>Phiếu ĐRL - ${data.sinh_vien.mssv}</title>
<style>
  body { font-family: "Times New Roman", serif; color:#111; margin:24px; font-size:13px; }
  h1 { text-align:center; font-size:16px; margin:8px 0; text-transform:uppercase; }
  .meta { display:flex; justify-content:space-between; margin-bottom:12px; font-size:13px; }
  table { width:100%; border-collapse:collapse; margin-top:10px; }
  th { background:#A61D21; color:#fff; padding:6px 8px; border:1px solid #333; }
  .sig { display:flex; justify-content:space-between; margin-top:32px; text-align:center; }
  @media print { .no-print { display:none; } }
</style></head><body>
  <div style="display:flex;justify-content:space-between;font-weight:bold;font-size:12px;margin-bottom:8px;">
    <div>HỌC VIỆN CÔNG NGHỆ BƯU CHÍNH VIỄN THÔNG<br/>CƠ SỞ TẠI TP. HỒ CHÍ MINH</div>
    <div style="text-align:right;">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM<br/>Độc lập - Tự do - Hạnh phúc</div>
  </div>
  <h1>PHIẾU ĐÁNH GIÁ KẾT QUẢ RÈN LUYỆN SINH VIÊN (MẪU 01-PL2)</h1>
  <div style="text-align:center;font-weight:bold;margin-bottom:12px;">${data.ky_hien_tai.ten}</div>
  <div class="meta">
    <div><strong>Họ và tên:</strong> ${data.sinh_vien.ho_ten}</div>
    <div><strong>MSSV:</strong> ${data.sinh_vien.mssv}</div>
    <div><strong>Tổng điểm:</strong> ${liveTotal}/100 (${liveRank})</div>
  </div>
  <table>
    <thead><tr><th>Nội dung tiêu chí đánh giá</th><th style="width:90px;">Tối đa</th><th style="width:160px;">Điểm chấm</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sig">
    <div><strong>Sinh viên tự đánh giá</strong><br/><br/><br/>${data.sinh_vien.ho_ten}</div>
    <div><strong>TM. BCH Chi đoàn</strong><br/><br/><br/>(Ký, ghi rõ họ tên)</div>
    <div><strong>TM. BCH Đoàn Học viện</strong><br/><br/><br/>(Ký, đóng dấu)</div>
  </div>
  <script>window.onload=function(){window.print();}</script>
</body></html>`);
    w.document.close();
  };

  if (loading) {
    return <div className="py-12 text-center text-sm text-gray-500">Đang tải Phiếu đánh giá điểm rèn luyện...</div>;
  }

  if (!data) {
    return (
      <div className="bg-ptit-pink/50 border border-ptit-salmon text-ptit-red rounded-xl p-6 text-sm font-medium">
        {err || "Chưa có kỳ rèn luyện nào."}
      </div>
    );
  }

  const isLocked =
    data.trang_thai === "DA_NOP" ||
    data.trang_thai === "LCD_DA_DUYET" ||
    data.trang_thai === "CHO_DOAN_DUYET" ||
    data.trang_thai === "DA_CHOT" ||
    data.ky_hien_tai.trang_thai !== "MO";
  const currentTc = data.tieu_chi.find((tc) => tc.thu_tu === activeStep) || data.tieu_chi[0];
  const currentTpl = DRL_TEMPLATE.find((t) => t.thu_tu === currentTc?.thu_tu);
  const currentSub = currentTc ? subScores[currentTc.ma_tieu_chi] || {} : {};
  const currentTotals = currentTc ? criterionTotals[currentTc.ma_tieu_chi] || { selfOnly: 0, withEvents: 0 } : { selfOnly: 0, withEvents: 0 };

  return (
    <div className="pb-36 sm:pb-32">
      {/* Thanh tiêu đề nền trắng giống mẫu thiết kế trang 5–9 */}
      <div className="bg-white border-b border-gray-500 pb-3.5 pt-1 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[16px] sm:text-[18px] font-extrabold text-gray-900 uppercase tracking-tight">
            ĐÁNH GIÁ ĐIỂM RÈN LUYỆN {data.ky_hien_tai.ten}
          </h1>
          <div className="text-md font-bold text-gray-900 mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>
              {data.trang_thai === "DA_CHOT" ? "Tổng điểm chính thức: " : "Tổng điểm dự kiến: "}
              <span className="text-[#22A046] font-extrabold">{liveTotal}/100 điểm</span>
            </span>
            <span className="text-gray-400">|</span>
            <span>
              Xếp loại: <span className="text-[#22A046] font-extrabold">{liveRank}</span>
            </span>
            <span className="text-gray-400">|</span>
            <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-ptit-gray text-gray-800">
              {formatStatus(data.trang_thai)}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2">
            <label className="text-sm font-bold text-gray-700 whitespace-nowrap">Chọn kỳ đánh giá:</label>
            <select
              value={data.ky_hien_tai.ma_ky_ren_luyen}
              onChange={(e) => {
                setSelectedKy(Number(e.target.value));
                setActiveStep(1);
                setMsg("");
              }}
              className="border border-gray-500 rounded-lg px-3 py-1.5 text-xs font-bold bg-white focus:outline-none focus:border-ptit-red"
            >
              {data.danh_sach_ky.map((k) => (
                <option key={k.ma_ky_ren_luyen} value={k.ma_ky_ren_luyen}>
                  {k.ten} {k.trang_thai === "MO" ? "(Đang mở)" : "(Đã đóng)"}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            onClick={handlePrintPdf}
            className="border border-ptit-red text-ptit-red hover:bg-ptit-pink/50 text-xs font-bold px-4 py-1.5 rounded-full transition"
          >
            In / Xuất PDF
          </button>
          {!isLocked && (
            <button
              type="button"
              disabled={saving}
              onClick={() => saveScores(false)}
              className="border border-gray-500 hover:border-ptit-red text-gray-800 hover:text-ptit-red text-xs font-bold px-4 py-1.5 rounded-full transition"
            >
              Lưu nháp
            </button>
          )}
        </div>
      </div>

      {/* Phản hồi yêu cầu bổ sung (theo sơ đồ 2.1.10) */}
      {data.trang_thai === "YEU_CAU_BO_SUNG" && data.ly_do_phan_hoi && (
        <div className="mt-3 bg-amber-50 border-2 border-amber-400 text-amber-950 rounded-xl px-4 py-3 text-sm">
          <strong>Yêu cầu bổ sung từ BCH:</strong> {data.ly_do_phan_hoi} — Vui lòng cập nhật lại điểm/minh chứng và bấm <strong>Nộp phiếu</strong>.
        </div>
      )}

      {/* Khối nền xám nhạt chứa bảng chấm điểm + thanh Stepper đỏ bên dưới giống mẫu */}
      <div className="bg-ptit-gray px-4 sm:px-7 py-5 space-y-4">
        <div className="text-[15px] sm:text-[17px] font-bold text-gray-600">
          Lưu ý: Mục nào không có vui lòng đánh 0 điểm
        </div>

        {err && (
          <div className="bg-ptit-pink/70 border border-ptit-salmon text-ptit-red rounded-xl px-4 py-2.5 text-sm font-medium">
            {err}
          </div>
        )}
        {msg && (
          <div className="bg-green-50 border border-green-400 text-green-800 rounded-xl px-4 py-2.5 text-sm font-medium">
            {msg}
          </div>
        )}

        {/* Bảng 3 cột viền mảnh + cột "Chấm" nền hồng phấn #FAD7D7 giống hệt mẫu */}
        {currentTc && (
          <div className="bg-white border border-gray-500 overflow-x-auto">
            <table className="w-full text-sm border-collapse min-w-[640px]">
              <thead>
                <tr className="border-b border-gray-400">
                  <th className="py-3.5 px-5 text-left font-semibold text-gray-900 text-[15px] border-r border-gray-400">
                    {currentTpl?.title || `Tiêu chí ${currentTc.thu_tu}: ${currentTc.ten}`}
                  </th>
                  <th className="py-3.5 px-4 text-center font-semibold text-gray-900 text-[15px] w-36 sm:w-44 border-r border-gray-400">
                    Điểm tối đa
                  </th>
                  <th className="py-3.5 px-4 text-center font-semibold text-gray-900 text-[15px] w-36 sm:w-44 bg-ptit-pink">
                    Chấm
                  </th>
                </tr>
              </thead>
              <tbody>
                {/* Điểm cộng tự động từ sự kiện QR (nếu có) */}
                {currentTc.su_kien_cong_diem.length > 0 && (
                  <tr className="border-b border-gray-300 bg-[#E0F5FE]/60">
                    <td className="py-3 px-5 border-r border-gray-400">
                      <div className="font-bold text-sky-900">
                        Điểm cộng tự động từ sự kiện đã điểm danh QR (Khóa hệ thống):
                      </div>
                      <ul className="list-disc pl-5 text-xs text-sky-900/90 mt-1 space-y-0.5">
                        {currentTc.su_kien_cong_diem.map((ev) => (
                          <li key={ev.ma_hoat_dong}>
                            {ev.ten} (+{ev.diem} điểm)
                          </li>
                        ))}
                      </ul>
                    </td>
                    <td className="py-3 px-4 text-center font-semibold text-sky-900 border-r border-gray-400">
                      Tự động
                    </td>
                    <td className="py-3 px-4 text-center font-extrabold text-sky-900 bg-ptit-pink/80">
                      +{currentTc.diem_su_kien} điểm
                    </td>
                  </tr>
                )}

                {/* Các tiểu mục chính thức từ Mẫu 01-PL2 */}
                {(currentTpl?.items || []).map((item) => {
                  const val = currentSub[item.code] ?? 0;
                  const cleanLabel = item.isDeduction
                    ? item.label.replace(/^Trừ điểm:\s*/i, "")
                    : item.label;
                  return (
                    <tr
                      key={item.code}
                      className={`border-b border-gray-300 last:border-b-0 ${item.isDeduction ? "bg-ptit-pink/15" : ""}`}
                    >
                      <td className="py-4 px-5 border-r border-gray-400 align-top">
                        <div className="font-bold text-gray-900">
                          {item.isDeduction ? (
                            <span className="inline-block text-[11px] font-extrabold uppercase bg-ptit-pink text-ptit-red border border-ptit-salmon rounded px-1.5 py-0.5 mr-2 align-middle">
                              Trừ điểm
                            </span>
                          ) : (
                            <span className="mr-1.5">{item.code}</span>
                          )}
                          <span>{cleanLabel}</span>
                        </div>
                        {item.note && (
                          <div className="text-xs sm:text-sm text-gray-700 mt-1 leading-relaxed">{item.note}</div>
                        )}
                      </td>
                      <td className="py-4 px-4 text-center font-medium text-gray-900 border-r border-gray-400 align-middle whitespace-nowrap">
                        {item.isDeduction ? `Trừ tối đa ${Math.abs(item.min)} điểm` : `${item.max} điểm`}
                      </td>
                      <td className="py-4 px-3 text-center bg-ptit-pink align-middle">
                        {item.options ? (
                          <select
                            disabled={isLocked}
                            value={val}
                            onChange={(e) =>
                              setSubValue(currentTc.ma_tieu_chi, item.code, Number(e.target.value), item.min, item.max)
                            }
                            className="w-full max-w-[148px] bg-white/85 border border-gray-500 rounded-lg px-2 py-1 text-xs font-bold text-gray-900 focus:outline-none focus:border-ptit-red disabled:opacity-70"
                          >
                            {item.options.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <div className="inline-flex items-center justify-center gap-1 border-b border-gray-800 pb-0.5">
                            <input
                              type="number"
                              disabled={isLocked}
                              min={item.min}
                              max={item.max}
                              step={item.step ?? 1}
                              value={val}
                              onChange={(e) =>
                                setSubValue(
                                  currentTc.ma_tieu_chi,
                                  item.code,
                                  Number(e.target.value),
                                  item.min,
                                  item.max
                                )
                              }
                              className="w-11 bg-transparent text-center font-semibold text-gray-900 focus:outline-none disabled:opacity-70"
                            />
                            <span className="text-gray-900 font-medium text-sm">điểm</span>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}

                {/* Dòng tổng điểm tiêu chí */}
                <tr className="border-t border-gray-400 bg-gray-50 font-extrabold text-gray-900">
                  <td className="py-3 px-5 border-r border-gray-400">
                    Tổng điểm Tiêu chí {currentTc.thu_tu}
                    {currentTc.diem_duoc_xac_nhan != null && (
                      <span className="ml-3 text-xs font-bold text-green-700">
                        (BCH Chi đoàn duyệt: {currentTc.diem_duoc_xac_nhan} điểm)
                      </span>
                    )}
                    {currentTc.ly_do_dieu_chinh && (
                      <div className="text-xs font-normal text-ptit-red mt-0.5">
                        Lý do điều chỉnh: {currentTc.ly_do_dieu_chinh}
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-4 text-center border-r border-gray-400">{currentTc.diem_toi_da} điểm</td>
                  <td className="py-3 px-4 text-center bg-ptit-pink text-ptit-red text-base">
                    {currentTc.diem_duoc_xac_nhan != null ? currentTc.diem_duoc_xac_nhan : currentTotals.withEvents} điểm
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        )}

        {/* Thanh Stepper đỏ 1–5 bo tròn + nút "Tiếp tục" / "Nộp phiếu" cố định tuyệt đối ở footer */}
        <div className="fixed bottom-0 left-0 right-0 z-30 px-4 sm:px-6 lg:px-8 py-6 bg-ptit-gray/95 backdrop-blur-xs border-t border-gray-300 shadow-[0_-4px_14px_rgba(0,0,0,0.08)]">
          <div className="w-full flex flex-col sm:flex-row items-stretch sm:items-center gap-3 sm:gap-4">
            <div className="flex-1 bg-ptit-red rounded-full px-6 sm:px-10 py-2.5 flex items-center justify-between shadow-sm">
              {[1, 2, 3, 4, 5].map((step) => {
                const isActive = step === activeStep;
                return (
                  <button
                    key={step}
                    type="button"
                    onClick={() => setActiveStep(step)}
                    className={`w-9 h-9 rounded-full font-extrabold text-sm flex items-center justify-center transition ${
                      isActive
                        ? "bg-gray-300 text-gray-900 ring-2 ring-white scale-110"
                        : "bg-white text-gray-900 hover:bg-ptit-pink"
                    }`}
                  >
                    {step}
                  </button>
                );
              })}
            </div>

            {activeStep < 5 ? (
              <button
                type="button"
                onClick={() => setActiveStep((s) => Math.min(5, s + 1))}
                className="sm:w-52 bg-ptit-red hover:bg-ptit-redDark text-white font-extrabold text-lg py-2.5 px-8 rounded-full shadow-sm transition"
              >
                Tiếp tục
              </button>
            ) : (
              <button
                type="button"
                disabled={isLocked || saving}
                onClick={() => saveScores(true)}
                className="sm:w-52 bg-ptit-red hover:bg-ptit-redDark text-white font-extrabold text-lg py-2.5 px-8 rounded-full shadow-sm transition disabled:opacity-50"
              >
                {saving ? "Đang nộp..." : isLocked ? "Đã chốt" : "Nộp phiếu"}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
