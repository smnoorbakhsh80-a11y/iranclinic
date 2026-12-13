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
  ["*", ["overview", "mgmtreport", "saleswork", "appointments", "fin-reports", "patientfiles"]],
  ["sales", ["saleswork", "ccsalmani", "surgeryleads", "consults", "appointments"]],
  ["booking", ["appointments", "clinicday", "schedule"]],
  ["reception", ["reception", "admitted", "patientfiles", "preopcheck"]],
  ["fin-reception", ["billing", "patientaccount"]], ["finance-p", ["billing", "patientfinance", "surgerycontrol"]],
  ["surgery", ["hospital", "preopcheck", "doctor", "surgerycontrol"]], ["doctor", ["doctor", "hospital", "consults"]],
  ["support", ["postop", "supportvisits", "nutrition", "appointments"]], ["ampoule", ["ampoulefile", "ccampoule"]],
  ["beauty", ["beautycalls", "beautyconsult", "beautysales", "beautyrepeat"]],
  ["fin", ["fin-receipts", "fin-vouchers", "fin-review", "fin-reports"]], ["club", ["club", "sms"]], ["marketing", ["contentsheet", "adsmanual"]],
];
function quickViewsFor(me = internal.me) {
  const perms = permsFor(me), out = [];
  for (const [p, views] of QUICK_BY_PERM) {
    if (p === "*" ? !perms.includes("*") : (perms.includes("*") || !perms.includes(p))) continue;
    for (const v of views) if (!out.includes(v) && canView(v) && document.querySelector(`.nav-subitem[data-view="${v}"]`)) out.push(v);
  }
  return out.slice(0, 6);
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
