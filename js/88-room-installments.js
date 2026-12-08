"use strict";
// هماهنگی اتاق: پرداخت قسطی. بودجهٔ اولیه (پیش‌پرداخت)، تعداد قسط و مبلغ هر قسط بر اساس قیمت و بر اساس یکدیگر محاسبه می‌شوند:
// مانده = قیمت − بودجهٔ اولیه؛ مبلغ هر قسط = مانده ÷ تعداد قسط؛ با تغییر مبلغ هر قسط، تعداد قسط = مانده ÷ مبلغ قسط (رو به بالا).
const roomExtra = { data: null };
const INST_FIELDS = ["نحوهٔ پرداخت", "بودجهٔ اولیه", "تعداد قسط", "مبلغ هر قسط"];
function instCalc({ price, initial, count, amount }, changed) {
  const remain = Math.max(0, (price || 0) - (initial || 0));
  if (changed === "amount") return { remain, count: amount > 0 ? Math.ceil(remain / amount) : count, amount };
  return { remain, count, amount: count > 0 ? Math.ceil(remain / count) : amount };
}
roomForm = (orig => function (c) {
  const form = orig(c), room = c.room || {}, set = el("fieldset", undefined, "bt-section room-inst"), grid = el("div", undefined, "bt-grid");
  const priceIn = [...form.querySelectorAll("label.bt-field")].find(l => l.querySelector("span")?.textContent.startsWith("قیمت"))?.querySelector("input"); if (!priceIn) return form;
  set.append(el("legend", "نحوهٔ پرداخت"));
  const mode = el("select"), ml = el("label", undefined, "bt-field"); options(mode, ["نقدی", "قسطی"], room["نحوهٔ پرداخت"] || "نقدی"); ml.append(el("span", "نحوهٔ پرداخت"), mode); grid.append(ml);
  const money = (label, v) => { const l = el("label", undefined, "bt-field"), i = moneyField(el("input")); i.value = v ? formatRial(String(v)) : ""; l.append(el("span", label), i); grid.append(l); return i; };
  const initial = money("بودجهٔ اولیه (ریال)", room["بودجهٔ اولیه"]), cl = el("label", undefined, "bt-field"), count = el("input"); count.inputMode = "numeric"; count.maxLength = 2; count.value = room["تعداد قسط"] ? faDigits(room["تعداد قسط"]) : ""; cl.append(el("span", "تعداد قسط"), count); grid.append(cl);
  const amount = money("مبلغ هر قسط (ریال)", room["مبلغ هر قسط"]), out = el("output", "—"), ol = el("div", undefined, "bt-field"); ol.append(el("span", "مانده برای اقساط"), out); grid.append(ol);
  const note = el("p", "با تغییر هر کدام از بودجهٔ اولیه، تعداد قسط یا مبلغ هر قسط، بقیه از روی قیمت محاسبه می‌شوند.", "muted bt-wide"); grid.append(note);
  const num = v => { try { return Number(String(parseRial(v.value) || "").replace(/\D/g, "")) || 0; } catch { return 0; } }, cnt = () => Number(normalizeDigits(count.value).replace(/\D/g, "")) || 0;
  const sync = changed => { const r = instCalc({ price: num(priceIn), initial: num(initial), count: cnt(), amount: num(amount) }, changed);
    out.textContent = `${faDigits(r.remain.toLocaleString("en"))} ریال`; if (changed !== "amount" && cnt() > 0) amount.value = formatRial(String(r.amount)); if (changed === "amount" && r.count > 0) count.value = faDigits(r.count); };
  for (const [node, ch] of [[priceIn, "price"], [initial, "initial"], [count, "count"], [amount, "amount"]]) node.addEventListener("input", () => sync(ch));
  const show = () => { for (const l of [...grid.children].slice(1)) l.hidden = mode.value !== "قسطی"; }; mode.addEventListener("change", show); show(); sync("init");
  set.append(grid); form.querySelector(".bt-actions")?.before(set);
  form.addEventListener("submit", ev => { roomExtra.data = null; const say = t => { message("room-save-status", t, true); message("unified-room-status", t, true); ev.preventDefault(); ev.stopImmediatePropagation(); };
    if (mode.value !== "قسطی") { roomExtra.data = { "نحوهٔ پرداخت": "نقدی", "بودجهٔ اولیه": "", "تعداد قسط": "", "مبلغ هر قسط": "" }; return; }
    const p = num(priceIn), i = num(initial), n = cnt(), a = num(amount);
    if (!p) return say("برای پرداخت قسطی ابتدا قیمت را بنویسید.");
    if (i >= p) return say("بودجهٔ اولیه باید کمتر از قیمت باشد.");
    if (n < 1 || n > 60) return say("تعداد قسط را بین ۱ تا ۶۰ بنویسید.");
    if (a < 1) return say("مبلغ هر قسط محاسبه نشد.");
    roomExtra.data = { "نحوهٔ پرداخت": "قسطی", "بودجهٔ اولیه": String(i), "تعداد قسط": String(n), "مبلغ هر قسط": String(a) }; }, true);
  return form;
})(roomForm);
if (demo.saveRoom && !demo.saveRoom.__inst) { const base = demo.saveRoom; demo.saveRoom = (caseId, data) => { const r = base(caseId, data); if (roomExtra.data) { const c = demo.state.cases.find(x => x.id === caseId); if (c?.room) Object.assign(c.room, roomExtra.data); roomExtra.data = null; } return r; }; demo.saveRoom.__inst = true; }

// پزشک یا قوتی «نیاز به نوبت مطب» بزنند ← لید همان بیمار با همین برچسب و پیگیری امروز به صف کال‌سنتر برمی‌گردد.
function returnToCallCenter(c, from) {
  const l = demo.state.leads.filter(x => x.personId === c.personId && x.owner && x.owner !== "مسئول آمپول").at(-1) || demo.state.leads.filter(x => x.personId === c.personId).at(-1);
  if (!l) return null;
  l.backTag = `${from}: نیاز به نوبت مطب`; l.backAt = demo.now(); l.history.push({ at: demo.now(), text: `برگشت از ${from} به کال‌سنتر: نیاز به نوبت مطب` });
  if (!demo.state.salesFollowups.some(f => f.leadId === l.id && f.status === "open" && String(f.dueAt).slice(0, 10) <= todayISO)) demo.addSalesFollowup(l.id, todayISO);
  if (typeof storeSoon === "function") storeSoon(); return l;
}
ccStatusTag = (orig => s => { const l = demo.state.leads.find(x => s.open && x.id === s.open.leadId); if (l?.backTag && s.open) return el("span", `برگشت از ${l.backTag}`, "tag cc-tag-due back-tag"); return orig(s); })(ccStatusTag);
saveDoctorForm = (orig => (c, key, data) => { const r = orig(c, key, data); if (key === "surgeon" && /نوبت مطب/.test(data["نتیجه ویزیت جراح"] || "")) { const l = returnToCallCenter(c, "پزشک"); message("admitted-status", l ? `به کال‌سنتر (${l.owner}) برگشت: نیاز به نوبت مطب.` : "لیدی برای برگشت به کال‌سنتر پیدا نشد.", !l); } return r; })(saveDoctorForm);
if (demo.saveRoom && !demo.saveRoom.__back) { const base2 = demo.saveRoom; demo.saveRoom = (caseId, data) => { const r = base2(caseId, data); if (/نوبت مطب/.test(data?.["وضعیت عمل"] || "")) { const c = demo.state.cases.find(x => x.id === caseId); if (c) returnToCallCenter(c, "قوتی"); } return r; }; demo.saveRoom.__back = true; demo.saveRoom.__inst = true; }

// تقویم روزهای جراحی: ورودی تاریخ میلادی مرورگر (تقویم اضافه) پنهان؛ با انتخاب هر روز، همهٔ عمل‌های آن روز (رزرو و انجام‌شده) زیر تقویم.
renderSurgeryCalendar = (orig => function () {
  orig(); const root = byId("surgery-calendar"); if (!root) return;
  const inp = byId("demo-doctor-day"); inp?.closest("label")?.classList.add("hidden-native-date");
  const day = inp?.value; root.querySelector(".surg-day-list")?.remove(); if (!day) return;
  const list = demo.state.surgeries.filter(s => s.date === day || s.actualDate === day).filter(s => s.status !== "cancelled"), box = el("section", undefined, "panel surg-day-list");
  box.append(el("h3", `عمل‌های ${dayLabel(day)}`));
  if (!list.length) box.append(el("p", "در این روز عملی ثبت نشده است.", "muted"));
  else box.append(tagCaseRows(list.map(s => s.caseId), dataTable(["بیمار", "نوع عمل", "بیمارستان", "وضعیت", ""], list.map(s => { const c = demo.state.cases.find(x => x.id === s.caseId), act = el("span", undefined, "row-actions");
    if (s.status === "planned") act.append(action("ثبت کادر و اقلام", () => { const sel = byId("demo-doctor-surgery"); byId("demo-doctor-scope").value = "day"; renderDoctor(); if ([...sel.options].some(o => o.value === s.id)) { sel.value = s.id; doctorSelection(); byId("demo-doctor-form")?.scrollIntoView({ block: "start" }); } else message("demo-doctor-status", "برای این عمل هنوز مالی عمل ثبت نشده است؛ اول در «مالی عمل» ثبت کنید.", true); }, "text-button"));
    if (c) act.append(action("پرونده", () => openCase(c.id), "text-button"));
    return [c ? person(c.personId) : "—", s.type || "—", s.location || "—", s.status === "completed" ? `انجام‌شده${s.actualDate ? ` · ${jalaliText(s.actualDate)}` : ""}` : s.finance || !demo.state.financeWorkflow ? "رزرو" : "رزرو · مالی ثبت نشده", act]; }), "")));
  root.append(box);
})(renderSurgeryCalendar);
document.addEventListener("input", e => { if (e.target?.getAttribute?.("aria-invalid") === "true") e.target.removeAttribute("aria-invalid"); });
// معرف بیمار در پذیرش: کادر تمام‌عرض و فهرست پیشنهاد از بیماران پرونده‌دار (به‌جای datalist سه‌هزارتایی که در مرورگرها خوب کار نمی‌کند).
{
  const box = byId("demo-reception-referrer-text");
  if (box) { box.removeAttribute("list"); box.autocomplete = "off"; let pop = null;
    const close = () => { pop?.remove(); pop = null; };
    const show = () => { const t = normalizeDigits(box.value).trim(); close(); if (t.length < 2) return; const seen = new Set(), hits = [];
      for (const c of demo.state.cases) { const p = demo.people.find(x => x.id === c.personId); if (!p || seen.has(p.id)) continue; if (String(p.name || "").includes(t) || normalizeDigits(String(p.phone || "")).endsWith(t)) { seen.add(p.id); hits.push(p); } if (hits.length >= 10) break; }
      pop = el("div", undefined, "mention-pop ref-pop"); pop.setAttribute("role", "listbox");
      for (const p of hits) { const b = action("", () => { box.value = p.name; box.dispatchEvent(new Event("change", { bubbles: true })); close(); }, "mention-item"); b.append(el("strong", p.name), el("small", p.phone ? `…${faDigits(String(p.phone).slice(-4))}` : "", "muted")); b.addEventListener("mousedown", e => e.preventDefault()); pop.append(b); }
      if (!hits.length) pop.append(el("p", "بیماری با این نام نیست؛ نام معرف را دستی بنویسید.", "muted"));
      document.body.append(pop); const r = box.getBoundingClientRect(); pop.style.top = `${scrollY + r.bottom + 4}px`; pop.style.left = `${Math.max(8, scrollX + r.left)}px`; pop.style.inlineSize = `${Math.max(260, r.width)}px`; };
    box.addEventListener("input", show); box.addEventListener("blur", () => setTimeout(close, 150)); }
}
// روز مطب: بیمار آمپول یا زیبایی بعد از گرفتن خدمت، همان‌جا نوبت هفتهٔ بعدش گذاشته می‌شود (همان ساعت، قابل تغییر در نوبت‌دهی).
function bookNextVisit(a, days = 7) {
  const c = demo.state.cases.find(x => x.id === a.caseId) || demo.state.cases.filter(x => x.personId === a.personId && x.service === a.service).at(-1);
  if (c) beginCaseBooking(c.id, "reception"); else { resetForm(); bookingContext("reception", "پذیرش"); byId("demo-person").value = a.personId; byId("demo-service").value = a.service; }
  const cat = appointmentCategory(a), day = addDays(a.date < todayISO ? todayISO : a.date, days);
  bookingState.category = cat === "beauty" || a.service === "beauty" ? "beauty" : cat; bookingState.day = day; bookingState.month = jalaliMonthStart(day); byId("demo-date").value = day; byId("demo-time").value = a.time || byId("demo-time").value;
  navigateToView("appointments"); renderSlots(); renderBooking(); message("demo-appointment-status", `نوبت بعدی ${person(a.personId)}: ${dayLabel(day)}؛ ساعت را انتخاب و ثبت کنید.`);
}
renderClinicDay = (orig => function () { orig(); for (const card of document.querySelectorAll("#demo-clinic-day-list .clinic-time-card")) { const a = demo.state.appointments.find(x => x.id === card.dataset.appointmentId); if (!a) continue;
  const cat = appointmentCategory(a), received = demo.state.receptions.some(r => r.appointmentId === a.id), served = a.status === "arrived" || received;
  if (!served || !(cat === "ampoule" || cat === "beauty" || a.service === "ampoule" || a.service === "beauty")) continue;
  const next = demo.state.appointments.find(x => x.personId === a.personId && x.date > a.date && x.status === "booked" && x.service === a.service);
  const row = card.querySelector(".clinic-row"); if (next) row.append(el("span", `نوبت بعد: ${dayLabel(next.date)} · ${faDigits(next.time)}`, "tag success"));
  else row.append(action("نوبت هفتهٔ بعد", () => bookNextVisit(a, 7), "refresh-button next-visit-btn")); } })(renderClinicDay);
// توازن پشتیبان‌ها در هر روز عمل: تعداد ثبت هر پشتیبان نباید بیش از یکی با بقیه فرق کند (تعداد زوج = برابر؛ فرد = یکی یک ثبت بیشتر).
roomForm = (orig => function (c) {
  const form = orig(c), lab = t => [...form.querySelectorAll("label.bt-field")].find(l => l.querySelector("span")?.textContent === t), sup = lab("پشتیبان")?.querySelector("select"), date = lab("نوبت عمل")?.querySelector("input"); if (!sup || !date) return form;
  const note = el("small", "", "support-balance-note"); sup.closest("label").append(note);
  const check = () => { note.textContent = ""; note.classList.remove("warn"); let day = ""; try { day = date.value.trim() ? parseSheetDate(date.value) : ""; } catch {} if (!day) return;
    const counts = Object.fromEntries(demo.supportOwners.map(o => [o, 0])); for (const x of demo.state.surgeries) if (x.date === day && x.status !== "cancelled" && x.caseId !== c.id && counts[x.supportOwner] !== undefined) counts[x.supportOwner]++;
    const total = Object.values(counts).reduce((a, b) => a + b, 0) + 1, min = Math.min(...Object.values(counts)), best = Object.entries(counts).filter(([, n]) => n === min).map(([o]) => o);
    note.textContent = `این روز ${faDigits(total)} عمل (${total % 2 ? "فرد" : "زوج"}) · ${Object.entries(counts).map(([o, n]) => `${o} ${faDigits(n)}`).join("، ")}`;
    if (sup.value && counts[sup.value] !== undefined && counts[sup.value] > min) { note.textContent += ` · هشدار: با «${sup.value}» توازن به‌هم می‌خورد؛ پیشنهاد: ${best.join(" یا ")}.`; note.classList.add("warn"); } };
  sup.addEventListener("change", check); date.addEventListener("change", check); check(); return form;
})(roomForm);
