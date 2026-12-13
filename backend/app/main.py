from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text

from app.core.config import settings
from app.core.database import Base, engine
from app.models import models  # noqa: F401
from app.routers import admin, attendance, auth, clubs, events, evidences, exports, home, notifications, posts, role_requests, students, training_scores, unit_requests, uploads

app = FastAPI(title=settings.app_name)

UPLOAD_DIR = Path(__file__).resolve().parents[1] / "uploads"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=str(UPLOAD_DIR)), name="uploads")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def on_startup():
    Base.metadata.create_all(bind=engine)
    # Bổ sung cột mới an toàn nếu DB đã tồn tại từ Ngày 1
    with engine.begin() as conn:
        conn.execute(text("ALTER TABLE dang_ky ADD COLUMN IF NOT EXISTS ma_qr VARCHAR(120)"))
        conn.execute(text("ALTER TABLE dang_ky ADD COLUMN IF NOT EXISTS ghi_chu TEXT"))
        conn.execute(
            text("CREATE UNIQUE INDEX IF NOT EXISTS uq_dang_ky_ma_qr ON dang_ky (ma_qr) WHERE ma_qr IS NOT NULL")
        )
        conn.execute(text("ALTER TABLE hoat_dong ADD COLUMN IF NOT EXISTS anh_bia_url VARCHAR(500)"))
        conn.execute(text("ALTER TABLE hoat_dong ADD COLUMN IF NOT EXISTS frame_minh_chung_url VARCHAR(500)"))
        conn.execute(text("ALTER TABLE hoat_dong ADD COLUMN IF NOT EXISTS tags VARCHAR(255)"))
        conn.execute(text("ALTER TABLE hoat_dong ADD COLUMN IF NOT EXISTS dien_gia VARCHAR(255)"))
        conn.execute(text("ALTER TABLE hoat_dong ADD COLUMN IF NOT EXISTS anh_dien_gia_url VARCHAR(500)"))
        conn.execute(text("ALTER TABLE cau_lac_bo ADD COLUMN IF NOT EXISTS anh_bia_url VARCHAR(500)"))
        conn.execute(text("ALTER TABLE cau_lac_bo ADD COLUMN IF NOT EXISTS lien_he VARCHAR(255)"))
        conn.execute(text("ALTER TABLE cau_lac_bo ADD COLUMN IF NOT EXISTS dia_diem VARCHAR(255)"))
        conn.execute(text("ALTER TABLE chi_tiet_diem_ren_luyen ADD COLUMN IF NOT EXISTS chi_tiet_muc TEXT"))
        conn.execute(text("ALTER TABLE diem_ren_luyen ADD COLUMN IF NOT EXISTS ly_do_phan_hoi TEXT"))
        conn.execute(text("ALTER TABLE tai_khoan ADD COLUMN IF NOT EXISTS email VARCHAR(255)"))
        conn.execute(text("ALTER TABLE bai_dang_clb ALTER COLUMN ma_clb DROP NOT NULL"))
        conn.execute(text("ALTER TABLE bai_dang_clb ADD COLUMN IF NOT EXISTS ma_chi_doan BIGINT"))
        conn.execute(text("ALTER TABLE hoat_dong ADD COLUMN IF NOT EXISTS kinh_phi_du_kien NUMERIC(14, 0)"))
        conn.execute(text("ALTER TABLE hoat_dong ADD COLUMN IF NOT EXISTS teptin_ke_hoach_url VARCHAR(500)"))
        conn.execute(text("ALTER TABLE cau_lac_bo ADD COLUMN IF NOT EXISTS ma_chu_nhiem BIGINT"))
        conn.execute(text("ALTER TABLE bai_dang_clb ADD COLUMN IF NOT EXISTS anh_dinh_kem TEXT"))


app.include_router(auth.router)
app.include_router(home.router)
app.include_router(clubs.router)
app.include_router(students.router)
app.include_router(events.router)
app.include_router(attendance.router)
app.include_router(evidences.router)
app.include_router(training_scores.router)
app.include_router(notifications.router)
app.include_router(admin.router)
app.include_router(uploads.router)
app.include_router(exports.router)
app.include_router(role_requests.router)
app.include_router(posts.router)
app.include_router(unit_requests.router)


@app.get("/api/health")
def health():
    return {"status": "ok", "app": settings.app_name}
