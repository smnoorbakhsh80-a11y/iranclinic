"""ورود فایل‌های مالی از پنل (فقط مدیر، دکتر، مدیر مالی و حسابدار):
- صورتحساب بانکی (xlsx/csv) برای مغایرت‌گیری با دفتر همان حساب در همان بازه.
- حقوق ماه (خروجی تب «ماه <ماه> ۱۴۰۵» شیت حقوق و دستمزد) — ریز هر نفر، به تصمیم مدیر.
- تنخواه (خروجی تب‌های «تنخواه جراحی و کلینیک» / «تنخواه زیبایی»).
فایل خام ذخیره نمی‌شود؛ فقط ردیف‌های تجزیه‌شده در .local/finance-uploads با مجوز ۶۰۰.
هیچ مقداری لاگ نمی‌شود."""
import csv
import datetime
import io
import json
import os
import re
from pathlib import Path

import crm_reports

KINDS = {"bank", "payroll", "petty", "survey"}
DIGITS = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")


class UploadError(ValueError):
    pass


def _norm(v):
    return re.sub(r"\s+", " ", str(v or "").replace("ي", "ی").replace("ك", "ک").replace("‌", " ")).strip()


def _num(v):
    s = _norm(v).translate(DIGITS).replace("٬", "").replace(",", "").replace("،", "")
    neg = s.startswith("(") and s.endswith(")") or s.startswith("-") or s.endswith("-")
    s = re.sub(r"[^\d.]", "", s)
    if not s or s == ".":
        return 0
    try:
        n = float(s)
    except ValueError:
        return 0
    return -n if neg else n


def _date(v):
    """تاریخ شمسی «1405/08/02» یا «14050802» یا سریال اکسل → «1405/08/02»؛ میلادی → همان ISO."""
    s = _norm(v).translate(DIGITS)
    m = re.search(r"(1[34]\d\d)[/\-.](\d{1,2})[/\-.](\d{1,2})", s)
    if m:
        return f"{m.group(1)}/{int(m.group(2)):02d}/{int(m.group(3)):02d}"
    m = re.fullmatch(r"(1[34]\d\d)(\d\d)(\d\d)", s)
    if m:
        return f"{m.group(1)}/{m.group(2)}/{m.group(3)}"
    m = re.search(r"(20\d\d)[/\-.](\d{1,2})[/\-.](\d{1,2})", s)
    if m:
        return f"{m.group(1)}-{int(m.group(2)):02d}-{int(m.group(3)):02d}"
    if re.fullmatch(r"\d{5}(\.\d+)?", s):
        d = datetime.date(1899, 12, 30) + datetime.timedelta(days=int(float(s)))
        return d.isoformat()
    return ""


def _tables(content, filename):
    name = (filename or "").casefold()
    if name.endswith(".csv"):
        text = content.decode("utf-8-sig", errors="replace")
        return {"csv": [row for row in csv.reader(io.StringIO(text))]}
    if name.endswith(".xlsx"):
        try:
            tabs, visible = crm_reports._read_workbook(content)
        except crm_reports.CrmInputError as exc:
            raise UploadError(str(exc)) from exc
        return {k: v for k, v in tabs.items() if k in visible} or tabs
    raise UploadError("فقط فایل xlsx یا csv.")


def _find_header(rows, must, limit=30):
    for i, row in enumerate(rows[:limit]):
        cells = [_norm(c) for c in row]
        if all(any(m in c for c in cells) for m in must):
            return i, cells
    return None, None


def _col(cells, *names):
    names = [_norm(n) for n in names]
    for n in names:
        for i, c in enumerate(cells):
            if c == n:
                return i
    for n in names:
        for i, c in enumerate(cells):
            if n in c:
                return i
    return None


def parse_bank(tables):
    out = []
    for tab, rows in tables.items():
        i, cells = _find_header(rows, ["تاریخ"])
        if i is None:
            continue
        cd = _col(cells, "تاریخ", "تاریخ تراکنش")
        cin = _col(cells, "واریز", "بستانکار", "مبلغ واریز", "مبلغ بستانکار")
        cout = _col(cells, "برداشت", "بدهکار", "مبلغ برداشت", "مبلغ بدهکار")
        camt = _col(cells, "مبلغ", "مبلغ تراکنش") if cin is None and cout is None else None
        cdesc = _col(cells, "شرح", "توضیحات", "شرح تراکنش", "عنوان")
        cref = _col(cells, "شماره پیگیری", "پیگیری", "سند", "شماره سند", "مرجع")
        cbal = _col(cells, "مانده", "موجودی")
        if cin is None and cout is None and camt is None:
            continue
        for r in rows[i + 1:]:
            g = lambda c: r[c] if c is not None and c < len(r) else ""
            date = _date(g(cd))
            if not date:
                continue
            if camt is not None:
                a = _num(g(camt))
                ain, aout = (a, 0) if a > 0 else (0, -a)
            else:
                ain, aout = abs(_num(g(cin))), abs(_num(g(cout)))
            if not ain and not aout:
                continue
            out.append({"date": date, "in": ain, "out": aout, "desc": _norm(g(cdesc))[:200], "ref": _norm(g(cref))[:60], "balance": _num(g(cbal)) if cbal is not None else None})
        if out:
            break
    if not out:
        raise UploadError("ستون‌های تاریخ و مبلغ (واریز/برداشت یا بدهکار/بستانکار) در فایل پیدا نشد.")
    return out


PAYROLL_FIELDS = ["حقوق پایه", "مبلغ ساعت / تعداد", "پورسانت کال سنتر", "مبلغ پودر", "مبلغ ارجاع جراحی", "ارجاع زیبایی (مبلغ دستی)", "پرکیس", "پورسانت زیبایی", "۱۲٪ واریزی شرکا", "سایر / پاداش (دستی)", "جمع حقوق و مزایا", "کسری (دستی)", "قسط وام", "کسر بدهی خدمات زیبایی (خودکار)", "علی‌الحساب (دستی)", "علی‌الحساب خودکار (از واریزی‌ها)", "قابل واریز"]


def parse_payroll(tables):
    """ساختار تب «ماه <ماه> ۱۴۰۵» شیت حقوق و دستمزد: جدول افراد تا «جمع کل»، بخش «سایر پرداخت‌های ثابت» و جدول «پرکیس کادر اتاق عمل».
    ستون بی‌عنوانِ بعد از کسورات = «خالص پس از کسورات». مبالغ شیت تومان است و ریال ذخیره می‌شود (×۱۰)."""
    for tab, rows in tables.items():
        i, cells = _find_header(rows, ["نام", "قابل واریز"])
        if i is None:
            continue
        cells = [c if c else ("خالص پس از کسورات" if 0 < k < len(cells) and "کسر" in cells[k - 1] else "") for k, c in enumerate(cells)]
        columns = [c for c in cells if c and c not in {"ردیف", "واحد", "نام", "قاعده حقوق", "توضیحات"}]
        idx = {c: k for k, c in enumerate(cells) if c}
        money = lambda c: not re.search(r"ساعت|تعداد", c)
        people, fixed, total, section = [], [], None, "people"
        for r in rows[i + 1:]:
            g = lambda c: r[idx[c]] if c in idx and idx[c] < len(r) else ""
            unit, name = _norm(g("واحد")), _norm(g("نام"))
            first = _norm(r[0]) if r else ""
            if "پرکیس کادر" in first:
                break
            if "سایر پرداخت" in first:
                section = "fixed"; continue
            if "جمع کل" in unit:
                if section == "people":
                    total = {c: _num(g(c)) * (10 if money(c) else 1) for c in columns}
                continue
            if not name:
                continue
            values = {c: _num(g(c)) * (10 if money(c) else 1) for c in columns}
            rec = {"name": name, "unit": unit, "rule": _norm(g("قاعده حقوق"))[:300], "note": _norm(g("توضیحات"))[:300], "values": values}
            (people if section == "people" else fixed).append(rec)
        per_case = []
        j, pc = _find_header(rows, ["فی (تومان)", "تعداد نهایی"], limit=len(rows))
        if j is not None:
            k = {c: n for n, c in enumerate(pc) if c}
            for r in rows[j + 1:]:
                g = lambda c: r[k[c]] if c in k and k[c] < len(r) else ""
                if not _norm(g("نام")):
                    break
                per_case.append({"name": _norm(g("نام")), "role": _norm(g("سمت")), "unit": _norm(g("واحد")), "rate": _num(g("فی (تومان)")) * 10, "auto": _num(g("تعداد خودکار (حضور)")), "manual": _num(g("تعداد دستی (جایگزین)")), "count": _num(g("تعداد نهایی")), "amount": _num(g("مبلغ (تومان)")) * 10, "note": _norm(g("توضیح"))[:200]})
        if people:
            return {"tab": tab, "columns": columns, "people": people, "fixed": fixed, "total": total, "perCase": per_case}
    raise UploadError("ستون‌های «نام» و «قابل واریز» پیدا نشد؛ تب «ماه … ۱۴۰۵» شیت حقوق را خروجی بگیرید.")


def parse_petty(tables):
    out = []
    for tab, rows in tables.items():
        i, cells = _find_header(rows, ["نوع ردیف", "مبلغ هزینه"])
        if i is None:
            continue
        c = lambda *n: _col(cells, *n)
        cd, ck, cdesc, ctype, ccenter, cparty, cinv, camt, ccharge, cnote, cstatus = c("تاریخ"), c("نوع ردیف"), c("شرح پرداخت"), c("نوع هزینه"), c("مرکز هزینه"), c("طرف حساب"), c("شماره فاکتور"), c("مبلغ هزینه"), c("مبلغ شارژ"), c("توضیحات تنخواه‌دار"), c("وضعیت بررسی")
        holder = ""
        for r in rows[:i]:
            for cell in r:
                m = re.search(r"تنخواه\s?دار\s*:\s*(.+)", _norm(cell))
                if m:
                    holder = m.group(1).strip()
        box = "petty-beauty" if "زیبایی" in tab else "petty-clinic"
        for r in rows[i + 1:]:
            g = lambda x: r[x] if x is not None and x < len(r) else ""
            date = _date(g(cd))
            amount, charge = _num(g(camt)), _num(g(ccharge))
            if not date or (not amount and not charge):
                continue
            kind = _norm(g(ck))
            out.append({"box": box, "tab": tab, "holder": holder, "date": date, "rowKind": kind, "desc": _norm(g(cdesc))[:200], "costType": _norm(g(ctype)), "center": _norm(g(ccenter)), "party": _norm(g(cparty))[:80], "invoice": _norm(g(cinv))[:40], "amount": amount, "charge": charge, "note": _norm(g(cnote))[:200], "status": _norm(g(cstatus))})
    if not out:
        raise UploadError("ستون‌های «نوع ردیف» و «مبلغ هزینه / برگشت» پیدا نشد؛ تب تنخواه را خروجی بگیرید.")
    return out


def parse_survey(tables):
    """خروجی پرس‌لاین (xlsx/csv): ستون‌های امتیاز ۰ تا ۱۰ (توصیه/رضایت/NPS/نمره) و تاریخ؛ فقط عدد ذخیره می‌شود، نه متن پاسخ یا نام."""
    for tab, rows in tables.items():
        for i, row in enumerate(rows[:5]):
            cells = [_norm(c) for c in row]
            score_cols = [k for k, c in enumerate(cells) if re.search(r"توصیه|رضایت|nps|امتیاز|نمره|چقدر", c, re.I)]
            if not score_cols:
                continue
            date_col = next((k for k, c in enumerate(cells) if re.search(r"تاریخ|زمان|date|time", c, re.I)), None)
            out = []
            for r in rows[i + 1:]:
                vals = []
                for k in score_cols:
                    v = _num(r[k] if k < len(r) else "")
                    if 0 <= v <= 10 and str(r[k] if k < len(r) else "").strip() != "":
                        vals.append(v)
                if not vals:
                    continue
                out.append({"date": _date(r[date_col]) if date_col is not None and date_col < len(r) else "", "scores": vals})
            if out:
                return {"questions": [cells[k][:120] for k in score_cols], "answers": out}
    raise UploadError("ستون امتیاز (۰ تا ۱۰) در فایل پرس‌لاین پیدا نشد.")


def store(root, kind, filename, content, meta):
    if kind not in KINDS:
        raise UploadError("نوع فایل معتبر نیست.")
    tables = _tables(content, filename)
    parsed = {"bank": parse_bank, "payroll": parse_payroll, "petty": parse_petty, "survey": parse_survey}[kind](tables)
    folder = Path(root) / "finance-uploads"
    folder.mkdir(parents=True, exist_ok=True)
    os.chmod(folder, 0o700)
    stamp = datetime.datetime.now().strftime("%Y%m%d-%H%M%S")
    key = re.sub(r"[^\w\-]", "", str(meta.get("key") or ""))[:40]
    record = {"kind": kind, "uploadedAt": stamp, "file": Path(filename).name[:80], "meta": {k: str(v)[:80] for k, v in meta.items()}, "data": parsed}
    path = folder / f"{kind}-{key + '-' if key else ''}{stamp}.json"
    path.write_text(json.dumps(record, ensure_ascii=False), encoding="utf-8")
    os.chmod(path, 0o600)
    count = len(parsed["people"]) if kind == "payroll" else len(parsed["answers"]) if kind == "survey" else len(parsed)
    return {"kind": kind, "rows": count, "id": path.stem}


def load(root, kind):
    folder = Path(root) / "finance-uploads"
    if not folder.exists():
        return []
    items = []
    for p in sorted(folder.glob(f"{kind}-*.json"))[-40:]:
        try:
            r = json.loads(p.read_text(encoding="utf-8"))
            r["id"] = p.stem
            items.append(r)
        except (OSError, json.JSONDecodeError):
            continue
    return items
