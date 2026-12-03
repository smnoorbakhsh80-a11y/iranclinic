"""Integration bridge for the clinic portal: VoIP CDR, website document intake, SMS gateway.

The portal only listens on this computer, so it pulls (never receives pushes) from the outside:
  * VoIP (Issabel/Asterisk or a cloud PBX): CLINIC_VOIP_CDR_URL returns CDR rows as JSON or CSV.
  * Website intake (WordPress plugin in integrations/wordpress-icos-intake.php): CLINIC_SITE_INTAKE_URL.
  * SMS gateway: CLINIC_SMS_URL accepts {"to","text","line"} JSON.
Tokens live only in environment variables (CLINIC_VOIP_TOKEN, CLINIC_SITE_TOKEN, CLINIC_SMS_KEY);
nothing secret is written to code, files or logs. Only managers can call these endpoints.
"""
import csv
import io
import json
import os
import re
import urllib.error
import urllib.parse
import urllib.request

TIMEOUT = 10
MAX_FILE = 10 * 1024 * 1024
FILE_TYPES = {"application/pdf", "image/jpeg", "image/png", "image/webp", "image/heic"}
CDR_KEYS = ("calldate", "start", "src", "dst", "did", "disposition", "duration", "billsec",
            "uniqueid", "linkedid", "channel", "dstchannel", "recordingfile", "direction")
UPLOAD_KEYS = ("id", "token", "docType", "fileName", "mime", "size", "receivedAt")


class IntegrationError(Exception):
    pass


def _sms_configured():
    prov, key = os.environ.get("CLINIC_SMS_PROVIDER"), os.environ.get("CLINIC_SMS_KEY")
    if prov == "melipayamak":
        return bool(key and os.environ.get("CLINIC_SMS_USER") and os.environ.get("CLINIC_SMS_SENDER_SERVICE"))
    return bool(key and (os.environ.get("CLINIC_SMS_URL") or prov == "payamresan"))


def configured():
    return {
        "voip": bool(os.environ.get("CLINIC_VOIP_CDR_URL")),
        "site": bool(os.environ.get("CLINIC_SITE_INTAKE_URL")),
        "sms": _sms_configured(),
        "bale": bool(os.environ.get("CLINIC_BALE_TOKEN")),
    }


def _request(url, token, *, data=None, accept="application/json", limit=2 * 1024 * 1024):
    if not url.lower().startswith(("https://", "http://")):
        raise IntegrationError("نشانی سرویس معتبر نیست.")
    headers = {"Accept": accept, "User-Agent": "clinic-portal"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    body = None
    if data is not None:
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(url, data=body, headers=headers, method="POST" if body else "GET")
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT) as resp:
            raw = resp.read(limit + 1)
            if len(raw) > limit:
                raise IntegrationError("پاسخ سرویس بیش از حد بزرگ است.")
            return raw, resp.headers.get_content_type()
    except urllib.error.HTTPError as exc:
        raise IntegrationError(f"سرویس خطای {exc.code} داد.") from None
    except (urllib.error.URLError, TimeoutError, OSError):
        raise IntegrationError("اتصال به سرویس برقرار نشد.") from None


def parse_cdr(raw, content_type):
    """Accept a JSON list or Asterisk CSV (Master.csv header row) and keep only CDR fields."""
    text = raw.decode("utf-8-sig", errors="replace")
    if content_type == "application/json" or text.lstrip().startswith(("[", "{")):
        data = json.loads(text)
        rows = data.get("rows", data) if isinstance(data, dict) else data
    else:
        rows = list(csv.DictReader(io.StringIO(text)))
    if not isinstance(rows, list):
        raise IntegrationError("قالب گزارش تماس معتبر نیست.")
    out = []
    for r in rows[:5000]:
        if isinstance(r, dict) and (r.get("uniqueid") or r.get("linkedid")):
            out.append({k: str(r.get(k, ""))[:200] for k in CDR_KEYS if r.get(k) not in (None, "")})
    return out


def voip_cdr(since=""):
    url = os.environ.get("CLINIC_VOIP_CDR_URL")
    if not url:
        raise IntegrationError("اتصال وویپ تنظیم نشده است (CLINIC_VOIP_CDR_URL).")
    if since and not re.fullmatch(r"[0-9T:\-+. Z]{8,32}", since):
        raise IntegrationError("زمان شروع معتبر نیست.")
    sep = "&" if "?" in url else "?"
    raw, ctype = _request(url + (sep + urllib.parse.urlencode({"since": since}) if since else ""), os.environ.get("CLINIC_VOIP_TOKEN"))
    return parse_cdr(raw, ctype)


def site_uploads(since=""):
    base = os.environ.get("CLINIC_SITE_INTAKE_URL")
    if not base:
        raise IntegrationError("اتصال سایت تنظیم نشده است (CLINIC_SITE_INTAKE_URL).")
    raw, _ = _request(base.rstrip("/") + "/uploads?" + urllib.parse.urlencode({"since": since}), os.environ.get("CLINIC_SITE_TOKEN"))
    rows = json.loads(raw.decode("utf-8"))
    if not isinstance(rows, list):
        raise IntegrationError("پاسخ سایت معتبر نیست.")
    return [{k: r[k] for k in UPLOAD_KEYS if k in r} for r in rows[:500] if isinstance(r, dict)]


def site_file(file_id):
    if not re.fullmatch(r"[A-Za-z0-9_-]{6,64}", file_id or ""):
        raise IntegrationError("شناسهٔ فایل معتبر نیست.")
    base = os.environ.get("CLINIC_SITE_INTAKE_URL")
    if not base:
        raise IntegrationError("اتصال سایت تنظیم نشده است.")
    raw, ctype = _request(f"{base.rstrip('/')}/file/{file_id}", os.environ.get("CLINIC_SITE_TOKEN"), accept="*/*", limit=MAX_FILE)
    if ctype not in FILE_TYPES:
        raise IntegrationError("نوع فایل مجاز نیست.")
    return raw, ctype


PAYAMRESAN_URL = "https://api.sms-webservice.com/api/V3/Send"            # سامانهٔ «پیام رسان» (از بستهٔ جامعه؛ با مستندات رسمی شرکت تطبیق شود)
PAYAMRESAN_SANDBOX = "https://api.sms-webservice.com/api/V3SandBox/Send"


def _payamresan(to, text, line):
    """GET ?ApiKey=&Text=&Sender=&Recipients= — کلید فقط در CLINIC_SMS_KEY؛ شمارهٔ خط خدماتی/تبلیغاتی در CLINIC_SMS_SENDER_SERVICE و CLINIC_SMS_SENDER_PROMO."""
    key = os.environ.get("CLINIC_SMS_KEY")
    sender = os.environ.get("CLINIC_SMS_SENDER_PROMO" if line == "line-promo" else "CLINIC_SMS_SENDER_SERVICE") or os.environ.get("CLINIC_SMS_SENDER_SERVICE")
    if not key or not sender or not re.fullmatch(r"\d{4,20}", sender):
        raise IntegrationError("کلید و شمارهٔ خط پیام رسان تنظیم نشده است.")
    base = PAYAMRESAN_SANDBOX if os.environ.get("CLINIC_SMS_SANDBOX") == "1" else PAYAMRESAN_URL
    url = base + "?" + urllib.parse.urlencode({"ApiKey": key, "Text": text, "Sender": sender, "Recipients": to})
    raw, _ = _request(url, None)
    body = raw.decode("utf-8", "replace")[:500]
    ok = '"isSuccessful":true' in body.replace(" ", "") or '"IsSuccessful":true' in body.replace(" ", "") or body.strip().lower() in ("true", "ok")
    return {"status": "sent" if ok else "failed", "id": "", "provider": "payamresan"}


MELIPAYAMAK_URL = "https://rest.payamak-panel.com/api/SendSMS/SendSMS"   # ملی پیامک، وب‌سرویس REST (melipayamak.com/api/sendsimplesms2): POST فرم
# کدهای خطای مستند ملی پیامک (جدول وب‌سرویس ارسال)؛ موفق: RetStatus=1. کدهای ویژهٔ REST که در مستندات نبود، همان متن StrRetStatus نمایش داده می‌شود.
MELIPAYAMAK_ERRORS = {
    "0": "نام کاربری یا رمز/کلید نادرست است.", "2": "اعتبار کافی نیست.", "3": "سقف ارسال روزانه پر شده است.",
    "4": "سقف حجم ارسال پر شده است.", "5": "شمارهٔ فرستنده معتبر نیست.", "6": "سامانه در حال به‌روزرسانی است.",
    "7": "متن شامل کلمهٔ فیلترشده است.", "9": "ارسال از خط عمومی با وب‌سرویس مجاز نیست.", "10": "کاربر فعال نیست.",
    "11": "ارسال نشد.", "12": "مدارک کاربر ناقص است.", "14": "متن شامل لینک است.",
    "15": "ارسال به چند شماره بدون عبارت لغو۱۱ مجاز نیست.",
}


def _melipayamak_error(res):
    code = str(res.get("Value", "")).strip()
    note = MELIPAYAMAK_ERRORS.get(code) if re.fullmatch(r"\d{1,2}", code) else None
    return (note or str(res.get("StrRetStatus", "")).strip() or "پاسخ ملی پیامک نامعتبر بود.")[:80]


def _melipayamak(to, text, line):
    """POST فرم: username، password (= رمز یا کلید API وب‌سرویس)، to، from، text، isflash. کلید در CLINIC_SMS_KEY و نام کاربری در CLINIC_SMS_USER.
    اگر در پنل ملی پیامک «IP مجاز» برای وب‌سرویس تعریف شده باشد، نشانی سرور پنل باید در آن ثبت شود.
    کلید و رمز هرگز در خطا یا لاگ نمی‌آید."""
    key, user = os.environ.get("CLINIC_SMS_KEY"), os.environ.get("CLINIC_SMS_USER")
    sender = os.environ.get("CLINIC_SMS_SENDER_PROMO" if line == "line-promo" else "CLINIC_SMS_SENDER_SERVICE") or os.environ.get("CLINIC_SMS_SENDER_SERVICE")
    if not key or not user or not sender or not re.fullmatch(r"\d{4,20}", sender):
        raise IntegrationError("نام کاربری، کلید و شمارهٔ خط ملی پیامک تنظیم نشده است.")
    if os.environ.get("CLINIC_SMS_SANDBOX") == "1":
        return {"status": "sent", "id": "sandbox", "provider": "melipayamak"}
    body = urllib.parse.urlencode({"username": user, "password": key, "to": to, "from": sender, "text": text, "isflash": "false"}).encode()
    req = urllib.request.Request(MELIPAYAMAK_URL, data=body, method="POST", headers={"Content-Type": "application/x-www-form-urlencoded", "Accept": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=15) as r:
            res = json.loads(r.read(64 * 1024).decode("utf-8", "replace") or "{}")
    except urllib.error.HTTPError as e:
        raise IntegrationError(f"ملی پیامک خطای HTTP {e.code} داد.") from e
    except (urllib.error.URLError, OSError, ValueError) as e:
        raise IntegrationError("ارسال به ملی پیامک انجام نشد.") from e
    if not isinstance(res, dict):
        raise IntegrationError("پاسخ ملی پیامک معتبر نیست.")
    ok = str(res.get("RetStatus")) == "1"
    return {"status": "sent" if ok else "failed", "id": str(res.get("Value", ""))[:64] if ok else "", "provider": "melipayamak", "error": "" if ok else _melipayamak_error(res)}


def send_sms(payload):
    to, text, line = str(payload.get("to", "")), str(payload.get("text", "")), str(payload.get("line", ""))
    if os.environ.get("CLINIC_SMS_PROVIDER") == "melipayamak":
        if not re.fullmatch(r"09\d{9}", to) or not 1 <= len(text) <= 700 or line not in {"line-service", "line-promo"}:
            raise IntegrationError("گیرنده، متن یا خط پیامک معتبر نیست.")
        return _melipayamak(to, text, line)
    if os.environ.get("CLINIC_SMS_PROVIDER") == "payamresan":
        if not re.fullmatch(r"09\d{9}", to) or not 1 <= len(text) <= 700 or line not in {"line-service", "line-promo"}:
            raise IntegrationError("گیرنده، متن یا خط پیامک معتبر نیست.")
        return _payamresan(to, text, line)
    url, key = os.environ.get("CLINIC_SMS_URL"), os.environ.get("CLINIC_SMS_KEY")
    if not (url and key):
        raise IntegrationError("درگاه پیامک تنظیم نشده است.")
    to, text, line = str(payload.get("to", "")), str(payload.get("text", "")), str(payload.get("line", ""))
    if not re.fullmatch(r"09\d{9}", to):
        raise IntegrationError("شمارهٔ گیرنده معتبر نیست.")
    if not 1 <= len(text) <= 700 or line not in {"line-service", "line-promo"}:
        raise IntegrationError("متن یا خط پیامک معتبر نیست.")
    raw, _ = _request(url, key, data={"to": to, "text": text, "line": line})
    try:
        res = json.loads(raw.decode("utf-8"))
    except ValueError:
        res = {}
    return {"status": "sent" if res.get("ok", True) else "failed", "id": str(res.get("id", ""))[:64]}


def site_leads(since=""):
    """Elementor form submissions captured by the WordPress plugin (name, phone, message)."""
    base = os.environ.get("CLINIC_SITE_INTAKE_URL")
    if not base:
        raise IntegrationError("اتصال سایت تنظیم نشده است (CLINIC_SITE_INTAKE_URL).")
    raw, _ = _request(base.rstrip("/") + "/leads?" + urllib.parse.urlencode({"since": since}), os.environ.get("CLINIC_SITE_TOKEN"))
    rows = json.loads(raw.decode("utf-8"))
    if not isinstance(rows, list):
        raise IntegrationError("پاسخ سایت معتبر نیست.")
    keep = ("id", "name", "phone", "text", "at", "form")
    return [{k: str(r.get(k, ""))[:1000] for k in keep} for r in rows[:500] if isinstance(r, dict)]


_BALE_OFFSET = {"value": 0}


def bale_updates():
    """Bale bot (Telegram-compatible API). Token only in CLINIC_BALE_TOKEN; never logged."""
    token = os.environ.get("CLINIC_BALE_TOKEN")
    if not token:
        raise IntegrationError("ربات بله تنظیم نشده است (CLINIC_BALE_TOKEN).")
    if not re.fullmatch(r"[0-9]{3,20}:[A-Za-z0-9_-]{10,80}", token):
        raise IntegrationError("قالب توکن بله معتبر نیست.")
    url = f"https://tapi.bale.ai/bot{token}/getUpdates?" + urllib.parse.urlencode({"offset": _BALE_OFFSET["value"], "timeout": 0})
    raw, _ = _request(url, None)
    data = json.loads(raw.decode("utf-8"))
    out = []
    for u in data.get("result", [])[:500]:
        _BALE_OFFSET["value"] = max(_BALE_OFFSET["value"], int(u.get("update_id", 0)) + 1)
        m = u.get("message") or {}
        chat, sender = m.get("chat") or {}, m.get("from") or {}
        if m.get("text") and chat.get("id"):
            out.append({"chatId": str(chat["id"]), "name": " ".join(x for x in (sender.get("first_name"), sender.get("last_name")) if x)[:80],
                        "text": str(m["text"])[:2000], "at": m.get("date", "")})
    return out


def bale_send(payload):
    token = os.environ.get("CLINIC_BALE_TOKEN")
    if not token:
        raise IntegrationError("ربات بله تنظیم نشده است.")
    chat, text = str(payload.get("chatId", "")), str(payload.get("text", ""))
    if not re.fullmatch(r"-?[0-9]{1,20}", chat) or not 1 <= len(text) <= 2000:
        raise IntegrationError("گیرنده یا متن معتبر نیست.")
    raw, _ = _request(f"https://tapi.bale.ai/bot{token}/sendMessage", None, data={"chat_id": chat, "text": text})
    return {"status": "sent" if json.loads(raw.decode("utf-8")).get("ok") else "failed"}
