"use strict";
// لایهٔ گوشی (درخواست مدیر ۱۴۰۵/۱۰/۰۶): پنل روی صفحهٔ کوچک مثل یک اپ کار کند، نه نسخهٔ فشردهٔ دسکتاپ.
// ۱) سربرگ یک‌خطی چسبان + زبانهٔ صفحه‌های همان بخش (رفتن به صفحهٔ هم‌بخش: یک ضربه به‌جای سه).
// ۲) نوار پایین پنج‌تایی متناسب با واحد هر کاربر.
// ۳) «امروز من» در یک نگاه: تقویم و هفته، کار سریع، وضعیت نوبت‌های امروز.
// ۴) فیلترهای هر صفحه یک خط: جست‌وجو پیدا، بقیه پشت «فیلتر» با نوشتن فیلترهای فعال.
// ۵) فهرست‌های بلند: ۱۲ ردیف اول و «نمایش بیشتر».
// همه‌چیز فقط زیر ۷۰۰ پیکسل؛ ظاهر دسکتاپ و مدل داده دست نمی‌خورد. استایل: بخش «لایهٔ گوشی» در styles.css.
const PHONE = matchMedia("(max-width: 700px)");
LUCIDE["layout-grid"] ||= '<rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/>';
LUCIDE["sliders"] ||= '<path d="M4 6h10"/><path d="M18 6h2"/><circle cx="16" cy="6" r="2"/><path d="M4 18h2"/><path d="M10 18h10"/><circle cx="8" cy="18" r="2"/><path d="M4 12h16"/>';

const mView = () => document.querySelector(".view.active")?.id?.slice(5) || "mydesk";
const mLast = {}; // آخرین صفحهٔ باز هر بخش؛ نوار پایین به همان برمی‌گردد
const mTabName = v => TAB_LABEL[v] || titles[v] || v;

// ── ۱) سربرگ و زبانه‌ها ──
function mHeader() {
  const top = byId("r8-top"); if (!top) return;
  const v = mView(), h = hubOf(v);
  let box = byId("m-title");
  if (!box) { box = el("div", undefined, "m-title"); box.id = "m-title"; box.setAttribute("aria-hidden", "true"); top.prepend(box); } // عنوان اصلی صفحه (h1) برای صفحه‌خوان می‌ماند
  const off = typeof liveState === "object" && !!liveState.syncError;
  const small = el("small", off ? "اتصال قطع است؛ ثبت‌ها نگه داشته می‌شوند" : v === "mydesk" ? (units[myUnit()] || "").replace("اتاق قوتی", "هماهنگی عمل") : h?.t || "");
  box.classList.toggle("is-off", off);
  box.replaceChildren(el("b", v === "mydesk" ? "امروز من" : mTabName(v)), small);
  // بخشی که در نوار پایین جا ندارد زیر «منو» روشن می‌شود تا کاربر بداند کجاست
  byId("p-menu-btn")?.classList.toggle("on", !!h && !document.querySelector(`#p-bar [data-hub="${h.id}"]`));
  mTabs(top, v, h);
}
function mTabs(top, v, h) {
  let nav = byId("m-tabs");
  if (!nav) { nav = el("nav", undefined, "m-tabs"); nav.id = "m-tabs"; nav.setAttribute("aria-label", "صفحه‌های این بخش"); top.after(nav); }
  const pages = h && h.id !== "today" ? hubViews(h) : [];
  nav.hidden = pages.length < 2; if (nav.hidden) { nav.replaceChildren(); return; }
  // بخش‌های پرصفحه (حسابداری): فقط گروه جاری؛ دکمهٔ اول همهٔ صفحه‌های بخش را باز می‌کند.
  const group = h.g?.find(([, vs]) => vs.includes(v)), shown = pages.length > 6 && group ? group[1].filter(x => pages.includes(x)) : pages;
  const items = [];
  if (shown.length < pages.length) {
    const all = el("button", undefined, "m-tab m-tab-all"); all.type = "button"; all.setAttribute("aria-label", `همهٔ صفحه‌های ${h.t}`);
    all.append(icon("layout-grid"), el("span", "همه")); all.addEventListener("click", () => openHub(h, all)); items.push(all);
  }
  for (const p of shown) {
    const a = el("a", undefined, "m-tab"); a.href = `#${p}`; a.append(el("span", mTabName(p)));
    const n = subCount(p); if (n) a.append(el("em", faDigits(n)));
    if (p === v) a.setAttribute("aria-current", "page");
    a.addEventListener("click", e => { e.preventDefault(); navigateToView(p); }); items.push(a);
  }
  nav.replaceChildren(...items);
  const on = nav.querySelector("[aria-current]");
  if (on) { const r = on.getBoundingClientRect(), n = nav.getBoundingClientRect(); nav.scrollLeft += r.left + r.width / 2 - (n.left + n.width / 2); }
}

// ── ۲) نوار پایین ──
const M_BAR = {
  management: ["leads", "reception", "reports"], callcenter: ["leads", "reception", "internal"], reception: ["reception", "patients", "internal"],
  room: ["operation", "patients", "internal"], support: ["support", "reception", "internal"], nutrition: ["nutrition", "support", "internal"],
  finance: ["finance", "operation", "internal"], beauty: ["beauty", "reception", "internal"], marketing: ["marketing", "leads", "internal"],
};
const M_SHORT = { operation: "جراحی", patients: "پزشکان", internal: "داخلی", today: "امروز" }; // نوار پایین جای نام بلند ندارد
renderProtoBar = (orig => function (...a) {
  if (!PHONE.matches) return orig.apply(this, a);
  orig.apply(this, a);
  const bar = byId("p-bar"), menu = byId("p-menu-btn"); if (!bar || !menu) return;
  const ok = HUBS.filter(h => hubViews(h).length), pref = (M_BAR[myUnit()] || []).map(id => ok.find(h => h.id === id)).filter(Boolean);
  const mid = [...new Set([...pref, ...ok.filter(h => h.id !== "today")])].slice(0, 3);
  const link = h => {
    const b = hubLink(h).cloneNode(true); // نسخهٔ بدون شنونده: ضربه مستقیم صفحه را باز می‌کند، نه برگهٔ منو
    b.removeAttribute("aria-controls"); const name = b.querySelector("span"); name.textContent = M_SHORT[h.id] || h.t; b.setAttribute("aria-label", h.t);
    b.addEventListener("click", () => { closeProtoSheet(); const back = mLast[h.id]; navigateToView(back && viewOk(back) && hubOf(mView()) !== h ? back : hubViews(h)[0]); scrollTo(0, 0); });
    return b;
  };
  bar.replaceChildren(...[ok.find(h => h.id === "today"), ...mid].filter(Boolean).map(link), menu);
  protoMarkActive();
})(renderProtoBar);
// برگهٔ منو: انتخاب کاربر (فقط وقتی خود پنل اجازه می‌دهد) از سربرگ به این‌جا آمده است
openProtoSheet = (orig => function (...a) {
  const r = orig.apply(this, a), src = byId("internal-me"), box = byId("p-sheet")?.querySelector(".p-sheet-box");
  if (!PHONE.matches || !box || !src || src.options.length < 2 || !byId("m-title")) return r;
  if (document.body.classList.contains("real-session") && !document.body.classList.contains("is-manager")) return r;
  const lab = el("label", undefined, "m-as"), sel = src.cloneNode(true); sel.removeAttribute("id"); sel.value = src.value;
  sel.addEventListener("change", () => { closeProtoSheet(); src.value = sel.value; src.dispatchEvent(new Event("change", { bubbles: true })); });
  lab.append(el("span", "نمایش پنل برای"), sel); box.append(lab); return r;
})(openProtoSheet);

// ── ۳) امروز من ──
// فقط مناسبت‌های ثابت شمسی؛ مناسبت‌های قمری هر سال جابه‌جا می‌شوند و باید از «روزهای تعطیل» تقویم نوبت‌دهی بیایند.
const M_DAYS = { "1/1": ["نوروز", 1], "1/2": ["نوروز", 1], "1/3": ["نوروز", 1], "1/4": ["نوروز", 1], "1/12": ["روز جمهوری اسلامی", 1], "1/13": ["روز طبیعت", 1], "3/14": ["رحلت امام خمینی", 1], "3/15": ["قیام ۱۵ خرداد", 1], "6/1": ["روز پزشک", 0], "9/30": ["شب یلدا", 0], "11/22": ["پیروزی انقلاب اسلامی", 1], "12/29": ["ملی شدن صنعت نفت", 1] };
const mParts = iso => Object.fromEntries(new Intl.DateTimeFormat("en-US-u-ca-persian", { timeZone: "Asia/Tehran", month: "numeric", day: "numeric" }).formatToParts(new Date(`${iso}T12:00:00Z`)).map(p => [p.type, Number(p.value)]));
const mFmt = (iso, o, loc = "fa-IR-u-ca-persian") => new Intl.DateTimeFormat(loc, { timeZone: "Asia/Tehran", ...o }).format(new Date(`${iso}T12:00:00Z`));
const mDesk = { day: null };
function mDayInfo(iso) {
  const { month, day } = mParts(iso), ev = M_DAYS[`${month}/${day}`], closed = (demo.state.bookingSchedule?.closed || []).includes(iso);
  const ap = canView("appointments") || canView("clinicday") ? demo.state.appointments.filter(a => a.date === iso && a.status !== "cancelled").length : 0;
  const op = canView("doctor") ? demo.state.surgeries.filter(s => s.status !== "cancelled" && (s.actualDate || s.date) === iso).length : 0;
  return { event: ev?.[0], off: !!ev?.[1] || closed, closed, ap, op };
}
function mDayLine(i) { return [i.event, i.closed ? "تعطیلی کلینیک" : "", i.ap ? `${faDigits(i.ap)} نوبت` : "", i.op ? `${faDigits(i.op)} عمل` : ""].filter(Boolean).join(" · "); }
function mDayCard() {
  const card = el("section", undefined, "m-card m-day"); card.setAttribute("aria-label", "تقویم امروز");
  const head = el("div", undefined, "m-day-head"), date = el("div", undefined, "m-day-date"), now = el("div", undefined, "m-day-now");
  const txt = el("div"); txt.append(el("b", mFmt(todayISO, { weekday: "long" })), el("span", `${mFmt(todayISO, { month: "long" })} ${mFmt(todayISO, { year: "numeric" }).replace(/[^۰-۹]/g, "")}`));
  const greg = el("small", mFmt(todayISO, { day: "numeric", month: "long", year: "numeric" }, "en-GB")); greg.dir = "ltr"; txt.append(greg);
  date.append(el("strong", mFmt(todayISO, { day: "numeric" })), txt);
  const clock = el("b", liveClock(), "m-clock"); now.append(clock, el("span", (document.querySelector("#mydesk-root .desk-hello h3")?.textContent || myName()).trim()));
  head.append(date, now); card.append(head);
  const strip = el("div", undefined, "m-week"), line = el("div", undefined, "m-day-line"), start = addDaysIso(todayISO, -persianWeekday(todayISO));
  strip.setAttribute("role", "group"); strip.setAttribute("aria-label", "روزهای این هفته");
  const pick = iso => {
    mDesk.day = iso; const i = mDayInfo(iso), t = mDayLine(i);
    for (const b of strip.children) b.setAttribute("aria-pressed", String(b.dataset.day === iso));
    line.replaceChildren(el("span", `${iso === todayISO ? "امروز" : mFmt(iso, { weekday: "long", day: "numeric" })}: ${t || "برنامه‌ای ثبت نشده"}`));
    if (i.ap && canView("clinicday")) line.append(action("دیدن", () => mOpenDay(iso), "text-button"));
  };
  for (let k = 0; k < 7; k++) {
    const iso = addDaysIso(start, k), i = mDayInfo(iso), b = el("button", undefined, `m-wd${i.off || k === 6 ? " is-off" : ""}${iso === todayISO ? " is-today" : ""}`); b.type = "button"; b.dataset.day = iso;
    b.append(el("small", WEEKDAYS[k][0]), el("b", mFmt(iso, { day: "numeric" })), el("i", "", i.ap || i.op ? "has" : ""));
    b.setAttribute("aria-label", `${mFmt(iso, { weekday: "long", day: "numeric", month: "long" })}${mDayLine(i) ? `، ${mDayLine(i)}` : ""}`);
    b.addEventListener("click", () => pick(iso)); strip.append(b);
  }
  card.append(strip, line);
  pick([...strip.children].some(b => b.dataset.day === mDesk.day) ? mDesk.day : todayISO);
  // پیش رو: دو مورد نزدیک (مناسبت، تعطیلی، عمل) تا ۴۵ روز
  const next = []; for (let k = 1; k <= 45 && next.length < 2; k++) { const iso = addDaysIso(todayISO, k), i = mDayInfo(iso); if (i.event || i.closed || i.op) next.push([k, iso, i]); }
  if (next.length) {
    const ul = el("ul", undefined, "m-next");
    for (const [k, iso, i] of next) { const li = el("li", undefined, i.off ? "is-off" : ""); li.append(el("small", k === 1 ? "فردا" : `${faDigits(k)} روز دیگر`), el("b", mDayLine({ ...i, ap: 0 })), el("span", mFmt(iso, { weekday: "long", day: "numeric", month: "long" }))); ul.append(li); }
    card.append(ul);
  }
  return card;
}
function mOpenDay(iso) { const f = byId("demo-clinic-day"); if (f) f.value = iso; navigateToView("clinicday"); renderClinicDay(); }
// پول واقعی نشسته در صندوق و بانک امروز (همان ردیف‌های سند فعال)؛ چک و کیف پول شمرده نمی‌شود
function mCashToday() {
  return fin.journal().filter(j => j.voucher.date === todayISO && j.voucher.status !== "void" && ["receipt", "reception", "bill-payment"].includes(j.voucher.source?.kind) && j.debit && /^(bank|box):/.test(j.tafsili || "")).reduce((n, j) => n + j.debit, 0);
}
function mStatus() {
  if (!canView("clinicday") && !canView("appointments")) return null;
  const go = canView("clinicday") ? "clinicday" : "appointments", ap = demo.state.appointments.filter(a => a.date === todayISO && a.status !== "cancelled"), n = s => ap.filter(a => a.status === s).length;
  const card = el("section", undefined, "m-card m-status"), head = el("button", undefined, "m-status-head"); head.type = "button"; card.setAttribute("aria-label", "نوبت‌های امروز");
  head.append(el("strong", faDigits(ap.length)), el("span", "نوبت امروز"), el("em", "دیدن همه")); head.addEventListener("click", () => navigateToView(go));
  const grid = el("div", undefined, "m-status-grid");
  const cell = (v, t, tone, view) => { const b = el("button", undefined, `m-stat ${tone}`); b.type = "button"; b.append(el("strong", v), el("span", t)); b.addEventListener("click", () => navigateToView(view)); grid.append(b); };
  cell(faDigits(n("arrived")), "حاضر شدند", "ok", go); cell(faDigits(n("booked")), "باقی‌مانده", "", go); cell(faDigits(n("no_show")), "نیامدند", n("no_show") ? "bad" : "", go);
  if (canView("fin-receipts")) { try { const c = mCashToday(); cell(`${Math.round(c / 10).toLocaleString("fa-IR")} تومان`, "دریافتی امروز (صندوق و بانک)", "wide", "fin-receipts"); } catch (e) { console.warn(e); } }
  card.append(head, grid); return card;
}
const M_QUICK = [
  ["لید تازه", "user-plus", "leads", () => byId("v5-newlead")?.click(), ["callcenter", "management", "marketing"]],
  ["نوبت تازه", "calendar-plus", "appointments", () => { navigateToView("appointments"); setTimeout(() => byId("demo-new-booking")?.click(), 60); }, ["callcenter", "reception", "management", "support", "beauty"]],
  ["پذیرش", "clipboard-list", "reception", null, ["reception", "management"]],
  ["روز مطب", "activity", "clinicday", null, ["reception", "management", "beauty"]],
  ["پرونده‌ها", "folder-open", "patientfiles", null, ["callcenter", "reception", "management", "room", "support", "nutrition", "beauty", "finance"]],
  ["پیگیری تماس", "phone-call", "leads", null, ["callcenter"]],
  ["ویزیت پشتیبانی", "stethoscope", "supportvisits", null, ["support"]],
  ["تماس روزانه", "phone-call", "postop", null, ["support"]],
  ["ویزیت تغذیه", "salad", "nutrition", null, ["nutrition"]],
  ["جلسهٔ گروهی", "users", "groupsessions", null, ["nutrition"]],
  ["هماهنگی عمل", "stethoscope", "hospital", null, ["room"]],
  ["مدارک عمل", "flask-conical", "preopcheck", null, ["room", "callcenter"]],
  ["روز جراحی", "heart-pulse", "doctor", null, ["room", "management"]],
  ["تماس زیبایی", "phone-call", "beautycalls", null, ["beauty"]],
  ["فروش زیبایی", "sparkles", "beautysales", null, ["beauty"]],
  ["صندوق", "wallet", "billing", null, ["reception", "finance"]],
  ["دریافت", "wallet", "fin-receipts", null, ["finance"]],
  ["چک‌ها", "file-text", "fin-cheques", null, ["finance"]],
  ["تنخواه", "briefcase", "fin-pettycash", null, ["finance"]],
  ["برنامهٔ محتوا", "calendar-days", "contentplan", null, ["marketing"]],
  ["تبلیغات", "megaphone", "adsmanual", null, ["marketing"]],
  ["گفت‌وگو", "message-square-text", "chat", null, ["management", "callcenter", "reception", "room", "support", "nutrition", "finance", "beauty", "marketing"]],
  ["نمای کلی", "layout-dashboard", "overview", null, ["management"]],
  ["ارجاع‌ها", "arrow-left-right", "referrals", null, ["callcenter", "reception", "room", "support", "nutrition", "finance", "beauty", "marketing"]],
  ["نامه‌ها", "mail", "letters", null, ["reception", "room", "support", "nutrition", "finance", "marketing", "beauty"]],
];
function mQuick() {
  const unit = myUnit(), list = M_QUICK.filter(([, , v, , us]) => us.includes(unit) && viewOk(v)).slice(0, 8); if (!list.length) return null;
  const box = el("section", undefined, "m-quick"); box.setAttribute("aria-label", "کار سریع");
  for (const [t, ic, v, fn] of list) {
    const b = el("button", undefined, "m-tile"); b.type = "button"; const i = el("span", undefined, "m-tile-ic"); i.append(icon(ic in LUCIDE ? ic : "plus"));
    const n = fn ? 0 : subCount(v); if (n) i.append(el("em", faDigits(n)));
    b.append(i, el("span", t)); b.addEventListener("click", () => fn ? fn() : navigateToView(v)); box.append(b);
  }
  return box;
}
function mHome() {
  const root = byId("mydesk-root"); if (!root) return; root.querySelector(":scope > .m-home")?.remove(); if (!PHONE.matches) return;
  const box = el("div", undefined, "m-home");
  for (const part of [mDayCard, mQuick, mStatus]) { try { const n = part(); if (n) box.append(n); } catch (e) { console.warn(e); } } // خطای یک کارت بقیه را نبندد
  root.prepend(box);
}
renderDesk = (orig => function (...a) { const r = orig.apply(this, a); mHome(); return r; })(renderDesk);
setInterval(() => { const c = document.querySelector(".m-clock"); if (c && PHONE.matches) c.textContent = liveClock(); }, 15000);

// ── ۴) فیلترهای یک‌خطی ──
const mOpenFilters = new Set();
const mIsSearch = n => { const i = n.matches("input") ? n : n.querySelector("input"); return !!i && !n.querySelector("select") && !i.dataset.date && (i.type === "search" || /جست‌وجو|نام|موبایل/.test(i.placeholder + n.textContent)); };
function mFilters(view) {
  [...view.querySelectorAll(".list-filters")].forEach((p, k) => {
    if (p.closest("form, dialog, details, .m-nofold") || p.querySelector(".list-filters")) return;
    const key = `${view.id}:${k}`; let btn = p.querySelector(":scope > .m-filter-btn");
    const folds = [...p.children].filter(c => c !== btn && !c.matches("button, .table-more") && c.querySelector("select, input") && !mIsSearch(c));
    // یک فیلتر تنها ارزش پنهان‌کردن ندارد؛ فرم‌های کوچک «افزودن» (بدون هیچ فهرست انتخابی) هم فیلتر نیستند
    if (!p.querySelector("select") || folds.length + (p.querySelector(".range-control") ? 1 : 0) < 2) { btn?.remove(); p.classList.remove("m-fold", "m-open"); p.classList.toggle("m-inline", !p.querySelector(".range-control")); return; }
    if (!btn) {
      btn = el("button", undefined, "m-filter-btn"); btn.type = "button";
      btn.addEventListener("click", () => { const o = !p.classList.contains("m-open"); p.classList.toggle("m-open", o); btn.setAttribute("aria-expanded", String(o)); o ? mOpenFilters.add(key) : mOpenFilters.delete(key); });
      p.prepend(btn); p.classList.add("m-fold"); if (mOpenFilters.has(key)) p.classList.add("m-open"); btn.setAttribute("aria-expanded", String(p.classList.contains("m-open")));
    }
    for (const c of p.children) c.classList.toggle("m-folded", folds.includes(c));
    // فیلتر فعال هرگز پنهان نمی‌ماند: مقدارش روی خود دکمه نوشته می‌شود
    const on = folds.flatMap(c => [...c.querySelectorAll("select")]).map(s => s.selectedOptions[0]?.textContent.trim() || "").filter(t => t && !/^(همه|انتخاب)/.test(t));
    const text = on.length ? on.slice(0, 2).join("، ") + (on.length > 2 ? ` +${faDigits(on.length - 2)}` : "") : "فیلتر";
    if (btn.dataset.t !== text) { btn.dataset.t = text; btn.replaceChildren(icon("sliders"), el("span", text)); btn.classList.toggle("on", on.length > 0); btn.setAttribute("aria-label", on.length ? `فیلتر، فعال: ${on.join("، ")}` : "فیلتر"); }
  });
}
// ── ۵) فهرست‌های بلند ──
const M_PAGE = 12;
function mRows(view) {
  const searching = [...view.querySelectorAll(".data-tools input")].some(i => i.value.trim());
  for (const t of view.querySelectorAll("table.m-cards")) {
    const rows = [...t.tBodies[0]?.rows || []]; let btn = t.nextElementSibling?.matches(".m-more") ? t.nextElementSibling : null;
    for (const tr of rows) for (const td of tr.cells) { const nil = !td.firstElementChild && /^[—–-]?$/.test(td.textContent.trim()); if (td.classList.contains("m-nil") !== nil) td.classList.toggle("m-nil", nil); }
    t.classList.toggle("m-dense", rows.length > 0 && rows[0].cells.length > 7);
    const limit = searching || t.closest("form") || t.querySelector("tbody :is(input, select, textarea)") ? Infinity : Number(t.dataset.mShown) || M_PAGE;
    const total = tr => /^(جمع|مجموع)/.test(tr.cells[0]?.textContent.trim() || "");
    const cut = rows.length > limit + 5;
    rows.forEach((tr, i) => { const hide = cut && i >= limit && !total(tr); if (tr.classList.contains("m-cut") !== hide) tr.classList.toggle("m-cut", hide); });
    if (!cut) { btn?.remove(); continue; }
    if (!btn) { btn = el("button", undefined, "m-more"); btn.type = "button"; btn.addEventListener("click", () => { t.dataset.mShown = (Number(t.dataset.mShown) || M_PAGE) + 30; mPolish(); }); t.after(btn); }
    const label = `نمایش بیشتر (${faDigits(limit)} از ${faDigits(rows.length)})`; if (btn.textContent !== label) btn.textContent = label;
  }
}
// نوبت‌دهی: تقویم ماه پشت یک دکمه تا نوبت‌های همان روز بدون پیمایش دیده شوند
let mCalOpen = false;
function mCalendar() {
  const cal = byId("r6-cal"); if (!cal) return; cal.classList.toggle("m-show", mCalOpen);
  let b = byId("m-cal-btn"); if (!b) { b = el("button", undefined, "m-cal-btn"); b.id = "m-cal-btn"; b.type = "button"; b.addEventListener("click", () => { mCalOpen = !mCalOpen; mCalendar(); }); }
  if (cal.previousElementSibling !== b) cal.before(b);
  if (b.getAttribute("aria-expanded") !== String(mCalOpen)) { b.setAttribute("aria-expanded", String(mCalOpen)); b.replaceChildren(icon("calendar-days"), el("span", mCalOpen ? "بستن تقویم ماه" : "تقویم ماه")); }
}
function mPolish() { const v = document.querySelector(".view.active"); if (!v || !PHONE.matches) return; mFilters(v); mRows(v); mCalendar(); }

let mQ = 0; const mSoon = () => { if (mQ || !PHONE.matches) return; mQ = requestAnimationFrame(() => { mQ = 0; mPolish(); }); };
new MutationObserver(mSoon).observe(document.querySelector(".main-content") || document.body, { childList: true, subtree: true });
document.addEventListener("input", mSoon); document.addEventListener("change", mSoon);
document.addEventListener("clinic:view", e => { const h = hubOf(e.detail); if (h) mLast[h.id] = e.detail; setTimeout(mSync, 0); });
function mSync() { document.body.classList.toggle("m-phone", PHONE.matches); if (PHONE.matches) { mHeader(); mPolish(); } }
livePulse = (orig => function (...a) { const r = orig.apply(this, a); if (PHONE.matches) byId("m-title")?.classList.contains("is-off") !== !!liveState.syncError && mHeader(); return r; })(livePulse);
protoRefresh = (orig => function (...a) { const r = orig.apply(this, a); mSync(); return r; })(protoRefresh);
// چرخاندن گوشی یا تغییر اندازهٔ پنجره: نوار پایین و خانه با اندازهٔ تازه ساخته می‌شود
PHONE.addEventListener("change", () => { protoRefresh(); if (mView() === "mydesk") renderDesk(); });
document.addEventListener("DOMContentLoaded", () => setTimeout(() => { protoRefresh(); if (mView() === "mydesk") renderDesk(); }, 0));
