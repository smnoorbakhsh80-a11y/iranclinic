"use strict";
// پنل بیماران (/patient): بیمار با موبایل + کد ملیِ ثبت‌شده وارد می‌شود. این فایل سمت کارکنان است:
// ۱) فهرست بیماران را به‌صورت «نمای حداقلی» به سرور می‌فرستد (سرور موبایل و کد ملی را فقط هش‌شده نگه می‌دارد)؛
// ۲) تب «درخواست‌های پنل بیمار» در صفحهٔ مدارک: درخواست نوبت و مدرک بارگذاری‌شده.
// نما هیچ دادهٔ پزشکی ندارد: نام کوچک، نوبت‌های آینده، باشگاه و وضعیت مدارک.

const patientPortal = { syncing: false, lastSync: 0, status: "new", rows: null, error: "" };
const ppStaff = () => !session.demo && session.user && !session.user.mustChange && (can("reception") || can("booking") || can("support"));

function ppDirectory() {
  const nid = new Map(), appts = new Map(), docs = new Map(), today = todayISO;
  for (const c of demo.state.cases) { const v = c.emr?.identity?.nationalCode; if (v && !nid.has(c.personId)) nid.set(c.personId, v); }
  for (const a of demo.state.appointments) if (a.date >= today && a.status === "booked") (appts.get(a.personId) || appts.set(a.personId, []).get(a.personId)).push(a);
  // ویزیت‌های بعد عمل: فقط نام مرحله و بازهٔ دوهفته‌ای (بدون دادهٔ پزشکی)
  const caseOwner = new Map(demo.state.cases.map(c => [c.id, c.personId])), visits = new Map();
  for (const f of demo.state.followups) { if (f.status === "done" || f.periodUnit === "hours" || !f.dueDate || f.dueDate < addDays(today, -14)) continue; const pid = caseOwner.get(f.caseId); if (pid) (visits.get(pid) || visits.set(pid, []).get(pid)).push(f); }
  // مسیر بعد از عمل (فاز C): همهٔ ویزیت‌های آخرین عملِ انجام‌شده با بازهٔ دقیق نیمه‌ماه شمسی؛ نوع عمل و دادهٔ پزشکی نمی‌رود.
  const lastSurgery = new Map();
  for (const s of demo.state.surgeries || []) { if (s.status !== "completed" || !s.actualDate) continue; const pid = caseOwner.get(s.caseId); if (pid && !(lastSurgery.get(pid)?.actualDate > s.actualDate)) lastSurgery.set(pid, s); }
  for (const x of intake.data.docs) if (x.personId) (docs.get(x.personId) || docs.set(x.personId, []).get(x.personId)).push(x);
  const out = [];
  for (const p of demo.people) {
    const code = p.nationalCode || nid.get(p.id);
    if (!p.phone || !code) continue;
    const m = typeof club === "object" ? club.data.members[p.id] : null;
    const view = {
      name: String(p.name || "").trim().split(/\s+/)[0] || "",
      appointments: (appts.get(p.id) || []).sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`)).slice(0, 5)
        .map(a => ({ date: a.date, time: a.time || "", service: demo.services[a.service] || "", department: a.department || "" })),
      visits: (visits.get(p.id) || []).sort((a, b) => a.dueDate.localeCompare(b.dueDate)).slice(0, 4).map(f => ({ label: f.label, window: typeof r6Window === "function" ? r6Window(f.dueDate) : f.dueDate })),
      postop: ppPostop(lastSurgery.get(p.id)),
      ampoule: ppAmpoule(p.id),
      beauty: ppBeauty(p.id),
      club: m ? { points: club.balance(p.id), tier: club.tiers.find(t => t.id === m.tier)?.name || "", code: m.code } : null,
      docs: (docs.get(p.id) || []).slice(-10).map(x => ({ type: intake.docTypes.find(t => t.id === x.docType)?.name || "", status: intake.statusNames[x.status] || "", note: x.status === "rejected" ? x.note || "" : "" })),
    };
    out.push({ id: p.id, phone: normalizeDigits(String(p.phone)), nid: normalizeDigits(String(code)), view });
  }
  return out;
}

// بازهٔ ویزیت: نیمهٔ اول (۱ تا ۱۴) یا دوم (۱۵ تا آخر) ماه شمسیِ موعد؛ همان قاعدهٔ «هفتهٔ اول و دوم / سوم و چهارم» پشتیبانی.
function ppWindow(iso) {
  const days = jalaliMonthDays(jalaliMonthStart(iso)), i = days.indexOf(iso);
  return i < 14 ? [days[0], days[13]] : [days[14], days.at(-1)];
}
function ppPostop(s) {
  if (!s) return null;
  const steps = demo.state.followups.filter(f => f.surgeryId === s.id && f.periodUnit !== "hours" && f.dueDate).sort((a, b) => a.dueDate.localeCompare(b.dueDate)).slice(0, 12)
    .map(f => { const [from, to] = ppWindow(f.dueDate); return { label: f.label, from, to, done: f.status === "done" }; });
  return { since: s.actualDate, steps }; // روزشمار در خود پنل بیمار حساب می‌شود تا فهرست هر روز دوباره فرستاده نشود
}

// برنامهٔ تزریق آمپول: دوز تثبیت، فاصله، نوبت بعدی و تزریق‌های اخیر. هیچ مبلغی نمی‌رود.
function ppAmpoule(pid) {
  const c = demo.state.cases.filter(x => x.personId === pid && x.service === "ampoule" && (x.ampouleStabilization || x.doses?.length)).at(-1);
  if (!c) return null;
  const st = c.ampouleStabilization || null, doses = (c.doses || []).slice().sort((a, b) => a.date.localeCompare(b.date)).slice(-8);
  return { medicine: st?.medicine || doses.at(-1)?.medicine || "", dose: st?.dose ?? null, unit: st?.unit || doses.at(-1)?.unit || "", every: st?.intervalDays || null,
    next: typeof demo.ampouleNextDue === "function" ? demo.ampouleNextDue(c) : null, doses: doses.map(d => ({ date: d.date, dose: d.dose, unit: d.unit })) };
}
// خدمت‌های زیبایی انجام‌شده: فقط نام خدمت و تاریخ؛ قیمت، تخفیف و وضعیت پرداخت نمی‌رود.
function ppBeauty(pid) {
  const sales = (typeof beauty === "object" && demo.state.beauty?.sales || []).filter(x => x.personId === pid).sort((a, b) => a.date.localeCompare(b.date)).slice(-10);
  return sales.length ? { done: sales.map(x => ({ date: x.date, items: x.lines.map(l => l.name).slice(0, 4) })) } : null;
}

async function ppDigest(entry) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(entry)));
  return Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, "0")).join("");
}

const ppPost = (path, body) => fetch(path, { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
  .then(async r => { const j = await r.json().catch(() => ({})); if (!r.ok) throw Error(j.error || "ارتباط با سرور برقرار نشد."); return j; });

async function patientSync() {
  if (!ppStaff() || patientPortal.syncing || !crypto.subtle) return null;
  patientPortal.syncing = true;
  try {
    const r = await fetch("/api/patient/sync-state", { credentials: "same-origin", cache: "no-store" }); if (!r.ok) return null;
    const known = await r.json(), changed = [];
    for (const e of ppDirectory()) { e.digest = await ppDigest(e); if (known[e.id] !== e.digest) changed.push(e); }
    // فقط درج و به‌روزرسانی؛ هیچ بیماری از فهرست پنل حذف نمی‌شود (بند ۱۷).
    for (let i = 0; i < changed.length; i += 1000) await ppPost("/api/patient/sync", { entries: changed.slice(i, i + 1000) });
    patientPortal.lastSync = Date.now();
    return { changed: changed.length };
  } catch { return null; } finally { patientPortal.syncing = false; }
}
// بعد از آماده شدن دادهٔ ذخیره‌شده یک بار، بعد هر ۱۰ دقیقه.
(function ppSchedule() {
  const ready = () => typeof storeState === "object" && storeState.ready;
  const wait = setInterval(() => { if (!ready()) return; clearInterval(wait); patientSync(); setInterval(patientSync, 10 * 60 * 1000); }, 3000);
})();

// مدرکی که بیمار در پنل بیمار بارگذاری کرده، به پروندهٔ خودش در پنل اصلی می‌نشیند (منتظر بررسی) و درخواستش بسته می‌شود.
// تکراری نمی‌شود: receive با شناسهٔ pp-<درخواست> رد می‌کند.
async function ppMoveDocs(rows) {
  let moved = 0;
  for (const x of rows.filter(x => x.kind === "doc" && x.status === "new")) {
    try { if (intake.receive({ id: `pp-${x.id}`, portalPerson: x.personId, fileId: x.fileId, docType: x.docType, mime: x.mime, size: x.size, fileName: x.fileName, receivedAt: new Date(x.created * 1000).toISOString() })) moved++; await ppPost("/api/patient/requests/update", { id: x.id, status: "done", reply: "رسید؛ پس از بررسی نتیجه همین‌جا دیده می‌شود." }); x.status = "done"; }
    catch (e) { x.error = e.message; }
  }
  if (moved) document.dispatchEvent(new Event("change"));
  return moved;
}
// بدون اینکه کسی صفحهٔ «مدارک» را باز کند، هر دو دقیقه مدارک تازهٔ بیماران وارد پرونده‌ها می‌شود (فقط مرورگر کارکنان پذیرش، نوبت‌دهی و پشتیبانی).
let ppPulling = false;
async function ppPullDocs() {
  if (!ppStaff() || ppPulling || !(typeof storeState === "object" && storeState.ready)) return 0;
  ppPulling = true;
  try { const r = await fetch("/api/patient/requests?status=new", { credentials: "same-origin", cache: "no-store" }); if (!r.ok) return 0; const j = await r.json().catch(() => []); return Array.isArray(j) ? await ppMoveDocs(j) : 0; }
  catch { return 0; } finally { ppPulling = false; }
}
setInterval(ppPullDocs, 2 * 60 * 1000); setTimeout(ppPullDocs, 8000);

async function ppLoad() {
  if (session.demo) { patientPortal.rows = []; patientPortal.error = "در اجرای دمو پنل بیمار به سرور وصل نیست."; return; }
  try {
    const r = await fetch(`/api/patient/requests?status=${patientPortal.status}`, { credentials: "same-origin", cache: "no-store" }), j = await r.json().catch(() => ({}));
    if (!r.ok) throw Error(j.error || "خواندن درخواست‌ها ناموفق بود.");
    const moved = await ppMoveDocs(j);
    patientPortal.rows = j; patientPortal.error = moved ? `${faDigits(moved)} مدرک تازه به صف «مدارک سایت» رفت.` : "";
  } catch (e) { patientPortal.rows = []; patientPortal.error = session.demo ? "در اجرای دمو پنل بیمار به سرور وصل نیست." : e.message; }
  if (intakeState.tab === "portal") renderIntake();
}

function renderPatientRequests(root) {
  if (patientPortal.rows === null) ppLoad(); // در دمو همین‌جا و بی‌درنگ پر می‌شود
  const bar = el("div", undefined, "panel list-filters");
  bar.append(selectFilter("وضعیت", [["new", "تازه"], ["done", "انجام‌شده"], ["rejected", "ردشده"], ["all", "همه"]], patientPortal.status, v => { patientPortal.status = v; patientPortal.rows = null; renderIntake(); }),
    action("به‌روزرسانی", () => { patientPortal.rows = null; renderIntake(); }));
  root.append(bar, el("p", "بیمار با موبایل و کد ملیِ ثبت‌شده در پرونده وارد پنل بیمار می‌شود. درخواست نوبت را این‌جا ببینید؛ مدرک‌ها خودکار به صف «مدارک سایت» می‌روند.", "muted"));
  if (patientPortal.error) root.append(el("p", patientPortal.error, "data-message"));
  if (patientPortal.rows === null) { root.append(el("p", "در حال خواندن…", "muted")); return; }
  const rows = patientPortal.rows.filter(x => x.kind === "booking" || x.kind === "message" || patientPortal.status !== "new");
  const body = finTable(root, ["بیمار", "درخواست", "جزئیات", "ثبت", "وضعیت", "اقدام"], [], ""); body.replaceChildren();
  const names = { new: "تازه", done: "انجام‌شده", rejected: "ردشده" };
  for (const x of rows) {
    const tr = el("tr"), when = [x.day ? jalaliText(x.day) : "", x.part].filter(Boolean).join(" · ");
    const detail = x.kind === "message" ? `${({ question: "سؤال", food: "تغذیه", wound: "زخم و بخیه", drug: "دارو", other: "سایر" })[x.topic] || "سایر"} · ${x.text || ""}` : x.kind === "booking" ? [when || "روز آزاد", x.note].filter(Boolean).join(" · ") : `${intake.docTypes.find(t => t.id === x.docType)?.name || "مدرک"} · ${x.fileName || ""}`;
    for (const c of [person(x.personId), x.kind === "message" ? "پیام به پشتیبانی" : x.kind === "booking" ? `نوبت ${({ surgery: "جراحی چاقی", therapy: "جراحی درمانی", ampoule: "آمپول لاغری", nutrition: "تغذیه", beauty: "زیبایی", postop: "ویزیت بعد از عمل" })[x.service] || ""}` : "مدرک",
      detail, timestamp(new Date(x.created * 1000).toISOString()), `${names[x.status] || x.status}${x.reply ? ` · ${x.reply}` : ""}${x.error ? ` · ${x.error}` : ""}`]) tr.append(el("td", c));
    const td = el("td"); tr.append(td); body.append(tr);
    if (x.status === "new") {
      const reply = textInput("", 120); reply.placeholder = "پاسخ کوتاه به بیمار"; reply.setAttribute("aria-label", "پاسخ به بیمار");
      const done = async status => { try { await ppPost("/api/patient/requests/update", { id: x.id, status, reply: reply.value }); patientPortal.rows = null; renderIntake(); message("intake-status", status === "done" ? "ثبت شد؛ بیمار در پنل خودش می‌بیند." : "رد شد."); } catch (e) { message("intake-status", e.message, true); } };
      if (x.kind === "message") td.append(reply, action("پاسخ داده شد", () => done("done"), "text-button"));
      else td.append(action("ثبت نوبت", () => { navigateToView("appointments"); const sel = byId("demo-person"); if (sel) { sel.value = x.personId; sel.dispatchEvent(new Event("change", { bubbles: true })); } }, "text-button"), reply,
        action("نوبت داده شد", () => done("done"), "text-button"), action("رد", () => done("rejected"), "text-button"));
    }
  }
  if (!rows.length) emptyRow(body, patientPortal.status === "new" ? "درخواست تازه‌ای نیست." : "موردی با این وضعیت نیست.", 6);
  if (targetsIsManager()) root.append(ppSurveyBox());
}

// نظرسنجی‌های پرس‌لاین در پنل بیمار (فقط مدیر): هر بیمار نظرسنجی مرحلهٔ خودش را می‌بیند.
const ppSurveyState = { data: null, error: "" };
function ppSurveyBox() {
  const box = el("section", undefined, "panel pp-surveys"); box.id = "pp-surveys";
  box.append(el("h3", "نظرسنجی‌های پرس‌لاین در پنل بیمار"), el("p", "نشانی هر نظرسنجی را از پرس‌لاین کپی کنید. بیمار بعد از عمل فقط نظرسنجی بازهٔ خودش را می‌بیند؛ آمپول و زیبایی به بیماران همان خدمت نشان داده می‌شود. هیچ شناسه‌ای از بیمار به نشانی اضافه نمی‌شود.", "muted"));
  if (session.demo) { box.append(el("p", "در اجرای دمو پنل بیمار به سرور وصل نیست.", "data-message")); return box; }
  if (!ppSurveyState.data) {
    fetch("/api/patient/surveys", { credentials: "same-origin", cache: "no-store" }).then(r => r.ok ? r.json() : Promise.reject()).then(j => { ppSurveyState.data = j; renderIntake(); })
      .catch(() => { ppSurveyState.data = { items: {}, labels: {} }; ppSurveyState.error = "خواندن نشانی‌ها ممکن نشد."; renderIntake(); });
    box.append(el("p", "در حال خواندن…", "muted")); return box;
  }
  const grid = el("div", undefined, "bt-grid"), inputs = {};
  for (const [k, label] of Object.entries(ppSurveyState.data.labels || {})) { const i = textInput(ppSurveyState.data.items?.[k] || "", 320); i.dir = "ltr"; i.placeholder = "https://survey.porsline.ir/s/…"; i.dataset.survey = k; inputs[k] = i; grid.append(labelled(label, i, true)); }
  box.append(grid);
  if (ppSurveyState.error) box.append(el("p", ppSurveyState.error, "data-message warning"));
  box.append(action("ثبت نشانی نظرسنجی‌ها", async () => {
    try { const j = await ppPost("/api/patient/surveys", { items: Object.fromEntries(Object.entries(inputs).map(([k, i]) => [k, i.value.trim()])) }); ppSurveyState.data.items = j.items; ppSurveyState.error = ""; renderIntake(); message("intake-status", `${faDigits(j.saved)} نظرسنجی در پنل بیمار فعال است.`); }
    catch (e) { ppSurveyState.error = e.message; renderIntake(); }
  }, "refresh-button pp-surveys-save"));
  return box;
}
