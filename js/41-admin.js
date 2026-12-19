"use strict";
// «امور اداری» (تصمیم مدیر ۲۸ آبان ۱۴۰۵): بخش پروژه‌ها حذف شد. کار داخلی و اداری کلینیک (و زیبایی اداری) اینجاست؛
// اقدام‌های صورتجلسه و پیام/نامه‌ای که «تبدیل به وظیفه» می‌شود هم اینجا می‌آید.
// جای بقیهٔ پروژه‌های میزیتو: تحلیل رقبا ← گزارش بنچمارک (همین فایل)، مالی کلینیک ← بخش مالی آینده، جلسات ← صورتجلسه‌ها،
// کارهای شخصی و مدیریت کلینیک ← اهداف و برنامه‌ریزی (43-planner-minutes.js). کار بیمار در فضای «ارتباط با بیمار» است.

const adminCategories = ["خرید و لوازم مصرفی", "تعمیرات و نگهداری", "اسناد و قراردادها", "منابع انسانی", "زیبایی (اداری)", "مصوبهٔ جلسه", "سایر"];
const adminStatus = { todo: ["برای انجام", "cc-tag-new"], doing: ["در حال انجام", "cc-tag-follow"], done: ["انجام‌شده", "success"] };
const tasks = [];
function findTask(id) { return tasks.find(t => t.id === id); }
// مهلت واردشده از میزیتو ممکن است شمسی یا با ساعت باشد؛ مقایسه فقط روی روز میلادی (agDay در 86-calendars.js).
const taskDay = t => typeof agDay === "function" ? agDay(t.deadline) : String(t.deadline || "").slice(0, 10);
function taskState(t) { if (t.status === "done") return "done"; const d = taskDay(t); if (!d) return "nodate"; return d < todayISO ? "overdue" : d === todayISO ? "today" : "upcoming"; }
const taskStates = { overdue: ["دارای تأخیر", "cc-tag-due"], today: ["امروز", "cc-tag-new"], upcoming: ["دارای زمان", "cc-tag-follow"], nodate: ["بدون زمان", "neutral"], done: ["انجام‌شده", "success"] };
function taskStateLabel(t) { return taskStates[taskState(t)][0]; }
const lateDays = t => Math.round((new Date(`${todayISO}T12:00:00Z`) - new Date(`${taskDay(t)}T12:00:00Z`)) / 86400000);
const sourceName = src => ({ letter: "نامه", message: "پیام", minutes: "صورتجلسه" })[src?.type] || "";

const adminModel = {
  create(category, data) {
    if (!adminCategories.includes(category)) throw new Error("دستهٔ کار را انتخاب کنید.");
    if (!data.title?.trim()) throw new Error("عنوان کار لازم است.");
    const assignees = data.assignees?.length ? data.assignees : [internal.me];
    const t = { id: nextId("task"), category, title: data.title.trim(), description: data.description || "", assignees, deadline: data.deadline || "", status: "todo", checklist: [], comments: [], activity: [], source: data.source || null, caseId: data.caseId || "", createdBy: internal.me, createdAt: nowIso(), doneAt: null };
    tasks.push(t); t.activity.push({ text: `ثبت توسط ${staffName(internal.me)} · مسئول ${assignees.map(staffName).join("، ")}`, at: nowIso() });
    return t;
  },
  update(id, patch) {
    const t = findTask(id), changes = [];
    if (patch.title !== undefined && !patch.title.trim()) throw new Error("عنوان کار خالی است.");
    if (patch.assignees && !patch.assignees.length) throw new Error("دست‌کم یک مسئول لازم است.");
    for (const [k, label] of [["title", "عنوان"], ["category", "دسته"], ["deadline", "مهلت"], ["description", "توضیح"]]) if (patch[k] !== undefined && patch[k] !== t[k]) { changes.push(label); t[k] = patch[k]; }
    if (patch.assignees && patch.assignees.join() !== t.assignees.join()) { changes.push(`مسئولان: ${patch.assignees.map(staffName).join("، ")}`); t.assignees = patch.assignees; }
    if (patch.status && patch.status !== t.status) adminModel.setStatus(id, patch.status);
    if (changes.length) t.activity.push({ text: `${staffName(internal.me)}: ${changes.join("، ")} تغییر کرد`, at: nowIso() });
    return t;
  },
  setStatus(id, status) {
    const t = findTask(id); if (!adminStatus[status]) throw new Error("وضعیت معتبر نیست.");
    if (status === "done" && t.checklist.some(i => !i.done)) throw new Error("پیش از «انجام‌شده» همهٔ موارد چک‌لیست را تیک بزنید.");
    t.status = status; t.doneAt = status === "done" ? nowIso() : null; t.activity.push({ text: `${adminStatus[status][0]} · ${staffName(internal.me)}`, at: nowIso() });
  },
  addCheck(id, text) { if (!text.trim()) throw new Error("متن مورد خالی است."); findTask(id).checklist.push({ id: nextId("chk"), text: text.trim(), done: false, doneBy: "", doneAt: "" }); },
  toggleCheck(id, itemId) { const i = findTask(id).checklist.find(x => x.id === itemId); i.done = !i.done; i.doneBy = i.done ? internal.me : ""; i.doneAt = i.done ? nowIso() : ""; },
  comment(id, text) { if (!text.trim()) throw new Error("متن گزارش خالی است."); findTask(id).comments.push({ author: internal.me, text: text.trim(), at: nowIso() }); },
};
const taskProgress = t => t.checklist.length ? Math.round(100 * t.checklist.filter(i => i.done).length / t.checklist.length) : t.status === "done" ? 100 : 0;

// تحلیل رقبا ← گزارش بنچمارک (فیلدهای ثابت به‌جای چک‌لیست متن آزاد میزیتو).
internal.competitors = [];
const competitorFields = [["installments", "اقساط"], ["invoice", "فاکتور"], ["surgeryDays", "روزهای عمل"], ["emergency", "تماس اضطراری"], ["price", "قیمت"]];
const competitorModel = {
  save(data) {
    if (!data.name?.trim()) throw new Error("نام رقیب لازم است.");
    if (competitorFields.every(([k]) => !String(data[k] || "").trim())) throw new Error("دست‌کم یکی از اطلاعات رقیب را وارد کنید.");
    let c = data.id && internal.competitors.find(x => x.id === data.id);
    if (!c) { c = { id: nextId("comp"), history: [] }; internal.competitors.push(c); }
    Object.assign(c, { name: data.name.trim(), city: (data.city || "").trim(), note: (data.note || "").trim(), ...Object.fromEntries(competitorFields.map(([k]) => [k, String(data[k] || "").trim()])), updatedBy: internal.me, at: nowIso() });
    c.history.push({ text: `به‌روزرسانی توسط ${staffName(internal.me)}`, at: nowIso() }); return c;
  },
};

// ── دادهٔ نمونه ─────────────────────────────────────────────────────
(function seedAdmin() {
  const prev = internal.me, mk = (who, cat, data) => { internal.me = who; return adminModel.create(cat, data); };
  mk("reception", "خرید و لوازم مصرفی", { title: "سفارش لوازم مصرفی مطب", assignees: ["reception"], deadline: todayISO });
  mk("manager", "تعمیرات و نگهداری", { title: "سرویس ترازوی بادی‌آنالیز", assignees: ["reception"], deadline: addDays(todayISO, -1) });
  mk("manager", "منابع انسانی", { title: "قرارداد کارشناس پشتیبانی دوم", assignees: ["manager"], deadline: addDays(todayISO, 7) });
  const b = mk("beauty", "زیبایی (اداری)", { title: "به‌روزرسانی لیست محصولات زیبایی", assignees: ["beauty"] }); adminModel.addCheck(b.id, "قیمت‌های جدید"); adminModel.addCheck(b.id, "موجودی انبار");
  internal.me = "ghouti"; competitorModel.save({ name: "کلینیک نمونه", city: "تهران", installments: "۶ ماهه با چک", invoice: "رسمی", surgeryDays: "یکشنبه و سه‌شنبه", emergency: "شبانه‌روزی", price: "۱۸۰ میلیون", note: "پکیج شامل تغذیه" });
  internal.me = prev;
})();

// ── پیوند با میز کار، پیام، نامه و صورتجلسه ────────────────────────
function myTaskBuckets() {
  const mine = tasks.filter(t => t.status !== "done" && t.assignees.includes(internal.me)), by = s => mine.filter(t => taskState(t) === s);
  return { overdue: by("overdue"), today: by("today"), upcoming: by("upcoming"), nodate: by("nodate"), followup: tasks.filter(t => t.status !== "done" && t.createdBy === internal.me && !t.assignees.includes(internal.me)) };
}
function taskListItem(t) { const li = el("li"); li.append(action(t.title, () => openTask(t.id), "text-button"), tagOf(taskStates[taskState(t)]), el("small", `${t.category}${t.deadline ? ` · ${jalaliText(t.deadline)}` : ""}${taskState(t) === "overdue" ? ` · ${faDigits(lateDays(t))} روز تأخیر` : ""}`, "muted")); return li; }
const adminState = { preset: "all", from: "", to: "", status: "open", category: "all", scope: "all", open: null, draft: null };
function openTask(id) { if (!findTask(id)) return; Object.assign(adminState, { open: id, draft: null }); navigateToView("admin"); }
function openMyTasks(filter) { Object.assign(adminState, { open: null, draft: null, scope: filter === "followup" ? "followup" : "mine", status: filter === "overdue" ? "overdue" : "open" }); navigateToView("admin"); }
function startTaskFrom(source) { Object.assign(adminState, { open: null, draft: { title: source.title, description: source.text, caseId: source.caseId || "", category: "سایر", source: { type: source.type, id: source.id, chatId: source.chatId } } }); navigateToView("admin"); }

// ── صفحهٔ امور اداری ─────────────────────────────────────────────
function renderAdmin() {
  const root = byId("admin-root"); if (!root) return; root.replaceChildren();
  const back = action("بازگشت به فهرست", () => { adminState.open = null; adminState.draft = null; renderAdmin(); }, "text-button cc-back");
  if (adminState.draft) { root.append(back, adminForm()); return; }
  const t = adminState.open && findTask(adminState.open); if (t) { root.append(back, adminRecord(t)); return; }
  const body = listShell(root, [
    dateRangeControl(adminState, renderAdmin, "مهلت"),
    selectFilter("وضعیت", [["open", "باز"], ["overdue", "دارای تأخیر"], ["done", "انجام‌شده"], ["all", "همه"]], adminState.status, v => { adminState.status = v; renderAdmin(); }),
    selectFilter("دسته", [["all", "همهٔ دسته‌ها"], ...adminCategories.map(c => [c, c])], adminState.category, v => { adminState.category = v; renderAdmin(); }),
    selectFilter("نمایش", [["all", "همهٔ کارها"], ["mine", "کارهای من"], ["followup", "پیگیری از دیگران"]], adminState.scope, v => { adminState.scope = v; renderAdmin(); }),
    action("کار جدید", () => { adminState.draft = { title: "", category: adminCategories[0] }; renderAdmin(); }),
  ], ["", "عنوان", "دسته", "مسئول", "مهلت", "پیشرفت", "وضعیت"]);
  const shown = tasks.filter(t => (adminState.status === "all" || (adminState.status === "done" ? t.status === "done" : adminState.status === "overdue" ? taskState(t) === "overdue" : t.status !== "done"))
    && (adminState.category === "all" || t.category === adminState.category) && (adminState.scope === "all" || (adminState.scope === "mine" ? t.assignees.includes(internal.me) : t.createdBy === internal.me && !t.assignees.includes(internal.me)))
    && (!adminState.from && !adminState.to || inRange(t.deadline, adminState))).sort((a, b) => (a.deadline || "9").localeCompare(b.deadline || "9"));
  for (const t of shown) {
    const tr = el("tr", undefined, t.status === "done" ? "task-done" : ""), check = el("td"), box = el("input"); box.type = "checkbox"; box.checked = t.status === "done"; box.setAttribute("aria-label", `انجام شد: ${t.title}`);
    box.addEventListener("change", () => guarded("admin-status", () => { adminModel.setStatus(t.id, box.checked ? "done" : "todo"); renderAdmin(); })); check.append(box);
    const title = el("td"), open = action(t.title, () => { adminState.open = t.id; renderAdmin(); }, "row-open"); title.append(open); if (t.source) title.append(el("small", ` · از ${sourceName(t.source)}`, "muted"));
    const due = el("td"); due.append(el("span", t.deadline ? jalaliText(t.deadline) : "—")); if (taskState(t) === "overdue") due.append(el("small", ` · ${faDigits(lateDays(t))} روز تأخیر`, "late"));
    const st = el("td"); st.append(tagOf(adminStatus[t.status]));
    tr.append(check, title, el("td", t.category), el("td", t.assignees.map(staffName).join("، ")), due, el("td", t.checklist.length ? `${faDigits(taskProgress(t))}٪` : "—"), st);
    tr.addEventListener("click", e => { if (e.target === tr || e.target.tagName === "TD") open.click(); });
    body.append(tr);
  }
  if (!shown.length) emptyRow(body, "کاری با این فیلترها نیست؛ «کار جدید» را بزنید.", 7);
}
function adminForm() {
  const d = adminState.draft, form = el("form", undefined, "panel cc-record bt-form");
  form.append(recordHead(d.source ? "تبدیل به کار اداری" : "کار جدید", d.source ? `از ${sourceName(d.source)}؛ پیوند به منبع می‌ماند.` : "مسئول و مهلت را مشخص کنید."));
  const g = section(form, "مشخصات");
  const title = field(g, "عنوان", textInput(d.title || "", 150)), cat = field(g, "دسته", el("select")); options(cat, adminCategories, d.category || adminCategories[0]);
  const deadline = field(g, "مهلت", dateInput(""));
  const who = checkGroup(staffItems(), [internal.me], "مسئولان"); field(g, "مسئولان", who, true);
  const desc = field(g, "توضیح", el("textarea"), true); desc.maxLength = 2000; desc.value = d.description || "";
  actionsBar(form, submitButton("ثبت کار"));
  form.addEventListener("submit", e => {
    e.preventDefault(); guarded("admin-status", () => {
      const t = adminModel.create(cat.value, { title: title.value, deadline: readDate(deadline), assignees: who.values(), description: desc.value, source: d.source || null, caseId: d.caseId || "" });
      if (d.source?.type === "message") { const c = internal.chats.find(x => x.id === d.source.chatId), m = c?.messages.find(x => x.id === d.source.id); if (m) { m.taskId = t.id; internalModel.system(c.id, `کار «${t.title}» در امور اداری ثبت شد.`); } }
      if (d.source?.type === "letter") { const l = internal.letters.find(x => x.id === d.source.id); if (l) { l.taskId = t.id; l.thread.push({ kind: "reply", from: "system", text: `کار «${t.title}» در امور اداری ثبت شد.`, at: nowIso() }); } }
      adminState.draft = null; adminState.open = t.id; renderAdmin(); message("admin-status", `«${t.title}» ثبت شد.`);
    });
  });
  return form;
}
function adminRecord(t) {
  const form = el("form", undefined, "panel cc-record bt-form task-record");
  form.append(recordHead(t.title, `${t.category}${t.source ? ` · از ${sourceName(t.source)}` : ""} · ثبت ${staffName(t.createdBy)}`, tagOf(taskStates[taskState(t)])));
  const g = section(form, "مشخصات");
  const title = field(g, "عنوان", textInput(t.title, 150)), cat = field(g, "دسته", el("select")); options(cat, adminCategories, t.category);
  const status = field(g, "وضعیت", el("select")); options(status, Object.entries(adminStatus).map(([id, v]) => ({ id, name: v[0] })), t.status);
  const deadline = field(g, "مهلت", dateInput(t.deadline));
  const who = checkGroup(staffItems(), t.assignees, "مسئولان"); field(g, "مسئولان", who, true);
  const desc = field(g, "توضیح", el("textarea"), true); desc.maxLength = 2000; desc.value = t.description;
  if (t.caseId) g.append(action("پروندهٔ بیمار مرتبط", () => openCase(t.caseId), "text-button"));
  const cl = el("fieldset", undefined, "bt-section task-checklist"), ul = el("ul", undefined, "checklist"); cl.append(el("legend", `چک‌لیست (${faDigits(t.checklist.filter(i => i.done).length)}/${faDigits(t.checklist.length)})`));
  for (const i of t.checklist) { const li = el("li", undefined, i.done ? "done" : ""), l = el("label"), c = el("input"); c.type = "checkbox"; c.checked = i.done; c.addEventListener("change", () => { adminModel.toggleCheck(t.id, i.id); renderAdmin(); }); l.append(c, el("span", i.text)); li.append(l); if (i.done) li.append(el("small", `${staffName(i.doneBy)} · ${timestamp(i.doneAt)}`, "muted")); ul.append(li); }
  if (!t.checklist.length) ul.append(el("li", "چک‌لیست ندارد.", "muted"));
  const add = el("div", undefined, "checklist-add"), item = textInput("", 150); item.placeholder = "مورد تازه"; item.setAttribute("aria-label", "مورد تازهٔ چک‌لیست");
  add.append(item, action("افزودن", () => guarded("admin-status", () => { adminModel.addCheck(t.id, item.value); renderAdmin(); }), "text-button")); cl.append(ul, add); form.append(cl);
  const rep = el("fieldset", undefined, "bt-section"); rep.append(el("legend", `گزارش‌ها (${faDigits(t.comments.length)})`));
  const ol = el("ol", undefined, "letter-thread"); for (const c of t.comments) { const li = el("li", undefined, "letter-entry"); li.append(el("strong", staffName(c.author)), el("p", c.text), el("small", timestamp(c.at), "muted")); ol.append(li); }
  const note = el("textarea"); note.maxLength = 1000; note.rows = 2; note.placeholder = "گزارش کار…"; note.setAttribute("aria-label", "متن گزارش");
  rep.append(ol, note, action("ثبت گزارش", () => guarded("admin-status", () => { adminModel.comment(t.id, note.value); renderAdmin(); }), "text-button")); form.append(rep);
  const hist = el("details", undefined, "auto-fields"); hist.append(el("summary", "سابقه"), renderHistory(t.activity)); form.append(hist);
  actionsBar(form, submitButton("ثبت تغییرات"));
  form.addEventListener("submit", e => { e.preventDefault(); guarded("admin-status", () => { adminModel.update(t.id, { title: title.value, category: cat.value, status: status.value, deadline: readDate(deadline), assignees: who.values(), description: desc.value }); renderAdmin(); message("admin-status", "کار ذخیره شد."); }); });
  return form;
}

// ── تحلیل رقبا در گزارش بنچمارک ────────────────────────────────────
const competitorState = { open: null };
function renderCompetitors() {
  const view = byId("view-benchmark"); if (!view) return;
  let root = byId("competitors-root");
  if (!root) { root = el("section", undefined, "competitors"); root.id = "competitors-root"; const head = view.querySelector(".section-heading"); head ? head.after(root) : view.prepend(root); }
  root.replaceChildren(el("h3", "تحلیل رقبا"), el("p", "از پروژهٔ «هماهنگی بیماران و اتاق آقای قوتی» میزیتو؛ هر رقیب با فیلدهای ثابت.", "muted"));
  const status = el("p", undefined, "data-message"); status.id = "competitors-status"; status.setAttribute("role", "status");
  const c = competitorState.open === "new" ? {} : competitorState.open && internal.competitors.find(x => x.id === competitorState.open);
  if (c) {
    const form = el("form", undefined, "panel cc-record bt-form"), g = section(form, c.name || "رقیب جدید");
    const name = field(g, "نام رقیب", textInput(c.name || "", 100)), city = field(g, "شهر", textInput(c.city || "", 60));
    const inputs = Object.fromEntries(competitorFields.map(([k, label]) => [k, field(g, label, textInput(c[k] || "", 200))]));
    const note = field(g, "توضیح", el("textarea"), true); note.maxLength = 600; note.value = c.note || "";
    actionsBar(form, submitButton("ثبت"), action("انصراف", () => { competitorState.open = null; renderCompetitors(); }, "text-button"));
    form.addEventListener("submit", e => { e.preventDefault(); guarded("competitors-status", () => { competitorModel.save({ id: c.id, name: name.value, city: city.value, note: note.value, ...Object.fromEntries(Object.entries(inputs).map(([k, i]) => [k, i.value])) }); competitorState.open = null; renderCompetitors(); }); });
    root.append(form, status); return;
  }
  const wrap = el("div", undefined, "panel list-table"), table = el("table", undefined, "bt-table"), head = el("tr"), body = el("tbody");
  for (const h of ["رقیب", "شهر", ...competitorFields.map(f => f[1]), "به‌روزرسانی"]) { const th = el("th", h); th.scope = "col"; head.append(th); }
  const thead = el("thead"); thead.append(head); table.append(thead, body); wrap.append(table);
  for (const x of internal.competitors) rowWith(body, x.name, () => { competitorState.open = x.id; renderCompetitors(); }, [x.city || "—", ...competitorFields.map(([k]) => x[k] || "—"), `${staffName(x.updatedBy)} · ${timestamp(x.at)}`]);
  if (!internal.competitors.length) emptyRow(body, "رقیبی ثبت نشده است.", 8);
  root.append(action("رقیب جدید", () => { competitorState.open = "new"; renderCompetitors(); }), wrap, status);
}
document.addEventListener("clinic:view", e => { if (e.detail === "benchmark") renderCompetitors(); });

internalRenderers.admin = renderAdmin;
rerenderInternal();
