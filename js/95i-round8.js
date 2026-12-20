// دور هشتم (۱۴۰۵/۰۹/۲۸): منوی یکدست، ابزارهای بالای صفحه، کارهای خودم قابل ویرایش، صف عمل‌شده‌ها مثل بقیهٔ صف‌ها،
// آمادگی برای ورود دادهٔ قبلی (تاریخ‌های شمسی و با ساعت) و تازه شدن روز بعد از نیمه‌شب.

// ── منو: بخش تک‌صفحه‌ای (مثل «امروز من») منوی دوم باز نمی‌کند؛ مستقیم همان صفحه ──
const r8Single = h => !!h && (h.id === "today" || hubViews(h).length === 1);
// ابزارهای جست‌وجو، کاربر، اعلان و آدمک: بالا سمت چپ صفحه، نه پایین منو.
function r8Tools() {
  const main = document.querySelector(".main-content"), tools = document.querySelector(".sidebar-tools"); if (!main || !tools) return;
  let bar = byId("r8-top"); if (!bar) { bar = el("div", undefined, "r8-top"); bar.id = "r8-top"; main.prepend(bar); }
  if (tools.parentElement !== bar) bar.append(tools);
  const cmd = byId("command-open"); if (cmd && !cmd.querySelector("svg")) { cmd.prepend(icon("search")); cmd.title = "جست‌وجو (⌘K)"; }
  for (const [sel, t] of [[".notif-bell", "اعلان‌ها"], [".avatar-btn", "حساب من"]]) { const b = tools.querySelector(sel); if (b && !b.title) b.title = t; }
}
function r8MarkMainMenu(panel) {
  const head = panel.querySelector(".r7-main-head"); if (head && !head.querySelector(".r8-brand")) {
    head.replaceChildren(); const img = el("img", undefined, "r8-emblem"); img.src = "/clinic-emblem.png"; img.alt = ""; img.width = 40; img.height = 40;
    const t = el("div", undefined, "r8-brand"); t.append(el("small", "کلینیک دکتر ایرانمنش"), el("h2", "منوی اصلی")); head.append(img, t);
  }
  const active = document.querySelector(".view.active")?.id?.slice(5), hub = active && hubOf(active);
  for (const a of panel.querySelectorAll(".r7-hub")) { if (hub && a.dataset.hub === hub.id) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current"); }
}
renderSubPanel = (orig => function (h) {
  if (r8Single(h)) { r7MenuMode = "main"; orig(); }
  else orig(h);
  const panel = byId("p-sub");
  if (panel) {
    if (panel.querySelector(".r7-main-head")) r8MarkMainMenu(panel);
    // سرصفحهٔ منوی دوم هم با همان نشان و همان قلم منوی اصلی
    const sh = panel.querySelector(".p-sub-head:not(.r7-main-head)"); if (sh && !sh.querySelector(".r8-brand")) {
      const title = sh.querySelector("h2")?.textContent || "", ic = sh.querySelector(".p-sub-ic"); const t = el("div", undefined, "r8-brand"); t.append(el("small", "بخش"), el("h2", title));
      sh.replaceChildren(...(ic ? [ic] : []), t);
    }
  }
  r8Tools();
})(renderSubPanel);
openHub = (orig => function (h, trigger) {
  if (r8Single(h)) { r7MenuMode = "main"; const r = orig(h, trigger); if (document.body.classList.contains("r7-drill")) { renderSubPanel(); navigateToView(hubViews(h)[0]); } return r; }
  return orig(h, trigger);
})(openHub);
document.addEventListener("clinic:view", () => { const p = byId("p-sub"); if (p?.querySelector(".r7-main-head")) r8MarkMainMenu(p); r8Tools(); });
if (document.body.classList.contains("p-rail")) renderSubPanel(); else r8Tools();

// ── کارهای خودم (صفحهٔ امروز مدیر): هر ردیف قابل انتخاب و ویرایش؛ افزودن موضوع تازه با چک‌لیست ──
function r8MineRow(x, me) {
  if (x.kind === "personal" && x.own) return agOwnRow(x.own, me, renderDesk, { showDate: true });
  const li = el("li", undefined, "ag-own"), head = el("div", undefined, "ag-own-head"), late = x.date < todayISO;
  const tag = el("span", AG_KINDS[x.kind]?.[0] || "کار", "agenda-kind"); tag.style.setProperty("--hue", AG_KINDS[x.kind]?.[1] || "#1f3a60");
  if (x.kind === "task" && x.task) {
    const t = x.task, box = el("input"); box.type = "checkbox"; box.checked = t.status === "done"; box.setAttribute("aria-label", `انجام شد: ${t.title}`);
    box.addEventListener("change", () => { try { adminModel.setStatus(t.id, box.checked ? "done" : "todo"); storeSoon(); renderDesk(); } catch (e) { box.checked = false; message("mydesk-status", e.message, true); } });
    head.append(box);
  }
  const title = action("", x.go || (() => {}), "ag-own-title"); title.append(tag, el("b", x.text));
  head.append(title, el("small", late ? `عقب‌افتاده · ${jalaliText(x.date)}` : x.date === todayISO ? "امروز" : "فردا", late ? "late" : "muted"));
  if (x.go) head.append(action(x.kind === "task" ? "ویرایش" : "باز کردن", x.go, "text-button"));
  li.append(head); return li;
}
function r8MineAdd(me) {
  const det = el("details", undefined, "r8-mine-add"); det.append(el("summary", "موضوع تازه برای خودم"));
  const f = el("form", undefined, "agenda-add"), tx = textInput("", 200), dt = dateInput(todayISO), tm = textInput("", 5), cl = el("textarea"), msg = el("small", "", "late");
  tx.placeholder = "موضوع اصلی"; tx.required = true; tx.setAttribute("aria-label", "موضوع اصلی"); dt.setAttribute("aria-label", "روز"); tm.placeholder = "ساعت (اختیاری)"; tm.inputMode = "numeric"; tm.setAttribute("aria-label", "ساعت");
  cl.rows = 3; cl.maxLength = 2000; cl.placeholder = "چک‌لیست (هر خط یک مورد، اختیاری)"; cl.setAttribute("aria-label", "موارد چک‌لیست، هر خط یک مورد");
  f.append(tx, dt, tm, cl, submitButton("افزودن"), msg);
  f.addEventListener("submit", e => { e.preventDefault(); try {
    const t = normalizeDigits(tm.value).trim(); if (t && !/^\d{1,2}:\d{2}$/.test(t)) throw new Error("ساعت را مثل ۰۹:۳۰ بنویسید.");
    const d = readDate(dt) || todayISO, stamp = Date.now().toString(36), list = ((demo.state.myAgenda ||= {})[me] ||= []);
    list.push({ id: `ag-${stamp}`, date: d, time: t, text: tx.value.trim(), done: false, checklist: cl.value.split("\n").map(x => x.trim()).filter(Boolean).slice(0, 50).map((x, i) => ({ id: `chk-${stamp}-${i}`, text: x, done: false })) });
    storeSoon(); renderDesk(); message("mydesk-status", d > addDays(todayISO, 1) ? `موضوع برای ${jalaliText(d)} ثبت شد؛ در «تقویم من» دیده می‌شود.` : "موضوع ثبت شد.");
  } catch (err) { msg.textContent = err.message; } });
  det.append(f); return det;
}
renderDesk = (orig => function (...a) {
  const out = orig.apply(this, a), box = document.querySelector("#mydesk-root .r5-mine"); if (!box) return out;
  const me = internal.me; let items = []; try { items = r5MyItems(); } catch (e) { console.warn(e); }
  box.querySelectorAll(":scope > ul, :scope > .p-empty, :scope > .text-button, :scope > .r8-mine-add").forEach(n => n.remove());
  box.append(r8MineAdd(me));
  if (!items.length) box.append(el("p", "کار بازی به نام شما نیست.", "p-empty"));
  else { const ul = el("ul", undefined, "r5-mine-list r8-mine"); for (const x of items.slice(0, 30)) ul.append(r8MineRow(x, me)); box.append(ul);
    if (items.length > 30) box.append(action(`همه (${faDigits(items.length)})`, openDeskAgenda, "text-button")); }
  return out;
})(renderDesk);
// کارکنان دیگر: موضوع‌های شخصیِ امروز و عقب‌افتاده هم در «کارهای امروز» می‌آید و با زدنش تقویم همان روز باز می‌شود.
deskTasks = (orig => function (...a) {
  const out = orig.apply(this, a), me = internal.me;
  for (const p of (demo.state.myAgenda || {})[me] || []) { const d = agDay(p.date); if (p.done || !d || d > todayISO) continue; const n = (p.checklist || []).length, k = (p.checklist || []).filter(i => i.done).length;
    out.push({ k: "internal", title: p.text, sub: n ? `چک‌لیست ${faDigits(k)} از ${faDigits(n)}` : "موضوع شخصی", when: d < todayISO ? `عقب‌افتاده · ${jalaliText(d)}` : "امروز", act: "باز کردن", run: () => { agState.month = jalaliMonthStart(d); agState.pick = d; openDeskAgenda(); } }); }
  return out;
})(deskTasks);

// ── روز عوض شد (صفحهٔ باز از دیروز): تاریخ «امروز» پنل قدیمی است؛ اگر صفحه پنهان است تازه می‌شود، وگرنه پیام کوتاه ──
{
  const tday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const check = () => {
    if (tday() === todayISO) return;
    if (document.visibilityState === "hidden" && !(typeof storeState === "object" && storeState.busy)) { location.reload(); return; }
    if (byId("r8-newday")) return;
    const b = el("div", undefined, "r8-newday"); b.id = "r8-newday"; b.setAttribute("role", "status");
    b.append(el("span", "روز عوض شده است؛ برای درست شدن کارهای امروز و عقب‌افتاده، صفحه را تازه کنید."), action("تازه کردن", () => location.reload(), "p-btn sm"));
    document.body.append(b);
  };
  setInterval(check, 60000); document.addEventListener("visibilitychange", check);
}

// ── لیدها: «عمل‌شده‌ها» یک صف مثل بقیهٔ نتیجه‌ها (با فیلتر مسئول و بازه)، نه کادر جدا ──
if (!LEADS_QUEUES.some(q => q[0] === "operated")) LEADS_QUEUES.splice(LEADS_QUEUES.findIndex(q => q[0] === "waiting") + 1, 0, ["operated", "عمل‌شده‌ها", "circle-check"]);
r6OperatedByCC = function () { byId("r6-cc-ops")?.remove(); };
byId("r6-cc-ops")?.remove();

// نامه‌ها: یک دکمهٔ «نامهٔ تازه» (بالای صفحه)؛ دکمهٔ تکراری «نامهٔ جدید» کنار زبانه‌ها برداشته می‌شود.
renderLetters = (orig => function (...a) { const r = orig.apply(this, a); for (const b of document.querySelectorAll("#letters-root .r5-chat-top button, #letters-root > .panel.list-filters > button")) if (b.textContent.trim() === "نامهٔ جدید") b.remove(); return r; })(renderLetters);

// ── تغذیه: ظاهر مثل بقیهٔ پنل (صف‌ها، فیلترهای تراشه‌ای، جدول) و «نوع بیماری / هدف رژیم» برای هر ویزیت ──
const NUT_CONDITIONS = ["کاهش وزن", "دیابت و پیش‌دیابت", "کبد چرب", "چربی خون بالا", "فشار خون بالا", "تیروئید", "تخمدان پلی‌کیستیک", "بارداری و شیردهی", "بیماری گوارشی", "افزایش وزن", "رژیم ورزشی", "سایر"];
let r8NutCond = "";
pa.referToNutrition = (orig => function (...a) { const v = orig.apply(this, a); if (v && r8NutCond && !v.condition) { v.condition = r8NutCond; v.history?.push({ at: demo.now(), text: `نوع بیماری / هدف رژیم: ${r8NutCond}` }); } r8NutCond = ""; return v; })(pa.referToNutrition);
function r8CondSelect(value, onPick) { const s = el("select"); options(s, [{ id: "", name: "انتخاب کنید" }, ...NUT_CONDITIONS.map(x => ({ id: x, name: x })), ...(value && !NUT_CONDITIONS.includes(value) ? [{ id: value, name: value }] : [])], value || ""); s.addEventListener("change", () => onPick(s.value)); return s; }
nutritionNewForm = (orig => function (...a) {
  const form = orig.apply(this, a), g = form.querySelector("fieldset, .bt-section"); r8NutCond = "";
  if (g) { const s = field(g, "نوع بیماری / هدف رژیم", r8CondSelect("", v => { r8NutCond = v; })); s.required = true; const note = [...g.querySelectorAll(".bt-field")].find(l => /یادداشت/.test(l.textContent)); if (note) note.before(s.closest(".bt-field")); }
  return form;
})(nutritionNewForm);
nutritionRecord = (orig => function (v, ...a) {
  const form = orig.call(this, v, ...a), head = form.querySelector(".cc-record-head, header, h3");
  const box = el("div", undefined, "bt-section r8-nut-cond"), s = r8CondSelect(v.condition || "", val => { v.condition = val; v.history?.push({ at: demo.now(), text: `نوع بیماری / هدف رژیم: ${val || "پاک شد"}` }); storeSoon(); message("nutrition-status", "نوع بیماری ثبت شد."); });
  const l = el("label", undefined, "bt-field"); l.append(el("span", "نوع بیماری / هدف رژیم"), s); box.append(l);
  (head?.nextSibling ? head.after(box) : form.prepend(box));
  return form;
})(nutritionRecord);
const r8Nut = { q: "open", cond: "all" };
renderNutrition = (orig => function (...a) {
  if (nutritionState.open) return orig.apply(this, a);
  syncPatient();
  const root = byId("nutrition-root"); if (!root) return; root.replaceChildren();
  if (!nutritionState.ready) { nutritionState.from = addDays(todayISO, -30); nutritionState.to = addDays(todayISO, 60); nutritionState.ready = true; }
  if (["preop", "postop"].includes(nutritionState.group)) nutritionState.group = "all";
  const all = demo.state.nutritionVisits.filter(v => v.status !== "cancelled" && !["preop", "postop"].includes(v.group));
  const pool = all.filter(v => (nutritionState.group === "all" || v.group === nutritionState.group) && (r8Nut.cond === "all" || (r8Nut.cond === "none" ? !v.condition : v.condition === r8Nut.cond)));
  const inR = v => v.status === "open" ? (!nutritionState.to || v.dueDate <= nutritionState.to) : inRange(v.dueDate, nutritionState);
  const Q = [["open", "همهٔ باز", v => v.status === "open"], ["unscheduled", "هماهنگ‌نشده", v => v.status === "open" && !v.scheduled], ["unpaid", "پرداخت‌نشده", v => v.status === "open" && v.payment === "unpaid"],
    ["today", "ویزیت امروز", v => v.status === "open" && v.dueDate === todayISO], ["late", "عقب‌افتاده", v => v.status === "open" && v.dueDate < todayISO], ["visited", "ویزیت‌شده", v => v.status === "visited"], ["all", "همه", () => true]];
  const head = el("div", undefined, "lq-head"), links = el("div", undefined, "lq-links"); links.append(action("ویزیت تازه", () => { nutritionState.open = "new"; renderNutrition(); }, "p-btn primary")); head.append(links);
  const qs = el("div", undefined, "lq-row"); qs.setAttribute("role", "tablist"); qs.setAttribute("aria-label", "صف ویزیت‌های تغذیه");
  for (const [k, t, f] of Q) { const n = pool.filter(v => f(v) && inR(v)).length, b = action("", () => { r8Nut.q = k; renderNutrition(); }, `lq${r8Nut.q === k ? " active" : ""}${n ? "" : " zero"}`); b.setAttribute("role", "tab"); b.setAttribute("aria-selected", String(r8Nut.q === k)); b.append(el("span", t), el("b", faDigits(n))); qs.append(b); }
  const list = pool.filter(v => Q.find(q => q[0] === r8Nut.q)[2](v) && inR(v)).sort((x, y) => x.dueDate.localeCompare(y.dueDate));
  const card = el("section", undefined, "lq-card"), filters = el("div", undefined, "lq-chips");
  filters.append(chipSelect("گروه", "group", [{ id: "all", name: "همه" }, ...Object.entries(pa.nutritionGroups).filter(([k]) => !["preop", "postop"].includes(k)).map(([id, name]) => ({ id, name }))], renderNutrition, nutritionState),
    chipSelect("نوع بیماری", "cond", [{ id: "all", name: "همه" }, ...NUT_CONDITIONS.map(x => ({ id: x, name: x })), { id: "none", name: "ثبت نشده" }], renderNutrition, r8Nut));
  const range = dateRangeControl(nutritionState, renderNutrition, "تاریخ ویزیت"); range.classList.add("lq-range"); filters.append(range, el("span", `${faDigits(list.length)} ویزیت`, "lq-total"));
  const wrap = el("div", undefined, "list-table lq-wrap"), table = el("table", undefined, "bt-table lq-table tbl"), thead = el("thead"), hr = el("tr"), body = el("tbody");
  for (const h of ["بیمار", "نوع بیماری / هدف", "گروه", "موعد ویزیت", "پرداخت", "وضعیت", "ارجاع از"]) hr.append(el("th", h));
  thead.append(hr); table.append(thead, body); wrap.append(table);
  for (const v of list.slice(0, 300)) {
    const tr = el("tr"), name = person(v.personId), who = el("td", undefined, "lq-who"), cell = el("div", undefined, "cell"), nm = el("div"); tr.tabIndex = 0; tr.dataset.personId = v.personId;
    const open = () => { nutritionState.open = v.id; renderNutrition(); };
    nm.append(action(name, open, "row-open")); cell.append(avatar(name), nm); who.append(cell);
    const due = el("td"); due.append(el("span", `${jalaliText(v.dueDate)}${v.scheduled ? "" : " · هماهنگ‌نشده"}`)); if (v.status === "open" && v.dueDate < todayISO) due.append(el("small", " · عقب‌افتاده", "late"));
    const stt = el("td"); stt.append(el("span", v.status === "visited" ? "ویزیت‌شده" : Object.fromEntries(pa.nutritionColumns)[pa.nutritionColumn(v)] || "باز", `tag ${v.status === "visited" ? "success" : v.dueDate < todayISO ? "cc-tag-due" : "cc-tag-follow"}`));
    tr.append(who, el("td", v.condition || "ثبت نشده", v.condition ? "" : "muted"), el("td", pa.nutritionGroups[v.group] || "—"), due, el("td", pa.payments[v.payment] || "—"), stt, el("td", v.from || "—"));
    tr.addEventListener("click", e => { if (!e.target.closest("a,button")) open(); }); tr.addEventListener("keydown", e => { if (e.key === "Enter" && e.target === tr) open(); });
    body.append(tr);
  }
  if (!list.length) { const tr = el("tr"), td = el("td", "در این صف و بازه ویزیتی نیست.", "bt-empty"); td.colSpan = 7; tr.append(td); body.append(tr); }
  card.append(filters, wrap); root.append(head, qs, card);
})(renderNutrition);
if (byId("view-nutrition")?.classList.contains("active")) renderNutrition();
LQ_SKIP.add("nutrition");

// ── پشتیبانی: هر بیمار یک بار در هر فهرست، جابه‌جایی درست بین فهرست‌ها ──
// ۱) عمل انجام‌شده‌ای که هیچ مرحلهٔ پیگیری ندارد «دوره کامل» نیست؛ صف جدا و ساخت مراحل با یک کلیک.
const R8_PERIODS = [["تماس ۷۲ ساعته", "hours", 72], ["ویزیت دو هفته", "weeks", 2], ["ویزیت یک‌ونیم ماه", "months", 1.5], ["ویزیت سه ماه", "months", 3], ["هپی‌کال چهار ماه", "months", 4], ["ویزیت شش ماه", "months", 6], ["ویزیت نه ماه", "months", 9], ["ویزیت یک‌سال", "months", 12]];
function r8MakeFollowups(c, s) {
  const base = String(s.actualDate || s.date).slice(0, 10), stamp = Date.now().toString(36); let n = 0;
  for (const [label, unit, value] of R8_PERIODS) {
    if (demo.state.followups.some(f => f.caseId === c.id && f.label === label)) continue;
    const dueDate = unit === "months" ? demo.addCalendarMonths(base, value) : addDays(base, unit === "hours" ? Math.round(value / 24) : value * 7);
    // مرحله‌ای که موعدش بیش از دو هفته گذشته، باز نمی‌ماند تا فهرست امروز از ردیف‌های کهنه پر نشود؛ «بی‌سابقه» ثبت می‌شود.
    const old = dueDate < addDays(todayISO, -14);
    demo.state.followups.push({ id: `fu-r8-${stamp}-${n++}`, caseId: c.id, surgeryId: s.id, owner: s.supportOwner || "", label, days: Math.round((Date.parse(dueDate) - Date.parse(base)) / 864e5), periodUnit: unit, periodValue: value, dueDate, status: old ? "done" : "open", ...(old ? { result: "بی‌سابقه (ساخته‌شده بعد از موعد)", doneAt: demo.now() } : {}) });
  }
  c.history.push({ at: demo.now(), text: `مراحل پیگیری بعد عمل ساخته شد (${faDigits(n)} مرحله) · ${staffName(internal.me)}` });
  storeSoon(); return n;
}
svTag = (orig => r => !r.fus.length ? el("span", "بدون مراحل پیگیری", "tag map-missing") : orig(r))(svTag);
svMatch = (orig => (r, q) => q === "noplan" ? !r.fus.length : q === "done" ? (!r.next && r.fus.length > 0) : orig(r, q))(svMatch);
renderVisitBoard = (orig => function (...a) {
  const out = orig.apply(this, a), strip = document.querySelector("#support-visit-board .sv-boxes");
  if (strip && !strip.querySelector('[data-q="noplan"]')) { const n = svRows().filter(r => !r.fus.length && (svState.owner === "all" || r.owner === svState.owner)).length;
    if (n || svState.queue === "noplan") { const b = action("", () => { svState.queue = "noplan"; renderVisitBoard(); }, `booking-box${svState.queue === "noplan" ? " active" : ""}`); b.dataset.q = "noplan"; b.append(el("span", "بدون مراحل پیگیری"), el("strong", faDigits(n))); strip.prepend(b); } }
  const rec = document.querySelector("#support-visit-board .sv-record"); if (rec && !rec.querySelector(".r8-mkfu")) { const c = demo.state.cases.find(x => x.id === rec.dataset.caseId), s = c && demo.state.surgeries.filter(x => x.caseId === c.id && x.status === "completed").at(-1);
    if (c && s && !svFollowups(c.id).length) { const box = el("div", undefined, "data-message warning r8-mkfu"); box.append(el("span", "این عمل هیچ مرحلهٔ پیگیری ندارد و در فهرست‌های پشتیبانی دیده نمی‌شد."), action("ساخت مراحل پیگیری", () => { const n = r8MakeFollowups(c, s); renderVisitBoard(); message("support-board-status", `${faDigits(n)} مرحله ساخته شد؛ مراحلی که بیش از دو هفته از موعدشان گذشته «بی‌سابقه» بسته شدند.`); }, "refresh-button")); rec.querySelector(".record-steps, .sv-steps")?.after(box) || rec.prepend(box); } }
  return out;
})(renderVisitBoard);
// ۲) کار امروز پشتیبان: از هر بیمار فقط نزدیک‌ترین مرحلهٔ باز (نه همهٔ مرحله‌های عقب‌افتاده‌اش، که بیمار را چند بار نشان می‌داد).
deskTasks = (orig => function (...a) {
  const out = orig.apply(this, a); if (myUnit() !== "support") return out;
  const seen = new Set(); return out.filter(x => { if (!x.p || !["call", "visit"].includes(x.k) || x.l) return true; if (seen.has(x.p)) return false; seen.add(x.p); return true; });
})(deskTasks);
agendaItems = (orig => function (...a) {
  const out = orig.apply(this, a), seen = new Set();
  return out.filter(x => { if (x.kind !== "postop") return true; const k = x.text.split(" · ")[0] + "|" + (x.done ? 1 : 0); if (seen.has(k)) return false; seen.add(k); return true; });
})(agendaItems);
// ۳) جلسهٔ گروهی: بیماری که در جلسهٔ باز دیگری از همین مرحله هم هست علامت می‌خورد و با یک کلیک از آن جلسه برداشته می‌شود؛
//    افزودن به جلسهٔ تازه، بیمار را از جلسهٔ باز قبلی همان مرحله جابه‌جا می‌کند. جلسهٔ روزگذشتهٔ برگزارنشده هشدار دارد.
const r8DueSessions = () => gsList().filter(s => !s.held && s.date <= todayISO).sort((a, b) => a.date.localeCompare(b.date));
// صفحهٔ امروز پشتیبانی و تغذیه: هر جلسهٔ منتظر تأیید یک کار است
deskTasks = (orig => function (...a) {
  const out = orig.apply(this, a); if (!["support", "nutrition"].includes(myUnit()) || !canView("groupsessions")) return out;
  for (const x of r8DueSessions()) out.push({ k: "internal", title: `تأیید جلسهٔ گروهی ${gsStages().find(([d]) => d === x.stage)?.[1] || ""}`, sub: `${faDigits(x.members.length)} نفر · برگزار شد یا نشد؟`, when: x.date < todayISO ? `عقب‌افتاده · ${jalaliText(x.date)}` : "امروز", act: "تأیید", run: () => { gsCal.open = x.id; gsCal.person = null; navigateToView("groupsessions"); } });
  return out;
})(deskTasks);
function r8OtherSessions(cur, caseId) { return gsList().filter(s => s !== cur && !s.held && s.stage === cur.stage && s.members.some(m => m.caseId === caseId)); }
renderGroupSessions = (orig => function (...a) {
  const out = orig.apply(this, a), root = byId("groupsessions-root"); if (!root) return out;
  const cur = gsCal.open && !gsCal.person && gsList().find(s => s.id === gsCal.open);
  if (cur) {
    [...root.querySelectorAll(".gs-members > li")].forEach((li, i) => { const m = cur.members[i]; if (!m) return; const others = r8OtherSessions(cur, m.caseId); if (!others.length) return;
      const w = el("div", undefined, "r8-dup"); w.append(el("span", `در جلسهٔ ${others.map(s => dayLabel(s.date).split("،")[0]).join("، ")} هم هست`, "tag map-missing"));
      if (!cur.held) w.append(action("برداشتن از جلسهٔ دیگر", () => { for (const s of others) s.members = s.members.filter(x => x.caseId !== m.caseId); storeSoon(); renderGroupSessions(); message("groupsessions-status", `${person(m.personId)} فقط در همین جلسه ماند.`); }, "text-button"));
      li.querySelector(".gs-who")?.append(w); });
    if (!cur.held && cur.date < todayISO) root.querySelector(".gs-session")?.prepend(Object.assign(el("p", "روز این جلسه گذشته ولی «برگزار شد» نخورده است. اگر برگزار شده حضور هر نفر و چک‌لیست را ثبت کنید؛ اگر برگزار نشده جلسه را حذف کنید تا بیماران در جلسهٔ بعدی بیایند.", "data-message warning")));
  } else if (!gsCal.person) {
    // جلسه‌هایی که روزشان رسیده یا گذشته و هنوز تأیید نشده‌اند: فهرست جدا با «تأیید برگزاری» و «برگزار نشد»
    const due = r8DueSessions();
    if (due.length) {
      const box = el("section", undefined, "panel r8-due"), name = s => gsStages().find(([d]) => d === s.stage)?.[1] || "";
      box.append(el("h3", `جلسه‌های منتظر تأیید (${faDigits(due.length)})`), el("p", "روز این جلسه‌ها رسیده است. اگر برگزار شد، حضور هر نفر و چک‌لیست را ثبت و «برگزار شد» را بزنید؛ اگر برگزار نشد، افرادش به فهرست جلسهٔ بعدی برمی‌گردند.", "muted"));
      box.append(dataTable(["روز", "جلسه", "ساعت", "افراد", "حضور ثبت‌شده", ""], due.map(x => { const k = Object.values(x.attendance || {}).filter(Boolean).length, acts = el("div", undefined, "bt-actions");
        acts.append(action("تأیید برگزاری", () => { gsCal.open = x.id; gsCal.person = null; renderGroupSessions(); window.scrollTo({ top: 0 }); }),
          action("برگزار نشد", () => askThen({ title: "جلسه برگزار نشد؟", body: `جلسهٔ ${name(x)} · ${dayLabel(x.date)} از تقویم برداشته می‌شود و ${faDigits(x.members.length)} نفرش دوباره در پیشنهادهای جلسهٔ بعدی همین مرحله می‌آیند.`, ok: "برگزار نشد" }, () => {
            const i = gsList().indexOf(x); if (i >= 0) gsList().splice(i, 1); storeSoon(); renderGroupSessions(); message("groupsessions-status", "جلسه برداشته شد؛ افرادش در جلسهٔ بعدی پیشنهاد می‌شوند."); }), "text-button"));
        return [dayLabel(x.date), name(x), faDigits(x.time || ""), faDigits(x.members.length), `${faDigits(k)} از ${faDigits(x.members.length)}`, acts]; })));
      root.prepend(box);
    }
  }
  return out;
})(renderGroupSessions);
{ const push0 = Array.prototype.push; // افزودن عضو به جلسه از هر مسیر: از جلسهٔ باز دیگرِ همان مرحله برداشته می‌شود.
  document.addEventListener("click", () => { for (const s of gsList()) if (!s.held && !s.members.__r8) { Object.defineProperty(s.members, "__r8", { value: true }); s.members.push = function (...items) { for (const m of items) for (const o of gsList()) if (o !== s && !o.held && o.stage === s.stage) o.members = o.members.filter(x => x.caseId !== m?.caseId); return push0.apply(this, items); }; } }, true);
}

// ── پنل بیمار: بیمار نوبت‌های خالیِ تعریف‌شده را می‌بیند و خودش زمان را انتخاب می‌کند ──
// پنل کارکنان (هر کاربری که اجازهٔ نوبت‌دهی دارد) هر ۱۰ دقیقه نوبت‌های خالی ۲۱ روز آینده را منتشر می‌کند؛
// درخواستِ دارای ساعت، اگر آن ساعت هنوز خالی باشد، خودکار نوبت می‌شود و پاسخ «نوبت شما …» در پنل بیمار می‌آید.
const R8_PP = { surgery: ["surgery", "surgery", "جراحی چاقی"], therapy: ["surgery", "surgery", "جراحی درمانی"], ampoule: ["ampoule", "ampoule", "آمپول لاغری"], nutrition: ["surgery", "nutrition", "تغذیه"], beauty: ["beauty", "beauty", "زیبایی"] };
const r8Pub = { at: 0, busy: false, sig: "" };
const r8CanBook = () => typeof ppStaff === "function" && ppStaff() && !session.demo && (typeof canView !== "function" || canView("appointments"));
function r8FreeSlots(days = 21) {
  if (!(demo.state.bookingSchedule?.rows || []).length) return []; // فقط زمان‌هایی که پذیرش در «برنامهٔ نوبت‌دهی» تعریف کرده
  const out = [];
  for (let i = 1; i <= days; i++) { const day = addDays(todayISO, i);
    for (const [pp, [svc, dep]] of Object.entries(R8_PP)) { const department = deptOption(dep); if (!department) continue;
      let times = []; try { times = demo.slots(day, svc, "", null, { department }); } catch { times = []; }
      for (const time of times) out.push({ service: pp, day, time, place: department }); } }
  return out;
}
async function r8PublishSlots(force) {
  if (!r8CanBook() || r8Pub.busy || (!force && Date.now() - r8Pub.at < 600000)) return;
  if (!(typeof storeState === "object" && storeState.ready)) return; // دادهٔ ذخیره‌شده هنوز نیامده: فهرست خالی نفرستیم تا نوبت‌های خالیِ منتشرشده پاک نشود
  r8Pub.busy = true;
  try { const items = r8FreeSlots(), sig = JSON.stringify(items); if (force || sig !== r8Pub.sig) { await ppPost("/api/patient/slots", { items }); r8Pub.sig = sig; } }
  catch (e) { console.warn("انتشار نوبت‌های خالی:", e.message); } finally { r8Pub.busy = false; r8Pub.at = Date.now(); }
}
async function r8AutoBook() {
  if (!r8CanBook()) return;
  await r7PortalLoad(true);
  for (const x of (r7Portal.rows || []).filter(r => r.time && r.day)) {
    const [svc, dep, name] = R8_PP[x.service] || [], department = dep && deptOption(dep);
    if (!svc || !department || !demo.people.some(p => p.id === x.personId)) continue;
    let free = false; try { free = demo.slots(x.day, svc, x.personId, null, { department }).includes(x.time); } catch {}
    try {
      if (!free) { await ppPost("/api/patient/requests/update", { id: x.id, status: "rejected", reply: "این زمان هم‌زمان پر شد؛ لطفاً زمان دیگری انتخاب کنید.", expect: "new" }); continue; }
      // اول درخواست برداشته می‌شود؛ اگر همکار دیگری زودتر برداشته، این‌جا کاری نمی‌شود.
      const claim = await fetch("/api/patient/requests/update", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: x.id, status: "done", reply: `نوبت ${name} شما ثبت شد: ${dayLabel(x.day)}، ساعت ${faDigits(x.time)}`, expect: "new" }) });
      if (!claim.ok) continue;
      const src = demo.state.leads.find(l => l.personId === x.personId)?.source, a = demo.book({ personId: x.personId, source: demo.sources.includes(src) ? src : "تماس مستقیم کلینیک", owner: "پذیرش", service: svc, department, date: x.day, time: x.time, createdFrom: "reception", recordedBy: "پنل بیمار" });
      a.history.push({ at: demo.now(), text: `نوبت را خود بیمار از پنل بیمار انتخاب کرد (${name})` }); a.fromPatientPortal = true;
      storeSoon(); message("demo-appointment-status", `نوبت ${person(x.personId)} از پنل بیمار خودکار ثبت شد: ${dayLabel(x.day)} ساعت ${faDigits(x.time)}`);
    } catch (e) { console.warn("ثبت خودکار نوبت پنل بیمار:", e.message); ppPost("/api/patient/requests/update", { id: x.id, status: "rejected", reply: "نوبت خودکار ثبت نشد؛ پذیرش با شما تماس می‌گیرد." }).catch(() => {}); message("demo-appointment-status", `نوبت پنل بیمار ثبت نشد: ${e.message}`, true); }
  }
  r7Portal.rows = (r7Portal.rows || []).filter(r => !r.time); r7PortalPanel();
  if (typeof patientSync === "function") setTimeout(patientSync, 1500);
  r8PublishSlots(true);
}
demo.book = (orig => function (...a) { const r = orig.apply(this, a); r8Pub.at = 0; setTimeout(() => r8PublishSlots(), 3000); return r; })(demo.book);
setInterval(() => { r8AutoBook(); r8PublishSlots(); }, 90000);
setTimeout(() => { r8AutoBook(); }, 20000);

// ── صفحهٔ اپراتور کال‌سنتر: یک عنوان، یک دکمهٔ لید جدید، جست‌وجو درست بالای همان فهرست ──
const R8_CC_VIEWS = ["ccsalmani", "ccmohseni", "ccampoule"];
function r8CcTidy(v) {
  const root = byId(`view-${v}`); if (!root) return;
  const tools = root.querySelector(":scope > .data-tools"), table = byId(`${v}-table`);
  if (tools && table && tools.nextElementSibling !== table) table.before(tools);
  root.classList.add("r8-cc");
  const st = ccView?.[v]; // اگر صفحه پیش از لایهٔ کپسول‌ها ساخته شده بود، یک بار دوباره ساخته می‌شود
  if (table && st && !st.open && st.mode !== "new" && !table.querySelector(".cc-queue-boxes, .cc-board") && table.querySelector(".list-filters")) renderOperatorSheets();
}
document.addEventListener("clinic:view", e => { if (R8_CC_VIEWS.includes(e.detail)) requestAnimationFrame(() => r8CcTidy(e.detail)); });
for (const v of R8_CC_VIEWS) if (byId(`view-${v}`)?.classList.contains("active")) r8CcTidy(v);

// ── دسترسی‌ها (دستور مدیر ۱۴۰۵/۰۹/۲۸) ──
// ۱) صفحه‌هایی که برای یک نقش بسته است («!نام صفحه» در مجوزهای نقش؛ از سرور می‌آید)
canView = (orig => function (view) {
  const p = typeof permsFor === "function" ? permsFor(internal.me) : [];
  if (Array.isArray(p) && !p.includes("*") && p.includes(`!${view}`)) return false;
  return orig(view);
})(canView);
// ۲) مارکتینگ فقط بخش مارکتینگ را می‌بیند؛ ثبت لید اینستاگرام و فرم سایت برای آن‌ها زیر همان بخش مارکتینگ است.
const R8_LEAD_ENTRY = ["instagramleads", "websiteintake"];
const r8HubOrig = new Map();
function r8RoleHubs() {
  const leads = ALL_HUBS.find(h => h.id === "leads"), mk = ALL_HUBS.find(h => h.id === "marketing"); if (!leads || !mk) return;
  for (const h of [leads, mk]) if (!r8HubOrig.has(h)) r8HubOrig.set(h, [...h.v]);
  const mkOnly = can("leadentry") && !can("sales");
  leads.v = mkOnly ? r8HubOrig.get(leads).filter(v => !R8_LEAD_ENTRY.includes(v)) : [...r8HubOrig.get(leads)];
  mk.v = mkOnly ? [...R8_LEAD_ENTRY, ...r8HubOrig.get(mk)] : [...r8HubOrig.get(mk)];
}
// ۳) گزارش: مدیر و دکتر همه را می‌بینند؛ بقیه فقط «گزارش این بخش» بخش خودشان.
const R8_UNIT_HUBS = { callcenter: ["leads"], room: ["leads", "patients", "operation", "surgeryday"], reception: ["reception"], nutrition: ["nutrition"], support: ["support"], beauty: ["beauty"], marketing: ["marketing"], finance: ["finance"] };
const r8AllReports = () => can("reports") || myUnit() === "management";
const r8ReportOk = h => !!h && (r8AllReports() || (R8_UNIT_HUBS[myUnit()] || []).includes(h.id));
function r8PruneReports(h) {
  if (r8ReportOk(h)) return;
  for (const a of document.querySelectorAll("#p-sub .p-sub-report, .department-menu-body .department-report")) a.remove();
}
renderSubPanel = (orig => function (h) { r8RoleHubs(); const r = orig(h); if (h) r8PruneReports(h); return r; })(renderSubPanel);
openHub = (orig => function (h, trigger) { r8RoleHubs(); const r = orig(h, trigger); if (h) r8PruneReports(h); return r; })(openHub);
renderProtoNav = (orig => function (...a) { r8RoleHubs(); return orig.apply(this, a); })(renderProtoNav);
// گزارش واحدها: هر واحد فقط گزارش‌های خودش را می‌بیند و فیلتر «واحد» ندارد.
renderUnitReports = (orig => function (...a) {
  if (!r8AllReports() && meUnit()) reportsState.unit = meUnit();
  const out = orig.apply(this, a);
  if (!r8AllReports()) { const root = byId("unitreports-root"); for (const l of root?.querySelectorAll("label") || []) if (l.textContent.trim().startsWith("واحد")) l.hidden = true; for (const p of root?.querySelectorAll(":scope > .data-message") || []) if (p.textContent.includes("بدون گزارش امروز") || p.textContent.includes("همهٔ واحدها")) p.remove(); }
  return out;
})(renderUnitReports);
