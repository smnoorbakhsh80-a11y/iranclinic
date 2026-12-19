"use strict";
// پنل زنده در بقیهٔ صفحه‌ها (مدیر، ۱۴۰۵/۰۹/۲۹): همان اجزای «امروز من»، نه جزء تازه.
// ۱) نوار تصمیم هر بخش (E1، E2): تصمیم مرتبط با همان صفحه بالای آن، با همان باند و «برو سراغش».
// ۲) مُهر «به‌روز ساعت …» کنار عنوان هر صفحه (E6).
// ۳) فیلترهای پرتعداد: پنج کارت اول و کارت انتخاب‌شده پیدا، بقیه پشت «بیشتر» (E4).
// ۴) موبایل: همهٔ جدول‌های فهرست کارت می‌شوند (E10)، با همان سازوکار ‎m-cards‎.
// ۵) نام فرایند به جای نام فرد (E9): «اتاق قوتی» ← «هماهنگی عمل» در متن‌های نمایشی.

// ── ۱) نوار تصمیم هر بخش ──
const LIVE_VIEW_KEYS = {
  leads: ["leads"], ccsalmani: ["leads"], ccmohseni: ["leads"], ccampoule: ["leads"], callcenter: ["leads"],
  supportvisits: ["support"], postop: ["support"],
  preopcheck: ["docs"], doctors: ["docs"], surgeryleads: ["docs"], preop: ["docs"],
  surgerycontrol: ["surgeryFinance"], patientfinance: ["surgeryFinance"],
  "fin-installments": ["installments"], "fin-dashboard": ["installments", "surgeryFinance"], "fin-vouchers": ["surgeryFinance"],
  automation: ["auto"],
  appointments: ["arrivals"], admitted: ["arrivals"], billing: ["arrivals"],
  doctor: ["docs", "surgeryFinance"], hospital: ["docs"],
  instagramleads: ["leads"], websiteintake: ["leads"], consults: ["leads"], adsmanual: ["leads"],
  "fin-receipts": ["surgeryFinance", "installments"], "fin-review": ["surgeryFinance", "installments"],
};
// تصمیم پذیرش: نوبت امروز که بیش از نیم ساعت از وقتش گذشته و حضورش ثبت نشده
LIVE_BANDS.arrivals = [0, 2];
liveDecisions = (orig => function (...a) {
  const out = orig.apply(this, a);
  try {
    const manager = internal.me === "manager" || session.user?.role === "manager";
    if (manager || myUnit() === "reception") {
      const now = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Tehran", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(Date.now() - 30 * 60000));
      const n = demo.state.appointments.filter(x => x.date === todayISO && x.status === "booked" && x.time && x.time < now).length;
      out.push({ key: "arrivals", n, band: liveBand("arrivals", n), text: n ? `${faDigits(n)} نوبت امروز بدون ثبت حضور` : "حضور نوبت‌های امروز ثبت شده است", owner: "پذیرش", go: () => navigateToView("appointments") });
      const rank = { red: 0, amber: 1, green: 2 }; out.sort((x, y) => rank[x.band] - rank[y.band] || y.n - x.n);
    }
  } catch {}
  return out;
})(liveDecisions);
function liveStrip(view) {
  const keys = LIVE_VIEW_KEYS[view], sec = byId(`view-${view}`);
  sec?.querySelector(":scope > .live-strip")?.remove();
  if (!keys || !sec) return;
  let list; try { list = liveDecisions().filter(d => keys.includes(d.key)); } catch { return; }
  if (!list.length) return;
  const box = el("section", undefined, "live-strip"); box.setAttribute("aria-label", "وضعیت این بخش");
  const open = list.filter(d => d.band !== "green");
  if (open.length) {
    const ol = el("ol", undefined, "live-list");
    for (const d of open) {
      const li = el("li", undefined, `live-row band-${d.band}`); li.dataset.key = d.key;
      const flag = el("span", undefined, "live-flag"); flag.append(el("i", "", "live-shape"), el("span", LIVE_BAND_TEXT[d.band]));
      const txt = el("div", undefined, "live-text"); txt.append(el("b", d.text), el("small", d.owner));
      li.append(flag, txt);
      // اگر همین صفحه مقصد است، دکمه لازم نیست؛ وگرنه «برو سراغش»
      const here = { arrivals: ["appointments"], leads: ["leads"], support: ["supportvisits"], docs: ["preopcheck"], surgeryFinance: ["surgerycontrol"], installments: ["fin-installments"], auto: ["automation"] }[d.key]?.includes(view);
      if (!here) { const go = action("برو سراغش", d.go, "live-go"); go.type = "button"; li.append(go); }
      ol.append(li);
    }
    box.append(ol);
  } else {
    const p = el("p", undefined, "live-calm"); p.append(el("span", "", "live-shape"), el("span", `مرتب: ${list.map(d => d.text).join("، ")}`)); box.append(p);
  }
  const head = sec.querySelector(":scope > .p-page-title, :scope > .view-head, :scope > header");
  if (head) head.after(box); else sec.prepend(box);
}

// ── ۲) مُهر به‌روزرسانی کنار عنوان صفحه ──
function livePageStamp() {
  const host = document.querySelector(".view.active > .p-page-title") || byId("page-title")?.parentElement; if (!host) return;
  let s = byId("live-page-stamp");
  if (!s) { s = el("span", "", "live-page-stamp"); s.id = "live-page-stamp"; }
  if (s.parentElement !== host) host.append(s);
  s.textContent = liveState.syncError ? "اتصال قطع؛ آخرین دادهٔ دریافت‌شده نمایش داده می‌شود" : `${session.demo ? "دادهٔ محلی" : "آخرین به‌روزرسانی"} ساعت ${liveClock(liveState.syncedAt)}`;
  s.classList.toggle("is-off", !!liveState.syncError);
}

// ── ۳) فیلترهای پرتعداد پشت «بیشتر» ──
const LIVE_MANY = ".lq-row, .cc-queue-boxes";
function liveCollapse(row) {
  if (row.dataset.liveCollapsed === String(row.children.length)) return;
  const items = [...row.children].filter(x => !x.classList.contains("live-more-toggle"));
  row.querySelector(":scope > .live-more-toggle")?.remove();
  items.forEach(x => x.classList.remove("live-extra"));
  if (items.length <= 6) { row.dataset.liveCollapsed = String(row.children.length); return; }
  const on = x => x.matches('.on, .active, [aria-selected="true"], [aria-pressed="true"]') || !!x.querySelector('[aria-selected="true"], [aria-pressed="true"]');
  const extra = items.slice(5).filter(x => !on(x));
  for (const x of extra) x.classList.add("live-extra");
  const t = el("button", `بیشتر (${faDigits(extra.length)})`, "live-more-toggle"); t.type = "button"; t.setAttribute("aria-expanded", String(row.classList.contains("live-open")));
  t.addEventListener("click", () => { const o = !row.classList.contains("live-open"); row.classList.toggle("live-open", o); t.setAttribute("aria-expanded", String(o)); t.textContent = o ? "کمتر" : `بیشتر (${faDigits(extra.length)})`; });
  if (row.classList.contains("live-open")) t.textContent = "کمتر";
  row.append(t); row.dataset.liveCollapsed = String(row.children.length);
}

// ── ۴) کارت موبایل برای همهٔ جدول‌های فهرست ──
function liveCards(root) {
  for (const t of root.querySelectorAll("table.bt-table:not([data-carded]):not(.finance-editor)")) {
    if (!t.querySelector("thead th")) continue;
    t.dataset.carded = "1"; t.classList.add("m-cards");
  }
  for (const t of root.querySelectorAll("table.m-cards")) {
    const heads = [...t.querySelectorAll("thead th")].map(th => th.textContent.trim());
    for (const tr of t.tBodies[0]?.rows || []) { let i = 0; for (const td of tr.cells) { if (!td.dataset.label && heads[i]) td.dataset.label = heads[i]; i += td.colSpan || 1; } }
  }
}

// ── ۵) نام فرایند به جای نام فرد ──
const LIVE_RENAMES = [[/پزشک‌ها و اتاق قوتی/g, "پزشک‌ها و هماهنگی عمل"], [/اتاق قوتی/g, "هماهنگی عمل"], [/پشتیبان قوتی/g, "پشتیبان"]];
function liveRename(root) {
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n => /قوتی/.test(n.nodeValue) && !n.parentElement?.closest("input, textarea, select, option, script, style") ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT });
  const hits = []; while (w.nextNode()) hits.push(w.currentNode);
  for (const n of hits) { let v = n.nodeValue; for (const [re, to] of LIVE_RENAMES) v = v.replace(re, to); if (v !== n.nodeValue) n.nodeValue = v; }
  for (const o of root.querySelectorAll ? root.querySelectorAll("option") : []) if (/اتاق قوتی/.test(o.textContent)) { let v = o.textContent; for (const [re, to] of LIVE_RENAMES) v = v.replace(re, to); o.textContent = v; }
}
if (typeof titles === "object") for (const k of Object.keys(titles)) if (typeof titles[k] === "string") for (const [re, to] of LIVE_RENAMES) titles[k] = titles[k].replace(re, to);
if (typeof TAB_LABEL === "object") for (const k of Object.keys(TAB_LABEL)) if (typeof TAB_LABEL[k] === "string") for (const [re, to] of LIVE_RENAMES) TAB_LABEL[k] = TAB_LABEL[k].replace(re, to);

// ── اجرا: بعد از هر تغییر صفحه و هر رندر (یک بار در هر قاب) ──
let liveQueued = false;
function liveSpreadPass() {
  liveQueued = false;
  const view = document.querySelector(".view.active"); if (!view) return;
  for (const row of view.querySelectorAll(LIVE_MANY)) liveCollapse(row);
  liveCards(view);
  for (const t of view.querySelectorAll(".tag:not(.live-auto-tag), .agenda-kind:not(.live-auto-tag)")) if (t.textContent.trim() === "خودکار") t.classList.add("live-auto-tag");
  for (const r of [view, document.querySelector(".sidebar"), document.querySelector(".topbar"), ...document.querySelectorAll("dialog[open]")]) if (r) liveRename(r);
}
const liveSoon = () => { if (!liveQueued) { liveQueued = true; requestAnimationFrame(liveSpreadPass); } };
new MutationObserver(muts => { if (muts.some(m => m.addedNodes.length)) liveSoon(); }).observe(document.body, { childList: true, subtree: true });
document.addEventListener("clinic:view", e => { setTimeout(() => { const v = e.detail || document.querySelector(".view.active")?.id?.replace(/^view-/, ""); liveStrip(v); livePageStamp(); liveSoon(); }, 0); });
document.addEventListener("DOMContentLoaded", () => setTimeout(() => { livePageStamp(); liveSoon(); }, 0));
livePulse = (orig => function (...a) { orig.apply(this, a); try { livePageStamp(); } catch {} })(livePulse);
