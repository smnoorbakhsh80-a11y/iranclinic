"""تبدیل تاریخ میلادی و جلالی (الگوریتم استاندارد؛ بدون کتابخانهٔ بیرونی)."""
import datetime

MONTHS = ["فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور", "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"]


def g2j(gy, gm, gd):
    g_d_m = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334]
    gy2 = gy + 1 if gm > 2 else gy
    days = 355666 + (365 * gy) + ((gy2 + 3) // 4) - ((gy2 + 99) // 100) + ((gy2 + 399) // 400) + gd + g_d_m[gm - 1]
    jy = -1595 + (33 * (days // 12053))
    days %= 12053
    jy += 4 * (days // 1461)
    days %= 1461
    if days > 365:
        jy += (days - 1) // 365
        days = (days - 1) % 365
    if days < 186:
        return jy, 1 + days // 31, 1 + days % 31
    return jy, 7 + (days - 186) // 30, 1 + (days - 186) % 30


def j2g(jy, jm, jd):
    jy += 1595
    days = -355668 + (365 * jy) + ((jy // 33) * 8) + (((jy % 33) + 3) // 4) + jd + ((jm - 1) * 31 if jm < 7 else ((jm - 7) * 30) + 186)
    gy = 400 * (days // 146097)
    days %= 146097
    if days > 36524:
        days -= 1
        gy += 100 * (days // 36524)
        days %= 36524
        if days >= 365:
            days += 1
    gy += 4 * (days // 1461)
    days %= 1461
    if days > 365:
        gy += (days - 1) // 365
        days = (days - 1) % 365
    gd = days + 1
    leap = (gy % 4 == 0 and gy % 100 != 0) or gy % 400 == 0
    for gm, n in enumerate([31, 29 if leap else 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31], 1):
        if gd <= n:
            return gy, gm, gd
        gd -= n
    raise ValueError("تاریخ نامعتبر")


def month_days(jy, jm):
    if jm <= 6:
        return 31
    if jm <= 11:
        return 30
    gy, gm, gd = j2g(jy + 1, 1, 1)
    return (datetime.date(gy, gm, gd) - datetime.date(*j2g(jy, 12, 1))).days


def j2g_iso(jy, jm, jd):
    return "%04d-%02d-%02d" % j2g(jy, jm, jd)


def text(iso):
    """«۲۸ آذر ۱۴۰۵» از YYYY-MM-DD (ارقام لاتین؛ فراخوان در صورت نیاز فارسی می‌کند)."""
    jy, jm, jd = g2j(*map(int, str(iso)[:10].split("-")))
    return f"{jd} {MONTHS[jm - 1]} {jy}"
