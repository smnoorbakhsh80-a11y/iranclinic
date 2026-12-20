"""پنل بیماران: ورود با شمارهٔ موبایل + کد ملی ثبت‌شده در سیستم، دیدن نوبت‌ها و باشگاه، درخواست نوبت و بارگذاری مدرک.

اصول امنیتی:
- موبایل و کد ملی فقط به‌صورت HMAC با کلید مخفی همین سرور ذخیره می‌شوند (متن خام در دیتابیس نیست).
- دادهٔ هر بیمار یک «نمای حداقلی» است که پنل کارکنان می‌سازد (نام کوچک، نوبت‌های آینده، باشگاه، وضعیت مدارک)؛ پرونده پزشکی نیست.
- ورود ناموفق: قفل ۱۵ دقیقه‌ای برای هر شماره بعد از ۵ خطا و برای هر نشانی IP بعد از ۲۰ خطا.
- دستگاه تازه: کد یک‌بارمصرف پیامکی (۵ دقیقه، ۵ تلاش)؛ بعد از آن دستگاه ۳۰ روز مورد اعتماد است (فقط هش توکن دستگاه ذخیره می‌شود).
- نشست جدا از کارکنان (کوکی دیگر)؛ ۳۰ دقیقه بی‌کاری، حداکثر ۴ ساعت؛ فقط هش توکن ذخیره می‌شود.
"""
import datetime
import hashlib
import hmac
import json
import os
import re
import secrets
import sqlite3
import threading
import time
from pathlib import Path

MAX_FAILURES_PHONE = 5
MAX_FAILURES_IP = 20
LOCK_SECONDS = 15 * 60
IDLE_SECONDS = 30 * 60
MAX_SESSION_SECONDS = 4 * 3600
MAX_VIEW_BYTES = 8 * 1024
DEVICE_SECONDS = 30 * 86400
OTP_SECONDS = 5 * 60
OTP_TRIES = 5
MAX_OTP_SENDS = 4  # در هر ۱۵ دقیقه برای هر شماره
MAX_OPEN_REQUESTS = 10
MAX_SLOTS = 4000
REQUEST_KINDS = {"booking", "doc", "message"}
# نوبت‌گیری عمومی از سایت (بدون ورود): خدمت‌های قابل رزرو، مدت رزرو موقت تا تأیید تلفنی پذیرش و سقف‌ها.
SITE_SERVICES = ("surgery", "therapy", "ampoule", "nutrition", "beauty")
SITE_HOLD_SECONDS = 48 * 3600
SITE_MAX_OPEN = 60          # درخواست تأییدنشدهٔ هم‌زمان در کل
SITE_PER_IP_HOUR = 5
SITE_PER_PHONE_OPEN = 2
SITE_PER_PHONE_DAY = 3
SITE_DAYS_AHEAD = 21
# مسیر من (فاز C): وزن و چک‌لیست روزانه که خود بیمار ثبت می‌کند؛ فقط برای خود او نمایش داده می‌شود.
HABITS = {"water": "۸ لیوان آب", "protein": "پروتئین هر وعده", "vitamin": "مکمل و ویتامین", "walk": "۳۰ دقیقه پیاده‌روی", "slow": "آرام غذا خوردن و جدا نوشیدن"}
# نظرسنجی‌های پرس‌لاین: نشانی را مدیر در پنل کارکنان تعیین می‌کند؛ هیچ شناسه‌ای از بیمار به نشانی اضافه نمی‌شود.
SURVEYS = {"postop14": "بعد از عمل، تا ۱۴ روز", "postop90": "بعد از عمل، ۱۴ روز تا ۳ ماه", "postop270": "بعد از عمل، ۳ تا ۹ ماه",
           "ampoule": "بیماران آمپول", "beauty": "بیماران زیبایی", "general": "همهٔ بیماران"}
SURVEY_URL = re.compile(r"https://([a-z0-9-]+\.)*porsline\.(ir|com)/[^\s\"'<>]{1,300}")
MESSAGE_TOPICS = {"question": "سؤال", "food": "تغذیه", "wound": "زخم و بخیه", "drug": "دارو", "other": "سایر"}
SERVICES = {"surgery": "جراحی چاقی", "therapy": "جراحی درمانی (فتق، کیسه صفرا)", "ampoule": "آمپول لاغری", "nutrition": "تغذیه", "beauty": "زیبایی", "postop": "ویزیت بعد از عمل"}
DOC_TYPES = {"endoscopy": "اندوسکوپی", "sono": "سونوگرافی", "blood": "آزمایش خون", "echo": "اکو / قلب", "body": "بادی‌آنالیز", "selfie": "سلفی", "endo-ok": "تأییدیهٔ اندو", "other": "سایر مدارک"}
PHONE = re.compile(r"^09\d{9}$")
NID = re.compile(r"^\d{10}$")
_FA = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")


class PortalError(Exception):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.status = status


def norm_phone(value):
    p = re.sub(r"[\s()\-]", "", str(value or "").translate(_FA))
    if p.startswith("+98"):
        p = "0" + p[3:]
    elif p.startswith("0098"):
        p = "0" + p[4:]
    elif p.startswith("98") and len(p) == 12:
        p = "0" + p[2:]
    elif p.startswith("9") and len(p) == 10:
        p = "0" + p
    return p


def norm_nid(value):
    return re.sub(r"\D", "", str(value or "").translate(_FA))


def valid_nid(nid):
    """الگوریتم رقم کنترل کد ملی؛ کد ساختگی یا اشتباه تایپی پیش از جست‌وجو رد می‌شود."""
    if not NID.match(nid) or len(set(nid)) == 1:
        return False
    s = sum(int(nid[i]) * (10 - i) for i in range(9)) % 11
    return int(nid[9]) == (s if s < 2 else 11 - s)


class PatientPortal:
    def __init__(self, folder=None):
        self.folder = Path(folder or os.environ.get("CLINIC_PORTAL_DATA") or Path.home() / ".clinic-portal")
        self.folder.mkdir(parents=True, exist_ok=True)
        os.chmod(self.folder, 0o700)
        key_path = self.folder / "patient_portal.key"
        if not key_path.exists():
            key_path.write_bytes(secrets.token_bytes(32))
            os.chmod(key_path, 0o600)
        self._key = key_path.read_bytes()
        self.path = self.folder / "patient_portal.sqlite3"
        self._lock = threading.Lock()
        self.db = sqlite3.connect(self.path, check_same_thread=False)
        os.chmod(self.path, 0o600)
        self.db.executescript(
            """
            PRAGMA journal_mode=WAL;
            CREATE TABLE IF NOT EXISTS directory (person_id TEXT PRIMARY KEY, phone_h TEXT NOT NULL, nid_h TEXT NOT NULL, view TEXT NOT NULL, digest TEXT NOT NULL, updated REAL NOT NULL);
            CREATE INDEX IF NOT EXISTS directory_phone ON directory(phone_h);
            CREATE TABLE IF NOT EXISTS attempts (k TEXT PRIMARY KEY, failures INTEGER NOT NULL, locked_until REAL NOT NULL, first REAL NOT NULL);
            CREATE TABLE IF NOT EXISTS sessions (token_h TEXT PRIMARY KEY, person_id TEXT NOT NULL, start REAL NOT NULL, seen REAL NOT NULL);
            CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS requests (id TEXT PRIMARY KEY, person_id TEXT NOT NULL, kind TEXT NOT NULL, data TEXT NOT NULL, status TEXT NOT NULL, created REAL NOT NULL, handled_by TEXT, handled_at REAL, note TEXT);
            CREATE INDEX IF NOT EXISTS requests_status ON requests(status, created);
            CREATE TABLE IF NOT EXISTS devices (device_h TEXT PRIMARY KEY, person_id TEXT NOT NULL, expires REAL NOT NULL);
            CREATE TABLE IF NOT EXISTS otps (challenge_h TEXT PRIMARY KEY, person_id TEXT NOT NULL, code_h TEXT NOT NULL, expires REAL NOT NULL, tries INTEGER NOT NULL);
            CREATE TABLE IF NOT EXISTS bookings (id TEXT PRIMARY KEY, person_id TEXT NOT NULL, service TEXT NOT NULL, day TEXT NOT NULL, time TEXT NOT NULL, place TEXT, status TEXT NOT NULL, created REAL NOT NULL, cancelled REAL);
            CREATE TABLE IF NOT EXISTS journey (person_id TEXT NOT NULL, day TEXT NOT NULL, weight REAL, habits TEXT NOT NULL DEFAULT '[]', updated REAL NOT NULL, PRIMARY KEY (person_id, day));
            CREATE UNIQUE INDEX IF NOT EXISTS bookings_slot ON bookings(service, day, time) WHERE status='booked';
            CREATE TABLE IF NOT EXISTS site_bookings (id TEXT PRIMARY KEY, booking_id TEXT NOT NULL, name TEXT NOT NULL, phone TEXT NOT NULL, service TEXT NOT NULL, day TEXT NOT NULL, time TEXT NOT NULL, place TEXT, note TEXT, status TEXT NOT NULL, created REAL NOT NULL, handled_by TEXT, handled_at REAL, ip_h TEXT);
            CREATE INDEX IF NOT EXISTS site_bookings_status ON site_bookings(status, created);
            """
        )
        if "crm" not in {r[1] for r in self.db.execute("PRAGMA table_info(site_bookings)")}:
            with self.db:
                self.db.execute("ALTER TABLE site_bookings ADD COLUMN crm INTEGER NOT NULL DEFAULT 0")

    def _h(self, kind, value):
        return hmac.new(self._key, f"{kind}:{value}".encode(), hashlib.sha256).hexdigest()

    # ── همگام‌سازی از پنل کارکنان ─────────────────────────────
    def sync_state(self):
        with self._lock:
            return {pid: digest for pid, digest in self.db.execute("SELECT person_id, digest FROM directory")}

    def sync(self, entries, remove=()):
        """فقط درج و به‌روزرسانی. هیچ بیماری از فهرست پنل حذف نمی‌شود (بند ۱۷)؛ remove نادیده گرفته می‌شود."""
        if not isinstance(entries, list) or len(entries) > 20000:
            raise PortalError("فهرست بیماران معتبر نیست.")
        rows, skipped = [], 0
        for e in entries:
            if not isinstance(e, dict):
                skipped += 1
                continue
            pid, phone, nid, view = str(e.get("id") or "")[:64], norm_phone(e.get("phone")), norm_nid(e.get("nid")), e.get("view")
            if not pid or not PHONE.match(phone) or not valid_nid(nid) or not isinstance(view, dict):
                skipped += 1
                continue
            text = json.dumps(view, ensure_ascii=False, sort_keys=True)
            if len(text.encode()) > MAX_VIEW_BYTES:
                skipped += 1
                continue
            digest = str(e.get("digest") or hashlib.sha256(text.encode()).hexdigest())[:64]
            rows.append((pid, self._h("phone", phone), self._h("nid", nid), text, digest, time.time()))
        with self._lock, self.db:
            self.db.executemany("INSERT OR REPLACE INTO directory VALUES (?,?,?,?,?,?)", rows)
        return {"saved": len(rows), "skipped": skipped}

    def person_for_phone(self, phone):
        """شناسهٔ پرونده‌ای که این موبایل را دارد (برای پیامک دستی فقط به شماره‌های پرونده‌ها)، یا None."""
        phone = norm_phone(phone)
        if not re.fullmatch(r"09\d{9}", phone):
            return None
        with self._lock:
            row = self.db.execute("SELECT person_id FROM directory WHERE phone_h=? LIMIT 1", (self._h("phone", phone),)).fetchone()
        return row[0] if row else None

    # ── نوبت‌های خالی که پنل کارکنان منتشر می‌کند (بیمار خودش زمان را انتخاب می‌کند) ──
    def set_slots(self, items):
        if not isinstance(items, list) or len(items) > MAX_SLOTS:
            raise PortalError("فهرست نوبت‌های خالی معتبر نیست.")
        clean, seen = [], set()
        for x in items:
            if not isinstance(x, dict):
                continue
            service, day, at = str(x.get("service") or ""), str(x.get("day") or ""), str(x.get("time") or "")
            if service not in SERVICES or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", day) or not re.fullmatch(r"\d{2}:\d{2}", at):
                continue
            key = f"{service}|{day}|{at}"
            if key in seen:
                continue
            seen.add(key)
            clean.append({"service": service, "day": day, "time": at, "place": _text(x.get("place"), 60)})
        with self._lock, self.db:
            self.db.execute("INSERT OR REPLACE INTO meta VALUES ('slots', ?)", (json.dumps({"updated": time.time(), "items": clean}, ensure_ascii=False),))
        return {"saved": len(clean)}

    def _slots(self):
        row = self.db.execute("SELECT v FROM meta WHERE k='slots'").fetchone()
        return json.loads(row[0]) if row else {"updated": 0, "items": []}

    def set_surveys(self, items):
        if not isinstance(items, dict):
            raise PortalError("فهرست نظرسنجی‌ها معتبر نیست.")
        clean = {}
        for k, url in items.items():
            url = str(url or "").strip()
            if k not in SURVEYS or not url:
                continue
            if not SURVEY_URL.fullmatch(url):
                raise PortalError(f"نشانی «{SURVEYS[k]}» باید نشانی پرس‌لاین با https باشد.")
            clean[k] = url
        with self._lock, self.db:
            self.db.execute("INSERT OR REPLACE INTO meta VALUES ('surveys', ?)", (json.dumps(clean),))
        return {"saved": len(clean), "items": clean}

    def surveys(self):
        with self._lock:
            row = self.db.execute("SELECT v FROM meta WHERE k='surveys'").fetchone()
        return {"items": json.loads(row[0]) if row else {}, "labels": SURVEYS}

    def surveys_for(self, view):
        """نظرسنجی‌های مناسب همین بیمار: بر اساس روز بعد از عمل، آمپول، زیبایی و نظرسنجی عمومی."""
        links, out = self.surveys()["items"], []
        since = str((view.get("postop") or {}).get("since") or "")
        if re.fullmatch(r"\d{4}-\d{2}-\d{2}", since):
            days = (datetime.date.fromisoformat(tehran_now()[0]) - datetime.date.fromisoformat(since)).days
            key = "postop14" if 0 <= days <= 14 else "postop90" if 14 < days <= 90 else "postop270" if 90 < days <= 270 else ""
            if key:
                out.append(key)
        out += [k for k in ("ampoule", "beauty") if view.get(k)] + ["general"]
        return [{"key": k, "label": SURVEYS[k], "url": links[k]} for k in out if links.get(k)]

    def open_slots(self, person_id=""):
        """نوبت‌های خالی آینده، بدون زمان‌هایی که درخواستش فرستاده شده و هنوز ثبت نشده."""
        today = time.strftime("%Y-%m-%d", time.gmtime(time.time() + 3.5 * 3600))
        with self._lock:
            data = self._slots()
            held = {f"{d.get('service')}|{d.get('day')}|{d.get('time')}" for (raw,) in self.db.execute("SELECT data FROM requests WHERE kind='booking' AND status='new'") for d in [json.loads(raw)] if d.get("time")}
            held |= {f"{a}|{b}|{c}" for a, b, c in self.db.execute("SELECT service, day, time FROM bookings WHERE status='booked'")}
        return {"updated": data.get("updated", 0), "items": [x for x in data.get("items", []) if x["day"] > today and f"{x['service']}|{x['day']}|{x['time']}" not in held]}

    # ── ورود و نشست بیمار ──────────────────────────────────────
    def _locked(self, key, now):
        row = self.db.execute("SELECT failures, locked_until FROM attempts WHERE k=?", (key,)).fetchone()
        return row and row[1] > now

    def _fail(self, key, limit, now):
        row = self.db.execute("SELECT failures, locked_until, first FROM attempts WHERE k=?", (key,)).fetchone()
        failures, first = (row[0], row[2]) if row and now - row[2] < LOCK_SECONDS else (0, now)
        failures += 1
        locked = now + LOCK_SECONDS if failures >= limit else 0
        self.db.execute("INSERT OR REPLACE INTO attempts VALUES (?,?,?,?)", (key, 0 if locked else failures, locked, first))

    def _match(self, phone, nid, client, now):
        """بیمار را با موبایل و کد ملی پیدا می‌کند؛ خطا شمرده و قفل می‌شود. داخل قفل و تراکنش صدا زده شود."""
        # قفل شماره روی «شماره + IP» است تا کسی از جای دیگر نتواند بیمار دیگری را قفل کند؛ سقف کل هر IP جداست.
        ip_key, phone_key = self._h("ip", client or "-"), self._h("try", f"{phone}|{client or '-'}")
        if self._locked(ip_key, now) or self._locked(phone_key, now):
            return "locked"
        match = None
        if PHONE.match(phone) and valid_nid(nid):
            nid_h = self._h("nid", nid)
            for pid, stored in self.db.execute("SELECT person_id, nid_h FROM directory WHERE phone_h=?", (self._h("phone", phone),)):
                if hmac.compare_digest(stored, nid_h):
                    match = pid
        if not match:
            self._fail(phone_key, MAX_FAILURES_PHONE, now)
            self._fail(ip_key, MAX_FAILURES_IP, now)
        else:
            self.db.execute("DELETE FROM attempts WHERE k=?", (phone_key,))
        return match

    def _new_session(self, pid, now):
        token = secrets.token_urlsafe(32)
        self.db.execute("DELETE FROM sessions WHERE seen < ? OR start < ?", (now - IDLE_SECONDS, now - MAX_SESSION_SECONDS))
        self.db.execute("INSERT INTO sessions VALUES (?,?,?,?)", (hashlib.sha256(token.encode()).hexdigest(), pid, now, now))
        return token

    @staticmethod
    def _raise_match(match):
        if match == "locked":
            raise PortalError("به‌خاطر ورودهای اشتباه، ورود ۱۵ دقیقه بسته است.", 429)
        if not match:
            # پیام یکسان: معلوم نمی‌شود شماره ثبت شده یا کد ملی اشتباه است.
            raise PortalError("شماره موبایل یا کد ملی با پرونده‌ای در کلینیک نمی‌خواند.", 401)

    def login(self, phone, nid, client):
        """ورود بدون کد پیامکی (وقتی درگاه پیامک تنظیم نشده)."""
        phone, nid, now = norm_phone(phone), norm_nid(nid), time.time()
        with self._lock, self.db:
            match = self._match(phone, nid, client, now)
            token = self._new_session(match, now) if match and match != "locked" else None
        self._raise_match(match)
        return token

    def begin(self, phone, nid, client, device=None, sender=None):
        """ورود دومرحله‌ای: دستگاه مورد اعتماد ← نشست؛ دستگاه تازه ← کد پیامکی به همان شمارهٔ واردشده.
        خروجی: {"token": ...} یا {"challenge": ...}. sender(phone, code) پیامک را می‌فرستد."""
        if sender is None:
            return {"token": self.login(phone, nid, client)}
        phone, nid, now = norm_phone(phone), norm_nid(nid), time.time()
        with self._lock, self.db:
            match = self._match(phone, nid, client, now)
            if match and match != "locked":
                self.db.execute("DELETE FROM devices WHERE expires < ?", (now,))
                self.db.execute("DELETE FROM otps WHERE expires < ?", (now,))
                trusted = device and len(device) <= 100 and self.db.execute("SELECT 1 FROM devices WHERE device_h=? AND person_id=?", (hashlib.sha256(device.encode()).hexdigest(), match)).fetchone()
                if trusted:
                    return {"token": self._new_session(match, now)}
                send_key = self._h("otp-send", phone)
                if self._locked(send_key, now):
                    raise PortalError("کد زیاد درخواست شده؛ ۱۵ دقیقهٔ دیگر امتحان کنید.", 429)
                self._fail(send_key, MAX_OTP_SENDS, now)
                code, challenge = f"{secrets.randbelow(10 ** 6):06d}", secrets.token_urlsafe(24)
                self.db.execute("INSERT INTO otps VALUES (?,?,?,?,0)", (hashlib.sha256(challenge.encode()).hexdigest(), match, self._h("otp", f"{challenge}:{code}"), now + OTP_SECONDS))
        self._raise_match(match)
        try:
            sender(phone, code)
        except Exception:
            raise PortalError("ارسال کد پیامکی ممکن نشد؛ کمی بعد دوباره امتحان کنید یا با کلینیک تماس بگیرید.", 503)
        return {"challenge": challenge}

    def verify(self, challenge, code, client):
        """کد پیامکی را می‌سنجد؛ درست ← (توکن نشست، توکن دستگاه ۳۰روزه)."""
        challenge, code, now = str(challenge or "")[:100], re.sub(r"\D", "", str(code or "").translate(_FA))[:6], time.time()
        ch, ip_key = hashlib.sha256(challenge.encode()).hexdigest(), self._h("ip", client or "-")
        with self._lock, self.db:
            if self._locked(ip_key, now):
                raise PortalError("به‌خاطر ورودهای اشتباه، ورود ۱۵ دقیقه بسته است.", 429)
            row = self.db.execute("SELECT person_id, code_h, expires, tries FROM otps WHERE challenge_h=?", (ch,)).fetchone()
            if not row or row[2] < now:
                self.db.execute("DELETE FROM otps WHERE challenge_h=?", (ch,))
                expired = True
            else:
                expired = False
                if hmac.compare_digest(row[1], self._h("otp", f"{challenge}:{code}")):
                    self.db.execute("DELETE FROM otps WHERE challenge_h=?", (ch,))
                    device = secrets.token_urlsafe(32)
                    self.db.execute("INSERT OR REPLACE INTO devices VALUES (?,?,?)", (hashlib.sha256(device.encode()).hexdigest(), row[0], now + DEVICE_SECONDS))
                    return self._new_session(row[0], now), device
                self._fail(ip_key, MAX_FAILURES_IP, now)
                if row[3] + 1 >= OTP_TRIES:
                    self.db.execute("DELETE FROM otps WHERE challenge_h=?", (ch,))
                    expired = True
                else:
                    self.db.execute("UPDATE otps SET tries=tries+1 WHERE challenge_h=?", (ch,))
        if expired:
            raise PortalError("کد منقضی شده؛ دوباره وارد شوید تا کد تازه بیاید.", 401)
        raise PortalError("کد درست نیست.", 401)

    def session(self, token):
        if not token or len(token) > 100:
            return None
        th, now = hashlib.sha256(token.encode()).hexdigest(), time.time()
        with self._lock, self.db:
            row = self.db.execute("SELECT person_id, start, seen FROM sessions WHERE token_h=?", (th,)).fetchone()
            if not row:
                return None
            if now - row[2] > IDLE_SECONDS or now - row[1] > MAX_SESSION_SECONDS:
                self.db.execute("DELETE FROM sessions WHERE token_h=?", (th,))
                return None
            if self.db.execute("SELECT 1 FROM directory WHERE person_id=?", (row[0],)).fetchone() is None:
                self.db.execute("DELETE FROM sessions WHERE token_h=?", (th,))
                return None
            self.db.execute("UPDATE sessions SET seen=? WHERE token_h=?", (now, th))
            return row[0]

    def logout(self, token):
        if token:
            with self._lock, self.db:
                self.db.execute("DELETE FROM sessions WHERE token_h=?", (hashlib.sha256(token.encode()).hexdigest(),))

    def me(self, person_id):
        with self._lock:
            row = self.db.execute("SELECT view FROM directory WHERE person_id=?", (person_id,)).fetchone()
            reqs = self.db.execute("SELECT id, kind, data, status, created, note FROM requests WHERE person_id=? ORDER BY created DESC LIMIT 20", (person_id,)).fetchall()
        view = json.loads(row[0]) if row else {}
        view["requests"] = [{"id": r[0], "kind": r[1], **_public_request(json.loads(r[2])), "status": r[3], "created": r[4], "reply": r[5] or ""} for r in reqs]
        view["services"] = SERVICES
        view["docTypes"] = DOC_TYPES
        view["bookings"] = self.bookings(person_id)
        view["journey"] = self.journey(person_id)
        view["surveys"] = self.surveys_for(view)
        view["messageTopics"] = MESSAGE_TOPICS
        phone = re.sub(r"[^\d+]", "", os.environ.get("CLINIC_PUBLIC_PHONE", ""))  # شمارهٔ عمومی پذیرش برای دکمهٔ تماس
        view["clinicPhone"] = phone if 8 <= len(phone) <= 14 else ""
        support = re.sub(r"[^\d+]", "", os.environ.get("CLINIC_SUPPORT_PHONE", ""))  # پشتیبانی بعد از عمل؛ نبودش یعنی همان شمارهٔ پذیرش
        view["supportPhone"] = support if 8 <= len(support) <= 14 else view["clinicPhone"]
        slots = self.open_slots(person_id)
        view["slots"], view["slotsUpdated"] = slots["items"], slots["updated"]
        return view

    # ── نوبت مستقیم (فاز C، بند ۱۹): بیمار ساعت خالی را انتخاب می‌کند و نوبت همان لحظه ثبت می‌شود ──
    def book(self, person_id, service, day, at):
        """نوبت مستقیم با قفل: شاخص یکتای (خدمت، روز، ساعت) نمی‌گذارد دو نفر یک ساعت را بگیرند. خروجی: رکورد نوبت."""
        service, day, at = str(service or ""), str(day or ""), str(at or "")
        if service not in SERVICES or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", day) or not re.fullmatch(r"\d{2}:\d{2}", at):
            raise PortalError("خدمت، روز و ساعت را انتخاب کنید.")
        if _past(day, at):
            raise PortalError("زمان انتخاب‌شده گذشته است؛ زمان آینده را انتخاب کنید.")
        if service == "postop" and not self.postop_window(person_id, day):
            raise PortalError("این روز در بازهٔ ویزیت بعد از عمل شما نیست؛ روزی داخل بازهٔ ویزیت بعدی انتخاب کنید.")
        slot = next((x for x in self.open_slots(person_id)["items"] if x["service"] == service and x["day"] == day and x["time"] == at), None)
        if not slot:
            raise PortalError("این زمان دیگر خالی نیست؛ زمان دیگری انتخاب کنید.", 409)
        with self._lock:
            mine = self.db.execute("SELECT count(*) FROM bookings WHERE person_id=? AND status='booked' AND day>=?", (person_id, tehran_now()[0])).fetchone()[0]
            if mine >= 2:
                raise PortalError("دو نوبت آینده دارید؛ برای نوبت تازه یکی را لغو کنید یا با پذیرش تماس بگیرید.", 429)
            rec = {"id": secrets.token_hex(8), "person_id": person_id, "service": service, "day": day, "time": at, "place": slot.get("place", ""), "status": "booked", "created": time.time()}
            try:
                with self.db:
                    self.db.execute("INSERT INTO bookings (id, person_id, service, day, time, place, status, created) VALUES (?,?,?,?,?,?,?,?)", tuple(rec[k] for k in ("id", "person_id", "service", "day", "time", "place", "status", "created")))
            except sqlite3.IntegrityError:
                raise PortalError("همین حالا کس دیگری این ساعت را گرفت؛ زمان دیگری انتخاب کنید.", 409)
        return rec

    def postop_window(self, person_id, day):
        """ویزیت بعد از عمل فقط داخل بازهٔ یک ویزیتِ انجام‌نشده (از نمای همگام‌شدهٔ پنل کارکنان)."""
        with self._lock:
            row = self.db.execute("SELECT view FROM directory WHERE person_id=?", (person_id,)).fetchone()
        steps = ((json.loads(row[0]) if row else {}).get("postop") or {}).get("steps") or []
        return any(isinstance(x, dict) and not x.get("done") and str(x.get("from", "")) <= day <= str(x.get("to", "")) for x in steps)

    def cancel(self, person_id, booking_id):
        """لغو تا ۲۴ ساعت پیش از نوبت؛ ساعت دوباره خالی می‌شود. خروجی: رکورد لغوشده."""
        with self._lock:
            row = self.db.execute("SELECT id, service, day, time, place, status FROM bookings WHERE id=? AND person_id=?", (str(booking_id or ""), person_id)).fetchone()
            if not row or row[5] != "booked":
                raise PortalError("این نوبت پیدا نشد یا قبلاً لغو شده است.", 404)
            if not cancellable(row[2], row[3]):
                raise PortalError("کمتر از ۲۴ ساعت به نوبت مانده؛ برای لغو یا جابه‌جایی با پذیرش تماس بگیرید.", 409)
            with self.db:
                self.db.execute("UPDATE bookings SET status='cancelled', cancelled=? WHERE id=?", (time.time(), row[0]))
        return {"id": row[0], "service": row[1], "day": row[2], "time": row[3], "place": row[4], "status": "cancelled"}

    def bookings(self, person_id):
        today = tehran_now()[0]
        with self._lock:
            rows = self.db.execute("SELECT id, service, day, time, place FROM bookings WHERE person_id=? AND status='booked' AND day>=? ORDER BY day, time", (person_id, today)).fetchall()
        return [{"id": r[0], "service": r[1], "day": r[2], "time": r[3], "place": r[4] or "", "canCancel": cancellable(r[2], r[3])} for r in rows]

    # ── مسیر من: وزن و چک‌لیست روزانه ──────────────────────────
    def log_day(self, person_id, weight=None, habits=None, day=None):
        """ثبت امروزِ بیمار (یا دیروز، برای جاماندگی). وزن ۳۰ تا ۳۵۰ کیلو؛ عادت‌ها فقط از فهرست ثابت."""
        today = tehran_now()[0]
        yesterday = (datetime.date.fromisoformat(today) - datetime.timedelta(days=1)).isoformat()
        day = str(day or today)
        if day not in (today, yesterday):
            raise PortalError("فقط امروز یا دیروز را می‌توانید ثبت کنید.")
        if weight not in (None, ""):
            try:
                weight = round(float(str(weight).replace("/", ".")), 1)
            except ValueError:
                raise PortalError("وزن را به کیلوگرم بنویسید.")
            if not 30 <= weight <= 350:
                raise PortalError("وزن را به کیلوگرم و درست بنویسید.")
        else:
            weight = None
        clean = sorted({str(h) for h in (habits or []) if str(h) in HABITS}) if habits is not None else None
        with self._lock, self.db:
            row = self.db.execute("SELECT weight, habits FROM journey WHERE person_id=? AND day=?", (person_id, day)).fetchone()
            w = weight if weight is not None else (row[0] if row else None)
            h = json.dumps(clean if clean is not None else (json.loads(row[1]) if row else []))
            self.db.execute("INSERT OR REPLACE INTO journey (person_id, day, weight, habits, updated) VALUES (?,?,?,?,?)", (person_id, day, w, h, time.time()))
        return {"day": day, "weight": w, "habits": json.loads(h)}

    def journey(self, person_id):
        """یک سال اخیر: روزها با وزن و عادت‌ها، و زنجیرهٔ روزهای پیاپی با دست‌کم سه عادت."""
        today = tehran_now()[0]
        start = (datetime.date.fromisoformat(today) - datetime.timedelta(days=366)).isoformat()
        with self._lock:
            rows = self.db.execute("SELECT day, weight, habits FROM journey WHERE person_id=? AND day>=? ORDER BY day", (person_id, start)).fetchall()
        days = [{"day": d, "weight": w, "habits": json.loads(h)} for d, w, h in rows]
        good = {x["day"] for x in days if len(x["habits"]) >= 3}
        streak, cur = 0, datetime.date.fromisoformat(today)
        if cur.isoformat() not in good:  # امروز هنوز تمام نشده؛ زنجیره از دیروز شمرده می‌شود
            cur -= datetime.timedelta(days=1)
        while cur.isoformat() in good:
            streak += 1
            cur -= datetime.timedelta(days=1)
        return {"days": days, "streak": streak, "habits": HABITS, "today": today}

    # ── درخواست بیمار (نوبت یا مدرک) ──────────────────────────
    def add_request(self, person_id, kind, data):
        if kind not in REQUEST_KINDS:
            raise PortalError("نوع درخواست معتبر نیست.")
        clean = {}
        if kind == "booking":
            service = str(data.get("service") or "")
            if service not in SERVICES:
                raise PortalError("خدمت را انتخاب کنید.")
            day = str(data.get("day") or "")
            if day and not re.fullmatch(r"\d{4}-\d{2}-\d{2}", day):
                raise PortalError("روز پیشنهادی معتبر نیست.")
            if day and _past(day, str(data.get("time") or "")):
                raise PortalError("زمان انتخاب‌شده گذشته است؛ روز یا ساعت آینده را انتخاب کنید.")
            part = str(data.get("part") or "")
            if part not in ("", "صبح", "عصر"):
                raise PortalError("زمان پیشنهادی معتبر نیست.")
            at = str(data.get("time") or "")
            clean = {"service": service, "day": day, "part": part, "note": _text(data.get("note"), 300)}
            if at:
                # زمان انتخاب‌شده باید هنوز در فهرست نوبت‌های خالی باشد و کسی زودتر درخواستش را نفرستاده باشد.
                if not day or not any(x["service"] == service and x["day"] == day and x["time"] == at for x in self.open_slots(person_id)["items"]):
                    raise PortalError("این زمان دیگر خالی نیست؛ زمان دیگری انتخاب کنید.", 409)
                with self._lock:
                    mine = self.db.execute("SELECT count(*) FROM requests WHERE person_id=? AND kind='booking' AND status='new' AND json_extract(data,'$.time') IS NOT NULL AND json_extract(data,'$.time')!=''", (person_id,)).fetchone()[0]
                if mine >= 2:
                    raise PortalError("دو نوبت در انتظار ثبت دارید؛ پس از ثبت آن‌ها نوبت تازه بگیرید.", 429)
                clean.update({"time": at, "part": ""})
        elif kind == "message":
            topic, text = str(data.get("topic") or "other"), _text(data.get("text"), 500)
            if topic not in MESSAGE_TOPICS:
                topic = "other"
            if len(text) < 3:
                raise PortalError("پیام را بنویسید.")
            clean = {"topic": topic, "text": text}
        else:
            clean = {k: data[k] for k in ("fileId", "mime", "size") if k in data}
            clean["docType"] = data.get("docType") if data.get("docType") in DOC_TYPES else "other"
            clean["fileName"] = _text(data.get("fileName"), 120)
        with self._lock, self.db:
            self._quota(person_id, kind)
            rid = secrets.token_hex(8)
            self.db.execute("INSERT INTO requests (id, person_id, kind, data, status, created) VALUES (?,?,?,?,?,?)", (rid, person_id, kind, json.dumps(clean, ensure_ascii=False), "new", time.time()))
        return rid

    def _quota(self, person_id, kind="booking"):
        open_count = self.db.execute("SELECT count(*) FROM requests WHERE person_id=? AND status='new'", (person_id,)).fetchone()[0]
        if open_count >= MAX_OPEN_REQUESTS:
            if kind == "doc":
                raise PortalError("مدارک قبلی شما هنوز بررسی نشده؛ پس از بررسی آن‌ها مدرک تازه بفرستید.", 429)
            raise PortalError("درخواست‌های بررسی‌نشدهٔ شما زیاد است؛ کلینیک به‌زودی تماس می‌گیرد.", 429)

    def check_quota(self, person_id, kind="doc"):
        with self._lock:
            self._quota(person_id, kind)

    # ── نوبت‌گیری عمومی از سایت (بدون ورود) ─────────────────────
    # بیمار از صفحهٔ /book (داخل سایت) نوبت خالی را می‌بیند و با نام و موبایل درخواست می‌دهد. ساعت همان لحظه برای دیگران بسته می‌شود
    # (رزرو موقت)، ولی نوبتِ قطعی وقتی است که پذیرش تلفنی تأیید و در پنل اصلی ثبت کند. تأییدنشده بعد از ۴۸ ساعت آزاد می‌شود.
    def _site_expire(self):
        """زیر قفل صدا زده شود."""
        now = time.time()
        with self.db:
            for sid, bid in self.db.execute("SELECT id, booking_id FROM site_bookings WHERE status='new' AND created<?", (now - SITE_HOLD_SECONDS,)).fetchall():
                self.db.execute("UPDATE bookings SET status='cancelled' WHERE id=?", (bid,))
                self.db.execute("UPDATE site_bookings SET status='expired', handled_at=? WHERE id=?", (now, sid))
            self.db.execute("DELETE FROM site_bookings WHERE status!='new' AND created<?", (now - 90 * 86400,))

    def site_slots(self):
        """نوبت‌های خالی ۲۱ روز آینده برای بازدیدکنندهٔ سایت: فقط خدمت، روز، ساعت و محل؛ هیچ دادهٔ شخصی نیست."""
        with self._lock:
            self._site_expire()
        data = self.open_slots("")
        today = datetime.date.fromisoformat(tehran_now()[0])
        last = (today + datetime.timedelta(days=SITE_DAYS_AHEAD)).isoformat()
        items = [{"service": x["service"], "day": x["day"], "time": x["time"], "place": x.get("place", "")} for x in data["items"] if x["service"] in SITE_SERVICES and x["day"] <= last]
        return {"updated": data["updated"], "services": {k: SERVICES[k] for k in SITE_SERVICES}, "items": items}

    def site_book(self, ip, name, phone, service, day, at, note="", trap=""):
        if str(trap or "").strip():  # فیلد تلهٔ ربات‌ها: انسان آن را نمی‌بیند؛ بی‌صدا موفق وانمود می‌شود و چیزی ثبت نمی‌شود
            return {"id": "ok", "service": "", "day": str(day or ""), "time": str(at or "")}
        name = re.sub(r"\s+", " ", _text(name, 80))
        phone = norm_phone(phone)
        service, day, at = str(service or ""), str(day or ""), str(at or "")
        if not 2 <= len(name) <= 60 or re.search(r"[<>/\\{}\[\]@:;=\d]", name):
            raise PortalError("نام و نام خانوادگی را درست بنویسید.")
        if not PHONE.match(phone):
            raise PortalError("شمارهٔ موبایل را با ۰۹ و ۱۱ رقم بنویسید.")
        if service not in SITE_SERVICES or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", day) or not re.fullmatch(r"\d{2}:\d{2}", at):
            raise PortalError("خدمت، روز و ساعت را انتخاب کنید.")
        if _past(day, at):
            raise PortalError("زمان انتخاب‌شده گذشته است؛ زمان آینده را انتخاب کنید.")
        note = _text(note, 200)
        slot = next((x for x in self.site_slots()["items"] if x["service"] == service and x["day"] == day and x["time"] == at), None)
        if not slot:
            raise PortalError("این زمان دیگر خالی نیست؛ زمان دیگری انتخاب کنید.", 409)
        ip_h, now = self._h("siteip", ip), time.time()
        with self._lock:
            if self.db.execute("SELECT count(*) FROM site_bookings WHERE ip_h=? AND created>?", (ip_h, now - 3600)).fetchone()[0] >= SITE_PER_IP_HOUR:
                raise PortalError("تعداد درخواست‌ها زیاد است؛ کمی بعد دوباره تلاش کنید.", 429)
            if self.db.execute("SELECT count(*) FROM site_bookings WHERE phone=? AND status='new'", (phone,)).fetchone()[0] >= SITE_PER_PHONE_OPEN:
                raise PortalError("برای این شماره دو درخواست در انتظار تأیید دارید؛ پذیرش با شما تماس می‌گیرد.", 429)
            if self.db.execute("SELECT count(*) FROM site_bookings WHERE phone=? AND created>?", (phone, now - 86400)).fetchone()[0] >= SITE_PER_PHONE_DAY:
                raise PortalError("برای این شماره امروز چند درخواست ثبت شده است؛ با پذیرش تماس بگیرید.", 429)
            if self.db.execute("SELECT count(*) FROM site_bookings WHERE status='new'").fetchone()[0] >= SITE_MAX_OPEN:
                raise PortalError("ظرفیت نوبت‌گیری آنلاین فعلاً پر است؛ با کلینیک تماس بگیرید.", 429)
            sid, bid = secrets.token_hex(8), secrets.token_hex(8)
            try:
                with self.db:
                    self.db.execute("INSERT INTO bookings (id, person_id, service, day, time, place, status, created) VALUES (?,?,?,?,?,?,?,?)", (bid, f"site:{sid}", service, day, at, slot.get("place", ""), "booked", now))
                    self.db.execute("INSERT INTO site_bookings (id, booking_id, name, phone, service, day, time, place, note, status, created, ip_h) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)", (sid, bid, name, phone, service, day, at, slot.get("place", ""), note, "new", now, ip_h))
            except sqlite3.IntegrityError:
                raise PortalError("همین حالا کس دیگری این ساعت را گرفت؛ زمان دیگری انتخاب کنید.", 409)
        return {"id": sid, "service": SERVICES[service], "day": day, "time": at}

    def site_requests(self, status="new"):
        with self._lock:
            self._site_expire()
            where, args = ("WHERE status=?", (status,)) if status in ("new", "confirmed", "cancelled", "expired") else ("", ())
            rows = self.db.execute(f"SELECT id, name, phone, service, day, time, place, note, status, created, crm FROM site_bookings {where} ORDER BY created DESC LIMIT 300", args).fetchall()
        return [{"id": r[0], "name": r[1], "phone": r[2], "service": r[3], "day": r[4], "time": r[5], "place": r[6] or "", "note": r[7] or "", "status": r[8], "created": r[9], "crm": bool(r[10])} for r in rows]

    def site_claim(self, sid):
        """ثبت خودکار بیمار و سرنخ در CRM باید برای هر درخواست فقط یک بار انجام شود: اولین مرورگر کارکنان که می‌رسد برنده است."""
        with self._lock, self.db:
            return self.db.execute("UPDATE site_bookings SET crm=1 WHERE id=? AND crm=0 AND status='new'", (str(sid or ""),)).rowcount == 1

    def site_update(self, sid, status, by=""):
        """تأیید (نوبت در پنل اصلی ثبت شد) یا لغو (ساعت دوباره برای همه آزاد می‌شود)؛ فقط از وضعیت «تازه»."""
        if status not in ("confirmed", "cancelled"):
            raise PortalError("وضعیت معتبر نیست.")
        with self._lock, self.db:
            row = self.db.execute("SELECT booking_id, status FROM site_bookings WHERE id=?", (str(sid or ""),)).fetchone()
            if not row:
                raise PortalError("درخواست پیدا نشد.", 404)
            if row[1] != "new":
                raise PortalError("این درخواست قبلاً رسیدگی شده است.", 409)
            if status == "cancelled":
                self.db.execute("UPDATE bookings SET status='cancelled' WHERE id=?", (row[0],))
            self.db.execute("UPDATE site_bookings SET status=?, handled_by=?, handled_at=? WHERE id=?", (status, _text(by, 60), time.time(), sid))
        return {"status": status}

    # ── سمت کارکنان ──────────────────────────────────────────
    def requests(self, status="new", limit=500):
        q = "SELECT id, person_id, kind, data, status, created, handled_by, handled_at, note FROM requests"
        args = ()
        if status in ("new", "done", "rejected"):
            q += " WHERE status=?"
            args = (status,)
        with self._lock:
            rows = self.db.execute(q + " ORDER BY created DESC LIMIT ?", (*args, int(limit))).fetchall()
        return [{"id": r[0], "personId": r[1], "kind": r[2], **json.loads(r[3]), "status": r[4], "created": r[5], "handledBy": r[6] or "", "handledAt": r[7] or 0, "reply": r[8] or ""} for r in rows]

    def update_request(self, rid, status, by, reply="", expect=None):
        if status not in ("done", "rejected", "new"):
            raise PortalError("وضعیت معتبر نیست.")
        q, args = "UPDATE requests SET status=?, handled_by=?, handled_at=?, note=? WHERE id=?", [status, str(by)[:60], time.time(), _text(reply, 300), str(rid)[:32]]
        if expect in ("new", "done", "rejected"):
            # برداشتن درخواست فقط وقتی هنوز در همان وضعیت است (دو همکار هم‌زمان یک درخواست را ثبت نکنند).
            q += " AND status=?"
            args.append(expect)
        with self._lock, self.db:
            cur = self.db.execute(q, args)
            if not cur.rowcount:
                raise PortalError("این درخواست قبلاً بررسی شده یا پیدا نشد.", 409 if expect else 404)


def tehran_now(now=None):
    """زمان تهران (بدون ساعت تابستانی از ۱۴۰۱) به‌صورت (YYYY-MM-DD, HH:MM)."""
    t = time.gmtime((time.time() if now is None else now) + 3.5 * 3600)
    return time.strftime("%Y-%m-%d", t), time.strftime("%H:%M", t)


def _past(day, at=""):
    today, now = tehran_now()
    return day < today or (day == today and bool(at) and at <= now)


def cancellable(day, at, now=None):
    """تا ۲۴ ساعت پیش از نوبت (به وقت تهران) لغو یا جابه‌جایی مجاز است."""
    try:
        when = datetime.datetime.fromisoformat(f"{day}T{at or '00:00'}")
    except ValueError:
        return False
    d, t = tehran_now(now)
    return (when - datetime.datetime.fromisoformat(f"{d}T{t}")).total_seconds() >= 24 * 3600


def _text(value, limit):
    return re.sub(r"[\x00-\x1f\x7f]", " ", str(value or "")).strip()[:limit]


def _public_request(data):
    # بیمار شناسهٔ فایل را نمی‌بیند؛ فقط نوع و نام.
    return {k: v for k, v in data.items() if k != "fileId"}
