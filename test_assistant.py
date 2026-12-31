"""دستیار هوشمند: پوشاندن دادهٔ حساس، سقف مصرف، نقش‌ها، جایگزین داخلی و پنهان ماندن کلید. سرویس ساختگی محلی."""
import json
import os
import stat
import tempfile
import threading
import time
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer

import assistant
import store


class Fake(BaseHTTPRequestHandler):
    seen, fail = [], {}

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        Fake.seen.append((body, self.headers["Authorization"]))
        code = Fake.fail.get(body["model"], 200)
        out = {"choices": [{"message": {"content": "<b>پاسخ</b>"}, "finish_reason": "stop"}], "usage": {"prompt_tokens": 1000, "completion_tokens": 500}} if code == 200 else {"error": {"code": "budget_exceeded"}}
        raw = json.dumps(out).encode()
        self.send_response(code)
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def log_message(self, *a):
        pass


class AssistantTest(unittest.TestCase):
    def setUp(self):
        Fake.seen, Fake.fail = [], {}
        self.srv = HTTPServer(("127.0.0.1", 0), Fake)
        threading.Thread(target=self.srv.serve_forever, daemon=True).start()
        self.tmp = tempfile.TemporaryDirectory()
        self.s = store.Store(self.tmp.name)
        self.s.push("t", [{"c": "demo.people", "id": "p1", "d": {"id": "p1", "name": "سارا نمونه‌پور", "phone": "09120000000"}}])
        self.ai = assistant.Assistant(self.s, env={}, base_url=f"http://127.0.0.1:{self.srv.server_port}")

    def tearDown(self):
        self.srv.shutdown()
        self.srv.server_close()
        self.ai.db.close()
        self.tmp.cleanup()

    def on(self, **kw):
        self.ai.save_config({"key": "test-key-000000", "enabled": True, **kw})

    def ask(self, text, user="u", role="callcenter", mode="quick", **kw):
        job = self.ai.ask(user, role, {"mode": mode, "messages": [{"role": "user", "content": text}], **kw}, {"سلمانی"})
        for _ in range(100):
            r = self.ai.result(user, job["job"])
            if r["state"] != "working":
                return r
            time.sleep(0.02)
        self.fail("timeout")

    def test_scrub(self):
        text, n = assistant.scrub("سارا نمونه‌پور، ۰۹۱۲ ۱۲۳ ۴۵۶۷، کد ۰۰۱۲۳۴۵۶۷۸، a@b.com، خانم رضایی؛ فروش ۲,۵۰۰,۰۰۰,۰۰۰ ریال و 3500000000 تومان، می‌شود", ["سارا نمونه پور"])
        for bad in ("سارا", "0912", "4567", "0012345678", "a@b", "رضایی"):
            self.assertNotIn(bad, text)
        for good in ("2,500,000,000", "3500000000", "می‌شود"):
            self.assertIn(good, text)
        self.assertEqual(n, 5)
        self.assertEqual(assistant.scrub("+989121234567")[0], "[شماره]")
        self.assertEqual(assistant.scrub("خانم دکتر گفت بیمار باید بیاید")[1], 0)

    def test_masked_before_sending_and_not_stored(self):
        self.on()
        self.assertEqual(self.ask("سارا نمونه‌پور ۰۹۱۲۰۰۰۰۰۰۰ متن محرمانه")["state"], "done")
        sent = json.dumps(Fake.seen[0][0], ensure_ascii=False)
        self.assertNotIn("سارا", sent)
        self.assertNotIn("0912", sent)
        self.assertNotIn("متن محرمانه", "\n".join(self.ai.db.iterdump()))

    def test_staff_pay_refused(self):
        self.on()
        with self.assertRaises(assistant.AssistantError):
            self.ask("پورسانت سلمانی این ماه چقدر شد؟")
        self.assertEqual(Fake.seen, [])
        self.assertEqual(self.ask("قاعدهٔ پورسانت را ساده بنویس")["state"], "done")

    def test_off_key_and_file_mode(self):
        with self.assertRaises(assistant.AssistantError):
            self.ask("سلام")
        with self.assertRaises(assistant.AssistantError):
            self.ai.save_config({"enabled": True})
        self.on()
        self.assertEqual(stat.S_IMODE(os.stat(self.ai.config_path).st_mode), 0o600)
        for role in ("manager", "callcenter"):
            self.assertNotIn("test-key", json.dumps(self.ai.status("u", role)))
        self.assertNotIn("admin", self.ai.status("u", "callcenter"))

    def test_caps(self):
        self.on(staffCap=100)
        with self.assertRaisesRegex(assistant.AssistantError, "شما پر"):
            self.ask("سلام")
        self.assertEqual(self.ask("سلام", user="m", role="manager")["state"], "done")
        self.assertEqual(self.ai.spent(assistant.month_now()), assistant.cost("quick", 1000, 500))
        self.ai.save_config({"clinicCap": 100})
        with self.assertRaisesRegex(assistant.AssistantError, "کلینیک پر"):
            self.ask("سلام", user="m", role="manager")

    def test_fallback_and_errors(self):
        self.on()
        deep, quick = assistant.MODES["deep"]["model"], assistant.MODES["quick"]["model"]
        Fake.fail = {deep: 503}
        r = self.ask("تحلیل", mode="deep")
        self.assertEqual((r["state"], r["mode"]), ("done", "quick"))
        self.assertIn("داخلی", r["note"])
        before = self.ai.spent(assistant.month_now())
        Fake.fail = {deep: 402, quick: 402}
        r = self.ask("تحلیل", user="v", mode="deep")
        self.assertIn("سقف ماهانهٔ کلید", r["error"])
        self.assertEqual(self.ai.spent(assistant.month_now()), before)  # خطا هزینه نمی‌سازد

    def test_result_is_private_and_stats_gated(self):
        self.on()
        job = self.ai.ask("a", "callcenter", {"mode": "quick", "stats": True, "messages": [{"role": "user", "content": "سلام"}]})["job"]
        with self.assertRaises(assistant.AssistantError):
            self.ai.result("b", job)
        time.sleep(0.2)
        self.assertNotIn("آمار تجمیعی", Fake.seen[0][0]["messages"][0]["content"])
        self.ask("سلام", user="m", role="manager", stats=True)
        self.assertIn("آمار تجمیعی", Fake.seen[1][0]["messages"][0]["content"])

    def test_bad_turns(self):
        self.on()
        for turns in ([], [{"role": "system", "content": "x"}], [{"role": "assistant", "content": "x"}], [{"role": "user", "content": " "}], "x"):
            with self.assertRaises(assistant.AssistantError):
                self.ai.ask("u", "manager", {"mode": "quick", "messages": turns})


if __name__ == "__main__":
    unittest.main()
