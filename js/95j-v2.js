// نسخهٔ ۲ (۱۴۰۵/۰۹/۲۸): آمادگی عمل یک‌جا، عمل با نقص و هشدارش، صفحه‌های آزمایشی فقط در حالت نمایشی.

// ── ۱) «آمادگی عمل»: مدارک قبل عمل و مالی عمل در یک صفحه؛ «مالی عمل» از منو بیرون ولی از همین صفحه باز می‌شود ──
{
  const op = HUBS.find(h => h.id === "operation");
  if (op) {
    for (const g of op.g || []) g[1] = g[1].filter(v => v !== "patientfinance");
    op.v = op.v.filter(v => v !== "patientfinance");
    op.hidden = [...new Set([...(op.hidden || []), "patientfinance"])];
    const pre = (op.g || []).find(g => g[1].includes("preopcheck")); if (pre) pre[0] = "آمادگی عمل";
  }
  ALL_HUBS.splice(0, ALL_HUBS.length, ...HUBS, ...HUBS_FOOT);
  TAB_LABEL.preopcheck = "آمادگی عمل"; titles.preopcheck = "آمادگی عمل";
  // مالی هم این صفحه را می‌بیند (ثبت مالی عمل از همین‌جا)
  const pp = patientViewPerms.preopcheck; patientViewPerms.preopcheck = [...new Set([...(Array.isArray(pp) ? pp : [pp]), "finance-p"])];
  SUB_COUNT.preopcheck = () => demo.state.surgeries.filter(s => {
    if (s.status !== "planned") return false;
    try { return demo.surgeryGaps(s).some(g => g.kind === "finance" || g.kind === "docs"); } catch { return false; }
  }).length;
  const h2 = document.querySelector("#view-preopcheck h2"); if (h2) h2.textContent = "آمادگی عمل";
}

// ── ۲) صفحه‌های آزمایشی (سناریوها، تمرین مسیر، نقشهٔ یکپارچه) فقط در حالت نمایشی ──
const V2_DEMO_ONLY = new Set(["scenarios", "demowalkthrough", "integrationmap"]);
canView = (orig => function (view, ...a) {
  if (V2_DEMO_ONLY.has(view) && !session.demo) return false;
  return orig.call(this, view, ...a);
})(canView);

// ── ۳) عمل با نقص: هشدار در پرونده، در روز جراحی، و کار «امروز من» (مدارک ← فروش، مالی ← مالی) ──
const v2Gaps = s => { try { return demo.surgeryGaps(s); } catch { return []; } };
const v2SurgeriesOf = caseId => demo.state.surgeries.filter(s => s.caseId === caseId && s.status !== "cancelled");
function v2GapBanner(caseId) {
  const rows = v2SurgeriesOf(caseId).map(s => ({ s, g: v2Gaps(s) })).filter(r => r.g.length);
  if (!rows.length) return null;
  const box = el("div", undefined, "data-message warning v2-gaps"); box.setAttribute("role", "status");
  for (const { s, g } of rows) {
    const line = el("p");
    line.append(el("strong", s.status === "completed" ? `عمل ${jalaliText(s.actualDate || s.date)} با نقص ثبت شده: ` : `عمل ${jalaliText(s.date)}: `), document.createTextNode(g.map(x => x.text).join("، ")));
    if (g.some(x => x.kind === "finance") && canView("patientfinance")) line.append(" ", action("ثبت مالی", () => openPatientFinance(s.id), "text-button"));
    if (g.some(x => x.kind === "docs") && canView("preopcheck") && s.status === "planned") line.append(" ", action("مدارک", () => { preopState.open = s.id; navigateToView("preopcheck"); }, "text-button"));
    box.append(line);
  }
  return box;
}
// پروندهٔ بیمار: هشدار بالای پروندهٔ بازشده
renderCases = (orig => function (...a) {
  const out = orig.apply(this, a);
  try {
    const root = byId("view-patientfiles"); root.querySelectorAll(".v2-gaps").forEach(x => x.remove());
    // زیر سربرگ پروندهٔ باز (p-head)؛ اگر نمای تازهٔ پرونده نبود، بالای فهرست
    if (selectedCaseId) { const b = v2GapBanner(selectedCaseId), head = root.querySelector(".p-file .p-head"); if (b && head) head.after(b); else if (b) byId("demo-case-list")?.prepend(b); }
  } catch {}
  return out;
})(renderCases);
// روز جراحی: نقص روی کارت هر عمل دیده شود (جلوی ثبت را نمی‌گیرد)
renderDoctor = (orig => function (...a) {
  const out = orig.apply(this, a);
  try {
    for (const card of document.querySelectorAll("#demo-doctor-records .demo-record[data-surgery-id]")) {
      const s = demo.state.surgeries.find(x => x.id === card.dataset.surgeryId), g = s ? v2Gaps(s) : [];
      if (!g.length || card.querySelector(".v2-gap-tag")) continue;
      card.append(el("span", `هشدار: ${g.map(x => x.text).join("، ")} — ثبت عمل ممکن است و هشدار در پرونده می‌ماند.`, "tag cc-tag-due v2-gap-tag"));
    }
  } catch {}
  return out;
})(renderDoctor);
deskTasks = (orig => function (...a) {
  const out = orig.apply(this, a), unit = myUnit();
  if (!["finance", "callcenter"].includes(unit)) return out;
  const lead = unit === "finance" || ["sales_lead", "finance_lead"].includes(session.user?.role) || !session.user;
  for (const s of demo.state.surgeries) {
    if (s.status !== "completed") continue; // پیش از عمل را صفحهٔ «آمادگی عمل» و صف‌های موجود نشان می‌دهند
    const g = v2Gaps(s).filter(x => (unit === "finance" ? x.unit === "finance" : x.unit === "sales"));
    if (!g.length) continue;
    const c = demo.state.cases.find(x => x.id === s.caseId); if (!c) continue;
    const j = demo.state.journeys.find(x => x.personId === c.personId && x.service === c.service);
    if (!lead && j?.owner && j.owner !== myName()) continue;
    out.push({ k: unit === "finance" ? "internal" : "docs", p: c.personId, title: unit === "finance" ? "عمل انجام‌شده بدون مالی" : undefined,
      sub: g.map(x => x.text).join("، "), when: `عمل ${jalaliText(s.actualDate || s.date)}`, act: unit === "finance" ? "ثبت مالی" : "پرونده",
      run: () => unit === "finance" ? openPatientFinance(s.id) : openCase(c.id) });
  }
  return out;
})(deskTasks);

// ── ۴) عنوان صفحه = عنوان منو؛ نام افراد از عنوان‌ها برداشته شد و نام فرایند آمد (E9) ──
{
  Object.assign(TAB_LABEL, { hospital: "هماهنگی عمل", leads: "همهٔ لیدها", instagramleads: "لیدهای اینستاگرام", websiteintake: "لیدهای سایت", contentsheet: "شیت محتوا", unitreports: "گزارش روزانهٔ واحدها", "fin-reports": "گزارش‌های مالی", doctor: "روز جراحی و تأیید عمل", surgerycontrol: "کنترل اقلام عمل", consults: "مشاوره‌ها" });
  for (const h of ALL_HUBS) for (const g of h.g || []) g[0] = g[0].replace("اتاق قوتی و پزشکان", "هماهنگی عمل و پزشکان").replace(/^اتاق قوتی$/, "هماهنگی عمل");
  const views = new Set(ALL_HUBS.flatMap(h => h.v));
  for (const v of views) {
    if (!TAB_LABEL[v]) continue;
    titles[v] = TAB_LABEL[v];
    const h2 = document.querySelector(`#view-${v} > .section-heading h2, #view-${v} > .sheet-heading h2, #view-${v} > .section-heading > div > h2`);
    if (h2) { h2.textContent = TAB_LABEL[v]; h2.classList.add("v2-dup-title"); } // عنوان بالای صفحه همین را نشان می‌دهد؛ تکرارش پنهان است
  }
}

// ── ۵) فاز B: هشدارهای خودکار سرور در «امروز من» و صفحهٔ «کارهای خودکار» (فقط مدیر) ──
internal.autoAlerts ||= [];
const AUTO_ROLE_LEAD = { callcenter: "sales_lead", support: "support_lead", finance: "finance_lead" };
function autoAlertMine(a) {
  if (a.status !== "open") return false;
  const [kind, val] = String(a.to || "").split(/:(.*)/s), role = session.user?.role || (internal.me === "manager" ? "manager" : ""), unit = myUnit();
  if (kind === "name") return val === myName();
  if (kind === "staff") return val === internal.me;
  if (kind === "unit") return val === unit;
  if (kind === "role") return val === role || (val === "sales_lead" && role === "manager");
  if (kind === "queue") return role === "sales_lead" || role === "manager" || (unit === "callcenter" && !session.user);
  return false;
}
deskTasks = (orig => function (...a) {
  const out = orig.apply(this, a);
  try {
    for (const x of internal.autoAlerts.filter(autoAlertMine)) out.push({ k: "internal", p: x.personId || undefined, title: x.title, sub: x.sub, when: x.kind === "recovery" ? "صف بازیابی" : "خودکار", act: "باز کن",
      run: () => { if (x.view) navigateToView(x.view); }, done: false, auto: x.id });
  } catch {}
  return out;
})(deskTasks);
{
  const set = ALL_HUBS.find(h => h.id === "settings");
  if (set && !set.v.includes("automation")) { set.v.splice(2, 0, "automation"); for (const g of set.g || []) if (g[1].includes("connections")) g[1].splice(g[1].indexOf("connections") + 1, 0, "automation"); }
  TAB_LABEL.automation = "کارهای خودکار"; titles.automation = "کارهای خودکار"; permViews.automation = "*";
  if (typeof SUB_ICON === "object") SUB_ICON.automation = "activity";
}
async function renderAutomation() {
  const root = byId("automation-root"); if (!root) return;
  let data; try { data = await v2AutoApi("/api/automation"); } catch (e) { root.replaceChildren(el("p", session.demo ? "در نسخهٔ نمایشی زمان‌بند سرور اجرا نمی‌شود." : e.message, "data-message")); return; }
  root.replaceChildren();
  if (data.off) { root.append(el("p", "زمان‌بند روی این سرور خاموش است.", "data-message warning")); return; }
  const post = async (path, body, okText) => { try { await v2AutoApi(path, body); message("automation-status", okText); renderAutomation(); } catch (e) { message("automation-status", e.message, true); } };
  const body = finTable(root, ["کار", "وضعیت", "حالت", "آخرین اجرا", "تعداد", "۴۸ ساعت اخیر", "خطا", ""], [], ""); body.replaceChildren();
  for (const j of data.jobs) {
    const tr = el("tr"), last = j.last;
    const onOff = action(j.enabled ? "روشن" : "خاموش", () => post("/api/automation/config", { job: j.job, enabled: !j.enabled }, `«${j.title}» ${j.enabled ? "خاموش" : "روشن"} شد.`), `tag ${j.enabled ? "success" : "neutral"}`);
    const mode = action(j.live ? "واقعی" : "آزمایشی", () => askThen({ title: j.live ? "به حالت آزمایشی برگردد؟" : "ارسال واقعی روشن شود؟", body: j.live ? "از این پس فقط ثبت می‌شود و چیزی فرستاده نمی‌شود." : j.patient ? "از این پس پیامک واقعی به بیماران فرستاده می‌شود (بیرون از ساعت ۲۱ تا ۹ و جمعه)." : "هشدارها واقعی ثبت می‌شوند.", ok: j.live ? "آزمایشی" : "روشن کن" }, () => post("/api/automation/config", { job: j.job, live: !j.live }, "حالت ذخیره شد.")), `tag ${j.live ? "cc-tag-due" : "neutral"}`);
    const cells = [el("strong", j.title), onOff, mode, last ? timestamp(last.started) : "اجرا نشده", last ? faDigits(last.count) : "—", `${faDigits(j.last48.total)}${j.last48.dry ? ` (${faDigits(j.last48.dry)} آزمایشی)` : ""}`, last?.error ? el("span", last.error, "tag cc-tag-due") : "—", action("اجرا الان", () => post("/api/automation/run", { job: j.job }, `«${j.title}» اجرا شد.`), "text-button")];
    for (const c of cells) { const td = el("td"); td.append(c); tr.append(td); }
    body.append(tr);
  }
  root.append(el("h3", "ثبت‌های اخیر (بدون شماره و نام بیمار)"));
  root.append(dataTable(["زمان", "کار", "نوع", "گیرنده", "متن", "وضعیت"], data.outbox.slice(0, 100).map(o => [timestamp(o.at), (data.jobs.find(j => j.job === o.job) || {}).title || o.job, o.kind === "sms" ? "پیامک بیمار" : o.kind === "alert" ? "هشدار داخلی" : "گزارش", o.ref, o.text, o.dry ? "آزمایشی" : o.status === "sent" ? "فرستاده شد" : "ناموفق"]), "هنوز ثبتی نیست."));
}
document.addEventListener("clinic:view", e => { if (e.detail === "automation") renderAutomation(); });

// ── ۶) بیماران آزمایشی نسخهٔ ۲ (فقط نسخهٔ نمایشی و فقط با ?v2=1 در نشانی) ──
// برای هر فاز چند بیمار ساختگی می‌سازد تا تغییرها در پنل محلی دیده شوند. دادهٔ واقعی دست نمی‌خورد.
function v2SeedDemo() {
  if (!session.demo || globalThis.v2Seeded) return null;
  globalThis.v2Seeded = true;
  const d = demo, st = d.state, out = [], fin = () => ({ equipmentPayments: [], roomPayments: [], noEquipmentPayments: true, noRoomPayments: true, hospitalDebt: "0", hospitalTax: "0", companyShare: "0", recordedBy: "ثبت آزمایشی", cheques: [], receipts: [] });
  st.financeWorkflow = true; st.surgeryScheduleEnabled = false;
  const room = (n, phone) => d.registerRoomPatient({ name: `بیمار آزمایشی ${n}`, phone }, "قوتی");
  const team = { members: [d.doctorCatalog.members[0], d.doctorCatalog.members[1]], items: [{ name: "کارتریج آبی", quantity: 3 }], noEquipment: false };
  const step = (label, fn) => { try { fn(); out.push(`✓ ${label}`); } catch (e) { out.push(`✗ ${label}: ${e.message}`); } };
  // دستور مدیر ۲۸ آذر: عمل امروز با نقص مالی و مدارک، کادر ثبت‌شده، آمادهٔ تأیید
  step("عمل امروز با نقص، آمادهٔ تأیید", () => { const c = room("۱ (عمل امروز، بدون مالی)", "09120000101"); const s = d.planSurgery(c.id, todayISO, "فرهیختگان", "اسلیو", "غفاری"); d.recordDoctor(s.id, team); for (const i of [0, 1, 2]) d.setMizitoTask(c.id, i, true); });
  step("عمل انجام‌شده با نقص (هشدار پرونده و امروز من)", () => { const c = room("۲ (عمل‌شده با نقص)", "09120000102"); const day = addDays(todayISO, -3); const s = d.planSurgery(c.id, day, "فرهیختگان", "مینی بای‌پس", "خوش‌سرور"); d.recordDoctor(s.id, team); d.completeSurgery(s.id, day); });
  // آمادگی عمل: سه حالت
  step("آمادگی عمل: اسلیو با مدارک ناقص و بدون مالی", () => { const c = room("۳ (مدارک ناقص)", "09120000103"); d.planSurgery(c.id, addDays(todayISO, 5), "فرهیختگان", "اسلیو", "ایما"); for (const i of [0, 3, 5]) d.setMizitoTask(c.id, i, true); });
  step("آمادگی عمل: فتق (درمانی) با مالی ثبت‌شده", () => { const c = room("۴ (درمانی)", "09120000104"); const s = d.planSurgery(c.id, addDays(todayISO, 7), "فرهیختگان", "فتق", "غفاری"); d.saveSurgeryFinance(s.id, fin()); });
  step("آمادگی عمل: اسلیو کامل", () => { const c = room("۵ (کامل)", "09120000105"); const s = d.planSurgery(c.id, addDays(todayISO, 9), "فرهیختگان", "اسلیو", "خوش‌سرور"); for (let i = 0; i < 8; i++) d.setMizitoTask(c.id, i, true); d.saveSurgeryFinance(s.id, fin()); });
  // هماهنگی عمل: پروندهٔ ناقص (بدون نوع عمل و تاریخ)
  step("هماهنگی عمل: پروندهٔ ناقص", () => room("۶ (پروندهٔ ناقص)", "09120000106"));
  // فاز B: نمونهٔ هشدارهای خودکار سرور در «امروز من»
  step("هشدارهای خودکار نمونه", () => {
    const at = new Date().toISOString();
    internal.autoAlerts.push(
      { id: "auto-demo-1", to: "role:manager", title: "افت لید", sub: "دیروز ۲ لید؛ میانگین هفتهٔ قبل ۸٫۴", view: "leads", kind: "auto", job: "anomaly", at, status: "open" },
      { id: "auto-demo-2", to: "role:sales_lead", title: "لید بدون نتیجه بیش از ۴۸ ساعت", sub: "کارشناس: سلمانی", view: "leads", kind: "auto", job: "lead_escalation", at, status: "open" },
      { id: "auto-demo-3", to: "name:سلمانی", title: "لید بدون نتیجه بیش از ۲۴ ساعت", sub: "حداکثر یک روز بین تماس‌ها", view: "leads", kind: "auto", job: "lead_escalation", at, status: "open" },
      { id: "auto-demo-4", to: "name:غفاری", title: "جامانده: ویزیت دو هفته", sub: "پنجرهٔ ویزیت گذشت و ثبت نشده", view: "supportvisits", kind: "auto", job: "followup_windows", at, status: "open" });
  });
  try { renderAll(); } catch {}
  return out;
}
// نمونهٔ صفحهٔ «کارهای خودکار» در نسخهٔ نمایشی (زمان‌بند فقط روی سرور واقعی اجرا می‌شود)
const V2_DEMO_JOBS = [["appointment_reminders", "یادآوری نوبت (۲۴ و ۲ ساعت قبل)", true, 3], ["followup_windows", "پیگیری بعد عمل: پیامک ۳ روز پیش از پنجره و هشدار «جامانده»", true, 5], ["lead_escalation", "هشدار پله‌ای لید بدون نتیجه (۲۴، ۴۸، ۷۲ ساعت)", false, 7], ["preop_docs", "مدرک ناقص پیش از عمل: پیامک هر ۲ روز، حداکثر ۳ بار", true, 1], ["happy_call", "هپی‌کال ماه چهارم: کار پشتیبان و لینک نظرسنجی", true, 0], ["installments", "قسط معوق: پیامک روز سررسید و ۳ روز بعد، اعلان به مالی", true, 2], ["letters", "نامهٔ بی‌پاسخ بیش از ۴۸ ساعت: یادآوری به گیرنده", false, 1], ["weekly_report", "گزارش هفتگی جمعه ساعت ۱۰ به بلهٔ مدیر (فقط آمار تجمیعی)", false, 0], ["anomaly", "هشدار ناهنجاری روزانه (عدم حضور، افت لید، پیامک ناموفق)", false, 1]];
const v2AutoApi = async (path, body) => {
  if (session.demo && new URLSearchParams(location.search).has("v2") && String(path).startsWith("/api/automation")) {
    if (path !== "/api/automation") return { status: "ok", count: 0, dry: true };
    const at = new Date().toISOString();
    return { jobs: V2_DEMO_JOBS.map(([job, title, patient, n]) => ({ job, title, patient, enabled: true, live: !patient, last: { started: at, finished: at, status: "ok", count: n, dry: patient ? 1 : 0, error: "" }, last48: { total: n, dry: patient ? n : 0 } })),
      outbox: [{ job: "appointment_reminders", kind: "sms", ref: "person:demo-1", text: "یادآوری نوبت شما در کلینیک دکتر ایرانمنش: ۳۰ آذر ۱۴۰۵ ساعت ۱۰:۰۰. تأیید یا لغو در پنل بیمار: …/patient", at, dry: 1, status: "dry" },
        { job: "lead_escalation", kind: "alert", ref: "name:سلمانی", text: "لید بدون نتیجه بیش از ۲۴ ساعت", at, dry: 0, status: "sent" }] };
  }
  return api(path, body);
};
if (new URLSearchParams(location.search).has("v2")) {
  const tryseed = (n = 0) => { if (typeof session === "object" && session.demo && demo.state.cases) { const r = v2SeedDemo(); if (r) console.info("بیماران آزمایشی نسخهٔ ۲:", r.join(" | ")); } else if (n < 40) setTimeout(() => tryseed(n + 1), 250); };
  window.addEventListener("load", () => setTimeout(tryseed, 400));
}
// «امروز من» مدیر: هشدارهای خودکار سرور هم در «کارهای خودم» (با برچسب «خودکار»)
if (typeof AG_KINDS === "object") AG_KINDS.auto = ["خودکار", "#8a5a00"];
r5MyItems = (orig => function (...a) {
  const items = orig.apply(this, a);
  try { for (const x of internal.autoAlerts.filter(autoAlertMine)) items.unshift({ kind: "auto", date: todayISO, text: `${x.title}${x.sub ? ` · ${x.sub}` : ""}`, go: x.view ? () => navigateToView(x.view) : null }); } catch {}
  return items;
})(r5MyItems);

// نسخهٔ مستقرشده (بند ۸ بریف): شناسهٔ کامیتی که update-server.sh روی سرور نوشته، بالای صفحهٔ «اتصال‌ها».
document.addEventListener("clinic:view", async e => {
  if (e.detail !== "connections") return;
  const head = document.querySelector("#view-connections .section-heading"); if (!head) return;
  let line = byId("deployed-version"); if (!line) { line = el("p", "", "muted deployed-version"); line.id = "deployed-version"; head.after(line); }
  try { const r = await fetch("/api/version", { credentials: "same-origin" }), j = await r.json(); line.textContent = j.version ? `نسخهٔ مستقر روی سرور: ${j.version}` : "نسخهٔ محلی؛ هنوز از main مستقر نشده است."; }
  catch { line.textContent = "نسخهٔ سرور خوانده نشد."; }
});
