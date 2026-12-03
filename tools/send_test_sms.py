#!/usr/bin/env python3
"""یک پیامک آزمایشی از طریق همان کدی که پرتال استفاده می‌کند. متن را نشان می‌دهد و فقط بعد از تایپ «بله» می‌فرستد.

نمونه (روی سرور، با متغیرهای محیطی تنظیم‌شده):
    python3 tools/send_test_sms.py --to 09XXXXXXXXX
بدون ارسال واقعی (sandbox):  CLINIC_SMS_SANDBOX=1 python3 tools/send_test_sms.py --to 09XXXXXXXXX
شمارهٔ گیرنده در هیچ فایل یا لاگی ذخیره نمی‌شود.
"""
import argparse
import os
import re
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import integrations  # noqa: E402

TEXT = "آزمایش اتصال پیامک پرتال کلینیک دکتر ایرانمنش. این پیام را نادیده بگیرید."


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--to", required=True, help="شمارهٔ خودتان، مثل 09120000000")
    ap.add_argument("--line", default="line-service", choices=["line-service", "line-promo"])
    a = ap.parse_args()
    if not re.fullmatch(r"09\d{9}", a.to):
        sys.exit("شماره باید به شکل 09XXXXXXXXX باشد.")
    mode = "آزمایشی (sandbox؛ چیزی ارسال نمی‌شود)" if os.environ.get("CLINIC_SMS_SANDBOX") == "1" else "واقعی"
    print(f"حالت: {mode}\nخط: {a.line}\nگیرنده: {a.to[:4]}***{a.to[-2:]}\nمتن: {TEXT}")
    if input("ارسال شود؟ (بله/خیر) ").strip() != "بله":
        sys.exit("لغو شد؛ چیزی ارسال نشد.")
    try:
        print(integrations.send_sms({"to": a.to, "text": TEXT, "line": a.line}))
    except integrations.IntegrationError as e:
        sys.exit(f"خطا: {e}")


if __name__ == "__main__":
    main()
