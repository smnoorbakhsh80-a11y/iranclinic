"""لایهٔ ایجنت (فاز D بریف ۱۴۰۵/۰۹/۲۸): کپی تجمیعی شبانه بدون نام و شماره، و پرسش فقط‌خواندنی روی آن.

- build_snapshot: از store سرور فقط شمارش ماهانه (شمسی) هر شاخص kpi_definitions.json را به تفکیک گروه‌های مجاز
  (منبع، خدمت، کارشناس، نوع عمل، بیمارستان) در یک SQLite جدا می‌نویسد. هیچ فیلد هویتی بیمار خوانده یا نوشته نمی‌شود.
- query: هر گروه با کمتر از minGroup (۵) مورد پنهان می‌شود تا هیچ فرد قابل شناسایی نباشد.
- Gate: توکن جدا از متغیر محیطی CLINIC_AGENT_TOKEN، فهرست IP مجاز CLINIC_AGENT_IPS و سقف درخواست.
"""
import datetime
import hmac
import json
import os
import sqlite3
import threading
import time
from pathlib import Path

import jalali

ROOT = Path(__file__).resolve().parent
DEFS = json.loads((ROOT / "kpi_definitions.json").read_text(encoding="utf-8"))
SAFE_GROUPS = {"source", "service", "owner", "type", "location"}
MIN_GROUP = int(DEFS.get("minGroup", 5))


def _month(value):
    s = str(value or "")[:10]
    try:
        d = datetime.date.fromisoformat(s)
    except ValueError:
        return ""
    y, m, _ = jalali.g2j(d.year, d.month, d.day)
    return f"{y}/{m:02d}"


def _match(rec, where, ctx):
    for k, v in (where or {}).items():
        if k == "hasResult":
            if (rec.get("id") in ctx["results"]) != bool(v):
                return False
        elif k.endswith("!"):
            if rec.get(k[:-1]) == v:
                return False
        elif rec.get(k) != v:
            return False
    return True


def _rows(store, coll):
    with store.lock:
        got = store.db.execute("SELECT id, data FROM records WHERE coll=? AND deleted=0", (coll,)).fetchall()
    for rid, data in got:
        try:
            d = json.loads(data or "null")
        except ValueError:
            continue
        if isinstance(d, dict):
            d.setdefault("id", rid)
            yield d


def build_snapshot(store, path):
    """کپی تجمیعی را از نو می‌سازد (در فایل موقت، بعد جایگزینی اتمی). خروجی: تعداد ردیف."""
    # همان قاعدهٔ مرورگر (demo.hasLeadResult): نتیجهٔ شیت یا ردیف «نتیجهٔ تماس» در سابقهٔ لید
    results = {str(r["id"]) for r in _rows(store, "demo.state.leads")
               if str(r.get("sheetResult") or "").strip() or any(str((h or {}).get("text", "")).startswith("نتیجهٔ تماس") for h in r.get("history") or [] if isinstance(h, dict))}
    ctx, counts = {"results": results}, {}
    for k in DEFS["kpis"]:
        groups = [g for g in k.get("groups", []) if g in SAFE_GROUPS]
        for rec in _rows(store, k["coll"]):
            if not _match(rec, k.get("where"), ctx):
                continue
            month = next((_month(rec.get(f)) for f in k["date"].split("|") if rec.get(f)), "")
            if not month:
                continue
            for g in ["", *groups]:
                key = (month, k["id"], g, str(rec.get(g) or "ثبت نشده")[:60] if g else "")
                counts[key] = counts.get(key, 0) + 1
    path = Path(path)
    tmp = path.with_suffix(".tmp")
    tmp.unlink(missing_ok=True)
    db = sqlite3.connect(tmp)
    with db:
        db.execute("CREATE TABLE metric (month TEXT, kpi TEXT, grp TEXT, val TEXT, n INTEGER)")
        db.execute("CREATE TABLE meta (k TEXT PRIMARY KEY, v TEXT)")
        db.executemany("INSERT INTO metric VALUES (?,?,?,?,?)", [(*key, n) for key, n in counts.items()])
        db.execute("INSERT INTO meta VALUES ('built', ?)", (datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"),))
    db.close()
    os.replace(tmp, path)
    os.chmod(path, 0o600)
    return len(counts)


def metrics(path):
    """شاخص‌های تعریف‌شده، گروه‌های مجاز و ماه‌های موجود."""
    out = {"minGroup": MIN_GROUP, "kpis": [{"id": k["id"], "title": k["title"], "groups": [g for g in k.get("groups", []) if g in SAFE_GROUPS]} for k in DEFS["kpis"]], "months": [], "built": ""}
    if Path(path).exists():
        db = sqlite3.connect(f"file:{path}?mode=ro", uri=True)
        out["months"] = [r[0] for r in db.execute("SELECT DISTINCT month FROM metric ORDER BY month")]
        row = db.execute("SELECT v FROM meta WHERE k='built'").fetchone()
        out["built"] = row[0] if row else ""
        db.close()
    return out


def query(path, kpi, month_from="", month_to="", group=""):
    """شمارش ماهانهٔ یک شاخص، اختیاری به تفکیک یک گروه. گروه زیر حداقل: n=None و hidden=True."""
    ids = {k["id"]: k for k in DEFS["kpis"]}
    if kpi not in ids:
        raise ValueError("شاخص ناشناخته")
    if group and group not in [g for g in ids[kpi].get("groups", []) if g in SAFE_GROUPS]:
        raise ValueError("گروه مجاز نیست")
    for m in (month_from, month_to):
        if m and not (len(m) == 7 and m[4] == "/" and m.replace("/", "").isdigit()):
            raise ValueError("ماه را مثل 1405/09 بفرستید")
    if not Path(path).exists():
        return {"kpi": kpi, "group": group, "rows": [], "built": ""}
    db = sqlite3.connect(f"file:{path}?mode=ro", uri=True)
    sql = "SELECT month, val, n FROM metric WHERE kpi=? AND grp=?"
    args = [kpi, group]
    if month_from:
        sql += " AND month>=?"
        args.append(month_from)
    if month_to:
        sql += " AND month<=?"
        args.append(month_to)
    rows = [{"month": m, **({"group": v} if group else {}), "n": n if n >= MIN_GROUP else None, **({"hidden": True} if n < MIN_GROUP else {})} for m, v, n in db.execute(sql + " ORDER BY month, val", args)]
    built = (db.execute("SELECT v FROM meta WHERE k='built'").fetchone() or [""])[0]
    db.close()
    return {"kpi": kpi, "group": group, "minGroup": MIN_GROUP, "rows": rows, "built": built}


class Gate:
    """توکن جدا، IP مجاز و سقف درخواست (پیش‌فرض ۶۰ در ۱۰ دقیقه برای هر IP). بدون توکن در محیط، لایه خاموش است."""

    def __init__(self, env=os.environ, limit=60, window=600, clock=time.monotonic):
        self.token = env.get("CLINIC_AGENT_TOKEN", "")
        self.ips = {x.strip() for x in env.get("CLINIC_AGENT_IPS", "").split(",") if x.strip()}
        self.limit, self.window, self.clock = limit, window, clock
        self.hits, self.lock = {}, threading.Lock()

    def check(self, ip, header):
        """(کد وضعیت، پیام). ۲۰۰ یعنی مجاز."""
        if not self.token:
            return 404, "لایهٔ ایجنت روشن نیست."
        if self.ips and ip not in self.ips:
            return 403, "این نشانی مجاز نیست."
        given = header[7:] if str(header or "").startswith("Bearer ") else ""
        if not given or not hmac.compare_digest(given.encode(), self.token.encode()):
            return 401, "توکن معتبر نیست."
        now = self.clock()
        with self.lock:
            q = [t for t in self.hits.get(ip, []) if now - t < self.window]
            if len(q) >= self.limit:
                self.hits[ip] = q
                return 429, "تعداد درخواست بیش از حد است."
            q.append(now)
            self.hits[ip] = q
        return 200, ""
