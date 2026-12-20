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
base = datetime.date.fromisoformat(pp.tehran_now()[0])  # روز تهران، همان که پنل بیمار حساب می‌کند
d = lambda n: (base + datetime.timedelta(days=n)).isoformat()
postop = {"since": d(-40), "steps": [{"label": "ویزیت دو هفته", "from": d(-30), "to": d(-17), "done": True},
                                     {"label": "ویزیت یک‌ونیم ماه", "from": d(-2), "to": d(10), "done": False},
                                     {"label": "ویزیت سه ماه", "from": d(40), "to": d(53), "done": False}]}
ampoule = {"medicine": "داروی آزمون", "dose": 1, "unit": "mg", "every": 7, "next": d(3), "doses": [{"date": d(-11), "dose": 0.5, "unit": "mg"}, {"date": d(-4), "dose": 1, "unit": "mg"}]}
beauty = {"done": [{"date": d(-20), "items": ["پوست · جوانساز"]}]}
portal.sync([{"id": "P-1", "phone": "09120000001", "nid": nid, "view": {"name": "آزمون", "appointments": [], "postop": postop, "ampoule": ampoule, "beauty": beauty}}])
portal.set_surveys({k: f"https://survey.porsline.ir/s/test-{k}" for k in pp.SURVEYS})
portal.set_slots([{"service": "surgery", "day": d(5), "time": t, "place": "مطب"} for t in ("10:00", "10:30")]
                 + [{"service": "postop", "day": d(n), "time": "09:00"} for n in (4, 20)])
print(nid)
