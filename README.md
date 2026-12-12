# Cổng Quản Lý Câu Lạc Bộ & Điểm Rèn Luyện — PTIT HCM

Hệ thống quản lý Câu lạc bộ, Sự kiện, Điểm danh QR và Đánh giá Điểm rèn luyện (theo **Mẫu 01-PL2** của Học viện Công nghệ Bưu chính Viễn thông – Cơ sở tại TP. HCM) cho **4 tác nhân**: `Sinh viên`, `Ban Chủ Nhiệm CLB`, `BCH Liên chi đoàn / Bí thư Chi đoàn`, và `BCH Đoàn Học viện`.

---

## 1. Công nghệ sử dụng (Tech Stack)
- **Frontend:** React 18 + TypeScript + Vite + Tailwind CSS + React Router + Axios + `qrcode.react` (tạo vé QR) + `html5-qrcode` (quét QR qua camera).
- **Backend:** FastAPI (Python) + SQLAlchemy + Pydantic + PyJWT + Passlib/Bcrypt.
- **Cơ sở dữ liệu:** PostgreSQL (hỗ trợ local hoặc Neon PostgreSQL).

---

## 2. Hướng dẫn cài đặt & chạy nhanh

### Bước 1: Cấu hình & Khởi động Backend
```bash
cd qlclb/backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```
Tạo file `.env` trong `qlclb/backend/.env` với chuỗi kết nối PostgreSQL:
```env
DATABASE_URL=postgresql://user:password@host:5432/dbname
JWT_SECRET=ptit-hcm-secret-key
CORS_ORIGINS=http://localhost:5173
```
Khởi tạo dữ liệu mẫu PTIT HCM và chạy server:
```bash
python seed.py
uvicorn app.main:app --reload --port 8000
```
Kiểm tra nhanh API: `http://localhost:8000/api/health` hoặc Swagger UI tại `http://localhost:8000/docs`.

### Bước 2: Khởi động Frontend
Mở terminal thứ 2:
```bash
cd qlclb/frontend
npm install
npm run dev
```
Truy cập ứng dụng tại: **`http://localhost:5173`**

---

## 3. Danh sách Tài khoản Kiểm thử (Mật khẩu mặc định: `123456`)

| Vai trò | Tên đăng nhập (hoặc MSSV / Email) | Đơn vị phụ trách / Ghi chú |
| :--- | :--- | :--- |
| **BCH Đoàn Học viện** (`ADMIN_DOAN`) | `admin_doan` | Quản trị toàn trường, Dashboard, Khung ĐRL 100đ, Chốt ĐRL lớp |
| **BCH LCĐ / Bí thư Chi đoàn** (`BCH_LCD`) | `bch_lcd` | Phụ trách Chi đoàn `D24CQPT01-N` (duyệt sự kiện CLB, duyệt ĐRL lớp) |
| **BCH LCĐ / Bí thư Chi đoàn** (`BCH_LCD`) | `bch_lcd_2` | Phụ trách Chi đoàn `D24CQCE01-N` (dùng test cách ly phạm vi Chi đoàn) |
| **Ban Chủ Nhiệm CLB** (`BCN_CLB`) | `bcn_clb` (hoặc `N24DCPT099`) | Chủ nhiệm **CLB Truyền Thông C.MC** (hỗ trợ kiêm nhiệm Cổng Sinh viên) |
| **Ban Chủ Nhiệm CLB** (`BCN_CLB`) | `bcn_ketnoi` (hoặc `N24DCPT098`) | Chủ nhiệm **CLB Kết Nối** (hỗ trợ kiêm nhiệm Cổng Sinh viên) |
| **Sinh viên** (`SINH_VIEN`) | `n24dcpt015` / `N24DCPT015` | Trương Nguyễn Mỹ Hạnh — Chi đoàn `D24CQPT01-N` (có sẵn KQRL HK2 2025-2026: 86đ) |
| **Sinh viên** (`SINH_VIEN`) | `n24dcpt001` / `N24DCPT001` | Nguyễn Văn An — Chi đoàn `D24CQCE01-N` |

---

## 4. Kịch bản Demo khép kín (4 Vai trò)

1. **Quản lý CLB & Tạo Sự kiện (`bcn_ketnoi`):**
   - Vào **Thông tin & Cơ cấu CLB** (`/admin/club`): tải Logo/Ảnh bìa CLB, sửa Sứ mệnh/Nhiệm vụ/Slogan, thêm Ban chuyên môn.
   - Vào **Quản lý & Duyệt Sự kiện** (`/admin`): tạo sự kiện mới (gắn Kỳ `Học kỳ I (2026 - 2027)`, Tiêu chí 5, `+5 ĐRL`) → trạng thái `Đang chờ duyệt`.
2. **Duyệt & Đăng tải Sự kiện (`bch_lcd` → `bcn_ketnoi`):**
   - Đăng nhập `bch_lcd` → phê duyệt kế hoạch (có kiểm tra trùng lịch & địa điểm) → sự kiện chuyển `Đã duyệt (Chờ đăng tải)`.
   - `bcn_ketnoi` bấm **Đăng tải sự kiện** → tải ảnh bìa & frame minh chứng → công bố lên cổng Sinh viên (`Đã đăng tải`).
3. **Sinh viên đăng ký, lấy vé QR & Gia nhập CLB (`n24dcpt015`):**
   - Vào **Sự Kiện** → chọn sự kiện → bấm **Xác nhận đăng ký** → vào **Hồ sơ → Sự kiện của tôi** để xem **Mã QR tham gia** (có nút phóng to & **Tải xuống PDF**).
   - Vào **Thông tin → CLB Kết Nối** → bấm **Đăng ký gia nhập CLB** → `bcn_ketnoi` vào **Thành viên & Tuyển quân** phê duyệt & phân ban.
4. **Điểm danh QR & Tự động cộng ĐRL (`bcn_ketnoi`):**
   - Vào **Quét QR Điểm danh** (`/admin/attendance`) → bấm **Mở phiên điểm danh QR** → quét bằng camera hoặc dán mã QR của `N24DCPT015` (thử quét lại lần 2 sẽ bị chặn `409`) → bấm **Chốt danh sách & Cộng ĐRL**.
5. **Tự chấm ĐRL 5 tiêu chí, Nộp Minh chứng & Duyệt 2 cấp (`n24dcpt015` → `bch_lcd` → `admin_doan`):**
   - `n24dcpt015` vào **Minh chứng** tải ảnh/PDF (≤ 5MB); vào **Điểm rèn luyện** thấy điểm QR đã tự cộng & khóa, chấm 5 tiêu chí theo Mẫu 01-PL2 (stepper cố định ở đáy màn hình) rồi bấm **Nộp phiếu** (có thể đổi kỳ sang `Học kỳ II (2025 - 2026)` để xem lại kết quả 86đ kỳ trước).
   - `bch_lcd` vào **Duyệt ĐRL & Minh chứng** (Split-screen xem trực tiếp ảnh/PDF minh chứng) → duyệt từng sinh viên trong lớp → bấm **Chuyển lớp lên Đoàn Học viện**.
   - `admin_doan` vào **Duyệt ĐRL & Minh chứng** bấm **Chốt chính thức cả lớp**, và xem **Quản trị Hệ thống & Dashboard** (thống kê KPI, biểu đồ phân bố ĐRL, cấu hình khung 100đ, quản lý tài khoản, nhật ký `audit_logs`, chuông thông báo).
