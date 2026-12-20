"use strict";
// دور ۴ — پذیرش جراحی و زیبایی:
// کد ملی ویرایش‌پذیر، حذف «نام معرف / رابط»، «خدمت‌های دیگر» برای همهٔ بخش‌ها، دستیار و دستگاه فقط در زیبایی،
// بخش جدای «دریافت طرف حساب»، و سهم پزشک به ازای هر پذیرش (پزشک × خدمت؛ مبلغ ثابت یا درصد) در تعاریف پایه، پذیرش و حقوق ماه.
// فقط سازوکار است؛ هیچ مبلغ واقعی اینجا ثبت یا خوانده نمی‌شود.

const r4rf = id => byId(`demo-reception-${id}`);
const r4num = v => Number(normalizeDigits(String(v ?? "")).replace(/[^\d.]/g, "")) || 0;

// ── سهم پزشک به ازای پذیرش ─────────────────────────────────────
function doctorFeeRules() { return (fin.data.doctorFees ||= []); }
function doctorFeeFor(doctor, service, amount) {
  const d = pyDoctorName(doctor); if (!d) return null;
  const rules = doctorFeeRules().filter(r => pyDoctorName(r.doctor) === d);
  const rule = rules.find(r => r.service === service) || rules.find(r => r.service === "*");
  if (!rule) return null;
  const fee = rule.mode === "percent" ? Math.round(r4num(amount) * r4num(rule.value) / 100) : r4num(rule.value);
  return { fee, rule, label: rule.mode === "percent" ? `${faDigits(rule.value)}٪ مبلغ خدمت` : "مبلغ ثابت" };
}

renderSetup = (orig => function (root) {
  orig(root);
  if (finS("fin-setup", {}).tab !== "shares") return;
  const box = el("section", undefined, "panel fee-rules"), rules = doctorFeeRules();
  box.append(el("h3", "سهم پزشک به ازای هر پذیرش"), el("p", "برای هر پزشک و خدمت یک قاعده: مبلغ ثابت یا درصدی از مبلغ خدمت. «همهٔ خدمت‌ها» وقتی به کار می‌رود که برای آن خدمت قاعدهٔ جدا نباشد. در پذیرش کنار نام پزشک دیده می‌شود و در حقوق ماه جمع می‌خورد.", "muted"));
  const cat = demo.receptionCatalog, svcNames = [...new Set(Object.values(cat.services || {}).flat().map(s => s.name))];
  const doc = finSel(cat.doctors.map(d => [d.name, d.name]), "", "پزشک"), svc = finSel([["*", "همهٔ خدمت‌ها"], ...svcNames.map(n => [n, n])], "*", "خدمت");
  const mode = finSel([["fixed", "مبلغ ثابت (ریال)"], ["percent", "درصد از مبلغ خدمت"]], "fixed", "نوع"), val = textInput("", 14); val.className = "qty-input"; val.setAttribute("aria-label", "مقدار");
  const row = el("div", undefined, "checklist-add fee-add"); row.append(doc, svc, mode, val, action("افزودن قاعده", () => guarded(finStatus("fin-setup"), () => {
    if (!finCanUse()) throw Error("فقط مدیر و مسئول مالی قاعده ثبت می‌کنند.");
    const v = r4num(val.value); if (!doc.value) throw Error("پزشک را انتخاب کنید."); if (!v) throw Error("مقدار را بنویسید.");
    if (mode.value === "percent" && v > 100) throw Error("درصد بیشتر از ۱۰۰ نیست.");
    const i = rules.findIndex(r => pyDoctorName(r.doctor) === pyDoctorName(doc.value) && r.service === svc.value), rec = { doctor: doc.value, service: svc.value, mode: mode.value, value: v, by: whoAmI?.() || "" };
    if (i >= 0) rules[i] = rec; else rules.push(rec); storeSoon(); rerenderFin();
  }), "refresh-button"));
  box.append(row);
  const t = finTable(box, ["پزشک", "خدمت", "نوع", "مقدار", ""], [], "هنوز قاعده‌ای ثبت نشده است.");
  if (rules.length) { t.replaceChildren(); for (const [i, r] of rules.entries()) { const tr = el("tr"), del = el("td"); del.append(action("حذف", () => { rules.splice(i, 1); storeSoon(); rerenderFin(); }, "text-button"));
    tr.append(el("td", r.doctor), el("td", r.service === "*" ? "همهٔ خدمت‌ها" : r.service), el("td", r.mode === "percent" ? "درصد" : "مبلغ ثابت"), el("td", r.mode === "percent" ? `${faDigits(r.value)}٪` : faNumber(r.value)), del); t.append(tr); } }
  root.append(box);
})(renderSetup);
finRenderers["fin-setup"] = renderSetup;

// حقوق ماه: پذیرش‌هایی که قاعدهٔ «پزشک × خدمت» دارند با همان قاعده؛ نرخ قدیمی پذیرش زیبایی برای همان‌ها دوباره حساب نمی‌شود.
pyAuto = (orig => function (p, month) {
  const a = orig(p, month), name = pyDoctorName(p.name); if (!name || !doctorFeeRules().length) return a;
  const appts = new Map(demo.state.appointments.map(v => [v.id, v]));
  let extra = 0, count = 0, legacy = 0;
  for (const r of demo.state.receptions) {
    const v = appts.get(r.appointmentId); if (r.importedHistorical || !v || pyMonthOf(v.date) !== month || pyDoctorName(r.profile?.doctor) !== name) continue;
    const f = doctorFeeFor(r.profile.doctor, r.profile.service, r.invoice?.amount); if (!f) continue;
    extra += f.fee; count++; if (v.service === "beauty") legacy += pyReceptionRate(p.name);
  }
  return { ...a, perCase: a.perCase - legacy + extra, feeReceptions: count };
})(pyAuto);

// ── فرم پذیرش ───────────────────────────────────────────────────
{
  const form = byId("demo-reception-form");
  const nat = r4rf("national");
  if (nat) { nat.disabled = false; nat.placeholder = "۱۰ رقم"; nat.inputMode = "numeric"; nat.maxLength = 10; }
  const refLabel = r4rf("referrer")?.closest("label"); if (refLabel) { refLabel.hidden = true; refLabel.classList.add("r4-gone"); }

  // دریافت طرف حساب: طرف حساب و مبلغش کنار هم در یک قاب جدا.
  const cp = r4rf("inv-counterparty")?.closest("label"), cpPay = r4rf("inv-counterparty-payment")?.closest("label");
  if (cp && cpPay && !form.querySelector(".r4-cp")) {
    const box = el("fieldset", undefined, "bt-section r4-cp bt-wide"), grid = el("div", undefined, "bt-grid");
    box.append(el("legend", "دریافت طرف حساب"), el("small", "سهم بیمه، سازمان یا شرکت طرف قرارداد؛ مانده‌اش به حساب همان طرف حساب می‌رود.", "muted"), grid);
    cp.before(box); grid.append(cp, cpPay);
  }

  const isBeauty = () => /زیبایی/.test(r4rf("department")?.value || "");
  const sync = () => {
    const extra = r4rf("services")?.closest("label"); if (extra) extra.hidden = false;
    const more = r4rf("assistant")?.closest("details.rec-more"); if (more) more.hidden = !isBeauty();
    // سهم پزشک: قاعدهٔ «پزشک × خدمت» بر نرخ قدیمی پذیرش زیبایی مقدم است.
    const pc = r4rf("per-case"); if (!pc) return;
    const f = doctorFeeFor(r4rf("doctor")?.value, r4rf("service")?.value, r4rf("inv-amount")?.value);
    if (f) { pc.value = f.fee ? faNumber(f.fee) : "—"; pc.title = f.label; pc.closest("label").hidden = false; const s = pc.closest("label").querySelector("span"); if (s) s.textContent = `سهم پزشک (${f.label})`; }
  };
  syncReceptionDerived = (orig => function (...a) { const r = orig.apply(this, a); sync(); return r; })(syncReceptionDerived);
  syncReceptionServices = (orig => function (...a) { const r = orig.apply(this, a); sync(); return r; })(syncReceptionServices);
  form?.addEventListener("change", sync); r4rf("inv-amount")?.addEventListener("input", sync);
  sync();

  collectReceptionProfile = (orig => function () {
    const p = orig(); const v = (r4rf("national")?.value || "").trim(); if (v) p.nationalCode = v; return p;
  })(collectReceptionProfile);
}

// ── ثبت تماس زیبایی ──────────────────────────────────────────────
// یک فیلد «نتیجه» به‌جای «پیگیری تماس» + «نتیجهٔ اولیه»؛ وضعیت تماس از نتیجه ساخته می‌شود و نتیجه‌های قبلی در سابقه می‌مانند.
// فقط بیمارِ پرونده‌دار (مراجع تازه از لید یا پذیرش ساخته می‌شود)، خلاصهٔ کامل‌تر عمل، و ارجاع مستقیم به پذیرش.
const R4_CALL_STATUS = { "بی‌پاسخ/در دسترس نیست": "پاسخ نداد", "شماره اشتباه": "شماره اشتباه" };
callForm = (orig => function (pid) {
  const f = orig(pid), lab = t => [...f.querySelectorAll(".bt-field")].find(l => l.firstElementChild?.textContent.trim() === t);
  const who = lab("بیمار")?.querySelector("select"), cs = lab("پیگیری تماس")?.querySelector("select"), resL = lab("نتیجهٔ اولیه"), res = resL?.querySelector("select");
  if (cs && res) {
    cs.closest(".bt-field").hidden = true; resL.firstElementChild.textContent = "نتیجه"; res.required = true;
    const blank = res.querySelector('option[value=""]'); if (blank) { blank.textContent = "انتخاب کنید"; blank.disabled = true; }
    const derive = () => { if (res.value) cs.value = R4_CALL_STATUS[res.value] || "پاسخ داد"; };
    res.addEventListener("change", derive, true); derive();
  }
  // مراجع جدید از اینجا ساخته نمی‌شود.
  for (const fs of f.querySelectorAll("fieldset")) if (fs.querySelector("legend")?.textContent.trim() === "مراجع جدید") fs.remove();
  f.addEventListener("submit", e => { if (who && !who.value) { e.preventDefault(); e.stopImmediatePropagation(); message("beautycalls-status", "بیمار را از پرونده‌های موجود انتخاب کنید؛ مراجع تازه از لید یا پذیرش ثبت می‌شود.", true); } }, true);
  // خلاصهٔ بیمار عمل‌شده: نوع و محل عمل، تاریخ، روز از عمل، آخرین تماس و آخرین خرید زیبایی.
  const ctx = f.querySelector("p.muted.bt-wide");
  const fill = () => {
    if (!ctx || !who?.value) return; const id = who.value, sur = beauty.surgeryOf(id), calls = beauty.data.calls.filter(c => c.personId === id && c.callDate), last = calls.at(-1), sale = beauty.data.sales.filter(s => s.personId === id).at(-1);
    const days = sur ? Math.round((Date.parse(todayISO) - Date.parse(sur.actualDate || sur.date)) / 864e5) : null;
    ctx.textContent = [sur && `عمل ${[sur.type, sur.location].filter(Boolean).join(" · ")} · ${jalaliText(sur.actualDate || sur.date)} · ${faDigits(days)} روز پیش`, last && `آخرین تماس: ${jalaliText(last.callDate)} · ${last.seller} · ${last.result || last.callStatus}`, sale && `آخرین خرید: ${jalaliText(sale.date)} · ${sale.lines.map(l => l.name).join("، ")}`].filter(Boolean).join(" | ") || "بدون عمل و سابقهٔ تماس در پنل";
  };
  who?.addEventListener("change", fill); fill();
  // ارجاع به پذیرش همراه خدمت‌های پیشنهادی همین فرم.
  lab("خدمت پیشنهادی")?.classList.add("bt-wide");
  const bar = f.querySelector(".bt-actions"), offered = lab("خدمت پیشنهادی")?.querySelector("select");
  if (bar && canView("reception")) bar.append(action("ارجاع به پذیرش امروز", () => guarded("beautycalls-status", () => {
    if (!who?.value) throw Error("بیمار را انتخاب کنید."); prepareWalkIn(who.value, "beauty", offered ? [...offered.selectedOptions].map(o => o.value) : []); navigateToView("reception");
  }), "text-button"));
  return f;
})(callForm);

// ── باز کردن در زبانهٔ تازه ─────────────────────────────────────
// دکمه‌ها همان دکمه می‌مانند (کلیک معمولی مثل قبل)؛ داخلشان یک پیوند واقعی است تا «Open Link in New Tab»، کلیک میانی و ⌘/Ctrl+کلیک کار کند.
// نام بیمار ← ‎#open/<شناسهٔ شخص>‎ که بعد از ورود، پروندهٔ همان شخص را باز می‌کند؛ زبانه‌ها ← ‎#<صفحه>‎.
// نشانی پیش از بارگذاری پوسته در 00-shell خوانده شده (requestedView/requestedRecord)؛ پوسته نشانی را به صفحهٔ پیش‌فرض برمی‌گرداند.
const R4_OPEN = requestedView === "open" && /^[A-Za-z0-9._-]{1,120}$/.test(requestedRecord || "") ? requestedRecord : "";
let r4Names = { n: -1, map: new Map() };
function r4PersonByName(name) {
  if (r4Names.n !== demo.people.length) { const m = new Map(); for (const p of demo.people) { const k = String(p.name || "").trim(); m.set(k, m.has(k) ? null : p.id); } r4Names = { n: demo.people.length, map: m }; }
  return r4Names.map.get(String(name || "").trim()) || "";
}
function r4Linkify() {
  for (const b of document.querySelectorAll("button[data-href]:not([data-linked]), button.row-open:not([data-linked])")) {
    b.dataset.linked = "1";
    const href = b.dataset.href || (() => { const id = r4PersonByName(b.textContent); return id ? `#open/${id}` : ""; })();
    if (!href) continue;
    const a = el("a", undefined, "r4-link"); a.href = href; a.tabIndex = -1; a.append(...b.childNodes); b.append(a);
  }
}
document.addEventListener("click", e => {
  const a = e.target.closest?.("a.r4-link"); if (!a) return;
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) { e.stopPropagation(); return; } // زبانهٔ تازه؛ صفحهٔ فعلی دست نمی‌خورد
  e.preventDefault(); // کلیک معمولی: فقط کار خود دکمه
}, true);
{ let queued = false; new MutationObserver(() => { if (queued) return; queued = true; setTimeout(() => { queued = false; r4Linkify(); }, 30); }).observe(document.body, { childList: true, subtree: true }); r4Linkify(); }

function r4OpenPerson(pid) {
  const cases = demo.state.cases.filter(c => c.personId === pid), c = cases.at(-1), lead = demo.state.leads.filter(l => l.personId === pid && l.owner).at(-1);
  if (c) return openCase(c.id);
  if (lead) { const view = ownerView(lead.owner); (ccView[view] ||= { preset: "all", from: "", to: "", queue: "all", source: "all", open: null }).open = lead.id; ccView[view].mode = null; renderOperatorSheets(); navigateToView(view); }
}
if (R4_OPEN) {
  const go = () => { try { r4OpenPerson(R4_OPEN); } catch (err) { console.warn(err); } };
  if (!document.body.classList.contains("session-pending")) setTimeout(go, 50);
  else { const mo = new MutationObserver(() => { if (!document.body.classList.contains("session-pending")) { mo.disconnect(); setTimeout(go, 50); } }); mo.observe(document.body, { attributes: true, attributeFilter: ["class"] }); }
}

// ── دور ۵: پذیرش بدون نوبت ─────────────────────────────────────
// ۱) بخش و پزشکی که در فرم پذیرش انتخاب شده، پیش از ثبت روی نوبت و پرونده هم می‌نشیند (آمپول نباید «مشاوره جراحی» ثبت شود).
// ۲) هر پذیرش تازه از مرحلهٔ «هویت و سابقه» شروع می‌شود، نه از مرحلهٔ مالیِ پذیرش قبلی.
const r5ServiceOfDept = d => /آمپول|تزریق/.test(d) ? "ampoule" : /زیبایی|لیزر|پوست/.test(d) ? "beauty" : "surgery";
demo.admit = (orig => function (appointmentId, ...rest) {
  const a = demo.state.appointments.find(x => x.id === appointmentId);
  if (a?.walkIn && appointmentId === r4rf("appointment")?.value) {
    const dept = r4rf("department")?.value || "", doctor = r4rf("doctor")?.value || "";
    if (dept) demo.retargetWalkIn(appointmentId, { service: r5ServiceOfDept(dept), department: dept, provider: doctor || undefined });
  }
  return orig.call(this, appointmentId, ...rest);
})(demo.admit);
const r5FirstStep = () => setTimeout(() => document.querySelector("#demo-reception-form .rec-steps li:first-child button")?.click(), 0);
prepareWalkIn = (orig => function (...a) { const r = orig.apply(this, a); r5FirstStep(); return r; })(prepareWalkIn);
r4rf("appointment")?.addEventListener("change", r5FirstStep);
document.addEventListener("clinic:view", e => { if (e.detail === "reception") r5FirstStep(); });

// ── دور ۵: ویرایش پذیرشِ ثبت‌شده (جراحی و زیبایی) از «پذیرش‌شده‌ها» ──────
// خدمت و پزشک (editBeautyReception) و اصلاح مالی (سند برگشت و سند تازه)؛ پذیرش هم دسترسی اصلاح مالی دارد.
renderAdmitted = (orig => function (...args) {
  const out = orig.apply(this, args), root = byId("admitted-root"); if (!root) return out;
  root.querySelector(".r5-edit")?.remove();
  const list = demo.state.receptions.filter(r => admissionIso(r) === admittedState.day && !r.importedHistorical && ["surgery", "beauty"].includes(demo.state.appointments.find(a => a.id === r.appointmentId)?.service));
  if (!list.length || !(can("reception") || can("beauty") || can("fin") || can("fin-reception") || can("finance-p"))) return out;
  const box = el("details", undefined, "panel r5-edit r4-fold"), body = el("div", undefined, "r5-edit-body");
  const label = r => { const a = demo.state.appointments.find(x => x.id === r.appointmentId); return `${person(a?.personId)} · ${demo.services[a?.service] || ""} · ${r.profile?.service || ""}`; };
  const pick = finSel(list.map(r => [r.id, label(r)]), list.at(-1).id);
  const draw = () => { const r = list.find(x => x.id === pick.value); const sf = receptionServiceForm([r], "admitted-status"), cf = receptionCorrectionForm(r); body.replaceChildren(...[sf, cf].filter(n => n && n.tagName !== "SPAN")); if (!body.children.length) body.append(el("p", "برای این پذیرش موردی برای ویرایش نیست (فاکتور صندوق دارد یا خدمت قابل تغییر ندارد).", "muted")); for (const d of body.querySelectorAll("details")) d.open = true; };
  pick.addEventListener("change", draw);
  box.append(el("summary", `ویرایش پذیرش‌های همین روز (${faDigits(list.length)})`), labelled("پذیرش", pick), body);
  box.addEventListener("toggle", () => { if (box.open && !body.children.length) draw(); });
  root.append(box); return out;
})(renderAdmitted);

// ── دور ۵: در همهٔ صفحه‌های مالی و انبار، کلیک روی هر جای ردیف سندِ همان ردیف را نشان می‌دهد ──
const r5VoucherCol = table => [...(table?.querySelector("thead tr")?.children || [])].findIndex(th => /سند|ثابت/.test(th.textContent) && !/شرح|تعداد|بی سند|بدون سند/.test(th.textContent));
document.addEventListener("click", e => {
  const td = e.target.closest?.("td"); if (!td || e.target.closest("button, a, select, input, textarea, label") || !td.closest('.view.active[id^="view-fin-"], .view.active[id^="view-inv-"]')) return;
  const table = td.closest("table"), col = r5VoucherCol(table), i = [...td.parentElement.children].indexOf(td); if (col < 0 || i === col) return;
  const n = Number(normalizeDigits(td.parentElement.children[col]?.textContent || "").replace(/[^\d].*$/, "")); if (!n) return;
  const list = fin.data.vouchers.filter(v => v.fixedNo === n); if (list.length) openVoucherCard(list);
});
{ let q = false; const mark = () => { q = false; const v = document.querySelector(".view.active"); if (!v || !/^view-(fin|inv)-/.test(v.id)) return; for (const t of v.querySelectorAll("table:not([data-vc])")) t.dataset.vc = r5VoucherCol(t) >= 0 ? "1" : "0"; };
  document.addEventListener("clinic:view", () => requestAnimationFrame(mark));
  var r5VcObserver = new MutationObserver(() => { if (!q) { q = true; requestAnimationFrame(mark); } }); }
r5VcObserver.observe(document.body, { childList: true, subtree: true });

// ── دور ۵: نوبت‌دهی — نوار انتخاب خط بالای فهرست و هر خط یک کارت رنگی جدا ─────
let r5ApptLine = "all";
apptCompact = (orig => function (...a) {
  const out = orig.apply(this, a), target = byId("demo-appointments"); if (!target) return out;
  const secs = [...target.querySelectorAll(":scope > section.appt-line")]; if (!secs.length) return out;
  target.querySelector(":scope > .appt-linebar")?.remove();
  const lineOf = s => [...s.classList].find(c => c.startsWith("appt-line-"))?.slice(10) || "";
  if (r5ApptLine !== "all" && !secs.some(s => lineOf(s) === r5ApptLine)) r5ApptLine = "all";
  const bar = el("div", undefined, "seg appt-linebar"); bar.setAttribute("role", "tablist"); bar.setAttribute("aria-label", "خط نوبت");
  const total = secs.reduce((n, s) => n + s.querySelectorAll(".appt-row").length, 0);
  const chip = (id, title, n) => { const b = el("button", undefined, `appt-chip appt-chip-${id}${r5ApptLine === id ? " on" : ""}`); b.type = "button"; b.setAttribute("role", "tab"); b.setAttribute("aria-selected", String(r5ApptLine === id)); b.append(el("span", title), el("em", faDigits(n))); b.addEventListener("click", () => { r5ApptLine = id; apptCompact(); }); return b; };
  bar.append(chip("all", "همهٔ خط‌ها", total), ...secs.map(s => chip(lineOf(s), s.querySelector(".appt-line-head span")?.textContent || "", s.querySelectorAll(".appt-row").length)));
  target.prepend(bar);
  for (const s of secs) s.hidden = r5ApptLine !== "all" && lineOf(s) !== r5ApptLine;
  return out;
})(apptCompact);
apptCompact(); document.addEventListener("clinic:view", e => { if (e.detail === "appointments") apptCompact(); });

// ── دور ۵: مسیر زیبایی بالای صفحه‌های زیبایی (مثل مسیر جراحی) ─────────────
const R5_BEAUTY_FLOW = [
  ["تماس", "beautycalls"], ["مشاوره", "beautyconsult"],
  ["نوبت", "appointments", () => { r5ApptLine = "beauty"; }],
  ["پذیرش", "admitted", () => { admittedState.service = "beauty"; admittedState.day = todayISO; }],
  ["فروش و مالی", "beautysales"], ["پرونده", "beautyfile"], ["تکرار", "beautyrepeat"],
];
document.addEventListener("clinic:view", e => {
  const v = e.detail, view = byId(`view-${v}`); document.querySelectorAll(".bflow").forEach(n => n.remove());
  const beautyPage = R5_BEAUTY_FLOW.some(([, id]) => id === v) && (v.startsWith("beauty") || document.documentElement.dataset.r5From === "beauty");
  if (!view || !beautyPage) { if (!v.startsWith("beauty") && !["appointments", "admitted"].includes(v)) delete document.documentElement.dataset.r5From; return; }
  const nav = el("nav", undefined, "bflow"); nav.setAttribute("aria-label", "مسیر زیبایی");
  for (const [t, id, prep] of R5_BEAUTY_FLOW) { if (!canView(id)) continue; const b = el("button", t, `bflow-step${id === v ? " on" : ""}`); b.type = "button"; if (id === v) b.setAttribute("aria-current", "step");
    b.addEventListener("click", () => { document.documentElement.dataset.r5From = "beauty"; prep?.(); navigateToView(id); if (id === "appointments") apptCompact(); if (id === "admitted") renderAdmitted(); }); nav.append(b); }
  (view.querySelector(":scope > .section-heading") || view.firstElementChild)?.after(nav);
});

// ── دور ۵: «نوبت رزرو شد» در تماس زیبایی = نوبت واقعی زیبایی در نوبت‌دهی و روز مطب (مثل لید جراحی) ──
let r5BeautyTime = "10:00";
beauty.saveCall = (orig => function (data) {
  const c = orig.call(this, data);
  if (data.result === "نوبت رزرو شد" && data.bookedDate) {
    try {
      const src = demo.sources.includes(c.source) ? c.source : "تماس مستقیم کلینیک";
      const a = demo.book({ personId: data.personId, source: src, owner: "پذیرش", service: "beauty", date: data.bookedDate, time: r5BeautyTime, createdFrom: "beauty", recordedBy: data.seller || whoAmI() });
      a.requestedServices = [data.bookedService].filter(Boolean); c.appointmentId = a.id;
    } catch (err) { c.bookingError = err.message; setTimeout(() => message("beautycalls-status", `تماس ثبت شد ولی نوبت ساخته نشد: ${err.message}`, true), 0); }
  }
  return c;
})(beauty.saveCall);
callForm = (orig => function (pid) {
  const f = orig(pid), bd = [...f.querySelectorAll(".bt-field")].find(l => l.firstElementChild?.textContent.trim() === "تاریخ رزرو خدمات");
  if (bd) { const t = el("select"); options(t, demo.slotTimes.map(x => ({ id: x, name: faDigits(x) })), r5BeautyTime); t.addEventListener("change", () => { r5BeautyTime = t.value; }); const l = field(bd.parentElement, "ساعت نوبت", t).closest(".bt-field"); bd.after(l);
    new MutationObserver(() => { l.hidden = bd.hidden; }).observe(bd, { attributes: true, attributeFilter: ["hidden"] }); l.hidden = bd.hidden; }
  return f;
})(callForm);

// ── دور ۵: «کارهای امروز من» برای مدیر = تصمیم‌های امروز + کارهای خود مدیر ─────────
// صف‌های بخش‌های دیگر و برنامهٔ مطب از صفحهٔ مدیر برداشته می‌شود؛ هر واحد همان صفحهٔ قبلی خودش را دارد.
const r5IsBoss = () => internal.me === "manager" && (session.demo || session.user?.role === "manager");
function r5MyItems() {
  const me = internal.me, soon = addDays(todayISO, 1); let items = [];
  try { items = agendaItems(me).filter(x => !x.done && x.kind !== "surgery" && x.date <= soon); } catch (e) { console.warn(e); }
  // نامه‌های بی‌موعدی که به مدیر رسیده و هنوز خوانده نشده
  for (const l of internal.letters || []) if (!l.dueDate && (l.to?.includes(me) || l.parafTo?.includes(me)) && !(l.readBy || {})[me] && l.from !== me) items.push({ kind: "letter", date: String(l.at || todayISO).slice(0, 10), text: l.subject, go: () => navigateToView("letters") });
  return items.sort((a, b) => String(a.date).localeCompare(String(b.date)));
}
renderDesk = (orig => function (...a) {
  const out = orig.apply(this, a), root = byId("mydesk-root"); if (!root || !r5IsBoss()) return out;
  const main = root.querySelector(".desk-main"); if (!main) return out;
  for (const h of root.querySelectorAll("h3")) if (h.textContent.trim() === "نوبت‌های امروز من") h.closest("section, .p-card, .panel")?.remove();
  const mine = el("section", undefined, "p-card r5-mine"), items = r5MyItems();
  mine.append(el("h2", "کارهای خودم"), el("p", "نامه، کار، یادآوری و ارجاعی که به شما سپرده شده؛ امروز و فردا.", "muted"));
  if (!items.length) mine.append(el("p", "کار بازی به نام شما نیست.", "p-empty"));
  else { const ul = el("ul", undefined, "r5-mine-list"); for (const x of items.slice(0, 20)) { const li = el("li"), tag = el("span", AG_KINDS[x.kind]?.[0] || "کار", "agenda-kind"); tag.style.setProperty("--hue", AG_KINDS[x.kind]?.[1] || "#1f3a60");
      li.append(tag, x.go ? action(x.text, x.go, "row-open") : el("span", x.text), el("small", x.date < todayISO ? "عقب‌افتاده" : x.date === todayISO ? "امروز" : "فردا", x.date < todayISO ? "late" : "muted")); ul.append(li); }
    mine.append(ul); if (items.length > 20) mine.append(action(`همه (${faDigits(items.length)})`, () => navigateToView("myagenda"), "text-button")); }
  main.replaceChildren(mine); main.style.gridColumn = "1 / -1"; main.classList.add("r5-boss-main");
  const prog = root.querySelector(".p-progress b"); if (prog) prog.textContent = `${faDigits(items.length)} کار باز به نام شما`;
  // شمارنده‌های بالای صفحه از همین فهرست شمرده می‌شوند تا عدد و فهرست با هم بخوانند.
  const cnt = [items.filter(x => x.date === todayISO).length, items.filter(x => x.date < todayISO).length, items.filter(x => x.date > todayISO).length];
  root.querySelectorAll(".desk-stats .desk-stat").forEach((c, i) => { const b = c.querySelector(".v5-count"); if (b && i < 3) b.textContent = faDigits(cnt[i]); if (i === 2) { const t = c.querySelector("span:not(.desk-stat-ico)"); if (t) t.textContent = "کارهای فردا"; } });
  root.querySelector(".p-bar-line")?.remove();
  const sub = [...root.querySelectorAll(".desk-hello-text p")].at(-1); if (sub) sub.textContent = `مدیریت · ${items.length ? `${faDigits(items.length)} کار باز دارید` : "کار بازی ندارید"}`;
  return out;
})(renderDesk);

// ── دور ۵: نامه و صورتجلسه با ظاهر ساده مثل گفت‌وگو (انتخاب مدیر). فهرست تمیز؛ فیلترها جمع‌شده؛ جزئیات فقط با باز کردن.
function r5ChatList(root, { chips, active, onChip, newLabel, onNew, items, empty }) {
  const filters = root.querySelector(":scope > .panel.list-filters"), table = root.querySelector(":scope > .panel.list-table");
  const top = el("div", undefined, "r5-chat-top"), seg = el("div", undefined, "seg r5-chat-chips"); seg.setAttribute("role", "tablist");
  for (const [k, label, n] of chips) { const b = el("button", undefined, k === active ? "on" : ""); b.type = "button"; b.append(label); if (n) b.append(el("em", faDigits(n))); b.addEventListener("click", () => onChip(k)); seg.append(b); }
  top.append(seg); if (newLabel) top.append(action(newLabel, onNew, "refresh-button"));
  const fold = el("details", undefined, "r5-chat-filters"); fold.append(el("summary", "فیلتر و جست‌وجو"));
  if (filters) { filters.querySelectorAll(":scope > button").forEach(b => b.textContent === newLabel && b.remove()); fold.append(filters); }
  root.prepend(top, fold);
  if (!items) return; table?.remove();
  const list = el("ul", undefined, "panel r5-chat"); let bucket = "";
  for (const it of items) {
    if (it.bucket && it.bucket !== bucket) { list.append(el("li", it.bucket, "r5-chat-day")); bucket = it.bucket; }
    const li = el("li", undefined, `r5-chat-item${it.unread ? " unread" : ""}`), av = el("span", (it.who || "؟").trim().charAt(0), "r5-av"), body = el("div", undefined, "r5-chat-body");
    const head = el("div", undefined, "r5-chat-head"); head.append(action(it.title, it.onOpen, "row-open"), el("time", it.time, "muted"));
    const sub = el("p", undefined, "r5-chat-sub"); sub.append(el("b", it.who || "—"), document.createTextNode(it.preview ? ` · ${it.preview}` : ""));
    body.append(head, sub); li.append(av, body); if (it.tag) li.append(it.tag);
    li.addEventListener("click", e => { if (!e.target.closest("button,a")) it.onOpen(); });
    list.append(li);
  }
  if (!items.length) list.append(el("li", empty, "r5-chat-empty muted"));
  root.append(list);
}
renderLetters = (orig => function () {
  orig.apply(this, arguments);
  if (lettersState.open) return;
  const root = byId("letters-root"), go = k => { lettersState.box = k; renderLetters(); };
  const unread = internal.letters.filter(l => letterBox.inbox(l) && letterUnread(l)).length;
  const chips = letterBoxes.map(([k, v]) => [k, v.replace("صندوق ", ""), k === "inbox" ? unread : 0]);
  if (lettersState.box === "decisions") return r5ChatList(root, { chips, active: "decisions", onChip: go, newLabel: "نامهٔ جدید", onNew: () => { lettersState.open = "new"; renderLetters(); } });
  const shown = internal.letters.filter(l => letterBox[lettersState.box](l) && inRange(isoDay(letterLastAt(l)), lettersState) && (lettersState.label === "all" || l.labels.includes(lettersState.label))).sort((a, b) => letterLastAt(b).localeCompare(letterLastAt(a)));
  r5ChatList(root, { chips, active: lettersState.box, onChip: go, newLabel: "نامهٔ جدید", onNew: () => { lettersState.open = "new"; renderLetters(); },
    empty: lettersState.box === "inbox" ? "کارتابل شما خالی است." : "نامه‌ای در این بخش نیست.",
    items: shown.map(l => { const last = l.thread.at(-1), at = letterLastAt(l);
      return { title: l.subject, who: staffName(last ? last.from : l.from), preview: String(last ? last.text : l.body || "").replace(/\s+/g, " ").slice(0, 90), time: isoDay(at) === todayISO ? faDigits(String(at).slice(11, 16)) : dayLabel(isoDay(at)), bucket: timeBucket(at), unread: letterUnread(l),
        tag: l.decision ? tagOf(decisionStatus[l.decision.status]) : l.taskId ? el("span", "وظیفه دارد", "tag cc-tag-follow") : null, onOpen: () => { lettersState.open = l.id; renderLetters(); } }; }) });
})(renderLetters);
internalRenderers.letters = renderLetters;
renderMinutes = (orig => function () {
  orig.apply(this, arguments);
  if (minutesState.open) return;
  const root = byId("minutes-root"), mine = awaitingMyConfirmation();
  const shown = internal.minutes.filter(m => inRange(m.date, minutesState) && (minutesState.status === "all" || (minutesState.status === "mine" ? mine.includes(m) : m.status === minutesState.status))).sort((a, b) => b.date.localeCompare(a.date));
  r5ChatList(root, { chips: [["all", "همه"], ["mine", "منتظر تأیید من", mine.length], ["draft", "پیش‌نویس"], ["final", "نهایی"]], active: minutesState.status, onChip: k => { minutesState.status = k; renderMinutes(); },
    newLabel: "صورتجلسهٔ جدید", onNew: () => { minutesState.open = "new"; renderMinutes(); }, empty: "صورتجلسه‌ای در این بخش نیست.",
    items: shown.map(m => { const done = m.actions.filter(a => a.taskId && findTask(a.taskId)?.doneAt).length;
      return { title: m.title, who: staffName(m.chair), preview: `${faDigits(m.decisions.length)} مصوبه · ${faDigits(done)} از ${faDigits(m.actions.length)} اقدام انجام شد`, time: jalaliText(m.date),
        tag: mine.includes(m) ? el("span", "منتظر تأیید شما", "tag cc-tag-due") : el("span", m.status === "final" ? "نهایی" : "پیش‌نویس", `tag ${m.status === "final" ? "success" : "neutral"}`), onOpen: () => { minutesState.open = m.id; renderMinutes(); } }; }) });
})(renderMinutes);
internalRenderers.minutes = renderMinutes;
