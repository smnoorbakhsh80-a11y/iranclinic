"""ملی پیامک: حالت sandbox، اعتبارسنجی، ساخت درخواست، و خطاها — بدون هیچ تماس شبکه‌ای و بدون کلید واقعی."""
import io
import json
import os
import unittest
import urllib.error
from unittest import mock

import integrations

ENV = {"CLINIC_SMS_PROVIDER": "melipayamak", "CLINIC_SMS_USER": "demo-user", "CLINIC_SMS_KEY": "SECRET-KEY-123",
       "CLINIC_SMS_SENDER_SERVICE": "30001111", "CLINIC_SMS_SENDER_PROMO": "50002222"}
PAY = {"to": "09120000000", "text": "آزمایش", "line": "line-service"}


class FakeResp(io.BytesIO):
    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False


def resp(obj):
    return FakeResp(json.dumps(obj).encode() if not isinstance(obj, bytes) else obj)


class MelipayamakTest(unittest.TestCase):
    def setUp(self):
        p = mock.patch.dict(os.environ, ENV, clear=False)
        p.start()
        self.addCleanup(p.stop)
        for k in ("CLINIC_SMS_SANDBOX", "CLINIC_SMS_URL"):
            os.environ.pop(k, None)

    def test_sandbox_never_touches_network(self):
        os.environ["CLINIC_SMS_SANDBOX"] = "1"
        with mock.patch("integrations.urllib.request.urlopen", side_effect=AssertionError("network used")) as m:
            out = integrations.send_sms(PAY)
        self.assertEqual(out, {"status": "sent", "id": "sandbox", "provider": "melipayamak"})
        m.assert_not_called()

    def test_sandbox_still_requires_config(self):
        os.environ["CLINIC_SMS_SANDBOX"] = "1"
        os.environ.pop("CLINIC_SMS_USER")
        with self.assertRaises(integrations.IntegrationError):
            integrations.send_sms(PAY)

    def test_validation_rejects_bad_input_before_any_request(self):
        bad = [dict(PAY, to="9120000000"), dict(PAY, to="09abc"), dict(PAY, text=""), dict(PAY, text="x" * 701), dict(PAY, line="other")]
        with mock.patch("integrations.urllib.request.urlopen", side_effect=AssertionError("network used")):
            for payload in bad:
                with self.assertRaises(integrations.IntegrationError):
                    integrations.send_sms(payload)

    def test_missing_config_names(self):
        for k in ("CLINIC_SMS_USER", "CLINIC_SMS_KEY", "CLINIC_SMS_SENDER_SERVICE"):
            with mock.patch.dict(os.environ, {}, clear=False):
                saved = os.environ.pop(k)
                try:
                    with self.assertRaises(integrations.IntegrationError):
                        integrations.send_sms(PAY)
                finally:
                    os.environ[k] = saved

    def test_request_shape_and_success(self):
        with mock.patch("integrations.urllib.request.urlopen", return_value=resp({"Value": "123456789012", "RetStatus": 1, "StrRetStatus": "Ok"})) as m:
            out = integrations.send_sms(PAY)
        req = m.call_args[0][0]
        self.assertEqual(req.full_url, "https://rest.payamak-panel.com/api/SendSMS/SendSMS")
        self.assertEqual(req.get_method(), "POST")
        self.assertEqual(req.get_header("Content-type"), "application/x-www-form-urlencoded")
        from urllib.parse import parse_qs
        body = {k: v[0] for k, v in parse_qs(req.data.decode()).items()}
        self.assertEqual(body["username"], "demo-user")
        self.assertEqual(body["password"], "SECRET-KEY-123")
        self.assertEqual((body["to"], body["from"], body["text"]), ("09120000000", "30001111", "آزمایش"))
        self.assertEqual(body["isflash"], "false")
        self.assertEqual(out["status"], "sent")
        self.assertEqual(out["id"], "123456789012")

    def test_promo_line_uses_promo_sender_and_falls_back(self):
        from urllib.parse import parse_qs
        with mock.patch("integrations.urllib.request.urlopen", return_value=resp({"Value": "1", "RetStatus": 1})) as m:
            integrations.send_sms(dict(PAY, line="line-promo"))
        self.assertEqual(parse_qs(m.call_args[0][0].data.decode())["from"][0], "50002222")
        os.environ.pop("CLINIC_SMS_SENDER_PROMO")
        with mock.patch("integrations.urllib.request.urlopen", return_value=resp({"Value": "1", "RetStatus": 1})) as m:
            integrations.send_sms(dict(PAY, line="line-promo"))
        self.assertEqual(parse_qs(m.call_args[0][0].data.decode())["from"][0], "30001111")

    def test_provider_failure_documented_codes_are_translated(self):
        for code, word in (("2", "اعتبار"), ("5", "فرستنده"), ("7", "فیلتر"), ("14", "لینک"), ("0", "نادرست")):
            with mock.patch("integrations.urllib.request.urlopen", return_value=resp({"Value": code, "RetStatus": 0, "StrRetStatus": "raw"})):
                out = integrations.send_sms(PAY)
            self.assertEqual(out["status"], "failed")
            self.assertEqual(out["id"], "")
            self.assertIn(word, out["error"])

    def test_unknown_failure_falls_back_to_provider_text_and_is_truncated(self):
        with mock.patch("integrations.urllib.request.urlopen", return_value=resp({"Value": "999", "RetStatus": -5, "StrRetStatus": "y" * 300})):
            out = integrations.send_sms(PAY)
        self.assertEqual(out["status"], "failed")
        self.assertEqual(len(out["error"]), 80)

    def test_http_error_network_error_and_bad_json(self):
        http = urllib.error.HTTPError("u", 503, "x", {}, io.BytesIO(b""))
        with mock.patch("integrations.urllib.request.urlopen", side_effect=http):
            with self.assertRaisesRegex(integrations.IntegrationError, "503"):
                integrations.send_sms(PAY)
        for exc in (urllib.error.URLError("down"), TimeoutError("slow")):
            with mock.patch("integrations.urllib.request.urlopen", side_effect=exc):
                with self.assertRaises(integrations.IntegrationError):
                    integrations.send_sms(PAY)
        with mock.patch("integrations.urllib.request.urlopen", return_value=resp(b"<html>not json</html>")):
            with self.assertRaises(integrations.IntegrationError):
                integrations.send_sms(PAY)
        with mock.patch("integrations.urllib.request.urlopen", return_value=resp(b"[1,2]")):
            with self.assertRaises(integrations.IntegrationError):
                integrations.send_sms(PAY)

    def test_secret_never_appears_in_errors_or_result(self):
        cases = [urllib.error.URLError("SECRET-KEY-123"), urllib.error.HTTPError("https://x/?p=SECRET-KEY-123", 500, "SECRET-KEY-123", {}, io.BytesIO(b""))]
        for exc in cases:
            with mock.patch("integrations.urllib.request.urlopen", side_effect=exc):
                with self.assertRaises(integrations.IntegrationError) as cm:
                    integrations.send_sms(PAY)
            self.assertNotIn("SECRET-KEY-123", str(cm.exception))
        with mock.patch("integrations.urllib.request.urlopen", return_value=resp({"Value": "0", "RetStatus": 0, "StrRetStatus": "bad"})):
            self.assertNotIn("SECRET-KEY-123", json.dumps(integrations.send_sms(PAY), ensure_ascii=False))

    def test_configured_flag_needs_user_key_and_service_sender(self):
        self.assertTrue(integrations.configured()["sms"])
        for k in ("CLINIC_SMS_USER", "CLINIC_SMS_KEY", "CLINIC_SMS_SENDER_SERVICE"):
            saved = os.environ.pop(k)
            try:
                self.assertFalse(integrations.configured()["sms"], k)
            finally:
                os.environ[k] = saved


if __name__ == "__main__":
    unittest.main()
