"use strict";
LUCIDE["house"] ||= '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>';
LUCIDE["settings"] ||= '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>';
LUCIDE["menu"] ||= '<path d="M4 12h16"/><path d="M4 6h16"/><path d="M4 18h16"/>';
LUCIDE["x"] ||= '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>';

// زبانه‌ها به ترتیب کار روزانه؛ صفحه‌های «hidden» زبانه ندارند ولی زیر همان گزینه باز می‌شوند (فرم کامل کارشناس، تقسیم لید).
// هر بخش می‌تواند چند گروه داشته باشد (زبانه‌های دوسطحی): بالا گروه، پایین صفحه‌های همان گروه؛ هیچ صفحه‌ای پنهان نمی‌ماند.
const hubG = groups => ({ g: groups, v: groups.flatMap(([, vs]) => vs) });
const HUBS = [
  { id: "today", t: "امروز من", ic: "house", v: ["mydesk"], hidden: ["workdesk", "myagenda"] },
  { id: "leads", t: "فروش", ic: "phone-call", v: ["leads", "instagramleads", "websiteintake", "consults"], hidden: ["ccsalmani", "ccmohseni", "ccampoule", "saleswork", "surgeryleads", "ampoulepool", "callcenter"] },
  { id: "reception", t: "پذیرش", ic: "clipboard-list", ...hubG([["نوبت‌ها", ["appointments", "clinicday", "schedule"]], ["پذیرش و پرونده", ["reception", "admitted", "patientfiles", "intake"]], ["صندوق", ["billing", "patientaccount"]]]) },
  { id: "nutrition", t: "تغذیه", ic: "stethoscope", v: ["nutrition", "groupsessions", "ampoulefile"] },
  { id: "patients", t: "پزشکان و قوتی", ic: "user", v: ["hospital", "doctors", "preopcheck"] },
  { id: "operation", t: "روز جراحی", ic: "calendar-days", v: ["doctor", "patientfinance", "surgerycontrol"] },
  { id: "support", t: "پشتیبانی", ic: "message-square-text", v: ["supportvisits", "postop"] },
  // دور ۵: همهٔ صفحه‌های زیبایی در یک بخش؛ مسیر زیبایی مثل جراحی (تماس ← مشاوره ← نوبت ← پذیرش ← فروش و مالی ← تکرار).
  { id: "beauty", t: "زیبایی", ic: "sparkles", ...hubG([["تماس و مشاوره", ["beautycalls", "beautyconsult", "beautyrepeat"]], ["پرونده و فروش", ["beautyfile", "beautysales"]], ["گزارش", ["beautyentry"]]]) },
  { id: "marketing", t: "مارکتینگ", ic: "megaphone", ...hubG([["تبلیغات و قیف", ["adsmanual"]], ["محتوا", ["contentplan", "contentsheet"]], ["باشگاه و تماس", ["club", "sms", "voip"]]]) },
  { id: "finance", t: "حسابداری", ic: "wallet", ...hubG([["دریافت و پرداخت", ["fin-receipts", "fin-costs", "fin-pettycash", "fin-transfers", "fin-deposits"]], ["چک و اقساط", ["fin-cheques", "fin-installments", "fin-treasury"]], ["اسناد و حساب‌ها", ["fin-vouchers", "fin-review", "fin-reconcile", "fin-bankrec", "fin-reports", "fin-month", "fin-split", "fin-forecast"]], ["انبار", ["inv-factors", "inv-transfers", "inv-count", "inv-products"]], ["حقوق و تنظیمات", ["fin-payroll", "fin-setup"]]]) },
  { id: "internal", t: "ارتباط داخلی", ic: "message-square-text", v: ["chat", "letters", "minutes", "planner", "admin"] },
  // دور ۵: گزارش‌ها جمع‌وجور — پنج صفحه در دو گروه؛ بقیه از جست‌وجو یا پیوند همان صفحه باز می‌شوند.
  { id: "reports", t: "گزارش‌ها", ic: "chart-column", ...hubG([["مدیریت", ["overview", "mgmtreport", "targets"]], ["بخش‌ها", ["reportsmgmt", "myreport", "unitreports"]]]), hidden: ["journeyentry", "benchmark", "financial", "crm", "reports"] },
];
const HUBS_FOOT = [
  { id: "settings", t: "تنظیمات", ic: "settings", v: ["users", "connections", "auditlog", "integrationmap", "scenarios", "demowalkthrough"] },
  { id: "me", t: "حساب من", ic: "user", v: ["account", "payroll"] },
];
// نام کوتاه زبانه‌ها (نام کامل صفحه همان عنوان بالای صفحه است)
const TAB_LABEL = {
  mydesk: "کارهای امروز", workdesk: "کارهای داخلی", referrals: "ارجاع بین بخش‌ها", myagenda: "تقویم من",
  leads: "همهٔ لیدها", instagramleads: "اینستاگرام", websiteintake: "فرم سایت", consults: "مشاورهٔ مالی و ویزیت آنلاین",
  appointments: "نوبت‌دهی", clinicday: "روز مطب", schedule: "تنظیم نوبت‌دهی", doctor: "روز جراحی", groupsessions: "جلسات گروهی",
  patientfiles: "پرونده‌ها", hospital: "اتاق قوتی", preopcheck: "مدارک عمل", supportvisits: "ویزیت پشتیبانی", postop: "تماس‌های روزانه", nutrition: "تغذیه", ampoulefile: "آمپول", beautycalls: "تماس زیبایی", beautyconsult: "مشاورهٔ زیبایی", beautyrepeat: "یادآوری تکرار", beautyfile: "پرونده‌های زیبایی", intake: "مدارک سایت",
  reception: "ثبت پذیرش", admitted: "پذیرش‌شده‌های امروز", billing: "صندوق", patientaccount: "ودیعه و حساب", patientfinance: "مالی عمل", surgerycontrol: "کنترل اقلام عمل", beautysales: "فروش زیبایی",
  overview: "نمای کلی", targets: "هدف‌ها", mgmtreport: "گزارش مدیریت", reportsmgmt: "گزارش بخش‌ها", myreport: "گزارش بخش من", unitreports: "گزارش روزانه", benchmark: "بنچمارک", financial: "داشبورد مالی", crm: "سی‌آر‌ام", reports: "خلاصهٔ شیت‌ها", journeyentry: "سفر بیمار",
  "fin-receipts": "دریافت و پرداخت", "fin-costs": "هزینه و درآمد", "fin-pettycash": "تنخواه", "fin-transfers": "انتقال وجه", "fin-cheques": "چک‌ها", "fin-installments": "اقساط", "fin-deposits": "ودیعه‌ها", "fin-vouchers": "اسناد", "fin-review": "مرور حساب‌ها", "fin-reports": "گزارش‌های مالی", "inv-factors": "فاکتورها", "inv-transfers": "حواله‌ها", "inv-count": "انبارگردانی", "inv-products": "کالا و پکیج", "fin-treasury": "شرکت‌ها و صرافی", "fin-reconcile": "تطبیق مالی", "fin-bankrec": "مغایرت بانک", "fin-month": "دادهٔ ماه", "fin-split": "تقسیم سود", "fin-forecast": "پیش‌بینی", "fin-payroll": "حقوق", "fin-setup": "تعاریف پایه",
  chat: "گفت‌وگو", letters: "نامه‌ها", minutes: "صورتجلسه‌ها", planner: "اهداف و برنامه‌ها", admin: "امور اداری",
  club: "باشگاه مشتریان", sms: "پیامک", voip: "تلفن", contentplan: "برنامهٔ محتوا", contentsheet: "محتوا", adsmanual: "تبلیغات",
  users: "کاربران و دسترسی", connections: "اتصال‌ها", auditlog: "گزارش دسترسی", integrationmap: "نقشهٔ یکپارچه", scenarios: "سناریوهای آزمون", demowalkthrough: "تمرین مسیر بیمار",
  account: "حساب من", payroll: "پرداختی من",
};
const ALL_HUBS = [...HUBS, ...HUBS_FOOT];
let departmentReport = null;
const DEPARTMENT_REPORTS = {
  leads: ["sales", "sales"], reception: ["booking", "booking"], nutrition: ["ampoule", "support"],
  patients: ["surgery", "doctor"], operation: ["surgery", "doctor"], support: ["support", "support"],
  beauty: ["beauty", "beauty"], marketing: ["engagement", "marketing"], finance: ["finance", "fin"],
  internal: ["internal", "workdesk"],
};
const hubOf = view => view === "myreport" && departmentReport ? departmentReport.hub : ALL_HUBS.find(h => h.v.includes(view) || h.hidden?.includes(view));
const viewOk = v => !!byId(`view-${v}`) && (typeof canView !== "function" || !session.authorized || canView(v));
const hubViews = h => h.v.filter(viewOk).filter(v => v !== "myreport");

function openHub(h, trigger) {
  if (!hubViews(h).length) return;
  if (h.id === "today") { closeProtoSheet(); renderProtoNav(); navigateToView("mydesk"); return; }
  const desktop = !!trigger?.closest(".sidebar");
  if (!desktop && !document.body.classList.contains("p-sheet-open")) openProtoSheet();
  const menu = byId(desktop ? "p-nav" : "p-sheet");
  if (!menu) return;
  const back = () => {
    if (desktop) renderProtoNav();
    else openProtoSheet();
    byId(desktop ? "p-nav" : "p-sheet")?.querySelector(`[data-hub="${h.id}"]`)?.focus();
  };
  const active = document.querySelector(".view.active")?.id?.slice(5);
  const surface = el("div", undefined, "department-menu-body"), header = el("header"), title = el("h2", h.t);
  const backButton = action("بازگشت", back, "text-button");
  backButton.setAttribute("aria-label", "بازگشت به بخش‌ها");
  header.append(title, backButton);
  surface.style.setProperty("--menu-tone", getComputedStyle(trigger).getPropertyValue("--hub-accent").trim() || "#4c86ca");
  surface.append(header);
  const navigate = view => {
    if (!desktop) closeProtoSheet();
    const current = document.querySelector(".view.active")?.id?.slice(5);
    if (view === current && view === "myreport") { protoMarkActive(); internalRenderers.myreport(); }
    else navigateToView(view);
  };
  for (const [label, pages] of h.g || [["", h.v]]) {
    const choices = pages.filter(v => v !== "myreport" && viewOk(v));
    if (!choices.length) continue;
    const group = el("section", undefined, "department-menu-group");
    if (label) group.append(el("h3", label));
    for (const view of choices) {
      const link = el("a", TAB_LABEL[view] || titles[view] || view, "department-page");
      link.href = `#${view}`;
      if (view === active) link.setAttribute("aria-current", "page");
      link.addEventListener("click", e => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        navigate(view);
      });
      group.append(link);
    }
    surface.append(group);
  }
  const pair = DEPARTMENT_REPORTS[h.id];
  if (pair && viewOk("myreport") && (can("reports") || can(pair[1]))) {
    const report = action("گزارش این بخش", () => { departmentReport = { hub: h, tab: pair[0] }; navigate("myreport"); }, "department-page department-report");
    if (active === "myreport" && departmentReport?.hub === h) report.setAttribute("aria-current", "page");
    surface.append(report);
  }
  if (!desktop) surface.classList.add("p-sheet-box");
  menu.replaceChildren(surface);
  menu.dataset.department = h.id;
  menu.scrollTop = 0;
  surface.scrollIntoView({ block: "nearest", inline: "nearest" });
  backButton.focus({ preventScroll: true });
}

function hubLink(h) {
  const button = el("button", undefined, "p-hub");
  button.type = "button"; button.dataset.hub = h.id;
  button.setAttribute("aria-controls", "p-nav");
  button.append(icon(h.ic), el("span", h.t));
  button.addEventListener("click", () => openHub(h, button));
  return button;
}
function myInitials(name) { const p = String(name || "").trim().split(/\s+/); return (p[0]?.[0] || "") + (p[1]?.[0] || ""); }
function renderProtoNav() {
  const side = document.querySelector(".sidebar"); if (!side) return;
  let nav = byId("p-nav");
  if (!nav) {
    nav = el("nav", undefined, "p-nav"); nav.id = "p-nav"; nav.setAttribute("aria-label", "منوی اصلی");
    const foot = el("div", undefined, "p-foot"); foot.id = "p-foot";
    (side.querySelector(".brand") || side.firstElementChild)?.after(nav); nav.after(foot);
    document.body.classList.add("proto-shell");
  }
  delete nav.dataset.department;
  nav.replaceChildren(); const foot = byId("p-foot"); foot.replaceChildren();
  for (const h of HUBS) if (hubViews(h).length) nav.append(hubLink(h));
  const tools = document.querySelector(".topbar-actions");
  if (tools && tools.parentElement !== side) { tools.classList.add("sidebar-tools"); tools.prepend(byId("command-open")); side.append(tools); }
  if (viewOk("referrals")) foot.append(action("ارجاع‌ها", () => navigateToView("referrals"), "p-hub sidebar-referrals"));
  const settings = HUBS_FOOT[0]; if (hubViews(settings).length) foot.append(hubLink(settings));
  const me = el("a", undefined, "p-me"); me.href = "#account"; me.dataset.hub = "me";
  const name = session.user?.name || (typeof myName === "function" && myName()) || "کاربر", role = session.user?.roleLabel || session.user?.unit || (typeof units === "object" && units[myUnit?.()]) || "";
  me.append(el("span", myInitials(name), "av sm av-3"), Object.assign(el("span"), {}));
  me.lastChild.append(el("b", name), el("small", typeof role === "string" ? role : ""));
  me.addEventListener("click", e => { e.preventDefault(); openHub(HUBS_FOOT[1], me); });
  foot.append(me);
  protoMarkActive();
}
function protoMarkActive() {
  const v = document.querySelector(".view.active")?.id?.slice(5), h = v && hubOf(v);
  for (const link of document.querySelectorAll(".department-page[href]")) {
    if (link.hash === `#${v}`) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  for (const a of document.querySelectorAll("[data-hub]")) { const on = !!h && a.dataset.hub === h.id; a.classList.toggle("on", on); if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); }
}
// موبایل: نوار پایین چهارگانه (امروز، لیدها یا اولین بخش کاری، جست‌وجو، منو) و برگهٔ منو
function renderProtoBar() {
  let bar = byId("p-bar");
  if (!bar) { bar = el("nav", undefined, "p-bar"); bar.id = "p-bar"; bar.setAttribute("aria-label", "منوی پایین"); document.body.append(bar); }
  bar.replaceChildren();
  const visible = HUBS.filter(h => hubViews(h).length), second = visible.find(h => h.id !== "today");
  for (const h of [visible.find(h => h.id === "today"), second].filter(Boolean)) { const link = hubLink(h); link.setAttribute("aria-controls", "p-sheet"); bar.append(link); }
  const search = el("button", undefined, "p-hub"); search.type = "button"; search.append(icon("search"), el("span", "جست‌وجو"));
  search.addEventListener("click", () => byId("command-open")?.click());
  const menu = el("button", undefined, "p-hub"); menu.type = "button"; menu.id = "p-menu-btn"; menu.setAttribute("aria-expanded", "false"); menu.setAttribute("aria-controls", "p-sheet"); menu.append(icon("menu"), el("span", "منو"));
  menu.addEventListener("click", () => document.body.classList.contains("p-sheet-open") ? closeProtoSheet() : openProtoSheet());
  bar.append(search, menu);
}
function openProtoSheet() {
  let sh = byId("p-sheet");
  if (!sh) { sh = el("div", undefined, "p-sheet"); sh.id = "p-sheet"; sh.setAttribute("role", "dialog"); sh.setAttribute("aria-label", "همهٔ بخش‌ها"); document.body.append(sh); sh.addEventListener("click", e => { if (e.target === sh) closeProtoSheet(); }); }
  const box = el("div", undefined, "p-sheet-box"), list = el("div", undefined, "p-nav");
  for (const h of ALL_HUBS) if (hubViews(h).length) { const link = hubLink(h); link.setAttribute("aria-controls", "p-sheet"); list.append(link); }
  const mobileTools = el("div", undefined, "p-mobile-tools");
  mobileTools.append(
    action("ارجاع‌ها", () => { closeProtoSheet(); navigateToView("referrals"); }, "text-button"),
    action("حساب من", () => { closeProtoSheet(); navigateToView("account"); }, "text-button"),
  );
  delete sh.dataset.department;
  box.append(el("h2", "بخش‌ها"), list, mobileTools); sh.replaceChildren(box); protoMarkActive();
  document.body.classList.add("p-sheet-open"); byId("p-menu-btn")?.setAttribute("aria-expanded", "true"); list.querySelector("button")?.focus();
}
function closeProtoSheet() { const restore = document.body.classList.contains("p-sheet-open") && byId("p-sheet")?.contains(document.activeElement); document.body.classList.remove("p-sheet-open"); if (restore) byId("p-menu-btn")?.focus(); byId("p-menu-btn")?.setAttribute("aria-expanded", "false"); }
document.addEventListener("keydown", e => { if (e.key === "Escape" && document.body.classList.contains("p-sheet-open")) closeProtoSheet(); });

function protoRefresh() { renderProtoNav(); renderProtoBar(); }
document.addEventListener("clinic:view", e => { if (e.detail !== "myreport") departmentReport = null; protoMarkActive(); closeProtoSheet(); });
byId("internal-me")?.addEventListener("change", () => setTimeout(protoRefresh, 50));
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", protoRefresh, { once: true }); else protoRefresh();
// بعد از ورود (نقش و دسترسی معلوم می‌شود) منو دوباره ساخته می‌شود
let protoPending = document.body.classList.contains("session-pending");
new MutationObserver(() => { const p = document.body.classList.contains("session-pending"); if (protoPending && !p) protoRefresh(); protoPending = p; }).observe(document.body, { attributes: true, attributeFilter: ["class"] });

// ---------- «امروز من» عین نمونهٔ دمو: پیشرفت امروز، کارهای امروز با زبانه (همه، تماس، ویزیت، مدارک) و ردیف هر بیمار ----------
const deskTab = { k: "all" };
function deskTasks() {
  const st = demo.state, t = todayISO, unit = myUnit(), own = internal.me === "abdollahi" ? "مسئول آمپول" : myName(), mine = l => l?.owner === own;
  const r = { preset: "today", ...rangeFor("today") }, out = [];
  const wantCalls = unit === "callcenter" || internal.me === "abdollahi", wantVisits = ["reception", "nutrition", "beauty"].includes(unit) || wantCalls, wantDocs = unit === "room" || wantCalls;
  const hot = l => { try { return leadWarmth(l).level === "hot"; } catch { return false; } };
  const touchedToday = l => (l.history || []).some(h => String(h.at || "").slice(0, 10) === t && /ویرایش پرونده|نتیجهٔ تماس|پیگیری/.test(h.text || ""));
  if (wantCalls) for (const l of st.leads) {
    if (!mine(l) || l.importedHistorical) continue; const s = ccState(l);
    if (ccMatches(s, "today", r)) { out.push({ k: "call", l, p: l.personId, sub: `پیگیری ${faDigits(s.open?.attempt || 1)} · ${demo.services[l.service] || ""}`, when: tehranDay(s.open.dueAt) < t ? "عقب‌افتاده" : "سررسید امروز", hot: hot(l), act: "تماس", run: () => openLeadDrawer(l) }); }
    else if (s.q.new && (l.receivedDate || "") <= t && (l.receivedDate || "") >= addDaysIso(t, -3)) { out.push({ k: "call", l, p: l.personId, sub: `لید تازه از ${l.source || "منبع نامشخص"}`, when: l.receivedDate === t ? "امروز" : dayLabel(l.receivedDate), hot: hot(l), act: "تماس", run: () => openLeadDrawer(l) }); }
    else if (touchedToday(l)) out.push({ k: "call", l, p: l.personId, sub: "تماس امروز ثبت شد", when: "انجام شد", done: true, act: "پرونده", run: () => openLeadDrawer(l) });
  }
  if (wantVisits) for (const a of st.appointments) {
    if (a.date !== t || !["booked", "arrived"].includes(a.status)) continue;
    const l = a.leadId && st.leads.find(x => x.id === a.leadId); if (wantCalls ? !mine(l || a) : ![a.recordedBy, a.provider, a.owner].some(n => n === myName() || n === internal.me)) continue;
    out.push({ k: "visit", l, p: a.personId, sub: appointmentServiceLabel(a), when: a.time ? faDigits(a.time) : "امروز", done: a.status === "arrived", act: "پرونده", run: () => l && l.owner ? openLeadDrawer(l) : navigateToView("clinicday") });
  }
  if (wantDocs) for (const s of st.surgeries) {
    if (s.status !== "planned" || s.date < t || s.date > addDaysIso(t, 14)) continue;
    let missing = 0; try { missing = demo.mizitoChecklist(s.caseId).filter(i => i.index !== undefined && !i.done).length; } catch {}
    if (!missing) continue; const c = st.cases.find(x => x.id === s.caseId);
    if (!mine(c) && c?.responsible !== myName()) continue;
    out.push({ k: "docs", p: c?.personId, sub: `مدارک قبل عمل ناقص: ${faDigits(missing)} مورد`, when: `عمل ${dayLabel(s.date)}`, act: "بررسی", run: () => navigateToView("preopcheck") });
  }
  if (unit === "support") for (const f of st.followups) {
    if (f.owner !== own || f.status === "done" || f.dueDate > t) continue;
    const c = st.cases.find(c => c.id === f.caseId);
    if (!c) continue;
    const isCall = f.periodUnit === "hours" || /هپی‌کال/.test(f.label);
    out.push({ k: isCall ? "call" : "visit", p: c.personId, sub: f.label, when: jalaliText(f.dueDate),
      act: isCall ? "تماس" : "پرونده", run: () => isCall ? openSupportCase(c.id) : (navigateToView("supportvisits"), openVisitResult({caseId:c.id})) });
  }
  if (typeof myTaskBuckets === "function") {
    const { overdue, today, nodate } = myTaskBuckets();
    for (const item of [...overdue, ...today, ...nodate]) out.push({ k: "internal", title:item.title,
      sub:item.category, when:item.deadline ? jalaliText(item.deadline) : "بدون موعد", act:"باز کردن", run:()=>openTask(item.id) });
  }
  return out.sort((a, b) => (a.done ? 1 : 0) - (b.done ? 1 : 0) || (b.hot ? 1 : 0) - (a.hot ? 1 : 0));
}
function deskTaskCard(tasks) {
  const card = el("section", undefined, "p-card p-tasks"), head = el("div", undefined, "p-card-head");
  head.append(el("h2", "کارهای امروز"));
  const seg = el("div", undefined, "seg"); seg.setAttribute("role", "tablist"); seg.setAttribute("aria-label", "نوع کار");
  const count = k => tasks.filter(x => !x.done && (k === "all" || x.k === k)).length;
  for (const [k, t, ic] of [["all", "همه", "sparkles"], ["call", "تماس", "phone-call"], ["visit", "ویزیت", "stethoscope"], ["docs", "مدارک", "file-text"], ["internal","کار داخلی","clipboard-list"]]) {
    if (k !== "all" && !tasks.some(x => x.k === k)) continue;
    const b = el("button"); b.type = "button"; b.setAttribute("role", "tab"); const on = deskTab.k === k; b.classList.toggle("on", on); b.setAttribute("aria-selected", String(on));
    b.append(icon(ic), el("span", t), el("em", faDigits(count(k)))); b.addEventListener("click", () => { deskTab.k = k; renderDesk(); }); seg.append(b);
  }
  head.append(seg); card.append(head);
  const ul = el("ul", undefined, "task-list"), shown = tasks.filter(x => deskTab.k === "all" || x.k === deskTab.k);
  for (const x of shown.slice(0, 40)) {
    const name = x.p ? person(x.p) : x.title || "—", li = el("li", undefined, `task${x.done ? " is-done" : ""}`);
    const body = el("div", undefined, "t-body"), b = el("b", name); if (x.hot) { const d = el("span", "", "dot hot"); d.title = "داغ"; d.setAttribute("aria-label", "داغ"); b.append(d); }
    body.append(b, el("span", x.sub));
    const meta = el("div", undefined, "t-meta"), tm = el("time"); tm.append(icon("clock"), el("span", x.when)); meta.append(tm);
    const btn = el("button", undefined, `p-btn sm${x.act === "تماس" && !x.done ? " soft" : ""}`); btn.type = "button"; if (x.act === "تماس") btn.append(icon("phone-call")); btn.append(el("span", x.act)); btn.addEventListener("click", x.run);
    li.append(x.done ? Object.assign(el("span", undefined, "t-check"), {}) : avatar(name), body, meta, btn);
    if (x.done) li.firstChild.append(icon("circle-check"));
    ul.append(li);
  }
  if (!shown.length) ul.append(el("li", "کاری در این دسته نمانده است.", "p-empty"));
  if (shown.length > 40) ul.append(el("li", `و ${faDigits(shown.length - 40)} کار دیگر`, "p-empty"));
  card.append(ul); return card;
}
renderDesk = (orig => function () {
  orig.apply(this, arguments);
  const root = byId("mydesk-root"); if (!root) return;
  let tasks = []; try { tasks = deskTasks(); } catch (e) { console.warn(e); }
  if (!tasks.some(t => t.k === deskTab.k)) deskTab.k = "all";
  const open = tasks.filter(x => !x.done).length, done = tasks.filter(x => x.done).length;
  // پیشرفت امروز
  const hello = root.querySelector(".desk-hello");
  if (hello) {
    hello.querySelector(".desk-hello-num")?.remove();
    const pr = el("div", undefined, "p-progress"), tot = open + done;
    const ic = el("span", undefined, "p-progress-ico"); ic.append(icon("circle-check"));
    const tx = el("div"); tx.append(el("span", "پیشرفت امروز"), el("b", `${faDigits(done)} از ${faDigits(tot)} کار`));
    const bar = el("div", undefined, "p-bar-line"), fill = el("i"); fill.style.width = `${tot ? Math.round(done / tot * 100) : 0}%`; bar.append(fill);
    pr.append(ic, tx, bar); hello.append(pr);
    const sub = [...hello.querySelectorAll(".desk-hello-text p")].at(-1); if (sub && tot) sub.textContent = `${units[myUnit()] || ""} · ${open ? `${faDigits(open)} کار باز دارید` : "کار بازی ندارید"}`;
  }
  // کارهای امروز: کارت نمونه به‌جای فهرست صف‌ها؛ صف‌های بخش زیرش جمع‌شده
  const main = root.querySelector(".desk-main"); if (!main) return;
  const queues = [...main.children].filter(n => !n.matches("h3.desk-h"));
  main.replaceChildren(deskTaskCard(tasks));
  if (viewOk("myagenda")) {
    const calendar = action("", openDeskAgenda, "p-btn desk-calendar");
    calendar.setAttribute("aria-label", "تقویم من"); calendar.append(icon("calendar-days"), el("span", "تقویم من"));
    hello?.append(calendar);
  }
  if (viewOk("letters")) {
    const inbox = myInbox().filter(letterUnread);
    if (inbox.length) main.append(action("نامه‌های خوانده‌نشده من · " + faDigits(inbox.length), () => navigateToView("letters"), "p-btn"));
  }
  if (queues.length) { const det = el("details", undefined, "p-card p-queues"); det.append(el("summary", "صف‌های بخش (همهٔ کارهای باز بخش شما)")); queues.forEach(n => det.append(n)); main.append(det); }
})(renderDesk);

// ---------- پروندهٔ بیمار عین نمونهٔ دمو: سرصفحه با اقدام‌ها، نوار مراحل افقی، کارت «قدم بعدی»، اطلاعات اصلی، خط زمان ----------
// ساختار قبلی (.patient-overview > .bt-tab-row و محتوای زبانه‌ها) دست نمی‌خورد؛ فقط سرصفحه، ستون کناری و زبانهٔ «خط زمان» اضافه می‌شود.
function caseLead(c) { return demo.state.leads.filter(l => l.personId === c.personId && (l.service === c.service || !c.service)).at(-1) || demo.state.leads.filter(l => l.personId === c.personId).at(-1); }
function caseSteps(c) {
  const st = demo.state, L = caseLead(c), A = st.appointments.filter(a => a.personId === c.personId && a.status !== "cancelled").sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const S = st.surgeries.filter(s => s.caseId === c.id), done = S.find(s => s.status === "completed"), planned = S.find(s => s.status === "planned");
  const firstRes = (L?.history || []).find(h => /نتیجهٔ تماس|ویرایش پرونده|پیگیری/.test(h.text || ""));
  const arrived = A.find(a => a.status === "arrived");
  const after = done && (c.history || []).find(h => String(h.at || "").slice(0, 10) > String(done.actualDate || done.date) && /تماس|ویزیت|پشتیبانی/.test(h.text || ""));
  const day = x => x ? String(x).slice(0, 10) : "";
  const steps = c.service === "surgery"
    ? [["لید", day(L?.receivedDate || L?.history?.[0]?.at)], ["تماس و مشاوره", day(firstRes?.at)], ["نوبت مطب", day(A[0]?.date)], ["ویزیت پزشک", day(arrived?.date)], ["هماهنگی عمل", day((planned || done)?.date)], ["عمل", day(done?.actualDate || (done && done.date))], ["پیگیری بعد عمل", day(after?.at)]]
    : [["لید", day(L?.receivedDate || L?.history?.[0]?.at)], ["تماس و مشاوره", day(firstRes?.at)], ["نوبت", day(A[0]?.date)], ["ویزیت", day(arrived?.date)], ["پیگیری", day((c.history || []).filter(h => /پیگیری|تماس/.test(h.text || "")).at(-1)?.at)]];
  const nowIdx = steps.findIndex(s => !s[1]);
  return steps.map((s, i) => ({ t: s[0], d: s[1], state: s[1] && (nowIdx === -1 || i < nowIdx) ? "done" : i === nowIdx ? "now" : "" }));
}
function patientHead(c) {
  const p = demo.people.find(x => x.id === c.personId), name = person(c.personId), L = caseLead(c);
  const head = el("section", undefined, "p-card p-head"), who = el("div", undefined, "p-who"), tx = el("div");
  tx.append(el("h1", name), el("p", [demo.services[c.service], c.source || L?.source, c.responsible ? `مسئول: ${c.responsible}` : ""].filter(Boolean).join(" · "), "muted"));
  const tags = el("div", undefined, "tags"); try { tags.append(el("span", stageForCase(c.id), "tag cc-tag-follow")); } catch {}
  if (L) { try { const w = leadWarmth(L); if (LW_LABEL[w.level]) tags.append(el("span", LW_LABEL[w.level], `tag lw-${w.level}`)); } catch {} }
  const emr = c.emr || {}, bmi = emr.BMI || emr["BMI"] || c.medical?.BMI; if (bmi) tags.append(el("span", `BMI ${faDigits(bmi)}`, "tag neutral"));
  tx.append(tags); who.append(avatar(name, "lg"), tx);
  const acts = el("div", undefined, "p-actions");
  if (/[0-9۰-۹]{6,}/.test(p?.phone || "")) { const a = el("a", undefined, "p-btn primary"); a.href = `tel:${p.phone}`; a.append(icon("phone-call"), el("span", "تماس")); acts.append(a); }
  for (const [t, v, ic] of [["نوبت تازه", "appointments", "calendar-days"], ["پذیرش", "reception", "clipboard-list"]]) if (typeof canView !== "function" || canView(v)) { const b = action("", () => navigateToView(v), "p-btn"); b.append(icon(ic), el("span", t)); acts.append(b); }
  const ol = el("ol", undefined, "journey"); ol.setAttribute("aria-label", "مسیر بیمار");
  for (const s of caseSteps(c)) { const li = el("li", undefined, s.state); if (s.state === "now") li.setAttribute("aria-current", "step"); li.append(el("i"), el("b", s.t), el("span", s.d ? dayLabel(s.d).replace(/\s*[۰-۹]{4}$/, "") : "—")); ol.append(li); }
  ol.style.gridTemplateColumns = `repeat(${ol.children.length}, minmax(0, 1fr))`;
  head.append(who, acts, ol); return head;
}
function patientNext(c) {
  const L = caseLead(c), card = el("section", undefined, "p-card p-next"); card.append(el("h2", "قدم بعدی"));
  let big = "", sub = ""; const btns = el("div", undefined, "row-btns");
  if (L && L.owner) { const s = ccState(L); big = ccNextStep(L, s); sub = `مسئول: ${L.owner}`; btns.append(action("ثبت تماس", () => openLeadDrawer(L), "p-btn primary"), action("فرم کامل کارشناس", () => { try { openOperatorLead(L, "patientfiles"); } catch (e) { v5Toast(e.message, "circle-alert", "error"); } }, "p-btn ghost")); }
  else { try { big = stageForCase(c.id); } catch { big = "مرحلهٔ جاری ثبت نشده"; } sub = c.responsible ? `مسئول: ${c.responsible}` : ""; }
  card.append(el("p", big, "big")); if (sub) card.append(el("p", sub, "muted")); if (btns.children.length) card.append(btns);
  return card;
}
function patientFacts(c) {
  const emr = c.emr || {}, rec = demo.state.receptions.find(r => r.caseId === c.id), rp = rec?.profile || {};
  const card = el("section", undefined, "p-card p-facts"); card.append(el("h2", "اطلاعات اصلی"));
  const dl = el("dl", undefined, "facts");
  const hw = [emr["قد"], emr["وزن"]].filter(Boolean).map(faDigits).join(" · ");
  for (const [k, v, ic] of [["خدمت", demo.services[c.service], "stethoscope"], ["قد و وزن", hw, "chart-column"], ["بیمه", rp.insurance || c.medical?.["بیمه"], "file-text"], ["منبع آشنایی", c.source || rp.source, "sparkles"], ["معرف", rp.referrer && rp.referrer !== "ثبت نشده" ? rp.referrer : (c.emr?.identity?.referrer || ""), "users"], ["شماره پرونده", typeof fileNumber === "function" ? fileNumber(c) : "", "clipboard-list"]]) {
    if (!v) continue; const row = el("div"), dt = el("dt"); dt.append(icon(ic), el("span", k)); row.append(dt, el("dd", String(v))); dl.append(row);
  }
  card.append(dl); return card;
}
function patientTimeline(c) {
  const wrap = el("div", undefined, "p-timeline"), L = caseLead(c);
  const form = el("form", undefined, "composer"), inp = el("input"); inp.placeholder = "یادداشت تازه برای همهٔ بخش‌ها…"; inp.maxLength = 300; inp.setAttribute("aria-label", "یادداشت تازه");
  const add = el("button", undefined, "p-btn"); add.type = "submit"; add.append(icon("file-text"), el("span", "ثبت یادداشت"));
  form.append(inp, add);
  form.addEventListener("submit", e => { e.preventDefault(); const t = inp.value.trim(); if (!t) return; (c.history ||= []).push({ at: new Date(Date.now() + clockOffset).toISOString(), text: `یادداشت: ${t}`, by: whoAmI() }); if (typeof storeSoon === "function") storeSoon(); renderCases(); v5Toast("یادداشت ثبت شد."); });
  const items = [...(c.history || []).map(h => ({ ...h, src: "پرونده", tone: "green" })), ...(L?.history || []).map(h => ({ ...h, src: L.owner ? "کال‌سنتر" : "لید", tone: "blue" }))]
    .filter(h => h.at).sort((a, b) => String(b.at).localeCompare(String(a.at)));
  const ul = el("ol", undefined, "history");
  for (const h of items.slice(0, 40)) {
    const li = el("li"), hd = el("div", undefined, "h-head"); li.append(el("i", undefined, `h-dot ${/یادداشت/.test(h.text) ? "violet" : h.tone}`));
    hd.append(el("span", h.src, `tag ${h.tone === "blue" ? "cc-tag-follow" : "cc-tag-booked"}`)); if (h.by) hd.append(el("b", h.by)); hd.append(el("time", timestamp(h.at)));
    li.append(hd, el("p", h.text)); ul.append(li);
  }
  if (!items.length) ul.append(el("li", "هنوز رویدادی ثبت نشده است.", "p-empty"));
  wrap.append(form, ul); return wrap;
}
if (typeof buildPatientOverview === "function") {
  patientOverviewTab = "timeline";
  buildPatientOverview = (orig => function (c) {
    const root = orig(c), tabs = root.querySelector(":scope > .bt-tab-row"), content = root.querySelector(":scope > .bt-tab-row + *"), identity = root.querySelector(":scope > .bastani-identity");
    if (!tabs || !content) return root;
    const tb = action("خط زمان", () => { patientOverviewTab = "timeline"; renderCases(); }, "bt-tab"); tb.setAttribute("aria-selected", String(patientOverviewTab === "timeline")); tabs.prepend(tb);
    if (patientOverviewTab === "timeline") content.replaceChildren(patientTimeline(c));
    root.classList.add("p-file"); content.classList.add("p-file-content");
    const aside = el("aside", undefined, "p-file-aside"); aside.append(patientNext(c), patientFacts(c));
    if (identity) { const det = el("details", undefined, "p-card p-ident"); det.append(el("summary", "همهٔ اطلاعات هویتی"), identity); aside.append(det); }
    root.prepend(patientHead(c)); root.append(aside);
    return root;
  })(buildPatientOverview);
}

// ---------- نوبت‌دهی: اول فهرست نوبت‌ها، فرم فقط با «نوبت تازه» یا شروع نوبت از لید/پرونده ----------
function apptMode(form) {
  const root = byId("view-appointments"), list = root?.querySelector(".all-appointments"), f = byId("demo-appointment-form"); if (!root || !list || !f) return;
  if (list.nextElementSibling !== f && byId("demo-appointment-metrics")) byId("demo-appointment-metrics").after(list);
  list.open = true; root.classList.toggle("appt-list", !form); root.classList.toggle("appt-form", !!form);
  const nb = byId("demo-new-booking"); if (nb && !nb.dataset.proto) { nb.dataset.proto = "1"; nb.className = "p-btn primary"; nb.replaceChildren(icon("plus"), el("span", "نوبت تازه")); }
  let back = byId("appt-back"); if (!back) { back = action("بازگشت به فهرست نوبت‌ها", () => apptMode(false), "text-button cc-back"); back.id = "appt-back"; f.before(back); }
}
const apptOpens = orig => function (...a) { const r = orig.apply(this, a); apptMode(true); return r; };
if (typeof beginBooking === "function") beginBooking = apptOpens(beginBooking);
if (typeof beginCaseBooking === "function") beginCaseBooking = apptOpens(beginCaseBooking);
if (typeof edit === "function") edit = apptOpens(edit);
document.addEventListener("DOMContentLoaded", () => { byId("demo-new-booking")?.addEventListener("click", () => apptMode(true)); apptMode(false); });
document.addEventListener("clinic:view", e => { if (e.detail === "appointments") apptMode(false); });

// ---------- علت خروج از مسیر (بند ۳ دوئت): پنجرهٔ انتخاب از فهرست بسته + توضیح کوتاه ----------
function askExitReason({ title, body = "", ok = "ثبت" }) {
  return new Promise(resolve => {
    const d = el("dialog", undefined, "pc-dialog exit-dialog"), h = el("h2", title), id = `xr-${Date.now()}`; h.id = id; d.setAttribute("aria-labelledby", id);
    const grid = el("div", undefined, "lq-result exit-reasons"); grid.setAttribute("role", "radiogroup"); grid.setAttribute("aria-label", "علت");
    let pick = "";
    for (const r of demo.exitReasons) { const b = el("button", r, "opt"); b.type = "button"; b.setAttribute("role", "radio"); b.setAttribute("aria-checked", "false"); b.dataset.reason = r; b.addEventListener("click", () => { pick = r; for (const x of grid.children) x.setAttribute("aria-checked", String(x === b)); err.textContent = ""; }); grid.append(b); }
    const note = el("input"); note.maxLength = 150; note.placeholder = "توضیح کوتاه (اختیاری)"; note.setAttribute("aria-label", "توضیح");
    const err = el("p", "", "exit-error"); err.setAttribute("role", "alert");
    const bar = el("div", undefined, "pc-actions"), yes = el("button", ok, "refresh-button"), no = el("button", "انصراف", "text-button"); yes.type = no.type = "button"; bar.append(yes, no);
    d.append(h); if (body) d.append(el("p", body)); d.append(grid, note, err, bar);
    let done = false; const end = v => { if (done) return; done = true; d.close(); d.remove(); resolve(v); };
    yes.addEventListener("click", () => { if (!pick) { err.textContent = "یک علت را انتخاب کنید."; grid.firstChild.focus(); return; } const t = note.value.trim(); end(t ? `${pick}؛ ${t}` : pick); });
    no.addEventListener("click", () => end(null)); d.addEventListener("cancel", e => { e.preventDefault(); end(null); });
    document.body.append(d); d.showModal(); grid.firstChild.focus();
  });
}
// مثل askThen، با علت: پس از انتخاب علت اجرا می‌شود و «بازگرداندن» ده‌ثانیه‌ای دارد.
async function askReasonThen(opts, fn) {
  const why = await askExitReason(opts); if (!why) return;
  const snap = opts.undo ? undoSnapshot(opts.undo) : null;
  try { fn(why); } catch (e) { v5Toast(e.message || "انجام نشد.", "circle-alert", "error"); return; }
  if (snap) v5Toast(opts.done || "انجام شد.", "circle-check", "status", { label: "بازگرداندن", run: () => { undoRestore(snap); v5Toast("بازگردانده شد.", "circle-check"); } });
}
// ثبت تماس با نتیجهٔ خروج کلی: پنجرهٔ علت باز می‌شود و پس از انتخاب، همان ثبت تکمیل می‌شود.
if (typeof saveOperatorRow === "function") saveOperatorRow = (orig => function (lead, values, view, go) {
  try { return orig(lead, values, view, go); }
  catch (e) {
    if (!e.needsExitReason) throw e;
    askExitReason({ title: "علت خروج از مسیر", body: `${person(lead.personId)} · نتیجه: ${values["نتیجه پیگیری نهایی"] || values["نتیجه پیگیری اولیه"] || values["نتیجه اولیه"] || values["نتیجه فعلی"] || ""}`, ok: "ثبت نتیجه" }).then(why => {
      if (!why) return;
      try { orig(lead, { ...values, "علت خروج": why }, view, go); if (document.querySelector(".lq-drawer")) { closeLeadDrawer(); renderLeads(); } v5Toast(`نتیجه با علت «${demo.exitReasonOf(why)}» ثبت شد.`); }
      catch (e2) { v5Toast(e2.message, "circle-alert", "error"); }
    });
    const quiet = new Error("علت خروج را در پنجرهٔ باز انتخاب کنید."); throw quiet;
  }
})(saveOperatorRow);

// ---------- منبع لید: فهرست بسته + «منبع تازه…» ثبت‌شده با نام ثبت‌کننده ----------
function askText({ title, label, ok = "ثبت", max = 40 }) {
  return new Promise(resolve => {
    const d = el("dialog", undefined, "pc-dialog exit-dialog"), h = el("h2", title), id = `tx-${Date.now()}`; h.id = id; d.setAttribute("aria-labelledby", id);
    const inp = el("input"); inp.maxLength = max; inp.setAttribute("aria-label", label); inp.placeholder = label;
    const err = el("p", "", "exit-error"); err.setAttribute("role", "alert");
    const bar = el("div", undefined, "pc-actions"), yes = el("button", ok, "refresh-button"), no = el("button", "انصراف", "text-button"); yes.type = no.type = "button"; bar.append(yes, no);
    d.append(h, inp, err, bar);
    let done = false; const end = v => { if (done) return; done = true; d.close(); d.remove(); resolve(v); };
    const go = () => { const v = inp.value.trim(); if (!v) { err.textContent = `${label} را بنویسید.`; return; } end(v); };
    yes.addEventListener("click", go); inp.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); go(); } });
    no.addEventListener("click", () => end(null)); d.addEventListener("cancel", e => { e.preventDefault(); end(null); });
    document.body.append(d); d.showModal(); inp.focus();
  });
}
function sourceSelectWithAdd(select) {
  if (select.querySelector('option[value="__new"]')) return select;
  const o = el("option", "منبع تازه…"); o.value = "__new"; select.append(o);
  let last = select.value;
  select.addEventListener("change", async () => {
    if (select.value !== "__new") { last = select.value; return; }
    select.value = last;
    const name = await askText({ title: "منبع تازهٔ لید", label: "نام منبع" }); if (!name) return;
    try { const n = demo.addSource(name, whoAmI()); const opt = el("option", n); opt.value = n; o.before(opt); select.value = last = n; select.dispatchEvent(new Event("change")); v5Toast(`منبع «${n}» به فهرست اضافه شد.`); }
    catch (e) { v5Toast(e.message, "circle-alert", "error"); }
  });
  return select;
}

// ---------- تاریخچهٔ ثبت در سرور (record_history): چه کسی، کی، کدام فیلدها ----------
const FIELD_FA = { status: "وضعیت", date: "تاریخ", time: "ساعت", source: "منبع", owner: "مسئول", responsible: "مسئول", history: "سابقه", exitReason: "علت خروج", statusReason: "علت", resultNote: "توضیح نتیجه", sheetData: "فرم کارشناس", sheetResult: "نتیجهٔ تماس", room: "اتاق قوتی", emr: "پروندهٔ پزشکی", medical: "اطلاعات پزشکی", consultation: "مشاوره", followupDate: "تاریخ پیگیری", "*": "ثبت اول" };
function serverHistoryBox(c) {
  const det = el("details", undefined, "p-card p-ident p-srv-history"); det.append(el("summary", "تاریخچهٔ تغییر در سرور"));
  const body = el("div"); det.append(body);
  det.addEventListener("toggle", async () => {
    if (!det.open || body.dataset.done) return; body.dataset.done = "1"; body.replaceChildren(el("p", "در حال خواندن…", "muted"));
    const L = caseLead(c), keys = [["demo.state.cases", c.id, "پرونده"], ...(L ? [["demo.state.leads", L.id, "لید"]] : [])];
    try {
      const rows = [];
      for (const [coll, id, kind] of keys) { const r = await fetch(`/api/store/history?c=${encodeURIComponent(coll)}&id=${encodeURIComponent(id)}`, { credentials: "same-origin" }); if (!r.ok) throw new Error(String(r.status)); for (const h of (await r.json()).history || []) rows.push({ ...h, kind }); }
      rows.sort((a, b) => String(b.at).localeCompare(String(a.at)));
      if (!rows.length) { body.replaceChildren(el("p", "هنوز تغییری از این پرتال ثبت نشده است.", "muted")); return; }
      const ol = el("ol", undefined, "history");
      for (const h of rows.slice(0, 30)) { const li = el("li"), hd = el("div", undefined, "h-head"); li.append(el("i", undefined, `h-dot ${h.del ? "violet" : "blue"}`)); hd.append(el("span", h.kind, "tag neutral"), el("b", h.u || "—"), el("time", timestamp(h.at))); li.append(hd, el("p", h.del ? "حذف شد" : (h.fields || []).map(f => FIELD_FA[f] || f).join("، ") || "—")); ol.append(li); }
      body.replaceChildren(ol);
    } catch { body.replaceChildren(el("p", "تاریخچهٔ سرور فقط در پرتال اصلی (با ورود) در دسترس است.", "muted")); }
  });
  return det;
}
if (typeof buildPatientOverview === "function") buildPatientOverview = (orig => function (c) { const root = orig(c); root.querySelector(":scope > .p-file-aside")?.append(serverHistoryBox(c)); return root; })(buildPatientOverview);

// ---------- صف کال‌سنتر: «پیگیری ۲ از ۳» و «چند ساعت منتظر» (بند ۵ دوئت) ----------
function leadFuOf(l, s) { const all = demo.state.salesFollowups.filter(f => f.leadId === l.id); return s.open ? `پیگیری ${faDigits(s.open.attempt || 1)} از ${faDigits(Math.max(all.length, s.open.attempt || 1))}` : ""; }
function leadWaitHours(l) { const t = Date.parse(l.history?.[0]?.at || "") || Date.parse(`${l.receivedDate || ""}T05:30:00Z`); return Number.isFinite(t) ? Math.max(0, Math.floor((Date.parse(demo.now()) - t) / 36e5)) : null; }
const waitText = h => h == null ? "" : h < 1 ? "کمتر از یک ساعت منتظر" : h < 48 ? `${faDigits(h)} ساعت منتظر` : `${faDigits(Math.floor(h / 24))} روز منتظر`;
if (typeof leadNextShort === "function") leadNextShort = (orig => function (l, s) {
  if (!s.done && !s.planned && !s.q.noshow && !(s.q.booked && s.a)) {
    if (s.q.docs) return "بررسی مدارک ناقص";
    if (s.q.ghouti || s.q.onlineDoctor) return s.result;
    if (s.open) { const d = tehranDay(s.open.dueAt); return `${d <= todayISO ? "امروز" : dayLabel(d)} · ${leadFuOf(l, s)}`; }
    if (!s.result) return `اولین تماس · ${waitText(leadWaitHours(l))}`;
  }
  return orig(l, s);
})(leadNextShort);
if (typeof ccNextStep === "function") ccNextStep = (orig => function (l, s) {
  if (!s.done && !s.planned && !s.q.noshow && !(s.q.booked && s.a)) {
    if (s.q.docs) return "بررسی مدارک ناقص";
    if (s.q.ghouti || s.q.onlineDoctor) return s.result;
    if (s.open) return new Date(s.open.dueAt) <= new Date(demo.now()) ? `${leadFuOf(l, s)} سررسیده؛ همین حالا تماس بگیرید` : `${leadFuOf(l, s)} در ${timestamp(s.open.dueAt)}`;
    if (!s.result) return `تماس اول و ثبت نتیجه (${waitText(leadWaitHours(l))})`;
  }
  return orig(l, s);
})(ccNextStep);

// ---------- مرتب‌سازی ستون‌ها و ردیف‌های صفحه‌کلیدی (بند ۵ دوئت) ----------
// هر جدول فهرستی: کلیک یا Enter روی سرستون مرتب می‌کند (عدد و تاریخ فارسی هم)؛ ردیف دارای «باز کردن» با Tab و Enter باز می‌شود.
const sortKey = t => { const s = String(t || "").trim().replace(/[۰-۹]/g, d => "۰۱۲۳۴۵۶۷۸۹".indexOf(d)).replace(/[٬,]/g, ""); const n = s.match(/^-?\d+(\.\d+)?/); return n && /^-?[\d.\s٪%]*(تومان|ریال)?$/.test(s) ? Number(n[0]) : /^\d{4}\/\d{1,2}\/\d{1,2}/.test(s) ? s.split(/[\/\s]/).slice(0, 3).map(x => x.padStart(2, "0")).join("") : s; };
function enhanceTables(scope = document) {
  for (const th of scope.querySelectorAll("table.bt-table thead th:not([data-sortable])")) {
    th.dataset.sortable = "1"; const table = th.closest("table"); if (table.classList.contains("no-sort") || !th.textContent.trim() || th.colSpan > 1) continue;
    th.tabIndex = 0; th.classList.add("th-sort"); th.setAttribute("aria-sort", "none"); th.title = "مرتب‌سازی";
    const go = () => {
      const tbody = table.tBodies[0]; if (!tbody) return; const idx = [...th.parentElement.children].indexOf(th), dir = th.getAttribute("aria-sort") === "ascending" ? -1 : 1;
      for (const o of th.parentElement.children) o.setAttribute?.("aria-sort", "none"); th.setAttribute("aria-sort", dir === 1 ? "ascending" : "descending");
      const rows = [...tbody.rows].filter(r => r.cells.length > idx && !r.querySelector(".bt-empty"));
      rows.sort((a, b) => { const x = sortKey(a.cells[idx].textContent), y = sortKey(b.cells[idx].textContent); return (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "fa")) * dir; });
      tbody.append(...rows);
    };
    th.addEventListener("click", go); th.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } });
  }
  for (const tr of scope.querySelectorAll("table.bt-table tbody tr:not([data-kb])")) {
    tr.dataset.kb = "1"; const open = tr.querySelector(".row-open"); if (!open || tr.tabIndex >= 0) continue;
    tr.tabIndex = 0; tr.setAttribute("aria-label", `باز کردن ${open.textContent.trim()}`);
    tr.addEventListener("keydown", e => { if (e.key === "Enter" && e.target === tr) open.click(); });
  }
}
{ let pend = false; new MutationObserver(() => { if (pend) return; pend = true; requestAnimationFrame(() => { pend = false; enhanceTables(document.querySelector(".view.active") || document); }); }).observe(document.body || document.documentElement, { childList: true, subtree: true }); }

// ---------- خلاصهٔ بالینی فقط‌خواندنی (بند ۵ دوئت؛ برای پزشک و کادر درمان، موبایل‌پسند) ----------
function clinicalSummary(c) {
  const emr = c.emr || {}, med = c.medical || {}, doc = c.doctor || {}, st = demo.state, rows = [];
  const h = Number(faToEn(String(emr["قد"] || c.consultation?.height || ""))), w = Number(faToEn(String(emr["وزن"] || c.consultation?.weight || "")));
  if (h && w) rows.push(["قد و وزن", `قد ${faDigits(h)} · وزن ${faDigits(w)} · بی‌ام‌آی ${faDigits((w / (h / 100) ** 2).toFixed(1)).replace(".", "٫")}`]);
  const sick = Object.entries({ ...med, ...emr }).filter(([k, v]) => /بیماری|سابقه|حساسیت|دارو/.test(k) && v && !/^(ندارد|خیر|ثبت نشده|—|-)$/.test(String(v).trim()) && typeof v !== "object").map(([k, v]) => `${k.replace(/^سابقه(ٔ)?\s*/, "")}: ${v}`);
  rows.push(["سابقهٔ پزشکی", sick.length ? sick.slice(0, 5).join("؛ ") : "موردی ثبت نشده"]);
  for (const [k, label] of [["surgeon", "نتیجه ویزیت جراح"], ["heart", "نتیجه مشاوره قلب"], ["nutrition", "رژیم قبل عمل"]]) { const v = doc[k]?.[label]; if (v && v !== "ثبت نشده") rows.push([label, v]); }
  const s = st.surgeries.filter(x => x.caseId === c.id && x.status !== "cancelled").sort((a, b) => String(b.date).localeCompare(String(a.date)))[0];
  if (s) rows.push([s.status === "completed" ? "عمل انجام‌شده" : "عمل برنامه‌ریزی‌شده", `${s.type} · ${dayLabel(s.actualDate || s.date)} · ${s.location}`]);
  if (s?.status === "planned") { const open = (demo.mizitoChecklist(c.id) || []).filter(i => i.index !== undefined && !i.done).map(i => i.label); rows.push(["آمادگی قبل عمل", open.length ? `ناقص: ${open.join("، ")}` : "کامل"]); }
  const card = el("section", undefined, "p-card p-facts p-clinical"); card.append(el("h2", "خلاصهٔ بالینی"));
  const dl = el("dl", undefined, "facts"); for (const [k, v] of rows) { const r = el("div"); r.append(el("dt", k), el("dd", String(v))); dl.append(r); }
  card.append(dl, el("p", "فقط خواندنی؛ ثبت در بخش پزشک یا اتاق قوتی.", "muted")); return card;
}
if (typeof buildPatientOverview === "function") buildPatientOverview = (orig => function (c) { const root = orig(c), aside = root.querySelector(":scope > .p-file-aside"); if (aside && c.service === "surgery") aside.insertBefore(clinicalSummary(c), aside.children[1] || null); return root; })(buildPatientOverview);

// ── دور ۴: دکمهٔ بالای صفحه متناسب با همان صفحه (به‌جای «لید تازه» همه‌جا) ─────────
// لیدها ← لید تازه؛ نوبت‌ها ← نوبت تازه؛ پذیرش ← پذیرش تازه؛ گفت‌وگو ← پیام تازه؛ نامه‌ها ← نامهٔ تازه. جای دیگر دکمه‌ای نیست.
function pageCtaFor(view) {
  const h = hubOf(view)?.id;
  if (h === "leads") return { t: "لید تازه", ic: "user-plus", ok: () => !!byId("v5-newlead")?.dataset.target, go: () => byId("v5-newlead")?.click() };
  if (["appointments", "clinicday"].includes(view)) return { t: "نوبت تازه", ic: "calendar-plus", ok: () => canView("appointments"), go: () => { const go = () => byId("demo-new-booking")?.click(); if (view === "appointments") go(); else { navigateToView("appointments"); setTimeout(go, 60); } } };
  if (["reception", "admitted"].includes(view)) return { t: "پذیرش تازه", ic: "clipboard-list", ok: () => canView("reception"), go: () => { if (view !== "reception") navigateToView("reception"); setTimeout(() => { const f = byId("demo-reception-form"); f?.scrollIntoView({ block: "start", behavior: "smooth" }); byId("demo-reception-appointment")?.focus(); }, 60); } };
  if (view === "chat") return { t: "پیام تازه", ic: "message-square-text", ok: () => true, go: () => { const t = document.querySelector("#view-chat .chat-compose textarea"); t?.scrollIntoView({ block: "center", behavior: "smooth" }); t?.focus(); } };
  if (view === "letters") return { t: "نامهٔ تازه", ic: "plus", ok: () => typeof lettersState === "object", go: () => { lettersState.open = "new"; renderLetters(); } };
  return null;
}
function pageCta(view) {
  const actions = document.querySelector(".topbar-actions"); if (!actions) return;
  const old = byId("v5-newlead"); if (old) old.classList.add("cta-source");
  let b = byId("page-cta");
  if (!b) { b = el("button", undefined, "refresh-button page-cta"); b.type = "button"; b.id = "page-cta"; b.addEventListener("click", () => b._go?.()); actions.prepend(b); }
  const heading = byId(`view-${view}`)?.querySelector(":scope > .section-heading");
  (heading || actions).append(b);
  const c = view && pageCtaFor(view);
  let ok = false; try { ok = !!c && c.ok(); } catch {}
  b.hidden = !ok; if (!ok) return;
  b.replaceChildren(icon(c.ic in LUCIDE ? c.ic : "plus"), el("span", c.t)); b._go = c.go;
}
document.addEventListener("clinic:view", e => setTimeout(() => pageCta(e.detail), 0));
setTimeout(() => pageCta(document.querySelector(".view.active")?.id?.slice(5)), 300);

// ── منوی دوستونه (درخواست مدیر ۱۴۰۵/۰۹/۲۶، مثل نمونهٔ ارسالی): ستون باریک آیکن بخش‌ها + ستون صفحه‌های همان بخش با شمارنده ──
// در صفحهٔ پهن هر دو ستون همیشه دیده می‌شوند؛ در صفحهٔ متوسط ستون صفحه‌ها با زدن آیکن باز و با انتخاب صفحه بسته می‌شود؛ موبایل همان نوار پایین است.
const SUB_ICON = { mydesk: "list-checks", leads: "phone-call", instagramleads: "message-square-text", websiteintake: "inbox", consults: "clipboard-list", appointments: "calendar-days", clinicday: "activity", schedule: "wrench", reception: "clipboard-list", admitted: "users", patientfiles: "folder-open", intake: "file-text", billing: "wallet", patientaccount: "briefcase", nutrition: "salad", groupsessions: "users", ampoulefile: "syringe", hospital: "user", doctors: "stethoscope", preopcheck: "flask-conical", doctor: "heart-pulse", patientfinance: "wallet", surgerycontrol: "list-checks", supportvisits: "stethoscope", postop: "phone-call", chat: "message-square-text", letters: "mail", minutes: "file-text", planner: "calendar-days", admin: "briefcase", overview: "layout-dashboard", targets: "activity", mgmtreport: "chart-column", reportsmgmt: "chart-column", myreport: "chart-column", unitreports: "file-text" };
// شمارنده‌های کار باز هر صفحه؛ هر کدام جدا محافظت می‌شود تا خطای یکی منو را نشکند.
const SUB_COUNT = {
  leads: () => { const own = typeof leadsMyOwner === "function" ? leadsMyOwner() : "all", r = { preset: "today", ...rangeFor("today") }; return demo.state.leads.filter(l => own === "all" || l.owner === own).filter(l => ccMatches(ccState(l), "today", r)).length; },
  appointments: () => demo.state.appointments.filter(a => a.date === todayISO && a.status === "booked").length,
  admitted: () => demo.state.receptions.filter(r => String(r.at || "").slice(0, 10) === todayISO).length,
  patientfinance: () => demo.state.surgeries.filter(s => s.status === "planned" && !s.finance).length,
  doctor: () => demo.operationQueue(todayISO, "due").length,
  postop: () => demo.state.followups.filter(f => f.status !== "done" && String(f.dueDate || f.due || "").slice(0, 10) <= todayISO).length,
  referrals: () => (demo.state.deptReferrals || []).filter(r => r.status === "open" && (r.assignee ? r.assignee === internal.me : r.to === myUnit())).length,
};
const subCount = v => { try { const n = SUB_COUNT[v]?.(); return Number.isFinite(n) ? n : 0; } catch { return 0; } };
let subHub = null;
function renderSubPanel(h) {
  let panel = byId("p-sub");
  if (!panel) { panel = el("aside", undefined, "p-sub"); panel.id = "p-sub"; panel.setAttribute("aria-label", "صفحه‌های بخش"); document.body.append(panel); }
  const active = document.querySelector(".view.active")?.id?.slice(5);
  h ||= (active && hubOf(active)) || HUBS[0]; subHub = h;
  const head = el("header", undefined, "p-sub-head"), ic = el("span", undefined, "p-sub-ic"); ic.append(icon(h.ic)); head.append(ic, el("h2", h.t));
  const body = el("div", undefined, "p-sub-body");
  for (const [label, pages] of h.g || [["", h.v]]) {
    const choices = pages.filter(v => v !== "myreport" && viewOk(v)); if (!choices.length) continue;
    const group = el("section", undefined, "p-sub-group"); if (label) group.append(el("h3", label));
    for (const view of choices) {
      const a = el("a", undefined, "p-sub-link"); a.href = `#${view}`; a.dataset.view = view;
      a.append(icon(SUB_ICON[view] || h.ic), el("span", TAB_LABEL[view] || titles[view] || view));
      const n = subCount(view); if (n) a.append(el("b", faDigits(n), "p-sub-n"));
      if (view === active) a.setAttribute("aria-current", "page");
      a.addEventListener("click", e => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); document.body.classList.remove("p-sub-open"); navigateToView(view); });
      group.append(a);
    }
    body.append(group);
  }
  const pair = DEPARTMENT_REPORTS[h.id];
  if (pair && viewOk("myreport") && (can("reports") || can(pair[1]))) {
    const a = action("", () => { document.body.classList.remove("p-sub-open"); departmentReport = { hub: h, tab: pair[0] }; navigateToView("myreport"); }, "p-sub-link p-sub-report");
    a.append(icon("chart-column"), el("span", "گزارش این بخش")); if (active === "myreport" && departmentReport?.hub === h) a.setAttribute("aria-current", "page"); body.append(a);
  }
  const tools = document.querySelector(".sidebar-tools"); if (tools && tools.parentElement !== panel) panel.append(tools);
  panel.replaceChildren(head, body, ...(tools ? [tools] : []));
}
// زدن آیکن بخش در ستون باریک: صفحه‌های همان بخش در ستون کناری؛ در صفحهٔ پهن اولین صفحهٔ بخش هم باز می‌شود.
openHub = (orig => function (h, trigger) {
  if (!trigger?.closest?.(".sidebar") || !document.body.classList.contains("p-rail")) return orig(h, trigger);
  if (!hubViews(h).length) return;
  renderSubPanel(h); protoRailMark(h);
  const wide = matchMedia("(min-width: 1101px)").matches, active = document.querySelector(".view.active")?.id?.slice(5);
  if (h.id === "today") { document.body.classList.remove("p-sub-open"); navigateToView("mydesk"); return; }
  if (wide) { if (!(active && hubOf(active) === h)) navigateToView(hubViews(h)[0]); }
  else document.body.classList.add("p-sub-open");
})(openHub);
function protoRailMark(h) { for (const b of document.querySelectorAll(".sidebar [data-hub]")) b.classList.toggle("on", b.dataset.hub === h?.id); }
// عنوان صفحه بالای هر صفحه (نام بخش · نام صفحه)
function protoPageTitle() {
  const view = document.querySelector(".view.active"); if (!view) return;
  const v = view.id.slice(5), h = hubOf(v); let t = byId("p-page-title");
  if (!t) { t = el("div", undefined, "p-page-title"); t.id = "p-page-title"; }
  if (v === "mydesk") { t.remove(); return; }
  t.replaceChildren(el("small", h?.t || ""), el("h1", TAB_LABEL[v] || titles[v] || ""));
  view.prepend(t);
}
function protoRail() {
  if (!document.body.classList.contains("proto-shell")) return;
  document.body.classList.add("p-rail");
  for (const b of document.querySelectorAll(".sidebar .p-hub")) { const t = b.querySelector("span")?.textContent || b.textContent; b.title = t; b.setAttribute("aria-label", t); }
  const ref = document.querySelector(".sidebar .sidebar-referrals"); if (ref && !ref.querySelector("svg")) { ref.replaceChildren(icon("arrow-left-right"), el("span", "ارجاع‌ها")); ref.title = "ارجاع‌ها"; ref.setAttribute("aria-label", "ارجاع‌ها"); const n = subCount("referrals"); if (n) ref.append(el("b", faDigits(n), "p-rail-n")); }
  renderSubPanel(); protoPageTitle();
}
renderProtoNav = (orig => function (...a) { const out = orig.apply(this, a); protoRail(); return out; })(renderProtoNav);
document.addEventListener("clinic:view", () => { if (!document.body.classList.contains("p-rail")) return; renderSubPanel(); protoPageTitle(); });
if (document.readyState !== "loading") protoRail();
