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


def invalid_reason(coll, data):
    """دلیل رد به فارسی، یا None اگر ثبت معتبر است. حذف (data=None) همیشه معتبر است."""
    if data is None:
        return None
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
