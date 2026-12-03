"""Login, roles and access for the portal (auth.py + real-mode server). Temporary user file only; nothing real."""
import json, os, subprocess, sys, tempfile, time, unittest, urllib.request, urllib.error, http.cookiejar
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

    def test_lockout_session_and_disable(self):
        pw = self.s.create("tester", "آزمون", "tester", "support")
        for _ in range(auth.MAX_FAILURES):
            with self.assertRaises(auth.AuthError): self.s.login("tester", "wrong-password", "c")
        with self.assertRaises(auth.AuthError) as e: self.s.login("tester", pw, "c")
        self.assertEqual(e.exception.status, 429)
        self.s.users["tester"]["lockedUntil"] = 0
        token, _ = self.s.login("tester", pw, "c")
        self.assertIsNotNone(self.s.session(token, "c")); self.assertIsNone(self.s.session(token, "other-ip"))
        self.s.update("tester", active=False); self.assertIsNone(self.s.session(token, "c"))
        with self.assertRaises(auth.AuthError): self.s.login("nobody", "x", "c")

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


if __name__ == "__main__":
    unittest.main()
