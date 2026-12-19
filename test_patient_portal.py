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
        c("/api/auth/password", {"old": self.pw[username], "new": "Pazirsh-Kalinik-1405"})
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



class TehranTodayTest(unittest.TestCase):
    def test_day_boundary(self):
        import calendar
        utc = lambda *a: calendar.timegm(a + (0,))
        self.assertEqual(pp.tehran_now(utc(2026, 12, 19, 20, 29, 0)), ("2026-12-19", "23:59"))
        self.assertEqual(pp.tehran_now(utc(2026, 12, 19, 20, 31, 0)), ("2026-12-20", "00:01"))
        self.assertEqual(pp.tehran_now(utc(2026, 6, 1, 6, 0, 0)), ("2026-06-01", "09:30"))  # بدون ساعت تابستانی


if __name__ == "__main__":
    unittest.main()
