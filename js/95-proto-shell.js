"use strict";
// پوستهٔ تازه، عین نمونهٔ دمو (prototype/): یک منوی ۹ گزینه‌ای، زبانه‌های هر بخش بالای صفحه، بدون سوییچ دو فضا.
// منطق صفحه‌ها دست نمی‌خورد: هر زبانه همان navigateToView صفحهٔ قبلی است و دسترسی با canView سنجیده می‌شود.

LUCIDE["house"] ||= '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>';
LUCIDE["settings"] ||= '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>';
LUCIDE["menu"] ||= '<path d="M4 12h16"/><path d="M4 6h16"/><path d="M4 18h16"/>';
LUCIDE["x"] ||= '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>';

// زبانه‌ها به ترتیب کار روزانه؛ صفحه‌های «hidden» زبانه ندارند ولی زیر همان گزینه باز می‌شوند (فرم کامل کارشناس، تقسیم لید).
const HUBS = [
  { id: "today", t: "امروز من", ic: "house", v: ["mydesk", "workdesk", "referrals", "myagenda"] },
  { id: "leads", t: "لیدها", ic: "phone-call", v: ["leads", "instagramleads", "websiteintake", "consults"], hidden: ["ccsalmani", "ccmohseni", "ccampoule", "saleswork", "surgeryleads", "ampoulepool", "callcenter"] },
  { id: "cal", t: "نوبت‌ها", ic: "calendar-days", v: ["appointments", "clinicday", "schedule", "doctor", "groupsessions"] },
  { id: "patients", t: "بیماران", ic: "user", v: ["patientfiles", "hospital", "preopcheck", "supportvisits", "postop", "nutrition", "ampoulefile", "beautycalls", "beautyconsult", "beautyrepeat", "beautyfile", "intake"] },
  { id: "reception", t: "پذیرش و صندوق", ic: "clipboard-list", v: ["reception", "admitted", "billing", "patientaccount", "patientfinance", "surgerycontrol", "beautysales"] },
  { id: "reports", t: "گزارش‌ها", ic: "chart-column", v: ["overview", "mgmtreport", "reportsmgmt", "myreport", "unitreports", "benchmark", "financial", "crm", "reports", "journeyentry"] },
  { id: "finance", t: "مالی و انبار", ic: "wallet", v: ["fin-receipts", "fin-costs", "fin-pettycash", "fin-transfers", "fin-cheques", "fin-installments", "fin-deposits", "fin-vouchers", "fin-review", "fin-reports", "inv-factors", "inv-transfers", "inv-count", "inv-products", "fin-treasury", "fin-reconcile", "fin-bankrec", "fin-month", "fin-split", "fin-forecast", "fin-payroll", "fin-setup"] },
  { id: "internal", t: "ارتباط داخلی", ic: "message-square-text", v: ["chat", "letters", "minutes", "planner", "admin"] },
  { id: "marketing", t: "بازاریابی", ic: "megaphone", v: ["club", "sms", "voip", "contentplan", "contentsheet", "adsmanual"] },
];
const HUBS_FOOT = [
  { id: "settings", t: "تنظیمات", ic: "settings", v: ["users", "connections", "auditlog", "integrationmap", "scenarios", "demowalkthrough"] },
  { id: "me", t: "حساب من", ic: "user", v: ["account", "payroll"] },
];
// نام کوتاه زبانه‌ها (نام کامل صفحه همان عنوان بالای صفحه است)
const TAB_LABEL = {
  mydesk: "کارهای امروز", workdesk: "کارهای داخلی", referrals: "ارجاع بین بخش‌ها", myagenda: "تقویم من",
  leads: "همهٔ لیدها", instagramleads: "اینستاگرام", websiteintake: "فرم سایت", consults: "مشاورهٔ مالی و ویزیت آنلاین",
  appointments: "نوبت‌دهی", clinicday: "روز مطب", schedule: "تقویم پزشکان", doctor: "روزهای جراحی", groupsessions: "جلسات گروهی",
  patientfiles: "پرونده‌ها", hospital: "اتاق قوتی", preopcheck: "قبل عمل", supportvisits: "ویزیت پشتیبانی", postop: "تماس‌های روزانه", nutrition: "تغذیه", ampoulefile: "آمپول", beautycalls: "تماس زیبایی", beautyconsult: "مشاورهٔ زیبایی", beautyrepeat: "یادآوری تکرار", beautyfile: "پرونده‌های زیبایی", intake: "مدارک سایت",
  reception: "ثبت پذیرش", admitted: "پذیرش‌شده‌های امروز", billing: "صندوق", patientaccount: "ودیعه و حساب", patientfinance: "مالی عمل", surgerycontrol: "کنترل اقلام عمل", beautysales: "فروش زیبایی",
  overview: "نمای کلی", mgmtreport: "گزارش مدیریت", reportsmgmt: "گزارش بخش‌ها", myreport: "گزارش بخش من", unitreports: "گزارش روزانه", benchmark: "بنچمارک", financial: "داشبورد مالی", crm: "سی‌آر‌ام", reports: "خلاصهٔ شیت‌ها", journeyentry: "سفر بیمار",
  "fin-receipts": "دریافت و پرداخت", "fin-costs": "هزینه و درآمد", "fin-pettycash": "تنخواه", "fin-transfers": "انتقال وجه", "fin-cheques": "چک‌ها", "fin-installments": "اقساط", "fin-deposits": "ودیعه‌ها", "fin-vouchers": "اسناد", "fin-review": "مرور حساب‌ها", "fin-reports": "گزارش‌های مالی", "inv-factors": "فاکتورها", "inv-transfers": "حواله‌ها", "inv-count": "انبارگردانی", "inv-products": "کالا و پکیج", "fin-treasury": "شرکت‌ها و صرافی", "fin-reconcile": "تطبیق مالی", "fin-bankrec": "مغایرت بانک", "fin-month": "دادهٔ ماه", "fin-split": "تقسیم سود", "fin-forecast": "پیش‌بینی", "fin-payroll": "حقوق", "fin-setup": "تعاریف پایه",
  chat: "گفت‌وگو", letters: "نامه‌ها", minutes: "صورتجلسه‌ها", planner: "اهداف و برنامه‌ها", admin: "امور اداری",
  club: "باشگاه مشتریان", sms: "پیامک", voip: "تلفن", contentplan: "برنامهٔ محتوا", contentsheet: "محتوا", adsmanual: "تبلیغات",
  users: "کاربران و دسترسی", connections: "اتصال‌ها", auditlog: "گزارش دسترسی", integrationmap: "نقشهٔ یکپارچه", scenarios: "سناریوهای آزمون", demowalkthrough: "تمرین مسیر بیمار",
  account: "حساب من", payroll: "پرداختی من",
};
const ALL_HUBS = [...HUBS, ...HUBS_FOOT];
const hubOf = view => ALL_HUBS.find(h => h.v.includes(view) || h.hidden?.includes(view));
const viewOk = v => !!byId(`view-${v}`) && (typeof canView !== "function" || !session.authorized || canView(v));
const hubViews = h => h.v.filter(viewOk);
const HUB_LAST_KEY = "hub-last";
function hubLast(h) { try { return JSON.parse(localStorage.getItem(HUB_LAST_KEY) || "{}")[h.id]; } catch { return null; } }
function setHubLast(h, v) { try { const o = JSON.parse(localStorage.getItem(HUB_LAST_KEY) || "{}"); o[h.id] = v; localStorage.setItem(HUB_LAST_KEY, JSON.stringify(o)); } catch {} }
function openHub(h) { const vs = hubViews(h), last = hubLast(h); const v = vs.includes(last) ? last : vs[0]; if (v) navigateToView(v); closeProtoSheet(); }

function hubLink(h, cls = "") {
  const a = el("a", undefined, `p-hub ${cls}`.trim()); a.href = `#${hubViews(h)[0] || ""}`; a.dataset.hub = h.id;
  a.append(icon(h.ic), el("span", h.t));
  a.addEventListener("click", e => { e.preventDefault(); openHub(h); });
  return a;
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
    const bs = side.querySelector(".brand strong"); if (bs) bs.textContent = "کلینیک ایرانمنش";
  }
  nav.replaceChildren(); const foot = byId("p-foot"); foot.replaceChildren();
  for (const h of HUBS) if (hubViews(h).length) nav.append(hubLink(h));
  const settings = HUBS_FOOT[0]; if (hubViews(settings).length) foot.append(hubLink(settings));
  const me = el("a", undefined, "p-me"); me.href = "#account"; me.dataset.hub = "me";
  const name = session.user?.name || (typeof myName === "function" && myName()) || "کاربر", role = session.user?.roleLabel || session.user?.unit || (typeof units === "object" && units[myUnit?.()]) || "";
  me.append(el("span", myInitials(name), "av sm av-3"), Object.assign(el("span"), {}));
  me.lastChild.append(el("b", name), el("small", typeof role === "string" ? role : ""));
  me.addEventListener("click", e => { e.preventDefault(); openHub(HUBS_FOOT[1]); });
  foot.append(me);
  protoMarkActive(); protoBadges();
}
function protoMarkActive() {
  const v = document.querySelector(".view.active")?.id?.slice(5), h = v && hubOf(v);
  for (const a of document.querySelectorAll("[data-hub]")) { const on = !!h && a.dataset.hub === h.id; a.classList.toggle("on", on); if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); }
}
// شمار کارهای باز هر گزینه (همان صف‌های «امروز من»)
function protoBadges() {
  if (typeof deskQueues !== "function" || !demo.state?.leads) return;
  let Q = []; try { Q = deskQueues(); } catch { return; }
  for (const a of document.querySelectorAll(".p-nav [data-hub]")) {
    const h = ALL_HUBS.find(x => x.id === a.dataset.hub), n = Q.filter(q => q.n && (h.v.includes(q.view) || h.hidden?.includes(q.view))).reduce((s, q) => s + q.n, 0);
    let em = a.querySelector("em"); if (!n) { em?.remove(); continue; }
    if (!em) { em = el("em"); a.append(em); } em.textContent = faDigits(n > 99 ? "99+" : n); em.title = `${faDigits(n)} کار باز`;
  }
}

// زبانه‌های بخش بالای هر صفحه (مثل .seg نمونه)
function protoTabs(view) {
  const h = hubOf(view), root = byId(`view-${view}`); if (!root) return;
  let tabs = byId("hub-tabs");
  const vs = h ? hubViews(h) : [];
  if (!h || vs.length < 2) { tabs?.remove(); return; }
  if (h.v.includes(view)) setHubLast(h, view);
  if (!tabs) { tabs = el("div", undefined, "seg hub-tabs"); tabs.id = "hub-tabs"; tabs.setAttribute("role", "tablist"); }
  tabs.setAttribute("aria-label", h.t); tabs.replaceChildren();
  for (const v of vs) {
    const b = el("button", TAB_LABEL[v] || titles?.[v] || v); b.type = "button"; b.setAttribute("role", "tab");
    const on = v === view; b.classList.toggle("on", on); b.setAttribute("aria-selected", String(on));
    b.addEventListener("click", () => navigateToView(v)); tabs.append(b);
  }
  if (tabs.parentElement !== root || root.firstElementChild !== tabs) root.prepend(tabs);
  tabs.querySelector(".on")?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
}

// موبایل: نوار پایین چهارگانه (امروز، لیدها یا اولین بخش کاری، جست‌وجو، منو) و برگهٔ منو
function renderProtoBar() {
  let bar = byId("p-bar");
  if (!bar) { bar = el("nav", undefined, "p-bar"); bar.id = "p-bar"; bar.setAttribute("aria-label", "منوی پایین"); document.body.append(bar); }
  bar.replaceChildren();
  const visible = HUBS.filter(h => hubViews(h).length), second = visible.find(h => h.id !== "today");
  for (const h of [visible.find(h => h.id === "today"), second].filter(Boolean)) bar.append(hubLink(h));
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
  for (const h of ALL_HUBS) if (hubViews(h).length) list.append(hubLink(h));
  box.append(el("h2", "بخش‌ها"), list); sh.replaceChildren(box); protoMarkActive();
  document.body.classList.add("p-sheet-open"); byId("p-menu-btn")?.setAttribute("aria-expanded", "true"); list.querySelector("a")?.focus();
}
function closeProtoSheet() { document.body.classList.remove("p-sheet-open"); byId("p-menu-btn")?.setAttribute("aria-expanded", "false"); }
document.addEventListener("keydown", e => { if (e.key === "Escape" && document.body.classList.contains("p-sheet-open")) closeProtoSheet(); });

function protoRefresh() { renderProtoNav(); renderProtoBar(); const v = document.querySelector(".view.active")?.id?.slice(5); if (v) protoTabs(v); }
document.addEventListener("clinic:view", e => { protoMarkActive(); protoTabs(e.detail); closeProtoSheet(); setTimeout(protoBadges, 150); });
byId("internal-me")?.addEventListener("change", () => setTimeout(protoRefresh, 50));
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", protoRefresh, { once: true }); else protoRefresh();
// بعد از ورود (نقش و دسترسی معلوم می‌شود) منو دوباره ساخته می‌شود
let protoPending = document.body.classList.contains("session-pending");
new MutationObserver(() => { const p = document.body.classList.contains("session-pending"); if (protoPending && !p) protoRefresh(); protoPending = p; }).observe(document.body, { attributes: true, attributeFilter: ["class"] });

// ---------- «امروز من» عین نمونهٔ دمو: پیشرفت امروز، کارهای امروز با زبانه (همه، تماس، ویزیت، مدارک) و ردیف هر بیمار ----------
const deskTab = { k: "all" };
function deskTasks() {
  const st = demo.state, t = todayISO, unit = myUnit(), own = leadsMyOwner(), mine = l => own === "all" || l.owner === own;
  const r = { preset: "today", ...rangeFor("today") }, out = [], seen = new Set();
  const boss = unit === "management", wantCalls = unit === "callcenter" || boss || own !== "all", wantVisits = ["reception", "room", "nutrition", "beauty"].includes(unit) || wantCalls, wantDocs = ["room", "support"].includes(unit) || wantCalls;
  const hot = l => { try { return leadWarmth(l).level === "hot"; } catch { return false; } };
  const touchedToday = l => (l.history || []).some(h => String(h.at || "").slice(0, 10) === t && /ویرایش پرونده|نتیجهٔ تماس|پیگیری/.test(h.text || ""));
  if (wantCalls) for (const l of st.leads) {
    if (!mine(l) || l.importedHistorical) continue; const s = ccState(l);
    if (ccMatches(s, "today", r)) { seen.add(l.id); out.push({ k: "call", l, p: l.personId, sub: `پیگیری ${faDigits(s.open?.attempt || 1)} · ${demo.services[l.service] || ""}`, when: tehranDay(s.open.dueAt) < t ? "عقب‌افتاده" : "سررسید امروز", hot: hot(l), act: "تماس", run: () => openLeadDrawer(l) }); }
    else if (!s.result && (l.receivedDate || "") <= t && (l.receivedDate || "") >= addDaysIso(t, -3)) { seen.add(l.id); out.push({ k: "call", l, p: l.personId, sub: `لید تازه از ${l.source || "منبع نامشخص"}`, when: l.receivedDate === t ? "امروز" : dayLabel(l.receivedDate), hot: hot(l), act: "تماس", run: () => openLeadDrawer(l) }); }
    else if (touchedToday(l)) out.push({ k: "call", l, p: l.personId, sub: "تماس امروز ثبت شد", when: "انجام شد", done: true, act: "پرونده", run: () => openLeadDrawer(l) });
  }
  if (wantVisits) for (const a of st.appointments) {
    if (a.date !== t || !["booked", "arrived"].includes(a.status)) continue;
    const l = a.leadId && st.leads.find(x => x.id === a.leadId); if (own !== "all" && unit === "callcenter" && l && !mine(l)) continue;
    out.push({ k: "visit", l, p: a.personId, sub: appointmentServiceLabel(a), when: a.time ? faDigits(a.time) : "امروز", done: a.status === "arrived", act: "پرونده", run: () => l && l.owner ? openLeadDrawer(l) : navigateToView("clinicday") });
  }
  if (wantDocs) for (const s of st.surgeries) {
    if (s.status !== "planned" || s.date < t || s.date > addDaysIso(t, 14)) continue;
    let missing = 0; try { missing = demo.mizitoChecklist(s.caseId).filter(i => i.index !== undefined && !i.done).length; } catch {}
    if (!missing) continue; const c = st.cases.find(x => x.id === s.caseId);
    out.push({ k: "docs", p: c?.personId, sub: `مدارک قبل عمل ناقص: ${faDigits(missing)} مورد`, when: `عمل ${dayLabel(s.date)}`, act: "بررسی", run: () => navigateToView("preopcheck") });
  }
  return out.sort((a, b) => (a.done ? 1 : 0) - (b.done ? 1 : 0) || (b.hot ? 1 : 0) - (a.hot ? 1 : 0));
}
function deskTaskCard(tasks) {
  const card = el("section", undefined, "p-card p-tasks"), head = el("div", undefined, "p-card-head");
  head.append(el("h2", "کارهای امروز"));
  const seg = el("div", undefined, "seg"); seg.setAttribute("role", "tablist"); seg.setAttribute("aria-label", "نوع کار");
  const count = k => tasks.filter(x => !x.done && (k === "all" || x.k === k)).length;
  for (const [k, t, ic] of [["all", "همه", "sparkles"], ["call", "تماس", "phone-call"], ["visit", "ویزیت", "stethoscope"], ["docs", "مدارک", "file-text"]]) {
    if (k !== "all" && !tasks.some(x => x.k === k)) continue;
    const b = el("button"); b.type = "button"; b.setAttribute("role", "tab"); const on = deskTab.k === k; b.classList.toggle("on", on); b.setAttribute("aria-selected", String(on));
    b.append(icon(ic), el("span", t), el("em", faDigits(count(k)))); b.addEventListener("click", () => { deskTab.k = k; renderDesk(); }); seg.append(b);
  }
  head.append(seg); card.append(head);
  const ul = el("ul", undefined, "task-list"), shown = tasks.filter(x => deskTab.k === "all" || x.k === deskTab.k);
  for (const x of shown.slice(0, 40)) {
    const name = x.p ? person(x.p) : "—", li = el("li", undefined, `task${x.done ? " is-done" : ""}`);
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
  if (queues.length) { const det = el("details", undefined, "p-card p-queues"); det.append(el("summary", "صف‌های بخش (همهٔ کارهای باز بخش شما)")); queues.forEach(n => det.append(n)); main.append(det); }
})(renderDesk);
