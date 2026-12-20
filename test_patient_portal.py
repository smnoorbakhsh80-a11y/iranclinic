"""پنل بیماران: فهرست هش‌شده، ورود با موبایل + کد ملی، قفل، نشست، درخواست و بارگذاری. فقط دادهٔ ساختگی در پوشهٔ موقت."""
import base64, http.cookiejar, json, os, subprocess, sys, tempfile, time, unittest, urllib.error, urllib.request
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import auth
import patient_portal as pp


def fake_nid(prefix):
    s = sum(int(prefix[i]) * (10 - i) for i in range(9)) % 11
    return prefix + str(s if s < 2 else 11 - s)


NID = fake_nid("001234567")
PHONE = "09120000001"
ENTRY = {"id": "P-1", "phone": PHONE, "nid": NID, "view": {"name": "آزمون", "appointments": [], "club": {"points": 10}}}


class Model(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.TemporaryDirectory()
        self.p = pp.PatientPortal(self.dir.name)

    def tearDown(self):
        self.dir.cleanup()

    def test_directory_stores_no_plain_identifiers(self):
        self.assertEqual(self.p.sync([ENTRY, {"id": "bad", "phone": "123", "nid": "1111111111", "view": {}}]), {"saved": 1, "skipped": 1})
        raw = (self.p.path).read_bytes()
        self.assertNotIn(PHONE.encode(), raw)
        self.assertNotIn(NID.encode(), raw)
        self.assertEqual(oct(os.stat(self.p.path).st_mode & 0o777), "0o600")
        self.assertEqual(oct(os.stat(self.p.folder / "patient_portal.key").st_mode & 0o777), "0o600")

    def test_login_normalizes_and_locks(self):
        self.p.sync([ENTRY])
        token = self.p.login("+98 912 000 0001", "۰" + NID[1:].translate(str.maketrans("0123456789", "۰۱۲۳۴۵۶۷۸۹")), "ip1")
        self.assertEqual(self.p.session(token), "P-1")
        self.assertEqual(self.p.me("P-1")["name"], "آزمون")
        for _ in range(pp.MAX_FAILURES_PHONE):
            with self.assertRaises(pp.PortalError):
                self.p.login(PHONE, fake_nid("009999999"), "ip2")
        with self.assertRaises(pp.PortalError) as e:
            self.p.login(PHONE, NID, "ip2")
        self.assertEqual(e.exception.status, 429, "correct code is refused during the lock (same IP)")

    def test_ip_lock_across_phones(self):
        for i in range(pp.MAX_FAILURES_IP):
            with self.assertRaises(pp.PortalError):
                self.p.login(f"0912{i:07d}", NID, "attacker")
        self.p.sync([ENTRY])
        with self.assertRaises(pp.PortalError) as e:
            self.p.login(PHONE, NID, "attacker")
        self.assertEqual(e.exception.status, 429)

    def test_session_ends_when_removed_or_idle(self):
        self.p.sync([ENTRY])
        token = self.p.login(PHONE, NID, "ip")
        self.p.db.execute("UPDATE sessions SET seen=seen-?", (pp.IDLE_SECONDS + 1,))
        self.assertIsNone(self.p.session(token))
        token = self.p.login(PHONE, NID, "ip")
        self.assertEqual(self.p.session(token), "P-1")

    def test_sync_never_removes(self):
        """بند ۱۷: هیچ بیماری از فهرست پنل حذف نمی‌شود؛ sync با فهرست خالی یا remove ردیفی کم نمی‌کند."""
        self.p.sync([ENTRY, dict(ENTRY, id="P-2", phone="09120000002", nid=fake_nid("001234568"))])
        self.p.sync([], remove=["P-1", "P-2"])
        self.assertEqual(len(self.p.sync_state()), 2)

    def test_phone_forms(self):
        """بند ۶: ۰۹۱۲ رایج، +۹۸، ۰۰۹۸ و ۹۸ بدون + همه به ۰۹ تبدیل می‌شوند."""
        for raw in ("09121234567", "+989121234567", "00989121234567", "989121234567", "9121234567", "۰۹۱۲ ۱۲۳ ۴۵۶۷"):
            self.assertEqual(pp.norm_phone(raw), "09121234567", raw)

    def test_phone_lock_is_per_ip(self):
        """قفل شماره روی «شماره + IP»: مهاجم از IP دیگر نمی‌تواند بیمار را قفل کند."""
        self.p.sync([ENTRY])
        for _ in range(pp.MAX_FAILURES_PHONE):
            with self.assertRaises(pp.PortalError):
                self.p.login(PHONE, fake_nid("009999999"), "attacker")
        self.assertEqual(self.p.session(self.p.login(PHONE, NID, "home")), "P-1")

    def test_past_dates_rejected(self):
        import datetime
        self.p.sync([ENTRY])
        with self.assertRaises(pp.PortalError):
            self.p.add_request("P-1", "booking", {"service": "surgery", "day": "2020-01-01"})
        today, _ = pp.tehran_now()
        with self.assertRaises(pp.PortalError):
            self.p.add_request("P-1", "booking", {"service": "surgery", "day": today, "time": "00:00"})

    def test_sms_code_only_on_new_device(self):
        self.p.sync([ENTRY]); sent = []
        out = self.p.begin(PHONE, NID, "ip", None, lambda ph, code: sent.append((ph, code)))
        self.assertIn("challenge", out); self.assertEqual(sent[0][0], PHONE)
        self.assertNotIn(sent[0][1], json.dumps(self.p.db.execute("SELECT * FROM otps").fetchall()), "code is stored only as HMAC")
        with self.assertRaises(pp.PortalError):
            self.p.verify(out["challenge"], "000000" if sent[0][1] != "000000" else "111111", "ip")
        token, device = self.p.verify(out["challenge"], sent[0][1], "ip")
        self.assertEqual(self.p.session(token), "P-1")
        with self.assertRaises(pp.PortalError):
            self.p.verify(out["challenge"], sent[0][1], "ip")  # one-time
        again = self.p.begin(PHONE, NID, "ip", device, lambda ph, code: sent.append((ph, code)))
        self.assertIn("token", again); self.assertEqual(len(sent), 1, "trusted device: no new SMS")
        self.p.db.execute("UPDATE devices SET expires=0")
        self.assertIn("challenge", self.p.begin(PHONE, NID, "ip", device, lambda ph, code: sent.append((ph, code))), "trust ends after 30 days")

    def test_sms_code_tries_and_sender_failure(self):
        self.p.sync([ENTRY]); sent = []
        out = self.p.begin(PHONE, NID, "ip", None, lambda ph, code: sent.append(code))
        wrong = "000000" if sent[0] != "000000" else "111111"
        for _ in range(pp.OTP_TRIES):
            with self.assertRaises(pp.PortalError):
                self.p.verify(out["challenge"], wrong, "ip")
        with self.assertRaises(pp.PortalError):
            self.p.verify(out["challenge"], sent[0], "ip")  # burned after 5 wrong tries
        def boom(ph, code): raise RuntimeError("gateway down")
        with self.assertRaises(pp.PortalError) as e:
            self.p.begin(PHONE, NID, "ip", None, boom)
        self.assertEqual(e.exception.status, 503)
        with self.assertRaises(pp.PortalError) as e:
            self.p.begin(PHONE, fake_nid("009999999"), "ip", None, lambda ph, code: sent.append(code))
        self.assertEqual(e.exception.status, 401)

    def test_requests_validated_and_capped(self):
        self.p.sync([ENTRY])
        with self.assertRaises(pp.PortalError):
            self.p.add_request("P-1", "booking", {"service": "unknown"})
        import datetime
        future = (datetime.date.today() + datetime.timedelta(days=5)).isoformat()
        rid = self.p.add_request("P-1", "booking", {"service": "surgery", "day": future, "part": "صبح", "note": "x" * 900})
        req = self.p.requests()[0]
        self.assertEqual((req["id"], req["service"], len(req["note"])), (rid, "surgery", 300))
        for _ in range(pp.MAX_OPEN_REQUESTS - 1):
            self.p.add_request("P-1", "booking", {"service": "nutrition"})
        with self.assertRaises(pp.PortalError):
            self.p.add_request("P-1", "booking", {"service": "nutrition"})
        self.p.update_request(rid, "done", "reception")
        self.assertEqual(self.p.me("P-1")["requests"][-1]["status"], "done")

    def test_direct_booking_locks_slot_and_cancels_before_24h(self):
        """فاز C: نوبت مستقیم همان لحظه ثبت می‌شود، ساعت را از فهرست برمی‌دارد، سقف دو نوبت دارد و تا ۲۴ ساعت قبل لغو می‌شود."""
        import datetime
        from unittest import mock
        other = dict(ENTRY, id="P-2", phone="09120000002", nid=fake_nid("001234568"))
        self.p.sync([ENTRY, other])
        day = (datetime.date.today() + datetime.timedelta(days=3)).isoformat()
        past = (datetime.date.today() - datetime.timedelta(days=1)).isoformat()
        self.p.set_slots([{"service": "surgery", "day": day, "time": t, "place": "مطب"} for t in ("10:00", "10:30", "11:00")]
                         + [{"service": "surgery", "day": past, "time": "10:00"}])
        rec = self.p.book("P-1", "surgery", day, "10:00")
        self.assertEqual(rec["status"], "booked")
        with self.assertRaises(pp.PortalError) as e:
            self.p.book("P-2", "surgery", day, "10:00")
        self.assertEqual(e.exception.status, 409)
        self.assertNotIn("10:00", [x["time"] for x in self.p.me("P-2")["slots"]])
        with self.assertRaises(pp.PortalError):
            self.p.book("P-1", "surgery", past, "10:00")
        with self.assertRaises(pp.PortalError):
            self.p.book("P-1", "bad", day, "10:30")
        self.p.book("P-1", "surgery", day, "10:30")
        with self.assertRaises(pp.PortalError) as e:
            self.p.book("P-1", "surgery", day, "11:00")
        self.assertEqual(e.exception.status, 429)
        mine = self.p.me("P-1")["bookings"]
        self.assertEqual([b["time"] for b in mine], ["10:00", "10:30"])
        self.assertTrue(all(b["canCancel"] for b in mine))
        with self.assertRaises(pp.PortalError) as e:
            self.p.cancel("P-2", rec["id"])
        self.assertEqual(e.exception.status, 404)
        with mock.patch.object(pp, "cancellable", return_value=False):
            with self.assertRaises(pp.PortalError) as e:
                self.p.cancel("P-1", rec["id"])
            self.assertEqual(e.exception.status, 409)
        self.assertEqual(self.p.cancel("P-1", rec["id"])["status"], "cancelled")
        self.assertIn("10:00", [x["time"] for x in self.p.me("P-2")["slots"]])
        self.assertEqual(self.p.book("P-2", "surgery", day, "10:00")["status"], "booked")
        with self.assertRaises(pp.PortalError):
            self.p.cancel("P-1", rec["id"])

    def test_postop_visit_books_only_inside_open_window(self):
        """فاز C: ویزیت بعد از عمل فقط داخل بازهٔ یک ویزیت انجام‌نشده رزرو می‌شود."""
        import datetime
        d = lambda n: (datetime.date.today() + datetime.timedelta(days=n)).isoformat()
        view = {"name": "آزمون", "postop": {"since": d(-40), "steps": [
            {"label": "ویزیت دو هفته", "from": d(-30), "to": d(-17), "done": True},
            {"label": "ویزیت یک‌ونیم ماه", "from": d(-2), "to": d(10), "done": False},
            {"label": "ویزیت سه ماه", "from": d(40), "to": d(53), "done": False}]}}
        self.p.sync([dict(ENTRY, view=view)])
        self.p.set_slots([{"service": "postop", "day": d(n), "time": "09:00"} for n in (3, 20, 45)])
        with self.assertRaises(pp.PortalError):
            self.p.book("P-1", "postop", d(20), "09:00")
        self.assertEqual(self.p.book("P-1", "postop", d(3), "09:00")["status"], "booked")
        self.assertEqual(self.p.book("P-1", "postop", d(45), "09:00")["status"], "booked", "later window is open for booking too")
        self.assertTrue(self.p.postop_window("P-1", d(0)))
        self.assertFalse(self.p.postop_window("P-1", d(-20)), "done step's window does not count")
        self.assertFalse(self.p.postop_window("P-2", d(3)))

    def test_journey_weight_habits_and_streak(self):
        """فاز C، مسیر من: وزن و چک‌لیست فقط امروز یا دیروز؛ زنجیره روزهای پیاپی با دست‌کم سه عادت است."""
        import datetime
        self.p.sync([ENTRY])
        today = datetime.date.fromisoformat(pp.tehran_now()[0])
        iso = lambda n: (today - datetime.timedelta(days=n)).isoformat()
        self.assertEqual(self.p.log_day("P-1", "98/5")["weight"], 98.5)
        for bad in ("abc", "12", "400"):
            with self.assertRaises(pp.PortalError):
                self.p.log_day("P-1", bad)
        with self.assertRaises(pp.PortalError):
            self.p.log_day("P-1", 90, day=iso(3))
        rec = self.p.log_day("P-1", habits=["water", "walk", "nope", "protein"])
        self.assertEqual((rec["weight"], rec["habits"]), (98.5, ["protein", "walk", "water"]), "habits keep weight; unknown habit dropped")
        self.assertEqual(self.p.journey("P-1")["streak"], 1)
        self.p.log_day("P-1", habits=["water"], day=iso(1))
        self.assertEqual(self.p.journey("P-1")["streak"], 1, "yesterday with one habit breaks the chain")
        self.p.log_day("P-1", habits=["water", "walk", "slow"], day=iso(1))
        self.assertEqual(self.p.journey("P-1")["streak"], 2)
        self.p.log_day("P-1", habits=[])
        self.assertEqual(self.p.journey("P-1")["streak"], 1, "today not finished yet: count from yesterday")
        me = self.p.me("P-1")
        self.assertEqual(len(me["journey"]["days"]), 2)
        self.assertEqual(self.p.journey("P-2")["days"], [], "each patient sees only own journey")

    def test_message_to_support(self):
        self.p.sync([ENTRY])
        with self.assertRaises(pp.PortalError):
            self.p.add_request("P-1", "message", {"topic": "food", "text": " "})
        rid = self.p.add_request("P-1", "message", {"topic": "hack", "text": "سؤال دربارهٔ رژیم"})
        mine = self.p.me("P-1")["requests"]
        self.assertEqual((mine[0]["id"], mine[0]["kind"], mine[0]["topic"]), (rid, "message", "other"))
        self.assertIn(rid, [x["id"] for x in self.p.requests("new")])

    def test_porsline_surveys_follow_patient_stage(self):
        """نظرسنجی پرس‌لاین: فقط نشانی پرس‌لاین؛ بیمار بعد از عمل نظرسنجی بازهٔ خودش و آمپول/زیبایی فقط بیمار همان خدمت."""
        import datetime
        with self.assertRaises(pp.PortalError):
            self.p.set_surveys({"general": "https://evil.example/porsline.ir/x"})
        links = {k: f"https://survey.porsline.ir/s/{k}" for k in pp.SURVEYS}
        self.assertEqual(self.p.set_surveys(dict(links, nope="https://survey.porsline.ir/s/x"))["saved"], 6)
        today = datetime.date.fromisoformat(pp.tehran_now()[0])
        since = lambda n: (today - datetime.timedelta(days=n)).isoformat()
        keys = lambda view: [x["key"] for x in self.p.surveys_for(view)]
        self.assertEqual(keys({"postop": {"since": since(10)}}), ["postop14", "general"])
        self.assertEqual(keys({"postop": {"since": since(40)}, "ampoule": {"doses": []}}), ["postop90", "ampoule", "general"])
        self.assertEqual(keys({"postop": {"since": since(200)}, "beauty": {"done": []}}), ["postop270", "beauty", "general"])
        self.assertEqual(keys({"postop": {"since": since(400)}}), ["general"])
        self.p.set_surveys({"postop14": links["postop14"]})
        self.assertEqual(keys({}), [], "unset links are not shown")
        self.p.sync([dict(ENTRY, view={"name": "آزمون", "postop": {"since": since(3), "steps": []}})])
        self.assertEqual([x["url"] for x in self.p.me("P-1")["surveys"]], [links["postop14"]])

    def test_cancel_window_is_24_hours_tehran_time(self):
        # ۰۶:۳۰ به وقت جهانی = ۱۰:۰۰ تهران
        import calendar
        now = calendar.timegm((2026, 1, 1, 6, 30, 0))
        self.assertEqual(pp.tehran_now(now), ("2026-01-01", "10:00"))
        self.assertTrue(pp.cancellable("2026-01-02", "10:00", now))
        self.assertFalse(pp.cancellable("2026-01-02", "09:59", now))
        self.assertFalse(pp.cancellable("bad", "10:00", now))

    def test_site_booking_hold_limits_cancel_and_expiry(self):
        """نوبت‌گیری از سایت: ساعت خالی دیده می‌شود، درخواست ساعت را نگه می‌دارد، تله و سقف‌ها کار می‌کنند، لغو ساعت را آزاد می‌کند و بعد از ۴۸ ساعت خودکار آزاد می‌شود."""
        import datetime
        day = (datetime.date.today() + datetime.timedelta(days=3)).isoformat()
        self.p.set_slots([{"service": "surgery", "day": day, "time": t, "place": "مطب"} for t in ("10:00", "10:30", "11:00", "11:30")] + [{"service": "postop", "day": day, "time": "09:00"}])
        shown = self.p.site_slots()
        self.assertEqual({x["service"] for x in shown["items"]}, {"surgery"})  # ویزیت بعد از عمل در سایت نیست
        self.assertEqual(len(shown["items"]), 4)
        self.assertNotIn("person", json.dumps(shown))
        bad = [("", PHONE, "surgery"), ("علی رضایی", "123", "surgery"), ("علی رضایی", PHONE, "postop")]
        for name, phone, svc in bad:
            with self.assertRaises(pp.PortalError):
                self.p.site_book("1.1.1.1", name, phone, svc, day, "10:00")
        trap = self.p.site_book("1.1.1.1", "ربات", PHONE, "surgery", day, "10:00", "", "http://x")
        self.assertEqual(trap["id"], "ok")
        self.assertEqual(len(self.p.site_slots()["items"]), 4)  # تله چیزی نگه نمی‌دارد
        out = self.p.site_book("1.1.1.1", "علی رضایی", PHONE, "surgery", day, "10:00", "تماس عصر")
        self.assertEqual(len(self.p.site_slots()["items"]), 3)
        with self.assertRaises(pp.PortalError) as c:
            self.p.site_book("2.2.2.2", "نفر دیگر", "09120000009", "surgery", day, "10:00")
        self.assertEqual(c.exception.status, 409)
        self.p.site_book("1.1.1.1", "علی رضایی", PHONE, "surgery", day, "10:30")
        with self.assertRaises(pp.PortalError) as c:  # سقف دو درخواست باز برای یک شماره
            self.p.site_book("3.3.3.3", "علی رضایی", PHONE, "surgery", day, "11:00")
        self.assertEqual(c.exception.status, 429)
        rows = self.p.site_requests()
        self.assertEqual(len(rows), 2)
        self.p.site_update(out["id"], "cancelled", "reception")
        self.assertEqual(len(self.p.site_slots()["items"]), 3)  # ساعت آزاد شد
        with self.assertRaises(pp.PortalError):
            self.p.site_update(out["id"], "confirmed")
        other = [r for r in rows if r["id"] != out["id"]][0]
        self.p.db.execute("UPDATE site_bookings SET created=? WHERE id=?", (time.time() - 49 * 3600, other["id"]))
        self.p.db.commit()
        self.assertEqual(len(self.p.site_slots()["items"]), 4)  # بعد از ۴۸ ساعت خودکار آزاد شد
        self.assertEqual(self.p.site_requests("expired")[0]["id"], other["id"])

    def test_site_claim_marks_crm_once(self):
        """ثبت خودکار در CRM برای هر درخواست سایت فقط یک بار برداشته می‌شود."""
        import datetime
        day = (datetime.date.today() + datetime.timedelta(days=3)).isoformat()
        self.p.set_slots([{"service": "surgery", "day": day, "time": "10:00"}])
        out = self.p.site_book("1.1.1.1", "علی رضایی", PHONE, "surgery", day, "10:00")
        self.assertFalse(self.p.site_requests()[0]["crm"])
        self.assertTrue(self.p.site_claim(out["id"]))
        self.assertFalse(self.p.site_claim(out["id"]))
        self.assertTrue(self.p.site_requests()[0]["crm"])

    def test_patient_picks_published_slot_once(self):
        """دور هشتم: بیمار از زمان‌های خالیِ منتشرشده انتخاب می‌کند؛ یک زمان به دو نفر نمی‌رسد و تأیید فقط یک بار ثبت می‌شود."""
        import datetime
        other = dict(ENTRY, id="P-2", phone="09120000002", nid=fake_nid("001234568"))
        self.p.sync([ENTRY, other])
        day = (datetime.date.today() + datetime.timedelta(days=3)).isoformat()
        saved = self.p.set_slots([{"service": "surgery", "day": day, "time": "10:00", "place": "مطب"},
                                  {"service": "surgery", "day": day, "time": "10:30", "place": "مطب"},
                                  {"service": "bad", "day": day, "time": "11:00"}])
        self.assertEqual(saved, {"saved": 2})
        self.assertEqual(len(self.p.me("P-1")["slots"]), 2)
        rid = self.p.add_request("P-1", "booking", {"service": "surgery", "day": day, "time": "10:00"})
        self.assertEqual([x["time"] for x in self.p.me("P-2")["slots"]], ["10:30"])
        with self.assertRaises(pp.PortalError):
            self.p.add_request("P-2", "booking", {"service": "surgery", "day": day, "time": "10:00"})
        self.p.update_request(rid, "done", "پنل", "ثبت شد", expect="new")
        with self.assertRaises(pp.PortalError):
            self.p.update_request(rid, "rejected", "پنل", "", expect="new")


class Server(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.dir = tempfile.TemporaryDirectory()
        env = {**os.environ, "CLINIC_PORTAL_DATA": cls.dir.name}
        store = auth.UserStore(cls.dir.name)
        cls.pw = {u: p for u, _, _, p in store.init_roster()}
        cls.port = 8767
        cls.proc = subprocess.Popen([sys.executable, "server.py", "--port", str(cls.port)], env=env, cwd=os.path.dirname(os.path.abspath(__file__)), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        for _ in range(50):
            try:
                urllib.request.urlopen(f"http://127.0.0.1:{cls.port}/api/auth/me", timeout=1)
                break
            except Exception:
                time.sleep(0.2)

    @classmethod
    def tearDownClass(cls):
        cls.proc.terminate()
        cls.proc.wait(5)
        cls.dir.cleanup()

    def client(self):
        op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))

        def call(path, body=None):
            req = urllib.request.Request(f"http://127.0.0.1:{self.port}{path}", data=json.dumps(body).encode() if body is not None else None,
                                         headers={"Content-Type": "application/json", "Origin": f"http://127.0.0.1:{self.port}", "Host": f"127.0.0.1:{self.port}"})
            try:
                r = op.open(req, timeout=5)
                raw = r.read()
                return r.status, json.loads(raw) if r.headers.get_content_type() == "application/json" else raw
            except urllib.error.HTTPError as e:
                return e.code, json.loads(e.read() or b"{}")
        return call

    def test_reports_closed_and_automation_manager_only(self):
        anon = self.client()
        for path in ("/api/dashboard", "/api/marketing", "/api/benchmark", "/api/beauty", "/api/automation"):
            self.assertEqual(anon(path)[0], 401, path)
        sales = self.staff("mohseni")
        self.assertEqual(sales("/api/automation")[0], 403)
        self.assertEqual(sales("/api/automation/run", {"job": "anomaly"})[0], 403)
        m = self.staff("noorbakhsh")
        st, body = m("/api/automation")
        self.assertEqual(st, 200)
        jobs = {j["job"]: j for j in body["jobs"]}
        self.assertFalse(jobs["appointment_reminders"]["live"])  # پیامک بیمار آزمایشی شروع می‌شود
        self.assertEqual(m("/api/automation/config", {"job": "anomaly", "enabled": False})[1]["enabled"], False)
        self.assertEqual(m("/api/automation/run", {"job": "lead_escalation"})[1]["status"], "ok")
        self.assertEqual(m("/api/automation/run", {"job": "nope"})[0], 400)

    def staff(self, username):
        c = self.client()
        c("/api/auth/login", {"username": username, "password": self.pw[username]})
        if self.pw[username] != "Pazirsh-Kalinik-1405":
            c("/api/auth/password", {"old": self.pw[username], "new": "Pazirsh-Kalinik-1405"})
            self.pw[username] = "Pazirsh-Kalinik-1405"  # ورود دوبارهٔ همین کاربر در آزمون بعدی
            c("/api/auth/login", {"username": username, "password": self.pw[username]})
        return c

    def test_flow(self):
        patient = self.client()
        self.assertEqual(patient("/api/patient/me")[0], 401)
        self.assertEqual(patient("/api/patient/sync", {"entries": [ENTRY]})[0], 403, "patients and strangers cannot publish the directory")
        sales = self.staff("salmani")
        self.assertEqual(sales("/api/patient/requests")[0], 200, "call center books appointments")
        reception = self.staff("reception") if "reception" in self.pw else sales
        self.assertEqual(reception("/api/patient/sync", {"entries": [ENTRY]})[1]["saved"], 1)
        self.assertEqual(patient("/api/patient/login", {"phone": PHONE, "nid": fake_nid("001234560")})[0], 401)
        self.assertEqual(patient("/api/patient/login", {"phone": PHONE, "nid": NID})[0], 200)
        st, me = patient("/api/patient/me")
        self.assertEqual((st, me["name"]), (200, "آزمون"))
        self.assertEqual(patient("/api/auth/users")[0], 403, "patient cookie gives no staff access")
        self.assertEqual(patient("/api/patient/requests")[0], 403)
        self.assertEqual(patient("/api/patient/request", {"service": "surgery"})[0], 200)
        bad = {"mime": "image/png", "contentBase64": base64.b64encode(b"<html>").decode(), "docType": "blood"}
        self.assertEqual(patient("/api/patient/upload", bad)[0], 400)
        word = {"mime": "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "contentBase64": base64.b64encode(b"PK\x03\x04xx").decode()}
        self.assertEqual(patient("/api/patient/upload", word)[0], 400, "patients upload only PDF or images")
        good = {"mime": "application/pdf", "contentBase64": base64.b64encode(b"%PDF-1.4 test").decode(), "docType": "blood", "fileName": "../../a.pdf"}
        self.assertEqual(patient("/api/patient/upload", good)[0], 200)
        reqs = sales("/api/patient/requests")[1]
        self.assertEqual([r["kind"] for r in reqs], ["doc", "booking"])
        self.assertNotIn("/", reqs[0]["fileName"])
        self.assertNotIn("fileId", json.dumps(patient("/api/patient/me")[1]), "patient never sees storage ids")
        self.assertEqual(patient("/api/patient/logout", {})[0], 200)
        self.assertEqual(patient("/api/patient/me")[0], 401)

    def test_survey_links_manager_only(self):
        sales = self.staff("salmani")
        self.assertEqual(sales("/api/patient/surveys", {"items": {"general": "https://survey.porsline.ir/s/a"}})[0], 403)
        m = self.staff("noorbakhsh")
        self.assertEqual(m("/api/patient/surveys", {"items": {"general": "https://survey.porsline.ir/s/a"}})[1]["saved"], 1)
        self.assertEqual(sales("/api/patient/surveys")[1]["items"], {"general": "https://survey.porsline.ir/s/a"})

    def test_direct_booking_reaches_staff_panel(self):
        """فاز C: نوبتِ مستقیمِ بیمار همان لحظه در نوبت‌های پنل و هشدار پذیرش می‌نشیند؛ لغو هم همین‌طور."""
        import datetime
        other = dict(ENTRY, id="P-9", phone="09120000009", nid=fake_nid("001234569"))
        reception = self.staff("salmani")
        self.assertEqual(reception("/api/patient/sync", {"entries": [ENTRY, other]})[0], 200)
        day = (datetime.date.today() + datetime.timedelta(days=4)).isoformat()
        self.assertEqual(reception("/api/patient/slots", {"items": [{"service": "surgery", "day": day, "time": "12:00", "place": "مطب"}]})[0], 200)
        patient = self.client()
        self.assertEqual(patient("/api/patient/book", {"service": "surgery", "day": day, "time": "12:00"})[0], 401)
        self.assertEqual(patient("/api/patient/login", {"phone": other["phone"], "nid": other["nid"]})[0], 200)
        st, body = patient("/api/patient/book", {"service": "surgery", "day": day, "time": "12:00"})
        self.assertEqual((st, body["status"]), (200, "booked"))
        self.assertEqual(patient("/api/patient/book", {"service": "surgery", "day": day, "time": "12:00"})[0], 409)
        self.assertEqual([b["time"] for b in patient("/api/patient/me")[1]["bookings"]], ["12:00"])
        m = self.staff("noorbakhsh")
        rows = m("/api/store/pull?since=0")[1]
        rows = rows.get("changes", rows.get("items", [])) if isinstance(rows, dict) else rows
        appt = next(r for r in rows if r.get("c") == "demo.state.appointments" and r.get("id") == f"pp-{body['id']}")
        self.assertEqual((appt["d"]["status"], appt["d"]["date"], appt["d"]["source"]), ("booked", day, "پنل بیمار"))
        alert = next(r for r in rows if r.get("c") == "internal.autoAlerts" and r["id"].startswith(f"pp-alert-{body['id']}"))
        self.assertNotIn(other["phone"], json.dumps(alert, ensure_ascii=False))
        self.assertEqual(patient("/api/patient/cancel", {"id": body["id"]})[1]["status"], "cancelled")
        rows = m("/api/store/pull?since=0")[1]
        rows = rows.get("changes", rows.get("items", [])) if isinstance(rows, dict) else rows
        appt = next(r for r in rows if r.get("c") == "demo.state.appointments" and r.get("id") == f"pp-{body['id']}")
        self.assertEqual(appt["d"]["status"], "cancelled")

    def test_site_cors_only_for_public_site_paths(self):
        """سایت کلینیک فقط به دو مسیر عمومی نوبت‌گیری دسترسی بین‌مبدأ دارد؛ مبدأ دیگر و مسیرهای کارکنان بسته می‌مانند."""
        def go(method, path, origin, body=None):
            req = urllib.request.Request(f"http://127.0.0.1:{self.port}{path}", method=method, data=json.dumps(body).encode() if body is not None else None,
                                         headers={"Content-Type": "application/json", "Origin": origin})
            try:
                r = urllib.request.urlopen(req, timeout=5)
                return r.status, r.headers.get("Access-Control-Allow-Origin"), r.read()
            except urllib.error.HTTPError as e:
                return e.code, e.headers.get("Access-Control-Allow-Origin"), e.read()
        site = "https://doctoriranmanesh.com"
        st, acao, _ = go("OPTIONS", "/api/patient/site-book", site)
        self.assertEqual((st, acao), (204, site))
        st, acao, raw = go("GET", "/api/patient/site-slots", site)
        self.assertEqual((st, acao), (200, site))
        st, acao, raw = go("POST", "/api/patient/site-book", site, {"name": "x"})
        self.assertEqual((st, acao), (400, site))  # از دروازهٔ هم‌مبدأ گذشته و به اعتبارسنجی رسیده
        self.assertEqual(go("OPTIONS", "/api/patient/site-book", "https://evil.example")[0], 403)
        self.assertEqual(go("GET", "/api/patient/site-slots", "https://evil.example")[0], 403)
        self.assertEqual(go("GET", "/api/patient/site-requests", site)[0], 403)
        self.assertEqual(go("POST", "/api/patient/site-requests/update", site, {})[0], 403)


class TehranTodayTest(unittest.TestCase):
    def test_day_boundary(self):
        import calendar
        utc = lambda *a: calendar.timegm(a + (0,))
        self.assertEqual(pp.tehran_now(utc(2026, 12, 19, 20, 29, 0)), ("2026-12-19", "23:59"))
        self.assertEqual(pp.tehran_now(utc(2026, 12, 19, 20, 31, 0)), ("2026-12-20", "00:01"))
        self.assertEqual(pp.tehran_now(utc(2026, 6, 1, 6, 0, 0)), ("2026-06-01", "09:30"))  # بدون ساعت تابستانی


if __name__ == "__main__":
    unittest.main()
