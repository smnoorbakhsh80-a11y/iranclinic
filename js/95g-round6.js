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
