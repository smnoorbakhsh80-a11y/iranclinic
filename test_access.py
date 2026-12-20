import unittest

import access
import auth


def perms(role):
    return auth.perms_of(role)


DATA = {"records": [{"stage": s} for s in ("lead", "support", "doctor", "surgeryfinance")],
        "externalImport": {"version": 1, "tasks": [1], "crm": {"sanads": [1], "reception-list": [1], "sms-sent": [1]}}}


class AccessTest(unittest.TestCase):
    def stages(self, role):
        return [r["stage"] for r in access.filter_snapshot(DATA, perms(role))["records"]]

    def test_read_by_role(self):
        self.assertEqual(len(self.stages("manager")), 4)
        self.assertEqual(self.stages("services"), [])
        self.assertEqual(self.stages("marketing"), ["lead"])  # ۱۴۰۵/۰۹/۲۸: مارکتینگ فقط بخش مارکتینگ را می‌بیند
        self.assertEqual(self.stages("room"), ["lead", "support", "doctor"])
        self.assertEqual(self.stages("support"), ["lead", "support", "doctor"])
        self.assertEqual(len(self.stages("accountant")), 4)
        crm = access.filter_snapshot(DATA, perms("support"))["externalImport"]["crm"]
        self.assertEqual((crm["sanads"], crm["reception-list"]), ([], [1]))
        self.assertEqual(access.filter_snapshot(DATA, perms("accountant"))["externalImport"]["crm"]["sanads"], [1])
        self.assertEqual(len(DATA["records"]), 4)

    def test_write_by_role(self):
        d = lambda role, coll, exists=True, **kw: access.write_denied(perms(role), dict({"c": coll, "id": "1"}, **kw), exists)
        self.assertTrue(d("services", "demo.state.leads"))
        self.assertFalse(d("services", "tasks"))
        self.assertTrue(d("callcenter", "fin.vouchers"))
        self.assertFalse(d("callcenter", "fin.vouchers", exists=False))
        self.assertTrue(d("support", "fin.parties", **{"del": True}))
        self.assertFalse(d("callcenter", "demo.state.leads"))
        # هدف ماهانه: فقط مدیر می‌نویسد؛ هیچ نقش دیگری (حتی مالی یا گزارش) نمی‌تواند.
        for role in ("callcenter", "accountant", "reception", "support", "room"):
            self.assertTrue(d(role, "demo.state.targets"), role)
            self.assertTrue(d(role, "demo.state.targetHistory", exists=False), role)
        self.assertFalse(access.write_denied(["*"], {"c": "demo.state.targets", "id": "1"}, True))
        self.assertFalse(d("reception", "fin.vouchers"))
        self.assertFalse(d("room", "fin.vouchers"))
        self.assertTrue(d("room", "fin.vouchers", **{"del": True}))
        self.assertFalse(d("manager", "fin.vouchers", **{"del": True}))

    def test_hr_file_is_manager_only(self):
        """پروندهٔ پرسنلی (رزومه، انضباط، دریافتی، کارنامه): هیچ نقشی جز مدیر نمی‌خواند و نمی‌نویسد، حتی مالی."""
        for role in ("accountant", "callcenter", "support", "reception", "room", "services", "marketing"):
            self.assertFalse(access.pull_allowed(perms(role), "hr.profiles"), role)
            self.assertTrue(access.write_denied(perms(role), {"c": "hr.events", "id": "1"}, False), role)
        self.assertTrue(access.pull_allowed(["*"], "hr.profiles"))
        self.assertFalse(access.write_denied(["*"], {"c": "hr.events", "id": "1"}, False))

    def test_pull_by_role(self):
        """/api/store/pull: همان پروفایل filter_snapshot روی مجموعه‌های store."""
        import tempfile, store
        with tempfile.TemporaryDirectory() as tmp:
            s = store.Store(tmp)
            colls = ["demo.state.leads", "demo.state.followups", "demo.state.surgeryFinance", "demo.state.appointments", "intake.docs", "tasks", "internal.chats"]
            s.push("t", [{"c": c, "id": "r1", "d": {"id": "r1", "x": 1}} for c in colls])
            got = lambda role: sorted(ch["c"] for ch in s.pull(0, lambda c: access.pull_allowed(perms(role), c))["changes"])
            self.assertEqual(got("manager"), sorted(colls))
            self.assertEqual(got("services"), ["internal.chats", "tasks"])  # خدمات: صفر رکورد بیمار
            self.assertEqual(got("marketing"), ["demo.state.leads", "internal.chats", "tasks"])  # بدون care و fin
            self.assertNotIn("demo.state.surgeryFinance", got("support"))
            self.assertIn("demo.state.followups", got("support"))
            self.assertIn("demo.state.surgeryFinance", got("accountant"))
            self.assertIn("demo.state.surgeryFinance", got("room"))  # اتاق عمل وضعیت مالی عمل را می‌بیند
            self.assertIn("demo.state.surgeryFinance", got("callcenter"))  # آمادگی عمل
            self.assertTrue(access.pull_allowed(perms("reception"), "demo.state.discountRequests"))
            self.assertFalse(access.pull_allowed(perms("beauty"), "demo.state.surgeryFinance"))
            body = s.pull(0, lambda c: access.pull_allowed(perms("services"), c))
            self.assertEqual(set(body), {"version", "changes", "more"})  # ساختار پاسخ حفظ می‌شود


if __name__ == "__main__":
    unittest.main()
