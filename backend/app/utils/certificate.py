from datetime import date
from html import escape
from pathlib import Path
import uuid

CERT_DIR = Path(__file__).resolve().parents[2] / "uploads" / "certificates"


def generate_certificate_svg(
    *,
    event_id: int,
    student_id: int,
    student_name: str,
    mssv: str,
    event_name: str,
    unit_name: str,
    event_date: str,
    location: str,
    points: float,
) -> tuple[str, str, str]:
    """Generate a crisp vector SVG Electronic Certificate saved under uploads/certificates/.

    Returns (relative_url, filename, verification_code).
    """
    CERT_DIR.mkdir(parents=True, exist_ok=True)
    cert_code = f"PTIT-GCN-{event_id}-{student_id}-{uuid.uuid4().hex[:6].upper()}"
    filename = f"gcn_ev{event_id}_sv{student_id}.svg"
    out_path = CERT_DIR / filename

    s_name = escape(student_name)
    s_mssv = escape(mssv)
    s_event = escape(event_name)
    s_unit = escape(unit_name)
    s_date = escape(event_date)
    s_loc = escape(location or "PTIT Cơ sở tại TP.HCM")
    s_pts = f"+{points:g}" if points > 0 else "0"
    today_str = date.today().strftime("%d/%m/%Y")

    svg = f"""<svg xmlns="http://www.w3.org/2000/svg" width="1120" height="790" viewBox="0 0 1120 790">
  <defs>
    <linearGradient id="bgGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#FFFDFB"/>
      <stop offset="100%" stop-color="#FFF5F5"/>
    </linearGradient>
    <linearGradient id="redBar" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#8B1519"/>
      <stop offset="50%" stop-color="#A61D21"/>
      <stop offset="100%" stop-color="#8B1519"/>
    </linearGradient>
  </defs>

  <rect width="1120" height="790" fill="url(#bgGrad)"/>
  <rect x="24" y="24" width="1072" height="742" fill="none" stroke="#A61D21" stroke-width="6" rx="14"/>
  <rect x="38" y="38" width="1044" height="714" fill="none" stroke="#D4AF37" stroke-width="2" rx="10"/>

  <!-- Top Header Banner -->
  <rect x="38" y="38" width="1044" height="118" fill="url(#redBar)" rx="8"/>
  <text x="560" y="82" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="18" font-weight="700" fill="#FAD7D7" letter-spacing="2">
    HỌC VIỆN CÔNG NGHỆ BƯU CHÍNH VIỄN THÔNG — CƠ SỞ TẠI TP. HỒ CHÍ MINH
  </text>
  <text x="560" y="122" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="22" font-weight="800" fill="#FFFFFF" letter-spacing="1.5">
    ĐOÀN THANH NIÊN — {s_unit.upper()}
  </text>

  <!-- Title -->
  <text x="560" y="222" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="44" font-weight="700" fill="#A61D21" letter-spacing="3">
    GIẤY CHỨNG NHẬN
  </text>
  <text x="560" y="256" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="18" font-weight="700" fill="#555555" letter-spacing="2">
    THAM GIA HOẠT ĐỘNG PHONG TRÀO &amp; RÈN LUYỆN SINH VIÊN
  </text>
  <line x1="360" y1="274" x2="760" y2="274" stroke="#D4AF37" stroke-width="2.5"/>

  <!-- Recipient -->
  <text x="560" y="322" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="18" fill="#444444">
    Trân trọng chứng nhận sinh viên:
  </text>
  <text x="560" y="378" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="42" font-weight="700" fill="#1F2937">
    {s_name}
  </text>
  <text x="560" y="414" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="20" font-weight="700" fill="#A61D21">
    Mã số sinh viên: {s_mssv}
  </text>

  <!-- Event Details -->
  <text x="560" y="466" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="18" fill="#444444">
    Đã tham gia tích cực và hoàn thành điểm danh hoạt động:
  </text>
  <text x="560" y="510" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="26" font-weight="800" fill="#111827">
    “{s_event}”
  </text>
  <text x="560" y="548" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="16" fill="#4B5563">
    Thời gian: {s_date}   |   Địa điểm: {s_loc}
  </text>

  <!-- DRL Badge -->
  <rect x="395" y="572" width="330" height="44" rx="22" fill="#FAD7D7" stroke="#A61D21" stroke-width="1.5"/>
  <text x="560" y="600" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="18" font-weight="800" fill="#8B1519">
    ĐIỂM RÈN LUYỆN QUY ĐỔI: {s_pts} ĐIỂM
  </text>

  <!-- Footer / Signature & Verification -->
  <text x="110" y="684" font-family="Arial, Helvetica, sans-serif" font-size="14" font-weight="700" fill="#374151">
    Mã xác thực điện tử:
  </text>
  <text x="110" y="708" font-family="monospace" font-size="15" font-weight="700" fill="#A61D21">
    {cert_code}
  </text>
  <text x="110" y="730" font-family="Arial, Helvetica, sans-serif" font-size="12" fill="#6B7280">
    Cấp tự động bởi Cổng Quản lý CLB PTIT HCM
  </text>

  <text x="860" y="668" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="14" font-style="italic" fill="#4B5563">
    TP. Hồ Chí Minh, ngày {today_str}
  </text>
  <text x="860" y="694" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="15" font-weight="800" fill="#111827">
    TM. BAN TỔ CHỨC
  </text>
  <text x="860" y="722" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="15" font-weight="700" fill="#A61D21">
    {s_unit}
  </text>
</svg>"""

    out_path.write_text(svg, encoding="utf-8")
    return f"/uploads/certificates/{filename}", filename, cert_code
