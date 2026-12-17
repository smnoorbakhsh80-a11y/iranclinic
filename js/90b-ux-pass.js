"use strict";
// گذر سبک بعد از هر رندر (UI v4): صفرِ کارت‌ها کم‌رنگ، خانه‌های مبلغ یک‌خطی، و جملهٔ «قدم بعد» برای حالت‌های خالیِ بی‌راهنما.
// فقط کلاس و یک <small> اضافه می‌کند؛ متن و داده را عوض نمی‌کند.
// گزارش دسترسی: باز شدن و ثبت تغییر پروندهٔ بیمار (فقط شناسهٔ داخلی) برای مدیر؛ در دمو چیزی فرستاده نمی‌شود.
const auditQ = [], auditSeen = new Map();
function audit(a, ref, view = document.querySelector(".view.active")?.id?.replace(/^view-/, "") || "") {
  if (!ref || !session.authorized || session.demo) return;
  const k = `${a}:${ref}`, now = Date.now(); if (a === "view" && now - (auditSeen.get(k) || 0) < 10 * 60e3) return; auditSeen.set(k, now);
  auditQ.push({ a, r: String(ref).slice(0, 64), v: view }); if (auditQ.length >= 15) auditFlush();
}
function auditFlush(keepalive) {
  if (!auditQ.length) return; const events = auditQ.splice(0, 15);
  fetch("/api/audit", { method: "POST", credentials: "same-origin", keepalive: !!keepalive, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ events }) }).catch(() => {});
}
setInterval(auditFlush, 15000);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") auditFlush(true); });
document.addEventListener("submit", e => { const pid = e.target.closest?.("[data-person-id]")?.dataset.personId || e.target.querySelector?.("[data-person-id]")?.dataset.personId; if (pid) audit("edit", pid); }, true);

(function uxPass() {
  const ZERO = /^[۰0]$/, MONEY = /^-?[\d۰-۹][\d۰-۹٬,.\/]*\s*(ریال|تومان)?$/;
  const HINTS = [[/پروندهٔ پذیرش‌شده‌ای وجود ندارد/, "بعد از ثبت پذیرش جراحی، پرونده خودکار اینجا می‌آید."], [/(فیلتر|بازه)[^.؛]*[.؛]?$/, "فیلتر یا بازهٔ تاریخ را عوض کنید."]];
  let queued = false;
  function pass() {
    queued = false;
    const root = document.querySelector(".view.active"); if (!root) return;
    for (const n of root.querySelectorAll(".demo-metric strong, .ov-big, .dash-kpis strong")) n.classList.toggle("is-zero", ZERO.test(n.textContent.trim()));
    for (const td of root.querySelectorAll("td:not(.num)")) if (td.childElementCount === 0 && MONEY.test(td.textContent.trim()) && td.textContent.trim().length > 4) td.classList.add("num");
    // موبایل: هر ردیف فهرست کارت می‌شود؛ برچسب هر خانه از سرستون همان جدول
    for (const t of root.querySelectorAll(".list-table table.bt-table:not([data-carded])")) {
      const heads = [...t.querySelectorAll("thead th")].map(th => th.textContent.trim()); if (!heads.length) continue;
      t.dataset.carded = "1"; t.classList.add("m-cards");
    }
    for (const t of root.querySelectorAll("table.m-cards")) {
      const heads = [...t.querySelectorAll("thead th")].map(th => th.textContent.trim());
      for (const tr of t.tBodies[0]?.rows || []) { let i = 0; for (const td of tr.cells) { if (!td.dataset.label && heads[i]) td.dataset.label = heads[i]; i += td.colSpan || 1; } }
    }
    // تماس با یک کلیک: لینک tel: (تلفن نرم‌افزاری کامپیوتر یا گوشی)؛ بعد از کلیک، فیلد «نتیجه» همان پرونده آماده می‌شود.
    for (const rec of root.querySelectorAll(".cc-record[data-person-id]:not([data-call])")) {
      const p = demo.people.find(x => x.id === rec.dataset.personId), head = rec.querySelector(".cc-record-head"); rec.dataset.call = "1";
      if (!p?.phone || !head) continue;
      const a = el("a", "تماس", "refresh-button cc-call"); a.href = `tel:${p.phone}`; a.setAttribute("aria-label", "تماس با بیمار");
      a.addEventListener("click", () => setTimeout(() => {
        const res = [...rec.querySelectorAll("label")].find(l => /^نتیجه/.test(l.textContent.trim()))?.querySelector("select, input, textarea");
        if (!res) return; res.scrollIntoView({ block: "center", behavior: "smooth" }); res.focus();
        let hint = rec.querySelector(".cc-call-hint"); if (!hint) { hint = el("p", "تماس تمام شد؟ نتیجه را همین‌جا ثبت کنید.", "data-message cc-call-hint"); res.closest("label")?.after(hint); }
      }, 1500));
      head.append(a);
    }
    for (const rec of root.querySelectorAll(":is(article, form, section)[data-person-id]:not([data-audited])")) { rec.dataset.audited = "1"; audit("view", rec.dataset.personId); }
    for (const td of root.querySelectorAll("td.bt-empty:not([data-hinted])")) {
      td.dataset.hinted = "1"; const t = td.textContent.trim(); if (/\.\s+\S/.test(t)) continue; // خودش راهنما دارد
      const h = HINTS.find(([re]) => re.test(t)); if (h) td.append(el("small", h[1]));
    }
  }
  const schedule = () => { if (!queued) { queued = true; requestAnimationFrame(pass); } };
  const main = document.querySelector(".main-content") || document.body;
  new MutationObserver(schedule).observe(main, { childList: true, subtree: true });
  document.addEventListener("clinic:view", schedule); schedule();
})();

// «پرکاربردهای من»: بالای منو، ۴ تا ۶ صفحهٔ روزانهٔ همان نقش؛ بقیه زیر «همهٔ بخش‌ها» در گروه‌های جمع‌شده.
// دکمه‌ها data-view ندارند تا محاسبهٔ دسترسی و آزمون‌ها همان دکمهٔ اصلی منو را ببینند؛ کلیک = کلیک همان دکمه.
const QUICK_BY_PERM = [
  ["*", ["mgmtreport", "reportsmgmt", "saleswork", "appointments", "clinicday", "reception", "hospital", "doctor", "fin-reports", "patientfiles", "auditlog"]],
  ["sales", ["saleswork", "ccsalmani", "ccmohseni", "ccampoule", "surgeryleads", "instagramleads", "websiteintake", "consults", "appointments", "clinicday", "voip", "sms"]],
  ["booking", ["appointments", "clinicday", "schedule"]],
  ["reception", ["reception", "admitted", "billing", "patientaccount", "intake", "patientfiles", "clinicday", "appointments", "preopcheck"]],
  ["fin-reception", ["billing", "patientaccount"]], ["finance-p", ["billing", "patientfinance", "surgerycontrol"]],
  ["surgery", ["hospital", "preopcheck", "patientfinance", "doctor", "surgerycontrol", "patientfiles"]], ["doctor", ["doctor", "hospital", "consults", "patientfiles"]],
  ["support", ["postop", "supportvisits", "nutrition", "groupsessions", "ampoulefile", "appointments", "club"]], ["ampoule", ["ccampoule", "ampoulepool", "ampoulefile"]],
  ["beauty", ["beautycalls", "beautyconsult", "beautysales", "beautyrepeat", "beautyfile", "club", "sms"]],
  ["fin", ["fin-receipts", "fin-vouchers", "fin-review", "fin-reports", "fin-cheques", "fin-installments", "fin-pettycash", "fin-treasury"]], ["club", ["club", "sms"]], ["marketing", ["contentsheet", "adsmanual", "instagramleads", "websiteintake", "sms"]],
];
function quickViewsFor(me = internal.me) {
  const perms = permsFor(me), out = [];
  for (const [p, views] of QUICK_BY_PERM) {
    if (p === "*" ? !perms.includes("*") : (perms.includes("*") || !perms.includes(p))) continue;
    for (const v of views) if (!out.includes(v) && canView(v) && document.querySelector(`.nav-subitem[data-view="${v}"]`)) out.push(v);
  }
  return out.slice(0, 12);
}
function renderQuickNav() {
  const menu = byId("more-menu"); if (!menu) return;
  let box = byId("nav-quick"); const views = quickViewsFor();
  if (views.length < 2) { box?.remove(); byId("nav-all-label")?.remove(); return; }
  if (!box) {
    box = el("div", undefined, "nav-quick"); box.id = "nav-quick";
    const all = el("p", "همهٔ بخش‌ها", "nav-quick-label nav-all-label"); all.id = "nav-all-label";
    menu.prepend(box, all);
  }
  box.replaceChildren(el("p", "پرکاربردهای من", "nav-quick-label"));
  const active = document.querySelector(".view.active")?.id?.replace(/^view-/, "");
  for (const v of views) {
    const src = document.querySelector(`.nav-subitem[data-view="${v}"]`), b = el("button", undefined, "nav-item nav-quick-item");
    b.type = "button"; b.dataset.quickView = v;
    const ico = document.querySelector(`.sidebar .nav-item[data-view="${v}"] svg.ico`) || src.closest(".nav-group")?.querySelector(".nav-section-toggle svg");
    if (ico) b.append(ico.cloneNode(true));
    b.append(el("span", src.textContent.trim().replace(/^[^\p{L}\d۰-۹]+/u, "")));
    if (v === active) { b.classList.add("active"); b.setAttribute("aria-current", "page"); }
    b.addEventListener("click", () => src.click());
    box.append(b);
  }
}
applyPermNav = (orig => function () { const r = orig.apply(this, arguments); try { renderQuickNav(); } catch (e) { console.warn(e); } return r; })(applyPermNav);
document.addEventListener("clinic:view", () => requestAnimationFrame(() => { try { renderQuickNav(); } catch (e) {} }));

// فرم پذیرش سه‌مرحله‌ای: ۱) هویت و سابقه ۲) علت مراجعه (خدمت و پزشک) ۳) بیمه و پرداخت؛ کنارش خلاصهٔ زنده.
// شناسهٔ فیلدها و جای آن‌ها در فرم عوض نمی‌شود؛ فقط بخش‌های مرحله‌های دیگر پنهان می‌شوند. «ثبت» در مرحلهٔ آخر است.
function receptionStepper() {
  const form = byId("demo-reception-form"); if (!form || form.dataset.stepped) return; form.dataset.stepped = "1";
  const sec = id => byId(`demo-reception-${id}`)?.closest("fieldset.bt-section");
  const steps = [["هویت و سابقه", [sec("appointment")]], ["علت مراجعه", [sec("service")]], ["بیمه و پرداخت", [sec("insurance"), sec("inv-amount")]]];
  const known = new Set(steps.flatMap(s => s[1]));
  for (const f of form.querySelectorAll(":scope > fieldset, :scope > details")) if (!known.has(f)) steps[1][1].push(f); // بخش تازهٔ ناشناخته: کنار خدمت
  for (const [i, [, nodes]] of steps.entries()) for (const n of nodes) if (n) n.dataset.step = i;
  let cur = 0;
  const nav = el("ol", undefined, "rec-steps"), aside = el("aside", undefined, "rec-summary"), actions = form.querySelector(".bt-actions"), save = byId("demo-reception-save");
  const prev = action("مرحلهٔ قبل", () => go(cur - 1), "text-button"), next = action("مرحلهٔ بعد", () => { if (valid(cur)) go(cur + 1); }, "refresh-button");
  prev.type = next.type = "button"; actions.prepend(next); actions.append(prev);
  const btns = steps.map(([title], i) => { const li = el("li"), b = el("button"); b.type = "button"; b.append(el("b", (i + 1).toLocaleString("fa-IR")), el("span", title)); b.addEventListener("click", () => { if (i <= cur || [...Array(i).keys()].every(valid)) go(i); }); li.append(b); nav.append(li); return li; });
  const valid = i => { for (const c of form.querySelectorAll(`[data-step="${i}"] :is(input,select,textarea)`)) if (!c.checkValidity()) { go(i); c.reportValidity(); return false; } return true; };
  function go(i) {
    cur = Math.max(0, Math.min(steps.length - 1, i));
    for (const n of form.querySelectorAll("[data-step]")) n.hidden = +n.dataset.step !== cur;
    btns.forEach((li, k) => { li.classList.toggle("is-current", k === cur); li.classList.toggle("is-done", k < cur); li.querySelector("button").setAttribute("aria-current", k === cur ? "step" : "false"); });
    save.hidden = cur !== steps.length - 1; next.hidden = cur === steps.length - 1; prev.hidden = cur === 0;
    summary();
  }
  const txt = id => { const c = rf(id); if (!c) return ""; if (c.tagName === "SELECT") return c.selectedIndex >= 0 && c.value ? c.options[c.selectedIndex].textContent.trim() : ""; return String(c.value || "").trim(); };
  const money = id => { const n = Number(String(rf(id)?.value || "").replace(/[^\d۰-۹]/g, "").replace(/[۰-۹]/g, d => "۰۱۲۳۴۵۶۷۸۹".indexOf(d))); return n ? `${n.toLocaleString("fa-IR")} ریال` : ""; };
  function summary() {
    const rows = [["بیمار", [txt("first-name"), txt("last-name")].filter(Boolean).join(" ")], ["پرونده", txt("file-no")], ["خدمت", txt("service")], ["پزشک", txt("doctor")], ["بیمه", txt("insurance")], ["مبلغ صورتحساب", money("inv-amount")], ["مانده", money("inv-remaining")]];
    const dl = el("dl"); for (const [k, v] of rows) dl.append(el("dt", k), el("dd", v || "—"));
    aside.replaceChildren(el("h4", "خلاصهٔ پذیرش"), dl);
  }
  form.querySelector(":scope > h3")?.after(nav); nav.after(aside);
  form.classList.add("rec-stepped");
  form.addEventListener("input", summary); form.addEventListener("change", summary);
  form.addEventListener("reset", () => setTimeout(() => go(0)));
  form.addEventListener("invalid", e => { const s = e.target.closest("[data-step]"); if (s && +s.dataset.step !== cur) go(+s.dataset.step); }, true);
  go(0);
}
document.addEventListener("clinic:view", e => { if (e.detail === "reception") requestAnimationFrame(receptionStepper); });
if (document.querySelector("#view-reception.active")) receptionStepper();

// هشدار زنگوله: لید «داغ» که بیش از ۲۴ ساعت دست نخورده. به مسئول همان لید، هر لید یک اعلان؛ به مدیر یک اعلان جمع‌بندی.
let staleHotCache = { at: 0, list: [] };
function staleHotLeads() {
  const now = Date.now(), out = []; if (now - staleHotCache.at < 5 * 60e3) return staleHotCache.list; // هر ۵ دقیقه یک بار
  staleHotCache = { at: now, list: out };
  for (const l of demo.state.leads || []) {
    if (l.importedHistorical) continue;
    let w; try { w = leadWarmth(l); } catch { continue; } if (w.level !== "hot") continue;
    const touches = [l.receivedDate, ...(l.history || []).map(h => h.at), ...(demo.state.salesFollowups || []).filter(f => f.leadId === l.id).map(f => f.doneAt || f.createdAt)].filter(Boolean).map(x => Date.parse(String(x).length === 10 ? `${x}T09:00:00+03:30` : x)).filter(Number.isFinite);
    const last = Math.max(...touches); if (!Number.isFinite(last) || now - last < 24 * 3600e3) continue;
    out.push({ l, hours: Math.floor((now - last) / 3600e3), last });
  }
  return out;
}
myNotifications = (orig => function () {
  const out = orig.apply(this, arguments);
  try {
    const me = internal.me, name = staff.find(s => s.id === me)?.name, day = new Date().toISOString().slice(0, 10), stale = staleHotLeads();
    for (const x of stale.filter(x => x.l.owner && x.l.owner === name)) out.push({ id: `hot:${x.l.id}:${day}`, at: new Date().toISOString(), text: `لید داغ ${person(x.l.personId)} ${faDigits(Math.floor(x.hours / 24) || 1)} روز است پیگیری نشده؛ امروز تماس بگیرید.`, go: () => openOperatorLead(x.l, "mydesk") });
    if (permsFor(me).includes("*") && stale.length) out.push({ id: `hot-all:${day}:${stale.length}`, at: new Date().toISOString(), text: `${faDigits(stale.length)} لید داغ بیش از ۲۴ ساعت پیگیری نشده‌اند.`, go: () => navigateToView("saleswork") });
  } catch (e) { console.warn(e); }
  return out.sort((a, b) => String(b.at).localeCompare(String(a.at)));
})(myNotifications);

// نصب روی گوشی (manifest + sw.js فقط برای فایل‌های ثابت). روی کامپیوتر توسعه ثبت نمی‌شود.
if ("serviceWorker" in navigator && location.protocol === "https:" && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) navigator.serviceWorker.register("/sw.js").catch(() => {});

// صفحهٔ «گزارش دسترسی به پرونده‌ها» (فقط مدیر)
const auditState = { days: 7, user: "", action: "" };
async function renderAuditLog() {
  const root = byId("auditlog-root"); if (!root) return;
  if (session.demo || !session.authorized) { root.replaceChildren(el("p", "در اجرای واقعی، با ورود کاربران پر می‌شود. در دمو چیزی ثبت نمی‌شود.", "data-message")); return; }
  root.replaceChildren(el("p", "در حال خواندن…", "data-message"));
  let rows; try { const r = await fetch(`/api/audit?days=${auditState.days}`, { credentials: "same-origin" }); if (!r.ok) throw Error(); rows = await r.json(); } catch { root.replaceChildren(el("p", "گزارش خوانده نشد؛ دوباره امتحان کنید.", "data-message warning")); return; }
  const names = { view: "دیدن", edit: "ثبت تغییر", export: "خروجی اکسل" }, users = [...new Set(rows.map(r => r.u))].sort();
  const bar = el("div", undefined, "panel list-filters"), days = el("select"), who = el("select"), act = el("select");
  options(days, [{ id: "1", name: "امروز و دیروز" }, { id: "7", name: "۷ روز" }, { id: "30", name: "۳۰ روز" }, { id: "90", name: "۹۰ روز" }], String(auditState.days));
  options(who, [{ id: "", name: "همهٔ کاربران" }, ...users.map(u => ({ id: u, name: u }))], auditState.user);
  options(act, [{ id: "", name: "همهٔ کارها" }, ...Object.entries(names).map(([id, name]) => ({ id, name }))], auditState.action);
  for (const [label, c] of [["بازه", days], ["کاربر", who], ["کار", act]]) { const l = el("label", label); l.append(c); bar.append(l); }
  days.addEventListener("change", () => { auditState.days = +days.value; renderAuditLog(); });
  who.addEventListener("change", () => { auditState.user = who.value; renderAuditLog(); });
  act.addEventListener("change", () => { auditState.action = act.value; renderAuditLog(); });
  const shown = rows.filter(r => (!auditState.user || r.u === auditState.user) && (!auditState.action || r.a === auditState.action)).slice(0, 1000);
  const box = el("div", undefined, "panel list-table"), t = el("table", undefined, "bt-table"), head = el("tr"), body = el("tbody");
  for (const h of ["پرونده", "کاربر", "کار", "صفحه", "زمان"]) head.append(el("th", h));
  const thead = el("thead"); thead.append(head); t.append(thead, body);
  for (const r of shown) { const tr = el("tr"); tr.append(el("td", person(r.r)), el("td", r.u), el("td", names[r.a] || r.a), el("td", titles[r.v] || r.v || "—"), el("td", timestamp(r.t))); body.append(tr); }
  if (!shown.length) { const tr = el("tr"), td = el("td", "در این بازه موردی ثبت نشده.", "bt-empty"); td.colSpan = 5; tr.append(td); body.append(tr); }
  box.append(t); root.replaceChildren(bar, el("p", `${faDigits(shown.length)} مورد`, "muted"), box);
}
document.addEventListener("clinic:view", e => { if (e.detail === "auditlog") renderAuditLog(); });

// گزارش صبح (ساعت ۸ به وقت تهران) با پیامک برای مدیر: فقط عدد تجمیعی، بدون نام یا شمارهٔ بیمار.
// از مرورگر مدیر، مالی یا گزارش‌ها فرستاده می‌شود (اولین نفری که بعد از ۸ پنل را باز کند)؛ سرور روزی یک بار می‌فرستد.
function morningBriefText() {
  const st = demo.state, tz = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran" }), today = tz.format(new Date()), y = tz.format(new Date(Date.now() - 864e5));
  const n = x => faDigits(x), day = d => String(d || "").slice(0, 10);
  const appts = (st.appointments || []).filter(a => a.date === today && a.status !== "cancelled").length;
  const leadsY = (st.leads || []).filter(l => day(l.receivedDate || l.history?.[0]?.at) === y).length;
  const arrivedY = (st.appointments || []).filter(a => a.date === y && a.status === "arrived").length, noShowY = (st.appointments || []).filter(a => a.date === y && a.status === "no_show").length;
  const week = tz.format(new Date(Date.now() + 7 * 864e5)), surg = (st.surgeries || []).filter(s => s.status === "planned" && s.date >= today && s.date <= week).length;
  const hot = staleHotLeads().length;
  return `گزارش صبح پرتال کلینیک\nنوبت‌های امروز: ${n(appts)}\nلید تازهٔ دیروز: ${n(leadsY)}\nحضور دیروز: ${n(arrivedY)} · عدم حضور: ${n(noShowY)}\nعمل‌های ۷ روز آینده: ${n(surg)}\nلید داغِ بی‌پیگیری: ${n(hot)}`;
}
function maybeSendBrief() {
  if (session.demo || !session.authorized || !(permsFor(internal.me).includes("*") || can("reports") || can("fin"))) return;
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }).formatToParts(new Date()).map(p => [p.type, p.value]));
  const today = `${parts.year}-${parts.month}-${parts.day}`; if (+parts.hour < 8 || localStorage.getItem("brief-sent") === today) return;
  if (!(demo.state.appointments || []).length) return; // دادهٔ روز هنوز نرسیده
  fetch("/api/brief/send", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: morningBriefText() }) })
    .then(r => r.json().then(j => { if (r.ok) localStorage.setItem("brief-sent", today); else if (r.status === 503 || r.status === 403) localStorage.setItem("brief-sent", today); return j; })).catch(() => {});
}
setTimeout(maybeSendBrief, 60e3); setInterval(maybeSendBrief, 15 * 60e3);

// ---------- UI v5: حرکت و تعامل سراسری (نمونهٔ تأییدشدهٔ مدیر) ----------
const v5Calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
// نشانگر لغزان منو: یک قرص زیر گزینهٔ فعال که با تغییر صفحه سُر می‌خورد
function v5NavIndicator() {
  const side = document.querySelector(".sidebar"); if (!side) return;
  const list = [...side.querySelectorAll(".nav-list")].find(n => !n.hidden); if (!list) return;
  let ind = list.querySelector(":scope > .nav-ind");
  if (!ind) { side.querySelectorAll(".nav-ind").forEach(x => x.remove()); ind = el("span", "", "nav-ind"); ind.setAttribute("aria-hidden", "true"); list.prepend(ind); }
  const desk = matchMedia("(min-width: 701px)").matches;
  const act = [...list.querySelectorAll(".nav-item.active")].find(b => b.offsetParent && b.getClientRects().length);
  if (side.classList.contains("has-ind") !== desk) side.classList.toggle("has-ind", desk);
  if (!desk || !act) { if (ind.classList.contains("on")) ind.classList.remove("on"); return; }
  const lr = list.getBoundingClientRect(), ar = act.getBoundingClientRect();
  const first = !ind.classList.contains("on");
  if (first) ind.style.transition = "none";
  ind.style.transform = `translateY(${ar.top - lr.top + list.scrollTop}px)`; ind.style.height = `${ar.height}px`;
  if (!ind.classList.contains("on")) ind.classList.add("on");
  if (first) requestAnimationFrame(() => { ind.style.transition = ""; });
}
let v5NavRaf = 0; const v5NavSoon = () => { cancelAnimationFrame(v5NavRaf); v5NavRaf = requestAnimationFrame(v5NavIndicator); };
document.addEventListener("clinic:view", () => setTimeout(v5NavSoon, 0));
addEventListener("resize", v5NavSoon);
document.addEventListener("DOMContentLoaded", () => {
  const side = document.querySelector(".sidebar"); if (!side) return;
  new MutationObserver(ms => { if (ms.some(m => m.target !== side && !m.target.classList?.contains("nav-ind"))) v5NavSoon(); }).observe(side, { subtree: true, attributes: true, attributeFilter: ["hidden", "aria-expanded", "class"] });
  side.addEventListener("transitionend", e => { if (!e.target.classList?.contains("nav-ind")) v5NavSoon(); });
  v5NavSoon();
});

// شمارش عدد: متن واقعی همان عدد نهایی می‌ماند؛ فقط نمایش از صفر بالا می‌رود
const v5FaToNum = s => Number(String(s).replace(/[۰-۹]/g, d => "۰۱۲۳۴۵۶۷۸۹".indexOf(d)).replace(/[٬,]/g, ""));
function v5CountUp(root) {
  if (v5Calm()) return;
  for (const n of root.querySelectorAll(".demo-metric strong, .ov-big, .booking-box strong, .v5-count")) {
    const txt = n.textContent.trim(); if (!/^[۰-۹٬,]+$/.test(txt)) continue;
    const to = v5FaToNum(txt); if (!Number.isFinite(to) || to < 2) continue;
    const t0 = performance.now(), dur = Math.min(900, 380 + to * 12);
    n.classList.add("v5-counting"); n.dataset.v5n = "۰";
    const step = now => {
      if (n.textContent.trim() !== txt) { n.classList.remove("v5-counting"); return; } // صفحه دوباره ساخته شد
      const p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 3);
      n.dataset.v5n = Math.round(to * e).toLocaleString("fa-IR");
      if (p < 1) requestAnimationFrame(step); else n.classList.remove("v5-counting");
    };
    requestAnimationFrame(step);
  }
}
// ورود صفحه: بخش‌ها پله‌پله ظاهر می‌شوند
document.addEventListener("clinic:view", e => {
  const view = document.getElementById(`view-${e.detail}`); if (!view || v5Calm()) return;
  [...view.children].forEach((c, i) => c.style.setProperty("--i", Math.min(i, 8)));
  view.classList.remove("v5-enter"); void view.offsetWidth; view.classList.add("v5-enter");
  clearTimeout(view._v5t); view._v5t = setTimeout(() => view.classList.remove("v5-enter"), 1100);
  requestAnimationFrame(() => requestAnimationFrame(() => v5CountUp(view)));
});

// اعلان کوتاه پایین صفحه، برای تأیید کارهای انجام‌شده
LUCIDE["circle-check"] = LUCIDE["circle-check"] || '<circle cx="12" cy="12" r="10" /><path d="m9 12 2 2 4-4" />';
function v5Toast(text, iconName = "circle-check") {
  let t = document.querySelector(".v5-toast");
  if (!t) { t = el("div", "", "v5-toast"); t.setAttribute("role", "status"); t.setAttribute("aria-live", "polite"); document.body.append(t); }
  t.replaceChildren(); try { t.append(icon(iconName)); } catch {} t.append(el("span", text));
  requestAnimationFrame(() => t.classList.add("show"));
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("show"), 2600);
}

// ---------- UI v5 گام ۲: «کارهای امروز من» با خوشامد، آیکون هر صف و صف‌های خالی ----------
const V5_ICON_BY_VIEW = { chat: "message-square-text", letters: "mail", planner: "list-checks", reportsmgmt: "chart-column", referrals: "arrow-left-right", voip: "phone-call", club: "users", contentplan: "megaphone", "inv-products": "briefcase", workdesk: "list-checks" };
function v5ViewIcon(view) {
  if (V5_ICON_BY_VIEW[view]) return V5_ICON_BY_VIEW[view];
  if (/^fin-|finance|billing/.test(view)) return "wallet";
  const g = document.querySelector(`.nav-group-items .nav-item[data-view="${view}"]`)?.closest(".nav-group-items")?.id;
  return GROUP_ICON[g] || VIEW_ICON[view] || "inbox";
}
function v5Greeting() {
  const h = +new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Tehran", hour: "numeric", hourCycle: "h23" }).format(new Date());
  return h < 5 ? "شب بخیر" : h < 12 ? "صبح بخیر" : h < 17 ? "روز بخیر" : h < 20 ? "عصر بخیر" : "شب بخیر";
}
renderDesk = (orig => function () {
  orig.apply(this, arguments);
  const root = byId("mydesk-root"); if (!root) return;
  const Q = deskQueues(), todo = Q.filter(x => x.n), idle = Q.filter(x => !x.n), total = todo.reduce((a, x) => a + x.n, 0);
  // خوشامد بالای صفحه به‌جای خط خلاصه
  const old = root.querySelector(":scope > .data-message");
  const hello = el("section", undefined, "panel desk-hello");
  const txt = el("div", undefined, "desk-hello-text");
  txt.append(el("h3", `${v5Greeting()}، ${myName()}`), el("p", total ? `${units[myUnit()]} · امروز ${faDigits(total)} کار در ${faDigits(todo.length)} صف منتظر شماست.` : `${units[myUnit()]} · صف شما خالی است. روز خوبی داشته باشید.`, "muted"));
  const big = el("div", undefined, "desk-hello-num"); big.append(el("strong", faDigits(total), "v5-count"), el("small", "کار باز"));
  hello.append(txt, big);
  if (old) old.replaceWith(hello); else root.prepend(hello);
  // هر صف: آیکون رنگی بخش، عنوان، توضیح، شمار
  for (const card of root.querySelectorAll(".desk-card")) {
    const title = card.querySelector(":scope > span")?.textContent, x = todo.find(q => q.title === title); if (!x) continue;
    const tile = el("span", undefined, "desk-ico"); tile.dataset.dept = deptOfView(x.view); tile.append(icon(v5ViewIcon(x.view)));
    const num = card.querySelector(":scope > strong"); num.className = "desk-n"; card.prepend(tile);
    card.querySelector(".text-button")?.before(num);
  }
  // صف‌های خالی: کپسول سبز «انجام‌شده» به‌جای یک جملهٔ طولانی
  const idleP = [...root.querySelectorAll(":scope > p.muted")].find(p => p.textContent.startsWith("بدون کار:"));
  if (idleP && idle.length) {
    const box = el("section", undefined, "desk-idle"); box.append(el("h4", "صف‌های خالی"));
    const ul = el("ul"); for (const q of idle) { const li = el("li"); li.append(icon("circle-check"), el("span", q.title)); ul.append(li); }
    box.append(ul); idleP.replaceWith(box);
  }
  if (!todo.length) {
    const empty = el("div", undefined, "desk-clear"); const art = el("span", undefined, "desk-clear-art"); art.append(icon("circle-check"));
    empty.append(art, el("strong", "همه‌چیز مرتب است"), el("small", "کار تازه که برسد همین‌جا می‌آید.", "muted"));
    root.querySelector(".desk-grid")?.replaceWith(empty);
  }
})(renderDesk);

// ---------- UI v5 گام ۳: صفحهٔ یکپارچهٔ «لیدها» ----------
// همهٔ لیدها (سلمانی، محسنی‌پور، آمپول، اینستاگرام، سایت) در یک فهرست. پیش‌فرض: پیگیری امروز و عقب‌افتادهٔ خود کارشناس.
// کلیک روی نام، همان پروندهٔ کامل کارشناس را باز می‌کند و «بازگشت به فهرست» به همین صفحه برمی‌گردد.
titles.leads = "لیدها"; VIEW_ICON.leads = "users";
if (typeof patientViewPerms === "object") patientViewPerms.leads = ["sales", "ampoule"];
const leadsState = { preset: "today", ...rangeFor("today"), queue: "today", owner: null, source: "all", service: "all" };
const LEADS_QUEUES = [["today", "پیگیری امروز", "phone-call"], ["new", "بدون نتیجه", "sparkles"], ["noanswer", "بی‌پاسخ", "bell"], ["docs", "تکمیل مدارک", "file-text"], ["booked", "نوبت گرفته", "calendar-days"], ["noshow", "عدم حضور", "user"], ["waiting", "در انتظار عمل", "stethoscope"], ["ghouti", "ارجاع به قوتی", "user"], ["onlineDoctor", "ویزیت آنلاین دکتر", "stethoscope"], ["all", "همه", "list-checks"]];
function leadsMyOwner() {
  if ((!session.demo && session.user?.role === "manager" && session.user.staffId === internal.me) || (session.demo && internal.me === "manager")) return "all";
  return ({ abdollahi: "مسئول آمپول", mohseni: "محسنی‌پور", salmani: "سلمانی" })[internal.me] || myName();
}
// لیدها، عین نمونهٔ دمو: صف‌های کپسولی، کارت جدول با فیلترهای تراشه‌ای و شمار، ستون گرمی و قدم بعد، پیش‌نمایش کناری.
const AV_TONES = 5;
function avTone(s) { let h = 0; for (const ch of String(s || "")) h = (h * 31 + ch.codePointAt(0)) >>> 0; return `av-${h % AV_TONES}`; }
function initialsOf(name) { const p = String(name || "").replace(/\d+/g, "").trim().split(/\s+/).filter(Boolean); return ((p[0]?.[0] || "") + (p[1]?.[0] || "")) || "؟"; }
function avatar(name, size = "") { const a = el("span", initialsOf(name), `av ${size} ${avTone(name)}`.trim()); a.setAttribute("aria-hidden", "true"); return a; }
function leadNextShort(l, s) {
  if (s.done) return "پیگیری بعد عمل"; if (s.planned) return `عمل · ${dayLabel(s.planned.date)}`;
  if (s.q.noshow) return "تنظیم نوبت مجدد"; if (s.q.booked && s.a) return `ویزیت · ${dayLabel(s.a.date)}`;
  // در مرحلهٔ تکمیل مدارک، قدم بعد خود مدارک است نه «پیگیری».
  if (s.q.docs) { const d = s.open ? tehranDay(s.open.dueAt) : ""; return `تکمیل مدارک${d ? ` · ${d <= todayISO ? "امروز" : dayLabel(d)}` : ""}`; }
  if (s.open) { const d = tehranDay(s.open.dueAt); return `${d <= todayISO ? "امروز" : dayLabel(d)} · پیگیری ${faDigits(s.open.attempt || 1)}`; }
  return s.result ? "تماس دوباره" : "اولین تماس";
}
function chipSelect(prefix, key, list, onChange, state = leadsState) {
  const s = el("select", undefined, "chip"); s.setAttribute("aria-label", prefix);
  options(s, list.map(o => ({ id: o.id, name: `${prefix}: ${o.name}` })), state[key]);
  s.addEventListener("change", () => { state[key] = s.value; onChange(); }); return s;
}
function renderLeads() {
  const root = byId("leads-root"); if (!root) return; root.replaceChildren();
  if (leadsMyOwner() !== "all" || leadsState.owner === null) leadsState.owner = leadsMyOwner();
  leadsState.warm ||= "all";
  const st = demo.state, owners = [...new Set(st.leads.map(l => l.owner).filter(Boolean))], sources = [...new Set(st.leads.map(l => l.source).filter(Boolean))];
  const pool = st.leads.filter(l => (leadsState.owner === "all" || l.owner === leadsState.owner) && (leadsState.source === "all" || l.source === leadsState.source) && (leadsState.service === "all" || l.service === leadsState.service));
  const rows = pool.map(l => ({ l, s: ccState(l) })).map(x => { try { x.w = leadWarmth(x.l, x.s); } catch { x.w = { level: "" }; } return x; })
    .filter(x => leadsState.warm === "all" || x.w.level === leadsState.warm);
  const head = el("div", undefined, "lq-head");
  const links = el("div", undefined, "lq-links");
  for (const [v, t] of [["surgeryleads", "تقسیم لید جراحی"], ["ampoulepool", "لیدهای آمپول بدون مسئول"]]) if (typeof canView !== "function" || canView(v)) links.append(action(t, () => navigateToView(v), "text-button"));
  const newViews = Object.entries(operatorViews).filter(([v, owner]) => canView(v) && (leadsMyOwner() === "all" || leadsMyOwner() === owner));
  for (const [view, owner] of newViews) links.prepend(action(newViews.length === 1 ? "ثبت لید جدید" : "ثبت لید · " + owner, () => {
    Object.assign(ccView[view] ||= {preset:"all", source:"all", queue:"all"}, { mode:"new", open:null, returnView:"leads" });
    navigateToView(view);
  }, "p-btn primary"));
  head.append(links);
  // صف‌ها
  const qs = el("div", undefined, "lq-row"); qs.setAttribute("role", "tablist"); qs.setAttribute("aria-label", "صف لیدها");
  for (const [k, t] of LEADS_QUEUES) {
    const n = rows.filter(x => ccMatches(x.s, k, leadsState)).length;
    const b = action("", () => { leadsState.queue = k; renderLeads(); }, `lq${leadsState.queue === k ? " active" : ""}${n ? "" : " zero"}`);
    b.setAttribute("role", "tab"); b.setAttribute("aria-selected", String(leadsState.queue === k)); b.dataset.queue = k;
    b.append(el("span", t), el("b", faDigits(n))); qs.append(b);
  }
  // کارت جدول: فیلترهای تراشه‌ای + شمار
  const list = rows.filter(x => ccMatches(x.s, leadsState.queue, leadsState)).sort((a, b) => (a.s.open?.dueAt || a.s.received || "").localeCompare(b.s.open?.dueAt || b.s.received || ""));
  const card = el("section", undefined, "lq-card"), filters = el("div", undefined, "lq-chips");
  const mine = leadsMyOwner();
  filters.append(
    chipSelect("منبع", "source", [{ id: "all", name: "همه" }, ...sources.map(s => ({ id: s, name: s }))], renderLeads),
    chipSelect("مسئول", "owner", [...(mine !== "all" ? [{ id: mine, name: "لیدهای من" }] : []), { id: "all", name: "همه" }, ...owners.filter(o => o !== mine).map(o => ({ id: o, name: o }))], renderLeads),
    chipSelect("گرمی", "warm", [{ id: "all", name: "همه" }, { id: "hot", name: "داغ" }, { id: "warm", name: "گرم" }, { id: "cold", name: "سرد" }], renderLeads),
    chipSelect("خدمت", "service", [{ id: "all", name: "همه" }, ...Object.entries(demo.services).map(([id, name]) => ({ id, name }))], renderLeads));
  if (mine !== "all") filters.querySelector('[aria-label="مسئول"]')?.remove();
  const range = dateRangeControl(leadsState, renderLeads, "بازه"); range.classList.add("lq-range"); range.classList.toggle("is-custom", leadsState.preset === "custom"); filters.append(range);
  filters.append(el("span", `${faDigits(list.length)} لید${list.length > 300 ? " · ۳۰۰ مورد اول" : ""}`, "lq-total"));
  const xl = action("خروجی اکسل", () => byId("view-leads").querySelector(".data-tools button.refresh-button")?.click(), "text-button lq-xl"); filters.append(xl);
  const wrap = el("div", undefined, "list-table lq-wrap"), table = el("table", undefined, "bt-table lq-table tbl"), thead = el("thead"), hr = el("tr"), body = el("tbody");
  for (const h of ["مراجع", "خدمت", "منبع", "گرمی", "وضعیت", "قدم بعد", "مسئول"]) hr.append(el("th", h));
  thead.append(hr); table.append(thead, body); wrap.append(table);
  for (const { l, s, w } of list.slice(0, 300)) {
    const tr = el("tr"), p = demo.people.find(x => x.id === l.personId), name = person(l.personId);
    tr.tabIndex = 0; tr.dataset.leadId = l.id; tr.setAttribute("aria-label", `پیش‌نمایش ${name}`);
    const who = el("td", undefined, "lq-who"), cell = el("div", undefined, "cell"), nm = el("div");
    const nameBtn = action(name, () => openLeadDrawer(l), "row-open"); nm.append(nameBtn, el("span", p?.phone || "شماره ثبت نشده", "sub"));
    cell.append(avatar(name), nm); who.append(cell);
    const warm = el("td"); if (w.level && LW_LABEL[w.level]) { const d = el("span", LW_LABEL[w.level], `dot ${w.level}`); d.title = (w.reasons || []).slice(0, 4).join("، "); warm.append(d); } else warm.textContent = "—";
    const stt = el("td"); stt.append(ccStatusTag(s));
    const own = el("td", undefined, "lq-owner"), oc = el("div", undefined, "cell"); oc.append(avatar(l.owner || "؟", "xs"), el("span", l.owner || "بدون مسئول")); own.append(oc);
    tr.append(who, el("td", demo.services[l.service] || "—"), el("td", l.source || "—"), warm, stt, el("td", leadNextShort(l, s)), own);
    tr.addEventListener("click", e => { if (!e.target.closest("a,button")) openLeadDrawer(l); });
    tr.addEventListener("keydown", e => { if (e.key === "Enter" && e.target === tr) openLeadDrawer(l); });
    body.append(tr);
  }
  if (!list.length) { const tr = el("tr"), td = el("td", undefined, "bt-empty"); td.colSpan = 7; td.append(el("span", leadsState.queue === "today" ? "پیگیری سررسیده‌ای نمانده است." : "در این صف و بازه لیدی نیست.")); tr.append(td); body.append(tr); }
  card.append(filters, wrap);
  root.append(head, qs, card);
}
// پیش‌نمایش کناری لید: تماس، نتیجه، پیگیری بعدی، یادداشت؛ «پروندهٔ کامل» همان فرم کامل کارشناس است.
function openLeadDrawer(l) {
  if (leadsMyOwner() !== "all" && l.owner !== leadsMyOwner()) return;
  if (!l.owner) { message("leads-status", "این لید هنوز مسئول ندارد؛ از «لیدهای آمپول بدون مسئول» آن را بردارید.", true); return; }
  closeLeadDrawer(true);
  const amp = l.owner === "مسئول آمپول", resF = amp ? "نتیجه فعلی" : "نتیجه اولیه", noteF = amp ? "توضیحات" : "شرح مکالمه";
  const dateF = amp ? "تاریخ نوبت یا پیگیری بعدی (شمسی)" : l.owner === "محسنی‌پور" ? "تاریخ پیگیری" : "تاریخ پیگیری اولیه";
  const s = ccState(l), p = demo.people.find(x => x.id === l.personId), name = person(l.personId);
  const scrim = el("div", undefined, "lq-scrim"), d = el("aside", undefined, "lq-drawer"); d.setAttribute("role", "dialog"); d.setAttribute("aria-modal", "true"); d.setAttribute("aria-label", `پیش‌نمایش ${name}`);
  const hd = el("header"), who = el("div", undefined, "p-who"), txt = el("div");
  txt.append(el("h2", name), el("p", [demo.services[l.service], l.source, l.owner].filter(Boolean).join(" · "), "muted"));
  who.append(avatar(name), txt);
  const x = el("button", undefined, "icon-btn"); x.type = "button"; x.setAttribute("aria-label", "بستن"); x.append(icon("x")); x.addEventListener("click", () => closeLeadDrawer());
  hd.append(who, x);
  const body = el("div", undefined, "d-body");
  const tags = el("div", undefined, "tags"); tags.append(ccStatusTag(s)); try { const w = leadWarmth(l, s); if (LW_LABEL[w.level]) tags.append(el("span", LW_LABEL[w.level], `tag lw-${w.level}`)); } catch {}
  tags.append(el("span", `قدم بعد: ${leadNextShort(l, s)}`, "tag neutral"));
  body.append(tags);
  if (/[0-9۰-۹]{6,}/.test(p?.phone || "")) { const call = el("a", undefined, "refresh-button lq-call"); call.href = `tel:${p.phone}`; call.append(icon("phone-call"), el("span", "تماس با بیمار")); body.append(call); }
  const cur = sheetValues(l);
  const fs = el("fieldset", undefined, "lq-result"); fs.append(el("legend", "نتیجهٔ تماس"));
  const opts = el("div", undefined, "opts"), all = (amp ? ampouleOptions : callCenterOptions)[resF] || [];
  const top = amp ? all : ["بی پاسخ", "تماس مجدد", "نیازمند پیگیری مجدد", "مشاوره مالی", "تکمیل مدارک", "نوبت مطب جراحی"].filter(v => all.includes(v));
  let chosen = cur[resF] || "";
  const more = el("select", undefined, "lq-more"); more.setAttribute("aria-label", "نتیجهٔ دیگر"); options(more, [{ id: "", name: "نتیجهٔ دیگر…" }, ...all.filter(v => !top.includes(v)).map(v => ({ id: v, name: v }))], top.includes(chosen) ? "" : chosen);
  const day = { iso: "" };
  const financial = financeConsultFields(cur);
  const paint = () => { financial.hidden = chosen !== "مشاوره مالی"; for (const b of opts.querySelectorAll("button")) { const on = b.dataset.v === chosen; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); } };
  for (const v of top) { const b = el("button", v, "opt"); b.type = "button"; b.dataset.v = v; b.addEventListener("click", () => { chosen = v; more.value = ""; paint(); if (/نوبت مطب|نوبت کلینیک/.test(v)) { save.click(); return; } if (/بی ?پاسخ/.test(v) && !day.iso) setDay(addDaysIso(todayISO, 1)); }); opts.append(b); }
  more.addEventListener("change", () => { if (more.value) { chosen = more.value; paint(); if (/نوبت مطب|نوبت کلینیک/.test(chosen)) save.click(); } });
  fs.append(opts, more); body.append(fs, financial); paint();
  const dayWrap = el("div", undefined, "lq-day");
  const setDay = iso => { day.iso = iso; dayWrap.replaceChildren(dayControl("پیگیری بعدی", iso, v => { day.iso = v; })); };
  let iso0 = ""; try { iso0 = cur[dateF] ? parseSheetDate(cur[dateF]) : ""; } catch {} setDay(iso0); body.append(dayWrap);
  const noteL = el("label", "یادداشت", "lq-note"), note = el("textarea"); note.maxLength = 300; note.rows = 3; note.placeholder = "خلاصهٔ گفت‌وگو…"; noteL.append(note); body.append(noteL);
  const err = el("p", "", "data-message"); err.setAttribute("role", "alert"); err.hidden = true; body.append(err);
  const btns = el("div", undefined, "row-btns");
  const save = action("ثبت", () => {
    if (!chosen) { err.hidden = false; err.textContent = "نتیجهٔ تماس را انتخاب کنید."; return; }
    const values = { ...cur, [resF]: chosen }; if (day.iso) values[dateF] = sheetDate(day.iso);
    if (note.value.trim()) values[noteF] = [cur[noteF], note.value.trim()].filter(Boolean).join(" | ");
    try { saveOperatorRow(l, values, ownerView(l.owner), true); closeLeadDrawer(); renderLeads(); v5Toast(`نتیجهٔ تماس ${name} ثبت شد.`); }
    catch (e) { err.hidden = false; err.textContent = `${e.message} برای جزئیات «پروندهٔ کامل» را باز کنید.`; }
  }, "refresh-button");
  const full = action("پروندهٔ کامل", () => { closeLeadDrawer(); try { const file = demo.state.cases.find(c => c.personId === l.personId && c.service === l.service); if (file && canView("patientfiles")) openCase(file.id); else openOperatorLead(l, "leads"); } catch (e) { message("leads-status", e.message, true); } }, "text-button");
  btns.append(save, full); body.append(btns);
  d.append(hd, body); scrim.addEventListener("click", () => closeLeadDrawer());
  d.addEventListener("keydown", e => { if (e.key === "Escape") closeLeadDrawer(); if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) save.click(); });
  document.body.append(scrim, d); leadDrawerReturn = document.activeElement;
  requestAnimationFrame(() => document.body.classList.add("lq-drawer-open")); x.focus();
}
let leadDrawerReturn = null;
function closeLeadDrawer(instant = false) {
  const nodes = document.querySelectorAll(".lq-drawer, .lq-scrim"); if (!nodes.length) return;
  document.body.classList.remove("lq-drawer-open");
  const kill = () => nodes.forEach(n => n.remove()); if (instant) kill(); else setTimeout(kill, 260);
  if (!instant && leadDrawerReturn?.isConnected) leadDrawerReturn.focus();
}
document.addEventListener("clinic:view", () => closeLeadDrawer(true));
document.addEventListener("clinic:view", e => { if (e.detail === "leads") renderLeads(); });
byId("internal-me")?.addEventListener("change", () => { leadsState.owner = null; if (location.hash === "#leads") renderLeads(); });

// ---------- UI v5.1: نزدیک‌تر به نمونهٔ دمو (نوار بالا، منو، صفحهٔ امروز) ----------
LUCIDE["plus"] = LUCIDE["plus"] || '<path d="M5 12h14" /><path d="M12 5v14" />';
LUCIDE["flame"] = LUCIDE["flame"] || '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z" />';
LUCIDE["user-plus"] = LUCIDE["user-plus"] || '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M19 8v6" /><path d="M22 11h-6" />';
LUCIDE["clock"] = LUCIDE["clock"] || '<circle cx="12" cy="12" r="10" /><path d="M12 6v6l4 2" />';
// نوار بالا: جست‌وجوی پهن، زنگ، «لید تازه»؛ سوییچ فضا به منوی کناری می‌رود
function v5Topbar() {
  const bar = document.querySelector(".topbar"), cmd = byId("command-open"), actions = document.querySelector(".topbar-actions"); if (!bar || !cmd || !actions) return;
  if (!cmd.dataset.v5) { cmd.dataset.v5 = "1"; cmd.replaceChildren(icon("search"), el("span", "جست‌وجوی بیمار، شماره یا صفحه…"), el("kbd", "⌘K")); actions.prepend(cmd); bar.classList.add("v5-top"); }
  const sw = bar.querySelector(".space-switch"), brand = document.querySelector(".sidebar .brand");
  if (sw && brand) brand.after(sw);
  let nl = byId("v5-newlead");
  const target = ["ccsalmani", "ccmohseni", "ccampoule"].find(v => v === ownerView(leadsMyOwner())) && leadsMyOwner() !== "all" ? ownerView(leadsMyOwner()) : ["ccmohseni", "ccsalmani", "ccampoule"].find(v => typeof canView !== "function" || canView(v));
  if (!nl) { nl = action("", () => { const v = nl.dataset.target; if (!v) return; (ccView[v] ||= { preset: "all", from: "", to: "", queue: "all", source: "all", open: null }).mode = "new"; ccView[v].open = null; navigateToView(v); }, "refresh-button v5-newlead"); nl.id = "v5-newlead"; nl.append(icon("plus"), el("span", "لید تازه")); actions.prepend(nl); }
  nl.dataset.target = target || ""; nl.hidden = !target || (typeof canView === "function" && !canView("leads"));
}
// منو: «همهٔ بخش‌ها» جمع‌شونده و شمار پیگیری کنار «لیدها»
function v5SideExtras() {
  if (document.body.classList.contains("proto-shell")) return;
  const all = byId("nav-all-label"), menu = byId("more-menu");
  if (all && menu && !all.dataset.v5) {
    all.dataset.v5 = "1"; all.setAttribute("role", "button"); all.tabIndex = 0; all.classList.add("v5-all-toggle");
    const set = open => { menu.classList.toggle("v5-groups-closed", !open); all.setAttribute("aria-expanded", String(open)); try { localStorage.setItem("v5-groups", open ? "1" : "0"); } catch {} v5NavSoon(); };
    const inGroup = !!document.querySelector(".nav-group-items .nav-item.active");
    let saved = null; try { saved = localStorage.getItem("v5-groups"); } catch {}
    set(inGroup || saved === "1");
    all.addEventListener("click", () => set(menu.classList.contains("v5-groups-closed")));
    all.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); all.click(); } });
  }
  const lb = document.querySelector('.sidebar .nav-item[data-view="leads"]');
  if (lb && demo.state?.leads) {
    let b = lb.querySelector(".v5-badge"); if (!b) { b = el("b", "", "v5-badge"); lb.append(b); }
    const own = leadsMyOwner(), r = { preset: "today", ...rangeFor("today") };
    const n = demo.state.leads.filter(l => (own === "all" || l.owner === own)).filter(l => ccMatches(ccState(l), "today", r)).length;
    b.textContent = faDigits(n); b.hidden = !n;
  }
}
document.addEventListener("clinic:view", e => { v5Topbar(); v5SideExtras(); if (e.detail && document.querySelector(".nav-group-items .nav-item.active")) { byId("more-menu")?.classList.remove("v5-groups-closed"); byId("nav-all-label")?.setAttribute("aria-expanded", "true"); } });
document.addEventListener("DOMContentLoaded", () => setTimeout(() => { v5Topbar(); v5SideExtras(); }, 0));
byId("internal-me")?.addEventListener("change", () => setTimeout(() => { v5Topbar(); v5SideExtras(); }, 0));

// صفحهٔ امروز: کارت‌های آمار + برنامهٔ امروز کلینیک + ارجاع‌های تازه
function deskAppointmentMine(a) {
  const me = internal.me, name = myName();
  return [a.recordedBy, a.owner, a.provider].some(x => x === me || x === name);
}
function v5DeskStats() {
  const buckets = myTaskBuckets();
  return [
    { n:buckets.today.length, label:"کارهای موعد امروز", sub:"به نام شما", ic:"calendar-days", tone:"blue", view:"admin" },
    { n:buckets.overdue.length, label:"کارهای عقب‌افتاده", sub:"به نام شما", ic:"clock", tone:"amber", view:"admin" },
    { n:buckets.nodate.length, label:"کارهای بدون موعد", sub:"به نام شما", ic:"clipboard-list", tone:"violet", view:"admin" },
  ];
}
renderDesk = (orig => function () {
  orig.apply(this, arguments);
  const root = byId("mydesk-root"); if (!root) return;
  const hello = root.querySelector(".desk-hello"); if (hello) { const pt = Object.fromEntries(new Intl.DateTimeFormat("fa-IR", { timeZone: "Asia/Tehran", weekday: "long", day: "numeric", month: "long", year: "numeric" }).formatToParts(new Date()).map(x => [x.type, x.value])); const d = el("p", `${pt.weekday} ${pt.day} ${pt.month} ${pt.year}`, "desk-date"); hello.querySelector(".desk-hello-text")?.prepend(d); }
  // آمار
  const stats = el("section", undefined, "desk-stats");
  for (const s of v5DeskStats()) {
    const ok = typeof canView !== "function" || canView(s.view);
    const c = el(ok ? "button" : "div", undefined, "desk-stat"); if (ok) { c.type = "button"; c.addEventListener("click", () => openMyTasks(s.tone === "amber" ? "overdue" : "mine")); }
    const ic = el("span", undefined, `desk-stat-ico tone-${s.tone}`); ic.append(icon(s.ic));
    const tx = el("div"); tx.append(el("strong", faDigits(s.n), "v5-count"), el("span", s.label), el("small", s.sub));
    c.append(ic, tx); stats.append(c);
  }
  hello?.after(stats);
  // دو ستون: کارها | برنامهٔ امروز و ارجاع‌ها
  const grid = el("div", undefined, "desk-cols"), main = el("div", undefined, "desk-main"), aside = el("aside", undefined, "desk-aside");
  const list = root.querySelector(".desk-grid, .desk-clear"), idle = root.querySelector(".desk-idle");
  main.append(el("h3", "کارهای امروز", "desk-h")); if (list) main.append(list); if (idle) main.append(idle);
  // برنامهٔ امروز کلینیک
  const ap = demo.state.appointments.filter(a => a.date === todayISO && ["booked", "arrived"].includes(a.status) && deskAppointmentMine(a)).sort((a, b) => String(a.time || "").localeCompare(String(b.time || "")));
  const card = el("section", undefined, "panel desk-card-side"), hd = el("header");
  hd.append(el("h3", "نوبت‌های امروز من")); if (typeof canView !== "function" || canView("clinicday")) hd.append(action("روز مطب", () => navigateToView("clinicday"), "text-button"));
  card.append(hd);
  const now = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Tehran", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date());
  const nextIdx = ap.findIndex(a => a.status === "booked" && String(a.time || "") >= now);
  const ul = el("ul", undefined, "desk-day");
  ap.slice(0, 8).forEach((a, i) => { const li = el("li"); if (a.status === "arrived") li.classList.add("is-arrived"); if (i === nextIdx) li.classList.add("is-next");
    const nm = person(a.personId) || "—", av = el("span", nm.trim().slice(0, 1), "lq-av");
    const who = el("div"); who.append(el("b", nm), el("small", appointmentServiceLabel(a)));
    li.append(el("time", a.time ? faDigits(a.time) : "—"), av, who);
    if (a.status === "arrived") li.append(el("span", "حاضر", "tag cc-tag-booked")); else if (i === nextIdx) li.append(el("span", "بعدی", "tag cc-tag-due"));
    ul.append(li); });
  if (!ap.length) ul.append(el("li", "امروز نوبتی ثبت نشده است.", "desk-none"));
  if (ap.length > 8) ul.append(el("li", `و ${faDigits(ap.length - 8)} نوبت دیگر`, "desk-none"));
  card.append(ul); aside.append(card);
  // ارجاع‌های تازه به بخش من
  const refs = (demo.state.deptReferrals || []).filter(r => r.status === "open" && (r.assignee ? r.assignee === internal.me : r.to === myUnit())).slice(-4).reverse();
  if (refs.length) {
    const rc = el("section", undefined, "panel desk-card-side"), rh = el("header"); rh.append(el("h3", "ارجاع‌های تازه به شما"), action("همه", () => navigateToView("referrals"), "text-button")); rc.append(rh);
    const ru = el("ul", undefined, "desk-day");
    for (const r of refs) { const li = el("li"), nm = person(r.personId) || "—", who = el("div"); who.append(el("b", nm), el("small", `از ${units[r.from]}: ${r.reason}`));
      li.append(el("span", nm.trim().slice(0, 1), "lq-av"), who, el("small", timestamp(r.at), "muted")); li.addEventListener("click", () => { refState.open = r.id; navigateToView("referrals"); }); li.classList.add("is-link"); ru.append(li); }
    rc.append(ru); aside.append(rc);
  }
  grid.append(main, aside); stats.after(grid);
  const more = [...root.querySelectorAll(":scope > .text-button")]; more.forEach(b => main.append(b));
})(renderDesk);

// ---------- بند ۱: بدون نشانهٔ دمو در اجرای واقعی ----------
// برچسب‌ها و انتخاب‌های آزمایشی فقط در دمو دیده می‌شوند. «کاربر» (دیدن میز دیگران) در اجرای واقعی فقط برای مدیر.
const DEMO_ONLY_TEXT = /^(بدون ذخیره یا ارسال|فرم آزمایشی|پیش‌نمایش داخلی|گزارش محلی؛ فرم آزمایشی)$/;
const DEMO_ONLY_LABEL = /مراجع ساختگی|مراجع نمایشی|تب مقصد/;
function markDemoOnly(root = document) {
  for (const n of root.querySelectorAll(".tag, .brand small, .sidebar-bottom span")) if (DEMO_ONLY_TEXT.test(n.textContent.trim())) n.classList.add("demo-only");
  for (const l of root.querySelectorAll("label")) {
    if (!DEMO_ONLY_LABEL.test(l.textContent)) continue;
    const ctl = l.htmlFor ? byId(l.htmlFor) : null, bar = l.closest(".entry-toolbar");
    (bar || l).classList.add("demo-only"); ctl?.classList.add("demo-only");
    if (ctl && ctl.nextElementSibling?.matches("button") && bar === null) ctl.nextElementSibling.classList.add("demo-only");
  }
}
// در اجرای واقعی، واژهٔ «آزمایشی/نمایشی» از عنوان‌ها و دکمه‌ها برداشته می‌شود (دادهٔ بیمار دست نمی‌خورد)
function liveLabels(root = document) {
  if (session.demo || !session.user) return;
  for (const n of root.querySelectorAll("button, h2, h3, h4, legend, summary, label")) for (const t of n.childNodes) {
    if (t.nodeType !== 3 || !/(آزمایشی|نمایشی)/.test(t.nodeValue)) continue;
    t.nodeValue = t.nodeValue.replace(/\s*(آزمایشی|نمایشی)/g, "").replace(/^مراجع$/, "مراجع").replace(/\s{2,}/g, " ");
  }
}
function v5LiveRole() {
  const live = !session.demo && !!session.user;
  document.body.classList.toggle("is-manager", !live || session.user?.role === "manager");
}
markDemoOnly();
document.addEventListener("clinic:view", e => { const v = byId(`view-${e.detail}`); if (v) { markDemoOnly(v); liveLabels(v); } v5LiveRole(); });

// ---------- بند ۲: منوی نقش‌محور، صفحهٔ آغازین، عنوان تکراری ----------
// منوی هر نقش = سه گزینهٔ بالا + «پرکاربردهای من» (حداکثر ۱۲). «همهٔ بخش‌ها» فقط برای مدیر؛ بقیه با جست‌وجوی ⌘K.
// صفحهٔ آغازین همه «کارهای امروز من». «حساب من» فقط در منوی آدمک.
if (!location.hash) history.replaceState(null, "", "#mydesk");
function v5RoleNav() {
  const mgr = permsFor(internal.me).includes("*");
  document.body.classList.toggle("nav-manager", mgr);
  let hint = byId("v5-more-hint");
  if (!mgr && !hint && byId("nav-quick")) { hint = action("", () => byId("command-open")?.click(), "nav-item v5-more-hint"); hint.id = "v5-more-hint"; hint.append(icon("search"), el("span", "صفحه‌های دیگر"), el("kbd", "⌘K")); byId("nav-quick").after(hint); }
  if (hint) hint.hidden = mgr || !byId("nav-quick");
}
function v5DupTitle(view) {
  const head = view?.querySelector(":scope > .section-heading");
  head?.classList.remove("sr-head");
  head?.querySelector("h2")?.classList.remove("sr-title");
}
document.addEventListener("clinic:view", e => { setTimeout(() => { v5RoleNav(); v5DupTitle(byId(`view-${e.detail}`)); }, 0); });
byId("internal-me")?.addEventListener("change", () => setTimeout(v5RoleNav, 0));
document.addEventListener("DOMContentLoaded", () => setTimeout(v5RoleNav, 0));

// ---------- بند ۳: فرم سریع کال‌سنتر ----------
// بالای پرونده: نتیجه، تاریخ پیگیری، یادداشت. بقیهٔ بخش‌ها پشت «جزئیات بیشتر».
// «پاسخ نداد» → پیگیری پیش‌فرض فردا. Ctrl/⌘+Enter = ثبت. «ثبت و بعدی» = لید سررسیدهٔ بعدی همین کارشناس.
// پیش‌نویس تا بسته شدن زبانهٔ مرورگر می‌ماند (sessionStorage؛ روی دستگاه مشترک دائمی نمی‌شود).
const CC_DRAFT_KEY = "cc-drafts";
// فقط در اجرای واقعی: دادهٔ دمو با هر بارگذاری از نو ساخته می‌شود و پیش‌نویس کهنه به آن نمی‌خورد.
const ccDraftsLive = () => !session.demo && !!session.user;
let ccDraftsRestored = false;
function ccRestoreDrafts() {
  if (ccDraftsRestored || !ccDraftsLive()) return; ccDraftsRestored = true;
  try { const all = JSON.parse(sessionStorage.getItem(CC_DRAFT_KEY) || "{}"), mine = all[session.user.username || ""] || {}; for (const [k, v] of Object.entries(mine)) if (!sheetDrafts.has(k)) sheetDrafts.set(k, v); } catch {}
}
{
  const setD = sheetDrafts.set.bind(sheetDrafts), delD = sheetDrafts.delete.bind(sheetDrafts);
  const persist = () => { if (!ccDraftsLive()) return; try { const all = JSON.parse(sessionStorage.getItem(CC_DRAFT_KEY) || "{}"); all[session.user.username || ""] = Object.fromEntries(sheetDrafts); sessionStorage.setItem(CC_DRAFT_KEY, JSON.stringify(all)); } catch {} };
  sheetDrafts.set = (k, v) => { setD(k, v); persist(); return sheetDrafts; };
  sheetDrafts.delete = k => { const r = delD(k); persist(); return r; };
}
saveOperatorRow = (orig => function (lead, values, view) {
  const rec = document.querySelector(`.cc-record[data-lead-id="${lead.id}"]`);
  rec?.querySelectorAll(".cc-inline-err").forEach(n => n.remove());
  try { const r = orig.apply(this, arguments); sheetDrafts.delete(lead.id); return r; }
  catch (e) { // خطای درجا: کنار همان فیلدی که مشکل دارد
    const map = [[/تاریخ/, '[data-field^="تاریخ"]'], [/توضیح|شرح/, '.result-reason textarea, [data-field="شرح مکالمه"], [data-field="توضیحات"]'], [/نوع نوبت|خدمت|نتیجه/, '[data-field="نتیجه اولیه"], [data-field="نتیجه فعلی"]']];
    const hit = map.find(([re]) => re.test(e.message)), field = hit && rec?.querySelector(hit[1]);
    if (field) { field.setAttribute("aria-invalid", "true"); const m = el("small", e.message, "cc-inline-err"); m.setAttribute("role", "alert"); (field.closest(".bt-field") || field).append(m); field.focus({ preventScroll: false }); }
    throw e;
  }
})(saveOperatorRow);
function ccNextLead(l) {
  const r = { preset: "today", ...rangeFor("today") }, mine = demo.state.leads.filter(x => x.owner === l.owner && x.id !== l.id);
  for (const q of ["today", "new", "noanswer"]) {
    const list = mine.map(x => ({ x, s: ccState(x) })).filter(o => ccMatches(o.s, q, q === "today" ? r : { preset: "all", from: "", to: "" }))
      .sort((a, b) => (a.s.open?.dueAt || a.s.received || "").localeCompare(b.s.open?.dueAt || b.s.received || ""));
    if (list.length) return list[0].x;
  }
  return null;
}
const ccTomorrow = () => sheetDate(addDaysIso(todayISO, 1));
ccRecord = (orig => function (l, view, owner, amp) {
  ccRestoreDrafts();
  const record = orig.apply(this, arguments);
  const resF = amp ? "نتیجه فعلی" : "نتیجه اولیه", noteF = amp ? "توضیحات" : "شرح مکالمه";
  const dateF = amp ? "تاریخ نوبت یا پیگیری بعدی (شمسی)" : owner === "محسنی‌پور" ? "تاریخ پیگیری" : "تاریخ پیگیری اولیه";
  const pick = f => record.querySelector(`[data-field="${f}"]`)?.closest(".bt-field");
  const fields = [pick(resF), pick(dateF), pick(noteF)].filter(Boolean);
  if (!fields.length) return record;
  const quick = el("fieldset", undefined, "bt-section cc-quick"), grid = el("div", undefined, "bt-grid");
  const lg = el("legend", "ثبت سریع تماس"); lg.append(el("small", " · Ctrl+Enter برای ثبت")); quick.append(lg);
  fields.forEach(f => grid.append(f)); quick.append(grid);
  const finance = record.querySelector(".consult-finance"); if (finance) quick.append(finance);
  const draftNote = el("small", "", "cc-draft-note"); draftNote.setAttribute("aria-live", "polite"); quick.append(draftNote);
  if (ccDraftsLive() && sheetDrafts.has(l.id)) draftNote.textContent = "پیش‌نویس قبلی شما برگردانده شد.";
  record.addEventListener("input", () => { if (ccDraftsLive()) draftNote.textContent = "پیش‌نویس ذخیره شد."; });
  // پیگیری پیش‌فرض فردا برای «پاسخ نداد»
  const res = quick.querySelector(`[data-field="${resF}"]`), dt = quick.querySelector(`[data-field="${dateF}"]`);
  res?.addEventListener("change", () => { if (/بی ?پاسخ|بی‌پاسخ|پاسخ نداد/.test(res.value) && dt && !dt.value.trim()) { dt.value = ccTomorrow(); dt.dispatchEvent(new Event("input", { bubbles: true })); dt.dispatchEvent(new Event("change", { bubbles: true })); } });
  // بقیهٔ بخش‌ها پشت «جزئیات بیشتر»
  const head = record.querySelector(".cc-record-head"), bar = record.querySelector(".cc-actions");
  const more = el("details", undefined, "cc-more"); more.append(el("summary", "جزئیات بیشتر (مشاوره، بیمه، پیگیری‌ها، مدارک)"));
  for (const n of [...record.children]) if (n !== head && n !== bar && !n.matches(".data-message")) more.append(n);
  head.after(quick); quick.after(more); more.after(bar);
  if (record.querySelector(".cc-checkup, .result-reason")) more.open = false;
  // ثبت و بعدی
  const save = bar?.querySelector("button");
  if (save) {
    const next = action("ثبت و بعدی", () => {
      const st = byId(`${view}-status`); save.click();
      if (st?.classList.contains("warning") || location.hash.slice(1) !== view) return; // خطا، یا رفتن به نوبت‌دهی
      const n = ccNextLead(l); if (n) { try { openOperatorLead(n, ccView[view]?.returnView || null); v5Toast("ثبت شد؛ لید بعدی باز شد."); } catch {} } else v5Toast("ثبت شد؛ لید سررسیدهٔ دیگری نمانده است.");
    }, "refresh-button cc-save-next");
    save.after(next);
  }
  record.addEventListener("keydown", e => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); save?.click(); } });
  return record;
})(ccRecord);

// ---------- بند ۵: سر پروندهٔ چسبان، فیلتر ماندگار، اقدام سریع ردیف، شمار صف روی منو ----------
// قدم بعدِ هر لید از وضعیت خودش؛ هشدارها: داغِ بی‌پیگیری، نیامدن، مدارک ناقص، شمارهٔ ناموجود.
function ccNextStep(l, s) {
  if (s.done) return "عمل انجام شده؛ پیگیری بعد عمل با پشتیبانی است.";
  if (s.planned) return `آماده‌سازی قبل عمل تا ${dayLabel(s.planned.date)}`;
  if (s.q.noshow) return "نیامد؛ تماس و تنظیم نوبت مجدد";
  if (s.q.booked && s.a) return `یادآوری نوبت ${dayLabel(s.a.date)}${s.a.time ? ` ساعت ${faDigits(s.a.time)}` : ""}`;
  if (s.open) return new Date(s.open.dueAt) <= new Date(demo.now()) ? `پیگیری ${faDigits(s.open.attempt || 1)} سررسیده؛ همین حالا تماس بگیرید` : `پیگیری ${faDigits(s.open.attempt || 1)} در ${timestamp(s.open.dueAt)}`;
  if (!s.result) return "تماس اول و ثبت نتیجه";
  return "ثبت نتیجهٔ تماس بعدی";
}
function ccAlerts(l, s) {
  const out = [], p = demo.people.find(x => x.id === l.personId);
  if (staleHotLeads().some(x => x.l.id === l.id)) out.push(["لید داغ بیش از ۲۴ ساعت بی‌پیگیری", "danger"]);
  if (s.q.noshow) out.push(["عدم حضور در نوبت", "danger"]);
  if (s.open && new Date(s.open.dueAt) < new Date(Date.now() - 864e5)) out.push(["پیگیری بیش از یک روز عقب افتاده", "amber"]);
  if (!p?.phone) out.push(["شمارهٔ تماس ثبت نشده", "amber"]);
  if (s.planned) { const c = demo.state.cases.find(x => x.personId === l.personId && x.service === "surgery"); const open = c ? demo.mizitoChecklist(c.id).filter(i => i.index !== undefined && !i.done).length : 0; if (open) out.push([`${faDigits(open)} مدرک قبل عمل ناقص`, "amber"]); }
  return out;
}
ccRecord = (orig => function (l) {
  const record = orig.apply(this, arguments), head = record.querySelector(".cc-record-head"); if (!head) return record;
  const s = ccState(l), strip = el("div", undefined, "cc-head-strip");
  const nx = el("p", undefined, "cc-next"); nx.append(el("b", "قدم بعد: "), el("span", ccNextStep(l, s))); strip.append(nx);
  const al = ccAlerts(l, s); if (al.length) { const ul = el("ul", undefined, "cc-alerts"); ul.setAttribute("aria-label", "هشدارها"); for (const [t, tone] of al) ul.append(el("li", t, `tone-${tone}`)); strip.append(ul); }
  head.append(strip); head.classList.add("is-sticky");
  return record;
})(ccRecord);

// فیلترها برای هر کاربر می‌مانند (فقط در اجرای واقعی؛ دمو هر بار تازه است). تاریخ دلخواه ذخیره نمی‌شود، فقط بازهٔ آماده.
const filterKey = () => `filters:${session.user?.username || internal.me}`;
const filtersLive = () => !session.demo && !!session.user;
function readFilters() { try { return JSON.parse(localStorage.getItem(filterKey()) || "{}"); } catch { return {}; } }
function saveFilter(name, st, keys) {
  if (!filtersLive()) return; const all = readFilters(), o = {};
  for (const k of keys) if (st[k] !== undefined) o[k] = st[k];
  if (o.preset === "custom") delete o.preset;
  all[name] = o; try { localStorage.setItem(filterKey(), JSON.stringify(all)); } catch {}
}
function applyFilter(name, st) {
  const f = readFilters()[name]; if (!f) return false;
  Object.assign(st, f); if (f.preset) Object.assign(st, rangeFor(f.preset)); return true;
}
const filtersApplied = new Set();
const CC_KEYS = ["preset", "queue", "source", "warm"], LEADS_KEYS = ["preset", "queue", "owner", "source", "service", "warm"];
renderOperatorSheets = (orig => function () {
  const view = document.querySelector(".view.active")?.id?.replace("view-", "");
  if (filtersLive() && operatorViews[view] && !filtersApplied.has(view)) { filtersApplied.add(view); const st = ccView[view] ||= { preset: "all", from: "", to: "", queue: "today", source: "all", open: null }; if (applyFilter(view, st)) st.queuePicked = true; }
  const r = orig.apply(this, arguments);
  if (operatorViews[view] && ccView[view]) saveFilter(view, ccView[view], CC_KEYS);
  // اقدام سریع در ردیف: تماس و پرونده کنار نام
  const root = byId(`${view}-table`);
  for (const tr of root?.querySelectorAll("tr[data-lead-id]") || []) {
    const td = tr.querySelector("td"); if (!td || td.querySelector(".lq-quick-inline")) continue;
    const l = demo.state.leads.find(x => x.id === tr.dataset.leadId), p = l && demo.people.find(x => x.id === l.personId); if (!l) continue;
    const box = el("span", undefined, "lq-quick-inline");
    if (/[0-9۰-۹]{6,}/.test(p?.phone || "")) { const a = el("a", undefined, "lq-btn"); a.href = `tel:${p.phone}`; a.title = "تماس"; a.setAttribute("aria-label", `تماس با ${person(l.personId)}`); a.append(icon("phone-call")); a.addEventListener("click", e => e.stopPropagation()); box.append(a); }
    td.append(box);
  }
  return r;
})(renderOperatorSheets);
renderLeads = (orig => function () {
  if (filtersLive() && !filtersApplied.has("leads")) { filtersApplied.add("leads"); applyFilter("leads", leadsState); }
  const r = orig.apply(this, arguments); saveFilter("leads", leadsState, LEADS_KEYS); return r;
})(renderLeads);
byId("internal-me")?.addEventListener("change", () => filtersApplied.clear());

// شمار صف روی منو: کارهای «کارهای امروز من» روی همان گزینهٔ منو
function v5NavCounts() {
  if (typeof deskQueues !== "function" || !demo.state?.leads) return;
  const per = {}; for (const q of deskQueues()) if (q.n) per[q.view] = (per[q.view] || 0) + q.n;
  for (const b of document.querySelectorAll(".sidebar .nav-item[data-view], .sidebar .nav-quick-item[data-quick-view]")) {
    const v = b.dataset.view || b.dataset.quickView; if (v === "leads") continue;
    let badge = b.querySelector(":scope > .v5-badge"); const n = per[v] || 0;
    if (!n) { badge?.remove(); continue; }
    if (!badge) { badge = el("b", "", "v5-badge"); b.append(badge); }
    badge.textContent = faDigits(n > 99 ? "99+" : n); badge.title = `${faDigits(n)} کار باز`;
  }
}
let v5CountT = 0; const v5CountSoon = () => { clearTimeout(v5CountT); v5CountT = setTimeout(v5NavCounts, 120); };
document.addEventListener("clinic:view", v5CountSoon); byId("internal-me")?.addEventListener("change", v5CountSoon); document.addEventListener("DOMContentLoaded", v5CountSoon);

// ---------- بند ۶: پنجرهٔ تأیید پرتال، بازگرداندن، تاریخچهٔ تغییرات، هشدار ویرایش هم‌زمان، اعلان‌های دسترس‌پذیر ----------
// پنجرهٔ تأیید خود پرتال (به‌جای پنجرهٔ مرورگر). دکمهٔ پیش‌فرض «انصراف» است تا Enter تصادفی چیزی را پاک نکند.
function portalConfirm({ title, body = "", ok = "تأیید", danger = true }) {
  return new Promise(resolve => {
    const d = el("dialog", undefined, "pc-dialog"), h = el("h2", title), id = `pc-${Date.now()}`;
    h.id = id; d.setAttribute("aria-labelledby", id);
    const bar = el("div", undefined, "pc-actions"), no = el("button", "انصراف", "text-button"), yes = el("button", ok, danger ? "refresh-button pc-danger" : "refresh-button");
    no.type = yes.type = "button"; bar.append(yes, no); d.append(h); if (body) d.append(el("p", body)); d.append(bar);
    let done = false; const end = v => { if (done) return; done = true; d.close(); d.remove(); resolve(v); };
    yes.addEventListener("click", () => end(true)); no.addEventListener("click", () => end(false));
    d.addEventListener("cancel", e => { e.preventDefault(); end(false); });
    d.addEventListener("click", e => { if (e.target === d) end(false); });
    document.body.append(d); d.showModal(); no.focus();
  });
}
// بازگرداندن: پیش از اقدام از مجموعه‌های درگیر نسخه برمی‌دارد و تا ۸ ثانیه می‌شود همان‌ها را برگرداند (شیء‌ها در جای خود بازنویسی می‌شوند).
function undoSnapshot(colls) { return colls.map(k => [k, structuredClone(demo.state[k] || [])]); }
function undoRestore(snap) {
  for (const [k, items] of snap) {
    const cur = demo.state[k] ||= [], byKey = new Map(cur.filter(x => x?.id).map(x => [x.id, x]));
    const back = items.map(x => { const o = x?.id && byKey.get(x.id); if (!o) return x; for (const p of Object.keys(o)) delete o[p]; return Object.assign(o, x); });
    cur.splice(0, cur.length, ...back);
  }
  try { typeof renderAll === "function" && renderAll(); } catch {}
  const v = location.hash.slice(1); if (v) navigateToView(v);
  if (typeof storeSoon === "function") storeSoon();
}
async function askThen(opts, fn) {
  if (!(await portalConfirm(opts))) return;
  const snap = opts.undo ? undoSnapshot(opts.undo) : null;
  try { fn(); } catch (e) { v5Toast(e.message || "انجام نشد.", "circle-alert", "error"); return; }
  if (snap) v5Toast(opts.done || "انجام شد.", "circle-check", "status", { label: "بازگرداندن", run: () => { undoRestore(snap); v5Toast("بازگردانده شد.", "circle-check"); } });
}
// اعلان‌ها: خطا با role=alert (فوری خوانده می‌شود)، بقیه با role=status؛ اعلانِ دارای «بازگرداندن» کلیک‌پذیر است و ۸ ثانیه می‌ماند.
v5Toast = (orig => function (text, iconName = "circle-check", kind = "status", undo = null) {
  orig.call(this, text, iconName);
  const t = document.querySelector(".v5-toast"); if (!t) return;
  t.setAttribute("role", kind === "error" ? "alert" : "status"); t.setAttribute("aria-live", kind === "error" ? "assertive" : "polite");
  t.classList.toggle("is-error", kind === "error"); t.classList.toggle("has-undo", !!undo);
  if (undo) { const b = el("button", undo.label, "v5-toast-undo"); b.type = "button"; b.addEventListener("click", () => { clearTimeout(t._h); t.classList.remove("show"); undo.run(); }); t.append(b); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("show"), 8000); }
})(v5Toast);
message = (orig => function (id, text, error = false) {
  orig.apply(this, arguments); const n = byId(id);
  if (n && (n.getAttribute("role") || error)) { n.setAttribute("role", error ? "alert" : "status"); n.setAttribute("aria-live", error ? "assertive" : "polite"); }
})(message);
LUCIDE["circle-alert"] ||= '<circle cx="12" cy="12" r="10"/><line x1="12" x2="12" y1="8" y2="12"/><line x1="12" x2="12.01" y1="16" y2="16"/>';

// تاریخچهٔ تغییرات هر پرونده: هر ثبت از پروندهٔ کارشناس، نام فیلدهای عوض‌شده و ثبت‌کننده را در سابقهٔ همان لید می‌گذارد.
function whoAmI() { return session.user?.name || (typeof myName === "function" && myName()) || internal.me || "کاربر"; }
saveOperatorRow = (orig => function (lead, values) {
  let before = {}; try { before = sheetValues(lead); } catch {}
  const r = orig.apply(this, arguments);
  const changed = Object.keys(values || {}).filter(k => String(values[k] ?? "").trim() !== String(before[k] ?? "").trim());
  if (changed.length && Array.isArray(lead.history)) {
    const names = changed.slice(0, 4).join("، ") + (changed.length > 4 ? ` و ${faDigits(changed.length - 4)} مورد دیگر` : "");
    lead.history.push({ at: new Date(demo.now()).toISOString(), text: `ویرایش پرونده: ${names}`, by: whoAmI() });
  }
  return r;
})(saveOperatorRow);
ccRecord = (orig => function (l) {
  const record = orig.apply(this, arguments), more = record.querySelector("details.cc-more");
  const items = (l.history || []).slice(-12);
  if (more && items.length) {
    const fs = el("fieldset", undefined, "bt-section cc-changes"); fs.append(el("legend", "تاریخچهٔ تغییرات"), el("small", "آخرین ثبت‌ها و ویرایش‌های همین پرونده؛ تازه‌ترین بالا."));
    const list = renderHistory(items.map(h => ({ at: h.at, text: h.by ? `${h.text} · ${h.by}` : h.text }))); fs.append(list); more.append(fs);
  }
  // هشدار ویرایش هم‌زمان: اگر همکار در ده دقیقهٔ اخیر همین پرونده را عوض کرده
  const hit = [touchedBy.get(l.id), touchedBy.get(l.personId)].filter(Boolean).sort((a, b) => b.at - a.at)[0];
  if (hit && Date.now() - hit.at < 10 * 60e3) record.querySelector(".cc-head-strip")?.prepend(coEditNote(hit));
  return record;
})(ccRecord);

// هشدار ویرایش هم‌زمان: تغییرهای دریافتی از همکاران (فقط در اجرای واقعی) علامت می‌خورند؛ ادغام فیلدبه‌فیلد را خود همگام‌سازی انجام می‌دهد.
const touchedBy = new Map();
function coEditNote(hit) {
  const p = el("p", `${hit.u} همین پرونده را ساعت ${new Date(hit.at).toLocaleTimeString("fa-IR", { hour: "2-digit", minute: "2-digit" })} تغییر داد؛ تغییرها ادغام شد. پیش از ثبت، فیلدها را دوباره ببینید.`, "cc-coedit");
  p.setAttribute("role", "alert"); return p;
}
if (typeof storeApply === "function") storeApply = (orig => function (ch) {
  const r = orig.apply(this, arguments);
  try {
    if (r && ch?.u && storeState?.ready && !session.demo && ch.u !== session.user?.username) {
      const hit = { u: ch.u, at: Date.now() }; touchedBy.set(ch.id, hit); if (ch.d?.leadId) touchedBy.set(ch.d.leadId, hit); if (ch.d?.personId) touchedBy.set(ch.d.personId, hit);
      const open = document.querySelector(".view.active .cc-record[data-lead-id]");
      if (open && [open.dataset.leadId, open.dataset.personId].some(x => x && touchedBy.get(x) === hit) && !open.querySelector(".cc-coedit")) open.querySelector(".cc-head-strip")?.prepend(coEditNote(hit));
    }
  } catch {}
  return r;
})(storeApply);

// ---------- بند ۸: موبایل — جدول‌های فهرستی همه‌جا کارت می‌شوند؛ جدول گزارش عددی و تقویم اسکرول افقی می‌ماند ----------
const MOBILE = matchMedia("(max-width: 700px)"), NUMERIC = /^[-−]?[\d۰-۹][\d۰-۹٬,.\/٪%\s]*(ریال|تومان)?$/;
function mCardsWide() {
  if (!MOBILE.matches) return; const root = document.querySelector(".view.active"); if (!root) return;
  for (const t of root.querySelectorAll("table:not([data-carded])")) {
    t.dataset.carded = "1";
    if (t.closest(".m-keep-scroll, .booking-calendar, .sched-grid, #view-integrationmap") || t.querySelector("table")) continue;
    const heads = [...(t.tHead?.rows[0]?.cells || [])].map(th => th.textContent.trim()); if (heads.length < 3 || heads.length > 9) continue;
    const cells = [...t.tBodies[0]?.rows || []].slice(0, 10).flatMap(r => [...r.cells].slice(1)).map(td => td.textContent.trim()).filter(Boolean);
    if (cells.length && cells.filter(x => NUMERIC.test(x)).length / cells.length >= 0.5) continue; // گزارش عددی: مقایسهٔ ستونی لازم است
    t.classList.add("m-cards");
    for (const tr of t.tBodies[0]?.rows || []) { let i = 0; for (const td of tr.cells) { if (!td.dataset.label && heads[i]) td.dataset.label = heads[i]; i += td.colSpan || 1; } }
  }
}
let mCardsQ = 0; const mCardsSoon = () => { if (mCardsQ) return; mCardsQ = requestAnimationFrame(() => { mCardsQ = 0; mCardsWide(); }); };
document.addEventListener("clinic:view", mCardsSoon);
new MutationObserver(mCardsSoon).observe(document.querySelector(".main-content") || document.body, { childList: true, subtree: true });

// بند ۷: اسکلت بارگذاری فقط وقتی آماده‌شدن نشست بیش از ۴۰۰ میلی‌ثانیه طول بکشد (بارگذاری سریع بی‌چشمک می‌ماند).
setTimeout(() => { if (document.body.classList.contains("session-pending")) document.body.classList.add("boot-wait"); }, 400);

// ---------- ظاهر لیدها برای همهٔ بخش‌ها: صف کپسولی با شمار، نوار فیلتر یکسان، آواتار و تماس سریع در ردیف ----------
// لایهٔ مشترک روی صفحهٔ فعال؛ منطق هر صفحه دست نمی‌خورد: کپسول فقط مقدار همان فهرست کشویی را عوض و رویداد change را صدا می‌زند.
const LQ_SKIP = new Set(["leads", "ccsalmani", "ccmohseni", "ccampoule", "supportvisits", "integrationmap"]);
function lqUnify() {
  const root = document.querySelector(".view.active"), view = root?.id.slice(5); if (!root || LQ_SKIP.has(view)) return;
  // ۱) فیلتر صف/وضعیت: اولین فهرست کشویی غیرتاریخی با ۲ تا ۸ گزینه → کپسول‌ها
  for (const bar of root.querySelectorAll(".list-filters")) {
    bar.classList.add("lq-filters-auto");
    const sel = [...bar.querySelectorAll("select")].find(s => !s.closest(".range-control") && s.options.length >= 2 && s.options.length <= 8 && !s.multiple);
    const prev = bar.previousElementSibling?.classList.contains("lq-auto") ? bar.previousElementSibling : null;
    if (!sel) { prev?.remove(); continue; }
    const sig = sel.value + "|" + [...sel.options].map(o => o.value + o.textContent).join("|"); if (prev?.dataset.sig === sig) continue;
    const strip = el("div", undefined, "lq-row lq-auto"); strip.dataset.sig = sig; strip.setAttribute("role", "tablist");
    const label = sel.closest("label"); strip.setAttribute("aria-label", label?.firstChild?.textContent?.trim() || "صف");
    for (const o of sel.options) {
      const m = /^(.*?)\s*\(([\d۰-۹٬,]+)\)$/.exec(o.textContent.trim()), on = sel.value === o.value;
      const b = action("", () => { if (sel.value === o.value) return; sel.value = o.value; sel.dispatchEvent(new Event("change", { bubbles: true })); }, `lq${on ? " active" : ""}${m && /^[۰0]$/.test(m[2]) ? " zero" : ""}`);
      b.setAttribute("role", "tab"); b.setAttribute("aria-selected", String(on)); b.append(el("span", m ? m[1] : o.textContent.trim())); if (m) b.append(el("b", faDigits(m[2])));
      strip.append(b);
    }
    label?.classList.add("lq-src-select");
    if (prev) prev.replaceWith(strip); else bar.before(strip);
  }
  // ۲) ردیف‌ها: آواتار حرف اول کنار نام و تماس سریع (اگر شمارهٔ بیمار معلوم است)
  for (const tr of root.querySelectorAll(".list-table table tbody tr:not([data-lq])")) {
    tr.dataset.lq = "1"; const btn = tr.cells[0]?.querySelector("button.row-open"); if (!btn) continue;
    const td = tr.cells[0]; td.classList.add("lq-who");
    const nm = btn.textContent.trim(); const av = el("span", nm.slice(0, 1) || "؟", "lq-av"); av.setAttribute("aria-hidden", "true"); btn.before(av);
    const pid = tr.dataset.personId || (tr.dataset.leadId && demo.state.leads.find(l => l.id === tr.dataset.leadId)?.personId) || (tr.dataset.caseId && demo.state.cases.find(c => c.id === tr.dataset.caseId)?.personId);
    const p = pid && demo.people.find(x => x.id === pid);
    if (/[0-9۰-۹]{6,}/.test(p?.phone || "") && !td.querySelector(".lq-quick-inline")) { const box = el("span", undefined, "lq-quick-inline"), a = el("a", undefined, "lq-btn"); a.href = `tel:${p.phone}`; a.title = "تماس"; a.setAttribute("aria-label", `تماس با ${nm}`); a.append(icon("phone-call")); a.addEventListener("click", e => e.stopPropagation()); box.append(a); td.append(box); }
  }
}
let lqQ = 0; const lqSoon = () => { if (lqQ) return; lqQ = requestAnimationFrame(() => { lqQ = 0; try { lqUnify(); } catch {} }); };
document.addEventListener("clinic:view", lqSoon);
new MutationObserver(lqSoon).observe(document.querySelector(".main-content") || document.body, { childList: true, subtree: true });
