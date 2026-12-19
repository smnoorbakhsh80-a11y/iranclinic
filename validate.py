"""اعتبارسنجی سمت سرور برای ثبت‌های پنل (بند ۳ راهنمای دوئت).

فقط قواعد دامنه‌ای روشن را می‌سنجد (وضعیت، تاریخ، منبع، علت خروج)؛ ثبتی که رد شود به مرورگر «رد شد» برمی‌گردد
و بقیهٔ بسته ثبت می‌شود. داده‌ی قدیمی بدون فیلد تازه (مثل علت خروج) معتبر می‌ماند؛ فقط مقدار نادرست رد می‌شود.
"""
import re

EXIT_REASONS = ("قیمت", "ترس", "مسافت", "بیمه", "رقیب", "بی‌پاسخ", "زمان", "سایر")
ISO_DAY = re.compile(r"^\d{4}-\d{2}-\d{2}$")
APPOINTMENT_STATUS = {"booked", "arrived", "no_show", "cancelled", "recorded"}  # recorded = نوبت قدیمی‌تر همان لید در ورود CRM
SURGERY_STATUS = {"planned", "completed", "cancelled"}


def _day(value):
    return value in (None, "") or (isinstance(value, str) and bool(ISO_DAY.match(value)))


def _exit(value):
    return value in (None, "") or value in EXIT_REASONS


def _text(value, limit):
    return value is None or (isinstance(value, str) and len(value) <= limit)


FA_DIGITS = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")
MOBILE = re.compile(r"^09\d{9}$")
# مجموعه‌هایی که قاعدهٔ فیلدی دارند (موبایل، کد ملی، تاریخ، مبلغ). فقط فیلدی سنجیده می‌شود که با نسخهٔ قبلی فرق دارد،
# تا رکورد قدیمیِ واردشده با شمارهٔ ناقص هنگام ویرایش بخش دیگری رد نشود.
FIELD_RULE_COLLS = {"demo.people", "demo.state.leads", "demo.state.receptions", "demo.state.cases"}
PHONE_KEYS = ("phone", "phone2", "mobile")
DATE_KEYS = ("date", "dueDate", "birthDate", "followupDate")
MONEY_HINTS = ("amount", "price", "مبلغ", "قیمت", "deposit")


def norm_mobile(value):
    p = re.sub(r"[\s\-()]", "", str(value or "").translate(FA_DIGITS))
    if p.startswith("+98"):
        p = "0" + p[3:]
    elif p.startswith("0098"):
        p = "0" + p[4:]
    elif p.startswith("98") and len(p) == 12:
        p = "0" + p[2:]
    elif p.startswith("9") and len(p) == 10:
        p = "0" + p
    return p


def valid_national_code(value):
    n = str(value or "").translate(FA_DIGITS).strip()
    if not re.fullmatch(r"\d{10}", n) or len(set(n)) == 1:
        return False
    total = sum(int(n[i]) * (10 - i) for i in range(9)) % 11
    return int(n[9]) == (total if total < 2 else 11 - total)


def _changed(data, prior, key):
    return data.get(key) not in (None, "") and (not isinstance(prior, dict) or prior.get(key) != data.get(key))


def _field_reason(data, prior):
    for k in PHONE_KEYS:
        if _changed(data, prior, k) and not MOBILE.match(norm_mobile(data[k])):
            return "شمارهٔ موبایل باید ۱۱ رقم و با ۰۹ شروع شود."
    for k in ("nationalCode", "nid"):
        if _changed(data, prior, k) and not valid_national_code(data[k]):
            return "کد ملی معتبر نیست."
    ident = (data.get("emr") or {}).get("identity") if isinstance(data.get("emr"), dict) else None
    old = ((prior or {}).get("emr") or {}).get("identity") if isinstance(prior, dict) and isinstance((prior or {}).get("emr"), dict) else None
    if isinstance(ident, dict) and _changed(ident, old if isinstance(old, dict) else None, "nationalCode") and not valid_national_code(ident["nationalCode"]):
        return "کد ملی معتبر نیست."
    for k in DATE_KEYS:
        if _changed(data, prior, k) and not _day(data[k]):
            return "تاریخ معتبر نیست."
    for k, v in data.items():
        if any(h in str(k) for h in MONEY_HINTS) and _changed(data, prior, k) and not isinstance(v, (dict, list)):
            try:
                if float(str(v).translate(FA_DIGITS).replace(",", "").replace("٬", "")) < 0:
                    return "مبلغ نمی‌تواند منفی باشد."
            except ValueError:
                pass  # مبلغ متنی قدیمی (مثلاً «۱۲ میلیون») رد نمی‌شود؛ فقط منفی
    return None


def invalid_reason(coll, data, prior=None):
    """دلیل رد به فارسی، یا None اگر ثبت معتبر است. حذف (data=None) همیشه معتبر است.
    prior: نسخهٔ فعلی همان رکورد روی سرور (برای مجموعه‌های FIELD_RULE_COLLS)."""
    if data is None:
        return None
    if isinstance(data, dict) and coll in FIELD_RULE_COLLS:
        why = _field_reason(data, prior)
        if why:
            return why
    if not isinstance(data, dict):
        # فهرست‌های ساده (مثل روزهای جراحی) و مقدارهای تکی هم معتبرند؛ فقط نوبت، عمل و لید باید رکورد کامل باشند.
        return "ساختار رکورد معتبر نیست." if coll in ("demo.state.appointments", "demo.state.surgeries", "demo.state.leads") else None
    if coll == "demo.state.appointments":
        if data.get("status") not in APPOINTMENT_STATUS:
            return "وضعیت نوبت معتبر نیست."
        if not _day(data.get("date")):
            return "تاریخ نوبت معتبر نیست."
        if not _exit(data.get("exitReason")):
            return "علت عدم حضور یا لغو از فهرست نیست."
    elif coll == "demo.state.surgeries":
        if data.get("status") not in SURGERY_STATUS:
            return "وضعیت عمل معتبر نیست."
        if not _day(data.get("date")) or not _day(data.get("actualDate")):
            return "تاریخ عمل معتبر نیست."
        if not _exit(data.get("exitReason")):
            return "علت لغو عمل از فهرست نیست."
    elif coll == "demo.state.leads":
        src = data.get("source")
        if not isinstance(src, str) or not src.strip() or len(src) > 80:
            return "منبع لید خالی یا نامعتبر است."
        if not _exit(data.get("exitReason")):
            return "علت خروج از فهرست نیست."
        if not _text(data.get("resultNote"), 300):
            return "توضیح نتیجه حداکثر ۳۰۰ نویسه است."
    return None
