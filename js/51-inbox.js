"use strict";
// صندوق پیام بیماران: همهٔ کانال‌های گفت‌وگو با بیمار در یک جا تا کارکنان به ابزار دیگری نیاز نداشته باشند.
// کانال‌ها: پیامک (پاسخ بیمار)، بله (ربات)، فرم سایت (المنتور)، دایرکت اینستاگرام و واتساپ (ثبت دستی تا اتصال رسمی).
// خودکار: تطبیق با بیمار از روی شماره؛ واگذاری به مسئول همان مرحله؛ گفت‌وگوی بی‌پاسخ بیش از ۲ ساعت کاری = هشدار؛
// «ثبت لید» از همان گفت‌وگو؛ پاسخ از همان کانال (پیامک از قواعد باشگاه می‌گذرد). هسته بین BEGIN/END؛ آزمون: inbox.test.cjs.

// BEGIN INBOX MODEL
function createInbox(d, today, opts = {}) {
  const st = d.state;
  if (st.inbox) return st.inbox.api;
  const I = st.inbox = { threads: [], seq: 0, outbox: [] };
  const fail = m => { throw new Error(m); };
  const channels = { sms: { name: "پیامک", source: "پیامک", reply: true }, bale: { name: "بله", source: "بله", reply: true }, site: { name: "فرم سایت", source: "فرم سایت", reply: false }, instagram: { name: "دایرکت اینستاگرام", source: "دایرکت اینستا", reply: false }, whatsapp: { name: "واتساپ", source: "واتساپ", reply: false } };
  const phone = x => { let p = String(x || "").replace(/[۰-۹]/g, c => "۰۱۲۳۴۵۶۷۸۹".indexOf(c)).replace(/\D/g, ""); if (p.startsWith("98") && p.length === 12) p = "0" + p.slice(2); if (p.length === 10 && p.startsWith("9")) p = "0" + p; return p; };
  const staffOf = name => (opts.staffByName || (() => ""))(name);
  // مسئول پیش‌فرض: بیمار عمل‌شده ← پشتیبان؛ لید باز ← مسئول فروش؛ آمپول ← پشتیبانی؛ ناشناس از سایت ← فاطمه، از اینستاگرام ← ستایش، بقیه ← کال‌سنتر.
  function routeTo(pid, channel) {
    if (pid) {
      const cs = st.cases.filter(c => c.personId === pid), sur = st.surgeries.find(s => s.status === "completed" && cs.some(c => c.id === s.caseId));
      if (sur?.supportOwner) return staffOf(sur.supportOwner) || "ghaffari";
      const lead = st.leads.filter(l => l.personId === pid).at(-1); if (lead) return staffOf(lead.owner) || "salmani";
      if (cs.some(c => c.doses?.length)) return "ghaffari";
    }
    return channel === "site" ? "fatemeh" : channel === "instagram" ? "setayesh" : "salmani";
  }
  function receive({ channel, externalId = "", name = "", phone: ph = "", text, at }) {
    if (!channels[channel]) fail("کانال معتبر نیست."); const t = String(text || "").trim(); if (!t) fail("متن پیام خالی است."); if (t.length > 2000) fail("پیام بیش از حد طولانی است.");
    const p = phone(ph), person = p ? d.people.find(x => phone(x.phone) === p) : null, key = externalId || p || name;
    let th = I.threads.find(x => x.channel === channel && x.key === key && x.status !== "closed");
    if (!th) { th = { id: `th-${globalThis.clinicId ? globalThis.clinicId(() => ++I.seq) : ++I.seq}`, channel, key, personId: person?.id || "", name: String(name).slice(0, 80), phone: p, assignee: routeTo(person?.id, channel), status: "open", messages: [], at: at || d.now() }; I.threads.push(th); }
    th.messages.push({ id: `m-${globalThis.clinicId ? globalThis.clinicId(() => ++I.seq) : ++I.seq}`, dir: "in", text: t.slice(0, 2000), at: at || d.now() }); th.status = "open"; th.lastIn = at || d.now();
    return th;
  }
  function reply(tid, text, by) {
    const th = I.threads.find(x => x.id === tid) || fail("گفت‌وگو پیدا نشد."); const t = String(text || "").trim(); if (!t) fail("متن پاسخ را بنویسید.");
    let status = "sent";
    if (th.channel === "sms") { if (!th.personId) fail("پیامک فقط به بیمار ثبت‌شده؛ اول «ثبت بیمار و لید» را بزنید."); const s = opts.sendSms?.(th.personId, t); status = s?.status === "blocked" ? "blocked" : "queued"; }
    else if (th.channel === "bale") { I.outbox.push({ channel: "bale", chatId: th.key, text: t, status: "queued", at: d.now() }); status = "queued"; }
    else status = "manual"; // اینستاگرام/واتساپ/سایت: پاسخ در همان برنامه داده و اینجا ثبت می‌شود
    th.messages.push({ id: `m-${globalThis.clinicId ? globalThis.clinicId(() => ++I.seq) : ++I.seq}`, dir: "out", text: t.slice(0, 2000), at: d.now(), by, status }); th.lastOut = d.now(); th.status = "waiting"; return th;
  }
  function assign(tid, staffId) { const th = I.threads.find(x => x.id === tid) || fail("گفت‌وگو پیدا نشد."); th.assignee = staffId; return th; }
  function close(tid, note = "") { const th = I.threads.find(x => x.id === tid) || fail("گفت‌وگو پیدا نشد."); th.status = "closed"; th.closedAt = d.now(); th.closeNote = note; return th; }
  // ثبت بیمار و لید از گفت‌وگو (منبع = کانال)
  function toLead(tid, { name, phone: ph, service = "surgery", owner }) {
    const th = I.threads.find(x => x.id === tid) || fail("گفت‌وگو پیدا نشد.");
    const p = th.personId ? d.people.find(x => x.id === th.personId) : d.registerPerson({ name: name || th.name, phone: ph || th.phone });
    th.personId = p.id;
    const existing = st.leads.find(l => l.personId === p.id && l.service === service); if (existing) return existing;
    return d.createLead(p.id, channels[th.channel].source, owner || d.owners[0], service);
  }
  // بی‌پاسخ: آخرین پیام از بیمار و بیش از ۲ ساعت گذشته
  const overdue = (th, nowIso = d.now()) => th.status === "open" && th.messages.at(-1)?.dir === "in" && Date.parse(nowIso) - Date.parse(th.lastIn) > 2 * 3600e3;
  const forPerson = pid => I.threads.filter(x => x.personId === pid);
  const api = { channels, data: I, receive, reply, assign, close, toLead, overdue, forPerson, routeTo };
  I.api = api; return api;
}
// END INBOX MODEL

// ── صفحهٔ «صندوق پیام بیماران» ───────────────────────────────────
const inbox = createInbox(demo, () => todayISO, { staffByName: name => staff.find(s => s.name === name)?.id || "", sendSms: (pid, text) => club.queueSms(pid, "reply", { extra: { "متن": text } }) });
if (typeof club === "object" && !club.templates.some(t => t.id === "reply")) club.templates.push({ id: "reply", name: "پاسخ به پیام بیمار", kind: "service", text: "{متن}" });
const inboxState = { filter: "mine", open: "" };
function renderInbox() {
  const root = byId("inbox-root"); if (!root) return; root.replaceChildren();
  if (inboxState.open) return renderThread(root, inbox.data.threads.find(t => t.id === inboxState.open));
  const me = internal.me, bar = el("div", undefined, "panel list-filters");
  bar.append(selectFilter("نمایش", [["mine", "گفت‌وگوهای من"], ["late", "بی‌پاسخ بیش از ۲ ساعت"], ["open", "همهٔ باز"], ["all", "همه"]], inboxState.filter, v => { inboxState.filter = v; renderInbox(); }), action("ثبت پیام دستی (اینستاگرام/واتساپ)", () => { inboxState.open = "new"; renderInbox(); }), action("دریافت پیام‌های تازه", pullMessages));
  root.append(bar);
  const rows = inbox.data.threads.filter(t => inboxState.filter === "all" || (inboxState.filter === "mine" ? t.assignee === me && t.status !== "closed" : inboxState.filter === "late" ? inbox.overdue(t) : t.status !== "closed")).sort((a, b) => (b.lastIn || b.at).localeCompare(a.lastIn || a.at));
  const body = finTable(root, ["فرستنده", "کانال", "آخرین پیام", "مسئول", "وضعیت"], [], ""); body.replaceChildren();
  for (const t of rows) rowWith(body, t.personId ? person(t.personId) : (t.name || "ناشناس"), () => { inboxState.open = t.id; renderInbox(); }, [inbox.channels[t.channel].name, (t.messages.at(-1)?.text || "").slice(0, 60), staffName(t.assignee), inbox.overdue(t) ? el("span", "بی‌پاسخ", "tag cc-tag-due") : { open: "باز", waiting: "منتظر بیمار", closed: "بسته" }[t.status]]);
  if (!rows.length) emptyRow(body, "پیامی نیست. پیام‌های بله، پاسخ پیامک‌ها و فرم‌های سایت خودکار اینجا می‌آید.", 5);
}
function renderThread(root, t) {
  root.append(action("بازگشت به صندوق", () => { inboxState.open = ""; renderInbox(); }, "text-button cc-back"));
  if (!t) { // ثبت دستی پیام دریافتی از اینستاگرام/واتساپ
    const f = el("form", undefined, "panel bt-form"), g = section(f, "ثبت پیام دریافتی", "تا اتصال رسمی اینستاگرام و واتساپ، پیام همان‌جا جواب داده و اینجا ثبت می‌شود تا در پروندهٔ بیمار بماند.");
    const ch = field(g, "کانال", finSel([["instagram", "دایرکت اینستاگرام"], ["whatsapp", "واتساپ"], ["bale", "بله"], ["sms", "پیامک"]], "instagram")), name = field(g, "نام یا شناسهٔ فرستنده", textInput("", 80)), ph = field(g, "موبایل (اختیاری)", textInput("", 15)), txt = field(g, "متن پیام", textInput("", 500), true);
    actionsBar(f, submitButton("ثبت")); f.addEventListener("submit", e => { e.preventDefault(); guarded("inbox-status", () => { const th = inbox.receive({ channel: ch.value, externalId: name.value.trim(), name: name.value, phone: ph.value, text: txt.value }); inboxState.open = th.id; renderInbox(); message("inbox-status", `ثبت شد و به ${staffName(th.assignee)} سپرده شد.`); }); });
    root.append(f); return;
  }
  root.append(recordHead(t.personId ? person(t.personId) : (t.name || "ناشناس"), `${inbox.channels[t.channel].name} · مسئول: ${staffName(t.assignee)}`, null));
  const list = el("div", undefined, "panel chat-thread"); for (const m of t.messages) { const b = el("div", undefined, `chat-msg ${m.dir === "out" ? "mine" : ""}`); b.append(el("p", m.text), el("small", `${new Date(m.at).toLocaleString("fa-IR", { timeZone: "Asia/Tehran", dateStyle: "short", timeStyle: "short" })}${m.by ? ` · ${m.by}` : ""}${m.status === "manual" ? " · پاسخ در همان برنامه" : m.status === "blocked" ? " · متوقف با قاعدهٔ پیامک" : ""}`, "muted")); list.append(b); } root.append(list);
  const f = el("form", undefined, "panel bt-form"), g = section(f, inbox.channels[t.channel].reply ? "پاسخ از همین‌جا" : "ثبت پاسخی که در همان برنامه داده شد"), txt = field(g, "متن", textInput("", 1000), true);
  actionsBar(f, submitButton("ثبت پاسخ")); f.addEventListener("submit", e => { e.preventDefault(); guarded("inbox-status", () => { inbox.reply(t.id, txt.value, staffName(internal.me)); club?.dispatch(); renderInbox(); message("inbox-status", "پاسخ ثبت شد."); }); }); root.append(f);
  const tools = el("form", undefined, "panel bt-form"), g2 = section(tools, "اقدام‌ها"), who = field(g2, "واگذاری به", finSel(staff.map(s => [s.id, `${s.name} · ${units[s.unit]}`]), t.assignee));
  const nm = field(g2, "نام بیمار (برای ثبت)", textInput(t.name, 80)), ph = field(g2, "موبایل", textInput(t.phone, 15)), svc = field(g2, "خدمت", finSel(Object.entries(demo.services), "surgery")), own = field(g2, "مسئول فروش", finSel(demo.owners.map(o => [o, o]), demo.owners[0]));
  tools.append(action("واگذاری", () => guarded("inbox-status", () => { inbox.assign(t.id, who.value); renderInbox(); message("inbox-status", `به ${staffName(who.value)} سپرده شد.`); }), "text-button"),
    action(t.personId ? "ثبت لید برای این بیمار" : "ثبت بیمار و لید", () => guarded("inbox-status", () => { const l = inbox.toLead(t.id, { name: nm.value, phone: ph.value, service: svc.value, owner: own.value }); renderInbox(); message("inbox-status", `لید ثبت شد (${l.owner}) و در کال‌سنتر پیگیری می‌شود.`); }), "text-button"),
    ...(t.personId ? [action("پروندهٔ بیمار", () => { const c = demo.state.cases.find(x => x.personId === t.personId); if (c && typeof openCase === "function") openCase(c.id); else navigateToView("patientfiles"); }, "text-button")] : []),
    action("بستن گفت‌وگو", () => guarded("inbox-status", () => { inbox.close(t.id); inboxState.open = ""; renderInbox(); }), "text-button"));
  root.append(tools);
}
// دریافت از سرور: پیام‌های بله و فرم‌های سایت (فقط با ورود مدیر در اجرای واقعی؛ در دمو شبیه‌سازی).
async function pullMessages() {
  try {
    const [b, s] = await Promise.all(["/api/integrations/bale/updates", "/api/integrations/site/leads"].map(u => fetch(u, { credentials: "same-origin" }).then(async r => { const j = await r.json(); if (!r.ok) throw new Error(j.error || "اتصال برقرار نشد."); return j; })));
    for (const m of b) inbox.receive({ channel: "bale", externalId: String(m.chatId), name: m.name, text: m.text, at: m.at });
    for (const m of s) inbox.receive({ channel: "site", externalId: `site-${m.id}`, name: m.name, phone: m.phone, text: m.text, at: m.at });
    renderInbox(); message("inbox-status", `${faDigits(b.length + s.length)} پیام تازه.`);
  } catch (e) { message("inbox-status", /دمو|demo/i.test(e.message) ? "در اجرای دمو اتصال بله و سایت شبیه‌سازی می‌شود؛ «ثبت پیام دستی» را امتحان کنید." : e.message, true); }
}
// پاسخ بیمار به پیامک (از صفحهٔ پیامک ← دریافتی) به صندوق هم می‌آید.
if (typeof club === "object") { const orig = club.inbound; club.inbound = (pid, text) => { const r = orig(pid, text); if (!/انصراف|نظر/.test(r)) inbox.receive({ channel: "sms", externalId: pid, name: person(pid), phone: demo.people.find(p => p.id === pid)?.phone, text }); return r; }; }
document.addEventListener("clinic:view", e => { if (e.detail === "inbox") renderInbox(); });
if (location.hash === "#inbox") renderInbox();
