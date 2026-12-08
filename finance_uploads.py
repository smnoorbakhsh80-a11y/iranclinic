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
import shutil
import subprocess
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


def _pdf_tables(content):
    """Text-layer PDF only. Never infer the sign or columns of an unrecognized statement."""
    command = shutil.which("pdftotext")
    if not command:
        raise UploadError("برای خواندن PDF، ابزار Poppler (pdftotext) باید روی سرور نصب باشد. فعلاً از XLSX یا CSV استفاده کنید.")
    if not content.startswith(b"%PDF-"):
        raise UploadError("فایل انتخاب‌شده PDF معتبر نیست.")
    try:
        result = subprocess.run([command, "-layout", "-enc", "UTF-8", "-", "-"], input=content, capture_output=True, timeout=12, check=True)
    except (subprocess.SubprocessError, OSError) as exc:
        raise UploadError("متن PDF بانکی خوانده نشد؛ خروجی اکسل بانک را بارگذاری کنید.") from exc
    layout = result.stdout.decode("utf-8").replace("\u200e", "").replace("\u200f", "").replace("\u202b", "").replace("\u202c", "")
    pages = {}
    heading = None
    for i, page in enumerate(layout.split("\f")):
        rows = []
        for line in page.splitlines():
            if not line.strip():
                continue
            spans = list(re.finditer(r"\S(?:[^\n]*?\S)?(?=\s{2,}|\s*$)", line))
            labels = [_norm(m.group()) for m in spans]
            if any(c in {"تاریخ", "تاریخ تراکنش", "تاریخ سند", "date"} for c in labels) and any(re.search(r"واریز|برداشت|بستانکار|بدهکار|deposit|withdrawal|amount", c, re.I) for c in labels):
                heading = labels, [(m.start() + m.end()) / 2 for m in spans]
                rows.append(labels)
                continue
            if heading and any(_date(m.group()) for m in spans):
                labels, centers = heading
                if not rows:
                    rows.append(labels)
                cells = [[] for _ in labels]
                for token in spans:
                    center = (token.start() + token.end()) / 2
                    col = min(range(len(centers)), key=lambda k: abs(centers[k] - center))
                    cells[col].append(token.group())
                rows.append([" ".join(cell) for cell in cells])
        if rows:
            pages[f"PDF {i + 1}"] = rows
    if not layout.strip():
        raise UploadError("PDF لایهٔ متن ندارد. برای گزارش اسکن‌شده، خروجی اکسل یا CSV بانک را بارگذاری کنید.")
    if not pages:
        raise UploadError("جدول تاریخ و مبلغ در PDF قابل تشخیص نیست. خروجی اکسل یا CSV بانک را بارگذاری کنید.")
    return pages


def _tables(content, filename, kind=None):
    name = (filename or "").casefold()
    if name.endswith(".csv"):
        text = content.decode("utf-8-sig", errors="replace")
        try:
            dialect = csv.Sniffer().sniff(text[:4096], delimiters=",;\t")
        except csv.Error:
            dialect = "excel"
        return {"csv": list(csv.reader(io.StringIO(text), dialect))}
    if name.endswith(".xlsx"):
        try:
            tabs, visible = crm_reports._read_workbook(content)
        except crm_reports.CrmInputError as exc:
            raise UploadError(str(exc)) from exc
        return {k: v for k, v in tabs.items() if k in visible} or tabs
    if kind == "bank" and name.endswith(".pdf"):
        return _pdf_tables(content)
    raise UploadError("فرمت فایل پشتیبانی نمی‌شود. از XLSX، CSV یا برای بانک PDF متنی استفاده کنید.")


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
        for i, row in enumerate(rows[:40]):
            cells = [_norm(c) for c in row]
            cd = next((k for k, c in enumerate(cells) if c in {"تاریخ", "تاریخ تراکنش", "تاریخ سند", "date"}), None)
            cin = _col(cells, "واریز (ریال)", "واریز", "بستانکار", "مبلغ واریز", "مبلغ بستانکار", "deposit")
            cout = _col(cells, "برداشت (ریال)", "برداشت", "بدهکار", "مبلغ برداشت", "مبلغ بدهکار", "withdrawal")
            camt = next((k for k, c in enumerate(cells) if c in {"مبلغ", "مبلغ تراکنش", "مبلغ (ریال)", "amount"}), None) if cin is None and cout is None else None
            if cd is not None and (cin is not None or cout is not None or camt is not None):
                break
        else:
            continue
        cdesc = _col(cells, "شرح", "توضیحات", "شرح تراکنش", "عنوان")
        cref = _col(cells, "شماره پیگیری", "پیگیری", "سند", "شماره سند", "مرجع")
        cbal = _col(cells, "مانده", "موجودی")
        if cin is None and cout is None and camt is None:
            continue
        for r in rows[i + 1:]:
            if tab.startswith("PDF ") and len(r) != len(cells):
                continue  # Flattened PDF row with missing cells cannot be mapped safely.
            g = lambda c: r[c] if c is not None and c < len(r) else ""
            date = _date(g(cd))
            if not date:
                continue
            if tab.startswith("PDF ") and any(
                not re.fullmatch(r"[+-]?[\d,٬.() -]*", _norm(g(c)).translate(DIGITS))
                for c in [cin, cout, camt, cbal] if c is not None
            ):
                continue
            if camt is not None:
                a = _num(g(camt))
                ain, aout = (a, 0) if a > 0 else (0, -a)
            else:
                ain, aout = abs(_num(g(cin))), abs(_num(g(cout)))
            if not ain and not aout:
                continue
            out.append({"date": date, "in": ain, "out": aout, "desc": _norm(g(cdesc))[:200], "ref": _norm(g(cref))[:60], "balance": _num(g(cbal)) if cbal is not None and _norm(g(cbal)) else None})
        if out and not tab.startswith("PDF "):
            break
    if not out:
        raise UploadError("ستون‌های تاریخ و مبلغ (واریز/برداشت یا بدهکار/بستانکار) در فایل پیدا نشد.")
    return out


PAYROLL_FIELDS = ["حقوق پایه", "مبلغ ساعت / تعداد", "پورسانت کال سنتر", "مبلغ پودر", "مبلغ ارجاع جراحی", "ارجاع زیبایی (مبلغ دستی)", "پرکیس", "پورسانت زیبایی", "۱۲٪ واریزی شرکا", "سایر / پاداش (دستی)", "جمع حقوق و مزایا", "کسری (دستی)", "قسط وام", "کسر بدهی خدمات زیبایی (خودکار)", "علی‌الحساب (دستی)", "علی‌الحساب خودکار (از واریزی‌ها)", "قابل واریز"]


def parse_payroll(tables, month=""):
    """ساختار تب «ماه <ماه> ۱۴۰۵» شیت حقوق و دستمزد: جدول افراد تا «جمع کل»، بخش «سایر پرداخت‌های ثابت» و جدول «پرکیس کادر اتاق عمل».
    ستون بی‌عنوانِ بعد از کسورات = «خالص پس از کسورات». مبالغ شیت تومان است و ریال ذخیره می‌شود (×۱۰)."""
    headings = "فروردین اردیبهشت خرداد تیر مرداد شهریور مهر آبان آذر دی بهمن اسفند".split()
    month_tabs = {}
    for tab in tables:
        match = re.fullmatch(r"ماه\s+(\S+)\s+(1[34]\d{2})", _norm(tab).translate(DIGITS))
        if match and match[1] in headings:
            month_tabs[f"{match[2]}/{headings.index(match[1]) + 1:02d}"] = tab
    requested = re.fullmatch(r"(1[34]\d{2})[/.-](0?[1-9]|1[0-2])", _norm(month).translate(DIGITS))
    if month_tabs and requested:
        period = f"{requested[1]}/{int(requested[2]):02d}"
        if period not in month_tabs:
            raise UploadError("تب ماه انتخاب‌شده در فایل حقوق پیدا نشد.")
        tab = month_tabs[period]
        tables = {tab: tables[tab]}
    elif len(month_tabs) > 1:
        raise UploadError("این فایل چند ماه حقوق دارد. ماه را به شکل ۱۴۰۵/۰۸ وارد کنید.")
    elif month_tabs:
        tab = next(iter(month_tabs.values()))
        tables = {tab: tables[tab]}
    for tab, rows in tables.items():
        i, cells = _find_header(rows, ["نام", "قابل واریز"])
        if i is None:
            continue
        cells = [c if c else ("خالص پس از کسورات" if 0 < k < len(cells) and "کسر" in cells[k - 1] else "") for k, c in enumerate(cells)]
        columns = [c for c in cells if c and c not in {"ردیف", "واحد", "نام", "قاعده حقوق", "توضیحات"}]
        idx = {c: k for k, c in enumerate(cells) if c}
        money = lambda c: "مبلغ" in c or not re.search(r"ساعت|تعداد|درصد", c)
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
            rule = _norm(g("قاعده حقوق"))[:300]
            rec = {"name": name, "unit": unit, "rule": rule, "note": _norm(g("توضیحات"))[:300], "values": values}
            # Import only an explicit powder percentage; never infer it from total payroll.
            explicit = _norm(g("درصد پورسانت پودر"))
            pct = re.search(r"پودر[^،؛+]{0,20}?(\d+(?:[.٫]\d+)?)\s*[%٪]|(\d+(?:[.٫]\d+)?)\s*[%٪]\s*(?:از\s*)?(?:فروش\s*)?پودر", rule.translate(DIGITS))
            if explicit or pct:
                value = _num((explicit or (pct.group(1) or pct.group(2))).replace("٫", "."))
                if 0 <= value <= 100:
                    rec["powderPct"] = value
            if "پودر" in rule and "تعداد پودر" in idx and "مبلغ پودر" in idx:
                count = _num(g("تعداد پودر"))
                value = _num(g("مبلغ پودر"))
                if count > 0 and value > 0:
                    dual = re.search(r"پودر\s*\(\s*(\d+)\s*خودش\s*/\s*(\d+)\s*دیگران", rule.translate(DIGITS))
                    if dual:
                        # The month sheet records amount in toman. Its compact notes may use thousands.
                        low, high = sorted(map(int, dual.groups()))
                        scale = next((k for k in (1, 1000) if low * k <= value / count <= high * k), None)
                        if scale:
                            rec["powderOwnRate"] = int(dual.group(1)) * scale * 10
                            rec["powderOtherRate"] = int(dual.group(2)) * scale * 10
                    elif not pct and not explicit and not re.search(r"دیگران|ترکیبی|درصد", rule) and value % count == 0:
                        rec["powderOwnRate"] = int(value / count) * 10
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
    has_header = False
    for tab, rows in tables.items():
        i, cells = _find_header(rows, ["نوع ردیف", "مبلغ هزینه"])
        split_expense, split_topup = False, False
        if i is None:
            i, cells = _find_header(rows, ["تاریخ", "شرح پرداخت", "نوع هزینه", "مبلغ"])
            split_expense = i is not None
        if i is None:
            i, cells = _find_header(rows, ["تاریخ", "تنخواه", "منبع واریز", "مبلغ"])
            split_topup = i is not None
        if i is None:
            i, cells = _find_header(rows, ["تاریخ", "شرح", "نوع هزینه", "مبلغ", "مانده"])
            split_expense = i is not None
        if i is None:
            continue
        has_header = True
        c = lambda *n: _col(cells, *n)
        cd, ck, cdesc, ctype, ccenter, cparty, cinv, camt, ccharge, cnote, cstatus = c("تاریخ"), c("نوع ردیف"), c("شرح پرداخت", "شرح / منبع واریز", "شرح"), c("نوع هزینه"), c("مرکز هزینه"), c("طرف حساب"), c("شماره فاکتور / رسید", "شماره فاکتور", "شماره سند / پیگیری"), c("مبلغ هزینه"), c("مبلغ شارژ"), c("توضیحات تنخواه‌دار", "توضیحات"), c("وضعیت بررسی")
        # سربرگ تب: «تنخواه‌گردان: | نام» و «واحد پول: | تومان» در خانهٔ کناری (یا همان خانه بعد از دونقطه).
        holder, toman = "", False
        for r in rows[:i]:
            cells_ = [_norm(x) for x in r]
            for j, cell in enumerate(cells_):
                label = re.match(r"(تنخواه\s?(?:دار|گردان))\s*:\s*(.*)", cell)
                if label:
                    holder = label.group(2).strip() or (cells_[j + 1] if j + 1 < len(cells_) else "")
                if re.match(r"واحد\s?پول\s*:", cell):
                    unit = cell.split(":", 1)[1].strip() or (cells_[j + 1] if j + 1 < len(cells_) else "")
                    toman = "تومان" in unit
        for r in rows[i + 1:]:
            g = lambda x: r[x] if x is not None and x < len(r) else ""
            date = _date(g(cd))
            amount, charge = _num(g(camt)), _num(g(ccharge))
            target = _norm(g(c("تنخواه"))) if split_topup else tab
            if split_topup and not re.search(r"زیبایی|کلینیک|جراحی", target):
                continue
            kind = _norm(g(ck))
            if split_expense:
                amount = _num(g(c("مبلغ")))
                kind = "برگشت" if amount < 0 else "هزینه"
            if split_topup:
                charge = _num(g(c("مبلغ")))
                kind = "شارژ"
            if not date or (not amount and not charge):
                continue
            box = "petty-beauty" if "زیبایی" in target else "petty-clinic"
            # تب ورودی تنخواه: طبق راهنمای خود شیت، ورودی زیبایی تومان و کلینیک ریال است. پنل همه‌چیز را ریال نگه می‌دارد.
            if toman or (split_topup and box == "petty-beauty"):
                amount, charge = round(amount * 10), round(charge * 10)
            out.append({"box": box, "tab": tab, "holder": holder, "date": date, "rowKind": kind, "desc": _norm(g(cdesc))[:200], "costType": _norm(g(ctype)), "center": _norm(g(ccenter)), "party": _norm(g(cparty))[:80], "invoice": _norm(g(cinv))[:40], "amount": amount, "charge": charge, "note": _norm(g(cnote))[:200], "status": _norm(g(cstatus))})
    if not has_header:
        raise UploadError("ستون‌های «نوع ردیف» و «مبلغ هزینه / برگشت» پیدا نشد؛ تب تنخواه را خروجی بگیرید.")
    if not out:
        raise UploadError("جدول تنخواه خوانده شد، اما ردیفی با تاریخ و مبلغ معتبر پیدا نشد.")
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
    tables = _tables(content, filename, kind)
    if kind == "payroll":
        parsed = parse_payroll(tables, meta.get("month", ""))
    else:
        parsed = {"bank": parse_bank, "petty": parse_petty, "survey": parse_survey}[kind](tables)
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
