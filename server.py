#!/usr/bin/env python3
"""Local, read-only dashboard backed by approved synchronized spreadsheet exports."""

import argparse
import base64
import datetime
from functools import lru_cache
import getpass
import gzip
import hashlib
import hmac
import json
import logging
import math
import os
import re
import secrets
import sys
import threading
import time
import zipfile
import xml.etree.ElementTree as ET
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from http.cookies import CookieError, SimpleCookie
from urllib.parse import parse_qsl, urlsplit
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parent
PROJECT_ROOT = ROOT.parents[1]
sys.path.insert(0, str(PROJECT_ROOT / "scripts"))

import funnel
import icos
import crm_reports
import finance_uploads
import store as portal_store
import validate as portal_validate
import integrations
import access  # noqa: E402
import assistant
import auth
import patient_portal
import scheduler


FILES = {
    "callCenter": "فایل_کال_سنتر_نهایی مهر.xlsx",
    "support": "پشتیبانی.xlsx",
    "surgery": "جراحی_v3.xlsx",
}
ADVERTISING_FILE = "تبلیغات.xlsx"
DIGITAL_CONTENT_FILE = "تقویم_محتوای_دیجیتال.xlsx"
AMPOULE_FILE = "آمپول_کلینیک.xlsx"
BEAUTY_DASHBOARD_FILE = "فایل_زیبایی.xlsx"
BENCHMARK_FILE = "بنچمارک_مرجع.xlsx"
GOALS_FILE = "اهداف_و_مالی_ماهانه.xlsx"
OBESITY_KEYWORDS = ("اسلیو", "بای")
THERAPEUTIC_KEYWORDS = ("فتق", "کیسه صفرا")
CRM_REPORTS_DIR = PROJECT_ROOT / "reports" / "crm-monthly"
FINANCE_FILES = {
    "basis": "مبنای_مالی.xlsx",
    "surgeryItems": "اطلاعات_مالی_اقلام_جراحی.xlsx",
    "beautyIncome": "درآمد_زیبایی.xlsx",
}
MANAGER_COOKIE = "icos_manager_session"
USER_COOKIE = "icos_user_session"
PATIENT_COOKIE = "icos_patient_session"
PATIENT_DEVICE_COOKIE = "icos_patient_device"
MANAGER_SESSION_SECONDS = 30 * 60
MANAGER_LOCKOUT_SECONDS = 15 * 60
MANAGER_MAX_FAILURES = 5
PASSWORD_HASH_ITERATIONS = 310_000
PERSIAN_MONTHS = {
    "فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور",
    "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند",
}
PERSIAN_MONTHS_ORDERED = (
    "فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور",
    "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند",
)
ASSET_TYPES = {
    "/clinic-logo.png": ("clinic-logo.png", "image/png"),
    "/clinic-emblem.png": ("clinic-emblem.png", "image/png"),
    "/": ("index.html", "text/html; charset=utf-8"),
    "/index.html": ("index.html", "text/html; charset=utf-8"),
    "/styles.css": ("styles.css", "text/css; charset=utf-8"),
    "/patient": ("patient.html", "text/html; charset=utf-8"),
    "/patient.js": ("patient.js", "text/javascript; charset=utf-8"),
    "/patient.css": ("patient.css", "text/css; charset=utf-8"),
    "/book": ("book.html", "text/html; charset=utf-8"),
    "/book.js": ("book.js", "text/javascript; charset=utf-8"),
    "/book.css": ("book.css", "text/css; charset=utf-8"),
    "/manifest.webmanifest": ("manifest.webmanifest", "application/manifest+json; charset=utf-8"),
    "/sw.js": ("sw.js", "text/javascript; charset=utf-8"),
    "/icons/icon-192.png": ("icons/icon-192.png", "image/png"),
    "/icons/icon-512.png": ("icons/icon-512.png", "image/png"),
    "/icons/icon.svg": ("icons/icon.svg", "image/svg+xml"),
    "/fonts/Vazirmatn-Regular.woff2": ("fonts/Vazirmatn-Regular.woff2", "font/woff2"),
    "/fonts/Vazirmatn-SemiBold.woff2": ("fonts/Vazirmatn-SemiBold.woff2", "font/woff2"),
    "/fonts/Vazirmatn-Bold.woff2": ("fonts/Vazirmatn-Bold.woff2", "font/woff2"),
    "/fonts/Vazirmatn-Black.woff2": ("fonts/Vazirmatn-Black.woff2", "font/woff2"),
}
# Portal scripts in load order; index.html must list exactly these (run-checks.sh verifies).
SCRIPT_FILES = (
    "js/00-shell.js",
    "js/01-entry-forms.js",
    "js/02-dashboard-reports.js",
    "js/03-manager-finance.js",
    "js/10-demo-model.js",
    "js/20-demo-core.js",
    "js/21-sales-booking.js",
    "js/22-callcenter.js",
    "js/22-lead-warmth.js",
    "js/23-referrals-overview.js",
    "js/24-journey-context.js",
    "js/25-appointments.js",
    "js/26-patient-file.js",
    "js/27-operations.js",
    "js/27-doctors.js",
    "js/28-reception.js",
    "js/29-support.js",
    "js/30-demo-init.js",
    "js/40-internal.js",
    "js/41-admin.js",
    "js/42-patient-work.js",
    "js/43-planner-minutes.js",
    "js/44-finance-model.js",
    "js/46-finance-pages.js",
    "js/47-club.js",
    "js/48-voip.js",
    "js/49-intake.js",
    "js/49b-patient-portal.js",
    "js/50-beauty.js",
    "js/51-inbox.js",
    "js/52-reports.js",
    "js/53-desk.js",
    "js/54-patient360.js",
    "js/55-scenarios.js",
    "js/57-finance-import.js",
    "js/56-auth.js",
    "js/58-visual.js",
    "js/59-labels.js",
    "js/60-marketing.js",
    "js/61-crm-reception.js",
    "js/62-finance-uploads.js",
    "js/63-finance-month.js",
    "js/65-schedule.js",
    "js/66-ux.js",
    "js/67-overview.js",
    "js/67b-dashboards.js",
    "js/68-reports-plus.js",
    "js/69-doctor-forms.js",
    "js/70-beauty-repeat.js",
    "js/71-reception-plus.js",
    "js/72-booking-plus.js",
    "js/73-select-search.js",
    "js/74-referrals.js",
    "js/75-site-forms.js",
    "js/76-fin-split-forecast.js",
    "js/77-patient-extras.js",
    "js/78-beauty-file.js",
    "js/79-internal-plus.js",
    "js/80-topbar.js",
    "js/81-ampoule-file.js",
    "js/82-postop-stages.js",
    "js/83-clinical-layout.js",
    "js/84-icons.js",
    "js/85-finance-plus.js",
    "js/86-calendars.js",
    "js/87-mentions.js",
    "js/88-room-installments.js",
    "js/89-support-list.js",
    "js/91-fin-reports.js",
    "js/92-fin-control.js",
    "js/93-fin-ops.js",
    "js/94-payroll.js",
    "js/95-mgmt-report.js",
    "js/96-front-desk.js",
    "js/97-support-asks.js",
    "js/98-review-fixes.js",
    "js/99-voucher-card.js",
    "js/64-store.js",
    "js/45-command.js",
    "js/90-polish.js",
    "js/90b-ux-pass.js",
    "js/95-proto-shell.js", "js/95b-targets.js", "js/95c-decisions.js", "js/95d-life.js", "js/95e-round4.js", "js/95f-front-r4.js", "js/95g-round6.js", "js/95h-round7.js", "js/95i-round8.js", "js/95i2-site-booking.js", "js/95j-v2.js", "js/95k-fin-fixes.js", "js/95l-live.js", "js/95m-live-spread.js", "js/95n-performance.js", "js/96-hr.js", "js/96b-strategy.js", "js/96c-assistant.js",
    "js/97m-mobile.js",
)
ASSET_TYPES.update({f"/{path}": (path, "text/javascript; charset=utf-8") for path in SCRIPT_FILES})
# نسخهٔ هر فایل رابط (هش محتوا): صفحهٔ اصلی با ?v=هش به فایل‌ها اشاره می‌کند و مرورگر آن‌ها را یک سال نگه می‌دارد؛
# با هر تغییر کد، هش و نشانی عوض می‌شود. خود index.html هرگز کش نمی‌شود.
_ASSET_VERSIONS = {}
IMMUTABLE = "public, max-age=31536000, immutable"


def _asset_version(name):
    path = ROOT / name
    try:
        mtime = path.stat().st_mtime_ns
    except OSError:
        return ""
    cached = _ASSET_VERSIONS.get(name)
    if cached and cached[0] == mtime:
        return cached[1]
    digest = hashlib.sha256(path.read_bytes()).hexdigest()[:12]
    _ASSET_VERSIONS[name] = (mtime, digest)
    return digest


SITE_ORIGIN_RE = re.compile(r"https://[a-z0-9.-]+(?::\d{1,5})?")
SITE_PUBLIC_PATHS = {"/api/patient/site-slots", "/api/patient/site-book"}


def _site_origins():
    return [o for o in os.environ.get("CLINIC_SITE_ORIGINS", "https://doctoriranmanesh.com https://www.doctoriranmanesh.com").split() if SITE_ORIGIN_RE.fullmatch(o)]


def _book_csp():
    """صفحهٔ /book فقط داخل سایت‌های کلینیک (CLINIC_SITE_ORIGINS؛ پیش‌فرض doctoriranmanesh.com) در قاب باز می‌شود؛ بقیهٔ سیاست‌ها همان پیش‌فرض است."""
    origins = _site_origins()
    return SECURITY_HEADERS["Content-Security-Policy"].replace("frame-ancestors 'none'", "frame-ancestors " + (" ".join(origins) or "'none'"))


def _versioned_index(body):
    text = body.decode("utf-8")
    text = re.sub(r'(src|href)="((?:js/[\w.-]+\.js)|styles\.css|patient\.(?:js|css)|book\.(?:js|css))"', lambda m: f'{m.group(1)}="{m.group(2)}?v={_asset_version(m.group(2))}"', text)
    return text.encode("utf-8")


UPLOAD_MIMES = {
    "application/pdf": lambda c: c[:5] == b"%PDF-",
    "image/jpeg": lambda c: c[:3] == b"\xff\xd8\xff",
    "image/png": lambda c: c[:8] == b"\x89PNG\r\n\x1a\n",
    "image/webp": lambda c: c[:4] == b"RIFF" and c[8:12] == b"WEBP",
    "image/heic": lambda c: c[4:8] == b"ftyp",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": lambda c: c[:4] == b"PK\x03\x04",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": lambda c: c[:4] == b"PK\x03\x04",
}
PATIENT_MIMES = ("application/pdf", "image/jpeg", "image/png", "image/webp", "image/heic")


def heic_to_jpeg(content, max_side=2400, quality=85):
    try:
        import io
        import pillow_heif  # noqa: F401
        from PIL import Image
        pillow_heif.register_heif_opener()
        img = Image.open(io.BytesIO(content))
        img.thumbnail((max_side, max_side))
        out = io.BytesIO()
        img.convert("RGB").save(out, "JPEG", quality=quality)
        return out.getvalue()
    except Exception:  # کتابخانه نیست یا فایل خراب است
        return None


def save_upload(payload, by, mimes=tuple(UPLOAD_MIMES)):
    """فایل بارگذاری‌شده را بعد از بررسی نوع، اندازه و امضای محتوا بیرون از پوشهٔ کد ذخیره می‌کند؛ (شناسه، خطا)."""
    mime = str(payload.get("mime") or "")
    if mime not in mimes:
        return None, "فقط PDF یا عکس." if mimes == PATIENT_MIMES else "فقط PDF، عکس، Word یا Excel."
    try:
        content = base64.b64decode(str(payload.get("contentBase64") or ""), validate=True)
    except (ValueError, base64.binascii.Error):
        content = b""
    if not 0 < len(content) <= 10 * 1024 * 1024:
        return None, "فایل خالی یا بزرگ‌تر از ۱۰ مگابایت است."
    # محتوای واقعی فایل باید با نوع اعلام‌شده بخواند (فایل اجرایی یا HTML با پسوند عکس پذیرفته نمی‌شود).
    if not UPLOAD_MIMES[mime](content):
        return None, "محتوای فایل با نوعش نمی‌خواند."
    if mime == "image/heic":
        # کروم HEIC آیفون را نمایش نمی‌دهد؛ اگر باز هم رسید، به JPEG تبدیل می‌شود (pillow-heif). نبودِ کتابخانه = رد با پیام روشن.
        content = heic_to_jpeg(content)
        if content is None:
            return None, "عکس آیفون (HEIC) پذیرفته نشد؛ لطفاً عکس را به‌صورت JPEG یا اسکرین‌شات بفرستید."
        mime = "image/jpeg"
        payload = dict(payload, fileName=re.sub(r"\.hei[cf]$", "", str(payload.get("fileName") or ""), flags=re.I) + ".jpg")
    folder = Path(os.environ.get("CLINIC_PORTAL_DATA") or Path.home() / ".clinic-portal") / "files"
    folder.mkdir(parents=True, exist_ok=True)
    os.chmod(folder, 0o700)
    fid = secrets.token_hex(12)
    (folder / f"{fid}.bin").write_bytes(content)
    os.chmod(folder / f"{fid}.bin", 0o600)
    meta = {"mime": mime, "name": re.sub(r"[\x00-\x1f\x7f/\\]", "_", str(payload.get("fileName") or ""))[:120], "by": by, "size": len(content),
            "at": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds")}
    (folder / f"{fid}.json").write_text(json.dumps(meta, ensure_ascii=False), encoding="utf-8")
    os.chmod(folder / f"{fid}.json", 0o600)
    return {"id": fid, "mime": mime, "size": len(content), "name": meta["name"]}, None


SECURITY_HEADERS = {
    "Cache-Control": "no-store",
    "Content-Security-Policy": (
        "default-src 'self'; connect-src 'self'; style-src 'self'; "
        "script-src 'self'; img-src 'self' data:; object-src 'none'; "
        "base-uri 'none'; frame-ancestors 'none'"
    ),
    "Referrer-Policy": "no-referrer",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
    "Cross-Origin-Opener-Policy": "same-origin",
    "Cross-Origin-Resource-Policy": "same-origin",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
}


# ── گزارش دسترسی به پرونده‌ها: چه کسی کدام پرونده را دید یا تغییر داد ─────────────
# فقط شناسهٔ داخلی پرونده (نه نام، موبایل یا کد ملی) و نام کاربری؛ فایل JSONL فقط‌افزودنی با دسترسی ۶۰۰.
AUDIT_LOCK = threading.Lock()
SMS_DAILY_CAP = 200  # سقف پیامک دستی هر کاربر در روز (بند فاز A)
AUDIT_ACTIONS = {"view": "دیدن", "edit": "ثبت تغییر", "export": "خروجی اکسل"}


def _audit_path():
    folder = Path(os.environ.get("CLINIC_PORTAL_DATA") or Path.home() / ".clinic-portal")
    folder.mkdir(parents=True, exist_ok=True)
    return folder / "audit.jsonl"


def audit_append(username, events):
    if not isinstance(events, list):
        return 0
    now = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds")
    lines = []
    for e in events[:20]:
        if not isinstance(e, dict) or e.get("a") not in AUDIT_ACTIONS:
            continue
        ref, view = str(e.get("r") or "")[:64], str(e.get("v") or "")[:40]
        if not re.fullmatch(r"[\w:.-]{1,64}", ref) or not re.fullmatch(r"[\w-]{0,40}", view):
            continue
        lines.append(json.dumps({"t": now, "u": str(username)[:40], "a": e["a"], "r": ref, "v": view}, ensure_ascii=False))
    if lines:
        path = _audit_path()
        with AUDIT_LOCK:
            if path.exists() and path.stat().st_size > 20 * 1024 * 1024:
                path.replace(path.with_suffix(".jsonl.1"))
            fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_APPEND, 0o600)
            with os.fdopen(fd, "a", encoding="utf-8") as f:
                f.write("\n".join(lines) + "\n")
    return len(lines)


def audit_read(days=7, limit=5000):
    path = _audit_path()
    if not path.exists():
        return []
    since = (datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(days=max(1, min(days, 90)))).isoformat(timespec="seconds")
    out = []
    with AUDIT_LOCK, open(path, encoding="utf-8") as f:
        for line in f:
            try:
                row = json.loads(line)
            except ValueError:
                continue
            if row.get("t", "") >= since:
                out.append(row)
    return out[-limit:][::-1]


def _nb_origin():
    """Origin of the separate Noorbakhsh payroll app (only https), for the «پرداختی من» frame."""
    url = os.environ.get("CLINIC_NB_APP_URL", "")
    m = re.match(r"^(https://[A-Za-z0-9.-]+(?::\d+)?)(/.*)?$", url)
    return m.group(1) if m else ""


# نسخهٔ بدون واریزی‌های عمل از دادهٔ آبان، برای نقش‌های غیرمالی؛ با تغییر فایل دوباره ساخته می‌شود.
@lru_cache(maxsize=1)
def _load_sales_base(snapshot, cache, source_time, cache_time):
    base = json.loads(cache.read_bytes())
    if base["digest"] != hashlib.sha256(snapshot.read_bytes()).hexdigest():
        raise ValueError("اطلاعات پایهٔ فروش به‌روز نیست.")
    return base, {r["id"]: r.get("owner") for r in base["state"]["leads"]}


def _sales_base():
    snapshot = PROJECT_ROOT / ".local/aban-review.json"
    cache = snapshot.with_name("sales-baseline.json")
    return _load_sales_base(snapshot, cache, snapshot.stat().st_mtime_ns, cache.stat().st_mtime_ns)


_ABAN_PUBLIC_CACHE = {}
_GZ_CACHE = {}
# ساختن نسخهٔ فیلترشدهٔ فایل پایه و فشرده‌سازی‌اش سنگین است (با دادهٔ چندماهه صدها مگابایت و چند ثانیه):
# یک بار در هر لحظه و فقط برای نسخهٔ فعلی فایل؛ نسخه‌های قدیمی از حافظه بیرون می‌روند تا حافظهٔ سرور با هر به‌روزرسانی بالا نرود.
_ABAN_LOCK = threading.Lock()
_GZ_LOCK = threading.Lock()


def _aban_public_body(snapshot, kind, perms):
    mtime = snapshot.stat().st_mtime_ns
    with _ABAN_LOCK:
        body = _ABAN_PUBLIC_CACHE.get((mtime, kind))
        if body is None:
            for old in [k for k in _ABAN_PUBLIC_CACHE if k[0] != mtime]:
                del _ABAN_PUBLIC_CACHE[old]
            body = json.dumps(access.filter_snapshot(json.loads(snapshot.read_bytes()), perms), ensure_ascii=False).encode("utf-8")
            _ABAN_PUBLIC_CACHE[(mtime, kind)] = body
        return body


_PULL_LOCK = threading.Lock()
_PULL_CACHE = {}


def _pull_page(key, build, gz):
    """یک صفحهٔ دریافت انبار برای یک «از نسخهٔ» مشخص و یک گروه دسترسی، حداکثر ۳۰ ثانیه یک بار ساخته و فشرده می‌شود (ورود هم‌زمان صبحگاهی).
    کلید شامل آخرین نسخهٔ انبار است؛ پس هر ثبت تازه کش را بی‌اثر می‌کند و هیچ‌وقت پاسخ کهنه برنمی‌گردد."""
    now = time.monotonic()
    with _PULL_LOCK:
        hit = _PULL_CACHE.get(key)
        if hit is None or now - hit[2] > 30:
            raw = build()
            hit = (raw, gzip.compress(raw, 1) if len(raw) > 4096 else None, now)
            for old in [k for k, v in _PULL_CACHE.items() if now - v[2] > 30]:
                del _PULL_CACHE[old]
            if len(_PULL_CACHE) >= 24:
                _PULL_CACHE.pop(next(iter(_PULL_CACHE)))
            _PULL_CACHE[key] = hit
    return hit[1] if gz and hit[1] is not None else hit[0]


def _gzip_cached(gz_key, payload):
    with _GZ_LOCK:
        cached = _GZ_CACHE.get(gz_key)
        if cached is None:
            # فقط نسخهٔ فعلی هر فایل نگه داشته می‌شود (کلید با زمان تغییر فایل شروع می‌شود)
            for old in [k for k in _GZ_CACHE if k[:2] != gz_key[:2] and k[0] == gz_key[0]]:
                del _GZ_CACHE[old]
            if len(_GZ_CACHE) > 8:
                _GZ_CACHE.clear()
            cached = _GZ_CACHE[gz_key] = gzip.compress(payload, 5)
        return cached


def deployed_version():
    """شناسهٔ کامیت مستقرشده (فایل VERSION که update-server.sh می‌نویسد)؛ نبودش یعنی نسخهٔ محلی."""
    try:
        return (Path(__file__).resolve().parent / "VERSION").read_text(encoding="utf-8").strip()[:200]
    except OSError:
        return ""

class DataUnavailable(Exception):
    """A safe, user-facing data/source validation failure."""


class ManagerSessions:
    def __init__(self, password):
        self._salt = secrets.token_bytes(16)
        self._password_hash = hashlib.pbkdf2_hmac(
            "sha256", password.encode("utf-8"), self._salt, PASSWORD_HASH_ITERATIONS
        )
        self._sessions = {}
        self._failures = {}
        self._lock = threading.Lock()

    def authenticate(self, password, client):
        now = time.monotonic()
        with self._lock:
            failures, locked_until = self._failures.get(client, (0, 0))
            if locked_until > now:
                return None, int(locked_until - now) + 1
            supplied = hashlib.pbkdf2_hmac(
                "sha256", password.encode("utf-8"), self._salt, PASSWORD_HASH_ITERATIONS
            )
            if not hmac.compare_digest(supplied, self._password_hash):
                failures += 1
                if failures >= MANAGER_MAX_FAILURES:
                    self._failures[client] = (0, now + MANAGER_LOCKOUT_SECONDS)
                    return None, MANAGER_LOCKOUT_SECONDS
                self._failures[client] = (failures, 0)
                return None, 0
            self._failures.pop(client, None)
            token = secrets.token_urlsafe(32)
            self._sessions[hashlib.sha256(token.encode("ascii")).digest()] = (
                client, now + MANAGER_SESSION_SECONDS
            )
            return token, 0

    def is_valid(self, token, client):
        if not token:
            return False
        token_hash = hashlib.sha256(token.encode("ascii", errors="ignore")).digest()
        now = time.monotonic()
        with self._lock:
            session = self._sessions.get(token_hash)
            if session is None:
                return False
            owner, expiry = session
            if expiry <= now or owner != client:
                self._sessions.pop(token_hash, None)
                return False
            self._sessions[token_hash] = (owner, now + MANAGER_SESSION_SECONDS)
            return True

    def revoke(self, token):
        if not token:
            return
        token_hash = hashlib.sha256(token.encode("ascii", errors="ignore")).digest()
        with self._lock:
            self._sessions.pop(token_hash, None)


def _source_path(filename):
    candidate = Path(icos.DATA_DIR) / filename
    if candidate.is_symlink():
        raise DataUnavailable("یکی از خروجی‌های مجاز مسیر فایل معتبری ندارد.")
    path = candidate.resolve()
    data_dir = Path(icos.DATA_DIR).resolve()
    if path.parent != data_dir or path.name != filename or not path.is_file():
        raise DataUnavailable("یکی از خروجی‌های مجاز در پوشه‌ی همگام‌شده پیدا نشد.")
    if path.stat().st_size > 20 * 1024 * 1024:
        raise DataUnavailable("اندازه‌ی یکی از خروجی‌ها از حد مجاز بیشتر است.")
    return path


def _crm_upload_content(payload):
    if not isinstance(payload, dict):
        raise crm_reports.CrmInputError("درخواست فایل CRM معتبر نیست.")
    file_name = payload.get("fileName")
    encoded = payload.get("workbookBase64")
    if (
        not isinstance(file_name, str)
        or not file_name.casefold().endswith(".xlsx")
        or not isinstance(encoded, str)
        or len(encoded) > 16 * 1024 * 1024
    ):
        raise crm_reports.CrmInputError("فقط فایل xlsx تا سقف ۱۲ مگابایت پذیرفته می‌شود.")
    try:
        content = base64.b64decode(encoded, validate=True)
    except (ValueError, base64.binascii.Error) as exc:
        raise crm_reports.CrmInputError("محتوای فایل xlsx معتبر نیست.") from exc
    if not 1 <= len(content) <= crm_reports.MAX_WORKBOOK_BYTES:
        raise crm_reports.CrmInputError("حجم فایل باید حداکثر ۱۲ مگابایت باشد.")
    return content


def _read_source(key):
    path = _source_path(FILES[key])
    try:
        tabs, _ = icos.read_xlsx(str(path))
    except (OSError, KeyError, ValueError, zipfile.BadZipFile) as exc:
        raise DataUnavailable("یکی از فایل‌های همگام‌شده خوانده نشد.") from exc
    modified = datetime.datetime.fromtimestamp(
        path.stat().st_mtime, datetime.timezone.utc
    ).astimezone().isoformat(timespec="minutes")
    return tabs, modified


def _required_tab(tabs, name):
    tab = icos.get_tab(tabs, name)
    if not tab:
        raise DataUnavailable("ساختار یکی از تب‌های مجاز با الگوی مورد انتظار فرق دارد.")
    return tab


def _number(value, *, integer=False, minimum=0, maximum=None):
    try:
        result = float(icos.to_en(str(value)).replace(",", "").strip())
    except (TypeError, ValueError):
        raise DataUnavailable("یکی از شاخص‌های تجمیعی مقدار معتبر ندارد.")
    if not math.isfinite(result) or (
        minimum is not None and result < minimum
    ) or (
        maximum is not None and result > maximum
    ):
        raise DataUnavailable("یکی از شاخص‌های تجمیعی خارج از محدوده‌ی معتبر است.")
    return int(result) if integer else result


def _date_cell(value):
    parsed = icos.parse_jalali_date(value)
    if parsed is None:
        raise DataUnavailable("بازه‌ی زمانی یکی از گزارش‌های تجمیعی معتبر نیست.")
    return f"{parsed // 10000:04d}/{(parsed // 100) % 100:02d}/{parsed % 100:02d}"


def _call_center_summary():
    tabs, modified = _read_source("callCenter")
    try:
        result = funnel.compute(tabs, section="metrics", today=icos.today_tehran())
    except (KeyError, TypeError, ValueError, IndexError) as exc:
        raise DataUnavailable("محاسبه‌ی قیف کال‌سنتر با ساختار فعلی داده ممکن نشد.") from exc

    def summary(window_name):
        data = result["windows"][window_name]["total"]
        counts = {
            key: _number(data[key], integer=True)
            for key in ("leads", "contact", "appt", "attend", "operated")
        }
        percentages = data["pct"]
        counts["pct"] = {
            key: (
                None if percentages[key] is None
                else _number(percentages[key], maximum=100)
            )
            for key in ("contactOfLeads", "apptOfLeads", "attendOfAppt", "operatedOfLeads")
        }
        return counts

    latest = result.get("latestLeadDate")
    latest_formatted = (
        f"{latest // 10000:04d}/{(latest // 100) % 100:02d}/{latest % 100:02d}"
        if latest else None
    )
    return {
        "modifiedAt": modified,
        "latestLeadDate": latest_formatted,
        "windows": {
            "thisWeek": summary("thisWeek"),
            "monthToDate": summary("monthToDate"),
            "matureCohort30to60daysAgo": summary("matureCohort30to60daysAgo"),
        },
    }


def _support_summary():
    tabs, modified = _read_source("support")
    rows = _required_tab(tabs, "داشبورد")
    try:
        title_row = rows[8]
        value_row = rows[9]
        if (
            title_row[1] != "کل تماس‌ها"
            or title_row[3] != "ارجاع اورژانسی"
            or title_row[5] != "نارضایتی/اعتراض"
            or title_row[7] != "٪ دارای یادداشت پیگیری"
        ):
            raise DataUnavailable("ساختار شاخص‌های داشبورد پشتیبانی تغییر کرده است.")
        return {
            "modifiedAt": modified,
            "period": {
                "from": _date_cell(rows[4][2]),
                "to": _date_cell(rows[4][4]),
            },
            "totalCalls": _number(value_row[1], integer=True),
            "urgentReferrals": _number(value_row[3], integer=True),
            "complaints": _number(value_row[5], integer=True),
            "followupNotePct": round(
                _number(value_row[7], maximum=1) * 100, 1
            ),
        }
    except (IndexError, TypeError) as exc:
        raise DataUnavailable("ساختار داشبورد پشتیبانی کامل نیست.") from exc


def _surgery_summary():
    tabs, modified = _read_source("surgery")
    rows = _required_tab(tabs, "گزارش تحلیلی عمل")
    try:
        month = str(rows[2][1]).strip()
        if month not in PERSIAN_MONTHS:
            raise DataUnavailable("ماه انتخاب‌شده در گزارش جراحی معتبر نیست.")
        year_tab = _required_tab(tabs, "تنظیمات")
        year = int(icos.to_en(str(year_tab[0][1])).strip())
        if not 1300 <= year <= 1600:
            raise DataUnavailable("سال گزارش جراحی معتبر نیست.")
        if (
            rows[4][0] != "کل عمل‌شده"
            or rows[4][2] != "حضوری (Room)"
            or rows[4][6] != "آنلاین"
        ):
            raise DataUnavailable("ساختار گزارش تجمیعی جراحی تغییر کرده است.")
        total = _number(rows[5][0], integer=True)
        in_person = _number(rows[5][2], integer=True)
        online = _number(rows[5][6], integer=True)
        if total != in_person + online:
            raise DataUnavailable("جمع عمل‌های حضوری و آنلاین با کل گزارش برابر نیست.")
        today = datetime.datetime.now(ZoneInfo("Asia/Tehran")).date()
        current_year, current_month_number, _ = icos.g2j(
            today.year, today.month, today.day
        )
        current_month = PERSIAN_MONTHS_ORDERED[current_month_number - 1]
        room_total, room_unassigned = _count_surgery_month(
            _required_tab(tabs, "Room"), 2, 2000, current_month_number
        )
        online_total, online_unassigned = _count_surgery_month(
            _required_tab(tabs, "آنلاین"), 4, 2002, current_month_number
        )
        return {
            "modifiedAt": modified,
            "period": f"{month} {year}",
            "totalOperations": total,
            "inPerson": in_person,
            "online": online,
            "currentPeriod": f"{current_month} {current_year}",
            "currentTotalOperations": room_total + online_total,
            "currentInPerson": room_total,
            "currentOnline": online_total,
            "unassignedOperations": room_unassigned + online_unassigned,
        }
    except DataUnavailable:
        raise
    except (IndexError, TypeError, ValueError) as exc:
        raise DataUnavailable("ساختار گزارش تجمیعی جراحی کامل نیست.") from exc


def _count_surgery_month(rows, start_index, end_index, month_number):
    headers = [str(value).strip() for value in rows[0]]
    try:
        month_index = headers.index("نوبت عمل")
        status_index = headers.index("وضعیت عمل")
    except ValueError as exc:
        raise DataUnavailable("سرستون‌های ماه نوبت و وضعیت عمل در شیت جراحی پیدا نشدند.") from exc
    if month_index != 5 or status_index != 10:
        raise DataUnavailable("ساختار تب خام جراحی با فرمول گزارش تجمیعی هماهنگ نیست.")

    count = 0
    unassigned = 0
    for row in rows[start_index:end_index]:
        if len(row) <= status_index:
            continue
        status = str(row[status_index] or "").strip()
        if "عمل شده" not in status:
            continue
        month_value = icos.to_en(str(row[month_index] or "")).strip()
        try:
            numeric_month = float(month_value)
        except ValueError:
            unassigned += 1
            continue
        if (
            not math.isfinite(numeric_month)
            or not numeric_month.is_integer()
            or not 1 <= numeric_month <= 12
        ):
            unassigned += 1
            continue
        if int(numeric_month) == month_number:
            count += 1
    return count, unassigned


def _beauty_dashboard_summary():
    references = {"A7", "B7", "C7"} | {
        f"{column}{row_number}"
        for row_number in (8, 9, 10, 11, 14, 15, 16)
        for column in "AB"
    }
    cells, modified = _read_cells(
        BEAUTY_DASHBOARD_FILE, "داشبورد زیبایی", references
    )
    try:
        if [cells.get(reference, "").strip() for reference in ("A7", "B7", "C7")] != [
            "مرحله", "کل (تعداد)", "٪ از کل"
        ]:
            raise DataUnavailable("ساختار جدول قیف داشبورد زیبایی تغییر کرده است.")

        def metric(row_number, expected_label, *, integer=False, percentage=False):
            if cells.get(f"A{row_number}", "").strip() != expected_label:
                raise DataUnavailable("برچسب یکی از شاخص‌های تجمیعی زیبایی تغییر کرده است.")
            value = _number(
                cells.get(f"B{row_number}", ""),
                integer=integer,
                maximum=1 if percentage else None,
            )
            return round(value * 100, 1) if percentage else value

        total = metric(8, "کل تماس ثبت‌شده", integer=True)
        contacted = metric(
            9, "تماس برقرار شد (پاسخ داد + عدم تمایل)", integer=True
        )
        bookings = metric(
            10, "رزرو نوبت (رزرو، انجام، عدم مراجعه، لغو)", integer=True
        )
        attended = metric(11, "حضور (انجام شد)", integer=True)
        open_bookings = metric(
            14, "نوبت باز (رزرو شده ولی وضعیت حضور ثبت نشده)", integer=True
        )
        missed_or_cancelled = metric(15, "عدم مراجعه یا لغو", integer=True)
        resolved_attendance_rate = metric(
            16,
            "نرخ حضور از نوبت‌های تعیین‌تکلیف‌شده",
            percentage=True,
        )
        if contacted > total or bookings > total or attended > bookings:
            raise DataUnavailable("یکی از جمع‌های قیف زیبایی با مراحل بالادست سازگار نیست.")

        return {
            "file": BEAUTY_DASHBOARD_FILE,
            "modifiedAt": modified,
            "metrics": {
                "registeredContacts": total,
                "connectedContacts": contacted,
                "bookings": bookings,
                "attended": attended,
                "openBookings": open_bookings,
                "missedOrCancelled": missed_or_cancelled,
                "connectedRate": round(100 * contacted / total, 1) if total else None,
                "bookingRateOfConnected": round(100 * bookings / contacted, 1) if contacted else None,
                "attendanceRateOfResolvedBookings": resolved_attendance_rate,
            },
        }
    except DataUnavailable:
        raise
    except (IndexError, TypeError, ValueError) as exc:
        raise DataUnavailable("ساختار داشبورد تجمیعی زیبایی کامل نیست.") from exc


def _journey_summary(path):
    main_ns = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
    rel_ns = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}"
    package_ns = "{http://schemas.openxmlformats.org/package/2006/relationships}"
    try:
        with zipfile.ZipFile(path) as workbook:
            names = set(workbook.namelist())
            workbook_xml = ET.fromstring(workbook.read("xl/workbook.xml"))
            rels_xml = ET.fromstring(workbook.read("xl/_rels/workbook.xml.rels"))
            relationships = {
                relationship.attrib["Id"]: relationship.attrib["Target"]
                for relationship in rels_xml.findall(f"{package_ns}Relationship")
            }
            sheet = next(
                item for item in workbook_xml.find(f"{main_ns}sheets")
                if item.attrib.get("name") == "سفر بیمار"
            )
            target = relationships[sheet.attrib[f"{rel_ns}id"]].lstrip("/")
            if not target.startswith("xl/"):
                target = f"xl/{target}"
            if target not in names:
                raise DataUnavailable("تب سفر بیمار در فایل تبلیغات پیدا نشد.")
            sheet_xml = ET.fromstring(workbook.read(target))
            cells = {
                cell.attrib.get("r"): cell
                for cell in sheet_xml.findall(f".//{main_ns}sheetData/{main_ns}row/{main_ns}c")
            }

            important_refs = [f"{column}5" for column in "ABCDEFG"] + ["B2", "D2"]
            shared_indexes = set()
            for cell in cells.values():
                value = cell.find(f"{main_ns}v") if cell is not None else None
                if cell is not None and cell.attrib.get("t") == "s" and value is not None:
                    shared_indexes.add(int(value.text))
            shared_values = {}
            shared_index = 0
            with workbook.open("xl/sharedStrings.xml") as shared_strings:
                for _, item in ET.iterparse(shared_strings, events=("end",)):
                    if item.tag != f"{main_ns}si":
                        continue
                    if shared_index in shared_indexes:
                        shared_values[shared_index] = "".join(
                            part.text or "" for part in item.iter(f"{main_ns}t")
                        )
                    shared_index += 1
                    item.clear()

            def cell_value(reference):
                cell = cells.get(reference)
                value = cell.find(f"{main_ns}v") if cell is not None else None
                if value is None or value.text is None:
                    raise DataUnavailable("خروجی تجمیعی سفر بیمار کامل نیست.")
                if cell.attrib.get("t") == "s":
                    try:
                        return shared_values[int(value.text)]
                    except (KeyError, ValueError) as exc:
                        raise DataUnavailable("مقدار یکی از خانه‌های خلاصه‌ی سفر بیمار معتبر نیست.") from exc
                return value.text

            def optional_number(reference, *, integer=False):
                cell = cells.get(reference)
                value = cell.find(f"{main_ns}v") if cell is not None else None
                if value is None or value.text is None or not value.text.strip():
                    return None
                return _number(value.text, integer=integer)

            def text_value(reference):
                cell = cells.get(reference)
                if cell is None:
                    return ""
                if cell.attrib.get("t") == "inlineStr":
                    inline = cell.find(f"{main_ns}is")
                    return "".join(
                        part.text or "" for part in inline.iter(f"{main_ns}t")
                    ).strip() if inline is not None else ""
                value = cell.find(f"{main_ns}v")
                if value is None or value.text is None or not value.text.strip():
                    return ""
                return str(cell_value(reference)).strip()

            expected_headers = [
                "لید", "نوبت مطب", "حضور", "عمل",
                "نرخ نوبت", "نرخ حضور", "نرخ عمل از لید",
            ]
            header_cells = [cells.get(f"{column}5") for column in "ABCDEFG"]
            if any(cell is None or cell.attrib.get("t") != "s" for cell in header_cells):
                raise DataUnavailable("ساختار خلاصه‌ی سفر بیمار تغییر کرده است.")
            actual_headers = [
                cell_value(f"{column}5")
                for column in "ABCDEFG"
            ]
            if actual_headers != expected_headers:
                raise DataUnavailable("ساختار خلاصه‌ی سفر بیمار تغییر کرده است.")

            start = _date_cell(_number(cell_value("B2"), integer=True))
            end = _date_cell(_number(cell_value("D2"), integer=True))
            values = [_number(cell_value(f"{column}6")) for column in "ABCDEFG"]
            counts = [_number(value, integer=True) for value in values[:4]]
            rates = [_number(value, maximum=1) for value in values[4:]]
            if start > end:
                raise DataUnavailable("بازه‌ی تاریخ سفر بیمار معتبر نیست.")
            if [text_value(f"{column}9") for column in "ABCDE"] != [
                "منبع", "لید", "نوبت", "حضور", "عمل"
            ]:
                raise DataUnavailable("ساختار جدول منابع لید در تب سفر بیمار تغییر کرده است.")
            if [text_value(f"{column}9") for column in "GHIJK"] != [
                "ماه (سال‌ماه)", "لید", "نوبت", "حضور", "عمل"
            ]:
                raise DataUnavailable("ساختار جدول ماهانه در تب سفر بیمار تغییر کرده است.")
            campaign_headers = [
                text_value(f"{column}37") for column in "ABCDEFGHIJKLM"
            ]
            expected_campaign_headers = [
                "کمپین", "روش", "منبع لید", "هزینه", "لید", "نوبت",
                "حضور", "عمل", "هزینه هر لید", "هزینه هر نوبت",
                "CAC (هزینه هر عمل)", "درآمد تخمینی", "ROI سود",
            ]
            if campaign_headers != expected_campaign_headers:
                raise DataUnavailable("ساختار جدول کمپین‌ها در تب سفر بیمار تغییر کرده است.")

            source_rows = []
            month_rows = []
            for row_number in range(10, 36):
                source = text_value(f"A{row_number}")
                if source:
                    source_rows.append({
                        "source": source,
                        "leads": optional_number(f"B{row_number}", integer=True),
                        "appointments": optional_number(f"C{row_number}", integer=True),
                        "attendances": optional_number(f"D{row_number}", integer=True),
                        "operations": optional_number(f"E{row_number}", integer=True),
                    })
                month_label = text_value(f"G{row_number}")
                if month_label:
                    month_rows.append({
                        "month": month_label,
                        "leads": optional_number(f"H{row_number}", integer=True),
                        "appointments": optional_number(f"I{row_number}", integer=True),
                        "attendances": optional_number(f"J{row_number}", integer=True),
                        "operations": optional_number(f"K{row_number}", integer=True),
                    })
            campaign_rows = []
            for row_number in range(38, 138):
                campaign = text_value(f"A{row_number}")
                if not campaign:
                    continue
                campaign_rows.append({
                    "campaign": campaign,
                    "method": text_value(f"B{row_number}"),
                    "source": text_value(f"C{row_number}"),
                    "costToman": optional_number(f"D{row_number}"),
                    "leads": optional_number(f"E{row_number}", integer=True),
                    "appointments": optional_number(f"F{row_number}", integer=True),
                    "attendances": optional_number(f"G{row_number}", integer=True),
                    "operations": optional_number(f"H{row_number}", integer=True),
                    "costPerLeadToman": optional_number(f"I{row_number}"),
                    "costPerAppointmentToman": optional_number(f"J{row_number}"),
                    "costPerOperationToman": optional_number(f"K{row_number}"),
                    "estimatedRevenueToman": optional_number(f"L{row_number}"),
                    "profitRoi": optional_number(f"M{row_number}"),
                })
            return {
                "period": {"from": start, "to": end},
                "leads": counts[0],
                "appointments": counts[1],
                "attendances": counts[2],
                "operations": counts[3],
                "appointmentRate": rates[0],
                "attendanceRate": rates[1],
                "operationRate": rates[2],
                "bySource": source_rows,
                "byMonth": month_rows,
                "byCampaign": campaign_rows,
            }
    except DataUnavailable:
        raise
    except (OSError, KeyError, ValueError, StopIteration, zipfile.BadZipFile, ET.ParseError) as exc:
        raise DataUnavailable("خلاصه‌ی سفر بیمار از فایل تبلیغات خوانده نشد.") from exc


def _read_cells(filename, sheet_name, references):
    main_ns = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
    rel_ns = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}"
    package_ns = "{http://schemas.openxmlformats.org/package/2006/relationships}"
    path = _source_path(filename)
    references = set(references)
    try:
        with zipfile.ZipFile(path) as workbook:
            names = set(workbook.namelist())
            workbook_xml = ET.fromstring(workbook.read("xl/workbook.xml"))
            rels_xml = ET.fromstring(workbook.read("xl/_rels/workbook.xml.rels"))
            relationships = {
                relationship.attrib["Id"]: relationship.attrib["Target"]
                for relationship in rels_xml.findall(f"{package_ns}Relationship")
            }
            sheet = next(
                item for item in workbook_xml.find(f"{main_ns}sheets")
                if item.attrib.get("name") == sheet_name
            )
            target = relationships[sheet.attrib[f"{rel_ns}id"]].lstrip("/")
            if not target.startswith("xl/"):
                target = f"xl/{target}"
            if target not in names:
                raise DataUnavailable("تب موردنیاز در یکی از فایل‌های مجاز پیدا نشد.")

            cells = {}
            shared_indexes = set()
            with workbook.open(target) as sheet_stream:
                for _, cell in ET.iterparse(sheet_stream, events=("end",)):
                    if cell.tag != f"{main_ns}c":
                        continue
                    reference = cell.attrib.get("r")
                    if reference in references:
                        value = cell.find(f"{main_ns}v")
                        if cell.attrib.get("t") == "s" and value is not None:
                            shared_indexes.add(int(value.text))
                        cells[reference] = (
                            cell.attrib.get("t", ""),
                            value.text if value is not None else "",
                            "".join(
                                part.text or ""
                                for part in cell.iter(f"{main_ns}t")
                            ) if cell.attrib.get("t") == "inlineStr" else "",
                        )
                    cell.clear()

            shared_values = {}
            if shared_indexes:
                if "xl/sharedStrings.xml" not in names:
                    raise DataUnavailable("متن یکی از سلول‌های گزارش مالی خوانده نشد.")
                with workbook.open("xl/sharedStrings.xml") as shared_stream:
                    index = 0
                    for _, item in ET.iterparse(shared_stream, events=("end",)):
                        if item.tag != f"{main_ns}si":
                            continue
                        if index in shared_indexes:
                            shared_values[index] = "".join(
                                part.text or "" for part in item.iter(f"{main_ns}t")
                            )
                        index += 1
                        item.clear()

            result = {}
            for reference in references:
                cell_type, raw_value, inline_value = cells.get(reference, ("", "", ""))
                if cell_type == "s" and raw_value:
                    result[reference] = shared_values.get(int(raw_value), "")
                elif cell_type == "inlineStr":
                    result[reference] = inline_value
                else:
                    result[reference] = raw_value
            return result, datetime.datetime.fromtimestamp(
                path.stat().st_mtime, datetime.timezone.utc
            ).astimezone().isoformat(timespec="minutes")
    except DataUnavailable:
        raise
    except (OSError, KeyError, ValueError, StopIteration, zipfile.BadZipFile, ET.ParseError) as exc:
        raise DataUnavailable("یکی از خلاصه‌های مالی مجاز خوانده نشد.") from exc


def _financial_summary():
    pnl_refs = {
        f"{column}{row}"
        for row, columns in (
            (3, "ABCD"), (4, "ABCD"), (6, "ABCD"), (20, "ABCD"),
            (21, "ABCD"), (22, "ABCD"), (25, "ABCDEFGH"),
            (26, "ABCDEFGH"), (27, "ABCDEFGH"), (28, "ABCDEFGH"),
            (32, "ABCDE"), (33, "ABCDE"), (34, "ABCDE"), (35, "ABCDE"),
        )
        for column in columns
    }
    pnl, pnl_modified = _read_cells(
        FINANCE_FILES["basis"], "صورت سود و زیان", pnl_refs
    )
    periods = [pnl.get(f"{column}3", "") for column in "BCD"]
    if not all(periods):
        raise DataUnavailable("برچسب دوره‌های صورت سود و زیان کامل نیست.")

    def monthly_row(row, *, percentage=False, integer=False):
        values = []
        for column in "BCD":
            raw = pnl.get(f"{column}{row}", "")
            values.append(
                _number(raw, integer=integer, maximum=1 if percentage else None)
            )
        return values

    centers = []
    for row in (26, 27, 28):
        centers.append({
            "name": pnl.get(f"A{row}", ""),
            "netRevenue": monthly_row(row),
            "operatingProfit": [
                _number(pnl.get(f"{column}{row}", ""), minimum=None)
                for column in "EFG"
            ],
            "threeMonthMargin": _number(
                pnl.get(f"H{row}", ""), minimum=None, maximum=1
            ),
            "monthlyMargins": [
                _number(
                    pnl.get(f"{column}{row + 7}", ""),
                    minimum=None,
                    maximum=1,
                )
                for column in "BCD"
            ],
        })
    if any(not center["name"] for center in centers):
        raise DataUnavailable("جدول مراکز سود در مبنای مالی ساختار مورد انتظار را ندارد.")

    item_refs = {"C3", "F3"} | {
        f"{column}{row}"
        for row, columns in ((5, "BDFHJ"), (6, "BDFHJ"))
        for column in columns
    }
    items, items_modified = _read_cells(
        FINANCE_FILES["surgeryItems"], "داشبورد", item_refs
    )
    item_headers = [items.get(f"{column}5", "") for column in "BDFH"]
    if item_headers != [
        "تعداد عمل", "واریزی کل (تومان)", "درآمد اور", "درآمد تجهیزات"
    ]:
        raise DataUnavailable("ساختار خلاصه‌ی اقلام جراحی تغییر کرده است.")

    beauty_refs = {
        f"{column}{row}"
        for row in range(5, 18)
        for column in "ABCDEF"
    }
    beauty, beauty_modified = _read_cells(
        FINANCE_FILES["beautyIncome"], "خلاصه سالانه", beauty_refs
    )
    if beauty.get("A5") != "ماه" or beauty.get("D5") != "فروش":
        raise DataUnavailable("ساختار خلاصه‌ی درآمد زیبایی تغییر کرده است.")
    beauty_months = []
    issues = []
    for row in range(6, 18):
        month = beauty.get(f"A{row}", "")
        if not month:
            continue
        count = _number(beauty.get(f"B{row}", ""), integer=True)
        if count == 0 and not beauty.get(f"D{row}", "").strip("0. "):
            continue
        profit_raw = beauty.get(f"F{row}", "")
        if profit_raw.startswith("#"):
            profit = None
            issues.append(f"سود زیبایی در ردیف ماه «{month}» خطای فرمول دارد.")
        else:
            profit = _number(profit_raw, minimum=None)
        beauty_months.append({
            "month": month,
            "services": count,
            "sales": _number(beauty.get(f"D{row}", "")),
            "purchaseCost": _number(beauty.get(f"E{row}", "")),
            "profit": profit,
        })

    return {
        "sources": [
            {"file": FINANCE_FILES["basis"], "modifiedAt": pnl_modified, "unit": "ریال"},
            {"file": FINANCE_FILES["surgeryItems"], "modifiedAt": items_modified, "unit": "تومان"},
            {"file": FINANCE_FILES["beautyIncome"], "modifiedAt": beauty_modified, "unit": "تومان"},
        ],
        "profitAndLoss": {
            "periods": periods,
            "unit": "ریال",
            "grossRevenue": monthly_row(4),
            "netRevenue": monthly_row(6),
            "operatingProfit": monthly_row(20),
            "operatingMargin": monthly_row(21, percentage=True),
            "operations": monthly_row(22, integer=True),
            "centers": centers,
        },
        "surgeryItems": {
            "period": {
                "from": _date_cell(_number(items.get("C3", ""), integer=True)),
                "to": _date_cell(_number(items.get("F3", ""), integer=True)),
            },
            "operations": _number(items.get("B6", ""), integer=True),
            "depositsToman": _number(items.get("D6", "")),
            "operatingRoomToman": _number(items.get("F6", "")),
            "equipmentToman": _number(items.get("H6", "")),
        },
        "beautyIncome": {
            "unit": "تومان",
            "months": beauty_months,
            "issues": issues,
        },
        "payrollIncluded": False,
    }


def _marketing_summary():
    advertising_path = _source_path(ADVERTISING_FILE)
    modified = datetime.datetime.fromtimestamp(
        advertising_path.stat().st_mtime, datetime.timezone.utc
    ).astimezone().isoformat(timespec="minutes")
    def source_status(filename):
        candidate = Path(icos.DATA_DIR) / filename
        if candidate.is_symlink():
            raise DataUnavailable("یکی از خروجی‌های بازاریابی مسیر فایل معتبری ندارد.")
        if not candidate.exists():
            return {"available": False, "file": filename}
        safe_path = _source_path(filename)
        return {
            "available": True,
            "file": filename,
            "modifiedAt": datetime.datetime.fromtimestamp(
                safe_path.stat().st_mtime, datetime.timezone.utc
            ).astimezone().isoformat(timespec="minutes"),
        }

    return {
        "advertising": {"file": ADVERTISING_FILE, "modifiedAt": modified},
        "journey": _journey_summary(advertising_path),
        "digitalContent": source_status(DIGITAL_CONTENT_FILE),
        "ampoule": source_status(AMPOULE_FILE),
    }


def _content_summary():
    """تقویم محتوای دیجیتال (کسری و نگین): فقط ستون‌های غیرشخصی؛ ستون‌های شمارهٔ دایرکت و تب‌های پنهان خوانده نمی‌شوند."""
    path = _source_path(DIGITAL_CONTENT_FILE)
    try:
        tabs, _ = icos.read_xlsx(str(path))
    except (OSError, KeyError, ValueError, zipfile.BadZipFile) as exc:
        raise DataUnavailable("فایل تقویم محتوا خوانده نشد.") from exc

    def table(tab, header_row, keep):
        rows = tabs.get(tab) or []
        if len(rows) < header_row:
            return []
        head = [str(h).strip() for h in rows[header_row - 1]]
        idx = [head.index(k) for k in keep if k in head]
        out = []
        for r in rows[header_row:]:
            vals = [str(r[i]).strip() if i < len(r) else "" for i in idx]
            if sum(1 for v in vals if v) >= 2:
                out.append(dict(zip([head[i] for i in idx], vals)))
        return out

    posts = table("تقویم پست (کسری)", 1, ["کد پست", "روز هفته", "پیج", "قالب", "ستون محتوایی", "مرحله قیف", "خدمت", "موضوع", "cta", "وضعیت", "تاریخ انتشار واقعی", "ویو", "ریچ", "لایک", "کامنت", "سیو", "اشتراک", "تعامل کل", "نرخ تعامل از ریچ", "شماره دایرکت انتخاب‌شده (تعداد)", "محرک روانی", "سبک روایت", "نوبت از همین شماره‌ها"])
    stories = table("تقویم استوری (نگین)", 1, ["کد استوری", "تاریخ برنامه (شمسی)", "سبک روایت", "هفته", "پیج", "خدمت", "هدف", "استیکر", "فراخوان (CTA)", "وضعیت", "بازدید فریم اول", "بازدید فریم آخر", "مجموع لایک و ریپلای", "اجرا", "شماره دایرکت انتخاب‌شده (تعداد)", "نوبت مطب از این شماره‌ها", "عمل از این شماره‌ها"])
    weekly = table("داشبورد هفتگی", 4, ["هفته", "از", "تا", "پست برنامه", "پست منتشرشده", "اجرای تقویم پست", "ریچ کل پست‌ها", "تعامل کل", "نرخ تعامل", "استوری برنامه", "استوری انجام‌شده", "اجرای تقویم استوری", "بازدید فریم اول", "ماندگاری مخاطب (میانگین)", "لید دایرکت اینستا", "لید باکس اینستا", "کل لید کال سنتر", "نوبت مطب از لیدهای همان هفته", "سهم اینستا از کل لید"])
    columns = table("عملکرد ستون و قالب", 6, ["ستون محتوایی", "پست منتشرشده", "میانگین ریچ", "میانگین نرخ تعامل", "نرخ سیو از ریچ", "شماره دایرکت انتخاب‌شده", "شماره به‌ازای هر پست", "رتبه از نظر دایرکت"])
    modified = datetime.datetime.fromtimestamp(path.stat().st_mtime, datetime.timezone.utc).isoformat()
    return {"file": DIGITAL_CONTENT_FILE, "modifiedAt": modified, "posts": posts, "stories": stories, "weekly": weekly, "columns": columns}


def _benchmark_summary():
    path = _source_path(BENCHMARK_FILE)
    try:
        tabs, _ = icos.read_xlsx(str(path))
        main_ns = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
        with zipfile.ZipFile(path) as workbook:
            workbook_xml = ET.fromstring(workbook.read("xl/workbook.xml"))
        sheets = workbook_xml.find(f"{main_ns}sheets")
        if sheets is None:
            raise DataUnavailable("ساختار فایل بنچمارک معتبر نیست.")
        visible_tabs = {
            sheet.attrib["name"]
            for sheet in sheets
            if sheet.attrib.get("state", "visible") == "visible"
            and "name" in sheet.attrib
        }
    except DataUnavailable:
        raise
    except (OSError, KeyError, ValueError, zipfile.BadZipFile, ET.ParseError) as exc:
        raise DataUnavailable("فایل بنچمارک خوانده نشد.") from exc

    hidden_headers = (
        "نام بیمار", "نام مراجعه", "نام و نام", "شماره تماس", "تلفن", "موبایل",
        "کد ملی", "شناسه بیمار", "حقوق", "دستمزد", "ایمیل", "email",
        "phone", "patient", "national id", "salary", "password",
    )
    result_tabs = []
    tabs_truncated = False
    for tab_name, rows in tabs.items():
        if tab_name not in visible_tabs or not rows:
            continue
        header = [
            str(value).strip() if value is not None else ""
            for value in rows[0]
        ]
        keep = [
            index for index, value in enumerate(header)
            if not any(term in value.casefold() for term in hidden_headers)
        ][:30]
        if not keep:
            continue
        safe_header = [header[index] or f"ستون {index + 1}" for index in keep]
        data_rows = []
        cell_truncated = False
        for row in rows[1:]:
            if not any(index < len(row) and str(row[index]).strip() for index in keep):
                continue
            safe_row = []
            for index in keep:
                value = str(row[index]).strip() if index < len(row) and row[index] is not None else ""
                if len(value) > 500:
                    value = value[:500]
                    cell_truncated = True
                safe_row.append(value)
            data_rows.append(safe_row)
        result_tabs.append({
            "name": tab_name,
            "columns": safe_header,
            "rows": data_rows[:200],
            "truncated": len(data_rows) > 200 or len(header) > 30 or cell_truncated,
        })
        if len(result_tabs) == 40:
            tabs_truncated = True
            break

    if not result_tabs:
        raise DataUnavailable("در تب‌های قابل‌نمایش بنچمارک، جدول قابل‌استفاده‌ای پیدا نشد.")
    modified = datetime.datetime.fromtimestamp(
        path.stat().st_mtime, datetime.timezone.utc
    ).astimezone().isoformat(timespec="minutes")
    return {
        "file": BENCHMARK_FILE,
        "modifiedAt": modified,
        "tabs": result_tabs,
        "tabsTruncated": tabs_truncated,
    }


def _surgery_kind(value):
    """Obesity if the operation includes a sleeve or bypass (so «اسلیو/کیسه صفرا» is obesity); therapeutic for hernia or gallbladder alone."""
    text = str(value or "")
    if any(k in text for k in OBESITY_KEYWORDS):
        return "obesity"
    if any(k in text for k in THERAPEUTIC_KEYWORDS):
        return "therapeutic"
    return "other" if text.strip() else None


def _overview_targets(year, month):
    """Monthly targets from the manager's goals file only; an empty cell means no target. Never guessed."""
    try:
        tabs, _ = icos.read_xlsx(str(_source_path(GOALS_FILE)))
    except (OSError, KeyError, ValueError, zipfile.BadZipFile, DataUnavailable):
        return {"available": False}
    key = f"{year}-{month:02d}"
    wanted = {
        ("کلینیک", "هدف تعداد عمل"): "surgeryTotal",
        ("کلینیک", "هدف تعداد عمل چاقی"): "obesity",
        ("کلینیک", "هدف تعداد عمل درمانی"): "therapeutic",
        ("آمپول", "هدف تعداد بیمار"): "ampoule",
    }
    out = {"available": True}
    for rows in tabs.values():
        if not rows or [str(c).strip() for c in rows[0][:4]] != ["ماه", "بخش", "شاخص", "مقدار"]:
            continue
        for row in rows[1:]:
            cells = [str(c).strip() for c in list(row) + [""] * 6]
            name = wanted.get((cells[1], cells[2]))
            if icos.to_en(cells[0]) != key or not name:
                continue
            try:
                value = _number(cells[3], integer=True) if cells[3] else None
            except DataUnavailable:
                value = None
            out[name] = {"value": value, "proposed": cells[5].startswith("پیشنهاد")}
    return out


def _goal_rows():
    """همهٔ ردیف‌های شیت اهداف (ماه، بخش، شاخص، مقدار، واحد، یادداشت) برای ورود یک‌بارهٔ صفحهٔ هدف‌گذاری. دادهٔ بیمار ندارد."""
    try:
        tabs, _ = icos.read_xlsx(str(_source_path(GOALS_FILE)))
    except (OSError, KeyError, ValueError, zipfile.BadZipFile, DataUnavailable):
        return None
    out = []
    for rows in tabs.values():
        if not rows or [str(c).strip() for c in rows[0][:4]] != ["ماه", "بخش", "شاخص", "مقدار"]:
            continue
        for row in rows[1:]:
            cells = [str(c).strip() for c in list(row) + [""] * 6]
            if not cells[0] or not cells[2]:
                continue
            out.append({"month": icos.to_en(cells[0]), "unit": cells[1], "metric": cells[2], "value": icos.to_en(cells[3]), "measure": cells[4], "note": cells[5][:200]})
    return out


def _overview_summary(month=None):
    """Counts only (no names): a month's operations by kind (Ghouti's Room/آنلاین tabs), pending obesity bookings, ampoule clinic visits, targets.
    Default month: the current month, or the previous one while the current month has no completed operation yet."""
    tabs, modified = _read_source("surgery")
    today = datetime.datetime.now(ZoneInfo("Asia/Tehran")).date()
    cur_year, cur_month, _ = icos.g2j(today.year, today.month, today.day)
    from portal_overview_snapshot import count_surgery, crm_visits
    selected = {tab: _required_tab(tabs, tab) for tab in ("Room", "آنلاین")}
    def counts(m):
        try:
            return count_surgery(selected, m)
        except ValueError as exc:
            raise DataUnavailable("سرستون‌های نوع، ماه یا وضعیت عمل در شیت جراحی پیدا نشدند.") from exc
    chosen = month if month in range(1, 13) else None
    if chosen is None:
        chosen = cur_month
        done, booked = counts(chosen)
        if not sum(done.values()) and cur_month > 1:
            chosen = cur_month - 1
            done, booked = counts(chosen)
    else:
        done, booked = counts(chosen)
    month = chosen
    year = cur_year if month <= cur_month else cur_year - 1
    next_month = month % 12 + 1
    ampoule = crm_visits(year, month)
    return {
        "modifiedAt": modified,
        "period": f"{PERSIAN_MONTHS_ORDERED[month - 1]} {year}",
        "nextPeriod": PERSIAN_MONTHS_ORDERED[next_month - 1],
        "done": done,
        "bookedObesity": booked,
        "ampouleClinicVisits": ampoule,
        "targets": _overview_targets(year, month),
        "month": month,
        "months": [{"month": m, "label": PERSIAN_MONTHS_ORDERED[m - 1]} for m in range(1, cur_month + 1)],
    }


def _finance_month():
    import csv as _csv
    base = PROJECT_ROOT / "data/ICOS-data"
    folder = base / "finance-aban"
    def rows(path):
        try:
            with open(path, encoding="utf-8-sig", newline="") as f:
                return list(_csv.DictReader(f))
        except OSError:
            return []
    out = {"period": "1405-08", "available": folder.exists()}
    for key in ("costs", "data-tab", "hospital-deposits", "or-consumption", "patient-cheques", "petty-cash"):
        out[key] = rows(folder / f"finance-aban__{key}.csv")
    out["docShare"] = rows(base / "crm-aban/crm-aban__doc-share-report.csv")
    try:
        out["summary"] = json.loads((folder / "summary.json").read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        out["summary"] = {}
    return out


def _ads_sheet():
    """ردیف‌های تب «تبلیغات» و «برنامه بودجه …» شیت تبلیغات فاطمه (تازه‌ترین خروجی). بدون دادهٔ بیمار."""
    base = Path(icos.DATA_DIR)
    found = [p for p in base.glob("تبلیغات*.xlsx") if re.fullmatch(r"تبلیغات( \(\d+\))?\.xlsx", p.name)]
    if not found:
        raise DataUnavailable("شیت تبلیغات در پوشهٔ داده نیست.")
    path = max(found, key=lambda p: p.stat().st_mtime)
    tabs, _ = icos.read_xlsx(str(path))
    def table(rows, must):
        for i, r in enumerate(rows[:10]):
            h = [str(v or "").strip() for v in r]
            if must in h:
                return [dict(zip(h, [str(v or "").strip() for v in row])) for row in rows[i + 1:] if any(str(v or "").strip() for v in row)]
        return []
    ads = [r for r in table(tabs.get("تبلیغات", []), "روش تبلیغ") if r.get("روش تبلیغ") and r.get("کمپین یا موضوع")]
    budget = {t: table(rows, "روش تبلیغ") for t, rows in tabs.items() if t.startswith("برنامه بودجه")}
    modified = datetime.datetime.fromtimestamp(path.stat().st_mtime, datetime.timezone.utc).isoformat()
    return {"file": path.name, "modifiedAt": modified, "ads": ads, "budget": budget}


def _my_payroll(user):
    toks = lambda v: [t for t in re.sub(r"[()]", " ", str(v or "").replace("ي", "ی").replace("ك", "ک").replace("\u200c", "").replace("تغذیه", "")).split() if t not in {"دکتر", "خانم", "آقای"}]
    mine = toks(user.get("name"))
    months = {}
    for rec in finance_uploads.load(_uploads_root(), "payroll"):
        people = rec.get("data", {}).get("people", [])
        hits = [p for p in people if mine and all(t in "".join(toks(p["name"])) for t in mine)]
        if len(hits) == 1:
            months[rec.get("meta", {}).get("month", rec["uploadedAt"][:6])] = {"name": hits[0]["name"], "unit": hits[0]["unit"], "rule": hits[0]["rule"], "note": hits[0]["note"], "values": hits[0]["values"], "columns": rec["data"].get("columns", [])}
    return {"months": [dict(month=k, **v) for k, v in sorted(months.items(), reverse=True)]}


def _crm_overview():
    """تجمیع ماهانهٔ پذیرش‌های CRM (مهر و آبان، و هر خروجی تازه‌تر در همان پوشه‌ها): تعداد خدمت‌گیرندهٔ یکتا و دریافتی (ریال) به تفکیک بخش.
    فقط عدد برمی‌گردد؛ نام، موبایل و کد ملی از سرور بیرون نمی‌رود."""
    import csv as _csv, re as _re, glob as _glob
    base = PROJECT_ROOT / "data/ICOS-data"
    tr = str.maketrans("۰۱۲۳۴۵۶۷۸۹", "0123456789")
    num = lambda v: float(_re.sub(r"[^\d.]", "", str(v or "").translate(tr)) or 0)
    def load(path):
        try:
            with open(path, encoding="utf-8-sig", newline="") as f:
                return list(_csv.DictReader(f))
        except OSError:
            return []
    def dept(b):
        b = str(b or "")
        return "surgery" if "جراحی" in b else "ampoule" if "آمپول" in b else "beauty" if "زیبایی" in b or "لیزر" in b else "other"
    out, seen = {}, set()
    files = sorted(_glob.glob(str(base / "crm-*/crm-*__reception-list*.csv")), reverse=True)
    for path in files:
        rows = load(path)
        acc = {}
        if "crm-mehr" in path:
            acc = {r.get("rec"): r for r in load(base / "crm-mehr/crm-mehr__accounting-receptions.csv")}
        for r in rows:
            rid = r.get("شماره پذیرش") or ""
            if not rid or rid in seen:
                continue
            seen.add(rid)
            date = str(r.get("تاریخ") or "").translate(tr)
            m = _re.match(r"(\d{4})/(\d{1,2})", date)
            if not m:
                continue
            key = f"{m.group(1)}/{int(m.group(2)):02d}"
            if "مبلغ نقدی" in r:
                rev = sum(num(r.get(k)) for k in ("مبلغ نقدی", "مبلغ کارتخوان", "مبلغ کارت به کارت", "مبلغ واریزی به طرف حساب"))
            else:
                a = acc.get(rid) or {}
                rev = sum(num(a.get(k)) for k in ("cash", "card", "c2c", "party"))
            who = _re.sub(r"\D", "", str(r.get("شماره موبایل") or "").translate(tr))[-10:] or rid
            for d in {dept(r.get("بخش")), "clinic"}:
                b = out.setdefault(key, {}).setdefault(d, {"clients": set(), "revenue": 0.0, "receptions": 0})
                b["clients"].add(who); b["revenue"] += rev; b["receptions"] += 1
    return {k: {d: {"clients": len(v["clients"]), "revenue": round(v["revenue"]), "receptions": v["receptions"]} for d, v in ds.items()} for k, ds in out.items()}


def _overview_series():
    """شمارش ماهانهٔ عمل از شیت قوتی (چاقی، درمانی، رزرو همان ماه و ماه بعد) از فروردین تا ماه جاری؛ فقط عدد."""
    tabs, modified = _read_source("surgery")
    today = datetime.datetime.now(ZoneInfo("Asia/Tehran")).date()
    year, cur, _ = icos.g2j(today.year, today.month, today.day)
    from portal_overview_snapshot import count_surgery
    selected = {tab: _required_tab(tabs, tab) for tab in ("Room", "آنلاین")}
    months = []
    for m in range(1, cur + 1):
        try:
            done, booked = count_surgery(selected, m)
        except ValueError:
            continue
        months.append({"month": m, "label": PERSIAN_MONTHS_ORDERED[m - 1], "obesity": done["obesity"], "therapeutic": done["therapeutic"], "bookedCurrent": booked["current"], "bookedNext": booked["next"]})
    return {"year": year, "currentMonth": cur, "months": months, "targets": _overview_targets(year, cur), "modifiedAt": modified, "crm": _crm_overview()}


def payload_kind_is_survey(handler):
    """نوع بارگذاری از نشانی (?kind=survey) — بدنه هنوز خوانده نشده است."""
    return dict(parse_qsl(urlsplit(handler.path).query)).get("kind") == "survey"


def _uploads_root():
    """فایل‌های مالی بارگذاری‌شده؛ برای آزمون می‌توان پوشهٔ جدا داد (CLINIC_FINANCE_UPLOADS)."""
    return Path(os.environ.get("CLINIC_FINANCE_UPLOADS") or PROJECT_ROOT / ".local")


# چه کسی گزارش تجمیعی را می‌بیند: (نقش‌ها، مجوزها). مدیر همیشه.
REPORT_GATES = {
    "/api/dashboard": ({"owner"}, ("reports",)),
    "/api/marketing": (set(), ("marketing",)),
    "/api/benchmark": (set(), ("marketing",)),
    "/api/beauty": ({"beauty_lead", "beauty"}, ("fin",)),
}
_DASH_CACHE = {}
DASH_CACHE_SECONDS = 300


def _data_mtime():
    try:
        return max((p.stat().st_mtime for p in Path(icos.DATA_DIR).iterdir() if p.is_file()), default=0)
    except OSError:
        return 0


def cached_dashboard(month=None):
    """پاسخ نمای کلی تا ۵ دقیقه نگه داشته می‌شود؛ کلید = ماه + زمان آخرین تغییر فایل‌های داده."""
    key, now = (month, _data_mtime()), time.time()
    hit = _DASH_CACHE.get(key)
    if hit and now - hit[0] < DASH_CACHE_SECONDS:
        return hit[1]
    body = build_dashboard(month)
    _DASH_CACHE.clear() if len(_DASH_CACHE) > 16 else None
    _DASH_CACHE[key] = (now, body)
    return body


def build_dashboard(month=None):
    return {
        "generatedAt": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"),
        "callCenter": _call_center_summary(),
        "support": _support_summary(),
        "surgery": _surgery_summary(),
        "overview": _safe(lambda: _overview_summary(month)),
    }


def _safe(builder):
    try:
        return builder()
    except DataUnavailable as exc:
        return {"error": str(exc)}


class PortalHandler(BaseHTTPRequestHandler):
    manager_auth = None
    users = None
    store = None
    patients = None
    automation = None

    def _send_raw_json(self, payload, gz):
        """پاسخ JSON آماده (شاید از قبل فشرده) با همان سرآیندهای امنیتی _send."""
        zipped = gz and payload[:2] == b"\x1f\x8b"
        self.send_response(200)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        if zipped:
            self.send_header("Content-Encoding", "gzip")
            self.send_header("Vary", "Accept-Encoding")
        self.send_header("Content-Length", str(len(payload)))
        for name, value in SECURITY_HEADERS.items():
            if name == "Content-Security-Policy" and _nb_origin():
                value = value + f"; frame-src {_nb_origin()}"
            self.send_header(name, value)
        self.end_headers()
        self.wfile.write(payload)

    def _send(self, status, body, content_type, extra_headers=None, gz_key=None):
        payload = body if isinstance(body, bytes) else body.encode("utf-8")
        compress = (status == 200 and len(payload) > 4096 and content_type.startswith("application/json")
                    and "gzip" in (self.headers.get("Accept-Encoding") or ""))
        if compress:
            # فایل‌های بزرگ ثابت (اطلاعات آبان) فقط یک بار فشرده می‌شوند.
            payload = _gzip_cached(gz_key, payload) if gz_key else gzip.compress(payload, 1)
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        if compress:
            self.send_header("Content-Encoding", "gzip")
            self.send_header("Vary", "Accept-Encoding")
        self.send_header("Content-Length", str(len(payload)))
        for name, value in SECURITY_HEADERS.items():
            if extra_headers and name in extra_headers:
                continue
            if name == "Content-Security-Policy" and _nb_origin():
                value = value + f"; frame-src {_nb_origin()}"
            self.send_header(name, value)
        for name, value in (extra_headers or {}).items():
            for v in (value if isinstance(value, list) else [value]):
                self.send_header(name, v)
        cors = self._site_cors()
        if cors:
            self.send_header("Access-Control-Allow-Origin", cors)
            self.send_header("Access-Control-Allow-Headers", "Content-Type")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Vary", "Origin")
        self.end_headers()
        self.wfile.write(payload)

    def _manager_token(self):
        cookie = SimpleCookie()
        try:
            cookie.load(self.headers.get("Cookie", ""))
        except CookieError:
            return ""
        morsel = cookie.get(MANAGER_COOKIE)
        return morsel.value if morsel else ""

    def _cookie(self, name):
        cookie = SimpleCookie()
        try:
            cookie.load(self.headers.get("Cookie", ""))
        except CookieError:
            return ""
        morsel = cookie.get(name)
        return morsel.value if morsel else ""

    def _device(self):
        # نشانی مرورگر (نه نشانی اینترنت): کوکی دزدیده‌شده در مرورگر دیگری کار نمی‌کند، ولی عوض شدن اینترنت کاربر را بیرون نمی‌اندازد.
        return hashlib.sha256((self.headers.get("User-Agent") or "").encode("utf-8", "ignore")).hexdigest()[:24]

    def _agent_api(self, path):
        """لایهٔ ایجنت (فاز D): فقط‌خواندنی، فقط تجمیعی، با توکن جدا، IP مجاز و سقف درخواست؛ بدون کوکی کارکنان."""
        import agent
        if not isinstance(PortalHandler.__dict__.get("agent_gate"), agent.Gate):
            PortalHandler.agent_gate = agent.Gate()
        gate = PortalHandler.agent_gate
        code, why = gate.check(self._client(), self.headers.get("Authorization", ""))
        if code != 200:
            self._send(code, json.dumps({"error": why}, ensure_ascii=False), "application/json; charset=utf-8")
            return
        store = getattr(self, "store", None)
        snap = Path(store.folder) / "agent.sqlite3" if store else ROOT / ".local" / "agent.sqlite3"
        q = dict(parse_qsl(urlsplit(self.path).query))
        try:
            body = agent.metrics(snap) if path.endswith("metrics") else agent.query(snap, q.get("kpi", ""), q.get("from", ""), q.get("to", ""), q.get("group", ""))
        except ValueError as exc:
            self._send(400, json.dumps({"error": str(exc)}, ensure_ascii=False), "application/json; charset=utf-8")
            return
        self._send(200, json.dumps(body, ensure_ascii=False), "application/json; charset=utf-8")

    def _ai(self, path, payload):
        """دستیار هوشمند: هر کارمند واردشده؛ تنظیمات و آزمون فقط مدیر. منطق در assistant.py."""
        js = "application/json; charset=utf-8"
        u, ai = self._user(), getattr(self, "assistant", None)
        if not u or u.get("mustChange") or not ai:
            self._send(503 if u and not ai else 401, json.dumps({"error": "دستیار در دسترس نیست." if u else "وارد شوید."}, ensure_ascii=False), js)
            return
        name, role = u["username"], auth.user_role(u)
        try:
            if path in ("/api/ai/config", "/api/ai/test") and role != "manager":
                raise assistant.AssistantError("فقط مدیر.", 403)
            if path == "/api/ai/config":
                ai.save_config(payload)
            if path == "/api/ai/ask":
                staff = {x for p in self.users.users.values() for x in [p["name"], str(p["name"]).split()[-1]] if x} if self.users.users else set()
                body = ai.ask(name, role, payload, staff)
            elif path == "/api/ai/result":
                body = ai.result(name, payload.get("job", ""))
            elif path == "/api/ai/test":
                body = {"results": ai.test()}
            else:
                body = ai.status(name, role)
        except assistant.AssistantError as exc:
            self._send(exc.status, json.dumps({"error": str(exc)}, ensure_ascii=False), js)
            return
        self._send(200, json.dumps(body, ensure_ascii=False), js)

    def _client(self):
        if os.environ.get("CLINIC_BEHIND_PROXY") == "1" and self.client_address[0] in ("127.0.0.1", "::1"):
            fwd = self.headers.get("X-Forwarded-For", "").split(",")[-1].strip()
            if fwd:
                return fwd
        return self.client_address[0]

    def _user(self):
        return self.users.session(self._cookie(USER_COOKIE), self._client(), self._device()) if self.users else None

    def _can(self, perm):
        u = self._user()
        return bool(u) and not u.get("mustChange") and auth.allowed(u, perm)

    def _store_allowed(self, coll):
        """مجموعه‌های مالی فقط برای مدیر، دکتر، واحد مالی و (برای صندوق) پذیرش. پروندهٔ پرسنلی (hr.*) فقط مدیر."""
        if str(coll).startswith("hr."):
            return self._is_manager()
        if coll in {"fin.payrollConfig", "fin.payrollInputs", "fin.payrollRuns", "fin.fixedAssets"}:
            return self._is_manager() or self._can("fin")
        if coll == "fin.services":
            return self._is_manager() or any(self._can(p) for p in ("fin", "finance-p", "fin-reception", "reception"))
        if not coll.startswith("fin."):
            return True
        return self._is_manager() or any(self._can(p) for p in ("fin", "finance-p", "fin-reception"))

    def _report_allowed(self, path):
        """گزارش‌های تجمیعی فقط با ورود و مجوز (بند ۴): نقش‌ها و مجوزها در REPORT_GATES."""
        if self._is_manager():
            return True
        u = self._user()
        if not u or u.get("mustChange"):
            return False
        roles, perms = REPORT_GATES[path]
        return auth.user_role(u) in roles or any(auth.allowed(u, p) for p in perms)

    def _is_manager(self):
        u = self._user()
        if u and u["role"] == "manager" and not u.get("mustChange"):
            return True
        return (
            self.manager_auth is not None
            and self.manager_auth.is_valid(
                self._manager_token(), self._client()
            )
        )

    def _site_cors(self):
        """فقط دو مسیر عمومی نوبت‌گیری (دیدن ساعت‌های خالی و ثبت درخواست) از مبدأ سایت کلینیک اجازهٔ خواندن دارند؛ هیچ کوکی یا مجوزی با آن‌ها نمی‌رود."""
        if urlsplit(self.path).path not in SITE_PUBLIC_PATHS:
            return ""
        origin = self.headers.get("Origin", "")
        return origin if origin in _site_origins() else ""

    def _same_origin(self):
        host = self.headers.get("Host", "")
        try:
            host_name = urlsplit("//" + host).hostname
        except ValueError:
            return False
        # نام‌های عمومی مجاز (هاست) فقط از متغیر محیطی؛ پیش‌فرض فقط همین رایانه.
        public = {h.strip().casefold() for h in os.environ.get("CLINIC_PUBLIC_HOSTS", "").split(",") if h.strip()}
        if host_name not in {"localhost", "127.0.0.1"} and (host_name or "").casefold() not in public:
            return False
        origin = self.headers.get("Origin")
        return not origin or urlsplit(origin).netloc.casefold() == host.casefold() or bool(self._site_cors())

    def _strict_same_origin(self):
        host = self.headers.get("Host", "")
        origin = self.headers.get("Origin", "")
        if not host or not origin or not self._same_origin():
            return False
        if self._site_cors():
            return True
        try:
            parsed = urlsplit(origin)
        except ValueError:
            return False
        return parsed.scheme in {"http", "https"} and parsed.netloc.casefold() == host.casefold()

    def do_GET(self):
        if not self._same_origin():
            self._send(403, "درخواست فقط از همین رایانه مجاز است.", "text/plain; charset=utf-8")
            return

        path = urlsplit(self.path).path
        if path == "/api/automation":
            # صفحهٔ «اتوماسیون‌ها»: فقط مدیر؛ آخرین اجرا، تعداد، خطا و ثبت‌های ۴۸ ساعت اخیر (بدون شماره و نام بیمار)
            js = "application/json; charset=utf-8"
            if not self._is_manager():
                self._send(403 if self._user() else 401, json.dumps({"error": "فقط مدیر."}, ensure_ascii=False), js)
                return
            auto = getattr(self, "automation", None)
            body = {"jobs": auto.status(), "outbox": auto.outbox(limit=300)} if auto else {"jobs": [], "outbox": [], "off": True}
            self._send(200, json.dumps(body, ensure_ascii=False), js)
            return
        if path in REPORT_GATES and not self._report_allowed(path):
            status = 403 if self._user() or self._is_manager() else 401
            self._send(status, json.dumps({"error": "برای این گزارش باید با نقش مجاز وارد شوید."}, ensure_ascii=False), "application/json; charset=utf-8")
            return
        if path == "/api/dashboard":
            try:
                q = dict(parse_qsl(urlsplit(self.path).query))
                body = json.dumps(cached_dashboard(int(q["month"]) if q.get("month", "").isdigit() else None), ensure_ascii=False).encode("utf-8")
            except DataUnavailable as exc:
                logging.error("Dashboard data unavailable: %s", exc)
                self._send(
                    503,
                    json.dumps({"error": str(exc)}, ensure_ascii=False),
                    "application/json; charset=utf-8",
                )
                return
            self._send(200, body, "application/json; charset=utf-8")
            return
        if path == "/api/beauty":
            try:
                body = json.dumps(
                    _beauty_dashboard_summary(), ensure_ascii=False
                ).encode("utf-8")
            except DataUnavailable as exc:
                logging.error("Beauty dashboard data unavailable: %s", exc)
                self._send(
                    503,
                    json.dumps({"error": str(exc)}, ensure_ascii=False),
                    "application/json; charset=utf-8",
                )
                return
            self._send(200, body, "application/json; charset=utf-8")
            return
        if path == "/api/marketing":
            try:
                body = json.dumps(_marketing_summary(), ensure_ascii=False).encode("utf-8")
            except DataUnavailable as exc:
                logging.error("Marketing data unavailable: %s", exc)
                self._send(
                    503,
                    json.dumps({"error": str(exc)}, ensure_ascii=False),
                    "application/json; charset=utf-8",
                )
                return
            self._send(200, body, "application/json; charset=utf-8")
            return
        if path == "/api/benchmark":
            try:
                body = json.dumps(_benchmark_summary(), ensure_ascii=False).encode("utf-8")
            except DataUnavailable as exc:
                logging.error("Benchmark data unavailable: %s", exc)
                self._send(
                    503,
                    json.dumps({"error": str(exc)}, ensure_ascii=False),
                    "application/json; charset=utf-8",
                )
                return
            self._send(200, body, "application/json; charset=utf-8")
            return
        if path == "/api/crm/reports":
            if not self._is_manager():
                self._send(
                    401,
                    json.dumps({"error": "برای دیدن گزارش CRM باید مدیر وارد شود."}, ensure_ascii=False),
                    "application/json; charset=utf-8",
                )
                return
            try:
                body = json.dumps(
                    {"reports": crm_reports.load_reports(CRM_REPORTS_DIR)},
                    ensure_ascii=False,
                ).encode("utf-8")
            except crm_reports.CrmInputError as exc:
                logging.error("CRM reports unavailable: %s", exc)
                self._send(
                    503,
                    json.dumps({"error": str(exc)}, ensure_ascii=False),
                    "application/json; charset=utf-8",
                )
                return
            self._send(200, body, "application/json; charset=utf-8")
            return
        if path == "/api/manager/session":
            body = json.dumps(
                {"authenticated": self._is_manager()}, ensure_ascii=False
            )
            self._send(200, body, "application/json; charset=utf-8")
            return
        if path == "/api/finance":
            if not self._is_manager():
                self._send(
                    401,
                    json.dumps({"error": "برای دیدن بخش مالی باید مدیر وارد شود."}, ensure_ascii=False),
                    "application/json; charset=utf-8",
                )
                return
            try:
                body = json.dumps(_financial_summary(), ensure_ascii=False).encode("utf-8")
            except DataUnavailable as exc:
                logging.error("Financial summary unavailable: %s", exc)
                self._send(
                    503,
                    json.dumps({"error": str(exc)}, ensure_ascii=False),
                    "application/json; charset=utf-8",
                )
                return
            self._send(200, body, "application/json; charset=utf-8")
            return

        if path.startswith("/api/integrations/"):
            self._integration_get(path)
            return
        if path == "/api/aban-review":
            # دادهٔ واقعی آبان فقط برای کاربر واردشده (بعد از ساخت رمز شخصی)؛ فایل خصوصی .local با مجوز 600.
            u = self._user()
            if not u or u.get("mustChange"):
                self._send(401, json.dumps({"error": "برای دیدن اطلاعات بیماران وارد شوید."}, ensure_ascii=False), "application/json; charset=utf-8")
                return
            snapshot = PROJECT_ROOT / ".local/aban-review.json"
            if not snapshot.exists():
                self._send(503, json.dumps({"error": "فایل اطلاعات آبان ساخته نشده است (scripts/aban_review.py)."}, ensure_ascii=False), "application/json; charset=utf-8")
                return
            # هر نقش فقط دادهٔ مجاز خودش را می‌گیرد (access.py).
            perms = ["*"] if self._is_manager() else auth.perms_of(auth.user_role(u))
            owner = access.sales_owner(u)
            if owner:
                try:
                    base, _ = _sales_base()
                    data = access.sales_snapshot(base, owner, self.store.lead_owners())
                except (OSError, ValueError):
                    self._send(503, '{"error":"Sales baseline unavailable"}', "application/json")
                    return
                self._send(200, json.dumps(data, ensure_ascii=False), "application/json; charset=utf-8")
                return
            kind = access.profile(perms)
            gz_key = ("aban", snapshot.stat().st_mtime_ns, kind)
            body = snapshot.read_bytes() if kind == "all" else _aban_public_body(snapshot, kind, perms)
            self._send(200, body, "application/json; charset=utf-8", gz_key=gz_key)
            return
        if path == "/api/payroll/mine":
            # «پرداختی من»: فقط ردیف خود کاربر از حقوق ماه‌های بارگذاری‌شده (تطبیق نام چارت با نام شیت حقوق؛ فقط اگر یکتا باشد).
            u = self._user()
            if not u or u.get("mustChange"):
                self._send(401, json.dumps({"error": "وارد شوید."}, ensure_ascii=False), "application/json; charset=utf-8")
                return
            self._send(200, json.dumps(_my_payroll(u), ensure_ascii=False), "application/json; charset=utf-8")
            return
        if path == "/api/targets-sheet":
            if not self._is_manager():
                self._send(403, json.dumps({"error": "فقط مدیر."}, ensure_ascii=False), "application/json; charset=utf-8")
                return
            rows = _goal_rows()
            if rows is None:
                self._send(503, json.dumps({"error": "فایل اهداف در دسترس نیست."}, ensure_ascii=False), "application/json; charset=utf-8")
                return
            self._send(200, json.dumps({"rows": rows}, ensure_ascii=False), "application/json; charset=utf-8")
            return
        if path == "/api/overview-series":
            if not self._user():
                self._send(401, json.dumps({"error": "وارد شوید."}, ensure_ascii=False), "application/json; charset=utf-8")
                return
            try:
                self._send(200, json.dumps(_overview_series(), ensure_ascii=False), "application/json; charset=utf-8")
            except DataUnavailable as exc:
                self._send(503, json.dumps({"error": str(exc)}, ensure_ascii=False), "application/json; charset=utf-8")
            return
        if path.startswith("/api/patient/"):
            self._patient_get(path)
            return
        if path == "/api/audit":
            if not self._is_manager():
                self._send(403, json.dumps({"error": "فقط مدیر."}, ensure_ascii=False), "application/json; charset=utf-8")
                return
            days = dict(parse_qsl(urlsplit(self.path).query)).get("days", "7")
            self._send(200, json.dumps(audit_read(int(days) if days.isdigit() else 7), ensure_ascii=False), "application/json; charset=utf-8")
            return
        if path == "/api/files/get":
            u = self._user()
            fid = dict(parse_qsl(urlsplit(self.path).query)).get("id", "")
            folder = Path(os.environ.get("CLINIC_PORTAL_DATA") or Path.home() / ".clinic-portal") / "files"
            if not u or u.get("mustChange") or not re.fullmatch(r"[0-9a-f]{24}", fid) or not (folder / f"{fid}.bin").exists():
                self._send(404, "یافت نشد.", "text/plain; charset=utf-8")
                return
            meta = json.loads((folder / f"{fid}.json").read_text(encoding="utf-8"))
            mime = meta.get("mime", "application/octet-stream")
            # عکس و PDF در مرورگر باز می‌شود؛ بقیه فقط دانلود. نام فایل به‌صورت امن (RFC 5987).
            disp = "inline" if mime.startswith("image/") or mime == "application/pdf" else "attachment"
            from urllib.parse import quote as _q
            self._send(200, (folder / f"{fid}.bin").read_bytes(), mime, {"Content-Disposition": f"{disp}; filename*=UTF-8''{_q(meta.get('name') or 'file')}", "Cache-Control": "private, max-age=3600"})
            return
        if path == "/api/store/history":
            u = self._user()
            if not u or u.get("mustChange") or not getattr(self, "store", None):
                self._send(401, json.dumps({"error": "وارد شوید."}, ensure_ascii=False), "application/json; charset=utf-8")
                return
            q = dict(parse_qsl(urlsplit(self.path).query))
            coll, rid = q.get("c", ""), q.get("id", "")
            if not coll or not rid or not self._store_allowed(coll) or not access.pull_allowed(auth.perms_of(auth.user_role(u)), coll):
                self._send(403, json.dumps({"error": "دسترسی ندارید."}, ensure_ascii=False), "application/json; charset=utf-8")
                return
            self._send(200, json.dumps({"history": self.store.history(coll, rid)}, ensure_ascii=False), "application/json; charset=utf-8")
            return
        if path == "/api/store/pull":
            u = self._user()
            if not u or u.get("mustChange") or not getattr(self, "store", None):
                self._send(401, json.dumps({"error": "وارد شوید."}, ensure_ascii=False), "application/json; charset=utf-8")
                return
            q = dict(parse_qsl(urlsplit(self.path).query))
            since = int(q["since"]) if q.get("since", "").isdigit() else 0
            perms = auth.perms_of(auth.user_role(u))
            allowed = lambda c: self._store_allowed(c) and access.pull_allowed(perms, c)
            owner = access.sales_owner(u)
            if not owner:
                # بدون فیلتر مالک لید: پاسخ مستقیم از JSON ذخیره‌شده؛ درخواست‌های هم‌زمانِ هم‌دسترسی یک بار ساخته می‌شوند.
                key = (since, self.store.version(), self._is_manager(), tuple(sorted(perms)), tuple(self._can(p) for p in ("fin", "finance-p", "fin-reception", "reception")))
                gz = "gzip" in (self.headers.get("Accept-Encoding") or "")
                payload = _pull_page(key, lambda: self.store.pull_json(since, allowed), gz)
                self._send_raw_json(payload, gz)
                return
            body = self.store.pull(since, allowed)
            if owner:
                try:
                    _, baseline = _sales_base()
                except (OSError, ValueError):
                    self._send(503, '{"error":"Sales baseline unavailable"}', "application/json")
                    return
                owners = dict(baseline, **self.store.lead_owners())
                for ch in body["changes"]:
                    coll, value = ch["c"], ch.get("d") or {}
                    if coll not in {"demo.state.leads", "demo.state.intakes", "demo.state.salesFollowups"} or ch.get("del"):
                        continue
                    key = ch["id"] if coll == "demo.state.leads" else value.get("leadId") if isinstance(value, dict) else None
                    if owners.get(key) != owner:
                        ch.pop("d", None)
                        ch["del"] = True
            self._send(200, json.dumps(body, ensure_ascii=False), "application/json; charset=utf-8")
            return
        if path == "/api/ads-sheet":
            if not (self._is_manager() or self._can("marketing")):
                self._send(401, json.dumps({"error": "فقط مدیر و مارکتینگ."}, ensure_ascii=False), "application/json; charset=utf-8")
                return
            try:
                self._send(200, json.dumps(_ads_sheet(), ensure_ascii=False), "application/json; charset=utf-8")
            except DataUnavailable as exc:
                self._send(503, json.dumps({"error": str(exc)}, ensure_ascii=False), "application/json; charset=utf-8")
            return
        if path == "/api/finance-month":
            # بستهٔ «داده ماه» (مبنای مالی) از data/ICOS-data/finance-aban + گزارش سهم پزشک CRM؛ فقط مدیر، دکتر و واحد مالی.
            if not (self._is_manager() or self._can("fin")):
                self._send(401, json.dumps({"error": "فقط مدیر، دکتر و واحد مالی."}, ensure_ascii=False), "application/json; charset=utf-8")
                return
            self._send(200, json.dumps(_finance_month(), ensure_ascii=False), "application/json; charset=utf-8")
            return
        if path == "/api/finance/uploads":
            # ریز حقوق، تنخواه و صورتحساب بانک فقط برای مدیر، دکتر و واحد مالی.
            kind = dict(parse_qsl(urlsplit(self.path).query)).get("kind", "")
            if not (self._is_manager() or self._can("fin") or (kind == "survey" and (self._can("support") or self._can("reports")))):
                self._send(401, json.dumps({"error": "فقط مدیر، دکتر و واحد مالی."}, ensure_ascii=False), "application/json; charset=utf-8")
                return
            if kind not in finance_uploads.KINDS:
                self._send(400, json.dumps({"error": "نوع معتبر نیست."}, ensure_ascii=False), "application/json; charset=utf-8")
                return
            self._send(200, json.dumps(finance_uploads.load(_uploads_root(), kind), ensure_ascii=False), "application/json; charset=utf-8")
            return
        if path == "/api/crm-reception-spec":
            # فهرست‌های فرم پذیرش CRM (بدون دادهٔ بیمار): خدمات و قیمت، پزشک، صندوق، کارتخوان، طرف حساب، استان و شهر.
            if not self._user():
                self._send(401, json.dumps({"error": "وارد شوید."}, ensure_ascii=False), "application/json; charset=utf-8")
                return
            spec = next((p for p in (PROJECT_ROOT / "data/ICOS-data/crm-reception-form/crm-reception-spec.json", PROJECT_ROOT / ".local/crm-reception-spec.json") if p.exists()), None)
            if not spec:
                self._send(404, json.dumps({"error": "فایل مشخصات فرم پذیرش CRM پیدا نشد."}, ensure_ascii=False), "application/json; charset=utf-8")
                return
            self._send(200, spec.read_bytes(), "application/json; charset=utf-8")
            return
        if path == "/api/content-calendar":
            if not (self._is_manager() or self._can("marketing")):
                self._send(403, json.dumps({"error": "فقط مدیر و مارکتینگ."}, ensure_ascii=False), "application/json; charset=utf-8")
                return
            try:
                self._send(200, json.dumps(_content_summary(), ensure_ascii=False), "application/json; charset=utf-8")
            except DataUnavailable as exc:
                self._send(503, json.dumps({"error": str(exc)}, ensure_ascii=False), "application/json; charset=utf-8")
            return
        if path == "/api/finance-snapshot":
            # اطلاعات مالی شیت‌ها فقط برای مدیر و نقش‌های مالی (بدون ردیف حقوق)
            # واحد زیبایی فقط فروش زیبایی را می‌گیرد.
            beauty_only = not (self._is_manager() or self._can("fin"))
            if beauty_only and not self._can("beauty"):
                self._send(403, json.dumps({"error": "فقط مدیر و مالی."}, ensure_ascii=False), "application/json; charset=utf-8")
                return
            snapshot = PROJECT_ROOT / ".local" / ("finance-aban.json" if urlsplit(self.path).query == "period=1405-08" else "finance-snapshot.json")
            if not snapshot.exists():
                self._send(503, json.dumps({"error": "فایل مالی ساخته نشده است (scripts/finance_snapshot.py)."}, ensure_ascii=False), "application/json; charset=utf-8")
                return
            if beauty_only:
                data = json.loads(snapshot.read_text(encoding="utf-8"))
                body = json.dumps({"period": data.get("period"), "beautySales": data.get("beautySales", [])}, ensure_ascii=False).encode("utf-8")
            else:
                body = snapshot.read_bytes()
            self._send(200, body, "application/json; charset=utf-8")
            return
        if path == "/api/version":
            self._send(200, json.dumps({"version": deployed_version()}, ensure_ascii=False), "application/json; charset=utf-8")
            return
        if path in ("/api/agent/metrics", "/api/agent/query"):
            self._agent_api(path)
            return
        if path in ("/api/ai/status", "/api/ai/result"):
            self._ai(path, dict(parse_qsl(urlsplit(self.path).query)))
            return
        if path == "/api/auth/me":
            u = self._user()
            staff = [{"id": x["staffId"], "name": x["name"], "unit": auth.ROLES.get(auth.user_role(x), auth.ROLES["services"])["unit"]} for x in self.users.users.values() if x.get("active", True)] if u else []
            body = {"demo": False, "authenticated": bool(u), "user": self.users.public(u) if u else None, "staff": staff, "nbAppUrl": os.environ.get("CLINIC_NB_APP_URL", "") if _nb_origin() else "", "roles": {k: v["name"] for k, v in auth.ROLES.items()}}
            self._send(200, json.dumps(body, ensure_ascii=False), "application/json; charset=utf-8")
            return
        if path == "/api/auth/users":
            if not self._is_manager():
                self._send(403, json.dumps({"error": "فقط مدیر."}, ensure_ascii=False), "application/json; charset=utf-8")
                return
            self._send(200, json.dumps(self.users.managed_users(), ensure_ascii=False), "application/json; charset=utf-8")
            return

        asset = ASSET_TYPES.get(path)
        if asset is None:
            self._send(404, "یافت نشد.", "text/plain; charset=utf-8")
            return
        name, content_type = asset
        try:
            body = (ROOT / name).read_bytes()
        except OSError:
            self._send(500, "فایل رابط کاربری خوانده نشد.", "text/plain; charset=utf-8")
            return
        if name == "book.html":
            self._send(200, _versioned_index(body), content_type, {"Content-Security-Policy": _book_csp(), "X-Frame-Options": []})
            return
        if name in ("index.html", "patient.html"):
            self._send(200, _versioned_index(body), content_type)
            return
        version = dict(parse_qsl(urlsplit(self.path).query)).get("v", "")
        cache = IMMUTABLE if (version and version == _asset_version(name)) or name.startswith("fonts/") else "no-cache"
        self._send(200, body, content_type, {"Cache-Control": cache})

    def do_OPTIONS(self):
        if self._site_cors():
            self._send(204, "", "text/plain; charset=utf-8")
        else:
            self._send(403, "", "text/plain; charset=utf-8")

    def do_POST(self):
        if not self._strict_same_origin():
            self._send(
                403,
                json.dumps({"error": "درخواست معتبر نیست."}, ensure_ascii=False),
                "application/json; charset=utf-8",
            )
            return
        path = urlsplit(self.path).path
        allowed_paths = {
            "/api/manager/login", "/api/manager/logout", "/api/automation/config", "/api/automation/run",
            "/api/crm/inspect", "/api/crm/import",
            "/api/integrations/sms/send", "/api/integrations/bale/send",
            "/api/auth/login", "/api/auth/logout", "/api/auth/password",
            "/api/auth/recovery/request", "/api/auth/recovery/confirm",
            "/api/auth/users/create", "/api/auth/users/update", "/api/auth/users/reset",
            "/api/finance/upload", "/api/store/push", "/api/files/upload",
            "/api/patient/login", "/api/patient/verify", "/api/patient/logout", "/api/patient/request", "/api/patient/upload", "/api/patient/book", "/api/patient/cancel", "/api/patient/journey", "/api/patient/message",
            "/api/patient/sync", "/api/patient/requests/update", "/api/patient/slots", "/api/patient/surveys",
            "/api/patient/site-book", "/api/patient/site-requests/update", "/api/patient/site-requests/claim",
            "/api/audit", "/api/brief/send",
            "/api/ai/ask", "/api/ai/config", "/api/ai/test",
        }
        if path not in allowed_paths:
            self._send(404, "یافت نشد.", "text/plain; charset=utf-8")
            return
        if path.startswith("/api/integrations/") and not (self._is_manager() or self._can("club" if path.endswith("sms/send") else "inbox")):
            self._send(401, json.dumps({"error": "اتصال‌ها فقط برای مدیر است."}, ensure_ascii=False), "application/json; charset=utf-8")
            return
        if path.startswith("/api/crm/") and not self._is_manager():
            self._send(
                401,
                json.dumps({"error": "برای پردازش خروجی CRM باید مدیر وارد شود."}, ensure_ascii=False),
                "application/json; charset=utf-8",
            )
            return
        if path == "/api/finance/upload" and not (self._is_manager() or self._can("fin") or (payload_kind_is_survey(self) and (self._can("support") or self._can("reports")))):
            self._send(401, json.dumps({"error": "فقط مدیر، دکتر و واحد مالی."}, ensure_ascii=False), "application/json; charset=utf-8")
            return
        if self.headers.get_content_type() != "application/json":
            self._send(
                415,
                json.dumps({"error": "نوع درخواست معتبر نیست."}, ensure_ascii=False),
                "application/json; charset=utf-8",
            )
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            length = 0
        maximum_length = 16 * 1024 * 1024 if path.startswith("/api/crm/") or path in ("/api/finance/upload", "/api/store/push", "/api/files/upload", "/api/patient/upload", "/api/patient/sync", "/api/patient/slots") else 256 * 1024 if path == "/api/ai/ask" else 2048
        if not 1 <= length <= maximum_length:
            self._send(
                413,
                json.dumps({"error": "اندازه‌ی فایل یا درخواست از حد مجاز بیشتر است."}, ensure_ascii=False),
                "application/json; charset=utf-8",
            )
            return
        try:
            payload = json.loads(self.rfile.read(length))
        except (json.JSONDecodeError, UnicodeDecodeError):
            self._send(
                400,
                json.dumps({"error": "بدنه‌ی درخواست JSON معتبر نیست."}, ensure_ascii=False),
                "application/json; charset=utf-8",
            )
            return

        if path.startswith("/api/auth/"):
            self._auth_post(path, payload if isinstance(payload, dict) else {})
            return

        if path.startswith("/api/patient/"):
            self._patient_post(path, payload if isinstance(payload, dict) else {})
            return

        if path.startswith("/api/ai/"):
            self._ai(path, payload if isinstance(payload, dict) else {})
            return

        if path == "/api/audit":
            u = self._user()
            if not u or u.get("mustChange"):
                self._send(401, json.dumps({"error": "وارد شوید."}, ensure_ascii=False), "application/json; charset=utf-8")
                return
            n = audit_append(u.get("username", ""), (payload or {}).get("events") if isinstance(payload, dict) else None)
            self._send(200, json.dumps({"saved": n}), "application/json; charset=utf-8")
            return

        if path in ("/api/automation/config", "/api/automation/run"):
            js = "application/json; charset=utf-8"
            auto = getattr(self, "automation", None)
            if not self._is_manager() or not auto:
                self._send(403, json.dumps({"error": "فقط مدیر."}, ensure_ascii=False), js)
                return
            job = str((payload or {}).get("job", "")) if isinstance(payload, dict) else ""
            if job not in scheduler.JOB_INFO:
                self._send(400, json.dumps({"error": "کار ناشناخته است."}, ensure_ascii=False), js)
                return
            if path.endswith("config"):
                flag = lambda k: payload[k] if isinstance(payload.get(k), bool) else None
                result = auto.set_config(job, enabled=flag("enabled"), live=flag("live"))
            else:
                result = auto.run(job, manual=True)
            self._send(200, json.dumps(result, ensure_ascii=False), js)
            return

        if path == "/api/brief/send":
            # گزارش صبح ساعت ۸ برای مدیر: فقط عددهای تجمیعی؛ روزی یک بار؛ شماره از متغیر محیطی، نه از کد.
            js = "application/json; charset=utf-8"
            if not (self._is_manager() or self._can("reports") or self._can("fin")):
                self._send(403, json.dumps({"error": "دسترسی ندارید."}, ensure_ascii=False), js)
                return
            phone, text = os.environ.get("CLINIC_MANAGER_PHONE", ""), str((payload or {}).get("text", "")).strip() if isinstance(payload, dict) else ""
            if not re.fullmatch(r"09\d{9}", phone):
                self._send(503, json.dumps({"error": "شمارهٔ مدیر روی سرور تنظیم نشده است."}, ensure_ascii=False), js)
                return
            if not 10 <= len(text) <= 600 or re.search(r"09\d{9}|\d{10}", text.translate(str.maketrans("۰۱۲۳۴۵۶۷۸۹", "0123456789"))):
                self._send(400, json.dumps({"error": "متن گزارش معتبر نیست."}, ensure_ascii=False), js)
                return
            day = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=3, minutes=30))).date().isoformat()
            key = f"brief:{day}"
            if not getattr(self, "store", None) or not self.store.mark_sent(key):
                self._send(200, json.dumps({"status": "duplicate"}), js)
                return
            try:
                integrations.send_sms({"to": phone, "text": text, "line": "line-service"})
            except integrations.IntegrationError as exc:
                self.store.unmark_sent(key)
                self._send(502, json.dumps({"error": str(exc)}, ensure_ascii=False), js)
                return
            self._send(200, json.dumps({"status": "sent"}), js)
            return

        if path == "/api/integrations/sms/send":
            # پیامک دستی: فقط به شماره‌های موجود در پرونده‌ها، سقف روزانه برای هر کاربر، گیرنده (شناسهٔ پرونده) در گزارش دسترسی.
            js = "application/json; charset=utf-8"
            u = self._user()
            who = (u or {}).get("username") or "manager"
            to = (payload or {}).get("to", "") if isinstance(payload, dict) else ""
            pid = getattr(self, "store", None) and self.store.person_for_phone(to, patient_portal.norm_phone)
            pid = pid or (self.patients.person_for_phone(to) if self.patients else None)
            if not pid:
                self._send(400, json.dumps({"error": "این شماره در پرونده‌های بیماران نیست؛ پیامک فقط به شمارهٔ پرونده‌ها فرستاده می‌شود."}, ensure_ascii=False), js)
                return
            day = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=3, minutes=30))).date().isoformat()
            quota = f"smsq:{day}:{who}:"
            if getattr(self, "store", None) and self.store.count_sent(quota) >= SMS_DAILY_CAP:
                self._send(429, json.dumps({"error": f"سقف روزانهٔ پیامک دستی ({SMS_DAILY_CAP}) برای شما پر شده است."}, ensure_ascii=False), js)
                return
            payload = dict(payload, auditRef=f"person:{pid}"[:64])
        if path in ("/api/integrations/sms/send", "/api/integrations/bale/send"):
            key = payload.get("id") if isinstance(payload, dict) else None
            if key and getattr(self, "store", None) and not self.store.mark_sent(f"{path}:{key}"):
                self._send(200, json.dumps({"status": "duplicate", "reason": "این پیام قبلاً فرستاده شده است."}, ensure_ascii=False), "application/json; charset=utf-8")
                return
            try:
                result = (integrations.send_sms if path.endswith("sms/send") else integrations.bale_send)({k: v for k, v in payload.items() if k != "auditRef"})
            except integrations.IntegrationError as exc:
                if key and getattr(self, "store", None):
                    self.store.unmark_sent(f"{path}:{key}")
                self._send(502, json.dumps({"error": str(exc)}, ensure_ascii=False), "application/json; charset=utf-8")
                return
            if path.endswith("sms/send"):
                # «ارسال شد» فقط بعد از پاسخ درگاه؛ همین‌جا سهم روزانه و گیرنده ثبت می‌شود.
                if getattr(self, "store", None):
                    self.store.mark_sent(f"{quota}{secrets.token_hex(6)}")
                audit_append(who, [{"a": "edit", "r": payload["auditRef"], "v": "sms"}])
            self._send(200, json.dumps(result, ensure_ascii=False), "application/json; charset=utf-8")
            return

        if path == "/api/files/upload":
            # مدرک بیمار (عکس یا PDF تا ۱۰ مگابایت) برای چک‌لیست قبل عمل؛ بیرون از پوشهٔ کد، فقط برای کاربر واردشده.
            u = self._user()
            if not u or u.get("mustChange"):
                self._send(401, json.dumps({"error": "وارد شوید."}, ensure_ascii=False), "application/json; charset=utf-8")
                return
            saved, error = save_upload(payload, u["username"])
            if error:
                self._send(400, json.dumps({"error": error}, ensure_ascii=False), "application/json; charset=utf-8")
                return
            self._send(200, json.dumps({"id": saved["id"]}, ensure_ascii=False), "application/json; charset=utf-8")
            return

        if path == "/api/store/push":
            u = self._user()
            if not u or u.get("mustChange") or not getattr(self, "store", None):
                self._send(401, json.dumps({"error": "وارد شوید."}, ensure_ascii=False), "application/json; charset=utf-8")
                return
            changes = payload.get("changes") if isinstance(payload, dict) else None
            if not isinstance(changes, list):
                self._send(400, json.dumps({"error": "تغییرات معتبر نیست."}, ensure_ascii=False), "application/json; charset=utf-8")
                return
            # نوشتن برای همهٔ کاربران واردشده (صندوق پذیرش و زیبایی سند مالی می‌سازند)؛ خواندن مالی فقط برای نقش‌های مالی.
            ok = [
                c for c in changes if isinstance(c, dict)
                and (c.get("c") not in ("fin.payrollConfig", "fin.payrollInputs", "fin.payrollRuns", "fin.fixedAssets", "fin.services", "fin.products")
                     or self._is_manager() or self._can("fin"))
                and (not str(c.get("c", "")).startswith("hr.") or self._is_manager())
            ]
            perms = ["*"] if self._is_manager() else auth.perms_of(auth.user_role(u))
            ok = [c for c in ok if not access.write_denied(perms, c, self.store.exists(str(c.get("c", "")), str(c.get("id", ""))))]
            # اعتبارسنجی سمت سرور (بند ۳ دوئت): ثبت نامعتبر با دلیل رد می‌شود و بقیهٔ بسته ثبت می‌شود.
            invalid = {}
            for c in ok:
                why = None if c.get("del") else portal_validate.invalid_reason(str(c.get("c", "")), c.get("d"), self.store.get(str(c.get("c", "")), str(c.get("id", ""))) if str(c.get("c", "")) in portal_validate.FIELD_RULE_COLLS else None)
                if why:
                    invalid[(c.get("c"), c.get("id"))] = why
            ok = [c for c in ok if (c.get("c"), c.get("id")) not in invalid]
            accepted = {(c.get("c"), c.get("id")) for c in ok}
            denied = [{"c": c.get("c"), "id": c.get("id"), **({"why": invalid[(c.get("c"), c.get("id"))]} if (c.get("c"), c.get("id")) in invalid else {})} for c in changes if isinstance(c, dict) and (c.get("c"), c.get("id")) not in accepted]
            correction = payload.get("receptionCorrection") is True
            if correction and (not (self._is_manager() or any(self._can(p) for p in ("fin", "fin-reception", "finance-p")))
                    or len(ok) != len(changes) or not 3 <= len(ok) <= 5
                    or any(ch.get("c") not in ("demo.state.receptions", "fin.vouchers", "fin.synced") or ch.get("del") or not isinstance(ch.get("id"), str) or type(ch.get("bv")) is not int for ch in ok)
                    or sum(ch["c"] == "demo.state.receptions" for ch in ok) != 1
                    or sum(ch["c"] == "fin.synced" for ch in ok) != 1
                    or len({(ch["c"], ch["id"]) for ch in ok}) != len(ok)):
                self._send(400, json.dumps({"error": "بستهٔ اصلاح مالی پذیرش معتبر نیست."}, ensure_ascii=False), "application/json; charset=utf-8")
                return
            try:
                owner = access.sales_owner(u)
                base_owners = _sales_base()[1] if owner and any(ch["c"] == "demo.state.leads" for ch in ok) else None
                res = self.store.push_checked(u["username"], ok, atomic=correction, lead_owner=owner, baseline_owners=base_owners) if ok else {"version": self.store.version(), "applied": [], "conflicts": []}
            except portal_store.StoreError as exc:
                self._send(400, json.dumps({"error": str(exc)}, ensure_ascii=False), "application/json; charset=utf-8")
                return
            if res.get("stale"):
                self._send(409, json.dumps({"error": "این صورتحساب تغییر کرده است. آخرین نسخه را باز و دوباره بررسی کنید."}, ensure_ascii=False), "application/json; charset=utf-8")
                return
            # رکوردهای مالیِ تعارضی فقط به نقش‌های مالی برگردانده می‌شود.
            res["conflicts"] = [c for c in res["conflicts"] if self._store_allowed(c["c"])] if callable(getattr(self, "_store_allowed", None)) else res["conflicts"]
            denied.extend(res.get("denied", []))
            self._send(200, json.dumps({**res, "saved": len(res["applied"]), "skipped": len(denied), "denied": denied}, ensure_ascii=False), "application/json; charset=utf-8")
            return

        if path == "/api/finance/upload":
            kind = str(payload.get("kind") or "")
            if not (self._is_manager() or self._can("fin") or (kind == "survey" and (self._can("support") or self._can("reports")))):
                self._send(401, json.dumps({"error": "دسترسی بارگذاری این نوع فایل را ندارید."}, ensure_ascii=False), "application/json; charset=utf-8")
                return
            try:
                encoded = payload.get("contentBase64")
                if not isinstance(encoded, str) or len(encoded) > 16 * 1024 * 1024:
                    raise finance_uploads.UploadError("فایل معتبر نیست.")
                content = base64.b64decode(encoded, validate=True)
                result = finance_uploads.store(_uploads_root(), kind, str(payload.get("fileName") or ""), content, payload.get("meta") if isinstance(payload.get("meta"), dict) else {})
            except (finance_uploads.UploadError, ValueError, base64.binascii.Error) as exc:
                self._send(400, json.dumps({"error": str(exc) or "فایل خوانده نشد."}, ensure_ascii=False), "application/json; charset=utf-8")
                return
            self._send(200, json.dumps(result, ensure_ascii=False), "application/json; charset=utf-8")
            return

        if path == "/api/crm/inspect":
            try:
                content = _crm_upload_content(payload)
                result = crm_reports.inspect_workbook(content)
            except crm_reports.CrmInputError as exc:
                self._send(
                    400,
                    json.dumps({"error": str(exc)}, ensure_ascii=False),
                    "application/json; charset=utf-8",
                )
                return
            self._send(
                200,
                json.dumps(result, ensure_ascii=False).encode("utf-8"),
                "application/json; charset=utf-8",
            )
            return

        if path == "/api/crm/import":
            try:
                content = _crm_upload_content(payload)
                report = crm_reports.analyze_workbook(content, payload.get("config"))
                crm_reports.save_report(
                    CRM_REPORTS_DIR,
                    report,
                    replace=payload.get("replace") is True,
                )
            except FileExistsError as exc:
                self._send(
                    409,
                    json.dumps({"error": str(exc)}, ensure_ascii=False),
                    "application/json; charset=utf-8",
                )
                return
            except crm_reports.CrmInputError as exc:
                self._send(
                    400,
                    json.dumps({"error": str(exc)}, ensure_ascii=False),
                    "application/json; charset=utf-8",
                )
                return
            except OSError as exc:
                logging.error("CRM aggregate report could not be saved: %s", exc)
                self._send(
                    500,
                    json.dumps({"error": "ذخیره‌ی خلاصه‌ی تجمیعی CRM انجام نشد."}, ensure_ascii=False),
                    "application/json; charset=utf-8",
                )
                return
            self._send(
                200,
                json.dumps({"report": report}, ensure_ascii=False).encode("utf-8"),
                "application/json; charset=utf-8",
            )
            return

        if path == "/api/manager/login":
            password = payload.get("password") if isinstance(payload, dict) else None
            if not isinstance(password, str) or not 1 <= len(password) <= 256:
                self._send(
                    400,
                    json.dumps({"error": "رمز مدیر را وارد کنید."}, ensure_ascii=False),
                    "application/json; charset=utf-8",
                )
                return
            if self.manager_auth is None:
                self._send(
                    503,
                    json.dumps({"error": "ورود مدیر برای این سرویس تنظیم نشده است."}, ensure_ascii=False),
                    "application/json; charset=utf-8",
                )
                return
            token, retry_after = self.manager_auth.authenticate(
                password, self._client()
            )
            if retry_after:
                self._send(
                    429,
                    json.dumps({"error": "به‌دلیل تلاش‌های ناموفق، ورود موقتاً قفل شد."}, ensure_ascii=False),
                    "application/json; charset=utf-8",
                    {"Retry-After": str(retry_after)},
                )
                return
            if token is None:
                self._send(
                    401,
                    json.dumps({"error": "رمز مدیر درست نیست."}, ensure_ascii=False),
                    "application/json; charset=utf-8",
                )
                return
            self._send(
                200,
                json.dumps({"authenticated": True}, ensure_ascii=False),
                "application/json; charset=utf-8",
                {
                    "Set-Cookie": (
                        f"{MANAGER_COOKIE}={token}; Path=/; HttpOnly; "
                        f"SameSite=Strict; Max-Age={MANAGER_SESSION_SECONDS}"
                        + ("; Secure" if (self.headers.get("X-Forwarded-Proto", "") == "https" or os.environ.get("CLINIC_PUBLIC_HOSTS")) else "")
                    )
                },
            )
            return

        if not self._is_manager():
            self._send(
                401,
                json.dumps({"error": "نشست مدیر معتبر نیست."}, ensure_ascii=False),
                "application/json; charset=utf-8",
            )
            return
        self.manager_auth.revoke(self._manager_token())
        self._send(
            200,
            json.dumps({"authenticated": False}, ensure_ascii=False),
            "application/json; charset=utf-8",
            {"Set-Cookie": f"{MANAGER_COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0"},
        )

    def _auth_post(self, path, payload):
        js = "application/json; charset=utf-8"
        client = self._client()
        secure = "; Secure" if (self.headers.get("X-Forwarded-Proto", "") == "https" or os.environ.get("CLINIC_PUBLIC_HOSTS")) else ""
        cookie = lambda token, age: {"Set-Cookie": f"{USER_COOKIE}={token}; Path=/; HttpOnly; SameSite=Strict; Max-Age={age}{secure}"}
        try:
            if self.users is None:
                raise auth.AuthError("ورود کاربران فعال نیست.", 503)
            if path == "/api/auth/login":
                token, user = self.users.login(payload.get("username"), payload.get("password"), client, self._device())
                self._send(200, json.dumps({"user": user}, ensure_ascii=False), js, cookie(token, auth.MAX_SESSION_SECONDS))
                return
            if path == "/api/auth/logout":
                self.users.logout(self._cookie(USER_COOKIE))
                self._send(200, json.dumps({"ok": True}), js, cookie("", 0))
                return
            if path == "/api/auth/recovery/request":
                sender = self._send_staff_recovery if integrations.configured()["sms"] else None
                self.users.begin_recovery(payload.get("username"), client, sender)
                self._send(200, json.dumps({"ok": True}), js)
                return
            if path == "/api/auth/recovery/confirm":
                self.users.finish_recovery(payload.get("username"), payload.get("code"), payload.get("password"), client)
                self._send(200, json.dumps({"ok": True}), js, cookie("", 0))
                return
            u = self._user()
            if not u:
                raise auth.AuthError("دوباره وارد شوید.", 401)
            if path == "/api/auth/password":
                self.users.change_password(u["username"], payload.get("old"), payload.get("new"))
                self._send(200, json.dumps({"user": self.users.public(u)}, ensure_ascii=False), js)
                return
            if not self._is_manager():
                raise auth.AuthError("فقط مدیر.", 403)
            if path == "/api/auth/users/create":
                pw = self.users.create(payload.get("username"), payload.get("name"), payload.get("staffId") or payload.get("username"), payload.get("role"), payload.get("title", ""))
                self._send(200, json.dumps({"tempPassword": pw}, ensure_ascii=False), js)
            elif path == "/api/auth/users/update":
                if payload.get("recoveryPhone") is not None and (u["role"] != "manager" or u.get("mustChange")):
                    raise auth.AuthError("ثبت شمارهٔ بازیابی فقط با حساب مدیر امکان دارد.", 403)
                if payload.get("username") == u["username"] and (payload.get("active") is False or (payload.get("role") and payload.get("role") != "manager")):
                    raise auth.AuthError("نقش یا فعال بودن حساب خودتان را این‌جا عوض نکنید.")
                user = self.users.update(payload.get("username"), role=payload.get("role"), active=payload.get("active"), title=payload.get("title"), nb_username=payload.get("nbUsername"), recovery_phone=payload.get("recoveryPhone"))
                self._send(200, json.dumps({"user": user}, ensure_ascii=False), js)
            elif path == "/api/auth/users/reset":
                self._send(200, json.dumps({"tempPassword": self.users.reset(payload.get("username"))}, ensure_ascii=False), js)
        except auth.AuthError as exc:
            self._send(exc.status, json.dumps({"error": str(exc)}, ensure_ascii=False), js)

    @staticmethod
    def _send_staff_recovery(phone, code):
        result = integrations.send_sms({"to": phone, "text": f"کد بازیابی رمز پرتال کلینیک: {code}\nاین کد را به کسی ندهید.", "line": "line-service"})
        if result.get("status") != "sent":
            raise integrations.IntegrationError("ارسال کد بازیابی انجام نشد.")

    # ── پنل بیماران ─────────────────────────────────────────
    def _patient_staff(self):
        """همگام‌سازی فهرست و رسیدگی به درخواست‌ها: مدیر، پذیرش، نوبت‌دهی و پشتیبانی (پیام بیماران بعد از عمل)."""
        return self._is_manager() or self._can("reception") or self._can("booking") or self._can("support")

    def _patient_cookie(self, token, age, device=None):
        secure = "; Secure" if (self.headers.get("X-Forwarded-Proto", "") == "https" or os.environ.get("CLINIC_PUBLIC_HOSTS")) else ""
        cookies = [f"{PATIENT_COOKIE}={token}; Path=/api/patient/; HttpOnly; SameSite=Strict; Max-Age={age}{secure}"]
        if device:
            cookies.append(f"{PATIENT_DEVICE_COOKIE}={device}; Path=/api/patient/; HttpOnly; SameSite=Strict; Max-Age={patient_portal.DEVICE_SECONDS}{secure}")
        return {"Set-Cookie": cookies}

    @staticmethod
    def _patient_otp_sender():
        """Use SMS when configured; strict OTP can be enabled after the gateway is ready."""
        if os.environ.get("CLINIC_PATIENT_OTP", "on") != "off" and integrations.configured()["sms"]:
            def send(phone, code):
                result = integrations.send_sms({"to": phone, "text": f"کد ورود پنل بیماران کلینیک: {code}\nاین کد را به کسی ندهید.", "line": "line-service"})
                if result.get("status") != "sent":
                    raise integrations.IntegrationError("ارسال کد ورود انجام نشد.")
            return send
        if os.environ.get("CLINIC_PATIENT_REQUIRE_OTP") == "1":
            raise patient_portal.PortalError("ورود بیمار موقتاً در دسترس نیست. با پذیرش تماس بگیرید.", 503)
        return None

    def _patient_get(self, path):
        js = "application/json; charset=utf-8"
        portal = self.patients
        if portal is None:
            self._send(503, json.dumps({"error": "پنل بیماران فعال نیست."}, ensure_ascii=False), js)
            return
        if path == "/api/patient/site-slots":  # عمومی و بدون دادهٔ شخصی؛ برای صفحهٔ /book داخل سایت
            self._send(200, json.dumps(portal.site_slots(), ensure_ascii=False), js)
            return
        if path == "/api/patient/me":
            pid = portal.session(self._cookie(PATIENT_COOKIE))
            if not pid:
                self._send(401, json.dumps({"error": "وارد شوید."}, ensure_ascii=False), js)
                return
            self._send(200, json.dumps(portal.me(pid), ensure_ascii=False), js)
            return
        if not self._patient_staff():
            self._send(403, json.dumps({"error": "دسترسی ندارید."}, ensure_ascii=False), js)
            return
        if path == "/api/patient/site-requests":
            status = dict(parse_qsl(urlsplit(self.path).query)).get("status", "new")
            self._send(200, json.dumps(portal.site_requests(status), ensure_ascii=False), js)
        elif path == "/api/patient/sync-state":
            self._send(200, json.dumps(portal.sync_state()), js)
        elif path == "/api/patient/surveys":
            self._send(200, json.dumps(portal.surveys(), ensure_ascii=False), js)
        elif path == "/api/patient/requests":
            status = dict(parse_qsl(urlsplit(self.path).query)).get("status", "new")
            self._send(200, json.dumps(portal.requests(status), ensure_ascii=False), js)
        else:
            self._send(404, "یافت نشد.", "text/plain; charset=utf-8")

    def _patient_post(self, path, payload):
        js = "application/json; charset=utf-8"
        portal = self.patients
        if portal is None:
            self._send(503, json.dumps({"error": "پنل بیماران فعال نیست."}, ensure_ascii=False), js)
            return
        try:
            if path == "/api/patient/login":
                out = portal.begin(payload.get("phone"), payload.get("nid"), self._client(), self._cookie(PATIENT_DEVICE_COOKIE), self._patient_otp_sender())
                if "challenge" in out:
                    self._send(200, json.dumps({"otp": True, "challenge": out["challenge"]}), js)
                else:
                    self._send(200, json.dumps({"ok": True}), js, self._patient_cookie(out["token"], patient_portal.MAX_SESSION_SECONDS))
                return
            if path == "/api/patient/verify":
                token, device = portal.verify(payload.get("challenge"), payload.get("code"), self._client())
                self._send(200, json.dumps({"ok": True}), js, self._patient_cookie(token, patient_portal.MAX_SESSION_SECONDS, device))
                return
            if path == "/api/patient/logout":
                portal.logout(self._cookie(PATIENT_COOKIE))
                self._send(200, json.dumps({"ok": True}), js, self._patient_cookie("", 0))
                return
            if path in ("/api/patient/journey", "/api/patient/message"):
                pid = portal.session(self._cookie(PATIENT_COOKIE))
                if not pid:
                    raise patient_portal.PortalError("زمان ورود تمام شده؛ دوباره وارد شوید.", 401)
                if path.endswith("journey"):
                    out = portal.log_day(pid, payload.get("weight"), payload.get("habits"), payload.get("day"))
                else:
                    out = {"id": portal.add_request(pid, "message", payload)}
                    patient_message_alert(getattr(self, "store", None), pid, out["id"], payload.get("topic"))
                self._send(200, json.dumps(out, ensure_ascii=False), js)
                return
            if path in ("/api/patient/book", "/api/patient/cancel"):
                pid = portal.session(self._cookie(PATIENT_COOKIE))
                if not pid:
                    raise patient_portal.PortalError("زمان ورود تمام شده؛ دوباره وارد شوید.", 401)
                rec = portal.book(pid, payload.get("service"), payload.get("day"), payload.get("time")) if path.endswith("book") else portal.cancel(pid, payload.get("id"))
                patient_booking_to_store(getattr(self, "store", None), pid, rec)
                if path.endswith("book"):
                    notify_reception_booking(rec)
                self._send(200, json.dumps({"id": rec["id"], "status": rec["status"]}), js)
                return
            if path in ("/api/patient/request", "/api/patient/upload"):
                pid = portal.session(self._cookie(PATIENT_COOKIE))
                if not pid:
                    raise patient_portal.PortalError("زمان ورود تمام شده؛ دوباره وارد شوید.", 401)
                if path == "/api/patient/request":
                    rid = portal.add_request(pid, "booking", payload)
                    if payload.get("time"):
                        notify_reception_booking(payload)
                else:
                    portal.check_quota(pid)  # سقف درخواست باز، پیش از نوشتن فایل روی دیسک
                    saved, error = save_upload(payload, f"patient:{pid}", PATIENT_MIMES)
                    if error:
                        raise patient_portal.PortalError(error)
                    rid = portal.add_request(pid, "doc", {"fileId": saved["id"], "mime": saved["mime"], "size": saved["size"], "fileName": saved["name"], "docType": payload.get("docType")})
                self._send(200, json.dumps({"id": rid}), js)
                return
            if path == "/api/patient/site-book":  # عمومی: صفحهٔ /book داخل سایت؛ نگه‌داشتن موقت نوبت تا تأیید پذیرش
                out = portal.site_book(self._client(), payload.get("name"), payload.get("phone"), payload.get("service"), payload.get("day"), payload.get("time"), payload.get("note", ""), payload.get("website", ""))
                if getattr(self, "store", None) and out["id"] != "ok":
                    at = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
                    alert = {"id": f"site-alert-{out['id']}", "to": "role:reception", "title": "درخواست نوبت از سایت", "sub": f"{out['service']} · {out['day']} ساعت {out['time']}",
                             "view": "appointments", "kind": "auto", "job": "site_booking", "at": at, "status": "open"}
                    self.store.push("site-booking", [{"c": "internal.autoAlerts", "id": alert["id"], "d": alert}])
                self._send(200, json.dumps(out, ensure_ascii=False), js)
                return
            if not self._patient_staff():
                raise patient_portal.PortalError("دسترسی ندارید.", 403)
            if path == "/api/patient/sync":
                self._send(200, json.dumps(portal.sync(payload.get("entries") or []), ensure_ascii=False), js)
            elif path == "/api/patient/surveys":
                if not self._is_manager():
                    raise patient_portal.PortalError("نشانی نظرسنجی‌ها را فقط مدیر تعیین می‌کند.", 403)
                self._send(200, json.dumps(portal.set_surveys(payload.get("items") or {}), ensure_ascii=False), js)
            elif path == "/api/patient/slots":
                self._send(200, json.dumps(portal.set_slots(payload.get("items") or [])), js)
            elif path == "/api/patient/site-requests/claim":  # فقط اولین مرورگرِ کارکنان ثبت خودکار در CRM را برمی‌دارد
                self._send(200, json.dumps({"claimed": portal.site_claim(payload.get("id"))}), js)
            elif path == "/api/patient/site-requests/update":
                u = self._user()
                portal.site_update(payload.get("id"), payload.get("status"), (u or {}).get("username", "manager"))
                self._send(200, json.dumps({"ok": True}), js)
            elif path == "/api/patient/requests/update":
                u = self._user()
                portal.update_request(payload.get("id"), payload.get("status"), (u or {}).get("username", "manager"), payload.get("reply", ""), payload.get("expect"))
                self._send(200, json.dumps({"ok": True}), js)
        except patient_portal.PortalError as exc:
            self._send(exc.status, json.dumps({"error": str(exc)}, ensure_ascii=False), js)

    def _integration_get(self, path):
        """VoIP CDR, website uploads and files; manager only; tokens come from environment variables."""
        js = "application/json; charset=utf-8"
        need = {"/api/integrations/status": "desk", "/api/integrations/voip/cdr": "sales", "/api/integrations/site/uploads": "reception", "/api/integrations/site/file": "reception", "/api/integrations/site/leads": "inbox", "/api/integrations/bale/updates": "inbox"}.get(path)
        if not (self._is_manager() or (need and self._can(need))):
            self._send(401, json.dumps({"error": "دسترسی به این اتصال برای نقش شما نیست."}, ensure_ascii=False), js)
            return
        query = dict(parse_qsl(urlsplit(self.path).query))
        try:
            if path == "/api/integrations/status":
                self._send(200, json.dumps(integrations.configured()), js)
            elif path == "/api/integrations/voip/cdr":
                self._send(200, json.dumps(integrations.voip_cdr(query.get("since", "")), ensure_ascii=False), js)
            elif path == "/api/integrations/site/uploads":
                self._send(200, json.dumps(integrations.site_uploads(query.get("since", "")), ensure_ascii=False), js)
            elif path == "/api/integrations/site/leads":
                self._send(200, json.dumps(integrations.site_leads(query.get("since", "")), ensure_ascii=False), js)
            elif path == "/api/integrations/bale/updates":
                self._send(200, json.dumps(integrations.bale_updates(), ensure_ascii=False), js)
            elif path == "/api/integrations/site/file":
                body, ctype = integrations.site_file(query.get("id", ""))
                self._send(200, body, ctype, {"Content-Disposition": "inline", "Cache-Control": "no-store"})
            else:
                self._send(404, "یافت نشد.", "text/plain; charset=utf-8")
        except integrations.IntegrationError as exc:
            self._send(502, json.dumps({"error": str(exc)}, ensure_ascii=False), js)

    def log_message(self, fmt, *args):
        logging.info("%s - %s", self.client_address[0], fmt % args)


class DemoPortalHandler(PortalHandler):
    """Serve the synthetic browser workflow only; never read or change source data."""

    def do_GET(self):
        if not self._same_origin():
            self._send(403, "درخواست مجاز نیست.", "text/plain; charset=utf-8")
            return
        path = urlsplit(self.path).path
        if path == "/api/dashboard":
            self._send(200, json.dumps({"demo": True}), "application/json; charset=utf-8")
        elif path == "/api/manager/session":
            self._send(200, json.dumps({"authenticated": False}), "application/json; charset=utf-8")
        elif path == "/api/version":
            self._send(200, json.dumps({"version": deployed_version()}, ensure_ascii=False), "application/json; charset=utf-8")
        elif path == "/api/auth/me":
            roster = [{"username": u, "name": n, "staffId": sid, "role": r, "roleName": auth.ROLES[r]["name"], "unit": auth.ROLES[r]["unit"], "title": t, "perms": auth.perms_of(r)} for u, n, sid, r, t in auth.ROSTER]
            self._send(200, json.dumps({"demo": True, "authenticated": False, "roles": {k: v["name"] for k, v in auth.ROLES.items()}, "roster": roster}, ensure_ascii=False), "application/json; charset=utf-8")
        elif path.startswith("/api/"):
            self._send(403, json.dumps({"error": "این اجرا فقط پیش‌نمایش دمو است؛ داده‌های واقعی در دسترس نیستند."}, ensure_ascii=False), "application/json; charset=utf-8")
        else:
            super().do_GET()

    def do_POST(self):
        self._send(403, json.dumps({"error": "ثبت یا ورود مدیریت در اجرای دمو فعال نیست."}, ensure_ascii=False), "application/json; charset=utf-8")


def jalali_text(gy, gm, gd):
    """تاریخ میلادی ← «۱۴۰۵/۰۹/۳۰» (الگوریتم استاندارد تبدیل)."""
    g_d_m = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334]
    gy2 = gy + 1 if gm > 2 else gy
    days = 355666 + 365 * gy + (gy2 + 3) // 4 - (gy2 + 99) // 100 + (gy2 + 399) // 400 + gd + g_d_m[gm - 1]
    jy = -1595 + 33 * (days // 12053); days %= 12053
    jy += 4 * (days // 1461); days %= 1461
    if days > 365:
        jy += (days - 1) // 365; days = (days - 1) % 365
    jm, jd = (1 + days // 31, 1 + days % 31) if days < 186 else (7 + (days - 186) // 30, 1 + (days - 186) % 30)
    return f"{jy:04d}/{jm:02d}/{jd:02d}".translate(str.maketrans("0123456789", "۰۱۲۳۴۵۶۷۸۹"))


# خدمت پنل بیمار ← (خدمت، نوع نوبت، بخش) در پنل کارکنان
PATIENT_BOOKING_KIND = {"surgery": ("surgery", "obesity", ""), "therapy": ("surgery", "therapeutic", ""), "ampoule": ("ampoule", "ampoule", ""),
                        "nutrition": ("surgery", "nutrition", "تغذیه"), "beauty": ("beauty", "beauty", ""), "postop": ("surgery", "postop", "")}


def patient_booking_to_store(store, person_id, rec):
    """نوبت مستقیم یا لغو بیمار همان لحظه در نوبت‌های پنل کارکنان (demo.state.appointments) و هشدار پذیرش.
    متن هشدار فقط خدمت، روز و ساعت است؛ نام و شماره در آن نمی‌آید."""
    if not store:
        return
    service, category, dept = PATIENT_BOOKING_KIND.get(rec["service"], ("surgery", "obesity", ""))
    aid, at = f"pp-{rec['id']}", time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    old = store.get("demo.state.appointments", aid) or {}
    old = old.get("d", old) if isinstance(old, dict) else {}
    if rec["status"] == "booked":
        appt = {"id": aid, "personId": person_id, "source": "پنل بیمار", "owner": "پذیرش", "service": service, "category": category, "department": rec.get("place") or dept,
                "date": rec["day"], "time": rec["time"], "status": "booked", "recordedBy": "پنل بیمار", "createdFrom": "patient-portal",
                "history": [{"at": at, "text": "نوبت مستقیم از پنل بیمار ثبت شد."}]}
        title = "نوبت تازه از پنل بیمار"
    else:
        appt = dict(old or {"id": aid, "personId": person_id, "service": service, "category": category, "date": rec["day"], "time": rec["time"], "history": []}, status="cancelled")
        appt["history"] = list(appt.get("history") or []) + [{"at": at, "text": "بیمار نوبت را از پنل بیمار لغو کرد."}]
        title = "لغو نوبت از پنل بیمار"
    label = patient_portal.SERVICES.get(rec["service"], "نوبت")
    alert = {"id": f"pp-alert-{rec['id']}-{rec['status']}", "to": "role:reception", "title": title, "sub": f"{label} · {rec['day']} ساعت {rec['time']}",
             "personId": person_id, "view": "appointments", "kind": "auto", "job": "patient_portal", "at": at, "status": "open"}
    store.push("patient-portal", [{"c": "demo.state.appointments", "id": aid, "d": appt}, {"c": "internal.autoAlerts", "id": alert["id"], "d": alert}])


def patient_message_alert(store, person_id, rid, topic):
    """پیام بیمار به پشتیبانی: فقط یک هشدار با موضوع؛ متن پیام در صف «درخواست‌های پنل بیمار» خوانده می‌شود."""
    if not store:
        return
    label = patient_portal.MESSAGE_TOPICS.get(str(topic or ""), "سایر")
    alert = {"id": f"pp-msg-{rid}", "to": "role:support", "title": "پیام تازه از پنل بیمار", "sub": f"موضوع: {label}", "personId": person_id,
             "view": "intake", "kind": "auto", "job": "patient_portal", "at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "status": "open"}
    store.push("patient-portal", [{"c": "internal.autoAlerts", "id": alert["id"], "d": alert}])


def notify_reception_booking(payload):
    """نوبتی که بیمار خودش از پنل بیمار گرفت: پیامک کوتاه به پذیرش (شماره از CLINIC_RECEPTION_PHONE).
    متن فقط خدمت، روز و ساعت است؛ نام و شمارهٔ بیمار در پیامک نمی‌آید. نبودِ درگاه یا شماره، ثبت نوبت را متوقف نمی‌کند."""
    phone = os.environ.get("CLINIC_RECEPTION_PHONE", "")
    if not re.fullmatch(r"09\d{9}", phone):
        return False
    service = patient_portal.SERVICES.get(str(payload.get("service") or ""), "نوبت")
    day, at = str(payload.get("day") or "")[:10], str(payload.get("time") or "")[:5]
    try:
        y, m, d = (int(x) for x in day.split("-"))
        day_text = jalali_text(y, m, d)
    except (ValueError, TypeError):
        day_text = day
    text = f"نوبت تازه از پنل بیمار: {service} · {day_text} ساعت {at}. جزئیات در پنل، صفحهٔ نوبت‌ها."
    def send():
        try:
            integrations.send_sms({"to": phone, "text": text, "line": "line-service"})
        except Exception as exc:  # درگاه وصل نیست یا خطا داد؛ نوبت ثبت شده است
            logging.warning("پیامک نوبت پنل بیمار به پذیرش فرستاده نشد: %s", type(exc).__name__)
    threading.Thread(target=send, daemon=True).start()
    return True


def users_cli(argv):
    """python3 server.py users init | list | reset <username> — رمز موقت فقط یک بار همین‌جا نمایش داده می‌شود."""
    store = auth.UserStore()
    cmd = argv[0] if argv else "list"
    if cmd == "init":
        made = store.init_roster()
        if not made:
            print("همهٔ کاربران چارت از قبل ساخته شده‌اند.")
        for username, name, role, pw in made:
            print(f"{username:<12} {pw}   {name} · {role}")
        if made:
            print("\nرمزها موقت‌اند و فقط همین یک بار دیده می‌شوند؛ هر نفر در اولین ورود رمز خودش را می‌سازد. این فهرست را ذخیره نکنید؛ دست‌به‌دست به هر نفر بدهید.")
    elif cmd == "reset" and len(argv) > 1:
        print(f"{argv[1]}: {store.reset(argv[1])}  (موقت؛ در اولین ورود عوض می‌شود)")
    else:
        for u in store.users.values():
            p = store.public(u)
            print(f"{p['username']:<12} {p['name']} · {p['roleName']} · {'فعال' if p['active'] else 'غیرفعال'}{' · منتظر تغییر رمز' if p['mustChange'] else ''}")
    print(f"فایل کاربران: {store.path}")


def main():
    if len(sys.argv) > 1 and sys.argv[1] == "users":
        users_cli(sys.argv[2:])
        return
    parser = argparse.ArgumentParser(description="پرتال محلی و فقط‌خواندنی کلینیک")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8000)
    parser.add_argument("--demo", action="store_true", help="پیش‌نمایش ساختگی بدون دادهٔ واقعی و بدون ورود مدیر")
    args = parser.parse_args()
    if args.host not in {"127.0.0.1", "localhost"}:
        parser.error("برای حفاظت از داده، سرویس فقط روی همین رایانه اجرا می‌شود.")
    handler = DemoPortalHandler if args.demo else PortalHandler
    if not args.demo:
        PortalHandler.users = auth.UserStore()
        PortalHandler.store = portal_store.Store()
        PortalHandler.patients = patient_portal.PatientPortal()
        PortalHandler.assistant = assistant.Assistant(PortalHandler.store)
        if os.environ.get("CLINIC_AUTOMATION", "1") != "0":
            # زمان‌بند (فاز B): پیامک بیمار پیش‌فرض آزمایشی است تا مدیر خودش از صفحهٔ «اتوماسیون‌ها» روشن کند.
            PortalHandler.automation = scheduler.Scheduler(PortalHandler.store, PortalHandler.store.folder,
                                                           sms=integrations.send_sms if integrations.configured()["sms"] else None,
                                                           bale=integrations.bale_send if integrations.configured()["bale"] else None)
            PortalHandler.automation.start()
    if not args.demo and not PortalHandler.users.users:
        manager_password = os.environ.get("ICOS_MANAGER_PASSWORD")
        if not manager_password:
            try:
                manager_password = getpass.getpass(
                    "رمز مدیریتی را وارد کنید (حداقل ۱۶ نویسه؛ در کد یا فایل ذخیره نمی‌شود): "
                )
            except (EOFError, OSError):
                parser.error("رمز مدیریتی تنظیم نشد؛ سرویس برای محافظت از داده‌های مالی اجرا نمی‌شود.")
        if len(manager_password) < 16:
            parser.error("رمز مدیریتی باید دست‌کم ۱۶ نویسه داشته باشد.")
        PortalHandler.manager_auth = ManagerSessions(manager_password)
        del manager_password
    server = ThreadingHTTPServer((args.host, args.port), handler)
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    print(f"پرتال محلی آماده است: http://localhost:{server.server_port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nپرتال متوقف شد.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
