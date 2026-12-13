# Cổng Quản Lý Câu Lạc Bộ & Điểm Rèn Luyện — PTIT HCM

Hệ thống quản lý Câu lạc bộ, Liên Chi đoàn, Sự kiện, Điểm danh QR và Đánh giá Điểm rèn luyện (theo **Mẫu 01-PL2** của Học viện Công nghệ Bưu chính Viễn thông – Cơ sở tại TP. HCM) cho **4 tác nhân**:
- **Sinh viên** (`SINH_VIEN`)
- **Ban Chủ nhiệm CLB / Đội / Nhóm** (`BCN_CLB`)
- **Ban Chấp hành Liên Chi đoàn** (`BCH_LCD`)
- **Ban Chấp hành Đoàn Học viện** (`ADMIN_DOAN`)

---

## 1. Công nghệ sử dụng (Tech Stack)

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, React Router, Axios, `qrcode.react` (tạo vé QR), `html5-qrcode` (quét QR bằng camera), tối ưu tải trang bằng `React.lazy` code-splitting.
- **Backend:** FastAPI (Python), SQLAlchemy 2.0, Pydantic v2, `python-jose` (JWT), `passlib[bcrypt]`.
- **Cơ sở dữ liệu:** PostgreSQL (hỗ trợ **Neon PostgreSQL** trên cloud hoặc PostgreSQL local).
- **Email & Lưu trữ tệp:** Gmail SMTP STARTTLS (gửi mã OTP quên mật khẩu), **Cloudinary** (lưu ảnh/PDF/Giấy chứng nhận điện tử vĩnh viễn trên production, tự động fallback về `backend/uploads/` khi chạy local).

---

## 2. Chức năng chính của hệ thống

### Cổng Sinh viên (`SINH_VIEN` & cán bộ kiêm nhiệm)
- **Trang chủ:** Banner sự kiện nổi bật tự động lấy từ dữ liệu thực, bảng tin bài viết nhiều ảnh (tối đa 5 ảnh/bài) đồng bộ logo của CLB & Liên Chi đoàn.
- **Sự kiện:** Xem danh sách/chi tiết sự kiện, đăng ký/hủy đăng ký, nhận **Vé QR tham gia** và xuất/in PDF vé tham gia.
- **Thông tin CLB & Liên Chi đoàn:** Xem danh sách thống nhất CLB & 8 Liên Chi đoàn, tìm kiếm/lọc theo lĩnh vực, xem cơ cấu tổ chức & gửi đơn **gia nhập CLB**, gửi **đề xuất thành lập CLB mới** lên BCH Đoàn Học viện.
- **Điểm rèn luyện (Mẫu 01-PL2):** Tự chấm 5 tiêu chí (stepper cố định ở footer), tự động hiển thị điểm cộng đã khóa từ sự kiện điểm danh QR, xem lịch sử ĐRL các kỳ trước, in/xuất PDF phiếu điểm.
- **Minh chứng & Hồ sơ cá nhân:** Tải lên minh chứng (JPG/PNG/PDF ≤ 5MB), nhận **Giấy chứng nhận điện tử (SVG)** tự động sau khi chốt sự kiện, gửi yêu cầu điều chỉnh hồ sơ, cập nhật email và đổi mật khẩu.

### Cổng Ban Chủ nhiệm CLB (`BCN_CLB`)
- **Thông tin & Cơ cấu CLB:** Cập nhật logo (đồng bộ sang Thông tin & Trang chủ), ảnh bìa, sứ mệnh, nhiệm vụ, slogan, quản lý Ban chuyên môn và gửi đề nghị Tạm dừng / Mở lại / Giải thể CLB.
- **Quản lý Bài đăng:** Đăng, chỉnh sửa, ẩn/hiện bài viết nhiều ảnh trên Trang chủ.
- **Quản lý Sự kiện & Điểm danh QR:** Tạo kế hoạch sự kiện (có dự trù kinh phí & tệp kế hoạch đính kèm), đăng tải sự kiện sau khi được duyệt, mở phiên quét QR bằng camera hoặc điểm danh thủ công dự phòng, chốt sự kiện để tự động cộng ĐRL và cấp Giấy chứng nhận điện tử SVG, xuất danh sách điểm danh Excel (CSV UTF-8 BOM).
- **Thành viên & Tuyển quân:** Duyệt đơn gia nhập, phân ban, gán chức vụ, xuất danh sách thành viên CSV và gửi yêu cầu chuyển giao chức vụ Chủ nhiệm.

### Cổng BCH Liên Chi đoàn (`BCH_LCD`)
- **Thông tin & Logo LCĐ:** Tải và cập nhật logo Liên Chi đoàn đồng bộ sang mục Thông tin và bài đăng Trang chủ.
- **Quản lý & Duyệt Sự kiện / Bài đăng:** Đăng bài viết nhiều ảnh, tạo và tổ chức sự kiện cấp LCĐ (kèm điểm danh QR), phê duyệt sự kiện của các CLB (có kiểm tra trùng lịch/địa điểm).
- **Duyệt ĐRL & Minh chứng (Cấp 1):** Xem split-screen phiếu điểm & ảnh/PDF minh chứng của sinh viên thuộc LCĐ mình quản lý, duyệt/yêu cầu bổ sung, chuyển danh sách đã duyệt lên BCH Đoàn Học viện, xuất báo cáo ĐRL CSV.
- **Duyệt yêu cầu hồ sơ & Bàn giao:** Duyệt yêu cầu cập nhật hồ sơ sinh viên thuộc LCĐ; đề xuất bàn giao chức vụ Bí thư LCĐ.

### Cổng BCH Đoàn Học viện (`ADMIN_DOAN`)
- **Duyệt & Chốt ĐRL toàn trường (Cấp 2):** Thẩm định và chốt chính thức ĐRL theo từng Liên Chi đoàn, xuất báo cáo tổng hợp CSV.
- **Duyệt Sự kiện, Hồ sơ & Đơn vị:** Phê duyệt sự kiện cấp LCĐ/toàn trường, duyệt đề xuất thành lập / tạm dừng / giải thể CLB.
- **Duyệt chức vụ & Bàn giao nhiệm kỳ:** Phê duyệt yêu cầu bàn giao Chủ nhiệm CLB / Bí thư LCĐ hoặc bàn giao trực tiếp (có tìm kiếm ứng viên, tự động thu hồi quyền cũ và khóa tài khoản đơn vị khởi tạo không gắn hồ sơ sinh viên).
- **Quản trị Hệ thống & Dashboard:** Thống kê KPI toàn trường, phân bố xếp loại ĐRL, mở/đóng học kỳ và cấu hình khung 100 điểm, tạo/sửa/khóa tài khoản (gắn LCĐ, sửa email/mật khẩu), xem nhật ký kiểm toán (`AuditLog`).

---

## 3. Bảo mật cơ bản đã tích hợp

- **Chống Brute-Force & Spam OTP (Rate Limiting):** Giới hạn 5 lần đăng nhập sai / 5 phút, 3 lần yêu cầu gửi OTP / 10 phút, 5 lần nhập sai OTP / 10 phút (tự hủy mã OTP hiện tại khi vượt ngưỡng); hỗ trợ `X-Forwarded-For` sau reverse proxy.
- **Kiểm tra Magic Bytes tệp tải lên:** Xác thực header nhị phân thật của JPG, PNG, WEBP, PDF, SVG để chặn tệp giả mạo đuôi.
- **Bảo vệ môi trường Production:** Khi `ENVIRONMENT=production`, tự động tắt Swagger UI (`/docs`, `/redoc`, `/openapi.json`), bật `Strict-Transport-Security`, và chặn khởi động nếu `JWT_SECRET` mặc định hoặc ngắn hơn 32 ký tự.
- **Security HTTP Headers & CORS:** Gắn `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy` (giữ quyền camera cho QR) và giới hạn HTTP methods/headers trong CORS.
- **Mật khẩu & Phiên đăng nhập:** Mật khẩu mới khi đổi/đặt lại yêu cầu tối thiểu 8 ký tự gồm cả chữ cái và chữ số; tự động đăng xuất về `/login` khi token hết hạn (`401`).

---

## 4. Hướng dẫn cài đặt & chạy Local

### Bước 1: Backend
```bash
cd qlclb/backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
```
Điền thông tin kết nối PostgreSQL (`DATABASE_URL`), `JWT_SECRET` và (tùy chọn) `SMTP_*` vào `qlclb/backend/.env`, sau đó khởi tạo dữ liệu gốc và chạy server:
```bash
python seed.py
uvicorn app.main:app --reload --port 8000
```
Kiểm tra: `http://localhost:8000/api/health` (Swagger local: `http://localhost:8000/docs`).

### Bước 2: Frontend
Mở terminal thứ 2:
```bash
cd qlclb/frontend
npm install
npm run dev
```
Truy cập ứng dụng tại: **`http://localhost:5173`**

---

## 5. Tài khoản khởi tạo hệ thống (`seed.py`)

`seed.py` khởi tạo hệ thống sạch gồm **2 học kỳ** (`Học kỳ II (2025 - 2026)` đã đóng và `Học kỳ I (2026 - 2027)` đang mở), **0 dữ liệu sinh viên / sự kiện / bài đăng mẫu**, cùng **14 tài khoản đơn vị ban đầu** (mật khẩu mặc định: `123456` — cần đổi ngay sau khi deploy):

| Vai trò | Tên đăng nhập | Đơn vị phụ trách |
| :--- | :--- | :--- |
| **BCH Đoàn Học viện** (`ADMIN_DOAN`) | `admin_doan` | Quản trị toàn trường |
| **BCH Liên Chi đoàn** (`BCH_LCD`) | `bch_lcd_cntt`, `bch_lcd_attt`, `bch_lcd_dpt`, `bch_lcd_mkt`, `bch_lcd_kt`, `bch_lcd_dt`, `bch_lcd_vt`, `bch_lcd_qtkd` | 8 Liên Chi đoàn (CNTT, ATTT, Đa phương tiện, Marketing, Kế toán, Điện tử, Viễn thông, QTKD) |
| **Ban Chủ nhiệm CLB** (`BCN_CLB`) | `bcn_ketnoi`, `bcn_cmc`, `bcn_37do`, `bcn_vannghe`, `bcn_vovinam` | 5 CLB / Đội ban đầu (CLB Kết Nối, CLB Truyền Thông C.MC, CLB 37 Độ Sinh Viên, Đội Văn Nghệ, CLB Võ thuật Vovinam) |

> Các tài khoản Sinh viên sẽ do `admin_doan` tạo và gắn Liên Chi đoàn trực tiếp trong mục **Quản trị Hệ thống → Tài khoản & Phân quyền**. Khi đã có sinh viên thật đảm nhận Chủ nhiệm CLB / Bí thư LCĐ, `admin_doan` thực hiện **Bàn giao chức vụ** — hệ thống sẽ tự động cấp quyền cho tài khoản sinh viên đó và khóa tài khoản khởi tạo ban đầu.

---

## 6. Hướng dẫn Deploy (Neon + Cloudinary + Render Free + Vercel)

1. **Cloudinary (lưu ảnh/PDF vĩnh viễn):**
   - Tạo tài khoản miễn phí, lấy `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`.
   - Vào **Settings → Security**, bật **Allow delivery of PDF and ZIP files**.
2. **Backend trên Render Free** (tham khảo `qlclb/render.yaml`):
   - Root Directory: `backend` (hoặc `qlclb/backend` tùy gốc repo Git).
   - Build Command: `pip install -r requirements.txt`
   - Start Command: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
   - Khai báo biến môi trường: `ENVIRONMENT=production`, `DATABASE_URL` (Neon), `JWT_SECRET` (ngẫu nhiên ≥ 32 ký tự), `CORS_ORIGINS`, `SMTP_*`, `CLOUDINARY_*`.
3. **Frontend trên Vercel** (đã có sẵn `frontend/vercel.json`):
   - Root Directory: `frontend` (hoặc `qlclb/frontend`), Framework: **Vite**.
   - Biến môi trường: `VITE_API_URL=https://<backend-render-domain>/api`.
   - Sau khi có domain Vercel (vd `https://qlclb-ptit.vercel.app`), quay lại Render cập nhật `CORS_ORIGINS` đúng domain đó.
