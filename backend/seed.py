"""Seed dữ liệu mẫu PTIT HCM cho Ngày 1.
Chạy: cd backend && python seed.py
"""
from datetime import date, datetime, timedelta
from decimal import Decimal
import json

from app.core.database import Base, SessionLocal, engine
from app.core.security import hash_password
from sqlalchemy import func, text
from app.models.models import (
    AuditLog, BaiDangCLB, BanChuyenMon, CauLacBo, ChiDoan, ChiTietDiemRenLuyen,
    DiemRenLuyen, HoatDong, KyRenLuyen, SinhVien, TaiKhoan, ThanhVienCLB,
    TieuChiRenLuyen, VaiTro,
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
        # Cập nhật constraint bảng don_gia_nhap_clb nếu DB cũ đã tạo trước đó
        db.execute(text("ALTER TABLE don_gia_nhap_clb DROP CONSTRAINT IF EXISTS uq_don_gia_nhap"))
        db.execute(text(
            "CREATE UNIQUE INDEX IF NOT EXISTS uq_don_gia_nhap_cho_duyet "
            "ON don_gia_nhap_clb (ma_sinh_vien, ma_clb) WHERE trang_thai = 'CHO_DUYET'"
        ))
        db.flush()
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
            "email": "doan@ptithcm.edu.vn", "mat_khau_bam": pw, "ma_vai_tro": roles["ADMIN_DOAN"].ma_vai_tro, "trang_thai": "HOAT_DONG",
        })
        bch_lcd_acc, _ = get_or_create(db, TaiKhoan, {"ten_dang_nhap": "bch_lcd"}, {
            "email": "bch.lcd.cntt@student.ptithcm.edu.vn", "mat_khau_bam": pw, "ma_vai_tro": roles["BCH_LCD"].ma_vai_tro, "trang_thai": "HOAT_DONG",
        })
        bch_lcd2_acc, _ = get_or_create(db, TaiKhoan, {"ten_dang_nhap": "bch_lcd_2"}, {
            "email": "bch.lcd.kt@student.ptithcm.edu.vn", "mat_khau_bam": pw, "ma_vai_tro": roles["BCH_LCD"].ma_vai_tro, "trang_thai": "HOAT_DONG",
        })
        bcn_clb_acc, _ = get_or_create(db, TaiKhoan, {"ten_dang_nhap": "bcn_clb"}, {
            "email": "n24dcpt099@student.ptithcm.edu.vn", "mat_khau_bam": pw, "ma_vai_tro": roles["BCN_CLB"].ma_vai_tro, "trang_thai": "HOAT_DONG",
        })
        bcn_ketnoi_acc, _ = get_or_create(db, TaiKhoan, {"ten_dang_nhap": "bcn_ketnoi"}, {
            "email": "n24dcpt098@student.ptithcm.edu.vn", "mat_khau_bam": pw, "ma_vai_tro": roles["BCN_CLB"].ma_vai_tro, "trang_thai": "HOAT_DONG",
        })
        sv_acc, _ = get_or_create(db, TaiKhoan, {"ten_dang_nhap": "n24dcpt015"}, {
            "email": "n24dcpt015@student.ptithcm.edu.vn", "mat_khau_bam": pw, "ma_vai_tro": roles["SINH_VIEN"].ma_vai_tro, "trang_thai": "HOAT_DONG",
        })
        sv2_acc, _ = get_or_create(db, TaiKhoan, {"ten_dang_nhap": "n24dcpt001"}, {
            "email": "n24dcpt001@student.ptithcm.edu.vn", "mat_khau_bam": pw, "ma_vai_tro": roles["SINH_VIEN"].ma_vai_tro, "trang_thai": "HOAT_DONG",
        })

        # 3) Liên Chi đoàn (8 LCĐ PTIT HCM)
        cd1, _ = get_or_create(db, ChiDoan, {"ten": "LCĐ Công nghệ Đa phương tiện", "nam_hoc": "2026-2027"}, {
            "ma_bi_thu": bch_lcd_acc.ma_tai_khoan, "trang_thai": "HOAT_DONG",
        })
        cd2, _ = get_or_create(db, ChiDoan, {"ten": "LCĐ Công nghệ Thông tin", "nam_hoc": "2026-2027"}, {
            "ma_bi_thu": bch_lcd2_acc.ma_tai_khoan, "trang_thai": "HOAT_DONG",
        })
        if cd2.ma_bi_thu != bch_lcd2_acc.ma_tai_khoan:
            cd2.ma_bi_thu = bch_lcd2_acc.ma_tai_khoan
        for lcd_name in [
            "LCĐ An toàn Thông tin",
            "LCĐ Marketing",
            "LCĐ Kế toán",
            "LCĐ Điện tử",
            "LCĐ Viễn thông",
            "LCĐ Quản trị kinh doanh",
        ]:
            get_or_create(db, ChiDoan, {"ten": lcd_name, "nam_hoc": "2026-2027"}, {"trang_thai": "HOAT_DONG"})

        # 4) Sinh viên mẫu (bao gồm hồ sơ cho BCN CLB để gắn ma_clb)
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
        sv_bcn, _ = get_or_create(db, SinhVien, {"mssv": "N24DCPT099"}, {
            "ma_tai_khoan": bcn_clb_acc.ma_tai_khoan, "ho_ten": "Trần Minh Quân",
            "email": "n24dcpt099@student.ptithcm.edu.vn", "so_dien_thoai": "0900000099",
            "ma_chi_doan": cd1.ma_chi_doan, "ngay_vao_doan": date(2020, 3, 26),
            "trang_thai_doan": "DANG_SINH_HOAT",
        })
        sv_bcn_ketnoi, _ = get_or_create(db, SinhVien, {"mssv": "N24DCPT098"}, {
            "ma_tai_khoan": bcn_ketnoi_acc.ma_tai_khoan, "ho_ten": "Lê Hoàng Nam",
            "email": "n24dcpt098@student.ptithcm.edu.vn", "so_dien_thoai": "0900000098",
            "ma_chi_doan": cd1.ma_chi_doan, "ngay_vao_doan": date(2020, 3, 26),
            "trang_thai_doan": "DANG_SINH_HOAT",
        })

        # 5) CLB mẫu (theo PDF)
        clubs_data = [
            ("CLB Kết Nối", "Sứ mệnh: Kết nối sinh viên PTIT.", "Tổ chức hoạt động kết nối, hỗ trợ sinh viên.",
             "Kết nối - Sẻ chia - Trưởng thành", "HOC_THUAT"),
            ("CLB Truyền Thông C.MC", "Sứ mệnh: Lan tỏa hình ảnh sinh viên PTIT.", "Sản xuất nội dung truyền thông, tổ chức workshop.",
             "Sáng tạo không giới hạn", "TRUYEN_THONG"),
            ("CLB 37 Độ Sinh Viên", "Sứ mệnh: Điểm tựa tinh thần cho sinh viên.", "Tổ chức hoạt động thiện nguyện, hỗ trợ cộng đồng.",
             "Ấm áp yêu thương", "TINH_NGUYEN"),
        ]
        clubs = []
        for ten, su_menh, nhiem_vu, slogan, loai in clubs_data:
            c, _ = get_or_create(db, CauLacBo, {"ten": ten}, {
                "mo_ta": su_menh, "su_menh": su_menh, "nhiem_vu": nhiem_vu,
                "slogan": slogan, "loai_hinh": loai, "trang_thai": "HOAT_DONG",
            })
            clubs.append(c)

        # Ban chuyên môn cho CLB Kết Nối
        ketnoi_bans = {}
        for ban, desc in [
            ("Ban Điều hành", "Điều phối chung hoạt động, kế hoạch và nhân sự CLB Kết Nối."),
            ("Ban Sự kiện", "Lên ý tưởng, tổ chức chương trình kết nối và hoạt động sinh viên."),
            ("Ban Truyền thông", "Quản lý fanpage, thiết kế ấn phẩm và lan tỏa hoạt động CLB."),
            ("Ban Đối ngoại", "Kết nối nhà tài trợ, đối tác và các CLB/Đội/Nhóm trong trường."),
        ]:
            b_obj, _ = get_or_create(db, BanChuyenMon, {"ma_clb": clubs[0].ma_clb, "ten_ban": ban}, {"mo_ta": desc})
            ketnoi_bans[ban] = b_obj

        # Ban chuyên môn cho CLB C.MC
        cmc_bans = {}
        for ban in ["Ban Điều hành", "Ban Nội dung", "Ban Kỹ thuật", "Ban Hậu cần"]:
            b_obj, _ = get_or_create(db, BanChuyenMon, {"ma_clb": clubs[1].ma_clb, "ten_ban": ban}, {"mo_ta": f"{ban} của CLB C.MC"})
            cmc_bans[ban] = b_obj

        # Thành viên mẫu cho CLB
        get_or_create(db, ThanhVienCLB, {"ma_sinh_vien": sv_bcn_ketnoi.ma_sinh_vien, "ma_clb": clubs[0].ma_clb}, {
            "ma_ban": ketnoi_bans["Ban Điều hành"].ma_ban, "chuc_vu": "Chủ nhiệm CLB",
            "trang_thai": "DANG_HOAT_DONG", "ngay_tham_gia": date(2023, 9, 1),
        })
        get_or_create(db, ThanhVienCLB, {"ma_sinh_vien": sv_bcn.ma_sinh_vien, "ma_clb": clubs[1].ma_clb}, {
            "ma_ban": cmc_bans["Ban Điều hành"].ma_ban, "chuc_vu": "Chủ nhiệm CLB",
            "trang_thai": "DANG_HOAT_DONG", "ngay_tham_gia": date(2023, 9, 1),
        })
        get_or_create(db, ThanhVienCLB, {"ma_sinh_vien": sv.ma_sinh_vien, "ma_clb": clubs[1].ma_clb}, {
            "ma_ban": cmc_bans["Ban Nội dung"].ma_ban, "chuc_vu": "Thành viên",
            "trang_thai": "DANG_HOAT_DONG", "ngay_tham_gia": date(2024, 10, 1),
        })
        get_or_create(db, ThanhVienCLB, {"ma_sinh_vien": sv2.ma_sinh_vien, "ma_clb": clubs[0].ma_clb}, {
            "chuc_vu": "Thành viên", "trang_thai": "DANG_HOAT_DONG", "ngay_tham_gia": date(2024, 10, 5),
        })

        # 6) Kỳ rèn luyện + 5 tiêu chí (tổng = 100)
        # Đóng kỳ cũ 2024-2025 nếu còn mở từ seed ban đầu
        db.query(KyRenLuyen).filter(KyRenLuyen.nam_hoc == "2024-2025").update({"trang_thai": "DONG"})

        # Kỳ trước (đã đóng) để sinh viên xem lại kết quả ĐRL kỳ cũ
        ky_prev, _ = get_or_create(db, KyRenLuyen, {"ten": "Học kỳ II (2025 - 2026)", "nam_hoc": "2025-2026", "hoc_ky": "HK2"}, {
            "trang_thai": "DONG",
        })
        ky_prev.trang_thai = "DONG"

        # Kỳ hiện tại đang mở: Học kỳ I (2026 - 2027)
        ky, _ = get_or_create(db, KyRenLuyen, {"ten": "Học kỳ I (2026 - 2027)", "nam_hoc": "2026-2027", "hoc_ky": "HK1"}, {
            "trang_thai": "MO",
        })
        ky.trang_thai = "MO"

        criteria = [
            (1, "Đánh giá về ý thức tham gia học tập", Decimal("20.00")),
            (2, "Đánh giá về ý thức chấp hành nội quy", Decimal("25.00")),
            (3, "Đánh giá về ý thức tham gia phong trào", Decimal("20.00")),
            (4, "Đánh giá về ý thức công dân", Decimal("25.00")),
            (5, "Đánh giá về ý thức và kết quả tham gia Câu lạc bộ", Decimal("10.00")),
        ]
        tc_objs = {}
        tc_prev_objs = {}
        for thu_tu, ten, diem in criteria:
            tc, _ = get_or_create(db, TieuChiRenLuyen, {"ma_ky_ren_luyen": ky.ma_ky_ren_luyen, "thu_tu": thu_tu}, {
                "ten": ten, "diem_toi_da": diem, "mo_ta": f"Tiêu chí {thu_tu}",
            })
            tc_objs[thu_tu] = tc
            tc_p, _ = get_or_create(db, TieuChiRenLuyen, {"ma_ky_ren_luyen": ky_prev.ma_ky_ren_luyen, "thu_tu": thu_tu}, {
                "ten": ten, "diem_toi_da": diem, "mo_ta": f"Tiêu chí {thu_tu}",
            })
            tc_prev_objs[thu_tu] = tc_p

        # Kết quả ĐRL mẫu kỳ trước (Học kỳ II 2025-2026, đã chốt 86đ - Tốt) cho SV N24DCPT015
        drl_prev, _ = get_or_create(
            db,
            DiemRenLuyen,
            {"ma_sinh_vien": sv.ma_sinh_vien, "ma_ky_ren_luyen": ky_prev.ma_ky_ren_luyen},
            {
                "tong_diem": Decimal("86.00"),
                "xep_loai": "Tốt",
                "trang_thai": "DA_CHOT",
                "ma_nguoi_xac_nhan": admin.ma_tai_khoan,
                "thoi_diem_xac_nhan": datetime(2026, 6, 15, 10, 0),
            },
        )
        prev_scores = [
            (1, Decimal("18.00"), {"1.1": 3, "1.2": 8, "1.2b": 0, "1.3": 4, "1.4": 2, "1.5": 1}),
            (2, Decimal("23.00"), {"2.1": 15, "2.2": 5, "2.3": 3}),
            (3, Decimal("16.00"), {"3.1": 8, "3.2": 3, "3.3": 2, "3.4": 3, "3.5": 0}),
            (4, Decimal("22.00"), {"4.1": 8, "4.2": 4, "4.3": 5, "4.4": 5, "4.5": 0, "4.6": 0}),
            (5, Decimal("7.00"), {"5.1": 4, "5.2": 3, "5.3": 0}),
        ]
        for tt, pt, sub_map in prev_scores:
            ct, _ = get_or_create(
                db,
                ChiTietDiemRenLuyen,
                {
                    "ma_bang_diem": drl_prev.ma_bang_diem,
                    "ma_tieu_chi": tc_prev_objs[tt].ma_tieu_chi,
                    "loai_nguon_diem": "TU_CHAM",
                },
                {
                    "diem_tu_danh_gia": pt,
                    "diem_duoc_xac_nhan": pt,
                    "ma_nguoi_xac_nhan": admin.ma_tai_khoan,
                    "chi_tiet_muc": json.dumps(sub_map, ensure_ascii=False),
                },
            )
            if not ct.chi_tiet_muc:
                ct.chi_tiet_muc = json.dumps(sub_map, ensure_ascii=False)

        # Sự kiện mẫu cho CLB C.MC
        now = datetime.now()
        get_or_create(db, HoatDong, {"ten": "Workshop Hướng sao cho đúng - Mùa 3", "ma_clb": clubs[1].ma_clb}, {
            "ma_nguoi_tao": bcn_clb_acc.ma_tai_khoan,
            "mo_ta": "Chuỗi workshop chia sẻ kỹ năng truyền thông, thiết kế và định hướng nghề nghiệp cho sinh viên PTIT.",
            "thoi_gian_bat_dau": now + timedelta(days=5),
            "thoi_gian_ket_thuc": now + timedelta(days=5, hours=3),
            "dia_diem": "Hội trường A - PTIT HCM",
            "mo_dang_ky": True,
            "han_dang_ky": now + timedelta(days=4),
            "so_luong_toi_da": 150,
            "diem_ren_luyen_quy_doi": Decimal("5.00"),
            "ma_ky_ren_luyen": ky.ma_ky_ren_luyen,
            "ma_tieu_chi": tc_objs[5].ma_tieu_chi,
            "trang_thai": "DA_DANG_TAI",
        })
        get_or_create(db, HoatDong, {"ten": "Talkshow Tư duy Sáng tạo Nội dung Số", "ma_clb": clubs[1].ma_clb}, {
            "ma_nguoi_tao": bcn_clb_acc.ma_tai_khoan,
            "mo_ta": "Giao lưu cùng diễn giả khách mời về quy trình sản xuất nội dung số chuyên nghiệp.",
            "thoi_gian_bat_dau": now - timedelta(hours=1),
            "thoi_gian_ket_thuc": now + timedelta(hours=2),
            "dia_diem": "Phòng 2B01 - PTIT HCM",
            "mo_dang_ky": True,
            "han_dang_ky": now - timedelta(hours=2),
            "so_luong_toi_da": 80,
            "diem_ren_luyen_quy_doi": Decimal("3.00"),
            "ma_ky_ren_luyen": ky.ma_ky_ren_luyen,
            "ma_tieu_chi": tc_objs[3].ma_tieu_chi,
            "trang_thai": "DANG_DIEN_RA",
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
        print("Tài khoản test (mật khẩu 123456): admin_doan / bch_lcd / bcn_clb (C.MC) / bcn_ketnoi (CLB Kết Nối) / n24dcpt015")
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


if __name__ == "__main__":
    run()
