"""ذخیرهٔ دائمی: ثبت، به‌روزرسانی، حذف، خواندن از نسخه، محدودیت مجموعه‌های مالی، و ارسال یک‌بارهٔ پیامک."""
import tempfile
import unittest

import store


class StoreTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.s = store.Store(self.tmp.name)

    def tearDown(self):
        self.s.db.close()
        self.tmp.cleanup()

    def test_conflict_returns_newer_record_instead_of_overwriting(self):
        v = self.s.push_checked("a", [{"c": "demo.state.leads", "id": "z1", "d": {"id": "z1", "note": "a"}, "bv": 0}])["applied"][0]["v"]
        self.s.push_checked("b", [{"c": "demo.state.leads", "id": "z1", "d": {"id": "z1", "note": "b"}, "bv": v}])
        res = self.s.push_checked("a", [{"c": "demo.state.leads", "id": "z1", "d": {"id": "z1", "note": "a2"}, "bv": v}])
        self.assertEqual(res["applied"], [])
        self.assertEqual(res["conflicts"][0]["d"]["note"], "b")
        ok = self.s.push_checked("a", [{"c": "demo.state.leads", "id": "z1", "d": {"id": "z1", "note": "merged"}, "bv": res["conflicts"][0]["v"]}])
        self.assertEqual(len(ok["applied"]), 1)

    def test_push_pull_update_delete(self):
        v1 = self.s.push("a", [{"c": "demo.state.leads", "id": "l1", "d": {"id": "l1", "x": 1}}, {"c": "fin.costs", "id": "c1", "d": {"id": "c1"}}])
        self.assertEqual(v1, 2)
        self.s.push("b", [{"c": "demo.state.leads", "id": "l1", "d": {"id": "l1", "x": 2}}, {"c": "fin.costs", "id": "c1", "del": True}])
        all_ = self.s.pull(0, lambda c: True)["changes"]
        self.assertEqual({(c["c"], c["id"]): c.get("d", "DEL") for c in all_}, {("demo.state.leads", "l1"): {"id": "l1", "x": 2}, ("fin.costs", "c1"): "DEL"})
        self.assertEqual(self.s.pull(v1, lambda c: True)["version"], 4)
        hidden = self.s.pull(0, lambda c: not c.startswith("fin."))["changes"]
        self.assertTrue(all(not c["c"].startswith("fin.") for c in hidden))

    def test_rejects_bad_names_and_huge_records(self):
        with self.assertRaises(store.StoreError):
            self.s.push("a", [{"c": "../x", "id": "1", "d": {}}])
        with self.assertRaises(store.StoreError):
            self.s.push("a", [{"c": "ok", "id": "1", "d": "x" * (store.MAX_RECORD + 10)}])

    def test_reception_correction_is_atomic_even_for_same_user_in_two_tabs(self):
        def row(coll, ident, version, data):
            return {"c": coll, "id": ident, "bv": version, "d": data}
        rec = "demo.state.receptions"
        initial = self.s.push("desk", [row(rec, "r", 0, {"invoice": 100})])
        first = [row("fin.vouchers", "first", 0, {"amount": 110}), row(rec, "r", initial, {"invoice": 110})]
        second = [row("fin.vouchers", "second", 0, {"amount": 120}), row(rec, "r", initial, {"invoice": 120})]
        self.assertEqual(len(self.s.push_checked("desk", first, atomic=True)["applied"]), 2)
        self.assertTrue(self.s.push_checked("desk", second, atomic=True)["stale"])
        rows = self.s.pull(0, lambda c: True)["changes"]
        self.assertEqual({r["id"] for r in rows}, {"first", "r"})
        self.assertEqual(next(r["d"]["invoice"] for r in rows if r["id"] == "r"), 110)

    def test_operation_conflict_across_tabs_and_cases(self):
        cases, surgeries = "demo.state.cases", "demo.state.surgeries"
        self.s.push("coordinator", [
            {"c": cases, "id": case_id, "d": {"personId": "same-person", "service": "surgery"}}
            for case_id in ("case-1", "case-2")
        ])
        a = {"c": surgeries, "id": "first", "d": {"caseId": "case-1", "status": "planned", "date": "2027-01-01"}}
        b = {"c": surgeries, "id": "second", "d": {"caseId": "case-2", "status": "planned", "date": "2027-01-02"}}
        self.assertEqual(len(self.s.push_checked("one", [a])["applied"]), 1)
        self.assertEqual(self.s.push_checked("two", [b])["denied"][0]["id"], b["id"])
        a["d"]["status"] = "cancelled"
        self.assertEqual(len(self.s.push_checked("one", [a])["applied"]), 1)
        self.assertEqual(len(self.s.push_checked("two", [b])["applied"]), 1)

    def test_sms_sent_once(self):
        self.assertTrue(self.s.mark_sent("sms:1"))
        self.assertFalse(self.s.mark_sent("sms:1"))


class ManualSmsGuardTest(unittest.TestCase):
    def test_phone_lookup_and_daily_quota(self):
        import tempfile, patient_portal
        with tempfile.TemporaryDirectory() as tmp:
            s = store.Store(tmp)
            s.push("t", [{"c": "demo.people", "id": "p1", "d": {"id": "p1", "phone": "۰۹۱۲۰۰۰۰۰۰۱", "phone2": "+989120000002"}}])
            n = patient_portal.norm_phone
            self.assertEqual(s.person_for_phone("09120000001", n), "p1")
            self.assertEqual(s.person_for_phone("989120000002", n), "p1")
            self.assertIsNone(s.person_for_phone("09120000003", n))
            s.push("t", [{"c": "demo.people", "id": "p2", "d": {"id": "p2", "phone": "09120000003"}}])
            self.assertEqual(s.person_for_phone("09120000003", n), "p2")  # نقشه با تغییر افراد تازه می‌شود
            for i in range(3):
                s.mark_sent(f"smsq:2026-12-19:ali:{i}")
            s.mark_sent("smsq:2026-12-19:ali_x:0")
            self.assertEqual(s.count_sent("smsq:2026-12-19:ali:"), 3)


class PullJsonTest(unittest.TestCase):
    """pull_json همان pull است، فقط بی‌آنکه هر رکورد باز و دوباره ساخته شود (دادهٔ ساختگی)."""
    def test_same_as_pull(self):
        import json, tempfile
        with tempfile.TemporaryDirectory() as d:
            st = store.Store(d)
            st.push("a", [{"c": "demo.state.leads", "id": 'x"1\\', "d": {"n": "نام ساختگی", "q": '"\n\u2028', "z": None}},
                          {"c": "fin.x", "id": "2", "d": [1, 2]}, {"c": "demo.people", "id": "3", "d": None}])
            st.push(None, [{"c": "demo.state.leads", "id": "4", "d": {"a": 1}}])
            st.push("b", [{"c": "fin.x", "id": "2", "del": True}])
            for since in (0, 2, 99):
                for allow in (lambda c: True, lambda c: not c.startswith("fin.")):
                    self.assertEqual(st.pull(since, allow), json.loads(st.pull_json(since, allow)))
            self.assertTrue(json.loads(st.pull_json(0, lambda c: True, limit=2))["more"])


if __name__ == "__main__":
    unittest.main()
