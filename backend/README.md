# Backend - QLCLB PTIT HCM (FastAPI)

## Yêu cầu
- Python 3.11+
- PostgreSQL đang chạy (local hoặc Docker)

## Cài đặt nhanh
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env        # sửa DATABASE_URL nếu cần
```

## Tạo DB & seed dữ liệu mẫu
```bash
# tạo database (chạy 1 lần, cần psql)
createdb qlclb
# hoặc: psql -U postgres -c "CREATE DATABASE qlclb;"

# seed (tự tạo bảng + dữ liệu mẫu)
python seed.py
```

## Chạy API
```bash
uvicorn app.main:app --reload --port 8000
```
- Health: http://localhost:8000/api/health
- Swagger: http://localhost:8000/docs

## Tài khoản test (mật khẩu: 123456)
| Username | Vai trò |
|---|---|
| admin_doan | ADMIN_DOAN (BCH Đoàn Học viện) |
| bch_lcd | BCH_LCD (Bí thư/LCĐ) |
| bcn_clb | BCN_CLB (Ban Chủ nhiệm CLB) |
| n24dcpt015 | SINH_VIEN (Trương Nguyễn Mỹ Hạnh, D24CQPT01-N) |
| n24dcpt001 | SINH_VIEN (Nguyễn Văn An, D24CQCE01-N) |
