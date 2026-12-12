import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api";

export interface NotificationItem {
  ma_thong_bao: number;
  tieu_de: string;
  noi_dung?: string | null;
  loai: string;
  da_doc: boolean;
  thoi_diem_tao: string;
}

interface NotifResponse {
  unread_count: number;
  items: NotificationItem[];
}

export default function NotificationBell({ tone = "light" }: { tone?: "light" | "dark" }) {
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const ref = useRef<HTMLDivElement | null>(null);

  const load = useCallback(() => {
    api
      .get<NotifResponse>("/notifications/me")
      .then((r) => {
        setUnread(r.data.unread_count);
        setItems(r.data.items);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    load();
    const timer = window.setInterval(load, 30000);
    return () => window.clearInterval(timer);
  }, [load]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const markRead = async (id: number) => {
    try {
      await api.post(`/notifications/${id}/read`);
      setItems((prev) => prev.map((it) => (it.ma_thong_bao === id ? { ...it, da_doc: true } : it)));
      setUnread((c) => Math.max(0, c - 1));
    } catch {
      // ignore
    }
  };

  const markAllRead = async () => {
    try {
      await api.post("/notifications/read-all");
      setItems((prev) => prev.map((it) => ({ ...it, da_doc: true })));
      setUnread(0);
    } catch {
      // ignore
    }
  };

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          load();
        }}
        title="Thông báo"
        className={`relative p-1.5 rounded-full transition ${
          tone === "dark"
            ? "text-white hover:bg-white/15"
            : "text-gray-700 hover:text-ptit-red hover:bg-ptit-pink/40"
        }`}
      >
        <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M15 17h5l-1.4-1.4A2 2 0 0118 14.17V11a6 6 0 10-12 0v3.17a2 2 0 01-.6 1.43L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"
          />
        </svg>
        {unread > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-ptit-red text-white text-[10px] font-extrabold flex items-center justify-center border border-white">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white border border-gray-300 rounded-2xl shadow-2xl z-50 overflow-hidden text-gray-900">
          <div className="px-4 py-3 bg-ptit-red text-white flex items-center justify-between">
            <span className="font-extrabold text-sm">Thông báo ({unread} chưa đọc)</span>
            {unread > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                className="text-xs font-semibold underline hover:text-ptit-pink"
              >
                Đọc tất cả
              </button>
            )}
          </div>

          <div className="max-h-96 overflow-y-auto divide-y divide-gray-200">
            {items.length === 0 ? (
              <div className="py-8 text-center text-xs text-gray-500">Chưa có thông báo nào.</div>
            ) : (
              items.map((n) => (
                <button
                  key={n.ma_thong_bao}
                  type="button"
                  onClick={() => {
                    if (!n.da_doc) void markRead(n.ma_thong_bao);
                  }}
                  className={`w-full text-left px-4 py-3 hover:bg-ptit-surface transition block ${
                    n.da_doc ? "bg-white" : "bg-ptit-pink/35"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className={`text-xs ${n.da_doc ? "font-semibold text-gray-800" : "font-extrabold text-ptit-redDark"}`}>
                      {n.tieu_de}
                    </span>
                    {!n.da_doc && <span className="w-2 h-2 rounded-full bg-ptit-red mt-1 shrink-0" />}
                  </div>
                  {n.noi_dung && <div className="text-xs text-gray-600 mt-1 leading-relaxed">{n.noi_dung}</div>}
                  <div className="text-[10px] text-gray-400 mt-1">
                    {new Date(n.thoi_diem_tao).toLocaleString("vi-VN")}
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
