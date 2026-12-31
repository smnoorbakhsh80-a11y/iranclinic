#!/bin/zsh
# Runs every portal check with a short summary (failures in full). Needs `server.py --demo` on :8000.
#   ./run-checks.sh                 model tests + all browser checks
#   ./run-checks.sh model           model tests only
#   ./run-checks.sh --shot <view> [width] [out] [js]   one screenshot
cd "${0:A:h}"
PROFILE="${CLINIC_CHROME_PROFILE:-${TMPDIR:-/tmp}/clinic-portal-chrome}"; mkdir -p "$PROFILE"
DEBUG_PORT="${CLINIC_DEBUG_PORT:-9226}"
export CLINIC_DEBUG_URL="http://127.0.0.1:$DEBUG_PORT"
start_chrome() {
  if curl -s "$CLINIC_DEBUG_URL/json/version" >/dev/null; then echo "Chrome port $DEBUG_PORT is already in use; choose CLINIC_DEBUG_PORT."; return 1; fi
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --remote-debugging-address=127.0.0.1 --remote-debugging-port="$DEBUG_PORT" --user-data-dir="$PROFILE" --no-first-run --no-default-browser-check about:blank >/dev/null 2>&1 &
  CH=$!; for i in {1..40}; do curl -s "$CLINIC_DEBUG_URL/json/version" >/dev/null && return; sleep 0.25; done
  return 1
}
stop_chrome() { kill $CH 2>/dev/null; wait $CH 2>/dev/null; }
if [[ "$1" == "--shot" ]]; then shift; export CLINIC_BASE_URL="http://localhost:${CLINIC_PORT:-8000}"; start_chrome || exit 2; node tools/shot.cjs "$@"; RC=$?; stop_chrome; exit $RC; fi
PORT="${CLINIC_PORT:-8000}"; export CLINIC_BASE_URL="http://localhost:$PORT"
# آزمون‌های دادهٔ آبان سرور بازبینی (دادهٔ واقعی، فقط همین رایانه) می‌خواهند، نه سرور دمو.
REVIEW_PORT="${CLINIC_REVIEW_PORT:-8002}"; export CLINIC_ABAN_BASE_URL="${CLINIC_ABAN_BASE_URL:-http://localhost:$REVIEW_PORT}"
if ! curl -s -o /dev/null "$CLINIC_ABAN_BASE_URL/"; then
  python3 review_server.py --port "$REVIEW_PORT" >/dev/null 2>&1 & RS=$!; trap 'kill $RS 2>/dev/null' EXIT
  curl -s -o /dev/null --retry 20 --retry-connrefused --retry-delay 1 "$CLINIC_ABAN_BASE_URL/"
fi
curl -s -o /dev/null "$CLINIC_BASE_URL/" || { echo "پرتال روی :$PORT اجرا نیست (python3 server.py --demo --port $PORT)."; exit 2; }
FAIL=0
# index.html must load exactly the scripts the server allows, in the same order
python3 - <<'PY' || FAIL=1
import re, ast
page = re.findall(r'<script src="([^"]+)"', open("index.html", encoding="utf-8").read())
tree = ast.parse(open("server.py", encoding="utf-8").read())
listed = next(ast.literal_eval(n.value) for n in tree.body if isinstance(n, ast.Assign) and getattr(n.targets[0], "id", "") == "SCRIPT_FILES")
missing = [p for p in page if p not in listed]
if list(page) != list(listed): print("فهرست اسکریپت‌ها در index.html و SCRIPT_FILES سرور یکی نیست:", missing or "ترتیب"); raise SystemExit(1)
PY
OUT=$(node --test ./*.test.cjs 2>&1); echo "$OUT" | grep -E '^ℹ (pass|fail)' | tr '\n' ' '; echo "← model"
echo "$OUT" | grep -q '^ℹ fail 0' || { echo "$OUT" | grep -B2 -A12 '✖' | head -60; FAIL=1; }
python3 -W ignore -m unittest -q test_auth 2>&1 | tail -1 | sed "s/$/ ← auth (python)/"; python3 -W ignore -m unittest -q test_auth >/dev/null 2>&1 || FAIL=1
python3 -W ignore -m unittest -q test_store 2>&1 | tail -1 | sed "s/$/ ← store (python)/"; python3 -W ignore -m unittest -q test_store >/dev/null 2>&1 || FAIL=1
python3 -W ignore -m unittest -q test_access 2>&1 | tail -1 | sed "s/$/ ← access (python)/"; python3 -W ignore -m unittest -q test_access >/dev/null 2>&1 || FAIL=1
python3 -W ignore -m unittest -q test_validate 2>&1 | tail -1 | sed "s/$/ ← validate + history (python)/"; python3 -W ignore -m unittest -q test_validate >/dev/null 2>&1 || FAIL=1
python3 -W ignore -m unittest -q test_sms 2>&1 | tail -1 | sed "s/$/ ← sms (python)/"; python3 -W ignore -m unittest -q test_sms >/dev/null 2>&1 || FAIL=1
python3 -W ignore -m unittest -q test_patient_portal 2>&1 | tail -1 | sed "s/$/ ← patient portal (python)/"; python3 -W ignore -m unittest -q test_patient_portal >/dev/null 2>&1 || FAIL=1
python3 -W ignore -m unittest -q test_agent 2>&1 | tail -1 | sed "s/$/ ← agent (python)/"; python3 -W ignore -m unittest -q test_agent >/dev/null 2>&1 || FAIL=1
python3 -W ignore -m unittest -q test_assistant 2>&1 | tail -1 | sed "s/$/ ← assistant (python)/"; python3 -W ignore -m unittest -q test_assistant >/dev/null 2>&1 || FAIL=1
python3 -B -m unittest -q test_finance_uploads || FAIL=1
[[ "$1" == "model" ]] && exit $FAIL
if [[ "$1" == "--browser" ]]; then
  TARGET_CHECK="$2"
  [[ "$TARGET_CHECK" == browser-*-check.cjs && "$TARGET_CHECK" != */* && -f "$TARGET_CHECK" ]] || { echo "نام آزمون مرورگر معتبر نیست."; exit 2; }
  start_chrome || exit 2
  node "$TARGET_CHECK"; RC=$?; stop_chrome
  [[ $FAIL -eq 0 ]] || exit $FAIL
  exit $RC
fi
for t in browser-*-check.cjs; do
  start_chrome || exit 2; OUT=$(node "$t" 2>&1); RC=$?; stop_chrome
  echo "$(echo "$OUT" | grep -c '^PASS') PASS ← ${t%.cjs}"
  [[ $RC -ne 0 ]] || echo "$OUT" | grep -qiE 'AssertionError|Error:' && { echo "$OUT" | grep -v '^PASS' | head -25; FAIL=1; }
done
exit $FAIL
