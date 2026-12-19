"use strict";
// تقویم‌های ماه: (۱) تعریف نوبت‌دهی کلینیک با انتخاب چند بخش، (۲) برگزاری جلسات گروهی بعد عمل با پیشنهاد خودکار افراد هر مرحله،
// (۳) فهرست افراد جلسه و پروندهٔ مرحلهٔ هر نفر (آزمایش، نسخهٔ مکمل، نظر پزشک) با بازگشت به همان جلسه.
const DEPT_HUES = ["#0f7a5c", "#2f5fb3", "#6b3fa0", "#a3365a", "#9a4a1c", "#0e7c86", "#b0407a", "#8a6400", "#3d5a80"];
function monthGrid(month, cell) {
  const grid = el("div", undefined, "mcal"); for (const w of WEEKDAYS) grid.append(el("span", w, "mcal-wd"));
  const days = jalaliMonthDays(month); for (let k = 0; k < persianWeekday(days[0]); k++) grid.append(el("span", "", "mcal-blank"));
  for (const d of days) grid.append(cell(d)); return grid;
}
function monthNav(state, rerender) {
  const nav = el("div", undefined, "mcal-nav");
  nav.append(action("ماه قبل", () => { state.month = jalaliMonthStart(addDays(state.month, -1)); rerender(); }, "text-button"), el("strong", jalaliMonthName(state.month)), action("ماه بعد", () => { state.month = jalaliMonthStart(addDays(state.month, 32)); rerender(); }, "text-button"), action("امروز", () => { state.month = jalaliMonthStart(todayISO); rerender(); }, "text-button"));
  return nav;
}

// ── ۱. تعریف نوبت‌دهی: تقویم ماه با انتخاب چند بخش و چند روز ─────────────────
const WD_NAMES = ["شنبه", "یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه"];
renderSchedule = (orig => function () {
  schedState.picks ||= new Set(); schedState.showSurg ??= false;
  orig(); const root = byId("schedule-root"); if (!root) return;
  const sch = demo.state.bookingSchedule || { rows: [], closed: [] }, deps = [...new Set([...demo.receptionCatalog.departments.map(d => d.name), ...sch.rows.map(r => r.department).filter(Boolean)])];
  schedState.month ||= jalaliMonthStart(todayISO); schedState.deps ||= new Set(deps);
  const hue = dep => DEPT_HUES[Math.max(0, deps.indexOf(dep)) % DEPT_HUES.length], picks = [...schedState.picks].sort(), pickWd = new Set(picks.map(d => persianWeekday(d)));
  root.querySelector(".sched-week")?.remove(); // نوار قدیمی با تاریخ هفتهٔ جاری؛ تقویم ماه جایش را گرفته
  const box = el("section", undefined, "panel sched-month"); box.append(el("h3", "تقویم ماه نوبت‌دهی"), el("p", "بخش‌ها را انتخاب کنید تا ساعت‌های تعریف‌شدهٔ همان بخش‌ها روی روزهای ماه بیاید. هر تعداد روز را با کلیک انتخاب کنید (دوباره کلیک = برداشتن)؛ ردیف تازه برای همهٔ روزهای انتخابی ساخته می‌شود.", "muted"));
  const chips = el("div", undefined, "dept-chips"); chips.setAttribute("aria-label", "بخش‌ها");
  for (const dep of ["", ...deps]) { const on = dep === "" ? schedState.deps.size === deps.length : schedState.deps.has(dep), b = action(dep || "همهٔ بخش‌ها", () => { if (dep === "") schedState.deps = new Set(on ? [] : deps); else on ? schedState.deps.delete(dep) : schedState.deps.add(dep); renderSchedule(); }, `dept-chip${on ? " on" : ""}`); if (dep) b.style.setProperty("--hue", hue(dep)); b.setAttribute("aria-pressed", String(on)); chips.append(b); }
  const sg = action(schedState.showSurg ? "پنهان کردن روزهای عمل" : "نمایش روزهای عمل", () => { schedState.showSurg = !schedState.showSurg; renderSchedule(); }, "text-button");
  box.append(chips, monthNav(schedState, renderSchedule), sg);
  const rowsFor = d => sch.rows.filter(r => r.weekday === persianWeekday(d) && (!r.department ? schedState.deps.size === deps.length : schedState.deps.has(r.department))).sort((a, b) => a.start.localeCompare(b.start));
  box.append(monthGrid(schedState.month, d => { const closed = sch.closed.includes(d), list = closed ? [] : rowsFor(d), surg = schedState.showSurg && demo.state.surgeryDays.includes(d);
    const c = action("", () => { schedState.picks.has(d) ? schedState.picks.delete(d) : schedState.picks.add(d); schedState.pick = [...schedState.picks].sort().at(-1) || null; schedState.edit = null; schedState.day = null; renderSchedule(); }, `mcal-day${d === todayISO ? " today" : ""}${d < todayISO ? " past" : ""}${closed ? " closed" : ""}${schedState.picks.has(d) ? " picked" : ""}`);
    c.dataset.day = d; c.setAttribute("aria-pressed", String(schedState.picks.has(d))); c.append(el("b", faDigits(Number(sheetDate(d).slice(8))), "mcal-num"));
    if (closed) c.append(el("span", "تعطیل", "mcal-tag closed"));
    if (surg) c.append(el("span", `روز عمل${demo.state.surgeryDayHospitals?.[d] ? ` · ${demo.state.surgeryDayHospitals[d]}` : ""}`, "mcal-tag surg"));
    for (const r of list.slice(0, 4)) { const it = el("span", `${faDigits(r.start)} ${r.department || "همه"} · ${r.doctor.replace("دکتر ", "د. ")}`, "mcal-item"); it.style.setProperty("--hue", hue(r.department)); c.append(it); }
    if (list.length > 4) c.append(el("span", `و ${faDigits(list.length - 4)} ردیف دیگر`, "mcal-more"));
    c.setAttribute("aria-label", `${dayLabel(d)}${closed ? " · تعطیل" : ` · ${faDigits(list.length)} ردیف`}`); return c; }));
  if (picks.length) { const panel = el("div", undefined, "sched-day-panel"), allClosed = picks.every(d => sch.closed.includes(d));
    panel.append(el("strong", `${faDigits(picks.length)} روز انتخاب شده: ${picks.slice(0, 6).map(d => dayLabel(d).split("،")[0]).join("، ")}${picks.length > 6 ? " …" : ""}`),
      action("ردیف تازه برای این روزها", () => { schedState.edit = null; renderSchedule(); setTimeout(() => byId("schedule-root")?.querySelector("form")?.scrollIntoView({ block: "start" }), 30); }, "refresh-button"),
      action(allClosed ? "برداشتن تعطیلی" : "تعطیل کردن این روزها", () => { try { demo.setBookingSchedule({ rows: sch.rows, closed: allClosed ? sch.closed.filter(x => !picks.includes(x)) : [...new Set([...sch.closed, ...picks])] }); renderSchedule(); if (typeof storeSoon === "function") storeSoon(); } catch (e) { message("schedule-status", e.message, true); } }, "text-button"),
      action("پاک کردن انتخاب", () => { schedState.picks.clear(); schedState.pick = null; renderSchedule(); }, "text-button"));
    box.append(panel); }
  root.prepend(box);
  // جدول هفتگی فقط ردیف‌های روزهای هفتهٔ انتخابی را نشان می‌دهد (بدون انتخاب: همه)
  const table = root.querySelector(".list-table table"); if (table && picks.length) { const names = new Set([...pickWd].map(i => WD_NAMES[i])); for (const tr of table.querySelectorAll("tbody tr")) if (!tr.querySelector(".bt-empty") && !names.has(tr.firstElementChild?.textContent)) tr.hidden = true; table.closest(".list-table").before(el("p", `ردیف‌های ${[...names].join("، ")}`, "muted")); }
  // فرم: روز هفته چندانتخابی (پیش‌فرض: روزهای هفتهٔ تاریخ‌های انتخابی)؛ ثبت = یک ردیف برای هر روز هفته
  const form = [...root.querySelectorAll("form")].find(f => f.querySelector("legend")?.textContent.match(/ردیف/)); if (!form || schedState.edit) return;
  const lab = t => [...form.querySelectorAll("label.bt-field, .bt-field")].find(l => l.querySelector("span")?.textContent === t), wdSel = lab("روز هفته")?.querySelector("select"); if (!wdSel) return;
  const grp = el("div", undefined, "check-grid wd-multi"); WD_NAMES.forEach((n, i) => { const l = el("label"), c = el("input"); c.type = "checkbox"; c.value = String(i); c.checked = pickWd.size ? pickWd.has(i) : String(i) === wdSel.value; l.append(c, document.createTextNode(n)); grp.append(l); });
  const holder = lab("روز هفته"); holder.replaceChildren(el("span", "روزهای هفته"), grp);
  form.addEventListener("submit", ev => { const days = [...grp.querySelectorAll("input:checked")].map(i => Number(i.value)); if (days.length < 1) { ev.preventDefault(); ev.stopImmediatePropagation(); message("schedule-status", "دست‌کم یک روز هفته را انتخاب کنید.", true); return; }
    wdSel.value = String(days[0]); if (days.length === 1) return; ev.preventDefault(); ev.stopImmediatePropagation();
    try { const get = t => lab(t)?.querySelector("input, select"), svc = [...(lab("خدمات این ردیف (اختیاری)")?.querySelectorAll("input:checked") || [])].map(i => i.value), base = { doctor: get("پزشک").value, department: get("بخش").value, services: svc, start: normalizeDigits(get("ساعت شروع").value).trim(), end: normalizeDigits(get("ساعت پایان").value).trim(), slot: Number(get("طول هر نوبت (دقیقه)").value), capacity: Number(get("ظرفیت هر نوبت").value) };
      demo.setBookingSchedule({ rows: [...sch.rows, ...days.map(w => ({ ...base, weekday: w }))], closed: sch.closed }); schedState.edit = null; renderSchedule(); message("schedule-status", `${faDigits(days.length)} ردیف برای ${days.map(i => WD_NAMES[i]).join("، ")} ثبت شد.`); if (typeof storeSoon === "function") storeSoon(); } catch (e) { message("schedule-status", e.message, true); } }, true);
})(renderSchedule);

// ── ۲ و ۳. جلسات گروهی بعد عمل: تقویم ماه، تعریف جلسه، فهرست افراد و پروندهٔ مرحله ───
const GS_KEY = { 14: "2w", 45: "6w", 90: "3m", 180: "6m", 270: "9m", 365: "12m" };
const GS_FU = { 14: "ویزیت دو هفته", 45: "ویزیت یک‌ونیم ماه", 90: "ویزیت سه ماه", 180: "ویزیت شش ماه", 270: "ویزیت نه ماه", 365: "ویزیت یک‌سال" };
const gsCal = { month: null, pick: null, open: null, person: null, stage: "" };
const gsList = () => (demo.state.plannedSessions ||= []);
const gsStages = () => [...pa.sessionStages, ...(pa.sessionStages.some(([d]) => d === 365) ? [] : [[365, "یک سال"]])];
// فهرست کامل افراد مرحله: همهٔ عمل‌شده‌هایی که این مرحله را هنوز نگذرانده‌اند، به ترتیب نزدیکی موعد به روز جلسه؛ «نزدیک» = تا ۱۰ روز فاصله.
function gsSuggest(date, days, nearOnly = true) {
  const out = [];
  for (const x of demo.state.surgeries.filter(x => x.status === "completed" && pa.isObesity(x.type))) { const c = demo.state.cases.find(k => k.id === x.caseId); if (!c) continue;
    const due = addDays(x.actualDate || x.date, Number(days)), gap = Math.round((Date.parse(due) - Date.parse(date)) / 864e5), f = demo.state.followups.find(k => k.caseId === c.id && k.label === GS_FU[days]);
    if ((!nearOnly || Math.abs(gap) <= 10) && f?.status !== "done" && !gsList().some(s => s.stage === Number(days) && s.members.some(m => m.caseId === c.id))) out.push({ caseId: c.id, personId: c.personId, surgery: x.actualDate || x.date, due, gap }); }
  return out.sort((a, b) => Math.abs(a.gap) - Math.abs(b.gap));
}
function gsAttend(s, m, value) {
  (s.attendance ||= {})[m.caseId] = value; const f = demo.state.followups.find(x => x.caseId === m.caseId && x.label === GS_FU[s.stage] && x.status !== "done"), c = demo.state.cases.find(k => k.id === m.caseId), label = gsStages().find(([d]) => d === s.stage)?.[1] || "";
  if (f && value) { f.status = "done"; f.missed = value === "absent"; f.doneAt = demo.now(); f.result = `جلسهٔ گروهی ${label} · ${({ inperson: "حضوری", online: "آنلاین", absent: "شرکت نکرد" })[value]}`; c?.history.push({ at: demo.now(), text: `${GS_FU[s.stage]}: ${f.result}` }); }
  if (typeof storeSoon === "function") storeSoon();
}
renderGroupSessions = (orig => function () {
  const root = byId("groupsessions-root"); if (!root) return;
  if (sessionsState.open) return orig(); // جلسهٔ خودکار هفتگی (روش قبلی) همچنان باز می‌شود
  root.replaceChildren(); gsCal.month ||= jalaliMonthStart(todayISO);
  const say = (t, bad) => message("groupsessions-status", t, bad);
  // پروندهٔ مرحلهٔ یک نفر از داخل جلسه
  const cur = gsCal.open && gsList().find(s => s.id === gsCal.open);
  if (cur && gsCal.person) { const c = demo.state.cases.find(k => k.id === gsCal.person), label = gsStages().find(([d]) => d === cur.stage)?.[1] || "";
    root.append(action(`بازگشت به جلسهٔ ${label} · ${dayLabel(cur.date)}`, () => { gsCal.person = null; renderGroupSessions(); }, "text-button cc-back"));
    const rec = el("article", undefined, "panel cc-record bt-form gs-person"); rec.append(recordHead(person(c.personId), `جلسهٔ ${label} · ${dayLabel(cur.date)}`, el("span", label, "tag cc-tag-follow")));
    if (GS_KEY[cur.stage]) postopUi[c.id] = GS_KEY[cur.stage];
    rec.append(postopStagesBox(c)); const bar = el("div", undefined, "bt-actions cc-actions"); bar.append(action("پروندهٔ کامل بیمار", () => openCase(c.id), "text-button")); rec.append(bar); root.append(rec); return; }
  if (cur) { const label = gsStages().find(([d]) => d === cur.stage)?.[1] || "";
    root.append(action("بازگشت به تقویم جلسات", () => { gsCal.open = null; renderGroupSessions(); }, "text-button cc-back"));
    const rec = el("article", undefined, "panel cc-record bt-form gs-session"), held = !!cur.held; rec.append(recordHead(`جلسهٔ ${label}`, `${dayLabel(cur.date)} · ${faDigits(cur.time)} · ${cur.mode} · ${faDigits(cur.members.length)} نفر`, el("span", held ? "برگزار شده" : "برگزارنشده", `tag ${held ? "success" : "cc-tag-new"}`)));
    const sec = section(rec, "افراد جلسه", "روی نام هر نفر بزنید تا آزمایش، نسخهٔ مکمل و نظر پزشک همین مرحله‌اش را ببینید و ثبت کنید.");
    const list = el("ol", undefined, "gs-members");
    for (const m of cur.members) { const c = demo.state.cases.find(k => k.id === m.caseId), st = c?.postopStages?.[GS_KEY[cur.stage]], li = el("li"), who = el("div", undefined, "gs-who");
      who.append(action(person(m.personId), () => { gsCal.person = m.caseId; renderGroupSessions(); window.scrollTo({ top: 0 }); }, "row-open"), el("small", `عمل ${jalaliText(m.surgery)} · موعد ${jalaliText(m.due)}`, "muted"));
      const facts = el("div", undefined, "gs-facts"); for (const [t, ok] of [["آزمایش", st?.labs?.length || st?.files?.length], ["نسخه", st?.rx?.some(r => r.dose || r.count)], ["نظر پزشک", st?.opinion]]) facts.append(el("span", t, `gs-fact${ok ? " ok" : ""}`));
      const sel = el("select"); options(sel, [{ id: "", name: "حضور ثبت نشده" }, { id: "inperson", name: "حضوری" }, { id: "online", name: "آنلاین" }, { id: "absent", name: "شرکت نکرد" }], cur.attendance?.[m.caseId] || ""); sel.setAttribute("aria-label", `حضور ${person(m.personId)}`);
      sel.addEventListener("change", () => { gsAttend(cur, m, sel.value); say(`${person(m.personId)} ثبت شد.`); });
      const rm = held ? el("span") : action("حذف از جلسه", () => { cur.members = cur.members.filter(x => x !== m); renderGroupSessions(); if (typeof storeSoon === "function") storeSoon(); }, "text-button");
      li.append(who, facts, sel, rm); list.append(li); }
    if (!cur.members.length) list.append(el("li", "هنوز کسی در این جلسه نیست.", "muted"));
    sec.append(list);
    if (!held) { const extra = gsSuggest(cur.date, cur.stage, false); if (extra.length) { const add = el("div", undefined, "gs-add"); add.append(el("small", "پیشنهاد برای افزودن:", "muted")); for (const x of extra.slice(0, 12)) add.append(action(`${person(x.personId)} · موعد ${jalaliText(x.due)}`, () => { cur.members.push(x); renderGroupSessions(); if (typeof storeSoon === "function") storeSoon(); }, "dept-chip")); sec.append(add); } }
    const ck = el("fieldset", undefined, "bt-section"), ul = el("ul", undefined, "checklist"); ck.append(el("legend", "چک‌لیست جلسه")); cur.checks ||= pa.sessionChecklist.map(() => false);
    pa.sessionChecklist.forEach((t, i) => { const li = el("li", undefined, cur.checks[i] ? "done" : ""), l = el("label"), b = el("input"); b.type = "checkbox"; b.checked = cur.checks[i]; b.disabled = held; b.addEventListener("change", () => { cur.checks[i] = b.checked; renderGroupSessions(); if (typeof storeSoon === "function") storeSoon(); }); l.append(b, el("span", t)); li.append(l); ul.append(li); });
    ck.append(ul); rec.append(ck);
    if (!held) { const bar = el("div", undefined, "bt-actions cc-actions"); bar.append(action("برگزار شد", () => { if (cur.checks.some(x => !x)) { say("پیش از «برگزار شد» همهٔ موارد چک‌لیست را تیک بزنید.", true); return; } cur.held = true; cur.heldAt = demo.now(); renderGroupSessions(); say("جلسه برگزارشده ثبت شد."); if (typeof storeSoon === "function") storeSoon(); }), action("حذف جلسه", () => askThen({ title: "جلسه حذف شود؟", body: "جلسه و فهرست شرکت‌کنندگانش از تقویم برداشته می‌شود.", ok: "حذف جلسه", undo: ["plannedSessions"], done: "جلسه حذف شد." }, () => { demo.state.plannedSessions = gsList().filter(s => s !== cur); gsCal.open = null; renderGroupSessions(); if (typeof storeSoon === "function") storeSoon(); }), "text-button")); rec.append(bar); }
    root.append(rec); return; }
  // گام ۱: نوع جلسه. گام ۲: روز و ساعت ثابت همان مرحله (قابل تغییر). گام ۳: تقویمی که روزهای همان مرحله را با تعداد افراد نزدیک موعد نشان می‌دهد. گام ۴: کلیک روی روز = فهرست افراد.
  const times = (demo.state.groupSessionTimes ||= {}), stageName = d => gsStages().find(([x]) => x === d)?.[1] || "", st = gsCal.stage ? Number(gsCal.stage) : 0;
  const box = el("section", undefined, "panel sched-month gs-month");
  const s1 = el("div", undefined, "gs-step"); s1.append(el("strong", "۱. نوع جلسه را انتخاب کنید"));
  const chips = el("div", undefined, "dept-chips"); for (const [dd, l] of gsStages()) { const n = gsSuggest(todayISO, dd, false).filter(x => Math.abs(x.gap) <= 21).length, b = action(`جلسهٔ ${l}${n ? ` · ${faDigits(n)} نفر در راه` : ""}`, () => { gsCal.stage = String(dd); gsCal.pick = null; renderGroupSessions(); }, `dept-chip${st === dd ? " on" : ""}`); b.setAttribute("aria-pressed", String(st === dd)); chips.append(b); }
  s1.append(chips); box.append(s1);
  if (!st) { box.append(el("p", "بعد از انتخاب نوع جلسه، روزهای مناسب همان مرحله در تقویم پررنگ می‌شود.", "muted")); const all = gsList().filter(x => x.date >= todayISO).sort((a, b) => a.date.localeCompare(b.date)); if (all.length) box.append(el("strong", "جلسه‌های پیش رو"), dataTable(["روز", "جلسه", "ساعت", "افراد", ""], all.slice(0, 20).map(x => [dayLabel(x.date), stageName(x.stage), faDigits(x.time), faDigits(x.members.length), action("باز کردن", () => { gsCal.open = x.id; gsCal.person = null; renderGroupSessions(); }, "text-button")]), "")); root.append(box); return finishOld(); }
  const t = times[st] || {}, s2 = el("div", undefined, "gs-step gs-setting"), wd = el("select"), tm = el("input"), md = el("select");
  options(wd, WD_NAMES.map((n, i) => ({ id: String(i), name: n })), String(t.weekday ?? 3)); tm.value = t.time || "18:00"; tm.inputMode = "numeric"; tm.maxLength = 5; options(md, ["آنلاین و حضوری", "آنلاین", "حضوری"], t.mode || "آنلاین و حضوری");
  for (const [x, n] of [[wd, "روز ثابت"], [tm, "ساعت"], [md, "نوع برگزاری"]]) x.setAttribute("aria-label", `${n} جلسهٔ ${stageName(st)}`);
  s2.append(el("strong", `۲. جلسهٔ ${stageName(st)} معمولاً`), wd, el("span", "ساعت"), tm, md, action("ذخیره", () => { const tt = normalizeDigits(tm.value).trim(); if (!/^\d{1,2}:\d{2}$/.test(tt)) { say("ساعت را مثل ۱۸:۰۰ بنویسید.", true); return; } times[st] = { weekday: Number(wd.value), time: tt, mode: md.value }; renderGroupSessions(); say("روز و ساعت این مرحله ذخیره شد."); if (typeof storeSoon === "function") storeSoon(); }, "text-button"));
  box.append(s2, el("strong", "۳. روز جلسه را از تقویم انتخاب کنید (روزهای پررنگ = روز ثابت این مرحله)"), monthNav(gsCal, renderGroupSessions));
  const fixedWd = t.weekday ?? 3;
  box.append(monthGrid(gsCal.month, d => { const list = gsList().filter(x => x.date === d), mine = list.filter(x => x.stage === st), near = d >= todayISO && persianWeekday(d) === fixedWd ? gsSuggest(d, st, true).length : 0;
    const c = action("", () => { gsCal.pick = gsCal.pick === d ? null : d; renderGroupSessions(); setTimeout(() => byId("groupsessions-root")?.querySelector(".gs-new")?.scrollIntoView({ block: "start" }), 30); }, `mcal-day${d === todayISO ? " today" : ""}${d < todayISO ? " past" : ""}${gsCal.pick === d ? " picked" : ""}${persianWeekday(d) === fixedWd && d >= todayISO ? " gs-fixed" : ""}`);
    c.dataset.day = d; c.append(el("b", faDigits(Number(sheetDate(d).slice(8))), "mcal-num"));
    if (near && !mine.length) c.append(el("span", `${faDigits(near)} نفر موعد نزدیک`, "mcal-item gs-near-chip"));
    for (const x of list) { const it = el("span", `${stageName(x.stage)} · ${faDigits(x.time)} · ${faDigits(x.members.length)} نفر`, `mcal-item gs-chip${x.held ? " held" : ""}${x.stage === st ? "" : " other"}`); it.setAttribute("role", "button"); it.tabIndex = 0; const go = ev => { ev.stopPropagation(); gsCal.open = x.id; gsCal.person = null; renderGroupSessions(); }; it.addEventListener("click", go); it.addEventListener("keydown", ev => { if (ev.key === "Enter") go(ev); }); c.append(it); }
    return c; }));
  if (gsCal.pick) { const d = gsCal.pick, form = el("form", undefined, "panel cc-record bt-form gs-new"), g = section(form, `۴. جلسهٔ ${stageName(st)} · ${dayLabel(d)}`, "افراد این مرحله؛ نزدیک‌ترین موعدها از قبل تیک خورده‌اند.");
    const tm2 = el("input"); tm2.maxLength = 5; tm2.inputMode = "numeric"; tm2.value = t.time || "18:00"; field(g, "ساعت", tm2); const md2 = el("select"); options(md2, ["آنلاین و حضوری", "آنلاین", "حضوری"], t.mode || "آنلاین و حضوری"); field(g, "نوع برگزاری", md2);
    if (persianWeekday(d) !== fixedWd) g.append(el("p", `روز ثابت این مرحله ${WD_NAMES[fixedWd]} است ولی ${dayLabel(d).split("،")[0]} را انتخاب کرده‌اید.`, "data-message warning gs-warn"));
    const sug = gsSuggest(d, st, false), holder = el("div", undefined, "list-table"), table = el("table", undefined, "bt-table gs-cand-table"), th = el("thead"), hr = el("tr"), tb = el("tbody"); for (const h of ["", "بیمار", "تاریخ عمل", "موعد مرحله", "فاصله"]) hr.append(el("th", h)); th.append(hr); table.append(th, tb);
    for (const x of sug) { const tr = el("tr"), cb = el("input"); cb.type = "checkbox"; cb.value = x.caseId; cb.checked = Math.abs(x.gap) <= 7; cb._x = x; cb.setAttribute("aria-label", `انتخاب ${person(x.personId)}`); const c0 = el("td"); c0.append(cb); tr.append(c0, el("td", person(x.personId), "gs-name"), el("td", jalaliText(x.surgery)), el("td", jalaliText(x.due)), el("td", x.gap === 0 ? "همان روز" : `${faDigits(Math.abs(x.gap))} روز ${x.gap > 0 ? "بعد" : "قبل"}`, Math.abs(x.gap) <= 10 ? "gs-near" : "gs-far")); tr.addEventListener("click", ev => { if (ev.target.tagName !== "INPUT") cb.click(); }); tb.append(tr); }
    if (!sug.length) { const tr = el("tr"), td = el("td", "بیماری برای این مرحله باقی نمانده است.", "bt-empty"); td.colSpan = 5; tr.append(td); tb.append(tr); }
    holder.append(table); g.append(holder);
    actionsBar(form, submitButton("ثبت جلسه"), action("انصراف", () => { gsCal.pick = null; renderGroupSessions(); }, "text-button"));
    form.addEventListener("submit", e => { e.preventDefault(); const tt = normalizeDigits(tm2.value).trim(); if (!/^\d{1,2}:\d{2}$/.test(tt)) { say("ساعت را مثل ۱۸:۰۰ بنویسید.", true); return; }
      const members = [...holder.querySelectorAll("input:checked")].map(b => { const { gap, ...m } = b._x; return m; });
      const x = { id: `gsp-${globalThis.clinicId ? globalThis.clinicId(() => gsList().length + 1) : gsList().length + 1}`, date: d, time: tt, mode: md2.value, stage: st, members, attendance: {}, checks: pa.sessionChecklist.map(() => false), held: false, by: typeof staffName === "function" ? staffName(internal.me) : "", at: demo.now() };
      gsList().push(x); gsCal.pick = null; gsCal.open = x.id; renderGroupSessions(); say(`جلسهٔ ${stageName(st)} با ${faDigits(members.length)} نفر ثبت شد.`); if (typeof storeSoon === "function") storeSoon(); });
    box.append(form); }
  root.append(box); finishOld();
  function finishOld() { // روش قبلی (گروه‌های خودکار هفتگی) زیر تقویم
    const old = el("details", undefined, "auto-fields gs-auto"); old.append(el("summary", "گروه‌های خودکار هفتگی (روش قبلی)")); const tmp = el("div"); tmp.id = "groupsessions-root"; root.id = "groupsessions-root-cal"; root.append(old); old.append(tmp); orig(); tmp.id = ""; root.id = "groupsessions-root"; }
})(renderGroupSessions);

// ── ۷. «برنامهٔ من»: همهٔ کارهای تاریخ‌دار هر نفر از کل پنل روی تقویم ماه، و افزودن کار شخصی روی هر روز ─────
const agState = { month: null, pick: null };
const AG_KINDS = { personal: ["کار شخصی", "#1f3a60"], task: ["کار", "#2f5fb3"], letter: ["نامه", "#6b3fa0"], reminder: ["یادآوری", "#8a6400"], referral: ["ارجاع", "#a3365a"], lead: ["پیگیری لید", "#0f7a5c"], postop: ["ویزیت بعد عمل", "#0e7c86"], session: ["جلسهٔ گروهی", "#0e7c86"], nutrition: ["ویزیت تغذیه", "#9a4a1c"], surgery: ["عمل", "#9a4a1c"] };
// هر تاریخ (میلادی، میلادی با ساعت، شمسی واردشده از شیت و میزیتو) به روز میلادی تهران؛ نامعتبر ← خالی.
function agDay(x) {
  const v = normalizeDigits(String(x || "").trim()); if (!v) return "";
  if (/^\d{4}-\d\d-\d\d$/.test(v)) return v;
  if (/^\d{4}-\d\d-\d\dT/.test(v)) { try { return tehranDay(v); } catch { return v.slice(0, 10); } }
  if (/^1[34]\d\d[\/-]\d{1,2}[\/-]\d{1,2}/.test(v)) { try { return parseSheetDate(v.split(/\s/)[0]); } catch { return ""; } }
  return "";
}
function agendaItems(me) {
  const myName = staffName(me), unit = staff.find(s => s.id === me)?.unit || "", out = [], tday = iso => { try { return tehranDay(iso); } catch { return String(iso).slice(0, 10); } };
  for (const p of (demo.state.myAgenda ||= {})[me] || []) out.push({ kind: "personal", date: agDay(p.date), time: p.time, text: p.text, done: p.done, own: p });
  // کار امور اداری: باز کردن خود همان کار (ویرایش)، نه فهرست کلی.
  for (const t of tasks) if (t.assignees?.includes(me) && agDay(t.deadline)) out.push({ kind: "task", date: agDay(t.deadline), text: t.title, done: t.status === "done", task: t, go: () => openTask(t.id) });
  // نامهٔ انجام‌شده یا بایگانی‌شده دیگر کار باز نیست.
  for (const l of internal.letters) if (agDay(l.dueDate) && (l.to?.includes(me) || l.parafTo?.includes(me))) out.push({ kind: "letter", date: agDay(l.dueDate), text: l.subject, done: !!(l.archivedBy?.includes(me) || l.done), go: () => { lettersState.open = l.id; navigateToView("letters"); } });
  for (const p of internal.plans || []) if (p.owner === me) for (const r of p.reminders || []) out.push({ kind: "reminder", date: agDay(r.at), time: String(r.at).slice(11, 16), text: r.text, done: r.fired || p.status === "done", go: () => navigateToView("planner") });
  // ارجاع موعد ندارد: تاریخ ثبت، تاریخ «عقب‌افتادگی» نیست؛ ارجاع باز کار امروز است.
  for (const r of typeof deptReferrals === "function" ? deptReferrals() : []) if ((r.assignee ? r.assignee === me : r.to === unit) && r.status === "open") out.push({ kind: "referral", date: todayISO, text: `${person(r.personId)} · ${r.reason}`, go: () => { refState.open = r.id; navigateToView("referrals"); } });
  for (const f of demo.state.salesFollowups) { if (f.status !== "open") continue; const l = demo.state.leads.find(x => x.id === f.leadId); if (l?.owner === myName) out.push({ kind: "lead", date: tday(f.dueAt), text: `${person(l.personId)} · پیگیری ${faDigits(f.attempt)}`, go: () => openOperatorLead(l, "myagenda") }); }
  for (const f of demo.state.followups) if (f.owner === myName && f.status !== "done") out.push({ kind: "postop", date: agDay(f.dueDate), text: `${person(demo.state.cases.find(c => c.id === f.caseId)?.personId)} · ${f.label}`, go: () => openPostopStage(f.caseId) });
  if (["support", "nutrition"].includes(unit)) for (const s of demo.state.plannedSessions || []) out.push({ kind: "session", date: s.date, time: s.time, text: `جلسهٔ گروهی · ${faDigits(s.members.length)} نفر`, done: s.held, go: () => { gsCal.open = s.id; gsCal.person = null; navigateToView("groupsessions"); renderGroupSessions(); } });
  if (unit === "nutrition") for (const v of demo.state.nutritionVisits) if (v.status === "open" && v.dueDate) out.push({ kind: "nutrition", date: v.dueDate, text: person(v.personId), go: () => { nutritionState.open = v.id; navigateToView("nutrition"); } });
  if (["room", "management"].includes(unit)) for (const s of demo.state.surgeries) if (s.status === "planned") out.push({ kind: "surgery", date: s.date, text: `${person(demo.state.cases.find(c => c.id === s.caseId)?.personId)} · ${s.type}`, go: () => openUnifiedRoom(s.caseId) });
  return out.filter(x => x.date && /^\d{4}-\d\d-\d\d$/.test(x.date)).sort((a, b) => (a.date + (a.time || "")).localeCompare(b.date + (b.time || "")));
}
// موضوع شخصی با چک‌لیست زیرش: تیک موضوع، ویرایش (عنوان، روز، ساعت)، افزودن و تیک موارد، حذف. در تقویم و در «کارهای خودم».
function agSave() { if (typeof storeSoon === "function") storeSoon(); }
function agOwnRow(own, me, rerender, opts = {}) {
  const li = el("li", undefined, `ag-own${own.done ? " done" : ""}`), list = ((demo.state.myAgenda ||= {})[me] ||= []);
  own.checklist ||= [];
  const head = el("div", undefined, "ag-own-head"), box = el("input"); box.type = "checkbox"; box.checked = !!own.done; box.setAttribute("aria-label", `انجام شد: ${own.text}`);
  box.addEventListener("change", () => { own.done = box.checked; if (own.done) own.checklist.forEach(i => i.done = true); agSave(); rerender(); });
  const n = own.checklist.length, k = own.checklist.filter(i => i.done).length;
  const title = el("button", undefined, "ag-own-title"); title.type = "button"; title.append(el("b", own.text)); title.setAttribute("aria-expanded", "false");
  const meta = el("small", [opts.showDate ? (own.date < todayISO && !own.done ? `عقب‌افتاده · ${jalaliText(own.date)}` : own.date === todayISO ? "امروز" : jalaliText(own.date)) : "", own.time ? faDigits(own.time) : "", n ? `${faDigits(k)} از ${faDigits(n)} مورد` : ""].filter(Boolean).join(" · "), own.date < todayISO && !own.done ? "late" : "muted");
  head.append(box, title, meta); li.append(head);
  const body = el("div", undefined, "ag-own-body"); body.hidden = !opts.open;
  title.addEventListener("click", () => { body.hidden = !body.hidden; title.setAttribute("aria-expanded", String(!body.hidden)); });
  // چک‌لیست
  const ul = el("ul", undefined, "ag-check");
  for (const it of own.checklist) { const r = el("li", undefined, it.done ? "done" : ""), l = el("label"), c = el("input"); c.type = "checkbox"; c.checked = !!it.done;
    c.addEventListener("change", () => { it.done = c.checked; own.done = own.checklist.length > 0 && own.checklist.every(i => i.done); agSave(); rerender(); });
    l.append(c, el("span", it.text)); r.append(l, action("حذف", () => { own.checklist = own.checklist.filter(x => x !== it); agSave(); rerender(); }, "text-button ag-x")); ul.append(r); }
  const add = el("form", undefined, "ag-check-add"), inp = textInput("", 150); inp.placeholder = "مورد تازهٔ چک‌لیست"; inp.setAttribute("aria-label", `مورد تازه برای ${own.text}`); inp.required = true;
  add.append(inp, submitButton("افزودن مورد")); add.addEventListener("submit", e => { e.preventDefault(); const t = inp.value.trim(); if (!t) return; own.checklist.push({ id: `chk-${Date.now().toString(36)}`, text: t, done: false }); own.done = false; agSave(); rerender(); });
  // ویرایش موضوع
  const ed = el("form", undefined, "ag-edit"), tx = textInput(own.text, 200), dt = dateInput(own.date), tm = textInput(own.time || "", 5);
  tx.setAttribute("aria-label", "عنوان موضوع"); dt.setAttribute("aria-label", "روز"); tm.setAttribute("aria-label", "ساعت"); tm.placeholder = "ساعت"; tm.inputMode = "numeric";
  const msg = el("small", "", "late");
  ed.append(tx, dt, tm, submitButton("ثبت تغییر"), action("حذف موضوع", () => { if (!confirm(`«${own.text}» حذف شود؟`)) return; demo.state.myAgenda[me] = list.filter(x => x !== own); agSave(); rerender(); }, "text-button danger"), msg);
  ed.addEventListener("submit", e => { e.preventDefault(); try { const t = normalizeDigits(tm.value).trim(); if (t && !/^\d{1,2}:\d{2}$/.test(t)) throw new Error("ساعت را مثل ۰۹:۳۰ بنویسید."); if (!tx.value.trim()) throw new Error("عنوان خالی است."); own.text = tx.value.trim(); own.date = readDate(dt) || own.date; own.time = t; agSave(); rerender(); } catch (err) { msg.textContent = err.message; } });
  body.append(ul, add, ed); li.append(body);
  return li;
}
function openDeskAgenda() {
  const dialog = el("dialog", undefined, "desk-agenda-panel");
  dialog.setAttribute("aria-label", "تقویم من");
  const panel = el("div"); panel.id = "desk-agenda-root";
  dialog.append(action("بستن تقویم", () => dialog.close(), "p-btn"), panel);
  document.body.append(dialog);
  dialog.addEventListener("close", () => dialog.remove(), {once:true});
  document.addEventListener("clinic:view", () => { if (dialog.open) dialog.close(); }, {once:true});
  dialog.showModal(); renderMyAgenda();
}
function renderMyAgenda() {
  const root = byId("desk-agenda-root") || byId("myagenda-root"); if (!root) return; root.replaceChildren(); agState.month ||= jalaliMonthStart(todayISO);
  const me = internal.me, items = agendaItems(me), mine = ((demo.state.myAgenda ||= {})[me] ||= []);
  const box = el("section", undefined, "panel sched-month agenda"); box.append(el("p", `کارهای تاریخ‌دار ${staffName(me)} از همهٔ بخش‌های پنل. روی هر روز بزنید تا کارهای همان روز را ببینید یا کار تازه اضافه کنید.`, "muted"), monthNav(agState, renderMyAgenda));
  const legend = el("div", undefined, "dept-chips"); for (const [k, [n, c]] of Object.entries(AG_KINDS)) if (items.some(x => x.kind === k)) { const s = el("span", `${n} (${faDigits(items.filter(x => x.kind === k && !x.done).length)})`, "dept-chip on"); s.style.setProperty("--hue", c); legend.append(s); } box.append(legend);
  box.append(monthGrid(agState.month, d => { const list = items.filter(x => x.date === d), late = d < todayISO && list.some(x => !x.done && x.kind !== "reminder"), c = action("", () => { agState.pick = agState.pick === d ? null : d; renderMyAgenda(); setTimeout(() => root.querySelector(".agenda-day")?.scrollIntoView({ block: "nearest" }), 30); }, `mcal-day${d === todayISO ? " today" : ""}${d < todayISO ? " past" : ""}${agState.pick === d ? " picked" : ""}${late ? " late" : ""}`);
    c.dataset.day = d; c.append(el("b", faDigits(Number(sheetDate(d).slice(8))), "mcal-num"));
    for (const x of list.slice(0, 4)) { const it = el("span", `${x.time ? `${faDigits(x.time)} ` : ""}${x.text}`, `mcal-item${x.done ? " done" : ""}`); it.style.setProperty("--hue", AG_KINDS[x.kind][1]); c.append(it); }
    if (list.length > 4) c.append(el("span", `و ${faDigits(list.length - 4)} مورد دیگر`, "mcal-more")); return c; }));
  if (agState.pick) { const d = agState.pick, list = items.filter(x => x.date === d), panel = el("div", undefined, "agenda-day"); panel.append(el("h3", dayLabel(d)));
    const ul = el("ul", undefined, "agenda-list"); for (const x of list) { const li = el("li", undefined, x.done ? "done" : ""), tag = el("span", AG_KINDS[x.kind][0], "agenda-kind"); tag.style.setProperty("--hue", AG_KINDS[x.kind][1]); li.append(tag, el("span", `${x.time ? `${faDigits(x.time)} · ` : ""}${x.text}`));
      if (x.own) { ul.append(agOwnRow(x.own, me, renderMyAgenda)); continue; }
      if (x.go) li.append(action("باز کردن", x.go, "text-button")); ul.append(li); }
    if (!list.length) ul.append(el("li", "برای این روز کاری نیست.", "muted"));
    const add = el("form", undefined, "agenda-add"), tm = textInput("", 5), tx = textInput("", 200), cl = el("textarea"); tm.placeholder = "ساعت (اختیاری)"; tm.inputMode = "numeric"; tm.setAttribute("aria-label", "ساعت"); tx.placeholder = "موضوع اصلی (مثلاً آماده‌سازی جلسهٔ ماهانه)"; tx.setAttribute("aria-label", "موضوع اصلی"); tx.required = true;
    cl.rows = 3; cl.maxLength = 2000; cl.placeholder = "چک‌لیست این موضوع (اختیاری؛ هر خط یک مورد)"; cl.setAttribute("aria-label", "موارد چک‌لیست، هر خط یک مورد");
    add.append(tx, tm, cl, submitButton("افزودن موضوع")); add.addEventListener("submit", e => { e.preventDefault(); const t = normalizeDigits(tm.value).trim(); if (t && !/^\d{1,2}:\d{2}$/.test(t)) { message("myagenda-status", "ساعت را مثل ۰۹:۳۰ بنویسید.", true); return; } const stamp = Date.now().toString(36); mine.push({ id: `ag-${stamp}`, date: d, time: t, text: tx.value.trim(), done: false, checklist: cl.value.split("\n").map(x => x.trim()).filter(Boolean).slice(0, 50).map((x, i) => ({ id: `chk-${stamp}-${i}`, text: x, done: false })) }); renderMyAgenda(); message("myagenda-status", "موضوع به برنامهٔ این روز اضافه شد."); if (typeof storeSoon === "function") storeSoon(); });
    panel.append(ul, add); box.append(panel); }
  root.append(box);
}
internalRenderers.myagenda = renderMyAgenda;

// ── ۸. «گزارش بخش من»: هر بخش گزارش مدیریتی خودش را می‌بیند ─────────────────
const UNIT_REPORT = { callcenter: "sales", reception: "booking", room: ["surgery", "sales"], support: "support", nutrition: "ampoule", beauty: "beauty", finance: "finance", marketing: "engagement", services: "booking" };
internalRenderers.myreport = () => {
  const root = byId("myreport-root"); if (!root) return;
  root.replaceChildren();
  const unit = staff.find(s => s.id === internal.me)?.unit;
  const local = typeof departmentReport !== "undefined" && departmentReport;
  const permission = local && DEPARTMENT_REPORTS[local.hub.id]?.[1];
  const selected = local && (can("reports") || can(permission)) ? local : null;
  const list = [].concat(selected?.tab || UNIT_REPORT[unit] || []);
  if (!list.length) {
    if (canView("reportsmgmt")) root.append(action("گزارش بخش‌ها", () => navigateToView("reportsmgmt"), "text-button"));
    return;
  }
  if (list.includes("finance")) fin.sync();
  if (list.includes("engagement")) club.sync();
  if (list.includes("beauty")) beauty.sync();
  if (!list.includes(repState.tab)) repState.tab = list[0];
  renderMgmtReports(root, list);
  root.prepend(el("h3", `گزارش ${selected?.hub.t || units[unit]}`, "myreport-title"));
};
