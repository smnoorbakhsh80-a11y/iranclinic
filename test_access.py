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


if __name__ == "__main__":
    unittest.main()
