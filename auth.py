"""Users, passwords and role-based access for the clinic portal (based on the org chart and job descriptions).

Security rules:
  * Passwords are never stored or logged: only PBKDF2-SHA256 (310k iterations, per-user salt).
  * The user file lives outside the code folder: $CLINIC_PORTAL_DATA/users.json (default ~/.clinic-portal), mode 600.
  * Temporary passwords are random, shown once (terminal or manager screen) and must be changed at first login (>= 12 chars).
  * 5 wrong passwords lock the account for 15 minutes; sessions expire after 30 minutes idle and 10 hours total.
  * Payroll is NOT handled here: the «پرداختی من» page opens the separate Noorbakhsh app (CLINIC_NB_APP_URL) with its own login.
"""
import hashlib
import hmac
import json
import os
import re
import secrets
import threading
import time
from pathlib import Path

ITERATIONS = 310_000
MAX_FAILURES = 5
LOCK_SECONDS = 15 * 60
MAX_IP_FAILURES = 20  # رمزپاشی روی چند نام کاربری از یک نشانی: بعد از ۲۰ خطا در ۱۵ دقیقه همان نشانی بسته می‌شود
IDLE_SECONDS = 30 * 60
MAX_SESSION_SECONDS = 10 * 3600
MIN_PASSWORD = 12
RECOVERY_SECONDS = 600
RECOVERY_ERROR = "کد بازیابی نامعتبر یا منقضی شده است."
PHONE_DIGITS = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")


def validated_password(password):
    password = str(password or "")
    if not MIN_PASSWORD <= len(password) <= 128:
        raise AuthError(f"رمز تازه باید {MIN_PASSWORD} تا ۱۲۸ نویسه داشته باشد.")
    if not (re.search(r"[A-Za-z]", password) and re.search(r"[0-9]", password)):
        raise AuthError("رمز تازه باید هم حرف و هم عدد داشته باشد.")
    return password

# مالی فقط: مدیر، دکتر (owner)، مدیر مالی و حسابدار. صندوق پذیرش و حساب بیمار: همین‌ها + پذیرش (fin-reception). مدارک قبل عمل: کال‌سنتر هم (preop).
# دسترسی‌ها = گروه‌های منو. همه: میز کار، صندوق پیام، کارهای داخلی، گفت‌وگو، نامه، صورتجلسه، برنامه‌ریزی، گزارش واحد، پرداختی من، حساب من.
BASE = ["desk", "inbox", "patientfiles", "workdesk", "admin", "planner", "minutes", "chat", "letters", "unitreports", "payroll", "account"]
# دستور مدیر ۱۴۰۵/۰۹/۲۸: گزارش‌های کلی فقط برای مدیر و دکتر؛ هر بخش فقط «گزارش این بخش» خودش.
# «hide» صفحه‌هایی است که با وجود مجوز گروه، برای این نقش بسته است (مثلاً پشتیبانی و تغذیه بخش جراحی را نمی‌بینند).
SURGERY_VIEWS = ["hospital", "doctors", "preopcheck", "patientfinance", "doctor", "surgerycontrol", "surgeryentry", "preop"]
ROLES = {
    "manager": {"name": "مدیر کل", "unit": "management", "perms": ["*"]},
    "owner": {"name": "پزشک و مالک", "unit": "management", "perms": ["overview", "sales", "booking", "reception", "doctor", "support", "finance-p", "fin", "beauty", "club", "reports"]},
    "sales_lead": {"name": "سرپرست فروش", "unit": "callcenter", "perms": ["sales", "booking", "preop", "club"]},
    "callcenter": {"name": "اپراتور کال‌سنتر", "unit": "callcenter", "perms": ["sales", "booking", "preop", "club"], "hide": ["instagramleads", "websiteintake"]},
    "room": {"name": "اتاق قوتی (مذاکرهٔ قبل عمل و مالی بیمه)", "unit": "room", "perms": ["sales", "booking", "reception", "doctor", "surgery"], "hide": ["nutrition", "groupsessions", "ampoulefile", "voip"]},
    "support_lead": {"name": "سرپرست/مدیر پشتیبانی", "unit": "support", "perms": ["support", "reception", "club"], "hide": SURGERY_VIEWS},
    "support": {"name": "پشتیبان بیماران", "unit": "support", "perms": ["support", "reception", "club"], "hide": SURGERY_VIEWS},
    "nutrition": {"name": "کارشناس تغذیه", "unit": "nutrition", "perms": ["support", "reception"], "hide": SURGERY_VIEWS},
    "reception": {"name": "پذیرش", "unit": "reception", "perms": ["booking", "reception", "fin-reception"]},
    "beauty_reception": {"name": "مسئول پذیرش (و پذیرش زیبایی)", "unit": "reception", "perms": ["beauty", "club", "booking", "reception", "fin-reception"]},
    "beauty_lead": {"name": "مدیر کلینیک زیبایی", "unit": "beauty", "perms": ["beauty", "club", "booking", "reception"]},
    "beauty": {"name": "فروش و پذیرش زیبایی", "unit": "beauty", "perms": ["beauty", "club", "booking", "reception"]},
    "marketing_lead": {"name": "مدیر/سرپرست مارکتینگ", "unit": "marketing", "perms": ["club", "marketing", "leadentry"], "hide": ["patientfiles"]},
    "marketing": {"name": "مارکتینگ و محتوا", "unit": "marketing", "perms": ["club", "marketing", "leadentry"], "hide": ["patientfiles"]},
    "admin_ops": {"name": "سرپرست کلینیک و عملیات داخلی", "unit": "management", "perms": ["booking", "reception", "support", "tools"]},
    "finance_lead": {"name": "مدیر مالی", "unit": "finance", "perms": ["finance-p", "fin", "reception", "surgery", "booking"]},
    "accountant": {"name": "حسابدار", "unit": "finance", "perms": ["finance-p", "fin", "reception", "surgery", "booking"]},
    "services": {"name": "خدمات", "unit": "services", "perms": []},
}
# چارت سازمانی (از docs/knowledge): نام کاربری، نام نمایشی، شناسهٔ کارمند در پنل، نقش، عنوان شغلی.
ROSTER = [
    ("noorbakhsh", "مهدی نوربخش", "manager", "manager", "مدیر کل"),
    ("iranmanesh", "دکتر ایرانمنش", "owner", "owner", "پزشک و مالک"),
    ("mohseni", "محسنی‌پور", "mohseni", "sales_lead", "سرپرست فروش؛ اپراتور خط ۰۹۲۰"),
    ("salmani", "سلمانی", "salmani", "callcenter", "اپراتور کال‌سنتر؛ خط ۰۹۲۱"),
    ("ghouti", "قوتی", "ghouti", "room", "مدیر فروش و امور مالی بیمه؛ مذاکرات پیش از عمل"),
    ("khoshsorour", "خوش‌سرور", "khoshsorour", "support_lead", "سرپرست پشتیبانی بیماران"),
    ("zakeri", "ذاکری", "zakeri", "support", "پشتیبان بیماران"),
    ("mohammadi", "کیمیا محمدی", "nutrition", "nutrition", "کارشناس تغذیه"),
    ("dorsa", "درسا", "dorsa", "beauty_reception", "مسئول پذیرش"),
    ("ghasemi", "قاسمی", "ghasemi", "beauty", "مسئول فروش و تماس زیبایی"),
    ("fatemeh", "فاطمه حسینی", "fatemeh", "marketing_lead", "سرپرست مارکتینگ؛ فرم‌های سایت"),
    ("kasra", "کسری", "kasra", "marketing", "مدیر اینستاگرام"),
    ("setayesh", "ستایش", "setayesh", "marketing", "پاسخ‌گوی دایرکت"),
    ("negin", "نگین لطفی", "negin", "marketing", "استوری و تقویم محتوا"),
    ("azizpour", "عزیزپور", "finance", "finance_lead", "مدیر مالی"),
    ("faraji", "فرجی", "faraji", "accountant", "حسابدار"),
    ("sharifi", "شریفی", "sharifi", "services", "خدمات"),
]
USERNAME = re.compile(r"^[a-z][a-z0-9_.-]{2,31}$")


class AuthError(Exception):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.status = status


def perms_of(role):
    r = ROLES.get(role) or ROLES["services"]
    return ["*"] if "*" in r["perms"] else sorted(set(BASE + r["perms"])) + [f"!{v}" for v in r.get("hide", [])]

def user_role(user):
    role = user["role"]
    # Existing accounts keep their stored role; the original reception/beauty assignment predates the dedicated role.
    if role == "beauty" and user.get("staffId") == "dorsa" and user.get("title") == "پذیرش و زیبایی":
        return "beauty_reception"
    return role


def _hash(password, salt):
    return hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, ITERATIONS).hex()


def temp_password():
    # بدون نویسه‌های مبهم (0/O، 1/l)
    alphabet = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789"
    return "".join(secrets.choice(alphabet) for _ in range(16))


class UserStore:
    def __init__(self, folder=None):
        self.folder = Path(folder or os.environ.get("CLINIC_PORTAL_DATA") or Path.home() / ".clinic-portal")
        self.path = self.folder / "users.json"
        self._lock = threading.Lock()
        self._ip_failures = {}
        self._recovery = {}
        self._recovery_limits = {}
        self._recovery_secret = secrets.token_bytes(32)
        self._recovery_senders = threading.BoundedSemaphore(3)
        self.sessions_path = self.folder / "sessions.json"
        self._sessions = self._load_sessions()
        self._persisted = time.time()
        self.users = self._load()
        self._mtime = self._users_mtime()

    # نشست‌ها (فقط هش توکن) در فایل جدا تا با راه‌اندازی دوبارهٔ سرور کسی بیرون نیفتد.
    def _load_sessions(self):
        try:
            data = json.loads(self.sessions_path.read_text("utf-8"))
            now = time.time()
            return {k: s for k, s in data.items() if now - s.get("seen", 0) <= IDLE_SECONDS and now - s.get("start", 0) <= MAX_SESSION_SECONDS}
        except (FileNotFoundError, ValueError):
            return {}

    def _save_sessions(self):
        self.folder.mkdir(parents=True, exist_ok=True)
        tmp = self.sessions_path.with_suffix(".tmp")
        tmp.write_text(json.dumps(self._sessions), "utf-8")
        os.chmod(tmp, 0o600)
        os.replace(tmp, self.sessions_path)
        self._persisted = time.time()

    def _users_mtime(self):
        try:
            return self.path.stat().st_mtime
        except FileNotFoundError:
            return 0

    def _refresh(self):
        """فایل کاربران اگر بیرون از سرور عوض شد (مثلاً کاربر تازه یا رمز تازه با خط فرمان) دوباره خوانده می‌شود."""
        m = self._users_mtime()
        if m != self._mtime:
            self.users, self._mtime = self._load(), m

    # ── فایل ──
    def _load(self):
        try:
            return json.loads(self.path.read_text("utf-8"))
        except FileNotFoundError:
            return {}

    def _save(self):
        self.folder.mkdir(parents=True, exist_ok=True)
        os.chmod(self.folder, 0o700)
        tmp = self.path.with_suffix(".tmp")
        tmp.write_text(json.dumps(self.users, ensure_ascii=False, indent=1), "utf-8")
        os.chmod(tmp, 0o600)
        tmp.replace(self.path)
        self._mtime = self._users_mtime()

    # ── کاربران ──
    def public(self, u):
        role_id = user_role(u)
        role = ROLES.get(role_id, ROLES["services"])
        return {"username": u["username"], "name": u["name"], "staffId": u["staffId"], "role": role_id, "roleName": role["name"],
                "unit": role["unit"], "title": u.get("title", ""), "active": u.get("active", True), "mustChange": u.get("mustChange", False),
                "perms": perms_of(role_id), "lastLogin": u.get("lastLogin", ""), "locked": u.get("lockedUntil", 0) > time.time(),
                "nbUsername": u.get("nbUsername", "")}

    def create(self, username, name, staff_id, role, title=""):
        username = str(username).strip().lower()
        if not USERNAME.match(username):
            raise AuthError("نام کاربری باید با حرف انگلیسی شروع شود و ۳ تا ۳۲ نویسه باشد.")
        if role not in ROLES:
            raise AuthError("نقش معتبر نیست.")
        if not str(name).strip():
            raise AuthError("نام را بنویسید.")
        with self._lock:
            if username in self.users:
                raise AuthError("این نام کاربری وجود دارد.")
            pw = temp_password(); salt = secrets.token_bytes(16)
            self.users[username] = {"username": username, "name": str(name).strip()[:60], "staffId": str(staff_id)[:32], "role": role, "title": str(title)[:120],
                                    "salt": salt.hex(), "hash": _hash(pw, salt), "mustChange": True, "active": True, "failures": 0, "lockedUntil": 0,
                                    "created": time.strftime("%Y-%m-%dT%H:%M:%S")}
            self._save()
        return pw

    def init_roster(self):
        out = []
        for username, name, staff_id, role, title in ROSTER:
            if username not in self.users:
                out.append((username, name, ROLES[role]["name"], self.create(username, name, staff_id, role, title)))
        return out

    def managed_users(self):
        with self._lock:
            self._refresh()
            return [{**self.public(u), "recoveryPhone": u.get("recoveryPhone", "")} for u in self.users.values()]

    def update(self, username, *, role=None, active=None, title=None, nb_username=None, recovery_phone=None):
        if recovery_phone is not None:
            recovery_phone = str(recovery_phone).translate(PHONE_DIGITS).strip()
            if recovery_phone and not re.fullmatch(r"09[0-9]{9}", recovery_phone):
                raise AuthError("شمارهٔ همراه بازیابی باید ۱۱ رقم باشد و با ۰۹ شروع شود.")
        with self._lock:
            u = self.users.get(username) or (_ for _ in ()).throw(AuthError("کاربر پیدا نشد.", 404))
            if role is not None:
                if role not in ROLES:
                    raise AuthError("نقش معتبر نیست.")
                u["role"] = role
            if active is not None:
                u["active"] = bool(active)
                if not active:
                    self._drop_sessions(username)
            if title is not None:
                u["title"] = str(title)[:120]
            if nb_username is not None:
                if nb_username and not re.fullmatch(r"[A-Za-z0-9_.-]{2,32}", nb_username):
                    raise AuthError("نام کاربری نوربخش معتبر نیست.")
                u["nbUsername"] = nb_username
            if recovery_phone is not None and recovery_phone != u.get("recoveryPhone", ""):
                u["recoveryPhone"] = recovery_phone
                self._recovery.pop(username, None)
            self._save()
            return self.public(u)

    def reset(self, username):
        with self._lock:
            u = self.users.get(username) or (_ for _ in ()).throw(AuthError("کاربر پیدا نشد.", 404))
            pw = temp_password(); salt = secrets.token_bytes(16)
            u.update(salt=salt.hex(), hash=_hash(pw, salt), mustChange=True, failures=0, lockedUntil=0)
            self._drop_sessions(username)
            self._save()
        return pw

    # ── ورود و نشست ──
    def login(self, username, password, client, device=None):
        username = str(username or "").strip().lower()
        now = time.time()
        with self._lock:
            self._refresh()
            hits = [t for t in self._ip_failures.get(client, []) if now - t < LOCK_SECONDS]
            if len(hits) >= MAX_IP_FAILURES:
                raise AuthError("ورودهای اشتباه از این اتصال زیاد بود؛ ۱۵ دقیقهٔ دیگر امتحان کنید.", 429)
            u = self.users.get(username)
            # پیام یکسان برای «کاربر نیست» و «رمز اشتباه» تا نام کاربری‌ها حدس زده نشوند.
            if not u or not u.get("active", True):
                _hash(str(password or "x"), b"0" * 16)
                self._ip_failures[client] = hits + [now]
                raise AuthError("نام کاربری یا رمز درست نیست.", 401)
            if u.get("lockedUntil", 0) > now:
                raise AuthError(f"حساب به‌خاطر رمزهای اشتباه قفل است؛ {int((u['lockedUntil'] - now) // 60) + 1} دقیقهٔ دیگر.", 429)
            if not hmac.compare_digest(_hash(str(password or ""), bytes.fromhex(u["salt"])), u["hash"]):
                u["failures"] = u.get("failures", 0) + 1
                self._ip_failures[client] = hits + [now]
                if len(self._ip_failures) > 5000:
                    self._ip_failures = {k: v for k, v in self._ip_failures.items() if v and now - v[-1] < LOCK_SECONDS}
                if u["failures"] >= MAX_FAILURES:
                    u["failures"], u["lockedUntil"] = 0, now + LOCK_SECONDS
                self._save()
                raise AuthError("نام کاربری یا رمز درست نیست.", 401)
            u["failures"], u["lockedUntil"], u["lastLogin"] = 0, 0, time.strftime("%Y-%m-%dT%H:%M:%S")
            self._save()
            token = secrets.token_urlsafe(32)
            self._sessions[hashlib.sha256(token.encode()).hexdigest()] = {"user": username, "client": client, "device": device or "", "start": now, "seen": now}
            self._save_sessions()
            return token, self.public(u)

    def session(self, token, client, device=None):
        # نشست به مرورگر همان دستگاه گره می‌خورد نه نشانی اینترنت؛ با عوض شدن نشانی (فیلترشکن، وای‌فای ↔ موبایل) کاربر بیرون نمی‌افتد.
        if not token:
            return None
        key = hashlib.sha256(token.encode("ascii", "ignore")).hexdigest(); now = time.time()
        with self._lock:
            self._refresh()
            s = self._sessions.get(key)
            same = (s.get("device", "") == device) if (s and device is not None and s.get("device")) else (s and s["client"] == client)
            if not s or not same or now - s["seen"] > IDLE_SECONDS or now - s["start"] > MAX_SESSION_SECONDS:
                self._sessions.pop(key, None)
                return None
            u = self.users.get(s["user"])
            if not u or not u.get("active", True):
                self._sessions.pop(key, None)
                return None
            s["seen"] = now
            if now - self._persisted > 60:
                self._save_sessions()
            return u

    def logout(self, token):
        with self._lock:
            self._sessions.pop(hashlib.sha256(str(token).encode("ascii", "ignore")).hexdigest(), None)
            self._save_sessions()

    def _drop_sessions(self, username):
        for k in [k for k, s in self._sessions.items() if s["user"] == username]:
            self._sessions.pop(k, None)
        self._save_sessions()

    def _recovery_limit(self, key, now, limit, window):
        if len(self._recovery_limits) >= 10000:
            self._recovery_limits = {k: v for k, v in self._recovery_limits.items() if now - v[-1] < RECOVERY_SECONDS}
        hits = [t for t in self._recovery_limits.get(key, []) if now - t < window]
        if len(hits) >= limit or (key not in self._recovery_limits and len(self._recovery_limits) >= 10000):
            raise AuthError("درخواست‌ها زیاد است. چند دقیقهٔ دیگر امتحان کنید.", 429)
        self._recovery_limits[key] = hits + [now]

    def _recovery_digest(self, username, code):
        return hmac.digest(self._recovery_secret, f"{username}:{code}".encode(), "sha256")

    def begin_recovery(self, username, client, send):
        username = str(username or "").strip().lower()
        now = time.monotonic()
        with self._lock:
            self._refresh()
            self._recovery_limits = {k: v for k, v in self._recovery_limits.items() if now - v[-1] < RECOVERY_SECONDS}
            self._recovery = {k: v for k, v in self._recovery.items() if now < v["until"]}
            self._recovery_limit(("request", client), now, 8, RECOVERY_SECONDS)
            user = self.users.get(username)
            if not (send and user and user.get("active", True) and user.get("recoveryPhone")):
                return
            key = ("account", username)
            hits = [t for t in self._recovery_limits.get(key, []) if now - t < RECOVERY_SECONDS]
            if len(hits) >= 3 or (hits and now - hits[-1] < 60):
                return
            if not self._recovery_senders.acquire(blocking=False):
                return
            self._recovery_limits[key] = hits + [now]
            code = f"{secrets.randbelow(10**8):08d}"
            phone = user["recoveryPhone"]
            challenge = {"digest": self._recovery_digest(username, code), "until": now + RECOVERY_SECONDS,
                         "attempts": 0, "password": user["hash"], "phone": phone}
            self._recovery[username] = challenge

        def deliver():
            try:
                send(phone, code)
            except Exception:
                with self._lock:
                    if self._recovery.get(username) is challenge:
                        self._recovery.pop(username, None)
            finally:
                self._recovery_senders.release()

        threading.Thread(target=deliver, daemon=True).start()

    def finish_recovery(self, username, code, new, client):
        username = str(username or "").strip().lower()
        code = str(code or "").translate(PHONE_DIGITS).strip()
        new = validated_password(new)
        now = time.monotonic()
        with self._lock:
            self._refresh()
            self._recovery_limit(("verify", client), now, 15, RECOVERY_SECONDS)
            challenge = self._recovery.get(username)
            user = self.users.get(username)
            if not (challenge and user and user.get("active", True) and now < challenge["until"]
                    and challenge["password"] == user["hash"] and challenge["phone"] == user.get("recoveryPhone")):
                self._recovery.pop(username, None)
                raise AuthError(RECOVERY_ERROR)
            if not re.fullmatch(r"[0-9]{8}", code) or not hmac.compare_digest(challenge["digest"], self._recovery_digest(username, code)):
                challenge["attempts"] += 1
                if challenge["attempts"] >= 5:
                    self._recovery.pop(username, None)
                raise AuthError(RECOVERY_ERROR)
            if hmac.compare_digest(_hash(new, bytes.fromhex(user["salt"])), user["hash"]):
                raise AuthError("رمز تازه باید با رمز فعلی فرق کند.")
            salt = secrets.token_bytes(16)
            user.update(salt=salt.hex(), hash=_hash(new, salt), mustChange=False, failures=0, lockedUntil=0)
            self._save()
            self._recovery.pop(username, None)
            self._drop_sessions(username)

    def change_password(self, username, old, new):
        new = validated_password(new)
        with self._lock:
            u = self.users[username]
            if not hmac.compare_digest(_hash(str(old or ""), bytes.fromhex(u["salt"])), u["hash"]):
                raise AuthError("رمز فعلی درست نیست.", 401)
            if hmac.compare_digest(_hash(new, bytes.fromhex(u["salt"])), u["hash"]):
                raise AuthError("رمز تازه باید با رمز فعلی فرق کند.")
            salt = secrets.token_bytes(16)
            u.update(salt=salt.hex(), hash=_hash(new, salt), mustChange=False)
            self._save()
        return True


def allowed(user, perm):
    p = perms_of(user_role(user))
    return "*" in p or perm in p
