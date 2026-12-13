import { useCallback, useEffect, useState } from "react";
import { api, resolveMediaUrl, uploadImage } from "../api";
import { useAuth } from "../auth";
import type { ClubDetail } from "../types";
import { CLUB_CATEGORY_LABELS, getErrorMessage } from "../utils/labels";

interface MyLcdItem {
  ma_chi_doan: number;
  ten: string;
  nam_hoc: string;
  logo_url?: string | null;
  trang_thai: string;
}

function AdminLcdInfoPanel() {
  const [lcds, setLcds] = useState<MyLcdItem[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [logoUrl, setLogoUrl] = useState("");
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const loadLcds = useCallback(() => {
    setLoading(true);
    api
      .get<MyLcdItem[]>("/clubs/my-lcd")
      .then((r) => {
        setLcds(r.data);
        if (r.data.length > 0) {
          const first = r.data[0];
          setSelectedId(first.ma_chi_doan);
          setLogoUrl(first.logo_url || "");
        }
      })
      .catch((e) => setErr(getErrorMessage(e, "Không tải được thông tin Liên Chi đoàn.")))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadLcds();
  }, [loadLcds]);

  const activeLcd = lcds.find((c) => c.ma_chi_doan === selectedId) || lcds[0] || null;

  const onFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setErr("");
    setMsg("");
    try {
      const url = await uploadImage(file, "clubs");
      setLogoUrl(url);
      setMsg("Đã tải lên ảnh logo mới. Nhấn 'Lưu logo Liên Chi đoàn' để áp dụng.");
    } catch (error: unknown) {
      setErr(getErrorMessage(error, "Tải logo thất bại."));
    } finally {
      setUploading(false);
    }
  };

  const onSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeLcd) return;
    setSaving(true);
    setErr("");
    setMsg("");
    try {
      const res = await api.put<MyLcdItem & { message: string }>("/clubs/my-lcd", {
        ma_chi_doan: activeLcd.ma_chi_doan,
        logo_url: logoUrl.trim() || null,
      });
      setLcds((prev) =>
        prev.map((c) => (c.ma_chi_doan === activeLcd.ma_chi_doan ? { ...c, logo_url: res.data.logo_url } : c)),
      );
      setMsg(res.data.message || "Đã cập nhật logo Liên Chi đoàn.");
    } catch (error: unknown) {
      setErr(getErrorMessage(error, "Lưu logo thất bại."));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="p-6 text-sm text-gray-500">Đang tải thông tin Liên Chi đoàn...</div>;
  }

  return (
    <div className="space-y-5 max-w-3xl">
      <div>
        <h1 className="text-xl font-extrabold text-ptit-red uppercase">Thông tin & Logo Liên Chi đoàn</h1>
        <p className="text-xs text-gray-600 mt-1">
          Logo Liên Chi đoàn sẽ hiển thị đồng bộ tại mục Thông tin (Cổng sinh viên) và trên các bài đăng Trang chủ.
        </p>
      </div>

      {msg && <div className="text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-2.5">{msg}</div>}
      {err && <div className="text-sm text-ptit-red bg-ptit-pink/50 border border-ptit-red/30 rounded-xl px-4 py-2.5">{err}</div>}

      {activeLcd && (
        <form onSubmit={onSave} className="bg-white rounded-2xl border border-ptit-red/30 p-6 space-y-5 shadow-xs">
          {lcds.length > 1 && (
            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Chọn Liên Chi đoàn</label>
              <select
                value={activeLcd.ma_chi_doan}
                onChange={(e) => {
                  const nextId = Number(e.target.value);
                  setSelectedId(nextId);
                  const found = lcds.find((c) => c.ma_chi_doan === nextId);
                  setLogoUrl(found?.logo_url || "");
                  setMsg("");
                  setErr("");
                }}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
              >
                {lcds.map((c) => (
                  <option key={c.ma_chi_doan} value={c.ma_chi_doan}>
                    {c.ten} ({c.nam_hoc})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex flex-col sm:flex-row items-center gap-6">
            <div className="w-36 h-36 rounded-full bg-ptit-pink/30 border-2 border-ptit-red/30 flex items-center justify-center overflow-hidden shrink-0">
              {logoUrl ? (
                <img src={resolveMediaUrl(logoUrl) || ""} alt={activeLcd.ten} className="w-full h-full object-cover" />
              ) : (
                <span className="text-2xl font-black text-ptit-red">LCĐ</span>
              )}
            </div>

            <div className="flex-1 w-full space-y-3">
              <div>
                <div className="text-base font-extrabold text-gray-900 uppercase">{activeLcd.ten}</div>
                <div className="text-xs text-gray-500 mt-0.5">Năm học: {activeLcd.nam_hoc}</div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <label className="inline-flex items-center px-4 py-2 rounded-lg bg-ptit-pink/70 hover:bg-ptit-pink text-ptit-red text-xs font-bold cursor-pointer transition">
                  {uploading ? "Đang tải ảnh..." : "Tải ảnh logo từ máy"}
                  <input type="file" accept="image/*" onChange={onFileChange} disabled={uploading} className="hidden" />
                </label>
                {logoUrl && (
                  <button
                    type="button"
                    onClick={() => setLogoUrl("")}
                    className="px-3 py-2 rounded-lg border border-gray-300 text-xs font-semibold text-gray-600 hover:text-ptit-red transition"
                  >
                    Xóa logo
                  </button>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-gray-500 mb-1">Hoặc dán đường dẫn ảnh (URL)</label>
                <input
                  value={logoUrl}
                  onChange={(e) => setLogoUrl(e.target.value)}
                  placeholder="/uploads/clubs/..."
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-xs"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end pt-2 border-t border-gray-100">
            <button
              type="submit"
              disabled={saving || uploading}
              className="px-6 py-2.5 rounded-full bg-ptit-red hover:bg-ptit-redDark text-white text-xs font-bold transition disabled:opacity-50"
            >
              {saving ? "Đang lưu..." : "Lưu logo Liên Chi đoàn"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

export default function AdminClubInfoPage() {
  const { user } = useAuth();
  if (user?.vai_tro === "BCH_LCD") {
    return <AdminLcdInfoPanel />;
  }
  return <AdminClubInfoInner />;
}

function AdminClubInfoInner() {
  const [club, setClub] = useState<ClubDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const [form, setForm] = useState({
    ten: "",
    loai_hinh: "",
    slogan: "",
    su_menh: "",
    nhiem_vu: "",
    mo_ta: "",
    logo_url: "",
    anh_bia_url: "",
    lien_he: "",
    dia_diem: "",
  });

  // Quản lý Ban chuyên môn (Cơ cấu tổ chức)
  const [newBan, setNewBan] = useState({ ten_ban: "", mo_ta: "" });
  const [editingBanId, setEditingBanId] = useState<number | null>(null);
  const [editBanForm, setEditBanForm] = useState({ ten_ban: "", mo_ta: "" });
  const [banMsg, setBanMsg] = useState("");
  const [banErr, setBanErr] = useState("");

  // Modal đề nghị Tạm dừng / Giải thể CLB gửi BCH Đoàn Học viện
  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [statusAction, setStatusAction] = useState<"TAM_DUNG" | "MO_LAI" | "GIAI_THE">("TAM_DUNG");
  const [statusReason, setStatusReason] = useState("");
  const [statusFileUrl, setStatusFileUrl] = useState("");
  const [uploadingStatusFile, setUploadingStatusFile] = useState(false);
  const [statusBusy, setStatusBusy] = useState(false);

  const submitUnitStatusRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (statusReason.trim().length < 5) {
      setErr("Vui lòng nhập lý do chi tiết (≥5 ký tự).");
      return;
    }
    setStatusBusy(true);
    setMsg("");
    setErr("");
    try {
      const res = await api.post<{ message: string }>("/unit-requests", {
        loai_yeu_cau: statusAction,
        loai_don_vi: "CLB",
        ma_don_vi: club?.ma_clb,
        ly_do: statusReason.trim(),
        duong_dan_ho_so: statusFileUrl || null,
      });
      setMsg(res.data.message);
      setStatusModalOpen(false);
      setStatusReason("");
      setStatusFileUrl("");
    } catch (error: unknown) {
      setErr(getErrorMessage(error, "Gửi hồ sơ đề nghị thất bại."));
    } finally {
      setStatusBusy(false);
    }
  };

  const load = useCallback(() => {
    setLoading(true);
    api
      .get<ClubDetail>("/clubs/my")
      .then((r) => {
        setClub(r.data);
        setForm({
          ten: r.data.ten || "",
          loai_hinh: r.data.loai_hinh || "",
          slogan: r.data.slogan || "",
          su_menh: r.data.su_menh || "",
          nhiem_vu: r.data.nhiem_vu || "",
          mo_ta: r.data.mo_ta || "",
          logo_url: r.data.logo_url || "",
          anh_bia_url: r.data.anh_bia_url || "",
          lien_he: r.data.lien_he || "",
          dia_diem: r.data.dia_diem || "",
        });
      })
      .catch((e) => setErr(getErrorMessage(e, "Không tải được thông tin Câu lạc bộ.")))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const onLogoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    setErr("");
    try {
      const url = await uploadImage(file, "clubs");
      setForm((prev) => ({ ...prev, logo_url: url }));
      setMsg("Đã tải lên ảnh logo mới. Nhấn 'Lưu thông tin CLB' để áp dụng.");
    } catch (error: unknown) {
      setErr(getErrorMessage(error, "Tải logo thất bại."));
    } finally {
      setUploadingLogo(false);
    }
  };

  const saveClubInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg("");
    setErr("");
    try {
      const res = await api.put<ClubDetail>("/clubs/my", {
        ten: form.ten.trim(),
        loai_hinh: form.loai_hinh || null,
        slogan: form.slogan.trim() || null,
        su_menh: form.su_menh.trim() || null,
        nhiem_vu: form.nhiem_vu.trim() || null,
        mo_ta: form.mo_ta.trim() || null,
        logo_url: form.logo_url.trim() || null,
        anh_bia_url: form.anh_bia_url.trim() || null,
        lien_he: form.lien_he.trim() || null,
        dia_diem: form.dia_diem.trim() || null,
      });
      setClub(res.data);
      setMsg("Đã lưu thông tin Câu lạc bộ thành công! Thay đổi đã hiển thị trên cổng Sinh viên.");
    } catch (error: unknown) {
      setErr(getErrorMessage(error, "Lưu thông tin CLB thất bại."));
    } finally {
      setSaving(false);
    }
  };

  const addDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanMsg("");
    setBanErr("");
    if (!newBan.ten_ban.trim()) {
      setBanErr("Vui lòng nhập tên ban chuyên môn.");
      return;
    }
    try {
      await api.post("/clubs/my/departments", {
        ten_ban: newBan.ten_ban.trim(),
        mo_ta: newBan.mo_ta.trim() || null,
      });
      setNewBan({ ten_ban: "", mo_ta: "" });
      setBanMsg("Đã thêm ban chuyên môn mới.");
      load();
    } catch (error: unknown) {
      setBanErr(getErrorMessage(error, "Thêm ban thất bại."));
    }
  };

  const saveEditDepartment = async (banId: number) => {
    setBanMsg("");
    setBanErr("");
    try {
      await api.put(`/clubs/my/departments/${banId}`, {
        ten_ban: editBanForm.ten_ban.trim(),
        mo_ta: editBanForm.mo_ta.trim() || null,
      });
      setEditingBanId(null);
      setBanMsg("Đã cập nhật ban chuyên môn.");
      load();
    } catch (error: unknown) {
      setBanErr(getErrorMessage(error, "Cập nhật ban thất bại."));
    }
  };

  const deleteDepartment = async (banId: number) => {
    setBanMsg("");
    setBanErr("");
    try {
      await api.delete(`/clubs/my/departments/${banId}`);
      setBanMsg("Đã xóa ban chuyên môn.");
      load();
    } catch (error: unknown) {
      setBanErr(getErrorMessage(error, "Xóa ban thất bại."));
    }
  };

  if (loading) {
    return <div className="py-10 text-center text-sm text-gray-500">Đang tải thông tin Câu lạc bộ...</div>;
  }

  if (!club) {
    return (
      <div className="bg-ptit-pink/60 border border-ptit-salmon text-ptit-red rounded-2xl p-6 text-sm font-medium">
        {err || "Tài khoản chưa được gắn với Câu lạc bộ nào."}
      </div>
    );
  }

  const logoPreview = resolveMediaUrl(form.logo_url);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-ptit-red uppercase">Thông tin & Cơ cấu Câu lạc bộ</h1>
          <p className="text-sm text-gray-600 mt-0.5">
            Cập nhật logo, sứ mệnh, nhiệm vụ, slogan và các ban chuyên môn hiển thị trực tiếp tại mục <strong>Thông tin</strong> trên cổng Sinh viên.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setStatusModalOpen(true)}
          className="border-2 border-ptit-red text-ptit-red hover:bg-ptit-pink/40 text-xs sm:text-sm font-bold px-4 py-2 rounded-full transition"
        >
          Đề nghị Tạm dừng / Giải thể CLB
        </button>
      </div>

      {/* Form 1: Thông tin chung & Logo CLB */}
      <form onSubmit={saveClubInfo} className="bg-white border border-gray-300 rounded-2xl p-6 shadow-sm space-y-5">
        <h2 className="text-base font-extrabold text-gray-900 uppercase border-b pb-2.5">
          1. Hồ sơ Câu lạc bộ
        </h2>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Cột tải lên Logo CLB */}
          <div className="lg:col-span-3 flex flex-col items-center text-center bg-ptit-gray rounded-2xl p-5 space-y-3">
            <div className="w-36 h-36 rounded-full bg-white border-2 border-gray-800 overflow-hidden flex items-center justify-center shadow-sm">
              {logoPreview ? (
                <img src={logoPreview} alt={form.ten} className="w-full h-full object-cover" />
              ) : (
                <span className="text-sm font-bold text-gray-400">Chưa có logo</span>
              )}
            </div>
            <label className="cursor-pointer bg-ptit-red hover:bg-ptit-redDark text-white text-xs font-bold px-4 py-2 rounded-full transition">
              {uploadingLogo ? "Đang tải lên..." : "Chọn ảnh Logo CLB"}
              <input type="file" accept="image/png,image/jpeg,image/webp" onChange={onLogoFileChange} className="hidden" />
            </label>
            <p className="text-[11px] text-gray-500">JPG, PNG, WEBP ≤ 5MB</p>
          </div>

          {/* Cột thông tin văn bản */}
          <div className="lg:col-span-9 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Tên Câu lạc bộ *</label>
                <input
                  required
                  value={form.ten}
                  onChange={(e) => setForm({ ...form, ten: e.target.value })}
                  className="w-full border border-gray-400 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:border-ptit-red"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Loại hình / Lĩnh vực</label>
                <select
                  value={form.loai_hinh}
                  onChange={(e) => setForm({ ...form, loai_hinh: e.target.value })}
                  className="w-full border border-gray-400 rounded-xl px-3 py-2 text-sm bg-white focus:outline-none focus:border-ptit-red"
                >
                  <option value="">-- Chọn loại hình --</option>
                  {Object.entries(CLUB_CATEGORY_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">Slogan</label>
              <input
                value={form.slogan}
                onChange={(e) => setForm({ ...form, slogan: e.target.value })}
                placeholder="Ví dụ: Kết Nối Bạn Bè – Chung Tay Góp Sức"
                className="w-full border border-gray-400 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:border-ptit-red"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Thông tin liên hệ (Email / SĐT / Fanpage)</label>
                <input
                  value={form.lien_he}
                  onChange={(e) => setForm({ ...form, lien_he: e.target.value })}
                  placeholder="VD: clb@ptithcm.edu.vn • 090x xxx xxx"
                  className="w-full border border-gray-400 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:border-ptit-red"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Địa điểm sinh hoạt</label>
                <input
                  value={form.dia_diem}
                  onChange={(e) => setForm({ ...form, dia_diem: e.target.value })}
                  placeholder="VD: Phòng sinh hoạt CLB - Cơ sở PTIT HCM"
                  className="w-full border border-gray-400 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:border-ptit-red"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">Ảnh bìa Câu lạc bộ</label>
              <div className="flex flex-wrap items-center gap-4">
                {form.anh_bia_url && (
                  <img
                    src={resolveMediaUrl(form.anh_bia_url) || ""}
                    alt="Ảnh bìa CLB"
                    className="h-20 w-40 object-cover rounded-xl border"
                  />
                )}
                <label className="cursor-pointer bg-white border border-ptit-red text-ptit-red hover:bg-ptit-pink/40 text-xs font-bold px-4 py-2 rounded-full transition">
                  {uploadingCover ? "Đang tải lên..." : "Chọn ảnh bìa CLB"}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      setUploadingCover(true);
                      setErr("");
                      try {
                        const url = await uploadImage(file, "clubs");
                        setForm((prev) => ({ ...prev, anh_bia_url: url }));
                        setMsg("Đã tải lên ảnh bìa mới. Nhấn 'Lưu thông tin CLB' để áp dụng.");
                      } catch (error: unknown) {
                        setErr(getErrorMessage(error, "Tải ảnh bìa thất bại."));
                      } finally {
                        setUploadingCover(false);
                      }
                    }}
                  />
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Sứ mệnh</label>
                <textarea
                  rows={4}
                  value={form.su_menh}
                  onChange={(e) => setForm({ ...form, su_menh: e.target.value })}
                  className="w-full border border-gray-400 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:border-ptit-red"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Nhiệm vụ</label>
                <textarea
                  rows={4}
                  value={form.nhiem_vu}
                  onChange={(e) => setForm({ ...form, nhiem_vu: e.target.value })}
                  className="w-full border border-gray-400 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:border-ptit-red"
                />
              </div>
            </div>
          </div>
        </div>

        {err && <div className="text-sm text-ptit-red font-medium">{err}</div>}
        {msg && <div className="text-sm text-green-700 font-medium">{msg}</div>}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="bg-ptit-red hover:bg-ptit-redDark text-white font-bold px-7 py-2.5 rounded-full text-sm transition disabled:opacity-60"
          >
            {saving ? "Đang lưu..." : "Lưu thông tin CLB"}
          </button>
        </div>
      </form>

      {/* Form 2: Cơ cấu tổ chức (Ban chuyên môn) */}
      <div className="bg-white border border-gray-300 rounded-2xl p-6 shadow-sm space-y-5">
        <h2 className="text-base font-extrabold text-gray-900 uppercase border-b pb-2.5">
          2. Cơ cấu tổ chức (Ban chuyên môn)
        </h2>

        {banErr && <div className="text-sm text-ptit-red font-medium">{banErr}</div>}
        {banMsg && <div className="text-sm text-green-700 font-medium">{banMsg}</div>}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {club.ban_chuyen_mon.map((b) => (
            <div key={b.ma_ban} className="bg-ptit-gray rounded-2xl p-4 space-y-2.5 border border-gray-200">
              {editingBanId === b.ma_ban ? (
                <div className="space-y-2.5">
                  <input
                    value={editBanForm.ten_ban}
                    onChange={(e) => setEditBanForm({ ...editBanForm, ten_ban: e.target.value })}
                    className="w-full bg-white border border-gray-400 rounded-lg px-3 py-1.5 text-sm font-bold"
                  />
                  <textarea
                    rows={3}
                    value={editBanForm.mo_ta}
                    onChange={(e) => setEditBanForm({ ...editBanForm, mo_ta: e.target.value })}
                    className="w-full bg-white border border-gray-400 rounded-lg px-3 py-1.5 text-sm"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingBanId(null)}
                      className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-gray-400 bg-white"
                    >
                      Hủy
                    </button>
                    <button
                      type="button"
                      onClick={() => saveEditDepartment(b.ma_ban)}
                      className="text-xs font-bold px-3.5 py-1.5 rounded-lg bg-ptit-red text-white"
                    >
                      Lưu
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <div className="bg-ptit-salmon text-gray-900 font-extrabold text-sm px-3.5 py-1.5 rounded-xl">
                      {b.ten_ban}
                    </div>
                    <div className="flex items-center gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingBanId(b.ma_ban);
                          setEditBanForm({ ten_ban: b.ten_ban, mo_ta: b.mo_ta || "" });
                        }}
                        className="font-bold text-gray-700 hover:text-ptit-red"
                      >
                        Sửa
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteDepartment(b.ma_ban)}
                        className="font-bold text-ptit-red hover:underline"
                      >
                        Xóa
                      </button>
                    </div>
                  </div>
                  <p className="text-xs sm:text-sm text-gray-700 leading-relaxed">
                    {b.mo_ta || "Chưa có mô tả chức năng."}
                  </p>
                </>
              )}
            </div>
          ))}
        </div>

        <form onSubmit={addDepartment} className="border-t pt-4 space-y-3">
          <div className="text-sm font-bold text-gray-900">Thêm Ban chuyên môn mới</div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              value={newBan.ten_ban}
              onChange={(e) => setNewBan({ ...newBan, ten_ban: e.target.value })}
              placeholder="Tên ban (VD: Ban Truyền thông)"
              className="border border-gray-400 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:border-ptit-red"
            />
            <input
              value={newBan.mo_ta}
              onChange={(e) => setNewBan({ ...newBan, mo_ta: e.target.value })}
              placeholder="Mô tả chức năng, nhiệm vụ của ban..."
              className="sm:col-span-2 border border-gray-400 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:border-ptit-red"
            />
          </div>
          <button
            type="submit"
            className="bg-ptit-red hover:bg-ptit-redDark text-white font-bold px-5 py-2 rounded-full text-xs sm:text-sm transition"
          >
            + Thêm ban chuyên môn
          </button>
        </form>
      </div>

      {/* Modal gửi đề nghị Tạm dừng / Giải thể CLB lên BCH Đoàn Học viện */}
      {statusModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <h2 className="text-lg font-extrabold text-ptit-red uppercase">Đề nghị Tạm dừng / Giải thể CLB</h2>
            <p className="text-xs text-gray-600">
              Hồ sơ sẽ được gửi lên <strong>BCH Đoàn Học viện</strong> xét duyệt. Toàn bộ lịch sử sự kiện và điểm rèn luyện của sinh viên luôn được lưu giữ an toàn.
            </p>
            <form onSubmit={submitUnitStatusRequest} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Loại đề nghị</label>
                <select
                  value={statusAction}
                  onChange={(e) => setStatusAction(e.target.value as "TAM_DUNG" | "MO_LAI" | "GIAI_THE")}
                  className="w-full border border-gray-400 rounded-xl px-3 py-2 text-sm bg-white"
                >
                  <option value="TAM_DUNG">Tạm dừng hoạt động CLB</option>
                  <option value="MO_LAI">Mở hoạt động lại CLB</option>
                  <option value="GIAI_THE">Giải thể CLB (lưu lịch sử)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Lý do chi tiết *</label>
                <textarea
                  rows={3}
                  required
                  minLength={5}
                  value={statusReason}
                  onChange={(e) => setStatusReason(e.target.value)}
                  placeholder="Nêu rõ lý do đề nghị tạm dừng / giải thể..."
                  className="w-full border border-gray-400 rounded-xl px-3 py-2 text-sm"
                />
              </div>
              <div className="flex items-center gap-3">
                <label className="cursor-pointer border border-ptit-red text-ptit-red hover:bg-ptit-pink/40 text-xs font-bold px-3.5 py-1.5 rounded-full">
                  {uploadingStatusFile ? "Đang tải..." : "Đính kèm Biên bản (PDF/Ảnh)"}
                  <input
                    type="file"
                    accept=".pdf,image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      setUploadingStatusFile(true);
                      try {
                        const url = await uploadImage(f, "clubs");
                        setStatusFileUrl(url);
                      } catch (errObj: unknown) {
                        setErr(getErrorMessage(errObj, "Tải biên bản thất bại."));
                      } finally {
                        setUploadingStatusFile(false);
                      }
                    }}
                  />
                </label>
                {statusFileUrl && (
                  <a href={resolveMediaUrl(statusFileUrl) || "#"} target="_blank" rel="noreferrer" className="text-xs font-bold text-green-700 hover:underline">
                    ✓ Đã đính kèm ↗
                  </a>
                )}
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setStatusModalOpen(false)}
                  className="px-4 py-2 rounded-full border border-gray-400 text-xs font-bold text-gray-700"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={statusBusy || uploadingStatusFile}
                  className="px-5 py-2 rounded-full bg-ptit-red hover:bg-ptit-redDark text-white text-xs font-bold disabled:opacity-50"
                >
                  {statusBusy ? "Đang gửi..." : "Gửi BCH Đoàn duyệt"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
