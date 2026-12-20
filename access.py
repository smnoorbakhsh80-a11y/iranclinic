"""چه کسی چه داده‌ای را می‌گیرد و چه چیزی را می‌تواند تغییر دهد. ورودی: مجوزهای نقش (auth.perms_of)."""

FINANCE = {"fin", "finance-p", "fin-reception", "room-fin"}
CARE = {"support", "doctor", "reception", "surgery", "booking"}
ACCOUNTING = ("accounting-receipts", "accounting-costs-payments", "factors", "sanads")
CLINICAL_STAGES = {"support", "doctor", "consult"}
TARGETS = {"demo.state.targets", "demo.state.targetHistory", "demo.state.targetMetrics"}
CLINICAL_SETS = ("reception-list", "doctor-appointments", "surgery-appointments")


def _staff(perms):
    """نقشی که غیر از صفحه‌های عمومی هیچ کار بیمار یا مالی ندارد (خدمات)."""
    return "*" not in perms and not set(perms) & (FINANCE | CARE | {"sales", "beauty", "club", "marketing", "reports"})


def profile(perms):
    p = set(perms)
    if "*" in p:
        return "all"
    if _staff(p):
        return "none"
    parts = []
    if p & {"fin", "finance-p", "room-fin"}:
        parts.append("fin")
    if p & CARE:
        parts.append("care")
    return "+".join(parts) or "basic"


def filter_snapshot(data, perms):
    """نسخهٔ مجاز فایل آبان برای این نقش. ساختار حفظ می‌شود (فهرست خالی) تا صفحه‌ها نشکنند."""
    kind = profile(perms)
    if kind == "all":
        return data
    money, care = "fin" in kind, "care" in kind
    out = dict(data)
    records = data.get("records", [])
    if not money:
        records = [r for r in records if r.get("stage") != "surgeryfinance"]
    if not care:
        records = [r for r in records if r.get("stage") not in CLINICAL_STAGES]
    if kind == "none":
        records = []
        out.update({k: [] for k in ("surgerySchedule", "surgeryDays", "beautySales") if k in out})
    out["records"] = records
    external = data.get("externalImport")
    if external:
        hidden = set()
        if not money:
            hidden.update(ACCOUNTING)
        if not care:
            hidden.update(CLINICAL_SETS)
        crm = {k: ([] if kind == "none" or k in hidden else v) for k, v in external.get("crm", {}).items()}
        out["externalImport"] = dict(external, crm=crm)
        if not care:
            out["externalImport"]["tasks"] = []
    return out


# مجموعه‌های store (demo.state.*) که معادل «مرحلهٔ بالینی» یا «مجموعهٔ بالینی» فایل آبان‌اند (filter_snapshot).
CLINICAL_COLLS = {
    "demo.state." + k for k in (
        "followups", "supportLogs", "nutritionVisits", "postopContacts", "consults", "caseReports", "preopLog",
        "stageDocPlans", "plannedSessions", "visitPlacements", "supportAssignments", "supportBoardRecords",
        "receptions", "appointments", "surgeries", "surgeryDays", "surgeryDayHospitals", "journeys",
        "deptReferrals", "groupSessions", "productPurchases",
    )
} | {"intake.", "demo.state.beautyPhotos"}
# مجموعه‌های مالی بیمار و مجوزهایی که هر کدام را لازم دارند (غیر از مالی کامل).
# مالی عمل: اتاق عمل (surgery) و آمادگی عمل فروش (preop) وضعیت پرداخت را لازم دارند.
# درخواست تخفیف و درخواست مالی: پذیرش و پشتیبانی ثبت می‌کنند و نتیجه را می‌بینند.
MONEY_GATES = {
    "demo.state.surgeryFinance": {"fin-reception", "surgery", "preop"},
    "demo.state.csvReceptionBills": {"fin-reception"},
    "demo.state.discountRequests": {"fin-reception", "support", "surgery"},
    "demo.state.financeRequests": {"fin-reception", "support", "surgery"},
}
MONEY_COLLS = set(MONEY_GATES)
# پیکربندی و هدف بدون دادهٔ بیمار؛ برای همه به‌جز خدمات.
NON_PATIENT = {"tasks"}


def _matches(coll, names):
    return coll in names or any(n.endswith(".") and coll.startswith(n) for n in names)


def pull_allowed(perms, coll):
    """همان منطق filter_snapshot برای /api/store/pull: خدمات صفر رکورد بیمار، بدون care رکورد بالینی نه، بدون fin رکورد مالی بیمار نه."""
    kind = profile(perms)
    if kind == "all":
        return True
    coll = str(coll)
    if coll.startswith("hr."):
        return False  # پروندهٔ پرسنلی فقط برای مدیر
    if kind == "none":
        return coll in NON_PATIENT or coll.startswith("internal.")
    if "care" not in kind and _matches(coll, CLINICAL_COLLS):
        return False
    if "fin" not in kind and coll in MONEY_COLLS and not set(perms) & MONEY_GATES[coll]:
        return False
    return True


def write_denied(perms, change, exists):
    """True = این نقش اجازهٔ این تغییر را ندارد. exists: رکورد از قبل روی سرور هست."""
    p = set(perms)
    if "*" in p:
        return False
    coll = str(change.get("c", ""))
    if coll.startswith("hr."):
        return True  # پروندهٔ پرسنلی (رزومه، انضباط، دریافتی) را فقط مدیر می‌نویسد
    if coll in TARGETS:
        return True  # هدف ماهانه را فقط مدیر می‌نویسد (بند ۲ دوئت)
    if _staff(p):
        return not (coll == "tasks" or coll.startswith("internal."))
    if coll.startswith("fin.") and not p & FINANCE:
        # ثبت تازه مجاز است (سند خودکار از کار بخش‌ها)؛ حذف هیچ رکورد مالی و دست‌کاری سند و حساب موجود مجاز نیست.
        if "surgery" in p and coll != "fin.banks" and not change.get("del"):
            return False  # ثبت مالی عمل (اتاق قوتی)
        return bool(change.get("del")) or (coll in ("fin.vouchers", "fin.banks") and exists)
    return False


def sales_owner(user):
    staff = user.get("staffId")
    if user.get("role") not in {"callcenter", "sales_lead"} and staff != "abdollahi":
        return None
    return {"mohseni": "محسنی‌پور", "salmani": "سلمانی", "abdollahi": "مسئول آمپول"}.get(staff, user.get("name") or staff)


def sales_snapshot(base, owner, overrides):
    state = base["state"].copy()
    owners = {r["id"]: r.get("owner") for r in state["leads"]}
    owners.update(overrides)
    mine = {key for key, value in owners.items() if value == owner}
    state["leads"] = [r for r in state["leads"] if r["id"] in mine]
    state["intakes"] = [r for r in state["intakes"] if r.get("leadId") in mine]
    state["salesFollowups"] = [r for r in state["salesFollowups"] if r.get("leadId") in mine]
    refs = {ref for r in state["leads"] + state["intakes"] for ref in r.get("sourceRefs", [])}
    state["sourceRecords"] = [r for r in state["sourceRecords"] if r.get("stage") not in {"sales", "lead", "ampoule"} or r["id"] in refs]
    return {**{k: v for k, v in base.items() if k != "digest"}, "state": state, "salesScoped": True}
