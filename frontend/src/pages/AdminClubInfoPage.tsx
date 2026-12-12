import { useCallback, useEffect, useState } from "react";
import { api, resolveMediaUrl, uploadImage } from "../api";
import type { ClubDetail } from "../types";
import { CLUB_CATEGORY_LABELS, getErrorMessage } from "../utils/labels";

export default function AdminClubInfoPage() {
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

  // Quản lý Bài đăng CLB lên Trang chủ
  const [posts, setPosts] = useState<
    { ma_bai_dang: number; tieu_de: string; noi_dung?: string | null; anh_bia_url?: string | null; thoi_diem_dang: string }[]
  >([]);
  const [newPost, setNewPost] = useState({ tieu_de: "", noi_dung: "", anh_bia_url: "" });
  const [uploadingPostImg, setUploadingPostImg] = useState(false);
  const [postMsg, setPostMsg] = useState("");
  const [postErr, setPostErr] = useState("");

  const loadPosts = useCallback(() => {
    api
      .get("/clubs/my/posts")
      .then((r) => setPosts(r.data))
      .catch(() => {});
  }, []);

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
    loadPosts();
  }, [load, loadPosts]);

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    setPostMsg("");
    setPostErr("");
    try {
      const res = await api.post<{ message: string }>("/clubs/my/posts", {
        tieu_de: newPost.tieu_de.trim(),
        noi_dung: newPost.noi_dung.trim() || null,
        anh_bia_url: newPost.anh_bia_url.trim() || null,
      });
      setPostMsg(res.data.message);
      setNewPost({ tieu_de: "", noi_dung: "", anh_bia_url: "" });
      loadPosts();
    } catch (error: unknown) {
      setPostErr(getErrorMessage(error, "Đăng bài thất bại."));
    }
  };

  const handleDeletePost = async (postId: number) => {
    if (!window.confirm("Bạn có chắc muốn xóa bài đăng này khỏi Trang chủ?")) return;
    setPostMsg("");
    setPostErr("");
    try {
      await api.delete(`/clubs/my/posts/${postId}`);
      setPostMsg("Đã xóa bài đăng.");
      loadPosts();
    } catch (error: unknown) {
      setPostErr(getErrorMessage(error, "Xóa bài đăng thất bại."));
    }
  };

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
      <div>
        <h1 className="text-2xl font-extrabold text-ptit-red uppercase">Thông tin & Cơ cấu Câu lạc bộ</h1>
        <p className="text-sm text-gray-600 mt-0.5">
          Cập nhật logo, sứ mệnh, nhiệm vụ, slogan và các ban chuyên môn hiển thị trực tiếp tại mục <strong>Thông tin</strong> trên cổng Sinh viên.
        </p>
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

      {/* Form 3: Bài đăng CLB hiển thị trên Trang chủ */}
      <div className="bg-white border border-gray-300 rounded-2xl p-6 shadow-sm space-y-5">
        <h2 className="text-base font-extrabold text-gray-900 uppercase border-b pb-2.5">
          3. Bài đăng CLB lên Trang chủ ({posts.length})
        </h2>

        <form onSubmit={handleCreatePost} className="space-y-3 bg-ptit-surface rounded-2xl p-4 border">
          <div className="text-sm font-bold text-ptit-red">+ Tạo bài đăng mới</div>
          <input
            required
            value={newPost.tieu_de}
            onChange={(e) => setNewPost({ ...newPost, tieu_de: e.target.value })}
            placeholder="Tiêu đề bài đăng (VD: RECAP | ĐÊM GALA KẾT NỐI 2026) *"
            className="w-full bg-white border border-gray-400 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:border-ptit-red"
          />
          <textarea
            rows={3}
            value={newPost.noi_dung}
            onChange={(e) => setNewPost({ ...newPost, noi_dung: e.target.value })}
            placeholder="Nội dung chi tiết bài đăng..."
            className="w-full bg-white border border-gray-400 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:border-ptit-red"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {newPost.anh_bia_url && (
                <img
                  src={resolveMediaUrl(newPost.anh_bia_url) || ""}
                  alt="Ảnh bài đăng"
                  className="h-14 w-24 object-cover rounded-lg border"
                />
              )}
              <label className="cursor-pointer bg-white border border-ptit-red text-ptit-red hover:bg-ptit-pink/40 text-xs font-bold px-4 py-1.5 rounded-full transition">
                {uploadingPostImg ? "Đang tải ảnh..." : "Tải ảnh bài đăng (≤ 5MB)"}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    setUploadingPostImg(true);
                    setPostErr("");
                    try {
                      const url = await uploadImage(f, "posts");
                      setNewPost((p) => ({ ...p, anh_bia_url: url }));
                    } catch (error: unknown) {
                      setPostErr(getErrorMessage(error, "Tải ảnh thất bại."));
                    } finally {
                      setUploadingPostImg(false);
                    }
                  }}
                />
              </label>
            </div>
            <button
              type="submit"
              className="bg-ptit-red hover:bg-ptit-redDark text-white font-bold px-6 py-2 rounded-full text-xs sm:text-sm transition"
            >
              Đăng bài lên Trang chủ
            </button>
          </div>
          {postErr && <div className="text-xs text-ptit-red font-medium">{postErr}</div>}
          {postMsg && <div className="text-xs text-green-700 font-medium">{postMsg}</div>}
        </form>

        <div className="divide-y divide-gray-200">
          {posts.map((p) => (
            <div key={p.ma_bai_dang} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {p.anh_bia_url && (
                  <img
                    src={resolveMediaUrl(p.anh_bia_url) || ""}
                    alt={p.tieu_de}
                    className="w-20 h-14 object-cover rounded-lg border shrink-0"
                  />
                )}
                <div className="min-w-0">
                  <div className="font-bold text-sm text-gray-900 truncate">{p.tieu_de}</div>
                  {p.noi_dung && <div className="text-xs text-gray-600 line-clamp-1">{p.noi_dung}</div>}
                  <div className="text-[11px] text-gray-400">
                    {new Date(p.thoi_diem_dang).toLocaleString("vi-VN")}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleDeletePost(p.ma_bai_dang)}
                className="text-xs font-bold text-ptit-red hover:underline shrink-0 self-end sm:self-center"
              >
                Xóa bài
              </button>
            </div>
          ))}
          {posts.length === 0 && (
            <div className="py-4 text-center text-xs text-gray-500">Chưa có bài đăng nào từ CLB.</div>
          )}
        </div>
      </div>
    </div>
  );
}
