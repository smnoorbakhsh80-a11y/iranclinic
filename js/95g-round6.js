"use strict";
// دور ۶ (درخواست مدیر ۱۴۰۵/۰۹/۲۶): نوبت‌دهی و روز مطب یک صفحه با تقویم ماه، زیبایی به تفکیک خدمت،
// منوی تازه (پزشکان زیر پذیرش، «جراحی و اتاق عمل»)، پزشک در جدول نوبت‌دهی اختیاری و همهٔ خدمات بخش پیش‌فرض.

// ── ۱ و ۴. یک صفحه: تقویم ماه ← روز ← فهرست همان روز با حضور، عدم حضور، کنسلی و تغییر زمان ──
const r6 = { month: null, line: "all" };
const R6_LINES = [["surgery", "ویزیت جراحی"], ["postop", "ویزیت بعد عمل"], ["ampoule", "آمپول"], ["beauty", "زیبایی"], ["nutrition", "تغذیه"], ["therapeutic", "درمانی"], ["other", "سایر"]];
// ۳. تغذیهٔ قبل و بعد عمل جزو همان ویزیت جراحی یا بعد عمل است؛ خط «تغذیه» فقط رژیم اختصاصی.
function r6LineOf(a) {
  const cat = appointmentCategory(a), text = `${a.department || ""} ${a.serviceName || ""} ${(a.requestedServices || []).join(" ")}`;
  if (cat === "nutrition") return /بعد/.test(text) ? "postop" : /قبل/.test(text) ? "surgery" : "nutrition";
  return ({ obesity: "surgery", therapeutic: "therapeutic", ampoule: "ampoule", postop: "postop", supportvisit: "postop", beauty: "beauty" })[cat] || "other";
}
const r6Day = () => byId("demo-clinic-day")?.value || todayISO;
function r6Pick(day) { byId("demo-clinic-day").value = day; r6.month = jalaliMonthStart(day); renderClinicDay(); }
function r6Host() {
  const view = byId("view-appointments"); if (!view) return null;
  let host = byId("r6-dayhost"); if (host) return host;
  host = el("section", undefined, "r6-dayhost"); host.id = "r6-dayhost";
  const cal = el("div", undefined, "panel r6-cal"); cal.id = "r6-cal";
  const side = el("div", undefined, "r6-daylist");
  side.append(...["clinicday-filters", "clinicday-status", "demo-clinic-day-list"].map(byId).filter(Boolean));
  host.append(cal, side);
  (byId("demo-appointment-metrics") || view.querySelector(".section-heading")).before(host);
  return host;
}
function r6Calendar() {
  const box = byId("r6-cal"); if (!box) return;
  const day = r6Day(); r6.month ||= jalaliMonthStart(day);
  const days = jalaliMonthDays(r6.month), counts = new Map(), closed = new Set(demo.state.bookingSchedule?.closed || []);
  for (const a of demo.state.appointments) if (a.status !== "cancelled" && a.date >= days[0] && a.date <= days.at(-1)) counts.set(a.date, (counts.get(a.date) || 0) + 1);
  box.replaceChildren(monthNav(r6, r6Calendar), monthGrid(r6.month, d => {
    const n = counts.get(d) || 0, c = action("", () => r6Pick(d), `mcal-day${d === todayISO ? " today" : ""}${d === day ? " picked" : ""}${closed.has(d) ? " closed" : ""}${n ? " has" : ""}`);
    c.dataset.day = d; c.setAttribute("aria-pressed", String(d === day));
    c.append(el("b", faDigits(Number(sheetDate(d).slice(8))), "mcal-num"));
    if (n) c.append(el("span", faDigits(n), "r6-n"));
    c.setAttribute("aria-label", `${dayLabel(d)} · ${n ? `${faDigits(n)} نوبت` : closed.has(d) ? "تعطیل" : "بدون نوبت"}`);
    return c;
  }));
}
renderClinicDay = (orig => function () {
  orig(); r6Host();
  const day = r6Day(), root = byId("demo-clinic-day-list"), apps = new Map(demo.state.appointments.map(a => [a.id, a]));
  const cards = [...root.querySelectorAll(".clinic-time-card")];
  for (const card of cards) {
    const a = apps.get(card.dataset.appointmentId); if (!a) continue;
    card.dataset.group = r6LineOf(a);
    const row = card.querySelector(".clinic-row");
    if (a.status === "booked") row?.append(action("تغییر زمان", () => edit(a), "text-button"));
    if (a.caseId) row?.append(action("پرونده", () => openCase(a.caseId), "text-button"));
  }
  root.replaceChildren();
  const counts = {};
  for (const [g, title] of R6_LINES) {
    const mine = cards.filter(c => c.dataset.group === g); counts[g] = mine.length; if (!mine.length) continue;
    const sec = el("section", undefined, `clinic-group clinic-group-${g}`); sec.dataset.line = g;
    sec.append(el("h3", `${title} (${faDigits(mine.length)})`, "clinic-group-title"));
    // ۲. زیبایی به تفکیک خدمت
    if (g === "beauty") {
      const by = new Map(); for (const c of mine) { const a = apps.get(c.dataset.appointmentId), s = a?.requestedServices?.[0] || a?.serviceName || "خدمت ثبت نشده"; if (!by.has(s)) by.set(s, []); by.get(s).push(c); }
      for (const [s, list] of [...by].sort((x, y) => y[1].length - x[1].length)) { const sub = el("div", undefined, "r6-svc"); sub.append(el("h4", `${s} (${faDigits(list.length)})`), ...list); sec.append(sub); }
    } else sec.append(...mine);
    root.append(sec);
  }
  if (r6.line !== "all" && !counts[r6.line]) r6.line = "all";
  for (const sec of root.querySelectorAll(":scope > section")) sec.hidden = r6.line !== "all" && sec.dataset.line !== r6.line;
  if (!cards.length) root.append(el("p", "برای این روز نوبتی ثبت نشده است.", "panel demo-empty"));
  // نوار بالا: تاریخ (تایپ یا تقویم) و خط‌ها
  const bar = byId("clinicday-filters"), lines = el("div", undefined, "seg appt-linebar"); lines.setAttribute("role", "tablist"); lines.setAttribute("aria-label", "خط نوبت");
  const chip = (id, t, n) => { const b = el("button", undefined, `appt-chip appt-chip-${id}${r6.line === id ? " on" : ""}`); b.type = "button"; b.setAttribute("role", "tab"); b.setAttribute("aria-selected", String(r6.line === id)); b.append(el("span", t), el("em", faDigits(n))); b.addEventListener("click", () => { r6.line = id; renderClinicDay(); }); return b; };
  lines.append(chip("all", "همه", cards.length), ...R6_LINES.filter(([g]) => counts[g]).map(([g, t]) => chip(g, t, counts[g])));
  bar.replaceChildren(el("h3", dayLabel(day), "r6-dayhead"), dayControl("تاریخ", day, r6Pick), lines);
  r6Calendar();
})(renderClinicDay);
// «روز مطب» دیگر صفحهٔ جدا نیست
navigateToView = (orig => function (name, ...rest) { return orig.call(this, name === "clinicday" ? "appointments" : name, ...rest); })(navigateToView);
document.addEventListener("clinic:view", e => { if (e.detail === "clinicday") setTimeout(() => navigateToView("appointments"), 0); else if (e.detail === "appointments") renderClinicDay(); });
if (byId("view-clinicday")?.classList.contains("active") || location.hash === "#clinicday") setTimeout(() => navigateToView("appointments"), 0);
if (typeof demo === "object") try { renderClinicDay(); } catch (e) { console.warn(e); }

// ── ۶ و ۹. محصولات از نوبت‌دهی بیرون؛ پزشک اختیاری؛ با انتخاب بخش همهٔ خدمات تیک می‌خورند ──
const r6NotBookable = name => /محصول|کالا/.test(name || "");
function r6DropProducts(select) { for (const o of [...(select?.options || [])]) if (r6NotBookable(o.value || o.textContent)) o.remove(); }
renderBooking = (orig => function (...a) { r6DropProducts(byId("demo-department")); r6DropProducts(byId("booking-department-filter")); return orig.apply(this, a); })(renderBooking);
renderSchedule = (orig => function (...a) {
  orig.apply(this, a);
  const root = byId("schedule-root"), form = root && [...root.querySelectorAll("form")].find(f => f.querySelector("legend")?.textContent.match(/ردیف/)); if (!form) return;
  const lab = t => [...form.querySelectorAll(".bt-field")].find(l => l.querySelector("span")?.textContent === t);
  const dep = lab("بخش")?.querySelector("select"), doc = lab("پزشک")?.querySelector("select"); r6DropProducts(dep);
  if (doc && ![...doc.options].some(o => o.value === "")) { const o = el("option", "همهٔ پزشکان (مهم نیست)"); o.value = ""; doc.prepend(o); if (!schedState.edit) doc.value = ""; }
  const svc = lab("خدمات این ردیف (اختیاری)"); if (svc) svc.querySelector("span").textContent = "خدمات این ردیف";
  const all = () => { for (const i of svc?.querySelectorAll("input[type=checkbox]") || []) i.checked = true; };
  if (dep) { dep.addEventListener("change", () => setTimeout(all, 0)); if (!schedState.edit) all(); }
})(renderSchedule);

// ── ۸. ساعت نوبت زیبایی از همان جدول نوبت‌دهی (نه ساعت‌های پیش‌فرض) ──
if (typeof callForm === "function") callForm = (orig => function (pid) {
  const f = orig(pid), lab = t => [...f.querySelectorAll(".bt-field")].find(l => l.firstElementChild?.textContent.trim() === t);
  const time = lab("ساعت نوبت")?.querySelector("select"), date = lab("تاریخ رزرو خدمات")?.querySelector("input"); if (!time || !date) return f;
  const fill = () => { let d = ""; try { d = date.value.trim() ? parseSheetDate(date.value) : ""; } catch {} if (!d) return;
    const free = demo.slots(d, "beauty", pid || "", null, { department: "زیبایی" }), cur = time.value;
    options(time, free.length ? free.map(x => ({ id: x, name: faDigits(x) })) : [{ id: "", name: "این روز در جدول نوبت‌دهی ساعتی ندارد" }], free.includes(cur) ? cur : free[0] || "");
    time.dispatchEvent(new Event("change")); };
  date.addEventListener("change", fill); date.addEventListener("input", fill); fill();
  return f;
})(callForm);

// ── ۱۵، ۱۶، ۱۸، ۲۰. منو: پزشکان زیر «نوبت و پذیرش»؛ ثبت پذیرش فقط از نوبت یا «پذیرش تازه»؛ مدارک سایت بیرون؛
// «جراحی و اتاق عمل» = اتاق قوتی، مدارک و مالی قبل عمل، روز جراحی و کنترل اقلام ──
{
  const at = id => HUBS.findIndex(h => h.id === id), rec = HUBS[at("reception")], op = HUBS[at("operation")];
  Object.assign(rec, hubG([["نوبت و پذیرش", ["appointments", "admitted", "patientfiles", "schedule"]], ["پزشکان", ["doctors"]], ["صندوق", ["billing", "patientaccount"]]]), { hidden: ["clinicday", "reception", "intake"] });
  Object.assign(op, { t: "جراحی و اتاق عمل", ic: "calendar-days" }, hubG([["اتاق قوتی", ["hospital"]], ["پیش از عمل", ["preopcheck", "patientfinance"]], ["روز جراحی", ["doctor", "surgerycontrol"]]]));
  const pi = at("patients"); if (pi >= 0) HUBS.splice(pi, 1);
  HUBS.splice(at("operation"), 1); HUBS.splice(at("reception") + 1, 0, op);
  TAB_LABEL.doctors = "پزشکان"; TAB_LABEL.patientfinance = "مالی عمل"; TAB_LABEL.preopcheck = "مدارک قبل عمل";
  if (typeof renderProtoNav === "function" && document.querySelector("#p-nav [data-hub]")) renderProtoNav();
}

// ── ۵. ثبت‌کننده همه‌جا = کاربر واردشده (خودکار و قفل) ──
function r6Registrar(root = document.querySelector(".view.active")) {
  if (!root) return; const me = whoAmI();
  for (const l of root.querySelectorAll("label")) {
    const t = (l.querySelector("span")?.textContent || l.firstChild?.textContent || "").trim(); if (!/^(نام )?(پزشک \/ )?ثبت[‌ ]?کننده/.test(t)) continue;
    const f = l.querySelector("input:not([type=checkbox]), select"); if (!f || f.id === "booking-registrar" || f.dataset.r6me) continue;
    if (/پزشک/.test(t) && f.value) continue;
    if (f.tagName === "SELECT") { if (![...f.options].some(o => o.value === me)) { const o = el("option", me); o.value = me; f.append(o); } }
    if (!session?.user && f.value) continue;
    f.value = me; f.dataset.r6me = "1"; if (f.tagName === "INPUT") f.readOnly = true; else f.disabled = true;
    f.title = "ثبت‌کننده خودکار کاربر واردشده است.";
  }
}
document.addEventListener("clinic:view", () => setTimeout(r6Registrar, 0));
document.addEventListener("click", () => setTimeout(r6Registrar, 30), true);

// ── ۱۰ تا ۱۴. پذیرش: منبع لید قفل و نحوهٔ آشنایی قابل ویرایش؛ تاریخ پذیرش خودکار؛ معرف و استان با پیشنهاد؛
// مرحلهٔ مراجعه از پرونده؛ خدمات گرفته‌شده با تیک (نام خدمت از همان‌ها) ──
const IRAN_PROVINCES = ["تهران", "البرز", "اصفهان", "فارس", "خراسان رضوی", "آذربایجان شرقی", "آذربایجان غربی", "اردبیل", "ایلام", "بوشهر", "چهارمحال و بختیاری", "خراسان جنوبی", "خراسان شمالی", "خوزستان", "زنجان", "سمنان", "سیستان و بلوچستان", "قزوین", "قم", "کردستان", "کرمان", "کرمانشاه", "کهگیلویه و بویراحمد", "گلستان", "گیلان", "لرستان", "مازندران", "مرکزی", "هرمزگان", "همدان", "یزد"];
{
  const lab = id => rf(id)?.closest("label, .bt-field");
  if (lab("date")) lab("date").hidden = true; // ۱۱
  // ۱۲. معرف بیمار: همان کادر، با پیشنهاد از بیماران پرونده‌دار
  const refBox = byId("demo-reception-referrer-text");
  if (refBox && rf("referee")) { rf("referee").replaceWith(refBox); refBox.placeholder = "نام را بنویسید؛ بیماران پرونده‌دار پیشنهاد می‌شوند"; const old = lab("referrer"); if (old) old.hidden = true; }
  // استان: کادر نوشتنی با پیشنهاد، مثل شهر و منطقه
  const prov = rf("province");
  if (prov && prov.tagName === "SELECT") { const box = el("input"), list = el("datalist"); box.id = prov.id; box.maxLength = 40; box.autocomplete = "off"; box.placeholder = "مثلاً تهران"; list.id = "r6-provinces"; box.setAttribute("list", list.id); for (const p of IRAN_PROVINCES) { const o = el("option"); o.value = p; list.append(o); } prov.replaceWith(box, list); }
  // ۱۰. منبع لید (قفل) کنار نحوهٔ آشنایی (قابل ویرایش)
  const src = rf("source"), srcLab = lab("source");
  if (src && srcLab) { src.readOnly = false; srcLab.querySelector("span").textContent = "نحوهٔ آشنایی"; srcLab.querySelector(".fd-src-hint")?.remove(); src.placeholder = "مثلاً اینستاگرام، معرفی دوستان";
    const ls = el("input"), l2 = el("label", undefined, "bt-field"); ls.id = "demo-reception-lead-source"; ls.readOnly = true; ls.title = "از کال‌سنتر، سایت یا اینستاگرام؛ در پذیرش تغییر نمی‌کند."; l2.append(el("span", "منبع لید"), ls); srcLab.before(l2); }
  // ۱۳. مرحلهٔ مراجعه خودکار
  if (rf("visit")) { rf("visit").disabled = true; rf("visit").title = "از پروندهٔ بیمار خوانده می‌شود؛ بدون پرونده یعنی اولین مراجعه."; }
  // ۱۴. خدمات گرفته‌شده: با انتخاب بخش، فهرست تیک‌دار؛ نام خدمت = اولین تیک
  const svcLab = lab("service"), moreLab = lab("services");
  if (svcLab) { const grid = el("div", undefined, "check-grid r6-svcs"), wrap = el("div", undefined, "bt-field bt-wide r6-svcs-field"); grid.id = "r6-reception-services"; wrap.append(el("span", "خدمات گرفته‌شده"), grid); svcLab.before(wrap); svcLab.hidden = true; }
}
function r6ReceptionServices() {
  const grid = byId("r6-reception-services"); if (!grid) return;
  const main = rf("service"), more = rf("services"), chosen = new Set([main.value, ...[...more.selectedOptions].map(o => o.value)].filter(Boolean));
  if (more.closest("label")) more.closest("label").hidden = true;
  grid.replaceChildren(...[...main.options].filter(o => o.value).map(o => { const l = el("label"), c = el("input"); c.type = "checkbox"; c.value = o.value; c.checked = chosen.has(o.value); c.addEventListener("change", () => {
    const on = [...grid.querySelectorAll("input:checked")].map(i => i.value); if (!on.length) { c.checked = true; return; }
    if (main.value !== on[0]) { main.value = on[0]; main.dispatchEvent(new Event("change", { bubbles: true })); }
    for (const op of more.options) op.selected = on.slice(1).includes(op.value); more.dispatchEvent(new Event("change", { bubbles: true })); }); l.append(c, document.createTextNode(o.value)); return l; }));
  if (!grid.children.length) grid.append(el("small", "برای این بخش خدمتی تعریف نشده است.", "muted"));
}
syncReceptionServices = (orig => function (...a) { const r = orig.apply(this, a); r6ReceptionServices(); return r; })(syncReceptionServices);
receptionDefaults = (orig => function (...args) {
  const r = orig.apply(this, args);
  try {
    const a = demo.state.appointments.find(x => x.id === rf("appointment").value), c = a && demo.state.cases.find(x => x.id === a.caseId);
    const lead = a && (demo.state.leads.find(l => l.id === a.leadId) || demo.state.leads.find(l => l.personId === a.personId && l.service === a.service));
    const ls = byId("demo-reception-lead-source"); if (ls) ls.value = lead?.source || a?.source || "ثبت نشده";
    rf("source").value = c?.emr?.identity?.howFound || lead?.intake?.["نحوه آشنایی"] || lead?.sheetData?.["نحوه آشنایی"] || "";
    if (rf("province").value === "ثبت نشده") rf("province").value = c?.emr?.identity?.province || "";
    // بدون پذیرش یا عمل قبلی = اولین مراجعه
    const pid = a?.personId, had = pid && (demo.state.receptions.some(x => x.appointmentId !== a.id && demo.state.cases.find(k => k.id === x.caseId)?.personId === pid) || demo.state.surgeries.some(s => s.status === "completed" && demo.state.cases.find(k => k.id === s.caseId)?.personId === pid));
    const opts = [...rf("visit").options].map(o => o.value), pick = opts.find(v => had ? /پیگیری|مجدد|بعدی/.test(v) : /اول|نخست|جدید/.test(v)); if (pick) rf("visit").value = pick;
    r6ReceptionServices();
  } catch (e) { console.warn(e); }
  return r;
})(receptionDefaults);
collectReceptionProfile = (orig => function () { const p = orig(); p.howFound = rf("source").value.trim().slice(0, 60); return p; })(collectReceptionProfile);

// ── ۱۷. پروندهٔ بیماری که فقط آمپول دارد: فقط بخش‌های آمپول (بدون زیبایی، پشتیبانی جراحی و عمل) ──
const r6AmpouleOnly = c => { const cs = demo.state.cases.filter(x => x.personId === c.personId && x.status !== "cancelled"); return cs.length > 0 && cs.every(x => x.service === "ampoule"); };
buildPatientOverview = (orig => function (c) {
  const only = c && r6AmpouleOnly(c);
  if (only && ["club", "support"].includes(patientOverviewTab)) patientOverviewTab = "roadmap";
  const root = orig(c); if (!only) return root;
  root.classList.add("r6-ampoule-file");
  for (const b of root.querySelectorAll(".bt-tab")) { if (/باشگاه|پشتیبانی/.test(b.textContent)) b.remove(); }
  for (const s of root.querySelectorAll(".roadmap-block")) { const t = s.querySelector("h3")?.textContent || ""; if (/^۶\.|^۷\.|زیبایی/.test(t) || (/^۴\./.test(t) && !s.querySelector("dd"))) s.remove(); }
  return root;
})(buildPatientOverview);

// ── ۱۹. ثبت لید آمپول از همان بخش آمپول ──
pageCtaFor = (orig => function (view) {
  if (view === "ampoulefile") return { t: "لید آمپول تازه", ic: "user-plus", ok: () => typeof canView !== "function" || canView("ccampoule"), go: () => { (ccView.ccampoule ||= { preset: "all", from: "", to: "", queue: "all", source: "all", open: null }).mode = "new"; ccView.ccampoule.open = null; navigateToView("ccampoule"); } };
  return orig(view);
})(pageCtaFor);

// ── پشتیبانی ۲: موعد ویزیت بعد عمل در بازهٔ دوهفته‌ای («هفتهٔ اول و دوم آذر») ──
function r6Window(iso) {
  if (!iso) return "—"; const d = Number(sheetDate(iso).slice(8)), m = jalaliMonthName(iso).replace(/[۰-۹0-9]{4}/, "").trim();
  return `${d <= 14 ? "هفتهٔ اول و دوم" : "هفتهٔ سوم و چهارم"} ${m}`;
}
// ── پشتیبانی ۱ و ۳: ثبت تماس از پرونده بیرون (در «تماس‌های روزانه» بالای ارجاعی‌ها)؛ ستون «نحوهٔ حضور» حذف؛ موعد دوهفته‌ای ──
if (typeof svRecord === "function") svRecord = (orig => function (c) {
  const rec = orig(c);
  try {
    for (const f of rec.querySelectorAll(":scope > fieldset.bt-section, :scope > details")) { const t = f.querySelector(":scope > legend, :scope > summary")?.textContent || ""; if (/^ثبت تماس/.test(t.trim())) { f.hidden = true; f.classList.add("r6-moved-call"); } }
    for (const table of rec.querySelectorAll("table")) {
      const hs = [...table.querySelectorAll("thead th, tr:first-child th")], how = hs.findIndex(h => h.textContent === "نحوهٔ حضور"), due = hs.findIndex(h => h.textContent === "موعد"); if (how < 0 && due < 0) continue;
      const fus = svFollowups(c.id);
      [...table.querySelectorAll("tbody tr")].forEach((tr, i) => { const tds = tr.children; if (due >= 0 && tds[due] && fus[i]) tds[due].textContent = r6Window(fus[i].dueDate); if (how >= 0) tds[how]?.remove(); });
      if (how >= 0) hs[how].remove(); if (due >= 0) hs[due].textContent = "بازهٔ ویزیت";
    }
    const go = action("ثبت تماس در «تماس‌های روزانه»", () => { navigateToView("postop"); }, "text-button r6-call-link"); rec.querySelector(".sv-steps")?.after(go);
  } catch (e) { console.warn(e); }
  return rec;
})(svRecord);
function r6PostopLayout() {
  const view = byId("view-postop"), form = byId("demo-support-form"); if (!view || !form) return;
  const ref = [...view.querySelectorAll("h2, h3")].find(h => h.textContent.includes("ارجاعی‌ها به پشتیبانی"))?.closest(".panel, section, article");
  if (ref && ref.previousElementSibling !== form && !form.contains(ref)) ref.before(form);
}
document.addEventListener("clinic:view", e => { if (e.detail === "postop") { setTimeout(r6PostopLayout, 0); setTimeout(r6PostopLayout, 120); } });
if (byId("view-postop")?.classList.contains("active")) { setTimeout(r6PostopLayout, 0); setTimeout(r6PostopLayout, 300); }
// ── پشتیبانی ۴: برای بیمار عمل‌شده، نوار مراحل پرونده = عمل و ویزیت‌های بعد عمل ──
caseSteps = (orig => function (c) {
  const done = demo.state.surgeries.filter(s => s.caseId === c.id && s.status === "completed").at(-1); if (!done) return orig(c);
  const fus = demo.state.followups.filter(f => f.caseId === c.id).sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)));
  const now = fus.findIndex(f => f.status !== "done");
  return [{ t: "عمل", d: String(done.actualDate || done.date).slice(0, 10), state: "done" }, ...fus.map((f, i) => ({ t: f.label.replace(/^ویزیت /, ""), d: String(f.doneAt || f.dueDate || "").slice(0, 10), state: f.status === "done" ? "done" : i === now ? "now" : "" }))];
})(caseSteps);

// ── ارتباط داخلی ۵: جدول رندرها نسخهٔ اولیهٔ تابع‌ها را نگه داشته بود؛ حالا همیشه آخرین نسخه (گفت‌وگوی دوستونه مثل تلگرام، کارتابل نامه) ──
if (typeof internalRenderers === "object") for (const k of Object.keys(internalRenderers)) { const name = internalRenderers[k].name; if (name && typeof window[name] === "function") internalRenderers[k] = (...a) => window[name](...a); }

// ── ارتباط داخلی ۶ و ۷: یک دکمهٔ «نامهٔ تازه»؛ فرم نامه فشرده با فهرست کشویی واحد، افراد، رونوشت و برچسب ──
function r6Dropdown(grid, placeholder) {
  const d = el("details", undefined, "r6-dd"), s = el("summary"), box = el("div", undefined, "r6-dd-box"), q = el("input");
  q.type = "search"; q.placeholder = "جست‌وجو…"; q.setAttribute("aria-label", `جست‌وجو در ${placeholder}`);
  const label = () => { const on = [...grid.querySelectorAll("input:checked")].map(i => i.closest("label")?.textContent.trim()).filter(Boolean); s.textContent = on.length ? on.join("، ") : placeholder; d.classList.toggle("has", on.length > 0); };
  q.addEventListener("input", () => { for (const l of grid.querySelectorAll("label")) l.hidden = !!q.value.trim() && !l.textContent.includes(q.value.trim()); });
  grid.addEventListener("change", label); grid.replaceWith(d); box.append(q, grid); d.append(s, box); label();
  return d;
}
document.addEventListener("click", e => { for (const d of document.querySelectorAll(".r6-dd[open]")) if (!d.contains(e.target)) d.open = false; });
if (typeof letterForm === "function") letterForm = (orig => function (...a) {
  const form = orig.apply(this, a); form.classList.add("r6-letter");
  const fieldOf = t => [...form.querySelectorAll(".bt-field")].find(l => l.querySelector("span")?.textContent === t);
  for (const [t, ph] of [["به واحد", "انتخاب واحد…"], ["یا به فرد", "انتخاب افراد…"], ["برچسب‌ها", "انتخاب برچسب…"]]) { const g = fieldOf(t)?.querySelector(".check-grid"); if (g) { r6Dropdown(g, ph); fieldOf(t).classList.remove("bt-wide"); } }
  const ccd = form.querySelector(".cc-auto-details"), cg = ccd?.querySelector(".check-grid"), to = fieldOf("یا به فرد");
  if (cg && to) { const lab = el("div", undefined, "bt-field"); lab.append(el("span", "رونوشت به")); to.after(lab); lab.append(cg); r6Dropdown(cg, "بدون رونوشت"); ccd.remove(); }
  if (fieldOf("به واحد")) fieldOf("به واحد").querySelector("span").textContent = "به واحد";
  if (fieldOf("یا به فرد")) fieldOf("یا به فرد").querySelector("span").textContent = "به فرد";
  return form;
})(letterForm);
renderLetters = (orig => function (...a) { const r = orig.apply(this, a); for (const b of document.querySelectorAll("#letters-root .r5-chat-top > .refresh-button")) b.remove(); return r; })(renderLetters);

// ── کال‌سنتر ۸: بیماران عمل‌شدهٔ این ماه به تفکیک کال‌سنترِ لید ──
function r6OperatedByCC() {
  const view = byId("view-leads"); if (!view) return;
  const start = jalaliMonthStart(todayISO), end = addDays(jalaliMonthStart(addDays(start, 32)), -1), cases = new Map(demo.state.cases.map(c => [c.id, c])), leadOf = new Map();
  for (const l of demo.state.leads) { const cur = leadOf.get(l.personId); if (!cur || (l.service === "surgery" && cur.service !== "surgery")) leadOf.set(l.personId, l); }
  const by = new Map(); let total = 0, waiting = 0;
  for (const s of demo.state.surgeries) {
    const pending = s.status === "planned" && s.date < todayISO; if (s.status !== "completed" && !pending) continue; const d = String(s.actualDate || s.date).slice(0, 10); if (d < start || d > end) continue;
    const c = cases.get(s.caseId); if (!c) continue; const owner = leadOf.get(c.personId)?.owner || "بدون لید کال‌سنتر";
    if (!by.has(owner)) by.set(owner, []); by.get(owner).push({ c, d, pending }); total++; if (pending) waiting++;
  }
  let box = byId("r6-cc-ops"); if (!box) { box = el("details", undefined, "panel r6-cc-ops"); box.id = "r6-cc-ops"; box.open = true; }
  const sum = el("summary"); sum.append(el("b", `عمل‌های ${jalaliMonthName(start)} از لیدهای هر کال‌سنتر`), el("em", faDigits(total)));
  if (waiting) sum.append(el("small", `${faDigits(waiting)} عمل روزش گذشته ولی «تأیید انجام عمل» نخورده؛ تا تأیید نشود پشتیبانی و مراحل پرونده جلو نمی‌رود.`, "r6-warn"));
  const grid = el("div", undefined, "r6-cc-grid");
  for (const [owner, list] of [...by].sort((a, b) => b[1].length - a[1].length)) {
    const card = el("article", undefined, "r6-cc-card"), names = el("div", undefined, "r6-cc-names");
    // هر بیمار یک کادر جدا، مثل کادرهای نتیجهٔ تماس: نام، روز عمل و وضعیت تأیید
    for (const { c, d, pending } of list.sort((a, b) => b.d.localeCompare(a.d))) { const b = action("", () => openCase(c.id), `opt r7-op${pending ? " r6-pending" : ""}`); b.append(el("b", person(c.personId)), el("small", `${dayLabel(d).replace(/\s*[۰-۹]{4}$/, "")} · ${pending ? "تأیید نشده" : "انجام شد"}`)); names.append(b); }
    card.append(el("h4", owner), el("strong", faDigits(list.length)), names); grid.append(card);
  }
  if (!total) grid.append(el("p", "این ماه هنوز عملی تأیید نشده است.", "muted"));
  box.replaceChildren(sum, grid);
  const head = view.querySelector(":scope > .section-heading"); if (head && box.previousElementSibling !== head) head.after(box);
}
renderLeads = (orig => function (...a) { const r = orig.apply(this, a); try { r6OperatedByCC(); } catch (e) { console.warn(e); } return r; })(renderLeads);
document.addEventListener("clinic:view", e => { if (e.detail === "leads") setTimeout(() => { try { r6OperatedByCC(); } catch {} }, 0); });

// ── ۲۴. «مالی عمل» در منوی جراحی برای چک کردن، مثل صندوق پذیرش: جمع دریافتی، بدهی بیمارستان و شمارهٔ سندها ──
renderPatientFinance = (orig => function (...a) {
  const r = orig.apply(this, a);
  try {
    if (patientFinanceState.open) return r;
    const root = byId("patient-finance-root"), table = root?.querySelector("table"); if (!table) return r;
    const st = patientFinanceState, rows = demo.state.surgeries.filter(s => s.status !== "cancelled" && inRange(s.date, st) && (st.status === "all" || (st.status === "recorded" ? !!s.finance : !s.finance))).sort((x, y) => x.date.localeCompare(y.date));
    const vouchers = typeof fin === "object" ? fin.data.vouchers.filter(v => v.source && !v.void) : [];
    const head = table.querySelector("thead tr"); if (!head || head.dataset.r6) return r; head.dataset.r6 = "1";
    for (const t of ["جمع دریافتی (ریال)", "بدهی بیمارستان", "سند"]) head.append(el("th", t));
    [...table.querySelectorAll("tbody tr")].forEach((tr, i) => { const s = rows[i]; if (!s || tr.querySelector(".bt-empty")) return; const t = s.finance?.totals || {};
      const got = (t.equipment || 0) + (t.room || 0) + (t.cheques || 0) + (t.bank || 0), vs = vouchers.filter(v => String(v.source.id || "").includes(s.id)).map(v => v.fixedNo).filter(Boolean);
      tr.append(el("td", s.finance ? rial(got) : "—"), el("td", s.finance ? rial(s.finance.hospitalDebt || 0) : "—"), el("td", vs.length ? vs.map(n => faDigits(n)).join("، ") : s.finance ? "سند نخورده" : "—")); });
  } catch (e) { console.warn(e); }
  return r;
})(renderPatientFinance);

// ── روز جراحی: عمل‌هایی که روزشان گذشته ولی «تأیید انجام عمل» نخورده (تا تأیید نشود پشتیبانی و مراحل پرونده جلو نمی‌رود) ──
renderDoctor = (orig => function (...a) {
  const r = orig.apply(this, a);
  try {
    const view = byId("view-doctor"); if (!view) return r; byId("r6-unconfirmed")?.remove();
    const late = demo.state.surgeries.filter(s => s.status === "planned" && s.date < todayISO).sort((x, y) => y.date.localeCompare(x.date)); if (!late.length) return r;
    const box = el("details", undefined, "panel r6-unconfirmed"); box.id = "r6-unconfirmed";
    const s0 = el("summary"); s0.append(el("b", `${faDigits(late.length)} عمل روزش گذشته و هنوز تأیید نشده`), el("small", "روز را باز کنید و اگر عمل انجام شده «تأیید انجام عمل» را بزنید؛ اگر انجام نشده، لغو یا جابه‌جا کنید.")); box.append(s0);
    const byDay = new Map(); for (const s of late) (byDay.get(s.date) || byDay.set(s.date, []).get(s.date)).push(s);
    const list = el("div", undefined, "r6-late-days");
    for (const [d, ss] of byDay) list.append(action(`${dayLabel(d).replace(/\s*[۰-۹]{4}$/, "")} · ${faDigits(ss.length)} عمل`, () => { byId("demo-doctor-day").value = d; renderDoctor(); window.scrollTo({ top: 0 }); }, "text-button"));
    box.append(list);
    const head = view.querySelector(":scope > .section-heading"); (head || view.firstElementChild).after(box);
  } catch (e) { console.warn(e); }
  return r;
})(renderDoctor);
