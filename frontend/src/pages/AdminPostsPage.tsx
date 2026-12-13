import { useCallback, useEffect, useState } from "react";
import { api, resolveMediaUrl, uploadImage } from "../api";
import { getErrorMessage } from "../utils/labels";

interface UnitOption {
  id: number;
  ten: string;
  loai: "CLB" | "CHI_DOAN";
}

interface UnitPostItem {
  ma_bai_dang: number;
  tieu_de: string;
  noi_dung: string;
  anh_bia_url?: string | null;
  anh_urls?: string[];
  trang_thai: string;
  thoi_diem_dang: string;
  ten_don_vi: string;
}

const MAX_IMAGES = 5;

export default function AdminPostsPage() {
  const [units, setUnits] = useState<UnitOption[]>([]);
  const [posts, setPosts] = useState<UnitPostItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const [selectedUnitId, setSelectedUnitId] = useState("");
  const [editingPostId, setEditingPostId] = useState<number | null>(null);
  const [tieuDe, setTieuDe] = useState("");
  const [noiDung, setNoiDung] = useState("");
  const [anhUrls, setAnhUrls] = useState<string[]>([]);

  const loadData = useCallback(() => {
    setLoading(true);
    api
      .get<{ don_vi_list: UnitOption[]; posts: UnitPostItem[] }>("/posts/my")
      .then((r) => {
        setUnits(r.data.don_vi_list);
        setPosts(r.data.posts);
        if (r.data.don_vi_list.length > 0) {
          setSelectedUnitId((prev) => prev || String(r.data.don_vi_list[0].id));
        }
      })
      .catch((e) => setErr(getErrorMessage(e, "Không tải được danh sách bài đăng.")))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const onImagesChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (files.length === 0) return;

    const remaining = MAX_IMAGES - anhUrls.length;
    if (remaining <= 0) {
      setErr(`Mỗi bài đăng chỉ được đính kèm tối đa ${MAX_IMAGES} ảnh.`);
      return;
    }
    const picked = files.slice(0, remaining);
    setUploading(true);
    setErr("");
    try {
      const uploaded: string[] = [];
      for (const f of picked) {
        const url = await uploadImage(f, "posts");
        uploaded.push(url);
      }
      setAnhUrls((prev) => [...prev, ...uploaded].slice(0, MAX_IMAGES));
    } catch (error: unknown) {
      setErr(getErrorMessage(error, "Tải ảnh bài đăng thất bại."));
    } finally {
      setUploading(false);
    }
  };

  const removeImage = (idx: number) => {
    setAnhUrls((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg("");
    setErr("");
    if (tieuDe.trim().length < 3 || noiDung.trim().length < 5) {
      setErr("Vui lòng nhập tiêu đề (≥3 ký tự) và nội dung (≥5 ký tự).");
      return;
    }
    setSaving(true);
    try {
      const unitObj = units.find((u) => String(u.id) === selectedUnitId);
      const payload = {
        tieu_de: tieuDe.trim(),
        noi_dung: noiDung.trim(),
        anh_bia_url: anhUrls[0] || null,
        anh_urls: anhUrls,
        ma_chi_doan: unitObj?.loai === "CHI_DOAN" ? unitObj.id : null,
      };
      const res = editingPostId
        ? await api.put<{ message: string }>(`/posts/my/${editingPostId}`, payload)
        : await api.post<{ message: string }>("/posts/my", payload);
      setMsg(res.data.message);
      setEditingPostId(null);
      setTieuDe("");
      setNoiDung("");
      setAnhUrls([]);
      loadData();
    } catch (error: unknown) {
      setErr(getErrorMessage(error, editingPostId ? "Cập nhật bài viết thất bại." : "Đăng bài thất bại."));
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (p: UnitPostItem) => {
    setEditingPostId(p.ma_bai_dang);
    setTieuDe(p.tieu_de);
    setNoiDung(p.noi_dung);
    setAnhUrls(p.anh_urls && p.anh_urls.length > 0 ? p.anh_urls : p.anh_bia_url ? [p.anh_bia_url] : []);
    setMsg("");
    setErr("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const cancelEdit = () => {
    setEditingPostId(null);
    setTieuDe("");
    setNoiDung("");
    setAnhUrls([]);
  };

  const handleDelete = async (postId: number) => {
    if (!window.confirm("Bạn có chắc muốn xóa bài đăng này?")) return;
    setMsg("");
    setErr("");
    try {
      const res = await api.delete<{ message: string }>(`/posts/my/${postId}`);
      setMsg(res.data.message);
      loadData();
    } catch (error: unknown) {
      setErr(getErrorMessage(error, "Xóa bài viết thất bại."));
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-ptit-red uppercase">
          Quản lý Bài đăng Trang chủ ({units.map((u) => u.ten).join(", ") || "Đơn vị"})
        </h1>
        <p className="text-sm text-gray-600 mt-0.5">
          Đăng tải tin tức, thông báo hoạt động và bộ ảnh (tối đa {MAX_IMAGES} ảnh/bài) hiển thị trực tiếp lên Trang chủ Cổng Sinh viên.
        </p>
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

      {/* Form đăng / sửa bài viết */}
      <form onSubmit={handleSubmit} className="bg-white border border-gray-300 rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-extrabold text-ptit-red uppercase">
            {editingPostId ? `Chỉnh sửa bài đăng #${editingPostId}` : "+ Tạo bài đăng mới"}
          </h2>
          {editingPostId && (
            <button
              type="button"
              onClick={cancelEdit}
              className="text-xs font-bold text-gray-600 hover:text-ptit-red underline"
            >
              Hủy chỉnh sửa
            </button>
          )}
        </div>

        {units.length > 1 && (
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">Đăng cho đơn vị</label>
            <select
              value={selectedUnitId}
              onChange={(e) => setSelectedUnitId(e.target.value)}
              className="w-full sm:w-80 border border-gray-400 rounded-xl px-3.5 py-2 text-sm bg-white"
            >
              {units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.ten}
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label className="block text-xs font-bold text-gray-700 mb-1">Tiêu đề bài đăng *</label>
          <input
            required
            value={tieuDe}
            onChange={(e) => setTieuDe(e.target.value)}
            placeholder="VD: Phát động chuỗi hoạt động chào tân sinh viên 2026..."
            className="w-full border border-gray-400 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-ptit-red"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-gray-700 mb-1">Nội dung chi tiết *</label>
          <textarea
            required
            rows={4}
            value={noiDung}
            onChange={(e) => setNoiDung(e.target.value)}
            placeholder="Nhập nội dung thông báo, thời gian, link đăng ký hoặc tổng kết hoạt động..."
            className="w-full border border-gray-400 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-ptit-red"
          />
        </div>

        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <label
              className={`cursor-pointer border border-ptit-red text-ptit-red hover:bg-ptit-pink/40 text-xs font-bold px-4 py-2 rounded-full transition ${
                anhUrls.length >= MAX_IMAGES ? "opacity-45 pointer-events-none" : ""
              }`}
            >
              {uploading ? "Đang tải ảnh..." : `Chọn ảnh đính kèm (${anhUrls.length}/${MAX_IMAGES})`}
              <input
                type="file"
                multiple
                accept="image/png,image/jpeg,image/webp"
                onChange={onImagesChange}
                className="hidden"
              />
            </label>

            <button
              type="submit"
              disabled={saving || uploading}
              className="bg-ptit-red hover:bg-ptit-redDark text-white font-bold text-sm px-7 py-2.5 rounded-full shadow-xs transition disabled:opacity-50"
            >
              {saving ? "Đang lưu..." : editingPostId ? "Lưu thay đổi bài viết" : "Đăng bài lên Trang chủ"}
            </button>
          </div>

          {anhUrls.length > 0 && (
            <div className="flex flex-wrap gap-3">
              {anhUrls.map((u, idx) => (
                <div key={`${u}-${idx}`} className="relative group">
                  <img
                    src={resolveMediaUrl(u) || ""}
                    alt={`Ảnh ${idx + 1}`}
                    className="h-20 w-28 rounded-lg object-cover border border-gray-300"
                  />
                  <button
                    type="button"
                    onClick={() => removeImage(idx)}
                    aria-label="Xóa ảnh"
                    className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-gray-900 text-white text-[10px] font-bold flex items-center justify-center hover:bg-ptit-red"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </form>

      {/* Danh sách bài đã đăng */}
      <div className="bg-white border border-gray-300 rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
        <h2 className="text-base font-extrabold text-gray-900 uppercase">Bài viết đã đăng ({posts.length})</h2>
        {loading ? (
          <div className="text-sm text-gray-500">Đang tải danh sách bài viết...</div>
        ) : posts.length === 0 ? (
          <div className="text-sm text-gray-500">Đơn vị chưa có bài đăng nào.</div>
        ) : (
          <div className="divide-y divide-gray-200">
            {posts.map((p) => {
              const imgs = p.anh_urls && p.anh_urls.length > 0 ? p.anh_urls : p.anh_bia_url ? [p.anh_bia_url] : [];
              return (
                <div key={p.ma_bai_dang} className="py-4 flex flex-col sm:flex-row items-start justify-between gap-4">
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-extrabold bg-ptit-pink text-ptit-redDark px-2.5 py-0.5 rounded-full">
                        {p.ten_don_vi}
                      </span>
                      <span className="text-xs text-gray-500">
                        {new Date(p.thoi_diem_dang).toLocaleString("vi-VN")}
                      </span>
                      {imgs.length > 0 && (
                        <span className="text-[11px] text-gray-500 font-semibold">• {imgs.length} ảnh</span>
                      )}
                    </div>
                    <h3 className="font-extrabold text-gray-900 text-sm sm:text-base">{p.tieu_de}</h3>
                    <p className="text-xs sm:text-sm text-gray-700 whitespace-pre-line line-clamp-3">{p.noi_dung}</p>
                    {imgs.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {imgs.map((u, i) => (
                          <img
                            key={`${u}-${i}`}
                            src={resolveMediaUrl(u) || ""}
                            alt={`${p.tieu_de} ${i + 1}`}
                            className="w-24 h-16 rounded-lg object-cover border"
                          />
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => startEdit(p)}
                      className="border border-gray-500 text-gray-800 hover:border-ptit-red hover:text-ptit-red text-xs font-bold px-3.5 py-1.5 rounded-full"
                    >
                      Sửa
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(p.ma_bai_dang)}
                      className="border border-ptit-red text-ptit-red hover:bg-ptit-pink/40 text-xs font-bold px-3.5 py-1.5 rounded-full"
                    >
                      Xóa bài
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
