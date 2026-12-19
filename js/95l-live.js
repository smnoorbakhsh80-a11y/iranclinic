"use strict";
// لایهٔ «پنل زنده» (مدیر، ۱۴۰۵/۰۹/۲۹): طراحی اختصاصی از ظاهر فعلی، نه قالب آماده.
// ۱) نبض پنل در نوار بالا: داده کی همگام شد، و آیا کارهای خودکار هشدار باز دارند.
// ۲) «تصمیم‌های امروز» در امروز من (E2، E3): پنج تصمیم از همهٔ بخش‌ها با سه باند و «برو سراغش».
// ۳) «سیستم امروز»: آنچه کارهای خودکار انجام دادند، با نشان فیروزه‌ای «خودکار».
// همه‌چیز عدد تجمیعی است؛ نام و شمارهٔ بیمار در این لایه نمی‌آید.

// آستانه‌ها (E2): تا عدد اول سبز، تا عدد دوم کهربایی، بیشتر قرمز. مدیر می‌تواند همین‌جا عوض کند.
const LIVE_BANDS = { leads: [0, 20], support: [0, 5], docs: [0, 2], surgeryFinance: [0, 1], installments: [0, 3], auto: [0, 3] };
const liveState = { syncedAt: Date.now(), syncError: "", renderedAt: Date.now() };

// ── ۱) نبض پنل ──
if (typeof storePull === "function") storePull = (orig => async function (...a) {
  try { const r = await orig.apply(this, a); liveState.syncedAt = Date.now(); liveState.syncError = ""; livePulse(); return r; }
  catch (e) { liveState.syncError = e.message || "خطا"; livePulse(); throw e; }
})(storePull);
if (typeof storePush === "function") storePush = (orig => async function (...a) {
  try { const r = await orig.apply(this, a); liveState.syncedAt = Date.now(); liveState.syncError = ""; livePulse(); return r; }
  catch (e) { liveState.syncError = e.message || "خطا"; livePulse(); throw e; }
})(storePush);

function liveAgo(ms) {
  const s = Math.max(0, Math.round((Date.now() - ms) / 1000));
  if (s < 45) return "همین حالا";
  const m = Math.round(s / 60); if (m < 60) return `${faDigits(m)} دقیقه پیش`;
  return new Intl.DateTimeFormat("fa-IR", { timeZone: "Asia/Tehran", hour: "2-digit", minute: "2-digit" }).format(new Date(ms));
}
function liveClock(ms = Date.now()) { return new Intl.DateTimeFormat("fa-IR", { timeZone: "Asia/Tehran", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(ms)); }
function liveAutoOpen() { try { return internal.autoAlerts.filter(autoAlertMine).length; } catch { return 0; } }
function livePulse() {
  const actions = document.querySelector(".topbar-actions"); if (!actions) return;
  let b = byId("live-pulse");
  if (!b) {
    b = el("button", undefined, "live-pulse"); b.id = "live-pulse"; b.type = "button";
    b.addEventListener("click", () => { if (typeof canView !== "function" || canView("automation")) navigateToView("automation"); else navigateToView("mydesk"); });
    actions.prepend(b);
  }
  const off = !!liveState.syncError, auto = liveAutoOpen();
  const state = off ? "off" : auto ? "auto" : "ok";
  b.dataset.state = state;
  const main = off ? "اتصال قطع است" : session.demo ? "ذخیرهٔ محلی" : "همگام";
  const sub = off ? "ثبت‌ها نگه داشته می‌شوند" : `به‌روز ${liveAgo(liveState.syncedAt)}`;
  b.replaceChildren(el("span", "", "live-dot"), el("b", main), el("small", sub), ...(auto ? [(x => { x.dataset.n = faDigits(auto); return x; })(el("span", `${faDigits(auto)} خودکار`, "live-auto-count"))] : []));
  b.setAttribute("aria-label", `${main}؛ ${sub}${auto ? `؛ ${faDigits(auto)} هشدار خودکار باز` : ""}`);
  b.title = off ? liveState.syncError : "وضعیت داده و کارهای خودکار";
}
setInterval(livePulse, 30000);
document.addEventListener("clinic:view", () => setTimeout(livePulse, 0));
document.addEventListener("DOMContentLoaded", () => setTimeout(livePulse, 0));

// ── ۲) تصمیم‌های امروز ──
function liveBand(key, n) { const [g, a] = LIVE_BANDS[key] || [0, 5]; return n <= g ? "green" : n <= a ? "amber" : "red"; }
const LIVE_BAND_TEXT = { red: "فوری", amber: "زیر نظر", green: "مرتب" };
function liveDecisions() {
  const st = demo.state, t = todayISO, unit = myUnit(), manager = internal.me === "manager" || session.user?.role === "manager";
  const out = [], want = units => manager || units.includes(unit);
  const add = (key, n, text, owner, go) => out.push({ key, n, band: liveBand(key, n), text, owner, go });
  if (want(["callcenter"])) {
    let n = 0; for (const l of st.leads || []) { if (l.importedHistorical) continue; try { if (ccState(l).q.new) n++; } catch {} }
    add("leads", n, n ? `${faDigits(n)} لید بی‌پاسخ` : "لید بی‌پاسخ نداریم", "فروش", () => { if (typeof leadsState === "object") Object.assign(leadsState, { preset: "all", ...rangeFor("all"), queue: "new" }); navigateToView("leads"); });
  }
  if (want(["support"])) {
    const n = (st.followups || []).filter(f => f.status !== "done" && f.dueDate && f.dueDate < t).length;
    add("support", n, n ? `${faDigits(n)} پیگیری پشتیبانی عقب‌افتاده` : "پیگیری عقب‌افتاده نداریم", "پشتیبانی", () => { if (typeof svState === "object") svState.queue = "due"; navigateToView("supportvisits"); });
  }
  if (want(["room", "callcenter"])) {
    let n = 0; for (const s of st.surgeries || []) { if (s.status !== "planned" || s.date < t || s.date > addDaysIso(t, 14)) continue; try { if (demo.mizitoChecklist(s.caseId).some(i => i.index !== undefined && !i.done)) n++; } catch {} }
    add("docs", n, n ? `${faDigits(n)} عمل تا دو هفتهٔ آینده با مدرک ناقص` : "مدارک عمل‌های پیش رو کامل است", "هماهنگی عمل", () => navigateToView("preopcheck"));
  }
  if (want(["room", "finance"])) {
    const n = (st.surgeries || []).filter(s => s.status === "completed" && !s.finance && !s.importedHistorical).length;
    add("surgeryFinance", n, n ? `${faDigits(n)} عمل انجام‌شده بدون مالی` : "همهٔ عمل‌های انجام‌شده مالی دارند", "حسابداری", () => navigateToView("surgerycontrol"));
  }
  if (want(["finance"]) && typeof fin === "object") {
    const n = (fin.data.installments || []).filter(i => i.status !== "paid" && i.dueDate && i.dueDate < t && (i.amount - (i.paid || 0)) > 0).length;
    add("installments", n, n ? `${faDigits(n)} قسط سررسیدگذشته` : "قسط معوق نداریم", "حسابداری", () => navigateToView("fin-installments"));
  }
  const auto = liveAutoOpen();
  if (auto) add("auto", auto, `${faDigits(auto)} هشدار کار خودکار باز`, "کارهای خودکار", () => navigateToView(typeof canView !== "function" || canView("automation") ? "automation" : "mydesk"));
  const rank = { red: 0, amber: 1, green: 2 };
  return out.sort((a, b) => rank[a.band] - rank[b.band] || b.n - a.n);
}
function liveBrief() {
  const list = liveDecisions(); if (!list.length) return null;
  const open = list.filter(d => d.band !== "green").slice(0, 5), calm = list.filter(d => d.band === "green");
  const box = el("section", undefined, "live-brief"); box.setAttribute("aria-label", "تصمیم‌های امروز");
  const head = el("header", undefined, "live-brief-head");
  head.append(el("h2", open.length ? "تصمیم‌های امروز" : "امروز همه‌چیز مرتب است"), el("small", `شمارش ساعت ${liveClock(liveState.renderedAt)}`, "live-stamp"));
  box.append(head);
  if (open.length) {
    const ol = el("ol", undefined, "live-list");
    for (const d of open) {
      const li = el("li", undefined, `live-row band-${d.band}`); li.dataset.key = d.key;
      const flag = el("span", undefined, "live-flag"); flag.append(el("i", "", "live-shape"), el("span", LIVE_BAND_TEXT[d.band]));
      const txt = el("div", undefined, "live-text"); txt.append(el("b", d.text), el("small", d.owner));
      const go = action("برو سراغش", d.go, "live-go"); go.type = "button";
      li.append(flag, txt, go); ol.append(li);
    }
    box.append(ol);
  }
  if (calm.length) {
    const p = el("p", undefined, "live-calm"); p.append(el("span", "", "live-shape"), el("span", `مرتب: ${calm.map(d => d.text).join("، ")}`));
    box.append(p);
  }
  return box;
}

// ── ۳) سیستم امروز ──
async function liveSystemFeed(box) {
  let data; try { data = await v2AutoApi("/api/automation"); } catch { box.remove(); return; }
  if (!data?.jobs?.length || data.off) { box.remove(); return; }
  const ran = data.jobs.filter(j => j.last && j.enabled);
  const ul = el("ul", undefined, "live-feed");
  for (const j of ran.slice(0, 4)) {
    const li = el("li"), dry = j.last.dry && !j.live;
    li.append(el("time", liveClock(Date.parse(j.last.started) || Date.now())), el("span", "خودکار", "live-badge"));
    const t = el("div"); t.append(el("b", j.title), el("small", `${faDigits(j.last.count || 0)} مورد${dry ? " · آزمایشی، چیزی فرستاده نشد" : ""}${j.last.error ? ` · خطا: ${j.last.error}` : ""}`));
    li.append(t); if (j.last.error) li.classList.add("is-error"); ul.append(li);
  }
  if (ran.length > 4) ul.append(el("li", `و ${faDigits(ran.length - 4)} کار خودکار دیگر`, "live-more"));
  if (!ran.length) ul.append(el("li", "امروز هنوز کار خودکاری اجرا نشده است.", "live-more"));
  box.querySelector(".live-feed")?.remove(); box.append(ul);
}

renderDesk = (orig => function (...a) {
  orig.apply(this, a);
  const root = byId("mydesk-root"); if (!root) return;
  liveState.renderedAt = Date.now();
  root.querySelector(".live-grid")?.remove();
  const brief = liveBrief(), hello = root.querySelector(".desk-hello"), stats = root.querySelector(".desk-stats");
  const grid = el("div", undefined, "live-grid");
  if (brief) grid.append(brief);
  const manager = internal.me === "manager" || session.user?.role === "manager";
  if (manager && (typeof canView !== "function" || canView("automation"))) {
    const sys = el("section", undefined, "live-system"), h = el("header", undefined, "live-brief-head");
    h.append(el("h2", "سیستم امروز"), action("همهٔ کارهای خودکار", () => navigateToView("automation"), "text-button"));
    sys.append(h); grid.append(sys); liveSystemFeed(sys);
  }
  if (grid.children.length) { grid.classList.toggle("is-single", grid.children.length === 1); const anchor = stats || hello; if (anchor) anchor.after(grid); else root.prepend(grid); }
  if (stats && hello) hello.after(stats);
  livePulse();
})(renderDesk);

// برچسب «خودکار» در «کارهای خودم» هم به رنگ کارهای خودکار (فیروزه‌ای) باشد
if (typeof AG_KINDS === "object") AG_KINDS.auto = ["خودکار", "#0e7c86"];
