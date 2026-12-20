"""کش فایل پایه و فشرده‌سازی: فقط نسخهٔ فعلی در حافظه می‌ماند و هم‌زمانی دو بار ساختن ندارد (دادهٔ ساختگی)."""
import json
import os
import tempfile
import threading
import time
import unittest
from pathlib import Path
from unittest import mock

import server


class AbanCacheTest(unittest.TestCase):
    def setUp(self):
        server._ABAN_PUBLIC_CACHE.clear()
        server._GZ_CACHE.clear()
        self.dir = tempfile.TemporaryDirectory()
        self.path = Path(self.dir.name) / "aban-review.json"
        self.path.write_text(json.dumps({"records": [{"id": "r1"}]}), encoding="utf-8")

    def tearDown(self):
        self.dir.cleanup()

    def test_only_current_version_is_kept(self):
        with mock.patch.object(server.access, "filter_snapshot", side_effect=lambda d, perms: d):
            server._aban_public_body(self.path, "reception", ["reception"])
            server._aban_public_body(self.path, "support", ["support"])
            self.assertEqual(len(server._ABAN_PUBLIC_CACHE), 2)
            future = time.time() + 5
            self.path.write_text(json.dumps({"records": [{"id": "r2"}]}), encoding="utf-8")
            os.utime(self.path, (future, future))
            body = server._aban_public_body(self.path, "reception", ["reception"])
        self.assertIn(b"r2", body)
        self.assertEqual(len(server._ABAN_PUBLIC_CACHE), 1, "old snapshot versions must leave memory")

    def test_parallel_requests_build_once(self):
        calls = []

        def slow(d, perms):
            calls.append(1)
            time.sleep(0.2)
            return d

        with mock.patch.object(server.access, "filter_snapshot", side_effect=slow):
            threads = [threading.Thread(target=server._aban_public_body, args=(self.path, "reception", ["reception"])) for _ in range(4)]
            for t in threads:
                t.start()
            for t in threads:
                t.join()
        self.assertEqual(len(calls), 1)

    def test_gzip_cache_drops_old_versions(self):
        server._gzip_cached(("aban", 1, "all"), b"x" * 5000)
        server._gzip_cached(("aban", 1, "support"), b"y" * 5000)
        server._gzip_cached(("aban", 2, "all"), b"z" * 5000)
        self.assertEqual(sorted(server._GZ_CACHE), [("aban", 2, "all")])


class PullCacheTest(unittest.TestCase):
    def test_new_write_is_never_hidden_by_cache(self):
        import store
        server._PULL_CACHE.clear()
        with tempfile.TemporaryDirectory() as d:
            st = store.Store(d)
            st.push("u1", [{"c": "demo.state.appointments", "id": "a1", "d": {"status": "booked"}}])
            page = lambda: json.loads(server._pull_page((0, st.version(), "m"), lambda: st.pull_json(0, lambda c: True), False))
            self.assertEqual(page()["changes"][0]["d"]["status"], "booked")
            st.push("u1", [{"c": "demo.state.appointments", "id": "a1", "d": {"status": "cancelled"}}])
            self.assertEqual(page()["changes"][0]["d"]["status"], "cancelled")
            st.db.close()


if __name__ == "__main__":
    unittest.main()
