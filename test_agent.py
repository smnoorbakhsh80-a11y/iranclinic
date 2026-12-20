"""لایهٔ ایجنت: کپی تجمیعی بدون دادهٔ هویتی، پنهان‌سازی گروه کوچک، دروازهٔ توکن و IP و سقف درخواست."""
import os
import sqlite3
import tempfile
import unittest

import agent
import store


class AgentTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.s = store.Store(self.tmp.name)
        people = [{"c": "demo.people", "id": f"p{i}", "d": {"id": f"p{i}", "name": f"بیمار نمونه {i}", "phone": f"0912000{i:04d}"}} for i in range(12)]
        leads = [{"c": "demo.state.leads", "id": f"l{i}", "d": {"id": f"l{i}", "personId": f"p{i}", "receivedDate": "2026-12-01", "source": "دایرکت اینستا" if i < 9 else "پیامک", "owner": "سلمانی", "service": "surgery",
                  "history": [{"text": "نتیجهٔ تماس: نوبت"}] if i < 6 else []}} for i in range(12)]
        self.s.push("t", people + leads)
        self.path = os.path.join(self.tmp.name, "agent.sqlite3")

    def tearDown(self):
        self.tmp.cleanup()

    def test_snapshot_is_aggregate_only(self):
        self.assertGreater(agent.build_snapshot(self.s, self.path), 0)
        dump = "\n".join(sqlite3.connect(self.path).iterdump())
        for bad in ("بیمار نمونه", "0912000", "p1", "l1"):
            self.assertNotIn(bad, dump)

    def test_small_groups_hidden(self):
        agent.build_snapshot(self.s, self.path)
        total = agent.query(self.path, "leads")["rows"]
        self.assertEqual(total, [{"month": "1405/09", "n": 12}])
        by_src = {r["group"]: r for r in agent.query(self.path, "leads", group="source")["rows"]}
        self.assertEqual(by_src["دایرکت اینستا"]["n"], 9)
        self.assertIsNone(by_src["پیامک"]["n"])  # ۳ مورد < ۵
        self.assertTrue(by_src["پیامک"]["hidden"])
        self.assertEqual(agent.query(self.path, "leads_with_result")["rows"][0]["n"], 6)
        with self.assertRaises(ValueError):
            agent.query(self.path, "leads", group="name")
        with self.assertRaises(ValueError):
            agent.query(self.path, "nope")

    def test_gate(self):
        self.assertEqual(agent.Gate(env={}).check("1.1.1.1", "Bearer x")[0], 404)
        g = agent.Gate(env={"CLINIC_AGENT_TOKEN": "s3cret-token", "CLINIC_AGENT_IPS": "10.0.0.5"}, limit=2)
        self.assertEqual(g.check("10.0.0.6", "Bearer s3cret-token")[0], 403)
        self.assertEqual(g.check("10.0.0.5", "Bearer wrong")[0], 401)
        self.assertEqual(g.check("10.0.0.5", "Bearer s3cret-token")[0], 200)
        self.assertEqual(g.check("10.0.0.5", "Bearer s3cret-token")[0], 200)
        self.assertEqual(g.check("10.0.0.5", "Bearer s3cret-token")[0], 429)


if __name__ == "__main__":
    unittest.main()
