"""اعتبارسنجی سمت سرور و تاریخچهٔ تغییرات (بند ۳ راهنمای دوئت)."""
import tempfile
import unittest

import store
import validate


class ValidateTest(unittest.TestCase):
    def test_appointment_rules(self):
        ok = {"id": "a1", "status": "no_show", "date": "2026-12-01", "exitReason": "مسافت"}
        self.assertIsNone(validate.invalid_reason("demo.state.appointments", ok))
        self.assertIsNone(validate.invalid_reason("demo.state.appointments", {**ok, "exitReason": None}))  # دادهٔ قدیمی بدون علت
        self.assertIn("وضعیت", validate.invalid_reason("demo.state.appointments", {**ok, "status": "lost"}))
        self.assertIn("تاریخ", validate.invalid_reason("demo.state.appointments", {**ok, "date": "1405/09/10"}))
        self.assertIn("علت", validate.invalid_reason("demo.state.appointments", {**ok, "exitReason": "حوصله نداشت"}))

    def test_lead_and_surgery_rules(self):
        self.assertIn("منبع", validate.invalid_reason("demo.state.leads", {"id": "l1", "source": " "}))
        self.assertIsNone(validate.invalid_reason("demo.state.leads", {"id": "l1", "source": "نامشخص", "exitReason": "قیمت"}))
        self.assertIn("۳۰۰", validate.invalid_reason("demo.state.leads", {"id": "l1", "source": "فرم سایت", "resultNote": "x" * 301}))
        self.assertIn("وضعیت عمل", validate.invalid_reason("demo.state.surgeries", {"status": "done"}))
        self.assertIsNone(validate.invalid_reason("demo.state.surgeries", {"status": "cancelled", "date": "2026-12-02", "exitReason": "ترس"}))
        self.assertIsNone(validate.invalid_reason("demo.state.leads", None))  # حذف
        self.assertIsNone(validate.invalid_reason("club.members", {"anything": 1}))


class FieldRulesTest(unittest.TestCase):
    def test_mobile_nid_date_amount_only_when_entered(self):
        v = validate.invalid_reason
        self.assertIsNone(v("demo.people", {"id": "p", "phone": "۰۹۱۲۱۲۳۴۵۶۷"}))
        self.assertIsNone(v("demo.people", {"id": "p", "phone": "989121234567"}))
        self.assertIn("موبایل", v("demo.people", {"id": "p", "phone": "0912123"}))
        # رکورد قدیمی با شمارهٔ ناقص: ویرایش بخش دیگر رد نمی‌شود
        self.assertIsNone(v("demo.people", {"id": "p", "phone": "0912123", "name": "x"}, {"id": "p", "phone": "0912123"}))
        self.assertIsNone(v("demo.state.cases", {"emr": {"identity": {"nationalCode": "0084575948"}}}))
        self.assertIn("کد ملی", v("demo.state.cases", {"emr": {"identity": {"nationalCode": "0084575949"}}}))
        self.assertIn("کد ملی", v("demo.people", {"nationalCode": "1111111111"}))
        self.assertIn("تاریخ", v("demo.state.receptions", {"date": "1405/09/28"}))
        self.assertIn("منفی", v("demo.state.receptions", {"date": "2026-12-19", "amount": "-5"}))
        self.assertIsNone(v("demo.state.receptions", {"date": "2026-12-19", "amount": "۱۲٬۰۰۰"}))
        self.assertIsNone(v("demo.state.leads", {"source": "سایت", "phone": ""}))


class HistoryTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.s = store.Store(self.tmp.name)

    def tearDown(self):
        self.s.db.close()
        self.tmp.cleanup()

    def test_every_version_is_kept_with_user_and_changed_field_names_only(self):
        self.s.push("a", [{"c": "demo.state.leads", "id": "l1", "d": {"id": "l1", "source": "فرم سایت", "note": "x"}}])
        self.s.push("b", [{"c": "demo.state.leads", "id": "l1", "d": {"id": "l1", "source": "فرم سایت", "note": "y", "exitReason": "قیمت"}}])
        self.s.push("c", [{"c": "demo.state.leads", "id": "l1", "del": True}])
        h = self.s.history("demo.state.leads", "l1")
        self.assertEqual([x["u"] for x in h], ["c", "b", "a"])
        self.assertTrue(h[0]["del"])
        self.assertEqual(h[1]["fields"], ["exitReason", "note"])
        self.assertNotIn("y", str(h))  # مقدار فیلد در تاریخچه تکرار نمی‌شود
        self.assertTrue(self.s.exists("demo.state.leads", "l1") is False)  # حذف نرم: ردیف می‌ماند ولی حذف‌شده است
        self.assertEqual(self.s.stats()["deleted"], 1)


if __name__ == "__main__":
    unittest.main()
