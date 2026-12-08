import os
import unittest
from unittest.mock import patch
from pathlib import Path

import server
import finance_uploads as uploads


class FinanceUploadTests(unittest.TestCase):
    def test_saman_heading_follows_statement_range(self):
        rows = [
            ["صورت حساب سپرده", "از تاریخ", "۱۴۰۵/۰۸/۰۱", "تا تاریخ", "۱۴۰۵/۰۸/۳۰"],
            ["ردیف", "تاریخ", "شرح سند", "شماره سند", "واریز (ریال)", "برداشت (ریال)", "مانده (ریال)"],
            ["1", "۱۴۰۵/۰۸/۰۳", "آزمایشی", "00001", "۱٬۰۰۰", "", "۱٬۰۰۰"],
            ["2", "۱۴۰۵/۰۸/۰۴", "آزمایشی", "00002", "", "۱٬۰۰۰", "۰"],
        ]
        data = uploads.parse_bank({"جدول": rows})
        self.assertEqual([(r["in"], r["out"], r["balance"]) for r in data], [(1000, 0, 1000), (0, 1000, 0)])
        self.assertEqual(data[0]["ref"], "00001")

    def test_expenses_and_topups_are_different_tabs(self):
        data = uploads.parse_petty({
            "تنخواه کلینیک": [
                ["ردیف", "تاریخ", "شرح پرداخت", "نوع هزینه", "شماره فاکتور / رسید", "مبلغ", "مانده"],
                ["1", "۱۴۰۵/۰۸/۰۳", "آزمایشی", "حمل", "X1", "1000", "9000"],
                ["2", "۱۴۰۵/۰۸/۰۴", "برگشت آزمایشی", "حمل", "X2", "-200", "9200"],
            ],
            "ورودی تنخواه": [
                ["ردیف", "تاریخ", "تنخواه", "شرح / منبع واریز", "مبلغ", "شماره سند / پیگیری"],
                ["1", "۱۴۰۵/۰۸/۰۱", "تنخواه زیبایی", "شارژ آزمایشی", "20000", "X3"],
            ],
        })
        self.assertEqual([(r["box"], r["rowKind"], r["amount"], r["charge"]) for r in data],
                         [("petty-clinic", "هزینه", 1000, 0), ("petty-clinic", "برگشت", -200, 0), ("petty-beauty", "شارژ", 0, 200000)])  # ورودی زیبایی طبق راهنمای شیت تومان است

    def test_accepts_tab_separated_bank_export(self):
        content = "تاریخ\tواریز\tبرداشت\n۱۴۰۵/۰۸/۰۳\t250\t0".encode()
        self.assertEqual(uploads.parse_bank(uploads._tables(content,"bank.csv","bank"))[0]["in"],250)

    def test_petty_live_sheet_layout_reads_holder_and_toman_unit(self):
        # قالب شیت «تنخواه روزانه» (۱۴۰۵/۰۹/۱۷): سربرگ با برچسب و مقدار در خانهٔ کناری؛ تب زیبایی تومان است.
        head = ["ردیف", "تاریخ", "شرح پرداخت", "نوع هزینه", "شماره فاکتور / رسید", "مبلغ", "مانده", "لینک عکس فاکتور", "توضیحات", "وضعیت بررسی", "نظر حسابدار", "تاریخ بررسی"]
        sheet = lambda unit: [["عنوان"], ["راهنما"], ["تنخواه‌گردان:", "گردان آزمایشی", "", "شماره تنخواه:", "1", "", "ماه گزارش:", "1405/08", "", "واحد پول:", unit],
                              ["موجودی ابتدای دوره:", "-"], ["جمع هزینه‌ها:", "2,000,000"], head, ["1", "1405/08/02", "پیک", "حمل‌ونقل و پیک", "", "2,000,000", "-2,000,000"]]
        data = uploads.parse_petty({"تنخواه کلینیک": sheet("ریال"), "تنخواه زیبایی": sheet("تومان"),
                                    "ورودی تنخواه": [["عنوان"], ["راهنما"], ["جمع:"], ["ردیف", "تاریخ", "تنخواه", "شرح / منبع واریز", "مبلغ", "شماره سند / پیگیری", "توضیحات", "وضعیت بررسی", "نظر حسابدار"], ["1", "1405/08/01", "زیبایی", "شارژ", "5,000,000"]]})
        clinic = [r for r in data if r["tab"] == "تنخواه کلینیک"][0]; beauty = [r for r in data if r["tab"] == "تنخواه زیبایی"][0]; topup = [r for r in data if r["rowKind"] == "شارژ"][0]
        self.assertEqual((clinic["amount"], clinic["holder"]), (2000000, "گردان آزمایشی"))
        self.assertEqual((beauty["amount"], beauty["box"]), (20000000, "petty-beauty"))
        self.assertEqual((topup["charge"], topup["box"]), (50000000, "petty-beauty"))

    def test_petty_accepts_older_beauty_expense_headers(self):
        data = uploads.parse_petty({"تنخواه زیبایی": [
            ["تنخواه دار:", "تاریخ :1405/08"],
            ["رديف", "تاريخ", "شرح", "", "نوع هزینه", "شماره فاکتور", "مبلغ", "مانده", "توضیحات"],
            ["1", "1405/08/05", "پرداخت آزمایشی", "", "", "", "250", "750", ""],
        ]})
        self.assertEqual((data[0]["box"], data[0]["desc"], data[0]["amount"]), ("petty-beauty", "پرداخت آزمایشی", 250))

    def test_pdf_text_layout_distinguishes_blank_withdrawal(self):
        layout = ("date          deposit     withdrawal      مانده\n"
                  "1405/08/01      12000                      12000\n"
                  "1405/08/02                   3000           9000\n")
        with patch.object(uploads.shutil, "which", return_value="/test/pdftotext"), patch.object(uploads.subprocess, "run") as run:
            run.return_value.stdout = layout.encode()
            data = uploads.parse_bank(uploads._tables(b"%PDF-1.4", "test.pdf", "bank"))
        self.assertEqual([(r["in"],r["out"]) for r in data],[(12000,0),(0,3000)])

    def test_only_explicit_payroll_rate_is_imported(self):
        data = uploads.parse_payroll({"ماه": [
            ["نام", "واحد", "قاعده حقوق","حقوق پایه", "قابل واریز"],
            ["الف", "واحد", "ثابت + ۵٪ از فروش پودر", "100", "120"],
            ["ب", "واحد", "۱۰٪ اضافه‌کاری", "100", "120"],
        ]})
        self.assertEqual(data["people"][0]["powderPct"],5)
        self.assertNotIn("powderPct",data["people"][1])
        self.assertEqual(data["people"][0]["values"]["حقوق پایه"],1000)

    def test_payroll_powder_units_and_work_amount(self):
        data = uploads.parse_payroll({"ماه": [
            ["نام", "واحد", "قاعده حقوق","تعداد پودر","مبلغ پودر","مبلغ ساعت / تعداد","قابل واریز"],
            ["آزمایشی الف", "واحد", "پودر (۴۸۰ خودش / ۱۴۴ دیگران)", 10, 3456000, 100000, 3500000],
            ["آزمایشی ب", "واحد", "پودر", 3, 1008000, 0, 1008000],
        ]})
        first, second = data["people"]
        self.assertEqual((first["powderOwnRate"], first["powderOtherRate"]),(4800000,1440000))
        self.assertEqual(second["powderOwnRate"],3360000)
        self.assertEqual(first["values"]["مبلغ ساعت / تعداد"],1000000)

    def test_payroll_selects_the_requested_month_in_a_multi_tab_workbook(self):
        header = ["نام", "واحد", "حقوق پایه", "قابل واریز"]
        rows = [header, ["آزمایشی", "پشتیبانی", "100", "120"]]
        tabs = {"ماه مهر ۱۴۰۵": rows, "ماه آبان ۱۴۰۵": rows}
        self.assertEqual(uploads.parse_payroll(tabs, "۱۴۰۵/۸")["tab"], "ماه آبان ۱۴۰۵")
        with self.assertRaisesRegex(uploads.UploadError, "ماه انتخاب‌شده"):
            uploads.parse_payroll(tabs, "۱۴۰۵/۰۹")
        with self.assertRaisesRegex(uploads.UploadError, "چند ماه"):
            uploads.parse_payroll(tabs)

    @unittest.skipUnless(os.environ.get("CLINIC_BANK_TEST_FILE"), "optional local bank sample")
    def test_local_bank_sample(self):
        p = Path(os.environ["CLINIC_BANK_TEST_FILE"])
        rows = uploads.parse_bank(uploads._tables(p.read_bytes(),p.name,"bank"))
        self.assertEqual(len(rows),8)
        self.assertTrue(all(bool(r["in"]) != bool(r["out"]) for r in rows))


if __name__ == "__main__":
    unittest.main()
