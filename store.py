"""ذخیرهٔ دائمی ثبت‌های پنل (SQLite، کتابخانهٔ استاندارد پایتون).

مدل: دادهٔ پایه (ورود آبان و شیت‌ها) در هر بار ورود یکسان ساخته می‌شود؛ این‌جا فقط «تغییرات روی آن» نگه داشته می‌شود:
هر رکورد = (مجموعه، شناسه) با نسخهٔ سراسری. مرورگرها تغییرشان را می‌فرستند و تغییر بقیه را از نسخهٔ آخرشان به بعد می‌گیرند.
آخرین ثبت هر رکورد معتبر است. فایل در $CLINIC_PORTAL_DATA/store.sqlite3 با مجوز ۶۰۰، بیرون از پوشهٔ کد.
"""
import datetime
import json
import os
import re
import sqlite3
import threading
from pathlib import Path

COLLECTION = re.compile(r"^[A-Za-z0-9_.:\-]{1,80}$")
MAX_RECORD = 512 * 1024
MAX_BATCH = 2000


class StoreError(ValueError):
    pass


def _changed_fields(before, after):
    """نام کلیدهای سطح اول که عوض شده‌اند (بدون مقدار)."""
    if not isinstance(before, dict) or not isinstance(after, dict):
        return [] if after is None else ["*"]
    return sorted(k for k in set(before) | set(after) if before.get(k) != after.get(k))[:60]


class Store:
    def __init__(self, folder=None):
        self.folder = Path(folder or os.environ.get("CLINIC_PORTAL_DATA") or Path.home() / ".clinic-portal")
        self.folder.mkdir(parents=True, exist_ok=True)
        os.chmod(self.folder, 0o700)
        self.path = self.folder / "store.sqlite3"
        self.lock = threading.Lock()
        self.db = sqlite3.connect(str(self.path), check_same_thread=False)
        os.chmod(self.path, 0o600)
        self.db.execute("PRAGMA journal_mode=WAL")
        self.db.execute("CREATE TABLE IF NOT EXISTS records (coll TEXT NOT NULL, id TEXT NOT NULL, data TEXT, deleted INTEGER NOT NULL DEFAULT 0, version INTEGER NOT NULL, user TEXT, at TEXT, PRIMARY KEY (coll, id))")
        self.db.execute("CREATE INDEX IF NOT EXISTS records_version ON records(version)")
        self.db.execute("CREATE TABLE IF NOT EXISTS sent (key TEXT PRIMARY KEY, at TEXT)")
        # تاریخچهٔ افزایشی: هر نسخهٔ ثبت‌شده با کاربر، زمان و فقط نام فیلدهای عوض‌شده (نه مقدار؛ دادهٔ بیمار تکرار نمی‌شود).
        self.db.execute("CREATE TABLE IF NOT EXISTS record_history (coll TEXT NOT NULL, id TEXT NOT NULL, version INTEGER NOT NULL, user TEXT, at TEXT, deleted INTEGER NOT NULL DEFAULT 0, fields TEXT, PRIMARY KEY (coll, id, version))")
        self.db.commit()

    def _version(self):
        # فقط وقتی قفل از قبل گرفته شده (درون ثبت).
        return self.db.execute("SELECT COALESCE(MAX(version), 0) FROM records").fetchone()[0]

    def version(self):
        with self.lock:
            return self._version()

    def push(self, user, changes):
        return self.push_checked(user, changes)["version"]

    def _conflicting_operation(self, record_id, data, prior):
        if not isinstance(data, dict) or data.get("status") not in ("planned", "completed") or not data.get("caseId"):
            return False
        if data.get("importedHistorical") or (not prior and (data.get("imported") or data.get("sourceRefs"))):
            return False
        before = json.loads(prior) if prior else {}
        if not isinstance(before, dict):
            before = {}
        if (before.get("status"), before.get("date"), before.get("caseId")) == (data.get("status"), data.get("date"), data.get("caseId")):
            return False
        case_id = data["caseId"]
        result = self.db.execute(
            """SELECT 1 FROM records AS op
               WHERE op.coll='demo.state.surgeries' AND op.id<>? AND op.deleted=0
               AND json_extract(op.data,'$.status') IN ('planned','completed')
               AND (json_extract(op.data,'$.caseId')=? OR EXISTS (
                    SELECT 1 FROM records AS a JOIN records AS b
                    ON json_extract(a.data,'$.personId')=json_extract(b.data,'$.personId')
                    WHERE a.coll='demo.state.cases' AND b.coll=a.coll AND a.id=?
                    AND b.id=json_extract(op.data,'$.caseId') AND a.deleted=0 AND b.deleted=0
                    AND json_extract(a.data,'$.service')='surgery' AND json_extract(b.data,'$.service')='surgery'
               )) LIMIT 1""",
            (record_id, case_id, case_id),
        ).fetchone()
        return result is not None

    def push_checked(self, user, changes, *, atomic=False, lead_owner=None, baseline_owners=None):
        """ثبت تغییرها. اگر تغییری «bv» (نسخهٔ پایه‌ای که کاربر دیده) داشته باشد و همکار دیگری بعد از آن همین رکورد را عوض کرده باشد،
        آن تغییر ثبت نمی‌شود و در «conflicts» با دادهٔ تازهٔ سرور برمی‌گردد تا مرورگر فیلدبه‌فیلد ادغام کند (هیچ ثبتی بی‌صدا پاک نمی‌شود)."""
        if not isinstance(changes, list) or len(changes) > MAX_BATCH:
            raise StoreError("تغییرات معتبر نیست.")
        now = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds")
        applied, conflicts, denied = [], [], []
        with self.lock, self.db:
            v = self._version()
            if atomic:
                for ch in changes:
                    coll, rid = ch["c"], ch["id"]
                    row = self.db.execute("SELECT version FROM records WHERE coll=? AND id=?", (coll, rid)).fetchone()
                    if (row[0] if row else 0) != ch.get("bv"):
                        return {"version": v, "applied": [], "conflicts": [], "stale": True}
            for ch in changes:
                if not isinstance(ch, dict):
                    raise StoreError("تغییر معتبر نیست.")
                coll, rid = str(ch.get("c", "")), str(ch.get("id", ""))
                if not COLLECTION.fullmatch(coll) or not rid or len(rid) > 400:
                    raise StoreError("نام مجموعه یا شناسه معتبر نیست.")
                deleted = bool(ch.get("del"))
                data = None if deleted else json.dumps(ch.get("d"), ensure_ascii=False, separators=(",", ":"))
                if data is not None and len(data) > MAX_RECORD:
                    raise StoreError("یک رکورد از حد مجاز بزرگ‌تر است.")
                row = self.db.execute("SELECT version, data, deleted, user FROM records WHERE coll=? AND id=?", (coll, rid)).fetchone()
                if lead_owner is not None and coll == "demo.state.leads":
                    before = json.loads(row[1]) if row and row[1] else None
                    previous = before.get("owner") if isinstance(before, dict) else (baseline_owners or {}).get(rid)
                    after = ch.get("d")
                    if (rid == "__all__" or (previous and previous != lead_owner)
                            or (not deleted and (not isinstance(after, dict) or after.get("owner") != lead_owner))):
                        denied.append({"c": coll, "id": rid, "why": "لید به شما تخصیص ندارد."})
                        continue
                if "bv" in ch:
                    try:
                        base = int(ch.get("bv") or 0)
                    except (TypeError, ValueError):
                        base = 0
                    if row and row[0] > base and row[3] != user:
                        conflicts.append({"c": coll, "id": rid, "v": row[0], "u": row[3], **({"del": True} if row[2] else {"d": json.loads(row[1])})})
                        continue
                if coll == "demo.state.surgeries" and not deleted and self._conflicting_operation(rid, ch.get("d"), row[1] if row and not row[2] else None):
                    denied.append({"c": coll, "id": rid, "why": "برای همین بیمار رزرو باز یا عمل تأییدشده وجود دارد. پرونده را تطبیق دهید."})
                    continue
                v += 1
                self.db.execute("INSERT INTO record_history (coll, id, version, user, at, deleted, fields) VALUES (?,?,?,?,?,?,?)", (coll, rid, v, user, now, int(deleted), json.dumps(_changed_fields(json.loads(row[1]) if row and row[1] else None, ch.get("d")), ensure_ascii=False)))
                self.db.execute("INSERT INTO records (coll, id, data, deleted, version, user, at) VALUES (?,?,?,?,?,?,?) ON CONFLICT(coll, id) DO UPDATE SET data=excluded.data, deleted=excluded.deleted, version=excluded.version, user=excluded.user, at=excluded.at", (coll, rid, data, int(deleted), v, user, now))
                applied.append({"c": coll, "id": rid, "v": v})
            self.db.commit()
            return {"version": v, "applied": applied, "conflicts": conflicts, "denied": denied}

    def lead_owners(self):
        with self.lock:
            rows = self.db.execute("SELECT id, json_extract(data, '$.owner') FROM records WHERE coll='demo.state.leads'").fetchall()
        return dict(rows)

    def history(self, coll, rid, limit=50):
        """نسخه‌های یک رکورد، تازه‌ترین اول: کاربر، زمان، حذف، و نام فیلدهای عوض‌شده."""
        with self.lock:
            rows = self.db.execute("SELECT version, user, at, deleted, fields FROM record_history WHERE coll=? AND id=? ORDER BY version DESC LIMIT ?", (str(coll), str(rid), int(limit))).fetchall()
        return [{"v": v, "u": u, "at": at, **({"del": True} if d else {}), "fields": json.loads(f or "[]")} for v, u, at, d, f in rows]

    def pull(self, since, allowed, limit=25000):
        # ورود اول همهٔ ثبت‌ها را در یک بار می‌گیرد (هر صفحهٔ اضافه یک رفت‌وبرگشت کند به سرور بود).
        # اتصال مشترک است؛ بدون قفل، خواندن می‌تواند ثبت نیمه‌تمام همکار را ببیند.
        with self.lock:
            rows = self.db.execute("SELECT coll, id, data, deleted, version, user FROM records WHERE version > ? ORDER BY version LIMIT ?", (int(since), int(limit))).fetchall()
        out, top = [], int(since)
        for coll, rid, data, deleted, version, user in rows:
            top = version
            if not allowed(coll):
                continue
            out.append({"c": coll, "id": rid, "v": version, "u": user, **({"del": True} if deleted else {"d": json.loads(data)})})
        return {"version": top, "changes": out, "more": len(rows) == limit}

    def pull_json(self, since, allowed, limit=25000):
        """همان خروجی pull به‌صورت بایت JSON، بی‌آنکه دادهٔ هر رکورد باز و دوباره ساخته شود (رکوردها از قبل JSON ذخیره شده‌اند).
        در ورود هم‌زمان چند همکار، این کار هزینهٔ هر صفحه را چند برابر کم می‌کند."""
        with self.lock:
            rows = self.db.execute("SELECT coll, id, data, deleted, version, user FROM records WHERE version > ? ORDER BY version LIMIT ?", (int(since), int(limit))).fetchall()
        parts, top, dump = [], int(since), json.dumps
        for coll, rid, data, deleted, version, user in rows:
            top = version
            if not allowed(coll):
                continue
            head = '{"c":%s,"id":%s,"v":%d,"u":%s' % (dump(coll, ensure_ascii=False), dump(rid, ensure_ascii=False), version, dump(user, ensure_ascii=False))
            parts.append(head + (',"del":true}' if deleted else ',"d":' + (data if data is not None else "null") + "}"))
        return ('{"version":%d,"changes":[%s],"more":%s}' % (top, ",".join(parts), "true" if len(rows) == limit else "false")).encode("utf-8")

    def get(self, coll, rid):
        """دادهٔ فعلی یک رکورد (برای سنجیدن فقط فیلدهای تازه‌واردشده)، یا None."""
        with self.lock:
            row = self.db.execute("SELECT data FROM records WHERE coll=? AND id=? AND deleted=0", (coll, rid)).fetchone()
        try:
            return json.loads(row[0]) if row and row[0] else None
        except ValueError:
            return None

    def exists(self, coll, rid):
        with self.lock:
            return self.db.execute("SELECT 1 FROM records WHERE coll=? AND id=? AND deleted=0", (coll, rid)).fetchone() is not None

    def mark_sent(self, key):
        """پیامک یا پیام بیرونی با همان شناسه فقط یک بار فرستاده می‌شود، حتی اگر دو مرورگر هم‌زمان بخواهند."""
        with self.lock:
            try:
                self.db.execute("INSERT INTO sent (key, at) VALUES (?, ?)", (str(key)[:300], datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds")))
                self.db.commit()
                return True
            except sqlite3.IntegrityError:
                return False

    def person_for_phone(self, phone, norm):
        """شناسهٔ فردی در demo.people که این موبایل (اول یا دوم) را دارد؛ نقشه با هر تغییر افراد تازه می‌شود."""
        with self.lock:
            top = self.db.execute("SELECT COALESCE(MAX(version), 0) FROM records WHERE coll='demo.people'").fetchone()[0]
            cache = getattr(self, "_phones", None)
            if not cache or cache[0] != top:
                index = {}
                for rid, data in self.db.execute("SELECT id, data FROM records WHERE coll='demo.people' AND deleted=0"):
                    try:
                        d = json.loads(data or "{}")
                    except ValueError:
                        continue
                    for key in ("phone", "phone2"):
                        n = norm(d.get(key) if isinstance(d, dict) else "")
                        if n:
                            index.setdefault(n, rid)
                cache = self._phones = (top, index)
        return cache[1].get(norm(phone))

    def count_sent(self, prefix):
        """شمار ارسال‌های ثبت‌شده با این پیشوند (مثلاً سقف روزانهٔ پیامک دستی هر کاربر)."""
        with self.lock:
            return self.db.execute("SELECT COUNT(*) FROM sent WHERE key LIKE ? ESCAPE '\\'", (str(prefix).replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%",)).fetchone()[0]

    def unmark_sent(self, key):
        """ارسال ناموفق: علامت برداشته می‌شود تا دفعهٔ بعد دوباره امتحان شود."""
        with self.lock:
            self.db.execute("DELETE FROM sent WHERE key=?", (str(key)[:300],))
            self.db.commit()

    def stats(self):
        n, d = self.db.execute("SELECT COUNT(*), SUM(deleted) FROM records").fetchone()
        return {"records": n or 0, "deleted": d or 0, "version": self.version()}
