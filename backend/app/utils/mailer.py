from email.message import EmailMessage
from email.utils import formataddr
import json
import logging
import smtplib
import urllib.error
import urllib.request

from app.core.config import settings

logger = logging.getLogger("qlclb.mailer")


def _send_via_webhook(to_email: str, subject: str, text_body: str, html_body: str) -> None:
    """Send OTP email via Google Apps Script Web App over HTTPS (port 443)."""
    payload = {
        "secret": settings.email_webhook_secret.strip(),
        "to": to_email,
        "subject": subject,
        "text": text_body,
        "html": html_body,
        "sender_name": settings.smtp_from_name or settings.app_name,
    }
    req = urllib.request.Request(
        settings.email_webhook_url.strip(),
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            raw = resp.read().decode("utf-8", errors="ignore")
            if resp.status >= 400:
                raise RuntimeError(f"Webhook returned HTTP {resp.status}")
            try:
                data = json.loads(raw)
                if not data.get("ok"):
                    logger.error("Email webhook rejected request: %s", raw)
                    raise RuntimeError("Email webhook trả về lỗi")
            except json.JSONDecodeError:
                logger.error("Email webhook returned non-JSON response: %s", raw[:300])
                raise RuntimeError("Email webhook phản hồi không hợp lệ (kiểm tra quyền Anyone)")
    except urllib.error.HTTPError as exc:
        err_body = exc.read().decode("utf-8", errors="ignore")
        logger.error("Email webhook HTTP error %s: %s", exc.code, err_body[:300])
        raise RuntimeError("Gửi email qua Google Apps Script thất bại") from exc


def send_otp_email(to_email: str, otp_code: str, display_name: str = "Bạn") -> tuple[bool, str]:
    """Send a 6-digit OTP email via Google Apps Script Webhook (Render Free friendly)
    or SMTP; otherwise log to console for local dev.

    Returns (sent_via_provider, channel) where channel is 'WEBHOOK', 'SMTP', or 'CONSOLE'.
    """
    subject = "[PTIT HCM - QLCLB] Mã OTP đặt lại mật khẩu"
    text_body = (
        f"Xin chào {display_name},\n\n"
        f"Mã xác thực OTP đặt lại mật khẩu của bạn là: {otp_code}\n"
        f"Mã có hiệu lực trong vòng 10 phút. Vui lòng không chia sẻ mã này cho người khác.\n\n"
        f"Trân trọng,\nCổng Quản lý Câu lạc bộ - PTIT Cơ sở tại TP.HCM"
    )
    html_body = f"""
    <div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden;">
      <div style="background:#A61D21;color:#fff;padding:16px 20px;font-weight:700;font-size:15px;">
        HỌC VIỆN CÔNG NGHỆ BƯU CHÍNH VIỄN THÔNG — CỔNG QUẢN LÝ CLB
      </div>
      <div style="padding:20px;color:#1f2937;font-size:14px;line-height:1.6;">
        <p>Xin chào <strong>{display_name}</strong>,</p>
        <p>Bạn vừa yêu cầu đặt lại mật khẩu trên hệ thống. Mã OTP xác thực của bạn là:</p>
        <div style="text-align:center;margin:20px 0;">
          <span style="display:inline-block;background:#FAD7D7;color:#A61D21;font-size:28px;font-weight:800;letter-spacing:6px;padding:10px 24px;border-radius:10px;border:1px solid #EA8A8A;">
            {otp_code}
          </span>
        </div>
        <p style="font-size:12px;color:#6b7280;">Mã có hiệu lực trong <strong>10 phút</strong> và chỉ sử dụng được một lần.</p>
      </div>
    </div>
    """

    # Ưu tiên Google Apps Script Webhook (HTTPS 443) vì Render Free chặn cổng SMTP 25/465/587
    if settings.email_webhook_url.strip():
        _send_via_webhook(to_email, subject, text_body, html_body)
        return True, "WEBHOOK"

    if not (settings.smtp_host and settings.smtp_user and settings.smtp_password):
        msg = f"[OTP-LOCAL] Email: {to_email} | Mã OTP: {otp_code} (hiệu lực 10 phút)"
        print(msg, flush=True)
        logger.warning(msg)
        return False, "CONSOLE"

    sender_addr = settings.smtp_from or settings.smtp_user
    email = EmailMessage()
    email["Subject"] = subject
    email["From"] = (
        sender_addr
        if "<" in sender_addr
        else formataddr((settings.smtp_from_name or settings.app_name, sender_addr))
    )
    email["To"] = to_email
    email.set_content(text_body)
    email.add_alternative(html_body, subtype="html")

    if settings.smtp_port == 465:
        with smtplib.SMTP_SSL(settings.smtp_host, settings.smtp_port, timeout=10) as server:
            server.login(settings.smtp_user, settings.smtp_password)
            server.send_message(email)
    else:
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=10) as server:
            if settings.smtp_use_tls:
                server.starttls()
            server.login(settings.smtp_user, settings.smtp_password)
            server.send_message(email)
    return True, "SMTP"
