"""Lightweight thread-safe in-memory sliding-window rate limiter.

Supports Render / Vercel reverse-proxy headers (`X-Forwarded-For`) so brute-force
protections track real client IPs without requiring external Redis infrastructure.
"""

from collections import defaultdict, deque
from threading import Lock
import time

from fastapi import HTTPException, Request, status


def get_client_ip(request: Request) -> str:
    xff = request.headers.get("x-forwarded-for")
    if xff:
        first = xff.split(",")[0].strip()
        if first:
            return first
    real_ip = request.headers.get("x-real-ip")
    if real_ip and real_ip.strip():
        return real_ip.strip()
    return request.client.host if request.client else "unknown"


class SlidingWindowLimiter:
    def __init__(self, max_hits: int, window_seconds: int):
        self.max_hits = max_hits
        self.window_seconds = window_seconds
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = Lock()

    def _prune(self, dq: deque[float], now: float) -> None:
        cutoff = now - self.window_seconds
        while dq and dq[0] <= cutoff:
            dq.popleft()

    def check(self, key: str, message: str) -> None:
        now = time.monotonic()
        with self._lock:
            dq = self._hits[key]
            self._prune(dq, now)
            if len(dq) >= self.max_hits:
                retry_after = max(1, int(self.window_seconds - (now - dq[0])))
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail=f"{message} Vui lòng thử lại sau {retry_after} giây.",
                    headers={"Retry-After": str(retry_after)},
                )

    def record(self, key: str) -> int:
        now = time.monotonic()
        with self._lock:
            dq = self._hits[key]
            self._prune(dq, now)
            dq.append(now)
            return len(dq)

    def hit_or_raise(self, key: str, message: str) -> None:
        now = time.monotonic()
        with self._lock:
            dq = self._hits[key]
            self._prune(dq, now)
            if len(dq) >= self.max_hits:
                retry_after = max(1, int(self.window_seconds - (now - dq[0])))
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail=f"{message} Vui lòng thử lại sau {retry_after} giây.",
                    headers={"Retry-After": str(retry_after)},
                )
            dq.append(now)

    def reset(self, key: str) -> None:
        with self._lock:
            self._hits.pop(key, None)

    def clear_all(self) -> None:
        with self._lock:
            self._hits.clear()


# 5 lần đăng nhập sai / 5 phút cho mỗi cặp (IP, tài khoản)
login_fail_limiter = SlidingWindowLimiter(max_hits=5, window_seconds=300)
# 3 lần yêu cầu gửi OTP / 10 phút cho mỗi IP hoặc tài khoản
forgot_pw_limiter = SlidingWindowLimiter(max_hits=3, window_seconds=600)
# 5 lần nhập sai OTP / 10 phút cho mỗi tài khoản
otp_fail_limiter = SlidingWindowLimiter(max_hits=5, window_seconds=600)
