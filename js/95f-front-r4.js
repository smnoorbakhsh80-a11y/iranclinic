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
