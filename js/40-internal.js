"use strict";
// فضای «داخلی کلینیک» (جایگزین میزیتو): میز کار، گفت‌وگو و گروه‌ها، نامه‌ها (پاراف و ارجاع مثل میزیتو)، گزارش واحدها، برنامهٔ محتوا.
// امور اداری در 41-admin.js؛ اهداف و صورتجلسه در 43-planner-minutes.js. همه حافظه‌ای و آزمایشی‌اند؛ با بازخوانی صفحه پاک می‌شوند. نام بیمار فقط از دادهٔ ساختگی دمو.
// مرجع: MIZITO_TO_PORTAL.md در ریشهٔ کلینیک.

const units = { services: "خدمات", management: "مدیریت", callcenter: "کال‌سنتر", reception: "پذیرش", room: "اتاق قوتی", support: "پشتیبانی", nutrition: "تغذیه", marketing: "محتوا و تبلیغات", finance: "مالی", beauty: "زیبایی" };
const staff = [
  ["manager", "مدیر کلینیک", "management"], ["salmani", "سلمانی", "callcenter"], ["mohseni", "محسنی‌پور", "callcenter"],
  ["reception", "مسئول پذیرش (نمایشی)", "reception"], ["ghouti", "قوتی", "room"], ["mohammadreza", "محمدرضا", "room"], ["ghaffari", "غفاری", "support"],
  ["ima", "ایما", "support"], ["khoshsorour", "خوش‌سرور", "support"], ["zakeri", "ذاکری", "support"], ["nutrition", "کیمیا محمدی", "nutrition"],
  ["setayesh", "ستایش", "marketing"], ["fatemeh", "فاطمه", "marketing"], ["finance", "مسئول مالی", "finance"], ["beauty", "کارشناس زیبایی", "beauty"], ["ghasemi", "قاسمی", "beauty"], ["dorsa", "درسا", "reception"], ["owner", "دکتر ایرانمنش", "management"], ["kasra", "کسری", "marketing"], ["negin", "نگین لطفی", "marketing"], ["faraji", "فرجی", "finance"], ["sharifi", "شریفی", "services"],
].map(([id, name, unit]) => ({ id, name, unit }));
// نام کسانی که دیگر در فهرست نیستند (حذف‌شده یا نمایشی) برای سوابق قدیمی
const staffFormer = new Map([["abdollahi", "عبداللهی"], ["melika", "خوش‌سرور"], ["dabbagh", "دباغ"], ["ahmadi", "احمدی"], ["chabok", "چابک"]]);
const staffName = id => id === "system" ? "سیستم" : staff.find(s => s.id === id)?.name || staffFormer.get(id) || id;
// پیشنهادی؛ در نسخهٔ نهایی هر عدد که در بخش بیمار ثبت می‌شود خودکار پر شود.
const unitMetrics = {
  callcenter: ["تماس گرفته‌شده", "پاسخ داده‌شده", "نوبت ثبت‌شده"], reception: ["پذیرش", "عدم حضور", "کنسلی"], room: ["مشاوره", "رزرو عمل", "کنسلی عمل"],
  support: ["تماس پیگیری", "ویزیت ثبت‌شده", "ارجاع"], nutrition: ["ویزیت آنلاین", "جلسهٔ گروهی"], marketing: ["محتوای منتشرشده", "لید ورودی", "تبلیغ فعال"],
  finance: ["پروندهٔ مالی بسته‌شده", "چک ثبت‌شده"], beauty: ["تماس", "نوبت"],
};
const reportStatus = { sent: ["ارسال‌شده", "cc-tag-new"], seen: ["دیده شد", "success"], revise: ["نیاز به اصلاح", "cc-tag-due"] };
// برچسب‌های نامه؛ «انبار» و بخش‌های عملیاتی دیگر به درخواست مدیر ۱۴۰۵/۰۹/۱۴ اضافه شد.
const letterLabels = ["فروش", "تبلیغات", "پشتیبانی", "مالی", "انبار", "خرید و تدارکات", "اتاق عمل", "پذیرش", "کال‌سنتر", "آمپول", "تغذیه", "زیبایی", "منابع انسانی", "تعمیرات و تأسیسات", "فنی و پنل", "گزارش مدیریت"];
const decisionStatus = { pending: ["منتظر تصمیم", "cc-tag-due"], approved: ["تأیید شد", "success"], rejected: ["رد شد", "map-missing"], info: ["نیاز به اطلاعات", "cc-tag-follow"] };
const contentStatus = { idea: ["ایده", "neutral"], making: ["در تولید", "cc-tag-follow"], review: ["نیاز به تأیید", "cc-tag-due"], ready: ["آمادهٔ انتشار", "cc-tag-new"], published: ["منتشر شد", "success"] };
const contentChannels = ["پست اینستاگرام", "ریلز", "استوری", "سایت", "تلگرام", "تبلیغ اینستاگرام", "تبلیغ گوگل", "پیامک", "وبینار"];
const contentServices = ["جراحی چاقی", "آمپول", "درمانی", "زیبایی", "برند کلینیک"];

const internal = { me: "manager", seq: 0, reports: [], letters: [], decisions: [], content: [], chats: [], read: {} };
const nextId = prefix => `${prefix}-${globalThis.clinicId ? globalThis.clinicId(() => ++internal.seq) : ++internal.seq}`;
const nowIso = () => new Date().toISOString();
const meUnit = () => staff.find(s => s.id === internal.me)?.unit;
const isManager = () => internal.me === "manager";
const tagOf = ([text, cls]) => el("span", text, `tag ${cls}`);
const isoDay = iso => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));

// ── مدل ──────────────────────────────────────────────────────────────
const internalModel = {
  saveReport(unit, date, author, metrics, done, issues, request) {
    if (!unitMetrics[unit]) throw new Error("واحد گزارش را انتخاب کنید.");
    if (!done.trim()) throw new Error("کارهای انجام‌شده را بنویسید.");
    let r = internal.reports.find(x => x.unit === unit && x.date === date);
    if (!r) { r = { id: nextId("rep"), unit, date, history: [] }; internal.reports.push(r); }
    Object.assign(r, { author, metrics, done, issues, request, status: "sent" });
    r.history.push({ text: `گزارش توسط ${staffName(author)} ثبت شد`, at: nowIso() });
    return r;
  },
  reviewReport(id, status, comment) {
    const r = internal.reports.find(x => x.id === id);
    if (status === "revise" && !comment.trim()) throw new Error("برای برگشت به اصلاح، توضیح لازم است.");
    Object.assign(r, { status, comment });
    r.history.push({ text: `${reportStatus[status][0]} توسط مدیر${comment ? ` · ${comment}` : ""}`, at: nowIso() });
    return r;
  },
  // نامه مثل کارتابل میزیتو: پیام یا «درخواست تصمیم»، چند گیرنده، رشتهٔ پاسخ و پاراف (ارجاع با یادداشت)، برچسب، آرشیو.
  sendLetter({ kind, subject, body, to, labels, attachment }) {
    if (!subject.trim() || !body.trim()) throw new Error("موضوع و متن نامه لازم است.");
    to = [...new Set(to)].filter(x => x && x !== internal.me);
    if (!to.length) throw new Error("دست‌کم یک گیرنده انتخاب کنید.");
    const l = { id: nextId("let"), kind, subject: subject.trim(), body: body.trim(), from: internal.me, to, labels, attachment, at: nowIso(), thread: [], parafTo: [], archivedBy: [], readBy: { [internal.me]: nowIso() } };
    if (kind === "decision") l.decision = { status: "pending" };
    internal.letters.push(l); return l;
  },
  replyLetter(id, text) {
    if (!text.trim()) throw new Error("متن پاسخ خالی است.");
    const l = internal.letters.find(x => x.id === id); l.thread.push({ kind: "reply", from: internal.me, text: text.trim(), at: nowIso() });
    l.archivedBy = []; l.readBy[internal.me] = nowIso();
  },
  parafLetter(id, to, note) {
    if (!to) throw new Error("ارجاع‌گیرنده را انتخاب کنید.");
    if (!note.trim()) throw new Error("یادداشت ارجاع را بنویسید.");
    const l = internal.letters.find(x => x.id === id); l.thread.push({ kind: "paraf", from: internal.me, to, text: note.trim(), at: nowIso() });
    if (!l.parafTo.includes(to)) l.parafTo.push(to); l.archivedBy = l.archivedBy.filter(x => x !== to); l.readBy[internal.me] = nowIso();
  },
  decide(id, status, note) {
    const l = internal.letters.find(x => x.id === id);
    if (l.kind !== "decision") throw new Error("این نامه درخواست تصمیم نیست.");
    if (!l.to.includes(internal.me) && !l.parafTo.includes(internal.me)) throw new Error("فقط گیرندهٔ نامه تصمیم می‌گیرد.");
    if (status !== "approved" && !note.trim()) throw new Error("برای رد یا درخواست اطلاعات، توضیح لازم است.");
    l.decision = { status, by: internal.me, at: nowIso(), note: note.trim() };
    l.thread.push({ kind: "decision", from: internal.me, text: `${decisionStatus[status][0]}${note.trim() ? ` · ${note.trim()}` : ""}`, at: nowIso() });
    internal.decisions.push({ letterId: l.id, subject: l.subject, status, note: note.trim(), by: internal.me, at: nowIso() });
    l.readBy[internal.me] = nowIso();
  },
  archiveLetter(id) { const l = internal.letters.find(x => x.id === id); if (!l.archivedBy.includes(internal.me)) l.archivedBy.push(internal.me); },
  markLetterRead(l) { l.readBy[internal.me] = nowIso(); },
  send(chatId, text, caseId) {
    if (!text.trim()) throw new Error("متن پیام خالی است.");
    const c = internal.chats.find(x => x.id === chatId);
    if (c.kind === "channel" && !isManager()) throw new Error("در کانال فقط مدیر پیام می‌فرستد.");
    c.messages.push({ id: nextId("msg"), from: internal.me, text: text.trim(), at: nowIso(), caseId: caseId || "", readBy: {} });
    internalModel.markRead(c);
  },
  system(chatId, text) { const c = internal.chats.find(x => x.id === chatId); if (c) c.messages.push({ id: nextId("msg"), from: "system", text, at: nowIso(), readBy: {} }); },
  directChat(other) {
    const members = [internal.me, other].sort();
    let c = internal.chats.find(x => x.kind === "direct" && x.members.join() === members.join());
    if (!c) { c = { id: nextId("chat"), kind: "direct", members, messages: [] }; internal.chats.push(c); }
    return c;
  },
  markRead(c) { const at = nowIso(); for (const m of c.messages) if (m.from !== internal.me && m.readBy && !m.readBy[internal.me]) m.readBy[internal.me] = at; (internal.read[c.id] ||= {})[internal.me] = c.messages.length; },
  unread(c) { return c.messages.slice(internal.read[c.id]?.[internal.me] || 0).filter(m => m.from !== internal.me).length; },
  saveContent(data) {
    if (!data.title.trim()) throw new Error("عنوان محتوا لازم است.");
    if (!data.date) throw new Error("تاریخ انتشار را وارد کنید.");
    if (data.status === "published" && !data.link.trim()) throw new Error("برای «منتشر شد» نشانی انتشار لازم است.");
    if (data.status === "ready" && !isManager()) { const old = internal.content.find(x => x.id === data.id); if (old?.status !== "ready") throw new Error("«آمادهٔ انتشار» را مدیر تأیید می‌کند؛ «نیاز به تأیید» بزنید."); }
    let c = data.id && internal.content.find(x => x.id === data.id);
    if (!c) { c = { id: nextId("cnt"), history: [] }; internal.content.push(c); }
    const before = c.status; Object.assign(c, data, { id: c.id });
    c.history.push({ text: before ? (before !== c.status ? `${contentStatus[before][0]} به ${contentStatus[c.status][0]} · ${staffName(internal.me)}` : `ویرایش توسط ${staffName(internal.me)}`) : `ثبت توسط ${staffName(internal.me)}`, at: nowIso() });
    return c;
  },
};
const chatName = c => c.kind === "direct" ? staffName(c.members.find(m => m !== internal.me) || c.members[0]) : c.name;
const visibleChats = () => internal.chats.filter(c => c.members.includes(internal.me));
const letterParticipants = l => new Set([l.from, ...l.to, ...l.parafTo]);
const letterLastAt = l => l.thread.at(-1)?.at || l.at;
const letterUnread = l => letterParticipants(l).has(internal.me) && (l.thread.at(-1)?.from || l.from) !== internal.me && (l.readBy[internal.me] || "") < letterLastAt(l);
const letterBox = {
  inbox: l => (l.to.includes(internal.me) || l.parafTo.includes(internal.me)) && !l.archivedBy.includes(internal.me),
  outbox: l => l.from === internal.me && !l.archivedBy.includes(internal.me),
  paraf: l => l.thread.some(t => t.kind === "paraf" && (t.from === internal.me || t.to === internal.me)),
  archive: l => l.archivedBy.includes(internal.me),
};
const myInbox = () => internal.letters.filter(letterBox.inbox);
const awaitingMyDecision = () => internal.letters.filter(l => l.kind === "decision" && l.decision.status === "pending" && (l.to.includes(internal.me) || l.parafTo.includes(internal.me)));

// ── دادهٔ نمونه ─────────────────────────────────────────────────────
(function seedInternal() {
  const ago = (min) => new Date(Date.now() - min * 60000).toISOString();
  const all = staff.map(s => s.id), of = (...u) => ["manager", ...staff.filter(s => u.includes(s.unit)).map(s => s.id)];
  const groups = [
    ["channel", "کانال اطلاع‌رسانی عمومی کلینیک", all], ["group", "هماهنگی بیماران", all], ["group", "سؤالات", all], ["group", "آموزش", all],
    ["group", "بیماران عمل‌شده", of("room", "support", "callcenter")], ["group", "گزارش‌های مدیریتی", ["manager", "ghouti", "finance"]],
    ["group", "مشاورهٔ مالی و نوبت عمل", of("room", "callcenter", "finance")], ["group", "شمار تماس روزانهٔ اینستاگرام", of("marketing", "callcenter")],
    ["group", "کال‌سنتر", of("callcenter")], ["group", "مدیریت بیماران کلینیک", of("reception", "room", "support")], ["group", "پشتیبانی", of("support", "nutrition")],
  ];
  for (const [kind, name, members] of groups) internal.chats.push({ id: nextId("chat"), kind, name, members, messages: [] });
  const g = name => internal.chats.find(c => c.name === name), msg = (from, text, min, caseId = "") => ({ id: nextId("msg"), from, text, at: ago(min), caseId, readBy: {} });
  g("کانال اطلاع‌رسانی عمومی کلینیک").messages.push(msg("manager", "جلسهٔ هماهنگی هفتگی شنبه ساعت ۹ برگزار می‌شود.", 600));
  g("کال‌سنتر").messages.push(msg("salmani", "پیگیری‌های ۴۸ ساعتهٔ امروز تمام شد؛ دو مورد به فردا موکول شد.", 90), msg("mohseni", "لیدهای فرم سایت امروز بیشتر از روزهای قبل است.", 40));
  g("مشاورهٔ مالی و نوبت عمل").messages.push(msg("ghouti", "برنامهٔ عمل‌های هفتهٔ بعد بسته شد.", 120));
  g("پشتیبانی").messages.push(msg("ghaffari", "این بیمار برای ویزیت ۷۲ ساعته هنوز پاسخ نداده است.", 30, demo.state.cases[0]?.id || ""));
  for (const c of internal.chats) (internal.read[c.id] ||= {}).manager = c.kind === "channel" ? c.messages.length : 0;

  const prev = internal.me;
  internal.me = "ghouti";
  internalModel.sendLetter({ kind: "decision", subject: "تأیید قیمت پکیج جدید اسلیو", body: "پیشنهاد قیمت پکیج اسلیو برای ماه آینده آماده است؛ لطفاً تأیید کنید.", to: ["manager"], labels: ["فروش", "مالی"], attachment: "جدول قیمت" });
  internal.me = "setayesh";
  const l2 = internalModel.sendLetter({ kind: "message", subject: "گزارش لیدهای کمپین هفته", body: "فایل گزارش لیدهای کمپین این هفته پیوست است.", to: ["manager", "fatemeh"], labels: ["تبلیغات"], attachment: "گزارش لیدها" });
  internal.me = "manager";
  internalModel.parafLetter(l2.id, "mohseni", "خانم محسنی‌پور، لیدهای کمپین را امروز تماس بگیرید.");
  internal.me = "salmani";
  internalModel.saveReport("callcenter", todayISO, "salmani", { "تماس گرفته‌شده": "۴۲", "پاسخ داده‌شده": "۲۸", "نوبت ثبت‌شده": "۶" }, "پیگیری‌های ۴۸ ساعته و لیدهای جدید سایت.", "چند شماره خاموش بود.", "");
  internal.me = "ghaffari";
  internalModel.saveReport("support", addDays(todayISO, -1), "ghaffari", { "تماس پیگیری": "۱۸", "ویزیت ثبت‌شده": "۵", "ارجاع": "۲" }, "تماس‌های ۷۲ ساعته و ماهانه.", "", "نیاز به پشتیبان دوم برای روزهای شلوغ.");
  internal.me = "setayesh";
  internalModel.saveContent({ title: "تجربهٔ بیمار پس از اسلیو", channel: "ریلز", service: "جراحی چاقی", owner: "setayesh", date: addDays(todayISO, 2), status: "review", link: "", note: "رضایت‌نامهٔ انتشار گرفته شده است." });
  internalModel.saveContent({ title: "پرسش‌های رایج آمپول", channel: "پست اینستاگرام", service: "آمپول", owner: "setayesh", date: addDays(todayISO, 5), status: "making", link: "", note: "" });
  internal.me = "fatemeh";
  internalModel.saveContent({ title: "کمپین ماه جاری جراحی چاقی", channel: "تبلیغ اینستاگرام", service: "جراحی چاقی", owner: "fatemeh", date: addDays(todayISO, -3), status: "published", link: "instagram.com/p/نمونه", note: "" });
  internal.me = prev;
})();

// ── قطعه‌های مشترک ─────────────────────────────────────────────────
function listShell(root, filters, headers) {
  const bar = el("div", undefined, "panel list-filters"); bar.append(...filters); root.append(bar);
  const wrap = el("div", undefined, "panel list-table"), table = el("table", undefined, "bt-table"), head = el("tr"), body = el("tbody"), thead = el("thead");
  for (const h of headers) { const th = el("th", h); th.scope = "col"; head.append(th); }
  thead.append(head); table.append(thead, body); wrap.append(table); root.append(wrap);
  return body;
}
function selectFilter(label, choices, value, onChange) {
  const l = el("label", label), s = el("select"); options(s, choices.map(([id, name]) => ({ id, name })), value); l.append(s);
  s.addEventListener("change", () => onChange(s.value)); return l;
}
function rowWith(body, openText, onOpen, cells, cls) {
  const tr = el("tr", undefined, cls), name = el("td"), open = action(openText, onOpen, "row-open"); name.append(open); tr.append(name);
  for (const c of cells) { const td = el("td"); typeof c === "string" ? td.textContent = c : td.append(c); tr.append(td); }
  tr.addEventListener("click", e => { if (e.target === tr || e.target.tagName === "TD") open.click(); });
  body.append(tr); return tr;
}
function groupRow(body, text, cols) { const tr = el("tr", undefined, "group-row"), td = el("td", text); td.colSpan = cols; tr.append(td); body.append(tr); }
function emptyRow(body, text, cols) { const tr = el("tr"), td = el("td", text, "bt-empty"); td.colSpan = cols; tr.append(td); body.append(tr); }
function recordHead(title, sub, tag) {
  const head = el("header", undefined, "cc-record-head"), who = el("div"); who.append(el("h3", title), el("p", sub, "muted")); head.append(who); if (tag) head.append(tag); return head;
}
function field(grid, label, control, wide) { const l = el(control.classList?.contains("check-grid") || control.tagName === "DIV" ? "div" : "label", undefined, `bt-field${wide ? " bt-wide bt-area" : ""}`); l.append(el("span", label), control); grid.append(l); return control; }
function section(form, legend, hint) { const set = el("fieldset", undefined, "bt-section"), grid = el("div", undefined, "bt-grid"); set.append(el("legend", legend)); if (hint) set.append(el("small", hint)); set.append(grid); form.append(set); return grid; }
function staffSelect(value, blank, ids) { const s = el("select"); options(s, [...(blank ? [{ id: "", name: blank }] : []), ...staff.filter(p => !ids || ids.includes(p.id)).map(p => ({ id: p.id, name: `${p.name} · ${units[p.unit]}` }))], value); return s; }
// چند انتخابی با تیک (گیرندگان، مسئولان، برچسب‌ها).
function checkGroup(items, selected, name) {
  const box = el("div", undefined, "check-grid"); box.setAttribute("role", "group"); box.setAttribute("aria-label", name);
  for (const [id, text] of items) { const l = el("label", undefined, "check-chip"), c = el("input"); c.type = "checkbox"; c.value = id; c.checked = selected.includes(id); l.append(c, el("span", text)); box.append(l); }
  box.values = () => Array.from(box.querySelectorAll("input:checked")).map(i => i.value); return box;
}
const staffItems = (ids) => staff.filter(p => !ids || ids.includes(p.id)).map(p => [p.id, p.name]);
function textInput(value, max = 120) { const i = el("input"); i.value = value || ""; i.maxLength = max; return i; }
function actionsBar(form, ...buttons) { const bar = el("div", undefined, "bt-actions cc-actions"); bar.append(...buttons); form.append(bar); }
function submitButton(text) { const b = el("button", text, "refresh-button"); b.type = "submit"; return b; }
function dateInput(iso) { const i = el("input"); i.inputMode = "numeric"; i.placeholder = "۱۴۰۵/۰۸/۲۵"; i.value = jalaliText(iso); return i; }
function readDate(input) { const v = input.value.trim(); return v ? parseSheetDate(v) : ""; }
function guarded(statusId, fn) { try { fn(); } catch (e) { message(statusId, e.message, true); } }
function timeBucket(iso) { const d = isoDay(iso); return d === todayISO ? "امروز" : d === addDays(todayISO, -1) ? "دیروز" : d >= addDays(todayISO, -7) ? "هفتهٔ گذشته" : "قدیمی‌تر"; }

// ── میز کار ─────────────────────────────────────────────────────────
function renderWorkdesk() {
  const root = byId("workdesk-root"); root.replaceChildren();
  const unread = visibleChats().reduce((n, c) => n + internalModel.unread(c), 0), inbox = myInbox(), unreadLetters = inbox.filter(letterUnread).length;
  const required = Object.keys(unitMetrics), sentToday = new Set(internal.reports.filter(r => r.date === todayISO).map(r => r.unit));
  const tasks = typeof myTaskBuckets === "function" ? myTaskBuckets() : null;
  const metrics = el("div", undefined, "demo-metrics workdesk-metrics");
  const card = (label, value, foot, go, tone) => { const a = el("article", undefined, `panel demo-metric${tone ? ` tone-${tone}` : ""}`); a.append(el("span", label), el("strong", faDigits(value)), el("small", foot, "muted"), action("باز کردن", go, "text-button")); metrics.append(a); };
  if (tasks) {
    card("کارهای امروز من", tasks.today.length, "مهلت یا یادآوری امروز", () => openMyTasks("today"));
    card("کارهای دارای تأخیر", tasks.overdue.length, "مهلت گذشته و انجام‌نشده", () => openMyTasks("overdue"), tasks.overdue.length ? "due" : "");
    card("پیگیری از دیگران", tasks.followup.length, "کارهایی که شما ساخته‌اید و دست دیگران است", () => openMyTasks("followup"));
  }
  card("پیام خوانده‌نشده", unread, "در گروه‌ها و گفت‌وگوها", () => navigateToView("chat"));
  card("نامهٔ خوانده‌نشده", unreadLetters, `${faDigits(awaitingMyDecision().length)} درخواست تصمیم منتظر شما`, () => { lettersState.box = "inbox"; navigateToView("letters"); });
  card("گزارش امروز واحدها", `${sentToday.size} از ${required.length}`, "واحدهایی که گزارش امروز را فرستاده‌اند", () => navigateToView("unitreports"));
  root.append(metrics);
  const panel = (title, rows, empty) => { const p = el("section", undefined, "panel workdesk-list"); p.append(el("h3", title)); if (!rows.length) p.append(el("p", empty, "muted")); else { const ul = el("ul"); ul.append(...rows); p.append(ul); } return p; };
  const grid = el("div", undefined, "workdesk-grid");
  if (tasks) grid.append(panel("کارهای من", [...tasks.overdue, ...tasks.today, ...tasks.upcoming].slice(0, 8).map(taskListItem), "کار بازی ندارید."));
  grid.append(panel("نامه‌های کارتابل من", inbox.sort((a, b) => letterLastAt(b).localeCompare(letterLastAt(a))).slice(0, 6).map(l => { const li = el("li", undefined, letterUnread(l) ? "unread" : ""); li.append(action(l.subject, () => { lettersState.open = l.id; navigateToView("letters"); }, "text-button"), ...(l.decision ? [tagOf(decisionStatus[l.decision.status])] : []), el("small", `${staffName(l.from)} · ${timestamp(letterLastAt(l))}`, "muted")); return li; }), "کارتابل شما خالی است."));
  grid.append(panel("واحدهای بدون گزارش امروز", required.filter(u => !sentToday.has(u)).map(u => { const li = el("li"); li.append(el("span", units[u]), action("ثبت گزارش", () => { reportsState.open = "new"; reportsState.unit = u; navigateToView("unitreports"); }, "text-button")); return li; }), "همهٔ واحدها گزارش امروز را فرستاده‌اند."));
  if (typeof projectProgressPanel === "function") grid.append(projectProgressPanel());
  root.append(grid);
}

// ── گفت‌وگو و گروه‌ها ───────────────────────────────────────────────
const chatState = { kind: "all", unread: "all", open: null };
function renderChat() {
  const root = byId("chat-root"); root.replaceChildren();
  const current = chatState.open && internal.chats.find(c => c.id === chatState.open && c.members.includes(internal.me));
  if (current) { internalModel.markRead(current); root.append(action("بازگشت به فهرست", () => { chatState.open = null; renderChat(); }, "text-button cc-back"), chatThread(current)); return; }
  const start = el("label", "گفت‌وگوی تازه با"), who = staffSelect("", "همکار را انتخاب کنید"); who.querySelector(`option[value="${internal.me}"]`)?.remove(); start.append(who);
  who.addEventListener("change", () => { if (!who.value) return; chatState.open = internalModel.directChat(who.value).id; renderChat(); });
  const body = listShell(root, [
    selectFilter("نوع", [["all", "همه"], ["group", "گروه‌ها"], ["channel", "کانال‌ها"], ["direct", "خصوصی"]], chatState.kind, v => { chatState.kind = v; renderChat(); }),
    selectFilter("وضعیت", [["all", "همه"], ["unread", "خوانده‌نشده"]], chatState.unread, v => { chatState.unread = v; renderChat(); }),
    start,
  ], ["گفت‌وگو", "آخرین پیام", "زمان", "خوانده‌نشده"]);
  const kindOf = c => c.kind;
  const shown = visibleChats().filter(c => (chatState.kind === "all" || kindOf(c) === chatState.kind) && (chatState.unread === "all" || internalModel.unread(c)))
    .sort((a, b) => (b.messages.at(-1)?.at || "").localeCompare(a.messages.at(-1)?.at || ""));
  for (const c of shown) {
    const last = c.messages.at(-1), n = internalModel.unread(c), name = el("span"); name.append(chatName(c)); if (c.kind === "channel") name.append(el("small", " · کانال", "muted"));
    rowWith(body, chatName(c), () => { chatState.open = c.id; renderChat(); }, [last ? `${staffName(last.from)}: ${last.text.slice(0, 60)}` : "هنوز پیامی نیست", last ? timestamp(last.at) : "—", n ? el("span", faDigits(n), "tag cc-tag-new") : el("span", "—", "muted")]);
  }
  if (!shown.length) emptyRow(body, "گفت‌وگویی با این فیلترها نیست.", 4);
}
function chatThread(c, statusId = "chat-status") {
  const record = el("article", undefined, "panel cc-record bt-form chat-thread");
  record.append(recordHead(chatName(c), c.kind === "direct" ? "گفت‌وگوی خصوصی" : `${c.kind === "channel" ? "کانال · فقط مدیر می‌نویسد · " : ""}${faDigits(c.members.length)} عضو`));
  const list = el("ol", undefined, "chat-messages");
  let lastDay = "";
  for (const m of c.messages) {
    const day = isoDay(m.at); if (day !== lastDay) { list.append(el("li", dayLabel(day), "chat-day")); lastDay = day; }
    if (m.from === "system") { list.append(el("li", m.text, "system")); continue; }
    const li = el("li", undefined, m.from === internal.me ? "mine" : ""); li.append(el("strong", staffName(m.from)), el("p", m.text));
    if (m.caseId && demo.state.cases.some(x => x.id === m.caseId)) li.append(action(`پروندهٔ ${person(demo.state.cases.find(x => x.id === m.caseId).personId)}`, () => openCase(m.caseId), "text-button"));
    const foot = el("div", undefined, "chat-foot"), readers = Object.entries(m.readBy || {});
    foot.append(el("small", timestamp(m.at), "muted"));
    if (readers.length) { const d = el("details", undefined, "chat-readers"); d.append(el("summary", `خوانده‌شده توسط ${faDigits(readers.length)}`)); const ul = el("ul"); for (const [who, at] of readers) ul.append(el("li", `${staffName(who)} · ${timestamp(at)}`)); d.append(ul); foot.append(d); }
    if (m.taskId) foot.append(action("وظیفهٔ ساخته‌شده", () => openTask(m.taskId), "text-button"));
    else if (typeof startTaskFrom === "function") foot.append(action("تبدیل به وظیفه", () => startTaskFrom({ type: "message", chatId: c.id, id: m.id, title: m.text.slice(0, 80), text: m.text, caseId: m.caseId, projectId: c.projectId }), "text-button"));
    li.append(foot); list.append(li);
  }
  if (!c.messages.length) list.append(el("li", "اولین پیام را بنویسید.", "muted"));
  record.append(list);
  if (c.kind === "channel" && !isManager()) { record.append(el("p", "در کانال فقط مدیر پیام می‌فرستد.", "data-message")); return record; }
  const form = el("form", undefined, "chat-compose"), text = el("textarea"); text.maxLength = 1000; text.rows = 2; text.placeholder = "پیام…"; text.setAttribute("aria-label", "متن پیام");
  const link = el("select"); options(link, [{ id: "", name: "بدون پرونده" }, ...demo.state.cases.map(x => ({ id: x.id, name: `${person(x.personId)} · ${demo.services[x.service]}` }))], ""); link.setAttribute("aria-label", "پیوند به پروندهٔ بیمار");
  form.append(text, labelled("پیوند به پرونده", link), submitButton("ارسال"));
  form.addEventListener("submit", e => { e.preventDefault(); guarded(statusId, () => { internalModel.send(c.id, text.value, link.value); message(statusId, ""); document.dispatchEvent(new CustomEvent("internal:changed")); }); });
  text.addEventListener("keydown", e => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) form.requestSubmit(); });
  record.append(form);
  return record;
}

// ── نامه‌ها (کارتابل مثل میزیتو) ──────────────────────────────────────
const lettersState = { preset: "all", from: "", to: "", box: "inbox", label: "all", open: null };
const letterBoxes = [["inbox", "صندوق ورودی"], ["outbox", "صندوق خروجی"], ["paraf", "پاراف‌های من"], ["archive", "آرشیو"], ["decisions", "دفتر تصمیم‌ها"]];
function renderLetters() {
  const root = byId("letters-root"); root.replaceChildren();
  const back = action("بازگشت به کارتابل", () => { lettersState.open = null; renderLetters(); }, "text-button cc-back");
  if (lettersState.open === "new") { root.append(back, letterForm()); return; }
  const current = lettersState.open && internal.letters.find(l => l.id === lettersState.open && letterParticipants(l).has(internal.me));
  if (current) { internalModel.markLetterRead(current); root.append(back, letterRecord(current)); return; }
  const count = key => internal.letters.filter(l => letterBox[key]?.(l) && (key !== "inbox" || letterUnread(l))).length;
  const filters = [
    dateRangeControl(lettersState, renderLetters, "تاریخ"),
    selectFilter("صندوق", letterBoxes.map(([k, v]) => [k, k === "inbox" ? `${v} (${faDigits(count("inbox"))} نخوانده)` : v]), lettersState.box, v => { lettersState.box = v; renderLetters(); }),
    selectFilter("برچسب", [["all", "همهٔ برچسب‌ها"], ...letterLabels.map(x => [x, x])], lettersState.label, v => { lettersState.label = v; renderLetters(); }),
    action("نامهٔ جدید", () => { lettersState.open = "new"; renderLetters(); }),
  ];
  if (lettersState.box === "decisions") {
    const body = listShell(root, filters, ["موضوع", "تصمیم", "توضیح", "تصمیم‌گیرنده", "زمان"]);
    const shown = internal.decisions.filter(d => inRange(isoDay(d.at), lettersState)).slice().reverse();
    for (const d of shown) rowWith(body, d.subject, () => { lettersState.open = d.letterId; renderLetters(); }, [tagOf(decisionStatus[d.status]), d.note || "—", staffName(d.by), timestamp(d.at)]);
    if (!shown.length) emptyRow(body, "هنوز تصمیمی ثبت نشده است.", 5);
    return;
  }
  const body = listShell(root, filters, ["موضوع", "فرستنده", "آخرین اظهارنظر", "برچسب", "رشته", "وضعیت"]);
  const shown = internal.letters.filter(l => letterBox[lettersState.box](l) && inRange(isoDay(letterLastAt(l)), lettersState) && (lettersState.label === "all" || l.labels.includes(lettersState.label)))
    .sort((a, b) => letterLastAt(b).localeCompare(letterLastAt(a)));
  let bucket = "";
  for (const l of shown) {
    const b = timeBucket(letterLastAt(l)); if (b !== bucket) { groupRow(body, b, 6); bucket = b; }
    const last = l.thread.at(-1), preview = last ? `${staffName(last.from)}${last.kind === "paraf" ? ` به ${staffName(last.to)}` : ""}: ${last.text}` : l.body;
    const labels = el("span", undefined, "tag-list"); for (const x of l.labels) labels.append(el("span", x, "tag neutral"));
    rowWith(body, l.subject, () => { lettersState.open = l.id; renderLetters(); }, [staffName(l.from), preview.slice(0, 70), labels, faDigits(l.thread.length + 1), l.decision ? tagOf(decisionStatus[l.decision.status]) : (l.taskId ? el("span", "وظیفه دارد", "tag cc-tag-follow") : "—")], letterUnread(l) ? "unread" : "");
  }
  if (!shown.length) emptyRow(body, lettersState.box === "inbox" ? "کارتابل شما خالی است." : "نامه‌ای با این فیلترها نیست.", 6);
}
function letterForm() {
  const form = el("form", undefined, "panel cc-record bt-form");
  form.append(recordHead("نامهٔ جدید", "پیام یا درخواست تصمیم؛ گیرنده می‌تواند پاسخ دهد یا به همکار دیگر ارجاع (پاراف) کند."));
  const head = section(form, "گیرندگان و نوع");
  const kind = field(head, "نوع", el("select")); options(kind, [{ id: "message", name: "پیام" }, { id: "decision", name: "درخواست تصمیم" }], "message");
  const to = checkGroup(staffItems().filter(([id]) => id !== internal.me), [], "گیرندگان"); field(head, "به", to, true);
  const content = section(form, "متن", "پیوست فعلاً فقط نام فایل است؛ بارگذاری فایل در مرحلهٔ بعد.");
  const subject = field(content, "موضوع", textInput("", 150)), body = field(content, "متن", el("textarea"), true); body.maxLength = 4000;
  const labels = checkGroup(letterLabels.map(x => [x, x]), [], "برچسب‌ها"); field(content, "برچسب‌ها", labels, true);
  const attach = field(content, "پیوست", textInput(""));
  actionsBar(form, submitButton("ارسال"));
  form.addEventListener("submit", e => { e.preventDefault(); guarded("letters-status", () => { const l = internalModel.sendLetter({ kind: kind.value, subject: subject.value, body: body.value, to: to.values(), labels: labels.values(), attachment: attach.value.trim() }); lettersState.open = null; lettersState.box = "outbox"; renderLetters(); message("letters-status", `«${l.subject}» برای ${l.to.map(staffName).join("، ")} فرستاده شد.`); }); });
  return form;
}
function letterRecord(l) {
  const record = el("article", undefined, "panel cc-record bt-form"), done = msg => { renderLetters(); if (msg) message("letters-status", msg); };
  record.append(recordHead(l.subject, `${staffName(l.from)} به ${[...l.to].map(staffName).join("، ")} · ${timestamp(l.at)}`, l.decision ? tagOf(decisionStatus[l.decision.status]) : null));
  if (l.labels.length) { const t = el("div", undefined, "tag-list"); for (const x of l.labels) t.append(el("span", x, "tag neutral")); record.append(t); }
  const thread = el("ol", undefined, "letter-thread");
  const first = el("li", undefined, "letter-entry"); first.append(el("strong", staffName(l.from)), el("p", l.body)); if (l.attachment) first.append(el("small", `پیوست: ${l.attachment}`, "muted")); first.append(el("small", timestamp(l.at), "muted")); thread.append(first);
  for (const t of l.thread) { const li = el("li", undefined, `letter-entry ${t.kind}`); li.append(el("strong", t.kind === "paraf" ? `پاراف ${staffName(t.from)} به ${staffName(t.to)}` : t.kind === "decision" ? `تصمیم ${staffName(t.from)}` : staffName(t.from)), el("p", t.text), el("small", timestamp(t.at), "muted")); thread.append(li); }
  record.append(thread);
  if (l.taskId && typeof findTask === "function") { const t = findTask(l.taskId); if (t) { const p = el("p", undefined, "data-message"); p.append(`وظیفه: ${t.title} · ${taskStateLabel(t)} `, action("باز کردن وظیفه", () => openTask(t.id), "text-button")); record.append(p); } }
  if (l.kind === "decision" && l.decision.status === "pending" && (l.to.includes(internal.me) || l.parafTo.includes(internal.me))) {
    const g = section(record, "تصمیم", "تصمیم در «دفتر تصمیم‌ها» ثبت می‌شود."), note = field(g, "توضیح", textInput("", 300), true);
    const bar = el("div", undefined, "decision-actions");
    for (const [s, text] of [["approved", "تأیید"], ["rejected", "رد"], ["info", "نیاز به اطلاعات"]]) bar.append(action(text, () => guarded("letters-status", () => { internalModel.decide(l.id, s, note.value); done(`تصمیم ثبت شد: ${decisionStatus[s][0]}.`); }), s === "approved" ? "refresh-button" : "text-button"));
    g.append(bar);
  }
  const act = section(record, "پاسخ یا ارجاع");
  const reply = field(act, "پاسخ", el("textarea"), true); reply.maxLength = 2000;
  const to = field(act, "ارجاع (پاراف) به", staffSelect("", "همکار را انتخاب کنید"));
  actionsBar(record,
    action("ارسال پاسخ", () => guarded("letters-status", () => { internalModel.replyLetter(l.id, reply.value); done("پاسخ ثبت شد."); })),
    action("ارجاع با همین یادداشت", () => guarded("letters-status", () => { internalModel.parafLetter(l.id, to.value, reply.value); done(`به ${staffName(to.value)} ارجاع شد.`); }), "text-button"),
    ...(!l.taskId && typeof startTaskFrom === "function" ? [action("تبدیل به وظیفه", () => startTaskFrom({ type: "letter", id: l.id, title: l.subject, text: l.body }), "text-button")] : []),
    action(l.archivedBy.includes(internal.me) ? "در آرشیو" : "آرشیو", () => { internalModel.archiveLetter(l.id); lettersState.open = null; done("نامه به آرشیو رفت."); }, "text-button"),
  );
  return record;
}

// ── گزارش واحدها ──────────────────────────────────────────────────
const reportsState = { preset: "today", from: "", to: "", unit: "all", status: "all", open: null, ready: false };
function renderUnitReports() {
  const root = byId("unitreports-root"); root.replaceChildren();
  if (!reportsState.ready) { Object.assign(reportsState, rangeFor("today")); reportsState.ready = true; }
  const back = action("بازگشت به فهرست", () => { reportsState.open = null; renderUnitReports(); }, "text-button cc-back");
  if (reportsState.open === "new") { root.append(back, reportForm(reportsState.unit !== "all" ? reportsState.unit : meUnit(), todayISO)); return; }
  const current = reportsState.open && internal.reports.find(r => r.id === reportsState.open);
  if (current) { root.append(back, (current.status === "revise" || current.date === todayISO) && meUnit() === current.unit ? reportForm(current.unit, current.date, current) : reportRecord(current)); return; }
  const body = listShell(root, [
    dateRangeControl(reportsState, renderUnitReports, "تاریخ گزارش"),
    selectFilter("واحد", [["all", "همهٔ واحدها"], ...Object.keys(unitMetrics).map(u => [u, units[u]])], reportsState.unit, v => { reportsState.unit = v; renderUnitReports(); }),
    selectFilter("وضعیت", [["all", "همه"], ...Object.entries(reportStatus).map(([k, v]) => [k, v[0]])], reportsState.status, v => { reportsState.status = v; renderUnitReports(); }),
    action("گزارش جدید", () => { reportsState.open = "new"; renderUnitReports(); }),
  ], ["واحد", "تاریخ", "گزارش‌دهنده", "عددهای کلیدی", "وضعیت"]);
  const shown = internal.reports.filter(r => inRange(r.date, reportsState) && (reportsState.unit === "all" || r.unit === reportsState.unit) && (reportsState.status === "all" || r.status === reportsState.status))
    .sort((a, b) => b.date.localeCompare(a.date) || a.unit.localeCompare(b.unit));
  for (const r of shown) rowWith(body, units[r.unit], () => { reportsState.open = r.id; renderUnitReports(); }, [dayLabel(r.date), staffName(r.author), Object.entries(r.metrics).filter(([, v]) => v).map(([k, v]) => `${k}: ${faDigits(v)}`).join(" · ") || "—", tagOf(reportStatus[r.status])]);
  if (!shown.length) emptyRow(body, "گزارشی با این فیلترها نیست؛ «گزارش جدید» را بزنید.", 5);
  if (inRange(todayISO, reportsState)) {
    const sent = new Set(internal.reports.filter(r => r.date === todayISO).map(r => r.unit)), missing = Object.keys(unitMetrics).filter(u => !sent.has(u));
    root.append(el("p", missing.length ? `بدون گزارش امروز: ${missing.map(u => units[u]).join("، ")}` : "همهٔ واحدها گزارش امروز را فرستاده‌اند.", "data-message"));
  }
}
function reportForm(unit, date, r) {
  const form = el("form", undefined, "panel cc-record bt-form"); unit = unitMetrics[unit] ? unit : "callcenter";
  form.append(recordHead(r ? `گزارش ${units[unit]}` : "گزارش جدید", r ? `${dayLabel(date)}${r.comment ? ` · نظر مدیر: ${r.comment}` : ""}` : "هر واحد برای هر روز یک گزارش دارد؛ ثبت دوباره همان را به‌روز می‌کند.", r && tagOf(reportStatus[r.status])));
  const head = section(form, "واحد و تاریخ");
  const u = field(head, "واحد", el("select")); options(u, Object.keys(unitMetrics).map(id => ({ id, name: units[id] })), unit); u.disabled = !!r;
  const d = field(head, "تاریخ", dateInput(date)); d.readOnly = !!r;
  // گزارش واحد فقط کیفی است (درخواست مدیر ۱۴۰۵/۰۹/۰۸)؛ عددها از خود پنل در «گزارش بخش‌ها» درمی‌آید.
  const inputs = new Proxy({}, { get: (_, m) => ({ value: r?.metrics?.[m] || "" }) });
  const text = section(form, "شرح کار");
  const area = (label, value) => { const t = el("textarea"); t.maxLength = 600; t.value = value || ""; return field(text, label, t, true); };
  const done = area("کارهای انجام‌شده و نکته‌های مهم امروز", r?.done), issues = area("مشکل، مانع یا شکایت", r?.issues), request = area("پیشنهاد یا درخواست از مدیر", r?.request);
  actionsBar(form, submitButton("ثبت گزارش"));
  form.addEventListener("submit", e => { e.preventDefault(); guarded("unitreports-status", () => { const metrics = Object.fromEntries(unitMetrics[u.value].map(m => [m, inputs[m].value.trim()])); internalModel.saveReport(u.value, readDate(d) || todayISO, internal.me, metrics, done.value, issues.value, request.value); reportsState.open = null; renderUnitReports(); message("unitreports-status", `گزارش ${units[u.value]} ثبت شد.`); }); });
  return form;
}
function reportRecord(r) {
  const record = el("article", undefined, "panel cc-record bt-form");
  record.append(recordHead(`گزارش ${units[r.unit]}`, `${dayLabel(r.date)} · ${staffName(r.author)}`, tagOf(reportStatus[r.status])));
  const nums = section(record, "عددهای کلیدی"); for (const [k, v] of Object.entries(r.metrics)) field(nums, k, el("output", v ? faDigits(v) : "—"));
  const text = section(record, "شرح کار"); for (const [k, v] of [["کارهای انجام‌شده", r.done], ["مشکل یا مانع", r.issues], ["درخواست از مدیر", r.request]]) field(text, k, el("output", v || "—"), true);
  if (isManager()) {
    const rev = section(record, "بررسی مدیر"), note = field(rev, "توضیح", textInput(r.comment, 300), true);
    const go = status => guarded("unitreports-status", () => { internalModel.reviewReport(r.id, status, note.value); reportsState.open = null; renderUnitReports(); message("unitreports-status", `گزارش ${units[r.unit]}: ${reportStatus[status][0]}.`); });
    actionsBar(record, action("دیده شد", () => go("seen")), action("برگشت برای اصلاح", () => go("revise"), "text-button"));
  }
  const hist = el("details", undefined, "auto-fields"); hist.append(el("summary", "سابقه"), renderHistory(r.history)); record.append(hist);
  return record;
}

// ── برنامهٔ محتوا و تبلیغات ─────────────────────────────────────────
const contentState = { preset: "month", from: "", to: "", status: "all", channel: "all", open: null, ready: false };
function renderContentPlan() {
  const root = byId("contentplan-root"); root.replaceChildren();
  if (!contentState.ready) { contentState.preset = "custom"; contentState.from = jalaliMonthStart(todayISO); contentState.to = addDays(todayISO, 30); contentState.ready = true; }
  const current = contentState.open === "new" ? null : contentState.open && internal.content.find(c => c.id === contentState.open);
  if (contentState.open) { root.append(action("بازگشت به فهرست", () => { contentState.open = null; renderContentPlan(); }, "text-button cc-back"), contentForm(current)); return; }
  const body = listShell(root, [
    dateRangeControl(contentState, renderContentPlan, "تاریخ انتشار"),
    selectFilter("وضعیت", [["all", "همه"], ...Object.entries(contentStatus).map(([k, v]) => [k, v[0]])], contentState.status, v => { contentState.status = v; renderContentPlan(); }),
    selectFilter("کانال", [["all", "همهٔ کانال‌ها"], ...contentChannels.map(c => [c, c])], contentState.channel, v => { contentState.channel = v; renderContentPlan(); }),
    action("محتوای جدید", () => { contentState.open = "new"; renderContentPlan(); }),
  ], ["عنوان", "کانال", "خدمت", "مسئول", "تاریخ انتشار", "وضعیت"]);
  const shown = internal.content.filter(c => inRange(c.date, contentState) && (contentState.status === "all" || c.status === contentState.status) && (contentState.channel === "all" || c.channel === contentState.channel)).sort((a, b) => a.date.localeCompare(b.date));
  for (const c of shown) rowWith(body, c.title, () => { contentState.open = c.id; renderContentPlan(); }, [c.channel, c.service, staffName(c.owner), dayLabel(c.date), tagOf(contentStatus[c.status])]);
  if (!shown.length) emptyRow(body, "محتوایی با این فیلترها نیست؛ «محتوای جدید» را بزنید.", 6);
}
function contentForm(c) {
  const form = el("form", undefined, "panel cc-record bt-form"), d = c || { title: "", channel: contentChannels[0], service: contentServices[0], owner: internal.me, date: todayISO, status: "idea", link: "", note: "" };
  form.append(recordHead(c ? c.title : "محتوای جدید", c ? `${c.channel} · ${c.service}` : "از ایده تا انتشار", c && tagOf(contentStatus[c.status])));
  const g = section(form, "مشخصات");
  const title = field(g, "عنوان", textInput(d.title, 150)), channel = field(g, "کانال", el("select")), service = field(g, "خدمت", el("select"));
  options(channel, contentChannels, d.channel); options(service, contentServices, d.service);
  const owner = field(g, "مسئول", staffSelect(d.owner)), date = field(g, "تاریخ انتشار", dateInput(d.date)), status = field(g, "وضعیت", el("select"));
  options(status, Object.entries(contentStatus).map(([id, v]) => ({ id, name: v[0] })), d.status);
  const link = field(g, "نشانی انتشار", textInput(d.link, 300)); link.dir = "ltr";
  const note = field(g, "یادداشت", el("textarea"), true); note.maxLength = 600; note.value = d.note;
  actionsBar(form, submitButton("ثبت"));
  form.addEventListener("submit", e => { e.preventDefault(); guarded("contentplan-status", () => { const r = internalModel.saveContent({ id: c?.id, title: title.value, channel: channel.value, service: service.value, owner: owner.value, date: readDate(date), status: status.value, link: link.value.trim(), note: note.value }); contentState.open = null; renderContentPlan(); message("contentplan-status", `«${r.title}» ثبت شد.`); }); });
  if (c) { const hist = el("details", undefined, "auto-fields"); hist.append(el("summary", "سابقه"), renderHistory(c.history)); form.append(hist); }
  return form;
}

// ── اتصال به صفحه ─────────────────────────────────────────────────
const internalRenderers = { workdesk: renderWorkdesk, chat: renderChat, letters: renderLetters, unitreports: renderUnitReports, contentplan: renderContentPlan };
const rerenderInternal = () => internalRenderers[location.hash.slice(1)]?.();
{
  const me = byId("internal-me"); options(me, staff.map(s => ({ id: s.id, name: `${s.name} · ${units[s.unit]}` })), internal.me);
  me.addEventListener("change", () => { internal.me = me.value; chatState.open = null; lettersState.open = null; lettersState.box = "inbox"; reportsState.open = null; contentState.open = null; rerenderInternal(); });
}
document.addEventListener("clinic:view", e => internalRenderers[e.detail]?.());
document.addEventListener("internal:changed", rerenderInternal);
