"""Seed dữ liệu khởi tạo sạch cho Hệ thống Quản lý CLB & ĐRL — PTIT HCM.
Chạy: cd backend && .venv/bin/python seed.py

Bao gồm:
- 4 Vai trò (SINH_VIEN, BCN_CLB, BCH_LCD, ADMIN_DOAN)
- 1 tài khoản BCH Đoàn Học viện (admin_doan)
- 8 Liên Chi đoàn (2026-2027) kèm 8 tài khoản BCH_LCD
- 5 Câu lạc bộ / Đội kèm 5 tài khoản BCN_CLB
- 2 Học kỳ rèn luyện: HK II (2025 - 2026) [Đã đóng] & HK I (2026 - 2027) [Đang mở], mỗi kỳ 5 tiêu chí chuẩn Mẫu 01-PL2 (tổng 100 điểm)
- KHÔNG có sinh viên mẫu, sự kiện mẫu, bài đăng mẫu hay bảng ĐRL mẫu.
"""
from decimal import Decimal
from sqlalchemy import text

from app.core.database import Base, SessionLocal, engine
from app.core.security import hash_password
from app.models.models import (
    CauLacBo,
    ChiDoan,
    KyRenLuyen,
    TaiKhoan,
    TieuChiRenLuyen,
    VaiTro,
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


STANDARD_CRITERIA = [
    (1, "Đánh giá về ý thức tham gia học tập", Decimal("20"), "Đi học đầy đủ, kết quả học tập, quy chế thi, NCKH"),
    (2, "Đánh giá về ý thức chấp hành nội quy, quy chế, quy định trong Học viện", Decimal("25"), "Chấp hành nội quy, quy chế, pháp luật"),
    (3, "Đánh giá về ý thức tham gia hoạt động chính trị, xã hội, văn hóa, văn nghệ, thể thao", Decimal("20"), "Tham gia hoạt động Đoàn - Hội, tình nguyện, ngoại khóa"),
    (4, "Đánh giá về ý thức công dân trong quan hệ cộng đồng", Decimal("25"), "Chủ trương Đảng, chính sách pháp luật, tinh thần tương thân tương ái"),
    (5, "Đánh giá về ý thức và kết quả khi tham gia công tác cán bộ lớp, đoàn thể, CLB", Decimal("10"), "Cán bộ lớp, BCH Đoàn - Hội, thành viên tích cực CLB"),
]


def run():
    Base.metadata.create_all(bind=engine)
    with engine.begin() as conn:
        conn.execute(text("ALTER TABLE cau_lac_bo ADD COLUMN IF NOT EXISTS ma_chu_nhiem BIGINT"))
        conn.execute(text("ALTER TABLE tai_khoan ADD COLUMN IF NOT EXISTS email VARCHAR(255)"))
        conn.execute(text("ALTER TABLE bai_dang_clb ALTER COLUMN ma_clb DROP NOT NULL"))
        conn.execute(text("ALTER TABLE bai_dang_clb ADD COLUMN IF NOT EXISTS ma_chi_doan BIGINT"))
        conn.execute(text("ALTER TABLE hoat_dong ADD COLUMN IF NOT EXISTS kinh_phi_du_kien NUMERIC(14, 0)"))
        conn.execute(text("ALTER TABLE hoat_dong ADD COLUMN IF NOT EXISTS teptin_ke_hoach_url VARCHAR(500)"))

    db = SessionLocal()
    try:
        db.execute(text("ALTER TABLE don_gia_nhap_clb DROP CONSTRAINT IF EXISTS uq_don_gia_nhap"))
        db.execute(
            text(
                "CREATE UNIQUE INDEX IF NOT EXISTS uq_don_gia_nhap_cho_duyet "
                "ON don_gia_nhap_clb (ma_sinh_vien, ma_clb) WHERE trang_thai = 'CHO_DUYET'"
            )
        )
        db.flush()

        # 1) 4 Vai trò hệ thống
        roles = {}
        for code, desc in [
            ("SINH_VIEN", "Sinh viên"),
            ("BCN_CLB", "Ban Chủ nhiệm CLB"),
            ("BCH_LCD", "BCH Liên Chi đoàn"),
            ("ADMIN_DOAN", "BCH Đoàn Học viện"),
        ]:
            r, _ = get_or_create(db, VaiTro, {"ten_vai_tro": code}, {"mo_ta": desc})
            roles[code] = r

        pw = hash_password("123456")

        # 2) 1 Tài khoản BCH Đoàn Học viện (ADMIN_DOAN)
        get_or_create(
            db,
            TaiKhoan,
            {"ten_dang_nhap": "admin_doan"},
            {
                "email": "doan@ptithcm.edu.vn",
                "mat_khau_bam": pw,
                "ma_vai_tro": roles["ADMIN_DOAN"].ma_vai_tro,
                "trang_thai": "HOAT_DONG",
            },
        )

        # 3) 8 Liên Chi đoàn (2026-2027) + 8 Tài khoản BCH_LCD
        lcd_seed = [
            ("LCĐ Công nghệ Đa phương tiện", "bch_lcd_dpt", "lcd.dpt@ptithcm.edu.vn"),
            ("LCĐ Công nghệ Thông tin", "bch_lcd_cntt", "lcd.cntt@ptithcm.edu.vn"),
            ("LCĐ An toàn Thông tin", "bch_lcd_attt", "lcd.attt@ptithcm.edu.vn"),
            ("LCĐ Marketing", "bch_lcd_mkt", "lcd.mkt@ptithcm.edu.vn"),
            ("LCĐ Kế toán", "bch_lcd_kt", "lcd.kt@ptithcm.edu.vn"),
            ("LCĐ Điện tử", "bch_lcd_dt", "lcd.dt@ptithcm.edu.vn"),
            ("LCĐ Viễn thông", "bch_lcd_vt", "lcd.vt@ptithcm.edu.vn"),
            ("LCĐ Quản trị kinh doanh", "bch_lcd_qtkd", "lcd.qtkd@ptithcm.edu.vn"),
        ]
        for ten_lcd, username, email in lcd_seed:
            acc, _ = get_or_create(
                db,
                TaiKhoan,
                {"ten_dang_nhap": username},
                {
                    "email": email,
                    "mat_khau_bam": pw,
                    "ma_vai_tro": roles["BCH_LCD"].ma_vai_tro,
                    "trang_thai": "HOAT_DONG",
                },
            )
            cd, _ = get_or_create(
                db,
                ChiDoan,
                {"ten": ten_lcd, "nam_hoc": "2026-2027"},
                {"ma_bi_thu": acc.ma_tai_khoan, "trang_thai": "HOAT_DONG"},
            )
            if not cd.ma_bi_thu:
                cd.ma_bi_thu = acc.ma_tai_khoan

        # 4) 5 Câu lạc bộ / Đội + 5 Tài khoản BCN_CLB
        clubs_seed = [
            (
                "CLB Kết Nối",
                "TINH_NGUYEN",
                "Kết nối - Sẻ chia - Trưởng thành",
                "Sứ mệnh: Kết nối sinh viên PTIT HCM và lan tỏa giá trị cộng đồng.",
                "Tổ chức các hoạt động kết nối, thiện nguyện và hỗ trợ tân sinh viên.",
                "bcn_ketnoi",
                "clb.ketnoi@ptithcm.edu.vn",
            ),
            (
                "CLB Truyền Thông C.MC",
                "TRUYEN_THONG",
                "Sáng tạo không giới hạn",
                "Sứ mệnh: Lan tỏa hình ảnh năng động của sinh viên PTIT HCM.",
                "Sản xuất nội dung truyền thông, thiết kế, nhiếp ảnh và tổ chức sự kiện.",
                "bcn_cmc",
                "clb.cmc@ptithcm.edu.vn",
            ),
            (
                "CLB 37 Độ Sinh Viên",
                "TINH_NGUYEN",
                "Ấm áp yêu thương",
                "Sứ mệnh: Điểm tựa tinh thần và lan tỏa yêu thương đến cộng đồng.",
                "Tổ chức các chiến dịch tình nguyện, công tác xã hội và hỗ trợ sinh viên.",
                "bcn_37do",
                "clb.37do@ptithcm.edu.vn",
            ),
            (
                "Đội Văn Nghệ",
                "VAN_HOA",
                "Cháy hết mình cùng đam mê nghệ thuật",
                "Sứ mệnh: Nuôi dưỡng tài năng và đời sống tinh thần sinh viên PTIT HCM.",
                "Tập luyện và biểu diễn ca múa nhạc trong các sự kiện của Học viện.",
                "bcn_vannghe",
                "doi.vannghe@ptithcm.edu.vn",
            ),
            (
                "CLB Võ thuật Vovinam",
                "THE_THAO",
                "Rèn thể lực - Luyện ý chí - Sống nhân văn",
                "Sứ mệnh: Rèn luyện sức khỏe, bản lĩnh và tinh thần võ đạo cho sinh viên.",
                "Tổ chức tập luyện định kỳ, giao lưu và thi đấu giải Vovinam sinh viên.",
                "bcn_vovinam",
                "clb.vovinam@ptithcm.edu.vn",
            ),
        ]
        for ten_clb, loai_hinh, slogan, su_menh, nhiem_vu, username, email in clubs_seed:
            acc, _ = get_or_create(
                db,
                TaiKhoan,
                {"ten_dang_nhap": username},
                {
                    "email": email,
                    "mat_khau_bam": pw,
                    "ma_vai_tro": roles["BCN_CLB"].ma_vai_tro,
                    "trang_thai": "HOAT_DONG",
                },
            )
            clb, _ = get_or_create(
                db,
                CauLacBo,
                {"ten": ten_clb},
                {
                    "loai_hinh": loai_hinh,
                    "slogan": slogan,
                    "su_menh": su_menh,
                    "nhiem_vu": nhiem_vu,
                    "mo_ta": f"{su_menh} {nhiem_vu}",
                    "ma_chu_nhiem": acc.ma_tai_khoan,
                    "trang_thai": "HOAT_DONG",
                },
            )
            if not clb.ma_chu_nhiem:
                clb.ma_chu_nhiem = acc.ma_tai_khoan

        # 5) 2 Học kỳ rèn luyện (HK II 2025-2026 [DONG] & HK I 2026-2027 [MO]) + 5 Tiêu chí Mẫu 01-PL2
        for ten_ky, nam_hoc, hoc_ky, trang_thai in [
            ("Học kỳ II (2025 - 2026)", "2025-2026", "HK2", "DONG"),
            ("Học kỳ I (2026 - 2027)", "2026-2027", "HK1", "MO"),
        ]:
            ky, _ = get_or_create(
                db,
                KyRenLuyen,
                {"ten": ten_ky},
                {"nam_hoc": nam_hoc, "hoc_ky": hoc_ky, "trang_thai": trang_thai},
            )
            for thu_tu, ten_tc, max_pts, mo_ta in STANDARD_CRITERIA:
                get_or_create(
                    db,
                    TieuChiRenLuyen,
                    {"ma_ky_ren_luyen": ky.ma_ky_ren_luyen, "thu_tu": thu_tu},
                    {"ten": ten_tc, "diem_toi_da": max_pts, "mo_ta": mo_ta},
                )

        db.commit()
        print("SEED CLEAN INITIAL DATA OK! (1 Admin + 8 LCD + 5 CLB + 2 Terms, 0 sample students/events/posts/DRL)")
    finally:
        db.close()


if __name__ == "__main__":
    run()
