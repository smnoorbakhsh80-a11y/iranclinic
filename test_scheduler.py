"""زمان‌بند سرور: تکرار بی‌اثر، حالت آزمایشی، ساعت سکوت و قاعده‌های اصلی (دادهٔ ساختگی)."""
import datetime
import tempfile
import unittest

import jalali
import scheduler
import store

TZ = scheduler.TZ


def at(y, m, d, h=12, mi=0):
    return datetime.datetime(y, m, d, h, mi, tzinfo=TZ)


class Base(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.store = store.Store(self.tmp.name)
        self.now = at(2026, 12, 19, 12)
        self.sent = []
        self.s = scheduler.Scheduler(self.store, self.tmp.name, sms=self.sent.append, clock=lambda: self.now)
        self.store.push("t", [{"c": "demo.people", "id": "p1", "d": {"id": "p1", "phone": "۰۹۱۲۰۰۰۰۰۰۱"}}])

    def tearDown(self):
        self.tmp.cleanup()

    def put(self, coll, rid, d):
        self.store.push("t", [{"c": coll, "id": rid, "d": {"id": rid, **d}}])

    def alerts(self):
        return [r["d"] for r in self.store.pull(0, lambda c: c == "internal.autoAlerts")["changes"]]


class JalaliTest(unittest.TestCase):
    def test_round_trip(self):
        self.assertEqual(jalali.g2j(2026, 12, 19), (1405, 9, 28))
        self.assertEqual(jalali.j2g_iso(1405, 9, 28), "2026-12-19")
        self.assertEqual(jalali.month_days(1405, 9), 30)
        self.assertEqual(scheduler.half_month_window("2026-12-19"), ("2026-12-06", "2026-12-21"))


class QuietTest(unittest.TestCase):
    def test_quiet_hours_and_friday(self):
        self.assertTrue(scheduler.quiet(at(2026, 12, 19, 21, 0)))
        self.assertTrue(scheduler.quiet(at(2026, 12, 19, 8, 59)))
        self.assertFalse(scheduler.quiet(at(2026, 12, 19, 9, 0)))
        self.assertTrue(scheduler.quiet(at(2026, 12, 18, 12)))  # جمعه
        self.assertFalse(scheduler.quiet(at(2026, 12, 18, 12), urgent=True))


class ReminderTest(Base):
    def test_dry_then_live_once(self):
        self.put("demo.state.appointments", "a1", {"personId": "p1", "status": "booked", "date": "2026-12-20", "time": "10:00"})
        r = self.s.run("appointment_reminders")
        self.assertEqual((r["dry"], r["count"]), (True, 1))
        self.assertEqual(self.sent, [])  # آزمایشی: فقط ثبت
        self.assertEqual(self.s.run("appointment_reminders")["count"], 0)  # تکرار بی‌اثر
        self.s.set_config("appointment_reminders", live=True)
        self.s.run("appointment_reminders")
        self.s.run("appointment_reminders")
        self.assertEqual(len(self.sent), 1)
        self.assertEqual(self.sent[0]["to"], "09120000001")
        self.assertNotIn("p1", self.s.outbox()[0]["text"])

    def test_quiet_hours_delay(self):
        self.now = at(2026, 12, 19, 22)
        self.put("demo.state.appointments", "a1", {"personId": "p1", "status": "booked", "date": "2026-12-20", "time": "18:00"})
        self.assertEqual(self.s.run("appointment_reminders")["count"], 0)


class LeadTest(Base):
    def test_escalation_steps(self):
        self.put("demo.state.leads", "l1", {"personId": "p1", "service": "surgery", "owner": "سلمانی", "result": "نیاز به پیگیری", "history": [{"at": "2026-12-16T08:00:00Z", "text": "ثبت شد"}]})
        self.s.run("lead_escalation")
        kinds = sorted(a["to"] for a in self.alerts())
        self.assertEqual(kinds, ["name:سلمانی", "queue:recovery", "role:sales_lead"])
        self.s.run("lead_escalation")
        self.assertEqual(len(self.alerts()), 3)

    def test_lead_with_appointment_is_not_new(self):
        self.put("demo.state.leads", "l1", {"personId": "p1", "service": "surgery", "owner": "سلمانی", "history": [{"at": "2026-12-16T08:00:00Z"}]})
        self.put("demo.state.appointments", "a1", {"personId": "p1", "status": "booked", "date": "2026-12-25"})
        self.s.run("lead_escalation")
        self.assertEqual(self.alerts(), [])


class FollowupTest(Base):
    def test_window_sms_and_missed(self):
        self.put("demo.state.cases", "c1", {"personId": "p1", "service": "surgery"})
        self.put("demo.state.followups", "f1", {"caseId": "c1", "label": "ویزیت سه ماه", "periodUnit": "months", "dueDate": "2026-12-25", "status": "open", "owner": "غفاری"})
        self.put("demo.state.followups", "f2", {"caseId": "c1", "label": "ویزیت دو هفته", "periodUnit": "weeks", "dueDate": "2026-11-20", "status": "open", "owner": "غفاری"})
        r = self.s.run("followup_windows")
        self.assertEqual(r["count"], 2)
        self.assertEqual([a["title"] for a in self.alerts()], ["جامانده: ویزیت دو هفته"])


class PreopTest(Base):
    def test_docs_sms_capped(self):
        self.s.set_config("preop_docs", live=True)
        self.put("demo.state.cases", "c1", {"personId": "p1", "service": "surgery", "mizitoChecklist": [True] * 7 + [False]})
        self.put("demo.state.surgeries", "s1", {"caseId": "c1", "status": "planned", "type": "اسلیو", "date": "2026-12-29"})
        for day in range(19, 29):
            self.now = at(2026, 12, day, 12)
            self.s.run("preop_docs")
        self.assertLessEqual(len(self.sent), 3)
        self.assertGreaterEqual(len(self.sent), 2)


class WeeklyTest(Base):
    def test_only_friday_after_ten_aggregate(self):
        self.put("demo.state.surgeries", "s1", {"caseId": "c1", "status": "completed", "actualDate": "2026-12-16"})
        self.assertEqual(self.s.run("weekly_report")["count"], 0)  # شنبه
        self.now = at(2026, 12, 18, 10, 5)
        self.assertEqual(self.s.run("weekly_report")["count"], 1)
        text = self.s.outbox("weekly_report")[0]["text"]
        self.assertIn("عمل انجام‌شده: ۱", text)
        self.assertEqual(self.s.run("weekly_report")["count"], 0)


class StatusTest(Base):
    def test_defaults_patient_jobs_dry(self):
        st = {j["job"]: j for j in self.s.status()}
        self.assertFalse(st["appointment_reminders"]["live"])
        self.assertTrue(st["lead_escalation"]["live"])
        self.assertTrue(all(j["enabled"] for j in st.values()))


if __name__ == "__main__":
    unittest.main()
