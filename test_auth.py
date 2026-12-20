"""Login, roles and access for the portal (auth.py + real-mode server). Temporary user file only; nothing real."""
import json, os, queue, subprocess, sys, tempfile, time, unittest, urllib.request, urllib.error, http.cookiejar
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import auth


class Model(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.TemporaryDirectory(); self.s = auth.UserStore(self.dir.name)

    def test_roster_hashes_only_and_first_login_must_change(self):
        made = dict((u, pw) for u, _, _, pw in self.s.init_roster())
        self.assertEqual(len(made), len(auth.ROSTER))
        raw = self.s.path.read_text("utf-8")
        self.assertTrue(all(pw not in raw for pw in made.values()), "temporary passwords never written")
        self.assertEqual(oct(os.stat(self.s.path).st_mode & 0o777), "0o600")
        token, user = self.s.login("salmani", made["salmani"], "c1")
        self.assertTrue(user["mustChange"]); self.assertIn("sales", user["perms"]); self.assertNotIn("fin", user["perms"])
        with self.assertRaises(auth.AuthError): self.s.change_password("salmani", made["salmani"], "short1")
        with self.assertRaises(auth.AuthError): self.s.change_password("salmani", made["salmani"], "onlyletterslong")
        self.s.change_password("salmani", made["salmani"], "Sabz-Kalinik-2026")
        self.assertFalse(self.s.public(self.s.users["salmani"])["mustChange"])

    def test_staff_recovery_with_verified_phone_and_single_use(self):
        old = self.s.create("recovery", "آزمون", "recovery", "support")
        self.s.update("recovery", recovery_phone="۰۹۱۲۰۰۰۰۰۰۰")
        token, public = self.s.login("recovery", old, "office")
        self.assertNotIn("recoveryPhone", public)
        self.assertEqual(self.s.managed_users()[0]["recoveryPhone"], "09120000000")
        codes = queue.Queue()
        self.s.begin_recovery("unknown", "office", lambda phone, code: codes.put((phone, code)))
        self.assertTrue(codes.empty())
        self.s.begin_recovery("recovery", "office", lambda phone, code: codes.put((phone, code)))
        phone, code = codes.get(timeout=2)
        self.assertEqual(phone, "09120000000")
        with self.assertRaisesRegex(auth.AuthError, auth.RECOVERY_ERROR):
            self.s.finish_recovery("recovery", "00000000" if code != "00000000" else "00000001", "Reset-Password-1405", "office")
        self.s.finish_recovery("recovery", code, "Reset-Password-1405", "office")
        self.assertIsNone(self.s.session(token, "office"))
        with self.assertRaisesRegex(auth.AuthError, auth.RECOVERY_ERROR):
            self.s.finish_recovery("recovery", code, "Second-Password-1405", "office")
        self.assertFalse(self.s.login("recovery", "Reset-Password-1405", "office")[1]["mustChange"])

    def test_lockout_session_and_disable(self):
        pw = self.s.create("tester", "آزمون", "tester", "support")
        for _ in range(auth.MAX_FAILURES):
            with self.assertRaises(auth.AuthError): self.s.login("tester", "wrong-password", "c")
        with self.assertRaises(auth.AuthError) as e: self.s.login("tester", pw, "c")
        self.assertEqual(e.exception.status, 429)
        self.s.users["tester"]["lockedUntil"] = 0
        token, _ = self.s.login("tester", pw, "c")
        self.assertIsNotNone(self.s.session(token, "c")); self.assertIsNone(self.s.session(token, "other-ip"))
        t2, _ = self.s.login("tester", pw, "c", "browser-a")
        self.assertIsNotNone(self.s.session(t2, "new-ip", "browser-a")); self.assertIsNone(self.s.session(t2, "c", "browser-b"))
        self.s.update("tester", active=False); self.assertIsNone(self.s.session(token, "c"))
        with self.assertRaises(auth.AuthError): self.s.login("nobody", "x", "c")

    def test_ip_spraying_is_blocked(self):
        pw = self.s.create("tester2", "آزمون", "tester2", "support")
        for i in range(auth.MAX_IP_FAILURES):
            with self.assertRaises(auth.AuthError): self.s.login(f"guess{i}", "wrong-password", "sprayer")
        with self.assertRaises(auth.AuthError) as e: self.s.login("tester2", pw, "sprayer")
        self.assertEqual(e.exception.status, 429)
        self.assertTrue(self.s.login("tester2", pw, "office")[0], "other addresses still log in")

    def test_roles_follow_job_descriptions(self):
        p = {r: auth.perms_of(r) for r in auth.ROLES}
        self.assertEqual(p["manager"], ["*"])
        self.assertIn("fin", p["accountant"]); self.assertNotIn("sales", p["accountant"])
        self.assertIn("beauty", p["beauty"]); self.assertNotIn("fin", p["beauty"])
        self.assertIn("doctor", p["room"]); self.assertNotIn("finance-p", p["room"])
        # مالی فقط مدیر، دکتر و دو حسابدار؛ صندوق پذیرش + پذیرش؛ مدارک قبل عمل با کال‌سنتر.
        for r, perms in p.items():
            if "fin" in perms or "finance-p" in perms: self.assertIn(r, {"manager", "owner", "finance_lead", "accountant"})
        self.assertIn("fin-reception", p["reception"]); self.assertIn("preop", p["callcenter"])
        for r in auth.ROLES: self.assertIn("payroll", p[r] if r != "manager" else auth.BASE)
        self.assertIn("fin-reception", p["beauty_reception"])
        self.assertNotIn("fin", p["beauty_reception"])
        self.assertNotIn("fin-reception", p["beauty"])
        legacy = {"role": "beauty", "staffId": "dorsa", "title": "پذیرش و زیبایی"}
        self.assertTrue(auth.allowed(legacy, "fin-reception"))
        self.assertFalse(auth.allowed({**legacy, "staffId": "ghasemi"}, "fin-reception"))


class Server(unittest.TestCase):
    """Real (non-demo) server with a temporary user file: login, forced change, role guard, manager-only users API."""
    @classmethod
    def setUpClass(cls):
        cls.dir = tempfile.TemporaryDirectory(); env = {**os.environ, "CLINIC_PORTAL_DATA": cls.dir.name}
        store = auth.UserStore(cls.dir.name); cls.pw = {u: p for u, _, _, p in store.init_roster()}
        cls.port = 8765
        cls.proc = subprocess.Popen([sys.executable, "server.py", "--port", str(cls.port)], env=env, cwd=os.path.dirname(os.path.abspath(__file__)), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        for _ in range(50):
            try: urllib.request.urlopen(f"http://127.0.0.1:{cls.port}/api/auth/me", timeout=1); break
            except Exception: time.sleep(0.2)

    @classmethod
    def tearDownClass(cls):
        cls.proc.terminate(); cls.proc.wait(5); cls.dir.cleanup()

    def client(self):
        jar = http.cookiejar.CookieJar(); op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
        def call(path, body=None):
            req = urllib.request.Request(f"http://127.0.0.1:{self.port}{path}", data=json.dumps(body).encode() if body is not None else None, headers={"Content-Type": "application/json", "Origin": f"http://127.0.0.1:{self.port}", "Host": f"127.0.0.1:{self.port}"})
            try:
                r = op.open(req, timeout=5); return r.status, json.loads(r.read() or b"{}")
            except urllib.error.HTTPError as e:
                return e.code, json.loads(e.read() or b"{}")
        return call

    def test_login_change_and_guard(self):
        c = self.client()
        self.assertEqual(c("/api/auth/me")[1]["authenticated"], False)
        self.assertEqual(c("/api/auth/login", {"username": "salmani", "password": "wrong"})[0], 401)
        st, body = c("/api/auth/login", {"username": "salmani", "password": self.pw["salmani"]}); self.assertEqual(st, 200); self.assertTrue(body["user"]["mustChange"])
        self.assertEqual(c("/api/auth/users")[0], 403, "staff cannot list users")
        self.assertEqual(c("/api/auth/password", {"old": self.pw["salmani"], "new": "Abi-Kalinik-1405"})[0], 200)
        me = c("/api/auth/me")[1]; self.assertTrue(me["authenticated"]); self.assertEqual(me["user"]["staffId"], "salmani"); self.assertNotIn("hash", json.dumps(me))
        self.assertEqual(c("/api/integrations/site/uploads")[0], 401, "call center has no reception access")
        m = self.client(); m("/api/auth/login", {"username": "noorbakhsh", "password": self.pw["noorbakhsh"]}); m("/api/auth/password", {"old": self.pw["noorbakhsh"], "new": "Modir-Kalinik-1405"})
        st, users = m("/api/auth/users"); self.assertEqual(st, 200); self.assertTrue(all("hash" not in u and "salt" not in u for u in users))
        st, r = m("/api/auth/users/reset", {"username": "salmani"}); self.assertEqual(st, 200); self.assertEqual(len(r["tempPassword"]), 16)
        self.assertEqual(c("/api/auth/me")[1]["authenticated"], False, "reset ends the old session")
        self.assertEqual(m("/api/auth/users/update", {"username": "noorbakhsh", "active": False})[0], 400, "manager cannot disable himself")

    def test_reception_save_checks_role_and_versions_without_overwriting(self):
        reception = self.client()
        self.assertEqual(reception("/api/auth/login", {"username": "dorsa", "password": self.pw["dorsa"]})[0], 200)
        self.assertEqual(reception("/api/auth/password", {"old": self.pw["dorsa"], "new": "Paziresh-Kalinik-1405"})[0], 200)
        self.assertIn("fin-reception", reception("/api/auth/me")[1]["user"]["perms"])
        choices = [
            {"c": "demo.state.receptions", "id": "test-reception", "d": {"id": "test-reception"}, "bv": 0},
            {"c": "fin.synced", "id": "reception-invoice:test-reception", "d": "test-voucher", "bv": 0},
            {"c": "fin.vouchers", "id": "test-voucher", "d": {"id": "test-voucher"}, "bv": 0},
        ]
        payload = {"receptionCorrection": True, "changes": choices}
        self.assertEqual(reception("/api/store/push", payload)[1]["saved"], 3)
        self.assertEqual(reception("/api/store/push", payload)[0], 409)
        restricted = {"c": "fin.payrollConfig", "id": "test", "d": {"base": 100}, "bv": 0}
        self.assertEqual(reception("/api/store/push", {"changes": [restricted]})[1]["saved"], 0)
        hr = {"c": "hr.profiles", "id": "test", "d": {"title": "test"}, "bv": 0}
        self.assertEqual(reception("/api/store/push", {"changes": [hr]})[1]["saved"], 0)


if __name__ == "__main__":
    unittest.main()
