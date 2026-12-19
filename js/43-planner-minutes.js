"use strict";
// «اهداف و برنامه‌ریزی» (به‌جای «یادداشت‌های من»، کارهای شخصی و پروژهٔ مدیریت کلینیک میزیتو): برنامه با حوزه، مرحله‌های ترتیبی، موعد و یادآوری.
// «صورتجلسه‌ها»: دستور جلسه، حضور و غیاب، مصوبات با رأی، اقدام‌ها؛ «نهایی و ابلاغ» هر اقدام را کار «امور اداری» می‌کند،
// به حاضران نامه می‌رود و هر حاضر صورتجلسه را تأیید می‌کند. حافظه‌ای و آزمایشی.

internal.plans = []; internal.minutes = [];
const tehranNow = () => { const p = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date()), g = t => p.find(x => x.type === t).value; return `${g("year")}-${g("month")}-${g("day")}T${g("hour")}:${g("minute")}`; };
const planAreas = ["شخصی", "منابع انسانی", "مالی و مالیات", "فروش و کال‌سنتر", "تبلیغات", "پشتیبانی", "داخلی کلینیک"];
const validTime = t => /^([01]\d|2[0-3]):[0-5]\d$/.test(normalizeDigits(String(t || "")).trim());

const plannerModel = {
  create(title, note = "", area = "شخصی") { if (!title.trim()) throw new Error("عنوان برنامه لازم است."); if (!planAreas.includes(area)) throw new Error("حوزه را انتخاب کنید."); const p = { id: nextId("plan"), owner: internal.me, area, title: title.trim(), note, steps: [], reminders: [], history: [{ text: "برنامه ساخته شد", at: nowIso() }], createdAt: nowIso() }; internal.plans.push(p); return p; },
  mine(p) { if (p.owner !== internal.me) throw new Error("این برنامه مال شما نیست."); return p; },
  addStep(id, text, due = "") { const p = plannerModel.mine(internal.plans.find(x => x.id === id)); if (!text.trim()) throw new Error("متن مرحله لازم است."); const last = p.steps.filter(s => s.due).at(-1)?.due; if (due && last && due < last) throw new Error("موعد هر مرحله نباید قبل از مرحلهٔ قبلی باشد."); p.steps.push({ id: nextId("step"), text: text.trim(), due, done: false, doneAt: "" }); },
  // مرحله‌ها ترتیبی‌اند: فقط مرحلهٔ جاری تیک می‌خورد و فقط آخرین مرحلهٔ انجام‌شده باز می‌شود.
  toggleStep(id, stepId) {
    const p = plannerModel.mine(internal.plans.find(x => x.id === id)), i = p.steps.findIndex(s => s.id === stepId), st = p.steps[i], current = p.steps.findIndex(s => !s.done);
    if (!st.done && i !== current) throw new Error("مرحله‌ها به ترتیب انجام می‌شوند؛ اول مرحلهٔ جاری را تمام کنید.");
    if (st.done && p.steps.slice(i + 1).some(s => s.done)) throw new Error("فقط آخرین مرحلهٔ انجام‌شده باز می‌شود.");
    st.done = !st.done; st.doneAt = st.done ? nowIso() : ""; p.history.push({ text: `${st.text}: ${st.done ? "انجام شد" : "باز شد"}`, at: nowIso() });
  },
  addReminder(id, date, time, text) {
    const p = plannerModel.mine(internal.plans.find(x => x.id === id));
    if (!date) throw new Error("تاریخ یادآوری را وارد کنید."); if (!validTime(time)) throw new Error("ساعت را مثل ۰۹:۳۰ وارد کنید.");
    const at = `${date}T${normalizeDigits(time).trim()}`; if (at <= tehranNow()) throw new Error("یادآوری باید در آینده باشد.");
    p.reminders.push({ id: nextId("rem"), at, text: (text || "").trim() || p.title, fired: false }); p.reminders.sort((a, b) => a.at.localeCompare(b.at));
  },
  removeReminder(id, remId) { const p = plannerModel.mine(internal.plans.find(x => x.id === id)); p.reminders = p.reminders.filter(r => r.id !== remId); },
  due() { const now = tehranNow(); return internal.plans.filter(p => p.owner === internal.me).flatMap(p => p.reminders.filter(r => !r.fired && r.at <= now).map(r => ({ p, r }))); },
};
const planStage = p => { const i = p.steps.findIndex(s => !s.done); return !p.steps.length ? "بدون مرحله" : i < 0 ? "انجام‌شده" : `مرحلهٔ ${faDigits(i + 1)} از ${faDigits(p.steps.length)}`; };
const planNextDue = p => p.steps.find(s => !s.done)?.due || "";
const planState = p => p.steps.length && p.steps.every(s => s.done) ? "done" : planNextDue(p) && planNextDue(p) < todayISO ? "late" : "active";

const minutesModel = {
  save(data) {
    if (!data.title.trim()) throw new Error("عنوان جلسه لازم است."); if (!data.date) throw new Error("تاریخ جلسه را وارد کنید.");
    let m = data.id && internal.minutes.find(x => x.id === data.id);
    if (m?.status === "final") throw new Error("صورتجلسهٔ نهایی ویرایش نمی‌شود.");
    if (!m) { m = { id: nextId("min"), status: "draft", confirmations: {}, createdBy: internal.me, history: [{ text: `پیش‌نویس توسط ${staffName(internal.me)}`, at: nowIso() }] }; internal.minutes.push(m); }
    const overlap = data.attendees.filter(a => data.absent.includes(a)); if (overlap.length) throw new Error(`${overlap.map(staffName).join("، ")} هم حاضر و هم غایب انتخاب شده است.`);
    Object.assign(m, { title: data.title.trim(), date: data.date, chair: data.chair, attendees: data.attendees, absent: data.absent, agenda: data.agenda, decisions: data.decisions, actions: data.actions });
    return m;
  },
  finalize(id) {
    const m = internal.minutes.find(x => x.id === id);
    if (m.status === "final") throw new Error("این صورتجلسه قبلاً نهایی شده است.");
    if (!m.attendees.length) throw new Error("حاضران جلسه را مشخص کنید."); if (!m.agenda.length) throw new Error("دستور جلسه خالی است.");
    m.actions.forEach((a, i) => { if (!a.text.trim() || !a.assignee || !a.deadline) throw new Error(`اقدام ${faDigits(i + 1)}: متن، مسئول و مهلت لازم است.`); if (a.deadline < m.date) throw new Error(`اقدام ${faDigits(i + 1)}: مهلت قبل از تاریخ جلسه است.`); });
    for (const a of m.actions) { const t = adminModel.create(a.category || "مصوبهٔ جلسه", { title: a.text.trim(), assignees: [a.assignee], deadline: a.deadline, description: `از صورتجلسهٔ «${m.title}» (${jalaliText(m.date)})`, source: { type: "minutes", id: m.id } }); a.taskId = t.id; }
    m.status = "final"; m.finalAt = nowIso(); m.confirmations[internal.me] = nowIso(); m.history.push({ text: `نهایی و ابلاغ شد؛ ${faDigits(m.actions.length)} وظیفه ساخته شد`, at: nowIso() });
    const to = m.attendees.filter(x => x !== internal.me);
    if (to.length) { const l = internalModel.sendLetter({ kind: "message", subject: `صورتجلسه: ${m.title}`, body: `صورتجلسهٔ «${m.title}» (${jalaliText(m.date)}) نهایی شد. لطفاً در بخش «صورتجلسه‌ها» تأیید کنید.\n\nمصوبات:\n${m.decisions.map((d, i) => `${i + 1}. ${d.text}`).join("\n") || "—"}`, to, labels: ["گزارش مدیریت"], attachment: "" }); m.letterId = l.id; }
    return m;
  },
  confirm(id) { const m = internal.minutes.find(x => x.id === id); if (m.status !== "final") throw new Error("فقط صورتجلسهٔ نهایی تأیید می‌شود."); if (!m.attendees.includes(internal.me)) throw new Error("فقط حاضران جلسه تأیید می‌کنند."); m.confirmations[internal.me] = nowIso(); m.history.push({ text: `${staffName(internal.me)} تأیید کرد`, at: nowIso() }); },
};
const awaitingMyConfirmation = () => internal.minutes.filter(m => m.status === "final" && m.attendees.includes(internal.me) && !m.confirmations[internal.me]);

// ── دادهٔ نمونه ─────────────────────────────────────────────────────
(function seedPlannerMinutes() {
  const prev = internal.me; internal.me = "manager";
  const p = plannerModel.create("برنامهٔ جذب پشتیبان دوم", "برای روزهای شلوغ پشتیبانی", "منابع انسانی");
  const g = plannerModel.create("هدف عمل‌های چاقی ماه آینده", "رسیدن به هدف ماهانه", "فروش و کال‌سنتر"); plannerModel.addStep(g.id, "بازبینی قیف لیدها", addDays(todayISO, 2)); plannerModel.addStep(g.id, "جلسه با کال‌سنتر", addDays(todayISO, 4));
  plannerModel.addStep(p.id, "تعریف شرح وظایف", addDays(todayISO, -1)); plannerModel.addStep(p.id, "آگهی و غربال رزومه", addDays(todayISO, 5)); plannerModel.addStep(p.id, "مصاحبه و انتخاب", addDays(todayISO, 12));
  plannerModel.toggleStep(p.id, p.steps[0].id);
  try { plannerModel.addReminder(p.id, addDays(todayISO, 1), "09:30", "پیگیری آگهی پشتیبان"); } catch {}
  const m = minutesModel.save({ title: "جلسهٔ هماهنگی هفتگی", date: addDays(todayISO, -2), chair: "manager", attendees: ["manager", "ghouti", "mohseni", "salmani", "ghaffari"], absent: ["setayesh"], agenda: ["عمل‌های هفتهٔ آینده", "لیدهای کمپین", "پشتیبانی روزهای شلوغ"], decisions: [{ text: "پیگیری لیدهای کمپین تا پایان هفته تمام شود", yes: 5, no: 0 }, { text: "ویزیت ۷۲ ساعته بین دو پشتیبان تقسیم شود", yes: 4, no: 1 }], actions: [{ text: "تماس با لیدهای کمپین", assignee: "mohseni", deadline: addDays(todayISO, 2), category: "مصوبهٔ جلسه" }, { text: "تقسیم تماس‌های ۷۲ ساعته", assignee: "ghaffari", deadline: addDays(todayISO, 1), category: "مصوبهٔ جلسه" }] });
  minutesModel.finalize(m.id); internal.me = "ghouti"; minutesModel.confirm(m.id); internal.me = "manager";
  minutesModel.save({ title: "جلسهٔ مالی ماهانه", date: addDays(todayISO, 3), chair: "manager", attendees: ["manager", "finance"], absent: [], agenda: ["تنخواه آبان"], decisions: [], actions: [] });
  internal.me = prev;
})();

// ── برنامه‌ریزی ───────────────────────────────────────────────────
const plannerState = { status: "active", area: "all", preset: "all", from: "", to: "", open: null };
function renderPlanner() {
  const root = byId("planner-root"); root.replaceChildren();
  const back = action("بازگشت به فهرست", () => { plannerState.open = null; renderPlanner(); }, "text-button cc-back");
  const current = plannerState.open && internal.plans.find(p => p.id === plannerState.open && p.owner === internal.me);
  if (plannerState.open === "new") { root.append(back, planNewForm()); return; }
  if (current) { root.append(back, planRecord(current)); return; }
  const body = listShell(root, [
    dateRangeControl(plannerState, renderPlanner, "موعد مرحلهٔ جاری"),
    selectFilter("وضعیت", [["active", "در جریان"], ["late", "عقب‌افتاده"], ["done", "انجام‌شده"], ["all", "همه"]], plannerState.status, v => { plannerState.status = v; renderPlanner(); }),
    selectFilter("حوزه", [["all", "همهٔ حوزه‌ها"], ...planAreas.map(a => [a, a])], plannerState.area, v => { plannerState.area = v; renderPlanner(); }),
    action("برنامهٔ جدید", () => { plannerState.open = "new"; renderPlanner(); }),
  ], ["برنامه", "حوزه", "مرحله", "مرحلهٔ جاری", "موعد", "یادآوری بعدی"]);
  const shown = internal.plans.filter(p => p.owner === internal.me && (plannerState.area === "all" || p.area === plannerState.area) && (plannerState.status === "all" || planState(p) === plannerState.status || (plannerState.status === "active" && planState(p) === "late")) && (!plannerState.from && !plannerState.to || inRange(planNextDue(p), plannerState)));
  for (const p of shown) { const due = el("span", planNextDue(p) ? jalaliText(planNextDue(p)) : "—"); if (planState(p) === "late") due.append(el("small", " · عقب‌افتاده", "late")); const rem = p.reminders.find(r => !r.fired); rowWith(body, p.title, () => { plannerState.open = p.id; renderPlanner(); }, [p.area, planStage(p), p.steps.find(s => !s.done)?.text || "—", due, rem ? `${jalaliText(rem.at.slice(0, 10))} ${faDigits(rem.at.slice(11))}` : "—"]); }
  if (!shown.length) emptyRow(body, "برنامه‌ای با این فیلتر ندارید؛ «برنامهٔ جدید» را بزنید.", 6);
}
function planNewForm() {
  const form = el("form", undefined, "panel cc-record bt-form"); form.append(recordHead("برنامهٔ جدید", "اول عنوان؛ بعد مرحله‌ها و یادآوری‌ها را در خود برنامه اضافه کنید."));
  const g = section(form, "برنامه"), title = field(g, "عنوان", textInput("", 120)), area = field(g, "حوزه", el("select")); options(area, planAreas, "شخصی"); const note = field(g, "توضیح", el("textarea"), true); note.maxLength = 600;
  actionsBar(form, submitButton("ساخت برنامه"));
  form.addEventListener("submit", e => { e.preventDefault(); guarded("planner-status", () => { const p = plannerModel.create(title.value, note.value, area.value); plannerState.open = p.id; renderPlanner(); }); });
  return form;
}
function planRecord(p) {
  const rec = el("article", undefined, "panel cc-record bt-form"), redraw = () => renderPlanner();
  rec.append(recordHead(p.title, `${p.area} · ${planStage(p)}${p.note ? ` · ${p.note}` : ""}`, el("span", { done: "انجام‌شده", late: "عقب‌افتاده", active: "در جریان" }[planState(p)], `tag ${{ done: "success", late: "cc-tag-due", active: "cc-tag-follow" }[planState(p)]}`)));
  const steps = el("fieldset", undefined, "bt-section"), ol = el("ol", undefined, "checklist plan-steps"); steps.append(el("legend", "مرحله‌ها (به ترتیب)"));
  const current = p.steps.findIndex(s => !s.done);
  p.steps.forEach((s, i) => { const li = el("li", undefined, s.done ? "done" : i === current ? "current" : "waiting"), l = el("label"), box = el("input"); box.type = "checkbox"; box.checked = s.done; box.disabled = !s.done && i !== current; box.addEventListener("change", () => guarded("planner-status", () => { plannerModel.toggleStep(p.id, s.id); redraw(); })); l.append(box, el("span", `${faDigits(i + 1)}. ${s.text}`)); li.append(l, el("small", [s.due ? `موعد ${jalaliText(s.due)}` : "", s.done ? `انجام ${timestamp(s.doneAt)}` : ""].filter(Boolean).join(" · "), s.due && !s.done && s.due < todayISO ? "late" : "muted")); ol.append(li); });
  if (!p.steps.length) ol.append(el("li", "هنوز مرحله‌ای ندارد.", "muted"));
  const add = el("div", undefined, "checklist-add"), text = textInput("", 150), due = dateInput(""); text.placeholder = "مرحلهٔ تازه"; text.setAttribute("aria-label", "متن مرحله"); due.setAttribute("aria-label", "موعد مرحله");
  add.append(text, due, action("افزودن مرحله", () => guarded("planner-status", () => { plannerModel.addStep(p.id, text.value, readDate(due)); redraw(); }), "text-button"));
  steps.append(ol, add); rec.append(steps);
  // پیشنهاد مراحل اجرایی از روی متن هدف (قاعده‌محور)؛ مدیر تأیید می‌کند و موعدها در بازهٔ هدف پخش می‌شوند.
  const sug = suggestPlanSteps(`${p.title} ${p.note || ""} ${p.area}`);
  if (sug.length) { const box = el("details", undefined, "cc-auto-details plan-suggest"); box.open = !p.steps.length; box.append(el("summary", `پیشنهاد مراحل اجرایی برای این هدف (${faDigits(sug.length)})`));
    const span = el("input"); span.inputMode = "numeric"; span.value = "30"; span.setAttribute("aria-label", "مدت هدف (روز)");
    const ul = el("ol", undefined, "plan-suggest-list"); const checks = sug.map(t => { const li = el("li"), l = el("label"), c = el("input"); c.type = "checkbox"; c.checked = true; l.append(c, document.createTextNode(t)); li.append(l); ul.append(li); return [c, t]; });
    box.append(labelled("مدت تا رسیدن به هدف (روز)", span), ul, action("افزودن مرحله‌های انتخاب‌شده", () => guarded("planner-status", () => { const picked = checks.filter(([c]) => c.checked).map(([, t]) => t), days = Math.max(picked.length, Number(faToEn(span.value)) || 30), start = p.steps.filter(x => x.due).at(-1)?.due || todayISO; picked.forEach((t, k) => plannerModel.addStep(p.id, t, addDays(start, Math.round(((k + 1) * days) / picked.length)))); redraw(); if (typeof storeSoon === "function") storeSoon(); }), "refresh-button"));
    rec.append(box); }
  const rem = el("fieldset", undefined, "bt-section"), ul = el("ul", undefined, "checklist"); rem.append(el("legend", "یادآوری‌ها"));
  for (const r of p.reminders) { const li = el("li", undefined, r.fired ? "done" : ""); li.append(el("span", `${jalaliText(r.at.slice(0, 10))} ساعت ${faDigits(r.at.slice(11))} · ${r.text}`), r.fired ? el("small", "اعلام شد", "muted") : action("حذف", () => { plannerModel.removeReminder(p.id, r.id); redraw(); }, "text-button")); ul.append(li); }
  if (!p.reminders.length) ul.append(el("li", "یادآوری ندارد.", "muted"));
  const radd = el("div", undefined, "checklist-add"), rd = dateInput(""), rt = textInput("", 5), rx = textInput("", 120); rt.placeholder = "۰۹:۳۰"; rt.inputMode = "numeric"; rt.className = "qty-input"; rx.placeholder = "متن یادآوری (اختیاری)";
  for (const [n, l] of [[rd, "تاریخ یادآوری"], [rt, "ساعت یادآوری"], [rx, "متن یادآوری"]]) n.setAttribute("aria-label", l);
  radd.append(rd, rt, rx, action("افزودن یادآوری", () => guarded("planner-status", () => { plannerModel.addReminder(p.id, readDate(rd), rt.value, rx.value); redraw(); }), "text-button"));
  rem.append(ul, radd); rec.append(rem);
  const hist = el("details", undefined, "auto-fields"); hist.append(el("summary", "سابقه"), renderHistory(p.history)); rec.append(hist);
  return rec;
}

// یادآوری: هر ۳۰ ثانیه؛ پیام کوتاه پایین صفحه با «باز کردن».
const toastStack = el("div", undefined, "toast-stack"); toastStack.setAttribute("role", "status"); toastStack.setAttribute("aria-live", "polite"); document.body.append(toastStack);
function toast(text, open) {
  const t = el("div", undefined, "toast"); t.append(el("strong", "یادآوری"), el("p", text));
  if (open) t.append(action("باز کردن", () => { open(); t.remove(); }, "text-button"));
  t.append(action("بستن", () => t.remove(), "text-button")); toastStack.append(t); setTimeout(() => t.remove(), 20000);
}
function checkReminders() { for (const { p, r } of plannerModel.due()) { r.fired = true; p.history.push({ text: `یادآوری اعلام شد: ${r.text}`, at: nowIso() }); toast(r.text, () => { plannerState.open = p.id; navigateToView("planner"); }); } }
setInterval(checkReminders, 30000);

// ── صورتجلسه‌ها ───────────────────────────────────────────────────
const minutesState = { preset: "month", from: "", to: "", status: "all", open: null, ready: false };
function renderMinutes() {
  const root = byId("minutes-root"); root.replaceChildren();
  if (!minutesState.ready) { minutesState.preset = "custom"; minutesState.from = jalaliMonthStart(todayISO); minutesState.to = addDays(todayISO, 30); minutesState.ready = true; }
  const back = action("بازگشت به فهرست", () => { minutesState.open = null; renderMinutes(); }, "text-button cc-back");
  if (minutesState.open === "new") { root.append(back, minutesForm()); return; }
  const m = minutesState.open && internal.minutes.find(x => x.id === minutesState.open);
  if (m) { root.append(back, m.status === "draft" ? minutesForm(m) : minutesRecord(m)); return; }
  const waiting = awaitingMyConfirmation().length;
  const body = listShell(root, [
    dateRangeControl(minutesState, renderMinutes, "تاریخ جلسه"),
    selectFilter("وضعیت", [["all", "همه"], ["draft", "پیش‌نویس"], ["final", "نهایی"], ["mine", `منتظر تأیید من (${faDigits(waiting)})`]], minutesState.status, v => { minutesState.status = v; renderMinutes(); }),
    action("صورتجلسهٔ جدید", () => { minutesState.open = "new"; renderMinutes(); }),
  ], ["جلسه", "تاریخ", "رئیس جلسه", "حاضران", "مصوبات", "اقدام‌ها", "تأیید", "وضعیت"]);
  const shown = internal.minutes.filter(m => inRange(m.date, minutesState) && (minutesState.status === "all" || (minutesState.status === "mine" ? awaitingMyConfirmation().includes(m) : m.status === minutesState.status))).sort((a, b) => b.date.localeCompare(a.date));
  for (const m of shown) { const done = m.actions.filter(a => a.taskId && findTask(a.taskId)?.doneAt).length; rowWith(body, m.title, () => { minutesState.open = m.id; renderMinutes(); }, [jalaliText(m.date), staffName(m.chair), faDigits(m.attendees.length), faDigits(m.decisions.length), `${faDigits(done)}/${faDigits(m.actions.length)}`, `${faDigits(Object.keys(m.confirmations).length)}/${faDigits(m.attendees.length)}`, el("span", m.status === "final" ? "نهایی" : "پیش‌نویس", `tag ${m.status === "final" ? "success" : "neutral"}`)]); }
  if (!shown.length) emptyRow(body, "صورتجلسه‌ای با این فیلتر نیست.", 8);
}
function minutesForm(m) {
  const d = m || { title: "", date: todayISO, chair: internal.me, attendees: [internal.me], absent: [], agenda: [], decisions: [], actions: [] };
  const form = el("form", undefined, "panel cc-record bt-form"); form.append(recordHead(m ? m.title : "صورتجلسهٔ جدید", "پیش‌نویس؛ با «نهایی و ابلاغ» هر اقدام کار «امور اداری» می‌شود و برای حاضران نامه می‌رود."));
  const g = section(form, "جلسه"), title = field(g, "عنوان", textInput(d.title, 150)), date = field(g, "تاریخ", dateInput(d.date)), chair = field(g, "رئیس جلسه", staffSelect(d.chair));
  const att = checkGroup(staffItems(), d.attendees, "حاضران"); field(g, "حاضران", att, true);
  const abs = checkGroup(staffItems(), d.absent, "غایبان"); field(g, "غایبان", abs, true);
  const ag = section(form, "دستور جلسه", "هر سطر یک بند"), agenda = field(ag, "بندها", el("textarea"), true); agenda.maxLength = 2000; agenda.value = d.agenda.join("\n");
  const dec = section(form, "مصوبات و رأی"), decRows = el("div", undefined, "minutes-rows"); field(dec, "مصوبات", decRows, true);
  const decRow = (x = { text: "", yes: "", no: "" }) => { const r = el("div", undefined, "checklist-add minutes-row"), t = textInput(x.text, 200), y = textInput(String(x.yes ?? ""), 3), n = textInput(String(x.no ?? ""), 3); t.placeholder = "متن مصوبه"; y.placeholder = "موافق"; n.placeholder = "مخالف"; y.inputMode = n.inputMode = "numeric"; y.className = n.className = "qty-input"; t.setAttribute("aria-label", "متن مصوبه"); y.setAttribute("aria-label", "رأی موافق"); n.setAttribute("aria-label", "رأی مخالف"); r.append(t, y, n, action("حذف", () => r.remove(), "text-button")); r.read = () => ({ text: t.value.trim(), yes: Number(normalizeDigits(y.value) || 0), no: Number(normalizeDigits(n.value) || 0) }); decRows.append(r); };
  d.decisions.forEach(decRow); dec.append(action("+ مصوبه", () => decRow(), "text-button"));
  const act = section(form, "اقدام‌ها", "هر اقدام: مسئول و مهلت؛ با نهایی شدن در «امور اداری» کار می‌شود."), actRows = el("div", undefined, "minutes-rows"); field(act, "اقدام‌ها", actRows, true);
  const actRow = (x = { text: "", assignee: "", deadline: "", category: "مصوبهٔ جلسه" }) => { const r = el("div", undefined, "checklist-add minutes-row"), t = textInput(x.text, 200), who = staffSelect(x.assignee, "مسئول"), dl = dateInput(x.deadline), pr = el("select"); options(pr, adminCategories, x.category || "مصوبهٔ جلسه"); t.placeholder = "اقدام"; for (const [n, l] of [[t, "متن اقدام"], [who, "مسئول اقدام"], [dl, "مهلت اقدام"], [pr, "دستهٔ کار اداری"]]) n.setAttribute("aria-label", l); r.append(t, who, dl, pr, action("حذف", () => r.remove(), "text-button")); r.read = () => ({ text: t.value.trim(), assignee: who.value, deadline: readDate(dl), category: pr.value }); actRows.append(r); };
  d.actions.forEach(actRow); act.append(action("+ اقدام", () => actRow(), "text-button"));
  const collect = () => ({ id: m?.id, title: title.value, date: readDate(date), chair: chair.value, attendees: att.values(), absent: abs.values(), agenda: agenda.value.split("\n").map(x => x.trim()).filter(Boolean), decisions: Array.from(decRows.children).map(r => r.read()).filter(x => x.text), actions: Array.from(actRows.children).map(r => r.read()).filter(x => x.text || x.assignee) });
  actionsBar(form, submitButton("ذخیرهٔ پیش‌نویس"), action("نهایی و ابلاغ", () => guarded("minutes-status", () => { const saved = minutesModel.save(collect()); minutesModel.finalize(saved.id); minutesState.open = saved.id; renderMinutes(); message("minutes-status", `صورتجلسه نهایی شد؛ ${faDigits(saved.actions.length)} وظیفه ساخته و برای حاضران نامه فرستاده شد.`); }), "text-button"));
  form.addEventListener("submit", e => { e.preventDefault(); guarded("minutes-status", () => { const saved = minutesModel.save(collect()); minutesState.open = saved.id; renderMinutes(); message("minutes-status", "پیش‌نویس ذخیره شد."); }); });
  return form;
}
function minutesRecord(m) {
  const rec = el("article", undefined, "panel cc-record bt-form");
  rec.append(recordHead(m.title, `${jalaliText(m.date)} · رئیس جلسه ${staffName(m.chair)} · نهایی ${timestamp(m.finalAt)}`, el("span", "نهایی", "tag success")));
  const g = section(rec, "حضور و غیاب"); field(g, "حاضران", el("output", m.attendees.map(staffName).join("، ")), true); field(g, "غایبان", el("output", m.absent.map(staffName).join("، ") || "—"), true);
  const ag = section(rec, "دستور جلسه"); const ol = el("ol"); for (const a of m.agenda) ol.append(el("li", a)); ag.append(ol);
  const dc = section(rec, "مصوبات"); const dl = el("ol"); for (const x of m.decisions) dl.append(el("li", `${x.text} · موافق ${faDigits(x.yes)}، مخالف ${faDigits(x.no)}`)); if (!m.decisions.length) dl.append(el("li", "—", "muted")); dc.append(dl);
  const ac = section(rec, "اقدام‌ها و وظایف"); const al = el("ul", undefined, "checklist");
  for (const a of m.actions) { const t = findTask(a.taskId), li = el("li", undefined, t?.doneAt ? "done" : ""); li.append(el("span", `${a.text} · ${staffName(a.assignee)} · مهلت ${jalaliText(a.deadline)}`)); if (t) li.append(tagOf(taskStates[taskState(t)]), action("وظیفه", () => openTask(t.id), "text-button")); al.append(li); }
  if (!m.actions.length) al.append(el("li", "اقدامی ثبت نشد.", "muted")); ac.append(al);
  const cf = section(rec, "تأیید حاضران"); const cl = el("ul"); for (const a of m.attendees) cl.append(el("li", `${staffName(a)} · ${m.confirmations[a] ? `تأیید ${timestamp(m.confirmations[a])}` : "منتظر تأیید"}`)); cf.append(cl);
  if (m.attendees.includes(internal.me) && !m.confirmations[internal.me]) actionsBar(rec, action("تأیید صورتجلسه", () => guarded("minutes-status", () => { minutesModel.confirm(m.id); renderMinutes(); message("minutes-status", "تأیید شما ثبت شد."); })));
  const hist = el("details", undefined, "auto-fields"); hist.append(el("summary", "سابقه"), renderHistory(m.history)); rec.append(hist);
  return rec;
}

// میز کار: یادآوری‌ها و مرحله‌های امروز، صورتجلسه‌های منتظر تأیید.
const baseWorkdesk = renderWorkdesk;
internalRenderers.workdesk = () => {
  baseWorkdesk(); checkReminders();
  const grid = byId("workdesk-root").querySelector(".workdesk-grid"); if (!grid) return;
  const items = internal.plans.filter(p => p.owner === internal.me && planState(p) !== "done" && planNextDue(p) && planNextDue(p) <= todayISO);
  const rems = internal.plans.filter(p => p.owner === internal.me).flatMap(p => p.reminders.filter(r => !r.fired && r.at.slice(0, 10) === todayISO).map(r => ({ p, r })));
  const panel = el("section", undefined, "panel workdesk-list"); panel.append(el("h3", "برنامه‌ریزی امروز"));
  const ul = el("ul");
  for (const p of items) { const li = el("li"); li.append(action(p.title, () => { plannerState.open = p.id; navigateToView("planner"); }, "text-button"), el("small", `${p.steps.find(s => !s.done).text} · ${planState(p) === "late" ? "عقب‌افتاده" : "موعد امروز"}`, planState(p) === "late" ? "late" : "muted")); ul.append(li); }
  for (const { p, r } of rems) { const li = el("li"); li.append(action(r.text, () => { plannerState.open = p.id; navigateToView("planner"); }, "text-button"), el("small", `یادآوری ساعت ${faDigits(r.at.slice(11))}`, "muted")); ul.append(li); }
  panel.append(ul.children.length ? ul : el("p", "برای امروز مرحله یا یادآوری ندارید.", "muted"));
  const mp = el("section", undefined, "panel workdesk-list"); mp.append(el("h3", "صورتجلسه‌های منتظر تأیید من"));
  const ml = el("ul"); for (const m of awaitingMyConfirmation()) { const li = el("li"); li.append(action(m.title, () => { minutesState.open = m.id; navigateToView("minutes"); }, "text-button"), el("small", jalaliText(m.date), "muted")); ml.append(li); }
  mp.append(ml.children.length ? ml : el("p", "صورتجلسه‌ای منتظر تأیید شما نیست.", "muted"));
  grid.prepend(panel, mp);
};
internalRenderers.planner = renderPlanner; internalRenderers.minutes = renderMinutes;
byId("internal-me").addEventListener("change", () => { plannerState.open = null; minutesState.open = null; }, { capture: true });
rerenderInternal();

// قالب‌های مراحل بر اساس موضوع هدف + مراحل عمومی هدف‌گذاری (شاخص، وضعیت فعلی، اقدام، مسئول، بازبینی).
const planTemplates = [
  [/عمل|جراحی|اسلیو|چاقی/, ["عدد هدف عمل این ماه و سهم چاقی/درمانی را مشخص کن", "قیف ماه قبل را از گزارش فروش ببین (لید، بعد نوبت، بعد حضور، بعد عمل)", "لیدهای پیگیری‌نشده و نوبت‌های عدم حضور را به کال‌سنتر بسپار", "مشاورهٔ مالی و اقساط قوتی را برای مرددها فعال کن", "ظرفیت روزهای عمل و بیمارستان را در «تقویم و نوبت‌دهی» تنظیم کن", "بازبینی هفتگی تعداد رزرو ماه بعد در نمای کلی"]],
  [/لید|تبلیغ|کمپین|ادز|بودجه/, ["هزینهٔ هر لید و هر عمل هر منبع را از گزارش فروش استخراج کن", "بودجه را به منبع‌های کم‌هزینه‌تر جابه‌جا کن", "کمپین تازه را در «تبلیغات» ثبت کن تا هزینه و نتیجه‌اش سنجیده شود", "سرعت تماس با لید تازه (زیر ۲ ساعت) را با کال‌سنتر تنظیم کن", "بازبینی دوهفته‌ای هزینه به ازای عمل"]],
  [/اینستا|محتوا|پست|استوری/, ["تقویم محتوای ماه را با ستون‌های محتوایی و قیف ببند", "۳ موضوع پربازده ماه قبل را از گزارش محتوا انتخاب کن", "برای هر پست CTA و منبع لید مشخص کن", "لیدهای دایرکت و باکس هر هفته را با برنامه مقایسه کن"]],
  [/زیبایی|لیزر|بوتاکس|فیلر/, ["هدف فروش و سود زیبایی را به تفکیک خدمت تعیین کن", "یادآوری تکرار خدمات را هر روز با فروشنده‌ها پیگیری کن", "بیماران عمل‌شده ۷ روز بعد از عمل را به مشاورهٔ زیبایی ارجاع بده", "پکیج‌های پرسود را در پیامک باشگاه معرفی کن"]],
  [/آمپول|مونجارو|اسپارتینا|تزریق/, ["فهرست بیماران فعال و در خطر ریزش را از گزارش آمپول بگیر", "دوز تثبیت بیماران را با پزشک آمپول ثبت کن", "یادآور تزریق بعدی را پیامک کن", "تمدید ۳۵ روزه را هر هفته بازبینی کن"]],
  [/پشتیبانی|رضایت|nps|ویزیت/i, ["پیگیری‌های عقب‌افتادهٔ ویزیت را بین پشتیبان‌ها تقسیم کن", "جلسات گروهی این ماه را با حضور هر بیمار ثبت کن", "خروجی پرس‌لاین را بارگذاری و NPS را بسنج", "علت‌های نارضایتی را با تیم مرور کن"]],
  [/هزینه|سود|مالی|درآمد|نقدینگی/, ["هزینه‌های جاری ماه را از «هزینه و درآمد» و تنخواه دسته‌بندی کن", "صورتحساب بانک را مغایرت‌گیری کن", "سه هزینهٔ قابل کاهش را انتخاب کن", "سود هر مرکز را در «داده ماه» با ماه قبل مقایسه کن"]],
  [/استخدام|نیرو|جذب|آموزش/, ["شرح وظایف و شاخص عملکرد نقش را بنویس", "آگهی و غربال رزومه", "مصاحبه و انتخاب", "آموزش و دسترسی پنل برای نیروی تازه", "ارزیابی پایان ماه اول"]],
];
function suggestPlanSteps(text) {
  const hit = planTemplates.filter(([re]) => re.test(text)).flatMap(([, steps]) => steps);
  const generic = ["شاخص و عدد هدف را دقیق بنویس (مثلاً از ۳۰ به ۳۶)", "وضعیت فعلی را از گزارش‌های پنل ثبت کن", "مسئول هر اقدام و موعدش را مشخص کن", "بازبینی هفتگی پیشرفت و اصلاح برنامه"];
  return [...new Set(hit.length ? [generic[0], generic[1], ...hit, generic[3]] : generic)].slice(0, 9);
}
