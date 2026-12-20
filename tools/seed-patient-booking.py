"""دادهٔ ساختگی برای browser-patient-booking-check.cjs: یک بیمار آزمون و چند ساعت خالی در آینده.
کاربرد: CLINIC_PORTAL_DATA=<پوشهٔ موقت> python3 tools/seed-patient-booking.py  ← کد ملی ساختگی را چاپ می‌کند."""
import datetime, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import auth
import patient_portal as pp


def fake_nid(prefix):
    s = sum(int(prefix[i]) * (10 - i) for i in range(9)) % 11
    return prefix + str(s if s < 2 else 11 - s)


folder = os.environ["CLINIC_PORTAL_DATA"]
auth.UserStore(folder).init_roster()
portal = pp.PatientPortal(folder)
nid = fake_nid("001234567")
portal.sync([{"id": "P-1", "phone": "09120000001", "nid": nid, "view": {"name": "آزمون", "appointments": []}}])
day = (datetime.date.today() + datetime.timedelta(days=5)).isoformat()
portal.set_slots([{"service": "surgery", "day": day, "time": t, "place": "مطب"} for t in ("10:00", "10:30")])
print(nid)
