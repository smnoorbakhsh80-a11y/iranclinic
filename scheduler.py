"""زمان‌بند سرور پرتال (فاز B نسخهٔ ۲).

درون همان سرویس، در یک رشتهٔ جدا اجرا می‌شود. یک قفل فایل نمی‌گذارد دو نمونه هم‌زمان کار کنند.
هر کار این ویژگی‌ها را دارد:
- تکرار بی‌اثر است (کلید ارسال در جدول sent فروشگاه).
- در automation.sqlite3 کنار دادهٔ پرتال لاگ می‌شود.
- کلید روشن/خاموش و حالت «آزمایشی» دارد. در حالت آزمایشی پیامک بیمار فقط ثبت می‌شود و فرستاده نمی‌شود.

قاعده‌ها از rules.json خوانده می‌شوند (همان قاعده‌های مرورگر). در لاگ هیچ شماره یا نام بیماری نمی‌آید؛
فقط شناسهٔ پرونده و متن الگو ثبت می‌شود.
"""
import datetime
import fcntl
import json
import logging
import os
import re
import sqlite3
import threading
import time
from pathlib import Path

import jalali

RULES = json.loads((Path(__file__).resolve().parent / "rules.json").read_text(encoding="utf-8"))
TZ = datetime.timezone(datetime.timedelta(minutes=RULES["timezoneOffsetMinutes"]))
OBESITY = re.compile(RULES["obesitySurgeryPattern"])
FA = str.maketrans("0123456789", "۰۱۲۳۴۵۶۷۸۹")
PATIENT_URL = os.environ.get("CLINIC_PATIENT_URL", "https://portal.doctoriranmanesh.com/patient")

# نام، شرح، فاصلهٔ اجرا (ثانیه)، آیا به بیمار پیامک می‌دهد (پیش‌فرض آزمایشی)
JOBS = [
    ("appointment_reminders", "یادآوری نوبت (۲۴ و ۲ ساعت قبل)", 600, True),
    ("followup_windows", "پیگیری بعد عمل: پیامک ۳ روز پیش از پنجره و هشدار «جامانده»", 3600, True),
    ("lead_escalation", "هشدار پله‌ای لید بدون نتیجه (۲۴، ۴۸، ۷۲ ساعت)", 1800, False),
    ("preop_docs", "مدرک ناقص پیش از عمل: پیامک هر ۲ روز، حداکثر ۳ بار", 3600, True),
    ("happy_call", "هپی‌کال ماه چهارم: کار پشتیبان و لینک نظرسنجی", 3600, True),
    ("installments", "قسط معوق: پیامک روز سررسید و ۳ روز بعد، اعلان به مالی", 3600, True),
    ("letters", "نامهٔ بی‌پاسخ بیش از ۴۸ ساعت: یادآوری به گیرنده", 3600, False),
    ("weekly_report", "گزارش هفتگی جمعه ساعت ۱۰ به بلهٔ مدیر (فقط آمار تجمیعی)", 600, False),
    ("anomaly", "هشدار ناهنجاری روزانه (عدم حضور، افت لید، پیامک ناموفق)", 3600, False),
    ("agent_snapshot", "کپی تجمیعی شبانه برای ایجنت (ساعت ۳، بدون نام و شماره)", 3600, False),
]
JOB_INFO = {n: {"title": t, "every": e, "patient": p} for n, t, e, p in JOBS}


def now_tehran():
    return datetime.datetime.now(TZ)


def _hm(s):
    h, m = s.split(":")
    return int(h) * 60 + int(m)


def quiet(at, urgent=False):
    """ساعت سکوت پیامک بیمار: ۲۱ تا ۹ به وقت تهران؛ جمعه فقط فوری."""
    q = RULES["quietHours"]
    mins, start, end = at.hour * 60 + at.minute, _hm(q["from"]), _hm(q["to"])
    if mins >= start or mins < end:
        return True
    return bool(q.get("fridayUrgentOnly") and at.weekday() == 4 and not urgent)


def _iso_day(v):
    s = str(v or "")[:10]
    return s if re.fullmatch(r"\d{4}-\d{2}-\d{2}", s) else ""


def _parse_at(v):
    try:
        d = datetime.datetime.fromisoformat(str(v).replace("Z", "+00:00"))
        return d if d.tzinfo else d.replace(tzinfo=TZ)
    except (ValueError, TypeError):
        return None


def norm_phone(value):
    p = re.sub(r"[\s\-()]", "", str(value or "").translate(str.maketrans("۰۱۲۳۴۵۶۷۸۹", "0123456789")))
    if p.startswith("+98"):
        p = "0" + p[3:]
    elif p.startswith("0098"):
        p = "0" + p[4:]
    elif p.startswith("98") and len(p) == 12:
        p = "0" + p[2:]
    elif p.startswith("9") and len(p) == 10:
        p = "0" + p
    return p if re.fullmatch(r"09\d{9}", p) else ""


def half_month_window(iso):
    """پنجرهٔ ویزیت: نیمهٔ ماه جلالیِ موعد (۱ تا ۱۴ یا ۱۵ تا آخر ماه)، مثل r6Window مرورگر."""
    jy, jm, jd = jalali.g2j(*map(int, iso.split("-")))
    first, last = (1, 14) if jd <= 14 else (15, jalali.month_days(jy, jm))
    return jalali.j2g_iso(jy, jm, first), jalali.j2g_iso(jy, jm, last)


class Data:
    """نمای فقط‌خواندنی از store برای یک اجرا."""

    def __init__(self, store):
        self.store = store
        self._c = {}

    def coll(self, name):
        if name not in self._c:
            with self.store.lock:
                rows = self.store.db.execute("SELECT id, data FROM records WHERE coll=? AND deleted=0", (name,)).fetchall()
            out = []
            for rid, data in rows:
                try:
                    d = json.loads(data or "null")
                except ValueError:
                    continue
                if isinstance(d, dict):
                    d.setdefault("id", rid)
                    out.append(d)
            self._c[name] = out
        return self._c[name]

    def people(self):
        if "_people" not in self._c:
            self._c["_people"] = {p["id"]: p for p in self.coll("demo.people")}
        return self._c["_people"]

    def phone(self, person_id):
        p = self.people().get(person_id) or {}
        return norm_phone(p.get("phone")) or norm_phone(p.get("phone2"))

    def cases(self):
        if "_cases" not in self._c:
            self._c["_cases"] = {c["id"]: c for c in self.coll("demo.state.cases")}
        return self._c["_cases"]


class Scheduler:
    def __init__(self, store, folder, sms=None, bale=None, clock=None):
        self.store, self.folder = store, Path(folder)
        self.sms, self.bale = sms, bale
        self.clock = clock or now_tehran
        self.folder.mkdir(parents=True, exist_ok=True)
        path = self.folder / "automation.sqlite3"
        self.db = sqlite3.connect(str(path), check_same_thread=False)
        os.chmod(path, 0o600)
        self.lock = threading.Lock()
        with self.db:
            self.db.execute("CREATE TABLE IF NOT EXISTS config (job TEXT PRIMARY KEY, enabled INTEGER NOT NULL, live INTEGER NOT NULL)")
            self.db.execute("CREATE TABLE IF NOT EXISTS runs (id INTEGER PRIMARY KEY AUTOINCREMENT, job TEXT, started TEXT, finished TEXT, status TEXT, count INTEGER, dry INTEGER, error TEXT, manual INTEGER DEFAULT 0)")
            self.db.execute("CREATE TABLE IF NOT EXISTS outbox (id INTEGER PRIMARY KEY AUTOINCREMENT, job TEXT, key TEXT, kind TEXT, ref TEXT, text TEXT, at TEXT, dry INTEGER, status TEXT)")
            for name, info in JOB_INFO.items():
                # پیامک بیمار: پیش‌فرض روشن ولی آزمایشی؛ هشدار داخلی کارکنان: روشن و واقعی.
                self.db.execute("INSERT OR IGNORE INTO config VALUES (?,?,?)", (name, 1, 0 if info["patient"] else 1))
        self._thread = None
        self._stop = threading.Event()

    # ── پیکربندی و وضعیت ─────────────────────────────────────────
    def config(self, job):
        row = self.db.execute("SELECT enabled, live FROM config WHERE job=?", (job,)).fetchone()
        return {"enabled": bool(row[0]), "live": bool(row[1])} if row else {"enabled": False, "live": False}

    def set_config(self, job, enabled=None, live=None):
        if job not in JOB_INFO:
            raise ValueError("کار ناشناخته")
        with self.lock, self.db:
            if enabled is not None:
                self.db.execute("UPDATE config SET enabled=? WHERE job=?", (1 if enabled else 0, job))
            if live is not None:
                self.db.execute("UPDATE config SET live=? WHERE job=?", (1 if live else 0, job))
        return self.config(job)

    def status(self):
        out = []
        for name, info in JOB_INFO.items():
            last = self.db.execute("SELECT started, finished, status, count, dry, error FROM runs WHERE job=? ORDER BY id DESC LIMIT 1", (name,)).fetchone()
            sent48 = self.db.execute("SELECT COUNT(*), SUM(dry) FROM outbox WHERE job=? AND at>=?", (name, (self.clock() - datetime.timedelta(hours=48)).isoformat())).fetchone()
            out.append({"job": name, **info, **self.config(name),
                        "last": dict(zip(("started", "finished", "status", "count", "dry", "error"), last)) if last else None,
                        "last48": {"total": sent48[0] or 0, "dry": sent48[1] or 0}})
        return out

    def outbox(self, job=None, limit=200):
        q = "SELECT job, kind, ref, text, at, dry, status FROM outbox" + (" WHERE job=?" if job else "") + " ORDER BY id DESC LIMIT ?"
        rows = self.db.execute(q, ((job, limit) if job else (limit,))).fetchall()
        return [dict(zip(("job", "kind", "ref", "text", "at", "dry", "status"), r)) for r in rows]

    # ── خروجی‌ها ───────────────────────────────────────────────
    def _log(self, job, key, kind, ref, text, dry, status):
        with self.lock, self.db:
            self.db.execute("INSERT INTO outbox (job, key, kind, ref, text, at, dry, status) VALUES (?,?,?,?,?,?,?,?)",
                            (job, key, kind, str(ref)[:64], text[:400], self.clock().isoformat(timespec="seconds"), 1 if dry else 0, status))

    def patient_sms(self, ctx, key, person_id, text, urgent=False):
        """پیامک بیمار: یک بار برای هر کلید، بیرون از ساعت سکوت. در حالت آزمایشی فقط ثبت می‌شود."""
        full = f"sms:{ctx['job']}:{key}"
        if self.store.count_sent(full) or (ctx["dry"] and self._dry_seen(ctx["job"], full)):
            return False
        if quiet(self.clock(), urgent):
            return False  # بعداً در ساعت مجاز فرستاده می‌شود
        phone = ctx["data"].phone(person_id)
        if not phone:
            return False
        if ctx["dry"] or not self.sms:
            self._log(ctx["job"], full, "sms", f"person:{person_id}", text, True, "dry")
            ctx["count"] += 1
            return True
        if not self.store.mark_sent(full):
            return False
        try:
            self.sms({"to": phone, "text": text, "line": "line-service"})
            self._log(ctx["job"], full, "sms", f"person:{person_id}", text, False, "sent")
        except Exception as exc:  # درگاه پاسخ نداد: علامت برداشته می‌شود تا دوباره تلاش شود
            self.store.unmark_sent(full)
            self._log(ctx["job"], full, "sms", f"person:{person_id}", text, False, f"failed:{type(exc).__name__}")
            ctx["failed"] += 1
            return False
        ctx["count"] += 1
        return True

    def _dry_seen(self, job, key):
        return self.db.execute("SELECT 1 FROM outbox WHERE job=? AND key=? LIMIT 1", (job, key)).fetchone() is not None

    def alert(self, ctx, key, to, title, sub="", person_id="", view="", kind="auto"):
        """هشدار داخلی کارکنان در internal.autoAlerts؛ مرورگر آن را در «امروز من» گیرنده نشان می‌دهد."""
        full = f"alert:{ctx['job']}:{key}"
        if not self.store.mark_sent(full):
            return False
        rid = "auto-" + re.sub(r"[^\w-]", "-", f"{ctx['job']}-{key}")[:80]
        rec = {"id": rid, "to": to, "title": title, "sub": sub, "personId": person_id, "view": view, "kind": kind,
               "job": ctx["job"], "at": self.clock().isoformat(timespec="seconds"), "status": "open"}
        self.store.push("automation", [{"c": "internal.autoAlerts", "id": rid, "d": rec}])
        self._log(ctx["job"], full, "alert", to, title, False, "sent")
        ctx["count"] += 1
        return True

    # ── اجرا ───────────────────────────────────────────────────
    def run(self, job, manual=False):
        if job not in JOB_INFO:
            raise ValueError("کار ناشناخته")
        cfg = self.config(job)
        ctx = {"job": job, "dry": not cfg["live"], "count": 0, "failed": 0, "data": Data(self.store), "manual": manual}
        started = self.clock().isoformat(timespec="seconds")
        status, error = "ok", ""
        try:
            getattr(self, "job_" + job)(ctx)
        except Exception as exc:
            status, error = "error", f"{type(exc).__name__}: {str(exc)[:160]}"
            logging.exception("automation job %s failed", job)
        if ctx["failed"] and status == "ok":
            status, error = "partial", f"{ctx['failed']} ارسال ناموفق"
        with self.lock, self.db:
            self.db.execute("INSERT INTO runs (job, started, finished, status, count, dry, error, manual) VALUES (?,?,?,?,?,?,?,?)",
                            (job, started, self.clock().isoformat(timespec="seconds"), status, ctx["count"], 1 if ctx["dry"] else 0, error, 1 if manual else 0))
            self.db.execute("DELETE FROM runs WHERE id < (SELECT MAX(id) - 5000 FROM runs)")
        return {"status": status, "count": ctx["count"], "dry": ctx["dry"], "error": error}

    def tick(self):
        """هر کار روشن که موعد اجرایش رسیده یک بار اجرا می‌شود."""
        for name, info in JOB_INFO.items():
            if not self.config(name)["enabled"]:
                continue
            last = self.db.execute("SELECT started FROM runs WHERE job=? AND manual=0 ORDER BY id DESC LIMIT 1", (name,)).fetchone()
            at = _parse_at(last[0]) if last else None
            if at is None or (self.clock() - at).total_seconds() >= info["every"]:
                self.run(name)

    def start(self, interval=60):
        """رشتهٔ پس‌زمینه با قفل فایل: فقط یک پردازه زمان‌بند را اجرا می‌کند."""
        lock_path = self.folder / "automation.lock"

        def loop():
            fh = open(lock_path, "a")
            while not self._stop.is_set():
                try:
                    fcntl.flock(fh, fcntl.LOCK_EX | fcntl.LOCK_NB)
                    break
                except OSError:
                    self._stop.wait(interval)
            while not self._stop.is_set():
                try:
                    self.tick()
                except Exception:
                    logging.exception("automation tick failed")
                self._stop.wait(interval)

        self._thread = threading.Thread(target=loop, name="automation", daemon=True)
        self._thread.start()

    def stop(self):
        self._stop.set()

    # ── کارها ──────────────────────────────────────────────────
    def job_appointment_reminders(self, ctx):
        now, d = self.clock(), ctx["data"]
        for a in d.coll("demo.state.appointments"):
            if a.get("status") != "booked" or not _iso_day(a.get("date")) or not re.fullmatch(r"\d{1,2}:\d{2}", str(a.get("time") or "")):
                continue
            h, m = map(int, a["time"].split(":"))
            start = datetime.datetime(*map(int, a["date"].split("-")), h, m, tzinfo=TZ)
            left = (start - now).total_seconds() / 3600
            if left <= 0 or left > max(RULES["appointmentReminderHours"]):
                continue
            # نزدیک‌ترین یادآوری که موعدش رسیده (۲۴ یا ۲ ساعت قبل)
            for hours in sorted(RULES["appointmentReminderHours"]):
                if left <= hours:
                    when = jalali.text(a["date"]).translate(FA) + " ساعت " + a["time"].translate(FA)
                    text = f"یادآوری نوبت شما در کلینیک دکتر ایرانمنش: {when}. تأیید یا لغو در پنل بیمار: {PATIENT_URL}"
                    self.patient_sms(ctx, f"{a['id']}:{hours}", a.get("personId"), text, urgent=hours <= 2)
                    break

    def job_followup_windows(self, ctx):
        today, d = self.clock().date().isoformat(), ctx["data"]
        before = RULES["followupSmsDaysBeforeWindow"]
        for f in d.coll("demo.state.followups"):
            due = _iso_day(f.get("dueDate"))
            if f.get("status") == "done" or not due or f.get("periodUnit") == "hours" or "هپی‌کال" in str(f.get("label")):
                continue
            c = d.cases().get(f.get("caseId")) or {}
            pid = c.get("personId")
            if not pid:
                continue
            w0, w1 = half_month_window(due)
            sms_day = (datetime.date.fromisoformat(w0) - datetime.timedelta(days=before)).isoformat()
            if sms_day <= today <= w1 and w1 >= today:
                text = f"وقت {f.get('label')} شما بین {jalali.text(w0).translate(FA)} تا {jalali.text(w1).translate(FA)} است. برای گرفتن نوبت به پنل بیمار بروید: {PATIENT_URL}"
                self.patient_sms(ctx, f"{f['id']}:window", pid, text)
            if today > w1:
                owner = f.get("owner") or c.get("responsible") or ""
                self.alert(ctx, f"{f['id']}:missed", f"name:{owner}" if owner else "unit:support",
                           f"جامانده: {f.get('label')}", f"پنجره {jalali.text(w0)} تا {jalali.text(w1)} گذشت و ویزیت ثبت نشده", pid, "supportvisits")

    def _lead_is_new(self, d, lead):
        """همان «بدون نتیجه» صف کال‌سنتر (ccState): نتیجه ندارد، نوبت، عمل و پیگیری باز ندارد."""
        sd = lead.get("sheetData") or {}
        result = sd.get("نتیجه فعلی") or sd.get("نتیجه اولیه") or ""
        hist = lead.get("history") or []
        if not result and lead.get("result") and any(str(h.get("text", "")).startswith("نتیجهٔ تماس") for h in hist if isinstance(h, dict)):
            result = lead["result"]
        if result:
            return False
        pid, svc = lead.get("personId"), lead.get("service")
        if any(a.get("personId") == pid or a.get("leadId") == lead.get("id") for a in d.coll("demo.state.appointments") if a.get("status") != "cancelled"):
            return False
        case_ids = {c["id"] for c in d.cases().values() if c.get("personId") == pid and c.get("service") == svc}
        if any(s.get("caseId") in case_ids and s.get("status") in ("planned", "completed") for s in d.coll("demo.state.surgeries")):
            return False
        return not any(f.get("leadId") == lead.get("id") and f.get("status") == "open" for f in d.coll("demo.state.salesFollowups"))

    def job_lead_escalation(self, ctx):
        now, d, rule = self.clock(), ctx["data"], RULES["leadEscalationHours"]
        for lead in d.coll("demo.state.leads"):
            hist = lead.get("history") or [{}]
            rec = _parse_at(lead.get("receivedDate") or (hist[0] or {}).get("at"))
            if not rec:
                continue
            age = (now - rec).total_seconds() / 3600
            if age < rule["owner"] or age > RULES["leadEscalationMaxAgeDays"] * 24 or not self._lead_is_new(d, lead):
                continue
            owner, pid = lead.get("owner") or "", lead.get("personId")
            self.alert(ctx, f"{lead['id']}:24", f"name:{owner}" if owner else "unit:callcenter", "لید بدون نتیجه بیش از ۲۴ ساعت", "حداکثر یک روز بین تماس‌ها", pid, "leads")
            if age >= rule["lead"]:
                self.alert(ctx, f"{lead['id']}:48", "role:sales_lead", "لید بدون نتیجه بیش از ۴۸ ساعت", f"کارشناس: {owner or 'تعیین نشده'}", pid, "leads")
            if age >= rule["recovery"]:
                self.alert(ctx, f"{lead['id']}:72", "queue:recovery", "صف بازیابی: لید بدون نتیجه بیش از ۷۲ ساعت", f"کارشناس: {owner or 'تعیین نشده'}", pid, "leads", kind="recovery")

    def job_preop_docs(self, ctx):
        today, d, rule = self.clock().date(), ctx["data"], RULES["preopDocsSms"]
        n_items = len(RULES["preopChecklist"])
        for s in d.coll("demo.state.surgeries"):
            day = _iso_day(s.get("date"))
            if s.get("status") != "planned" or not day or not OBESITY.search(str(s.get("type") or "")):
                continue
            left = (datetime.date.fromisoformat(day) - today).days
            if left < 0 or left > rule["daysBeforeSurgeryFrom"]:
                continue
            c = d.cases().get(s.get("caseId")) or {}
            done = c.get("mizitoChecklist") or []
            missing = [RULES["preopChecklist"][i] for i in range(n_items) if not (i < len(done) and done[i])]
            if not missing or not c.get("personId"):
                continue
            # هر ۲ روز یک بار، حداکثر ۳ بار (شمارش از ارسال‌های قبلی همین عمل)
            prev = self.db.execute("SELECT at FROM outbox WHERE job=? AND key LIKE ? AND status IN ('sent','dry') ORDER BY id DESC", (ctx["job"], f"sms:{ctx['job']}:{s['id']}:%")).fetchall()
            if len(prev) >= rule["maxTimes"] or (prev and (self.clock() - _parse_at(prev[0][0])).total_seconds() < rule["everyDays"] * 86400 - 3600):
                continue
            k = len(prev) + 1
            text = f"برای آمادگی عمل، این مدارک هنوز به کلینیک نرسیده: {'، '.join(missing[:4])}{' و …' if len(missing) > 4 else ''}. ارسال از پنل بیمار: {PATIENT_URL}"
            self.patient_sms(ctx, f"{s['id']}:{k}", c["personId"], text)

    def job_happy_call(self, ctx):
        today, d = self.clock().date().isoformat(), ctx["data"]
        survey = os.environ.get("CLINIC_SURVEY_URL", "")
        for f in d.coll("demo.state.followups"):
            if f.get("status") == "done" or "هپی‌کال" not in str(f.get("label")) or not _iso_day(f.get("dueDate")) or f["dueDate"] > today:
                continue
            c = d.cases().get(f.get("caseId")) or {}
            owner = f.get("owner") or ""
            self.alert(ctx, f"{f['id']}:task", f"name:{owner}" if owner else "unit:support", "هپی‌کال ماه چهارم", "تماس رضایت و ثبت نتیجه", c.get("personId", ""), "postop")
            if survey and c.get("personId"):
                self.patient_sms(ctx, f"{f['id']}:survey", c["personId"], f"چهار ماه از عمل شما گذشت. نظرتان دربارهٔ همراهی کلینیک برای ما مهم است: {survey}")

    def job_installments(self, ctx):
        today, d = self.clock().date(), ctx["data"]
        parties = {p["id"]: p for p in d.coll("fin.parties")}
        for i in d.coll("fin.installments"):
            due = _iso_day(i.get("dueDate"))
            if i.get("status") == "paid" or not due or float(i.get("amount") or 0) <= float(i.get("paid") or 0):
                continue
            late = (today - datetime.date.fromisoformat(due)).days
            if late < 0:
                continue
            self.alert(ctx, f"{i['id']}:fin", "unit:finance", "قسط معوق", f"سررسید {jalali.text(due)}", "", "fin-installments")
            pid = (parties.get(i.get("partyId")) or {}).get("personId") or i.get("personId")
            for n in RULES["installmentSmsDaysAfterDue"]:
                if late >= n and pid:
                    self.patient_sms(ctx, f"{i['id']}:{n}", pid, f"یادآوری: قسط شما در کلینیک دکتر ایرانمنش سررسید {jalali.text(due).translate(FA)} داشته است. برای پرداخت با مالی کلینیک تماس بگیرید.")

    def job_letters(self, ctx):
        now, hours = self.clock(), RULES["letterReminderHours"]
        for l in ctx["data"].coll("internal.letters"):
            at = _parse_at(l.get("at"))
            if not at or (now - at).total_seconds() < hours * 3600 or (now - at).days > 30:
                continue
            answered = {t.get("from") for t in l.get("thread") or [] if isinstance(t, dict)}
            for to in l.get("to") or []:
                if to in answered or to in (l.get("archivedBy") or []):
                    continue
                self.alert(ctx, f"{l['id']}:{to}", f"staff:{to}", "نامهٔ بی‌پاسخ بیش از ۴۸ ساعت", str(l.get("subject") or "")[:80], "", "letters")

    def weekly_numbers(self, d, end):
        """آمار تجمیعی هفتهٔ منتهی به end (شنبه تا جمعه) و هفتهٔ قبل؛ بدون هیچ دادهٔ فردی."""
        def week(e):
            s = e - datetime.timedelta(days=6)
            inside = lambda v: bool(_iso_day(v)) and s.isoformat() <= _iso_day(v) <= e.isoformat()
            hist = lambda l: _parse_at(l.get("receivedDate") or ((l.get("history") or [{}])[0] or {}).get("at"))
            return {
                "لید تازه": sum(1 for l in d.coll("demo.state.leads") if hist(l) and inside(hist(l).astimezone(TZ).date().isoformat())),
                "حضور در نوبت": sum(1 for a in d.coll("demo.state.appointments") if a.get("status") == "arrived" and inside(a.get("date"))),
                "عمل انجام‌شده": sum(1 for s in d.coll("demo.state.surgeries") if s.get("status") == "completed" and inside(s.get("actualDate") or s.get("date"))),
                "پیگیری پشتیبانی انجام‌شده": sum(1 for f in d.coll("demo.state.followups") if f.get("status") == "done" and inside(f.get("doneAt") or f.get("dueDate"))),
            }
        return week(end), week(end - datetime.timedelta(days=7))

    def job_weekly_report(self, ctx):
        now, rule = self.clock(), RULES["weeklyReport"]
        if now.weekday() != rule["weekday"] or now.hour * 60 + now.minute < _hm(rule["time"]):
            return
        key = f"week:{now.date().isoformat()}"
        cur, prev = self.weekly_numbers(ctx["data"], now.date())
        lines = [f"گزارش هفتگی کلینیک · {jalali.text(now.date().isoformat())}"]
        for k, v in cur.items():
            diff = v - prev[k]
            lines.append(f"{k}: {v}" + (f" ({'+' if diff > 0 else ''}{diff} نسبت به هفتهٔ قبل)" if prev[k] or v else ""))
        text = "\n".join(lines).translate(FA)
        chat = os.environ.get("CLINIC_MANAGER_BALE_CHAT", "")
        if ctx["dry"] or not (chat and self.bale):
            if not self._dry_seen(ctx["job"], key):
                self._log(ctx["job"], key, "report", "manager", text, True, "dry")
                ctx["count"] += 1
            return
        if not self.store.mark_sent(f"report:{key}"):
            return
        try:
            self.bale({"chatId": chat, "text": text})
            self._log(ctx["job"], key, "report", "manager", text, False, "sent")
            ctx["count"] += 1
        except Exception as exc:
            self.store.unmark_sent(f"report:{key}")
            self._log(ctx["job"], key, "report", "manager", text, False, f"failed:{type(exc).__name__}")
            ctx["failed"] += 1

    def job_agent_snapshot(self, ctx):
        """هر شب یک بار، از ساعت ۳ به وقت تهران: agent.build_snapshot در agent.sqlite3 کنار دادهٔ پرتال."""
        now = self.clock()
        if now.hour < 3 and not ctx.get("manual"):
            return
        path = self.folder / "agent.sqlite3"
        if path.exists() and not ctx.get("manual"):
            built = datetime.datetime.fromtimestamp(path.stat().st_mtime, now.tzinfo)
            if built.date() == now.date() and built.hour >= 3:
                return
        import agent
        ctx["count"] += agent.build_snapshot(self.store, path)

    def job_anomaly(self, ctx):
        now, d, rule = self.clock(), ctx["data"], RULES["anomaly"]
        y = (now.date() - datetime.timedelta(days=1)).isoformat()
        appts = [a for a in d.coll("demo.state.appointments") if a.get("date") == y and a.get("status") in ("arrived", "no_show")]
        if len(appts) >= 5:
            rate = sum(1 for a in appts if a["status"] == "no_show") / len(appts)
            if rate > rule["noShowRate"]:
                self.alert(ctx, f"noshow:{y}", "role:manager", "عدم حضور بالا", f"دیروز {round(rate * 100)}٪ عدم حضور از {len(appts)} نوبت", "", "appointments")
        days = {}
        for l in d.coll("demo.state.leads"):
            at = _parse_at(l.get("receivedDate") or ((l.get("history") or [{}])[0] or {}).get("at"))
            if at:
                k = at.astimezone(TZ).date().isoformat()
                days[k] = days.get(k, 0) + 1
        prev7 = [days.get((now.date() - datetime.timedelta(days=i)).isoformat(), 0) for i in range(2, 9)]
        avg = sum(prev7) / 7
        if avg >= rule["minLeadsAvg"] and days.get(y, 0) < avg * rule["leadDropRatio"]:
            self.alert(ctx, f"leaddrop:{y}", "role:manager", "افت لید", f"دیروز {days.get(y, 0)} لید؛ میانگین هفتهٔ قبل {avg:.1f}", "", "leads")
        failed = self.db.execute("SELECT COUNT(*) FROM outbox WHERE status LIKE 'failed%' AND at>=?", ((now - datetime.timedelta(days=1)).isoformat(),)).fetchone()[0]
        if failed:
            self.alert(ctx, f"smsfail:{y}", "role:manager", "پیامک ناموفق", f"{failed} ارسال ناموفق در ۲۴ ساعت گذشته", "", "automation")
