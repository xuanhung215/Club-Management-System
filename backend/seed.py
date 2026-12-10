"""Seed dữ liệu mẫu PTIT HCM cho Ngày 1.
Chạy: cd backend && python seed.py
"""
from datetime import date, datetime, timedelta
from decimal import Decimal

from app.core.database import Base, SessionLocal, engine
from app.core.security import hash_password
from sqlalchemy import func
from app.models.models import (
    AuditLog, BaiDangCLB, BanChuyenMon, CauLacBo, ChiDoan, HoatDong,
    KyRenLuyen, SinhVien, TaiKhoan, TieuChiRenLuyen, VaiTro,
)


def get_or_create(db, model, where: dict, defaults: dict | None = None):
    obj = db.query(model).filter_by(**where).first()
    if obj:
        return obj, False
    payload = {**where, **(defaults or {})}
    obj = model(**payload)
    db.add(obj)
    db.flush()
    return obj, True


def run():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        # 1) Vai trò
        roles = {}
        for code, desc in [
            ("SINH_VIEN", "Sinh viên"),
            ("BCN_CLB", "Ban Chủ nhiệm CLB"),
            ("BCH_LCD", "BCH Liên chi đoàn / Bí thư Chi đoàn"),
            ("ADMIN_DOAN", "BCH Đoàn Học viện"),
        ]:
            r, _ = get_or_create(db, VaiTro, {"ten_vai_tro": code}, {"mo_ta": desc})
            roles[code] = r

        # 2) Tài khoản mẫu (password: 123456)
        pw = hash_password("123456")
        admin, _ = get_or_create(db, TaiKhoan, {"ten_dang_nhap": "admin_doan"}, {
            "mat_khau_bam": pw, "ma_vai_tro": roles["ADMIN_DOAN"].ma_vai_tro, "trang_thai": "HOAT_DONG",
        })
        bch_lcd_acc, _ = get_or_create(db, TaiKhoan, {"ten_dang_nhap": "bch_lcd"}, {
            "mat_khau_bam": pw, "ma_vai_tro": roles["BCH_LCD"].ma_vai_tro, "trang_thai": "HOAT_DONG",
        })
        bcn_clb_acc, _ = get_or_create(db, TaiKhoan, {"ten_dang_nhap": "bcn_clb"}, {
            "mat_khau_bam": pw, "ma_vai_tro": roles["BCN_CLB"].ma_vai_tro, "trang_thai": "HOAT_DONG",
        })
        sv_acc, _ = get_or_create(db, TaiKhoan, {"ten_dang_nhap": "n24dcpt015"}, {
            "mat_khau_bam": pw, "ma_vai_tro": roles["SINH_VIEN"].ma_vai_tro, "trang_thai": "HOAT_DONG",
        })
        sv2_acc, _ = get_or_create(db, TaiKhoan, {"ten_dang_nhap": "n24dcpt001"}, {
            "mat_khau_bam": pw, "ma_vai_tro": roles["SINH_VIEN"].ma_vai_tro, "trang_thai": "HOAT_DONG",
        })

        # 3) Chi đoàn
        cd1, _ = get_or_create(db, ChiDoan, {"ten": "D24CQPT01-N", "nam_hoc": "2024-2025"}, {
            "ma_bi_thu": bch_lcd_acc.ma_tai_khoan, "trang_thai": "HOAT_DONG",
        })
        cd2, _ = get_or_create(db, ChiDoan, {"ten": "D24CQCE01-N", "nam_hoc": "2024-2025"}, {
            "ma_bi_thu": bch_lcd_acc.ma_tai_khoan, "trang_thai": "HOAT_DONG",
        })

        # 4) Sinh viên mẫu
        sv, _ = get_or_create(db, SinhVien, {"mssv": "N24DCPT015"}, {
            "ma_tai_khoan": sv_acc.ma_tai_khoan, "ho_ten": "Trương Nguyễn Mỹ Hạnh",
            "email": "n24dcpt015@student.ptithcm.edu.vn", "so_dien_thoai": "0900000015",
            "ma_chi_doan": cd1.ma_chi_doan, "ngay_vao_doan": date(2021, 3, 26),
            "trang_thai_doan": "DANG_SINH_HOAT",
        })
        sv2, _ = get_or_create(db, SinhVien, {"mssv": "N24DCPT001"}, {
            "ma_tai_khoan": sv2_acc.ma_tai_khoan, "ho_ten": "Nguyễn Văn An",
            "email": "n24dcpt001@student.ptithcm.edu.vn", "so_dien_thoai": "0900000001",
            "ma_chi_doan": cd2.ma_chi_doan, "trang_thai_doan": "DANG_SINH_HOAT",
        })

        # 5) CLB mẫu (theo PDF)
        clubs_data = [
            ("CLB Kết Nối", "Sứ mệnh: Kết nối sinh viên PTIT.", "Tổ chức hoạt động kết nối, hỗ trợ sinh viên.",
             "Kết nối - Sẻ chia - Trưởng thành", "HOC_THUAT"),
            ("CLB Truyền Thông C.MC", "Sứ mệnh: Lan tỏa hình ảnh sinh viên PTIT.", "Sản xuất nội dung truyền thông, tổ chức workshop.",
             "Sáng tạo không giới hạn", "TRUYEN_THONG"),
            ("CLB 37 Độ Sinh Viên", "Sứ mệnh: Điểm tựa tinh thần cho sinh viên.", "Tổ chức hoạt động thiện nguyện, hỗ trợ cộng đồng.",
             "Ấm áp yêu thương", "TINH_NGUYEN"),
            ("LCĐ Công Nghệ Đa Phương Tiện", "Sứ mệnh: Phát triển kỹ năng công nghệ đa phương tiện.", "Tổ chức học thuật, dự án đa phương tiện.",
             "Sáng tạo đa phương tiện", "HOC_THUAT"),
        ]
        clubs = []
        for ten, su_menh, nhiem_vu, slogan, loai in clubs_data:
            c, _ = get_or_create(db, CauLacBo, {"ten": ten}, {
                "mo_ta": su_menh, "su_menh": su_menh, "nhiem_vu": nhiem_vu,
                "slogan": slogan, "loai_hinh": loai, "trang_thai": "HOAT_DONG",
            })
            clubs.append(c)

        # Ban chuyên môn cho CLB C.MC
        for ban in ["Ban Nội dung", "Ban Kỹ thuật", "Ban Hậu cần"]:
            get_or_create(db, BanChuyenMon, {"ma_clb": clubs[1].ma_clb, "ten_ban": ban}, {"mo_ta": f"{ban} của CLB C.MC"})

        # 6) Kỳ rèn luyện + 5 tiêu chí (tổng = 100)
        ky, _ = get_or_create(db, KyRenLuyen, {"ten": "Học kỳ I (2024 - 2025)", "nam_hoc": "2024-2025", "hoc_ky": "HK1"}, {
            "trang_thai": "MO",
        })
        criteria = [
            (1, "Đánh giá về ý thức tham gia học tập", Decimal("20.00")),
            (2, "Đánh giá về ý thức chấp hành nội quy", Decimal("25.00")),
            (3, "Đánh giá về ý thức tham gia phong trào", Decimal("20.00")),
            (4, "Đánh giá về ý thức công dân", Decimal("25.00")),
            (5, "Đánh giá về ý thức và kết quả tham gia Câu lạc bộ", Decimal("10.00")),
        ]
        for thu_tu, ten, diem in criteria:
            get_or_create(db, TieuChiRenLuyen, {"ma_ky_ren_luyen": ky.ma_ky_ren_luyen, "thu_tu": thu_tu}, {
                "ten": ten, "diem_toi_da": diem, "mo_ta": f"Tiêu chí {thu_tu}",
            })

        # 7) Bài đăng mẫu trang chủ
        get_or_create(db, BaiDangCLB, {"tieu_de": "RECAP | MỘT KHỞI ĐẦU RỰC RỠ"}, {
            "ma_clb": clubs[1].ma_clb, "ma_nguoi_tao": bcn_clb_acc.ma_tai_khoan,
            "noi_dung": "Chuỗi Workshop Hướng sao cho đúng mùa 3 đã khép lại thành công tốt đẹp.",
            "trang_thai": "DA_DANG",
        })

        # 8) Audit log khởi tạo
        get_or_create(db, AuditLog, {"hanh_dong": "SEED", "doi_tuong": "HE_THONG", "ma_doi_tuong": "INIT"}, {
            "ma_nguoi_thuc_hien": admin.ma_tai_khoan, "chi_tiet": "Khởi tạo dữ liệu mẫu PTIT HCM",
        })

        db.commit()

        total = db.query(func.sum(TieuChiRenLuyen.diem_toi_da)).filter(
            TieuChiRenLuyen.ma_ky_ren_luyen == ky.ma_ky_ren_luyen
        ).scalar()
        print("Seed xong.")
        print(f"- Vai trò: {db.query(VaiTro).count()}")
        print(f"- Tài khoản: {db.query(TaiKhoan).count()}")
        print(f"- Chi đoàn: {db.query(ChiDoan).count()}")
        print(f"- Sinh viên: {db.query(SinhVien).count()}")
        print(f"- CLB: {db.query(CauLacBo).count()}")
        print(f"- Kỳ rèn luyện: {ky.ten} (tong diem toi da = {total})")
        print("Tài khoản test (mật khẩu 123456): admin_doan / bch_lcd / bcn_clb / n24dcpt015")
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


if __name__ == "__main__":
    run()
