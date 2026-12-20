"use strict";
// شناسهٔ رکورد برای ذخیرهٔ مشترک چند کاربر: رکوردی که کاربر می‌سازد پیشوند همان نشست را می‌گیرد (دو کاربر یا دو بار ورود
// شناسهٔ تکراری نمی‌سازند)؛ رکوردی که اتوماسیون با کلید یکتا (once) می‌سازد شناسهٔ ثابتِ همان کلید را می‌گیرد تا اگر دو مرورگر
// هم‌زمان ساختند، یکی شود. پیش از اتصال ذخیره (ورود داده‌های پایه) پیشوندی نیست تا شناسه‌های پایه در هر بار ورود یکسان باشند.
// اعداد فارسی و عربی در همهٔ فیلدهای عددی (تاریخ، مبلغ، موبایل، قد و وزن…) پذیرفته و به رقم انگلیسی تبدیل می‌شوند.
// فیلد type=number رقم فارسی را رد می‌کند؛ پس به متن با صفحه‌کلید عددی تبدیل می‌شود.
const faToEn = v => String(v).replace(/[۰-۹]/g, d => "۰۱۲۳۴۵۶۷۸۹".indexOf(d)).replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d)).replace(/[٫]/g, ".");
const isNumericInput = t => t instanceof HTMLInputElement && (["numeric", "decimal", "tel"].includes(t.inputMode) || t.type === "tel" || t.dataset.numeric === "1" || /^[\d۰-۹٠-٩\/:]+$/.test(t.placeholder || "") || /۱۴۰|1405|۰۹|09xx|xxxx/.test(t.placeholder || ""));
function numberToText(root) { for (const i of (root.querySelectorAll ? root.querySelectorAll('input[type="number"]') : [])) { const step = i.step; i.type = "text"; i.inputMode = step && step !== "any" && !String(step).includes(".") ? "numeric" : "decimal"; i.dataset.numeric = "1"; } }
document.addEventListener("input", e => { const t = e.target; if (!isNumericInput(t) || !/[۰-۹٠-٩٫]/.test(t.value)) return; const pos = t.selectionStart; t.value = faToEn(t.value); try { t.setSelectionRange(pos, pos); } catch {} }, true);
// گذرهای ظاهری (برچسب، رنگ، جعبهٔ چندانتخابی) فقط روی صفحهٔ فعال و قاب ثابت (منو، سربرگ) اجرا می‌شوند؛
// صفحه‌های پنهان با دادهٔ زیاد ده‌ها هزار گره دارند و جست‌وجوی کل سند در هر تغییر پنل را کند می‌کرد.
const liveRoots = () => [document.querySelector(".view.active"), document.querySelector(".sidebar"), document.querySelector(".topbar"), document.getElementById("p-nav"), document.getElementById("p-sub")].filter(Boolean);
const qsaIn = (root, sel) => root.matches?.(sel) ? [root, ...root.querySelectorAll(sel)] : [...root.querySelectorAll(sel)];
new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) { if (n.matches?.('input[type="number"]')) numberToText(n.parentNode || n); else numberToText(n); } }).observe(document.documentElement, { childList: true, subtree: true });
document.addEventListener("DOMContentLoaded", () => numberToText(document));
globalThis.CLINIC_ID_PREFIX = ""; let clinicAutoKey = null, clinicAutoN = 0;
globalThis.clinicId = next => clinicAutoKey !== null ? `a.${clinicAutoKey}.${++clinicAutoN}` : `${globalThis.CLINIC_ID_PREFIX}${next()}`;
globalThis.clinicAuto = key => fn => { const prev = [clinicAutoKey, clinicAutoN]; clinicAutoKey = String(key); clinicAutoN = 0; try { return fn(); } finally { [clinicAutoKey, clinicAutoN] = prev; } };
// منو، عنوان صفحه‌ها و جابه‌جایی بین بخش‌ها (showView, navigateToView).

const views = [...document.querySelectorAll(".view")];
const navItems = [...document.querySelectorAll(".nav-item[data-view]")];
const title = document.getElementById("page-title");
const stageMenu = document.getElementById("more-menu");
for (const id of ["nav-club-items", "nav-beauty-items", "nav-support-items", "nav-doctor-items", "nav-room-items", "nav-reception-items", "nav-booking-items", "nav-sales-items"]) stageMenu.prepend(document.getElementById(id).closest(".nav-group"));
const titles = {
  abanreview:"بازبینی اطلاعات آبان",
  ccsalmani:"ثبت لید خانم سلمانی",
  ccmohseni:"ثبت لید خانم محسنی‌پور",
  ccampoule:"ثبت لید آمپول",
  surgeryleads:"لیدهای تقسیم‌شده جراحی",
  admitted:"پذیرش‌شده‌های امروز",
  overview: "نمای کلی",
  targets: "هدف‌گذاری ماهانه",
  demowalkthrough: "تمرین مسیر بیمار",
  preop: "آماده‌سازی قبل عمل",
  callcenter: "ثبت کال‌سنتر",
  supportentry: "ثبت پشتیبانی",
  surgeryentry: "ثبت مراجعه و جراحی",
  instagramleads: "لیدهای دایرکت ستایش",
  adsentry: "تبلیغات فاطمه",
  digitalentry: "محتوای دیجیتال",
  ampouledata: "آمپول",
  journeyentry: "سفر بیمار",
  beautyentry: "کال‌سنتر زیبایی",
  financial: "داشبورد مالی مدیر",
  workflows: "فرایندها",
  teams: "واحدها",
  reports: "گزارش‌ها",
  benchmark: "بنچمارک",
  crm: "سی‌آر‌ام",
  appointments: "نوبت‌دهی",
  clinicday: "روز مطب",
  doctors: "پزشک‌ها و اتاق قوتی",
  patientfiles: "پرونده بیمار",
  reception: "پذیرش مراجعان",
  hospital: "اتاق قوتی",
  patientfinance:"مالی بیماران",
  salesflow: "لیدها و پیگیری فروش",
  postop: "تماس‌های روزانه",
  supportvisits:"پیگیری ویزیت",
  integrationmap: "نقشهٔ یکپارچهٔ مسیر",
  auditlog: "گزارش دسترسی به پرونده‌ها",
  doctor:"روز جراحی",
  ampoulepool:"لیدهای تقسیم‌شده آمپول",
  saleswork:"پیگیری",
  websiteintake:"لیدهای سایت",
  sitereport: "گزارش سایت",
  connections: "اتصال‌ها",
  employeeapp: "اپ کارکنان",
  consults: "مشاوره مالی و ویزیت آنلاین",
  preopcheck: "مدارک عمل",
  nutrition: "ویزیت آنلاین تغذیه",
  planner: "اهداف و برنامه‌ریزی",
  minutes: "صورتجلسه‌ها",
  groupsessions: "جلسات گروهی تغذیه",
  "fin-receipts": "دریافت و پرداخت",
  "fin-costs": "هزینه و درآمد",
  "fin-pettycash": "تنخواه",
  "fin-transfers": "انتقال وجه",
  "fin-cheques": "چک‌ها",
  "fin-installments": "اقساط",
  "fin-deposits": "ودیعه‌ها",
  "fin-vouchers": "اسناد و دفتر روزنامه",
  "fin-review": "مرور حساب‌ها و اسناد",
  "fin-surgerymonth": "تحلیل ماهانهٔ عمل",
  "fin-reports": "گزارش‌های جامع",
  mgmtreport: "گزارش مدیریت",
  "inv-factors": "فاکتورها",
  "inv-transfers": "حواله‌های انبار",
  "inv-count": "انبارگردانی",
  "inv-products": "کالا و پکیج",
  "fin-setup": "تعاریف پایه مالی",
  "fin-reconcile": "تطبیق مالی",
  "fin-month": "داده ماه (مبنای مالی)",
  "fin-split": "تقسیم سود شرکا",
  "fin-forecast": "پیش‌بینی عمل و سود",
  schedule: "تنظیم نوبت‌دهی",
  referrals: "ارجاع بین بخش‌ها",
  beautyrepeat: "یادآوری تکرار خدمات",
  beautyfile: "پرونده‌های زیبایی",
  ampoulefile: "پرونده‌های تزریق آمپول",
  "fin-bankrec": "مغایرت‌گیری بانک",
  "fin-payroll": "حقوق پرسنل",
  "billing": "صندوق و صورتحساب پذیرش",
  "patientaccount": "ودیعه و حساب بیمار",
  club: "باشگاه مشتریان",
  mydesk: "کارهای امروز من",
  account: "حساب من",
  payroll: "پرداختی من",
  users: "کاربران و دسترسی‌ها",
  scenarios: "سناریوهای آزمون",
  inbox: "صندوق پیام بیماران",
  reportsmgmt: "گزارش بخش‌ها",
  myagenda: "برنامهٔ من",
  myreport: "گزارش بخش من",
  beautycalls: "تماس و پیگیری زیبایی",
  beautyconsult: "مشاورهٔ حضوری زیبایی",
  beautysales: "فروش و درآمد زیبایی",
  sms: "پنل پیامک",
  voip: "تلفن و وویپ",
  intake: "مدارک دریافتی از سایت",
  surgerycontrol: "کنترل مالی و اقلام عمل",
  "fin-treasury": "شرکت‌ها و صرافی",
  workdesk: "میز کار",
  admin: "امور اداری",
  chat: "گفت‌وگو و گروه‌ها",
  letters: "نامه‌ها",
  unitreports: "گزارش واحدها",
  contentplan: "برنامهٔ محتوا (کارها)",
  contentsheet: "محتوا (از شیت کسری و نگین)",
  adsmanual: "تبلیغات (ثبت دستی)",
};
// دو فضای کار: «ارتباط با بیمار» (مسیر بیمار و CRM) و «داخلی کلینیک» (مثل میزیتو). هر فضا منوی خودش را دارد.
const spaceHome = { patient: "overview", internal: "workdesk" };
const spaceLast = { ...spaceHome };
const viewSpace = name => navItems.find(item => item.dataset.view === name)?.closest("[data-space]")?.dataset.space || "patient";
function applySpace(space) {
  document.body.dataset.space = space;
  for (const nav of document.querySelectorAll(".nav-list[data-space]")) nav.hidden = nav.dataset.space !== space;
  for (const tab of document.querySelectorAll(".space-switch [data-space]")) tab.setAttribute("aria-selected", String(tab.dataset.space === space));
}
let pendingAnchor = "";
const wideNav = matchMedia("(min-width: 701px)");
const spaceNames = { patient: "ارتباط با بیمار", internal: "داخلی کلینیک" };
// مسیر بالای عنوان: فضا · گروه منو. روی هر بخش کلیک‌پذیر است.
function renderCrumbs(name, space, groupToggle) {
  const box = document.getElementById("page-crumbs"); if (!box) return;
  const parts = [[spaceNames[space], () => navigateToView(spaceHome[space])]];
  const group = groupToggle?.firstChild?.textContent.replace(/^[۰-۹0-9]+\.\s*/, "").trim();
  if (group) parts.push([group, () => { if (!wideNav.matches) return; groupToggle.click(); groupToggle.focus(); }]);
  box.replaceChildren(...parts.flatMap(([text, fn], i) => { const b = document.createElement("button"); b.type = "button"; b.textContent = text; b.addEventListener("click", fn); return i ? [Object.assign(document.createElement("span"), { textContent: "/", className: "crumb-sep" }), b] : [b]; }));
}

function showView(name, selectedNavItem = null) {
  if(name==="preop")name="patientfinance";if(name==="surgeryentry")name="hospital";
  if (!Object.hasOwn(titles, name)) return;
  if (typeof canView === "function" && session.authorized && !canView(name)) { name = "mydesk"; selectedNavItem = null; }
  const space = viewSpace(name); applySpace(space); spaceLast[space] = name;
  if (selectedNavItem && selectedNavItem.closest("[data-space]")?.dataset.space !== space) selectedNavItem = null;
  selectedNavItem ||= navItems.find((item) => item.dataset.view === name && !item.closest(".nav-narrow"));
  for (const view of views) {
    const active = view.id === `view-${name}`;
    view.classList.toggle("active", active);
    view.hidden = !active;
  }
  for (const item of navItems) {
    const active = item === selectedNavItem;
    item.classList.toggle("active", active);
    item.setAttribute("aria-current", active ? "page" : "false");
  }
  // دسکتاپ: گروه منو درجا باز می‌ماند (آکاردئون)؛ موبایل: پنجرهٔ شناور بعد از انتخاب بسته می‌شود.
  const activeGroup = selectedNavItem?.closest(".nav-group");
  const groupToggle = activeGroup?.querySelector("[data-toggle-group]");
  if (wideNav.matches) { if (groupToggle) { closeNavGroups(groupToggle); groupToggle.setAttribute("aria-expanded", "true"); document.getElementById(groupToggle.getAttribute("aria-controls")).hidden = false; } }
  else if (groupToggle) { groupToggle.setAttribute("aria-expanded", "false"); document.getElementById(groupToggle.getAttribute("aria-controls")).hidden = true; }
  renderCrumbs(name, space, groupToggle);
  document.body.classList.toggle("operator-mode",["ccsalmani","ccmohseni","ccampoule"].includes(name));
  document.body.classList.toggle("queue-mode",["surgeryleads","ampoulepool"].includes(name));
  title.textContent = titles[name];
  if (location.hash !== `#${name}` && !(name === "beautyfile" && /^#beautyfile\/[A-Za-z0-9._-]{1,120}$/.test(location.hash))) navPush(`#${name}`);
  document.dispatchEvent(new CustomEvent("clinic:view", { detail: name }));
  window.scrollTo({ top: 0, behavior: "smooth" });
}

// تاریخچهٔ مرورگر (درخواست مدیر ۱۴۰۵/۰۹/۲۱): هر صفحه و هر پروندهٔ باز یک قدم «بازگشت» دارد؛ بازگشت مرورگر از پنل بیرون نمی‌رود.
let navRestoring = false, navIgnorePop = 0, navInPop = false, navIdx = 0;
const navHist = [location.hash];
// هر قدم تاریخچه شماره دارد تا «بازگشت» از پرونده یا صفحهٔ تغییرمسیرشده قدم تکراری نسازد (دور هشتم).
const REDIRECT_VIEWS = new Set(["clinicday", "fin-surgerymonth", "preop", "surgeryentry"]);
function navPush(hash, state = {}) {
  if (navInPop && navHist[navIdx - 1] === hash) { navIgnorePop++; navIdx--; history.back(); return; }   // بستن پرونده به همان فهرست قبلی برگشت
  const replace = navRestoring || REDIRECT_VIEWS.has(location.hash.slice(1));
  if (!replace) navIdx++;
  navHist[navIdx] = hash; navHist.length = navIdx + 1;
  history[replace ? "replaceState" : "pushState"]({ ...state, i: navIdx }, "", hash);
}
const openRecordBack = () => { const b = document.querySelector(".view.active .cc-back"); return b && b.offsetParent ? b : null; };
window.addEventListener("popstate", () => {
  if (navIgnorePop) { navIgnorePop--; return; }
  navIdx = Number.isInteger(history.state?.i) ? history.state.i : Math.max(0, navIdx - 1); navHist[navIdx] = location.hash;
  const back = openRecordBack(); if (back) { navInPop = true; try { back.click(); } finally { navInPop = false; } return; }            // اول پروندهٔ باز بسته می‌شود
  navRestoring = true; try { navigateToView(location.hash.slice(1).split("/")[0] || "mydesk"); } finally { navRestoring = false; }
});
{ let queued = false; new MutationObserver(() => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false;
    const open = !!openRecordBack(), rec = history.state?.record;
    if (open && !rec) { const r = navRestoring; navRestoring = false; navPush(location.hash, { record: true }); navRestoring = r; }   // پرونده باز شد: یک قدم برای بستنش
    else if (!open && rec) { navIgnorePop++; navIdx = Math.max(0, navIdx - 1); history.back(); }                  // با دکمهٔ «بازگشت به فهرست» بسته شد
  }); }).observe(document.querySelector("main") || document.body, { childList: true, subtree: true }); }

function scrollToPendingAnchor() {
  if (!pendingAnchor) return;
  const target = document.getElementById(pendingAnchor);
  if (!target || target.closest("[hidden]")) return;
  target.scrollIntoView({ behavior: "smooth", block: "start" });
  pendingAnchor = "";
}

function navigateToView(name, anchor = "") {
  const selectedNavItem = navItems.find((item) =>
    item.dataset.view === name && (anchor ? item.dataset.anchor === anchor : !item.dataset.anchor)
  ) || navItems.find((item) => item.dataset.view === name);
  showView(name, selectedNavItem);
  pendingAnchor = anchor;
  if (name === "beautyentry") loadBeautyDashboard();
  if (["adsentry", "digitalentry", "journeyentry", "ampouledata"].includes(name)) {
    loadMarketing();
  }
  if (name === "benchmark") loadBenchmark();
  if (name === "crm") {
    setCrmAccessState(managerAuthenticated);
    if (managerAuthenticated) loadCrmReports();
  }
  if (name === "financial" && managerAuthenticated) {
    loadFinance().then(scrollToPendingAnchor);
  } else if (name !== "financial") {
    requestAnimationFrame(scrollToPendingAnchor);
  }
}

for (const item of navItems) {
  item.addEventListener("click", () => {
    navigateToView(item.dataset.view, item.dataset.anchor || "");
    if (item.dataset.view === "callcenter" && item.dataset.source) {
      const sourceField = callCenterFieldsContainer.querySelector('[name="منبع لید"]');
      if (sourceField) sourceField.value = item.dataset.source;
    }
  });
}

for (const item of document.querySelectorAll("[data-open]")) {
  item.addEventListener("click", () => {
    navigateToView(item.dataset.open, item.dataset.anchor || "");
    if (item.dataset.open === "callcenter" && item.dataset.source) {
      const sourceField = callCenterFieldsContainer.querySelector('[name="منبع لید"]');
      if (sourceField) sourceField.value = item.dataset.source;
    }
  });
}

const sidebar = document.querySelector(".sidebar");
function closeNavGroups(except=null) {
  for(const toggle of document.querySelectorAll("[data-toggle-group]"))if(toggle!==except){toggle.setAttribute("aria-expanded","false");document.getElementById(toggle.getAttribute("aria-controls")).hidden=true;}
}
for (const toggle of document.querySelectorAll("[data-toggle-group]")) {
  toggle.addEventListener("click", () => {
    const groupItems=document.getElementById(toggle.getAttribute("aria-controls")),expanded=toggle.getAttribute("aria-expanded")==="true";
    closeNavGroups(toggle);toggle.setAttribute("aria-expanded",String(!expanded));groupItems.hidden=expanded;
    const rect=toggle.getBoundingClientRect();groupItems.style.setProperty("--flyout-top",`${Math.max(12,Math.min(rect.top,innerHeight-340))}px`);
    if(!expanded)groupItems.querySelector("button")?.focus();
  });
}
document.addEventListener("keydown",event=>{if(event.key==="Escape"){const active=document.querySelector('[data-toggle-group][aria-expanded="true"]');closeNavGroups();active?.focus();}});
document.addEventListener("click",event=>{if(!wideNav.matches&&!event.target.closest(".nav-group"))closeNavGroups();});
const moreToggles = [...document.querySelectorAll("[data-toggle-more]")];
const closeMore = () => { sidebar.classList.remove("more-open"); for (const t of moreToggles) t.setAttribute("aria-expanded", "false"); };
for (const moreToggle of moreToggles) moreToggle.addEventListener("click", () => {
  const isOpen = sidebar.classList.toggle("more-open");
  moreToggle.setAttribute("aria-expanded", String(isOpen));
});
for (const item of document.querySelectorAll(".more-menu [data-view]")) item.addEventListener("click", closeMore);
for (const tab of document.querySelectorAll(".space-switch [data-space]")) tab.addEventListener("click", () => { closeMore(); closeNavGroups(); navigateToView(spaceLast[tab.dataset.space]); });
document.getElementById("open-employee-app").addEventListener("click", () => {
  const status = document.getElementById("employee-app-status");
  status.textContent = "نشانی امن اپ کارکنان هنوز تنظیم نشده است.";
});

const [requestedView, requestedRecord] = location.hash.slice(1).split("/");
showView(Object.hasOwn(titles, requestedView) ? requestedView : "overview");
