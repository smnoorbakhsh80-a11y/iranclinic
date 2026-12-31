"""دستیار هوشمند کارکنان (۱۴۰۵/۱۰/۱۰): پل سرور به سرویس مدل زبانی هیبانا.

- کلید فقط روی سرور است: متغیر محیطی CLINIC_AI_KEY یا فایل ai-config.json (دسترسی ۶۰۰). هیچ مسیری کلید را برنمی‌گرداند.
- مدل هیچ دسترسی به دادهٔ پنل ندارد؛ فقط متن کاربر، و برای مدیر و پزشک آمار تجمیعی agent.py، فرستاده می‌شود.
- پیش از ارسال، شماره، کد ملی، کارت، ایمیل و نام بیمار پوشانده و پرسش دربارهٔ دریافتی افراد رد می‌شود.
- متن پرسش و پاسخ ذخیره نمی‌شود؛ فقط کاربر، حالت، تعداد توکن و هزینه.
"""
import datetime
import json
import os
import re
import secrets
import socket
import sqlite3
import threading
import time
import urllib.error
import urllib.request
from pathlib import Path

import agent
import jalali

BASE_URL = "https://api-ai.hibanacloud.ir/v1"
# قیمت‌ها: تومان برای هر یک میلیون توکن، از صفحهٔ مدل‌های هیبانا (دی ۱۴۰۵). با تغییر تعرفه همین‌جا به‌روز شود.
MODES = {
    "quick": {"title": "پاسخ سریع", "model": "openai/gpt-oss-20b", "in": 63_000, "out": 201_000, "max_out": 2_000, "max_chars": 12_000, "effort": "low", "timeout": 60},
    "deep": {"title": "تحلیل عمیق", "model": "qwen/qwen4-max", "in": 560_000, "out": 1_681_000, "max_out": 8_000, "max_chars": 40_000, "effort": "high", "timeout": 240},
}
DEFAULTS = {"enabled": False, "clinicCap": 5_000_000, "leadCap": 500_000, "staffCap": 150_000}
LEAD_ROLES = {"owner", "sales_lead", "support_lead", "beauty_lead", "marketing_lead", "admin_ops", "finance_lead", "accountant"}
PER_MINUTE = 6
MAX_TURNS = 8

SYSTEM = (
    "تو دستیار کارکنان کلینیک دکتر ایرانمنش (جراحی چاقی، آمپول لاغری و زیبایی) هستی. فارسی، روشن و کوتاه جواب بده. "
    "تشخیص، دوز دارو یا توصیهٔ درمانی نده و چنین پرسشی را به پزشک ارجاع بده. "
    "عددی را که در متن نیست نساز و اگر داده کم است همان را بگو. "
    "واحد پول را همیشه بنویس. خروجی مالی فقط پیش‌نویس است و حسابدار باید تأییدش کند. "
    "عبارت‌های [شماره] و [نام] عمداً پوشانده شده‌اند؛ دربارهٔ هویتشان نپرس. بدون جدول و نشانهٔ قالب‌بندی بنویس."
)

_DIGITS = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")
_LETTERS = str.maketrans({"ي": "ی", "ك": "ک", "\u200c": " ", "ة": "ه", "أ": "ا", "إ": "ا"})
_EMAIL = re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+")
_PHONE = re.compile(r"(?<!\d)(?:\+?98|0098|0)[\s\-‌]*9(?:[\s\-‌]*\d){9}(?!\d)")
_GROUPED = re.compile(r"(?<![\d,٬])\d{1,3}(?:[,٬]\d{3})+(?![\d,٬])")  # مبلغ با جداکننده
_LONG = re.compile(r"(?<!\d)\d(?:[\s\-]?\d){9,}(?!\d)")
_MONEY_AFTER = re.compile(r"\s*(?:ریال|تومان|تومن)")
_TITLED = re.compile(r"(خانم|آقای|آقا|بیمار)\s+(?!دکتر|ها|های|هایی|جدید|قبلی|بعد|قبل|عمل|چاق|را|که|با|از|در|و|به|ما|شما|است|باید|می)([آ-ی]{3,})(?=\s|$|[،.؛:!؟?])")
_PAY = re.compile(r"حقوق|دریافتی|دستمزد|پورسانت|علی\s*الحساب|فیش|مساعده")


class AssistantError(ValueError):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.status = status


def _name(value):
    return " ".join(str(value or "").translate(_LETTERS).split())


def scrub(text, names=()):
    """(متن پوشانده، تعداد مورد پوشانده). names: نام و نام‌خانوادگی کامل بیماران."""
    text, n = str(text).translate(_DIGITS), 0
    text = text.translate({k: v for k, v in _LETTERS.items() if k != 0x200C})  # نیم‌فاصلهٔ متن می‌ماند

    def hide(mark):
        def f(_m):
            nonlocal n
            n += 1
            return mark
        return f

    text = _EMAIL.sub(hide("[ایمیل]"), text)
    text = _PHONE.sub(hide("[شماره]"), text)
    keep = {}

    def stash(m):
        k = f"\ue000{chr(0xE100 + len(keep))}\ue001"
        keep[k] = m.group(0)
        return k

    text = _GROUPED.sub(stash, text)

    def long_number(m):
        nonlocal n
        if _MONEY_AFTER.match(text, m.end()):
            return m.group(0)
        n += 1
        return "[شماره]"

    text = _LONG.sub(long_number, text)
    for k, v in keep.items():
        text = text.replace(k, v)
    squeezed = _name(text)
    for name in names:
        if name in squeezed:
            pattern = r"(?<![آ-ی])" + r"[\s\u200c]+".join(map(re.escape, name.split())) + r"(?![آ-ی])"
            text = re.sub(pattern, hide("[نام]"), text)
    text = _TITLED.sub(lambda m: hide(f"{m.group(1)} [نام]")(m), text)
    return text, n


def month_now():
    d = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=3, minutes=30)))
    y, m, _ = jalali.g2j(d.year, d.month, d.day)
    return f"{y}/{m:02d}"


def cost(mode, tokens_in, tokens_out):
    m = MODES[mode]
    return round((tokens_in * m["in"] + tokens_out * m["out"]) / 1e6)


class Assistant:
    def __init__(self, store, env=os.environ, base_url=BASE_URL, clock=time.monotonic):
        self.store, self.env, self.base_url, self.clock = store, env, base_url, clock
        self.folder = Path(store.folder)
        self.config_path = self.folder / "ai-config.json"
        self.lock = threading.Lock()
        self.jobs, self.hits = {}, {}
        self._names, self._names_version = [], None
        self.db = sqlite3.connect(str(self.folder / "ai-usage.sqlite3"), check_same_thread=False)
        os.chmod(self.folder / "ai-usage.sqlite3", 0o600)
        with self.db:
            self.db.execute("CREATE TABLE IF NOT EXISTS usage (id INTEGER PRIMARY KEY, month TEXT, user TEXT, mode TEXT, tin INTEGER, tout INTEGER, cost INTEGER, at TEXT)")

    # ── تنظیمات ──
    def config(self):
        try:
            saved = json.loads(self.config_path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            saved = {}
        return {**DEFAULTS, **saved}

    def key(self):
        return self.env.get("CLINIC_AI_KEY", "") or self.config().get("key", "")

    def save_config(self, changes):
        with self.lock:
            cfg = self.config()
            if changes.get("key"):
                key = str(changes["key"]).strip()
                if not re.fullmatch(r"[\x21-\x7e]{12,300}", key):
                    raise AssistantError("کلید درست وارد نشده است؛ آن را کامل و بدون فاصله بچسبانید.")
                cfg["key"] = key
            if changes.get("removeKey") is True:
                cfg.pop("key", None)
                cfg["enabled"] = False
            for f in ("clinicCap", "leadCap", "staffCap"):
                if f in changes:
                    v = changes[f]
                    if isinstance(v, bool) or not isinstance(v, int) or not 0 <= v <= 100_000_000:
                        raise AssistantError("سقف باید عددی بین ۰ و ۱۰۰ میلیون تومان باشد.")
                    cfg[f] = v
            if "enabled" in changes:
                cfg["enabled"] = changes["enabled"] is True
            if cfg["enabled"] and not (cfg.get("key") or self.env.get("CLINIC_AI_KEY")):
                raise AssistantError("اول کلید هیبانا را وارد کنید.")
            tmp = self.config_path.with_suffix(".tmp")
            fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
            with os.fdopen(fd, "w", encoding="utf-8") as f:
                json.dump(cfg, f, ensure_ascii=False)
            os.replace(tmp, self.config_path)

    # ── مصرف ──
    def spent(self, month, user=None):
        sql, args = "SELECT COALESCE(SUM(cost), 0) FROM usage WHERE month=?", [month]
        if user is not None:
            sql, args = sql + " AND user=?", args + [user]
        return self.db.execute(sql, args).fetchone()[0]

    def user_cap(self, role):
        cfg = self.config()
        return cfg["clinicCap"] if role == "manager" else cfg["leadCap"] if role in LEAD_ROLES else cfg["staffCap"]

    def status(self, user, role):
        cfg, month = self.config(), month_now()
        with self.lock:
            mine, total = self.spent(month, user), self.spent(month)
            rows = self.db.execute("SELECT user, COUNT(*), SUM(cost) FROM usage WHERE month=? GROUP BY user ORDER BY 3 DESC", (month,)).fetchall() if role == "manager" else []
        out = {"ready": bool(cfg["enabled"] and self.key()), "month": month, "spent": mine, "cap": self.user_cap(role), "stats": role in ("manager", "owner"),
               "modes": [{"id": k, "title": m["title"], "maxChars": m["max_chars"]} for k, m in MODES.items()]}
        if role == "manager":
            out["admin"] = {"hasKey": bool(self.key()), "keyFromEnv": bool(self.env.get("CLINIC_AI_KEY")), "enabled": cfg["enabled"], "total": total,
                            **{f: cfg[f] for f in ("clinicCap", "leadCap", "staffCap")}, "users": [{"user": u, "n": n, "cost": c} for u, n, c in rows]}
        return out

    def _reserve(self, user, role, mode, estimate):
        month, cfg = month_now(), self.config()
        with self.lock:
            now = self.clock()
            recent = [t for t in self.hits.get(user, []) if now - t < 60]
            if len(recent) >= PER_MINUTE:
                raise AssistantError("چند پرسش پشت سر هم فرستادید؛ یک دقیقه صبر کنید.", 429)
            if any(j["user"] == user and j["state"] == "working" for j in self.jobs.values()):
                raise AssistantError("پاسخ پرسش قبلی هنوز آماده نشده است.", 429)
            if self.spent(month) + estimate > cfg["clinicCap"]:
                raise AssistantError("سقف مصرف این ماه کلینیک پر شده است؛ به مدیر خبر بدهید.", 429)
            if self.spent(month, user) + estimate > self.user_cap(role):
                raise AssistantError("سقف مصرف این ماه شما پر شده است؛ اگر لازم است، از مدیر بخواهید بیشترش کند.", 429)
            self.hits[user] = recent + [now]
            with self.db:
                return self.db.execute("INSERT INTO usage (month, user, mode, tin, tout, cost, at) VALUES (?,?,?,0,0,?,?)",
                                       (month, user, mode, estimate, datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"))).lastrowid

    def _settle(self, row, mode, tin, tout):
        with self.lock, self.db:
            if tin or tout:
                self.db.execute("UPDATE usage SET mode=?, tin=?, tout=?, cost=? WHERE id=?", (mode, tin, tout, cost(mode, tin, tout), row))
            else:
                self.db.execute("DELETE FROM usage WHERE id=?", (row,))

    # ── پاک‌سازی و متن ──
    def patient_names(self):
        version = self.store.version()
        if version != self._names_version:
            names = {_name(p.get("name")) for p in agent._rows(self.store, "demo.people")}
            self._names = sorted((x for x in names if " " in x and len(x) >= 6), key=len, reverse=True)
            self._names_version = version
        return self._names

    def stats_text(self):
        path = self.folder / "agent.sqlite3"
        info = agent.metrics(path)
        if not info["months"]:
            return ""
        since, lines = info["months"][-6:][0], []
        for k in info["kpis"]:
            rows = agent.query(path, k["id"], month_from=since)["rows"]
            lines.append(f"{k['title']}: " + "، ".join(f"{r['month']}={'کمتر از ' + str(agent.MIN_GROUP) if r.get('hidden') else r['n']}" for r in rows))
        return f"آمار تجمیعی ثبت‌شده در پنل (ساخته‌شده در {info['built'][:10]} میلادی؛ ثبت پنل ممکن است ناقص باشد):\n" + "\n".join(lines)

    def ask(self, user, role, payload, staff_names=()):
        cfg = self.config()
        if not (cfg["enabled"] and self.key()):
            raise AssistantError("دستیار هنوز روشن نشده است.", 503)
        mode = payload.get("mode")
        turns = payload.get("messages")
        if mode not in MODES or not isinstance(turns, list) or not 1 <= len(turns) <= MAX_TURNS:
            raise AssistantError("درخواست معتبر نیست.")
        names, clean, hidden = self.patient_names(), [], 0
        for i, t in enumerate(turns):
            who = t.get("role") if isinstance(t, dict) else None
            text = t.get("content") if isinstance(t, dict) else None
            if who != ("user" if (len(turns) - 1 - i) % 2 == 0 else "assistant") or not isinstance(text, str) or not text.strip():
                raise AssistantError("درخواست معتبر نیست.")
            plain = _name(text)
            if who == "user" and _PAY.search(plain) and any(len(s) > 2 and re.search(rf"(?<![آ-ی]){re.escape(s)}(?![آ-ی])", plain) for s in map(_name, staff_names)):
                raise AssistantError("دربارهٔ دریافتی یک همکار با نامش نمی‌شود پرسید؛ نام را بردارید و کلی بپرسید.")
            text, n = scrub(text, names)
            hidden += n
            clean.append({"role": who, "content": text})
        if sum(len(t["content"]) for t in clean) > MODES[mode]["max_chars"]:
            raise AssistantError("متن بلندتر از حد این حالت است؛ کوتاهش کنید یا گفت‌وگوی تازه شروع کنید.", 413)
        system = SYSTEM
        if payload.get("stats") is True and role in ("manager", "owner"):
            system += "\n\n" + (self.stats_text() or "آمار تجمیعی پنل هنوز ساخته نشده است.")
        messages = [{"role": "system", "content": system}, *clean]
        # تخمین محتاطانه: هر دو نویسهٔ فارسی یک توکن و سقف کامل خروجی
        estimate = cost(mode, sum(len(m["content"]) for m in messages) // 2, MODES[mode]["max_out"])
        row = self._reserve(user, role, mode, estimate)
        job = secrets.token_urlsafe(16)
        with self.lock:
            old = self.clock() - 900
            self.jobs = {k: v for k, v in self.jobs.items() if v["state"] == "working" or v["t"] > old}
            self.jobs[job] = {"user": user, "state": "working", "t": self.clock()}
        threading.Thread(target=self._run, args=(job, row, mode, messages), daemon=True).start()
        return {"job": job, "hidden": hidden}

    def result(self, user, job):
        with self.lock:
            j = self.jobs.get(str(job))
            if not j or j["user"] != user:
                raise AssistantError("این پاسخ دیگر در دسترس نیست؛ دوباره بپرسید.", 404)
            return {k: v for k, v in j.items() if k not in ("user", "t")}

    # ── تماس با سرویس ──
    def _call(self, mode, messages):
        m = MODES[mode]
        body = json.dumps({"model": m["model"], "messages": messages, "max_completion_tokens": m["max_out"], "reasoning_effort": m["effort"]}).encode()
        req = urllib.request.Request(self.base_url + "/chat/completions", data=body, method="POST",
                                     headers={"Authorization": f"Bearer {self.key()}", "Content-Type": "application/json", "User-Agent": "clinic-portal"})
        with urllib.request.urlopen(req, timeout=m["timeout"]) as resp:
            data = json.loads(resp.read(2 * 1024 * 1024))
        usage = data.get("usage") or {}
        choice = data["choices"][0]
        text = str(choice["message"].get("content") or "").strip()
        return text, choice.get("finish_reason"), int(usage.get("prompt_tokens") or 0), int(usage.get("completion_tokens") or 0)

    @staticmethod
    def _explain(exc):
        if isinstance(exc, urllib.error.HTTPError):
            code = ""
            try:
                code = (json.loads(exc.read(20_000)).get("error") or {}).get("code") or ""
            except (ValueError, AttributeError, OSError):
                pass
            if exc.code == 401:
                return "کلید هیبانا پذیرفته نشد؛ مدیر باید کلید را دوباره وارد کند."
            if exc.code == 402:
                return "سقف ماهانهٔ کلید در هیبانا پر شده است." if code == "budget_exceeded" else "اعتبار کیف پول هیبانا تمام شده است؛ مدیر باید شارژ کند."
            if exc.code == 429:
                return "سرویس شلوغ است؛ یک دقیقه بعد دوباره بپرسید."
            return f"سرویس هوش مصنوعی پاسخ نداد (کد {exc.code})."
        return "به سرویس هوش مصنوعی وصل نشدیم؛ کمی بعد دوباره بپرسید."

    def _run(self, job, row, mode, messages):
        used, note = mode, ""
        try:
            try:
                text, finish, tin, tout = self._call(mode, messages)
            except (urllib.error.URLError, socket.timeout, TimeoutError, ConnectionError) as exc:
                broken = not isinstance(exc, urllib.error.HTTPError) or exc.code >= 500
                if mode != "deep" or not broken or sum(len(m["content"]) for m in messages) > MODES["quick"]["max_chars"]:
                    raise
                used, note = "quick", "مدل قوی در دسترس نبود؛ این پاسخ از مدل سادهٔ داخلی است."
                text, finish, tin, tout = self._call("quick", messages)
            if not (tin or tout):  # سرویس مصرف را نگفت: تخمین می‌ماند، نه صفر
                tin, tout = sum(len(m["content"]) for m in messages) // 2, max(1, len(text) // 2)
            self._settle(row, used, tin, tout)
            if not text:
                done = {"state": "error", "error": "پاسخی ساخته نشد؛ پرسش را کوتاه‌تر کنید و دوباره بفرستید."}
            else:
                if finish == "length":
                    note = (note + " پاسخ به سقف طول رسید و کامل نیست.").strip()
                done = {"state": "done", "text": text, "mode": used, "note": note, "cost": cost(used, tin, tout)}
        except Exception as exc:  # هر خطا باید به کاربر برسد؛ متن پرسش در لاگ نمی‌رود
            self._settle(row, used, 0, 0)
            done = {"state": "error", "error": self._explain(exc)}
        with self.lock:
            self.jobs[job].update(done, t=self.clock())

    def test(self):
        """آزمون مدیر: یک پیام ثابت و بی‌داده به هر دو مدل."""
        out = []
        for mode, m in MODES.items():
            try:
                _, _, tin, tout = self._call(mode, [{"role": "user", "content": "فقط بنویس: سلام"}])
                with self.lock, self.db:
                    self.db.execute("INSERT INTO usage (month, user, mode, tin, tout, cost, at) VALUES (?,?,?,?,?,?,?)", (month_now(), "آزمون اتصال", mode, tin, tout, cost(mode, tin, tout), datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds")))
                out.append({"title": m["title"], "ok": True})
            except Exception as exc:
                out.append({"title": m["title"], "ok": False, "error": self._explain(exc)})
        return out
