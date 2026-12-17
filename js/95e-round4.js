"use strict";
// دور ۴ — اصلاحات فهرست‌ها و پرونده‌ها (درخواست مدیر ۱۴۰۵/۰۹/۲۲). فقط نمایش؛ منطق مدل دست نمی‌خورد مگر جای گفته‌شده.

// ── ۶. نوبت‌دهی: تفکیک بر اساس خط (جراحی، بعد عمل، آمپول، زیبایی، تغذیه، درمانی)، بعد به ترتیب زمان؛ ردیف کوچک مثل روز مطب ──
const APPT_LINES = [["surgery", "ویزیت جراحی"], ["postop", "ویزیت بعد عمل"], ["ampoule", "آمپول"], ["beauty", "زیبایی"], ["nutrition", "تغذیه"], ["therapeutic", "درمانی"], ["other", "سایر"]];
const apptLineOf = a => ({ obesity: "surgery", therapeutic: "therapeutic", ampoule: "ampoule", postop: "postop", supportvisit: "postop", beauty: "beauty", nutrition: "nutrition" })[typeof appointmentCategory === "function" ? appointmentCategory(a) : a.category] || "other";
function apptCompact() {
  const target = byId("demo-appointments"); if (!target) return;
  const cards = [...target.querySelectorAll(":scope > article.demo-record[data-appointment-id]")]; if (!cards.length) return;
  const byId_ = new Map(demo.state.appointments.map(a => [a.id, a])), t = todayISO;
  const key = a => `${a.date} ${a.time || ""}`;
  const rank = a => a.status === "booked" && a.date >= t ? 0 : 1; // اول نوبت‌های پیش رو (نزدیک‌ترین اول)، بعد سابقه (تازه‌ترین اول)
  target.replaceChildren();
  for (const [g, title] of APPT_LINES) {
    const mine = cards.map(c => [c, byId_.get(c.dataset.appointmentId)]).filter(([, a]) => a && apptLineOf(a) === g)
      .sort(([, a], [, b]) => rank(a) - rank(b) || (rank(a) ? key(b).localeCompare(key(a)) : key(a).localeCompare(key(b))));
    if (!mine.length) continue;
    const sec = el("section", undefined, `appt-line appt-line-${g}`), head = el("h3", undefined, "appt-line-head");
    const upcoming = mine.filter(([, a]) => rank(a) === 0).length;
    head.append(el("span", title), el("em", faDigits(mine.length)), upcoming ? el("small", `${faDigits(upcoming)} پیش رو`) : "");
    sec.append(head);
    for (const [card, a] of mine) sec.append(apptRow(card, a));
    target.append(sec);
  }
}
function apptRow(card, a) {
  if (card.dataset.compact) return card;
  card.dataset.compact = "1"; card.classList.add("appt-row");
  const controls = card.querySelector(".demo-actions"), audit = card.querySelector(":scope > details"), tag = card.querySelector(".demo-record-heading .tag");
  const when = el("span", undefined, "appt-when"); when.append(el("b", faDigits(a.time || "—")), el("small", a.date === todayISO ? "امروز" : dayLabel(a.date)));
  const who = el("div", undefined, "appt-who"), name = el("button", person(a.personId), "row-open"); name.type = "button";
  name.addEventListener("click", () => { if (a.caseId && typeof openCase === "function") openCase(a.caseId); else if (typeof edit === "function" && a.status !== "arrived") edit(a); });
  who.append(name, el("small", [typeof appointmentServiceLabel === "function" ? appointmentServiceLabel(a) : demo.services[a.service], a.provider, a.owner && `فروش: ${a.owner}`].filter(Boolean).join(" · ")));
  card.title = `ثبت‌کننده: ${a.recordedBy || a.owner || "—"} · منبع: ${a.source || "—"}`;
  card.replaceChildren(when, who, tag || el("span", statusLabels?.[a.status] || a.status, "tag neutral"), controls || "", audit || "");
  if (audit) { audit.classList.add("appt-audit"); audit.querySelector("summary").textContent = "سابقه"; }
  return card;
}
if (typeof renderAppointments === "function") renderAppointments = (orig => function (...args) { const r = orig.apply(this, args); try { apptCompact(); } catch (e) { console.warn(e); } return r; })(renderAppointments);

// ── ۷. «پذیرش‌شده‌های امروز»: نظر پزشک و نوبت عمل کنار هر بیمار ──
function doctorOpinionShort(c) {
  const n = c.surgeonNotes?.at(-1); if (n) return [n.result, n.text].filter(Boolean).join(" · ");
  for (const key of ["surgeon", "heart", "nutrition"]) {
    const saved = typeof doctorSaved === "function" ? doctorSaved(c, key) : c.doctor?.[key] || {};
    const vals = Object.entries(saved || {}).filter(([f, v]) => !["at", "by"].includes(f) && v && String(v).trim() && !/^(ثبت نشده|—)$/.test(String(v))).map(([f, v]) => `${f}: ${v}`);
    if (vals.length) return vals.slice(0, 2).join(" · ");
  }
  return "";
}
function surgeryApptShort(c) {
  const s = demo.state.surgeries.filter(s => s.caseId === c.id && s.status !== "cancelled").at(-1);
  if (s) return [dayLabel(s.date), s.location, s.type].filter(Boolean).join(" · ");
  const d = c.room?.["نوبت عمل"]; return d ? [d, c.room?.["بیمارستان"]].filter(Boolean).join(" · ") : "";
}
if (typeof renderAdmitted === "function") renderAdmitted = (orig => function (...args) {
  const r = orig.apply(this, args);
  try {
    const t = byId("admitted-root")?.querySelector("table.bt-table"); if (!t || t.dataset.r4) return r; t.dataset.r4 = "1";
    const headRow = t.querySelector("thead tr"), last = headRow.lastElementChild;
    for (const name of ["نظر پزشک", "نوبت عمل"]) { const th = el("th", name); th.scope = "col"; headRow.insertBefore(th, last); }
    for (const tr of t.querySelectorAll("tbody tr")) {
      const only = tr.children.length === 1 && tr.firstElementChild; if (only) { only.colSpan = headRow.children.length; continue; }
      const c = demo.state.cases.find(x => x.id === tr.dataset.caseId), op = c ? doctorOpinionShort(c) : "", sa = c ? surgeryApptShort(c) : "";
      const opCell = el("td", op || "—", op ? "cell-clip" : "muted"), saCell = el("td", sa || (c?.service === "surgery" ? "رزرو نشده" : "—"), sa ? "" : "muted");
      if (op) opCell.title = op;
      tr.insertBefore(opCell, tr.lastElementChild); tr.insertBefore(saCell, tr.lastElementChild);
    }
  } catch (e) { console.warn(e); }
  return r;
})(renderAdmitted);

// ── ۵. پیش‌نمایش لید متناسب با مرحله + خلاصهٔ فشردهٔ پرونده (نه جعبه‌های بزرگ جدا) ──
function leadStageOf(l, s) {
  if (s.q.docs && !s.planned && !s.done && !s.q.booked) return "docs";
  const q = typeof leadsState === "object" ? leadsState.queue : "";
  if (["docs", "noshow", "booked", "waiting", "operated", "noanswer"].includes(q) && s.q?.[q]) return q;
  if (s.a?.status === "no_show") return "noshow";
  if (s.planned) return "waiting";
  if (s.done) return "operated";
  if (s.a && ["booked", "arrived"].includes(s.a.status)) return "booked";
  const res = s.result;
  if (/تکمیل مدارک/.test(res)) return "docs";
  if (s.q.ghouti || s.q.onlineDoctor) return "referral";
  if (/بی ?‌?پاسخ/.test(res || "")) return "noanswer";
  return "";
}
function lqLeadSummary(l, s) {
  const p = demo.people.find(x => x.id === l.personId) || {}, cases = demo.state.cases.filter(c => c.personId === l.personId);
  const appts = demo.state.appointments.filter(a => a.personId === l.personId).sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));
  const next = appts.find(a => a.status === "booked" && a.date >= todayISO), last = appts.filter(a => a.status !== "booked").at(-1);
  const c = cases.find(x => x.service === l.service) || cases.at(-1), surg = c && demo.state.surgeries.filter(x => x.caseId === c.id && x.status !== "cancelled").at(-1);
  const e = c?.emr || {}, con = c?.consultation || {}, h = e["قد"] || con.height, w = e["وزن"] || con.weight, bmi = h && w ? (Number(w) / ((Number(h) / 100) ** 2)).toFixed(1) : "";
  const v = typeof sheetValues === "function" ? sheetValues(l) || {} : {};
  const op = c && typeof doctorOpinionShort === "function" ? doctorOpinionShort(c) : "";
  const rows = [
    ["دریافت", s.received ? dayLabel(String(s.received).slice(0, 10)) : ""],
    ["شهر", e.identity?.city || v["شهر"] || ""],
    ["قد و وزن", h && w ? `قد ${faDigits(h)} · وزن ${faDigits(w)}${bmi ? ` · BMI ${faDigits(bmi)}` : ""}` : ""],
    ["نوبت بعدی", next ? `${dayLabel(next.date)} ساعت ${faDigits(next.time || "")} · ${next.provider || ""}` : ""],
    ["آخرین مراجعه", last ? `${dayLabel(last.date)} · ${statusLabels?.[last.status] || last.status}${last.exitReason ? ` (${last.exitReason})` : ""}` : ""],
    ["نظر پزشک", op],
    ["عمل", surg ? [dayLabel(surg.date), surg.location, surg.status === "completed" ? "انجام شد" : "رزرو"].filter(Boolean).join(" · ") : ""],
    ["آخرین شرح", String(v["شرح مکالمه"] || v["توضیحات"] || "").split(" | ").at(-1)],
  ].filter(([, x]) => x && String(x).trim());
  const box = el("section", undefined, "lq-summary"); box.append(el("h3", "خلاصهٔ پرونده"));
  if (!rows.length) { box.append(el("p", "هنوز پرونده‌ای جز همین لید ثبت نشده است.", "muted")); return box; }
  const dl = el("dl"); for (const [k, x] of rows) { const d = el("div"); d.append(el("dt", k), el("dd", x)); dl.append(d); } box.append(dl);
  return box;
}
function leadStageBox(l, s, stage) {
  const box = el("section", undefined, `lq-stage lq-stage-${stage}`);
  if (stage === "docs" && typeof intake === "object") {
    const have = new Set(intake.data.docs.filter(d => d.personId === l.personId && d.status !== "rejected").map(d => d.docType));
    const need = intake.docTypes.filter(t => t.id !== "other"), got = need.filter(t => have.has(t.id)).length;
    box.append(el("h3", `مدارک لازم · ${faDigits(got)} از ${faDigits(need.length)}`));
    const ul = el("ul", undefined, "lq-docs"); for (const t of need) ul.append(el("li", t.name + (have.has(t.id) ? " · دریافت شده" : " · ناقص"), have.has(t.id) ? "done" : "open")); box.append(ul);
    box.append(el("p", got < need.length ? "موارد ناقص را از بیمار بخواهید؛ بارگذاری از «پروندهٔ کامل»." : "همهٔ مدارک رسیده است؛ نوبت مطب بدهید.", "muted"));
    return box;
  }
  if (stage === "noshow") {
    const a = s.a; box.append(el("h3", "عدم حضور"));
    const dl = el("dl"); for (const [k, x] of [["نوبت", a ? `${dayLabel(a.date)} ساعت ${faDigits(a.time || "")}` : "—"], ["علت", a?.exitReason || "ثبت نشده"]]) { const d = el("div"); d.append(el("dt", k), el("dd", x)); dl.append(d); }
    box.append(dl, el("p", "علت را بپرسید، در یادداشت بنویسید و نوبت تازه بدهید.", "muted"));
    if (typeof beginBooking === "function" && (typeof canView !== "function" || canView("appointments"))) box.append(action("نوبت تازه", () => { closeLeadDrawer(true); navigateToView("appointments"); beginBooking(l); }, "refresh-button lq-rebook"));
    return box;
  }
  if (stage === "booked" && s.a) {
    box.append(el("h3", s.a.status === "arrived" ? "به مطب آمده" : "نوبت مطب"));
    box.append(el("p", `${dayLabel(s.a.date)} ساعت ${faDigits(s.a.time || "")} · ${s.a.provider || ""}`));
    if (s.a.status === "booked") box.append(el("p", "یک روز قبل یادآوری کنید؛ اگر نمی‌آید، تغییر زمان از «نوبت‌ها».", "muted"));
    return box;
  }
  if (stage === "waiting" && s.planned) {
    const c = demo.state.cases.find(x => x.id === s.planned.caseId), items = c && demo.mizitoChecklist ? demo.mizitoChecklist(c.id).filter(i => i.index !== undefined) : [];
    box.append(el("h3", `در انتظار عمل · ${dayLabel(s.planned.date)}`), el("p", [s.planned.location, s.planned.type].filter(Boolean).join(" · "), "muted"));
    if (items.length) { const ul = el("ul", undefined, "lq-docs"); for (const i of items) ul.append(el("li", i.label, i.done ? "done" : "open")); box.append(ul); }
    return box;
  }
  if (stage === "referral") {
    const type = s.q.ghouti ? "remote" : "surgeon";
    const consult = demo.state.consults.filter(c => c.leadId === l.id && c.type === type).at(-1);
    box.append(el("h3", s.result));
    if (consult) box.append(el("p", [consult.owner, consultStatus[consult.status], consult.note].filter(Boolean).join(" · ")));
    return box;
  }
  if (stage === "operated") { box.append(el("h3", "عمل انجام شده"), el("p", [dayLabel(s.done.actualDate || s.done.date), s.done.type, s.done.supportOwner].filter(Boolean).join(" · "))); return box; }
  if (stage === "noanswer") { let n = ""; try { n = typeof leadFuOf === "function" ? leadFuOf(l, s) : ""; } catch {} box.append(el("h3", "بی‌پاسخ"), el("p", n ? `${n}؛ فردا دوباره تماس بگیرید.` : "فردا دوباره تماس بگیرید.", "muted")); return box; }
  return null;
}
if (typeof openLeadDrawer === "function") openLeadDrawer = (orig => function (l, ...rest) {
  const r = orig.call(this, l, ...rest);
  try {
    const d = document.querySelector(".lq-drawer"), body = d?.querySelector(".d-body"); if (!body) return r;
    const s = ccState(l), stage = leadStageOf(l, s), tags = body.querySelector(".tags");
    d.dataset.stage = stage || "none";
    const stageBox = stage ? leadStageBox(l, s, stage) : null;
    tags.after(...[stageBox, lqLeadSummary(l, s)].filter(Boolean));
  } catch (e) { console.warn(e); }
  return r;
})(openLeadDrawer);
// فهرست نوبت‌ها گاهی پیش از این فایل ساخته می‌شود؛ هر بار کارت تازه آمد، فشرده می‌شود.
{ const t = byId("demo-appointments"); if (t) { let busy = false; new MutationObserver(() => { if (busy || !t.querySelector(":scope > article.demo-record:not(.appt-row)")) return; busy = true; try { apptCompact(); } finally { busy = false; } }).observe(t, { childList: true }); apptCompact(); } }

// ── ۱۰. پروندهٔ پشتیبانی و ویزیت بعد عمل: کوتاه‌تر؛ «ثبت تماس» بالا و باز، بقیه بسته با یک خط خلاصه ──
function r4Fold(fs, title, meta, open = false) {
  const d = el("details", undefined, `r4-fold ${[...fs.classList].filter(c => c !== "bt-section").join(" ")}`.trim()), s = el("summary"), body = el("div", undefined, "r4-fold-body");
  s.append(el("b", title)); if (meta) s.append(el("small", meta)); d.append(s, body); d.open = open;
  for (const n of [...fs.childNodes]) if (n.nodeName !== "LEGEND") body.append(n);
  fs.replaceWith(d); return d;
}
if (typeof svRecord === "function") svRecord = (orig => function (c) {
  const rec = orig(c);
  try {
    const legend = t => [...rec.querySelectorAll(":scope > fieldset.bt-section")].find(f => f.querySelector(":scope > legend")?.textContent.startsWith(t));
    const steps = rec.querySelector(".sv-steps"), call = legend("ثبت تماس");
    if (call && steps) steps.after(call);
    const fus = svFollowups(c.id), done = fus.filter(f => f.status === "done").length, cur = fus.find(f => f.status !== "done");
    const v = legend("ویزیت‌های بعد عمل"); if (v) r4Fold(v, "ویزیت‌های بعد عمل", `${faDigits(done)} از ${faDigits(fus.length)} انجام${cur ? ` · جاری: ${cur.label}` : ""}`);
    const st = legend("آزمایش، نسخه"); if (st) r4Fold(st, "آزمایش، نسخه و نظر پزشک هر مرحله", cur ? `مرحلهٔ جاری: ${cur.label}` : "");
    const w = legend("روند کاهش وزن"); if (w) r4Fold(w, "روند کاهش وزن", "");
    const contacts = svContacts().filter(x => x.caseId === c.id), lastC = contacts.at(-1);
    const h = legend("سوابق تماس"); if (h) r4Fold(h, "سوابق تماس", contacts.length ? `${faDigits(contacts.length)} تماس · آخرین: ${lastC.result}` : "تماسی ثبت نشده");
    const sum = rec.querySelector(".sv-summary"); if (sum) { sum.classList.add("r4-fold"); const s0 = sum.querySelector("summary"); s0.replaceChildren(el("b", "خلاصهٔ بالینی و نظر پزشکان"), el("small", "قد، وزن، بیماری‌ها و نظر هر پزشک")); }
    rec.classList.add("r4-compact");
  } catch (e) { console.warn(e); }
  return rec;
})(svRecord);

// ── ۱۲. گفت‌وگو مثل تلگرام: فهرست گفت‌وگوها کنار، پیام‌ها حبابی، ارسال با Enter؛ جزئیات (اعضا و واحدها) بسته تا خواسته شود ──
const tgHue = s => { let h = 0; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) % 360; return h; };
function tgAvatar(name, kind) {
  const a = el("span", myInitials ? myInitials(name) || "؟" : String(name).slice(0, 1), `tg-av${kind === "channel" ? " ch" : ""}`);
  const h = tgHue(name); a.style.background = `hsl(${h} 45% 92%)`; a.style.color = `hsl(${h} 45% 32%)`; return a;
}
const tgTime = at => { if (!at) return ""; const d = isoDay(at); if (d === todayISO) return faDigits(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Tehran", hour: "2-digit", minute: "2-digit" }).format(new Date(at))); return dayLabel(d).replace(/\s*[۰-۹]{4}$/, ""); };
if (typeof renderChat === "function") renderChat = function () {
  const root = byId("chat-root"); if (!root) return; root.replaceChildren();
  const current = chatState.open && internal.chats.find(c => c.id === chatState.open && c.members.includes(internal.me));
  if (current) internalModel.markRead(current);
  const tg = el("div", undefined, `tg${current ? " has-open" : ""}`), side = el("aside", undefined, "tg-side"), pane = el("section", undefined, "tg-pane");
  // بالای فهرست: جست‌وجو، نوع، گفت‌وگوی تازه
  const top = el("div", undefined, "tg-top"), q = el("input"); q.type = "search"; q.placeholder = "جست‌وجوی گفت‌وگو"; q.value = chatState.q || ""; q.setAttribute("aria-label", "جست‌وجوی گفت‌وگو");
  const chips = el("div", undefined, "tg-chips");
  for (const [id, t] of [["all", "همه"], ["unread", "خوانده‌نشده"], ["group", "گروه‌ها"], ["channel", "کانال‌ها"], ["direct", "خصوصی"]]) {
    const on = id === "unread" ? chatState.unread === "unread" : chatState.kind === id && chatState.unread !== "unread";
    const b = el("button", t, on ? "on" : ""); b.type = "button"; b.setAttribute("aria-pressed", String(on));
    b.addEventListener("click", () => { if (id === "unread") { chatState.unread = chatState.unread === "unread" ? "all" : "unread"; chatState.kind = "all"; } else { chatState.kind = id; chatState.unread = "all"; } renderChat(); });
    chips.append(b);
  }
  const who = staffSelect("", "گفت‌وگوی تازه با…"); who.querySelector(`option[value="${internal.me}"]`)?.remove(); who.classList.add("tg-new"); who.setAttribute("aria-label", "گفت‌وگوی تازه با همکار");
  who.addEventListener("change", () => { if (!who.value) return; chatState.open = internalModel.directChat(who.value).id; renderChat(); });
  top.append(q, chips, who); side.append(top);
  const list = el("div", undefined, "tg-list"); list.setAttribute("role", "list"); side.append(list);
  const draw = () => {
    list.replaceChildren(); const term = (chatState.q || "").trim();
    const shown = visibleChats().filter(c => (chatState.kind === "all" || c.kind === chatState.kind) && (chatState.unread === "all" || internalModel.unread(c)) && (!term || chatName(c).includes(term) || c.messages.some(m => m.text?.includes(term))))
      .sort((a, b) => (b.messages.at(-1)?.at || "").localeCompare(a.messages.at(-1)?.at || ""));
    for (const c of shown) {
      const last = c.messages.at(-1), n = internalModel.unread(c), item = el("div", undefined, `tg-item${current?.id === c.id ? " on" : ""}${n ? " unread" : ""}`); item.setAttribute("role", "listitem");
      const mid = el("div", undefined, "tg-mid"), nm = el("button", chatName(c), "row-open"); nm.type = "button";
      const prev = el("small", last ? `${last.from === internal.me ? "شما" : last.from === "system" ? "" : staffName(last.from)}${last.from === "system" ? "" : ": "}${last.text}` : "هنوز پیامی نیست");
      mid.append(nm, prev);
      const meta = el("div", undefined, "tg-meta"); meta.append(el("time", tgTime(last?.at))); if (n) meta.append(el("em", faDigits(n)));
      item.append(tgAvatar(chatName(c), c.kind), mid, meta);
      const open = () => { chatState.open = c.id; renderChat(); };
      nm.addEventListener("click", e => { e.stopPropagation(); open(); }); item.addEventListener("click", open);
      list.append(item);
    }
    if (!shown.length) { const e = el("p", "گفت‌وگویی با این فیلتر نیست.", "tg-empty"); list.append(e); }
  };
  q.addEventListener("input", () => { chatState.q = q.value; draw(); });
  draw();
  if (current) {
    const back = action("بازگشت به فهرست", () => { chatState.open = null; renderChat(); }, "text-button cc-back tg-back");
    pane.append(back, chatThread(current));
  } else {
    const all = visibleChats(), unread = all.filter(c => internalModel.unread(c)).length, e = el("div", undefined, "tg-welcome");
    e.append(el("span", undefined, "life-empty-art"), el("h3", "یک گفت‌وگو را انتخاب کنید"), el("p", `${faDigits(all.length)} گفت‌وگو${unread ? ` · ${faDigits(unread)} خوانده‌نشده` : ""}`, "muted"));
    pane.append(e);
  }
  tg.append(side, pane); root.append(tg);
  const msgs = pane.querySelector(".chat-messages"); if (msgs) requestAnimationFrame(() => { msgs.scrollTop = msgs.scrollHeight; });
};
if (typeof chatThread === "function") chatThread = (orig => function (c, ...rest) {
  const rec = orig.call(this, c, ...rest);
  try {
    rec.classList.add("tg-thread");
    const head = rec.querySelector(".cc-record-head"); if (head) head.prepend(tgAvatar(chatName(c), c.kind));
    const mem = rec.querySelector(".chat-members");
    if (mem) { const d = el("details", undefined, "tg-info"), s = el("summary", `اعضا و واحدها · ${faDigits(c.members.length)} نفر`); mem.replaceWith(d); d.append(s, mem); }
    for (const li of rec.querySelectorAll(".chat-messages > li:not(.chat-day):not(.system)")) {
      const foot = li.querySelector(".chat-foot"); if (!foot) continue;
      const t = foot.querySelector("small"); if (t) { const at = t.textContent; t.textContent = at.split(/[,،]\s*/).at(-1) || at; t.title = at; }
    }
    const form = rec.querySelector(".chat-compose"), text = form?.querySelector("textarea");
    if (text) { text.rows = 1; text.placeholder = "پیام… (Enter ارسال، Shift+Enter خط تازه)";
      text.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing && !e.metaKey && !e.ctrlKey) { e.preventDefault(); form.requestSubmit(); } });
      text.addEventListener("input", () => { text.style.height = "auto"; text.style.height = `${Math.min(140, text.scrollHeight)}px`; }); }
  } catch (e) { console.warn(e); }
  return rec;
})(chatThread);

// ── ۱۳. بازاریابی یکپارچه: منبع/کمپین ← لید ← نوبت ← حضور ← عمل ← درآمد؛ با CPL، CAC و ROI (جایگزین صفحهٔ «سفر بیمار») ──
// ROI = درآمد پذیرش همان بیماران ÷ هزینه. عمل و درآمد برای لیدهای همان بازه تا امروز شمرده می‌شود؛ برای عمل، بازهٔ ۳۰ تا ۶۰ روز پیش دقیق‌تر است.
const mkState = { preset: "cohort", source: "all" };
const MK_PRESETS = [["cohort", "لیدهای ۳۰ تا ۶۰ روز پیش"], ["month", "این ماه"], ["prev", "ماه قبل"], ["d90", "۹۰ روز اخیر"]];
function mkRange(p) {
  const t = todayISO;
  if (p === "cohort") return [addDays(t, -60), addDays(t, -30)];
  if (p === "d90") return [addDays(t, -89), t];
  const m0 = typeof jalaliMonthStart === "function" ? jalaliMonthStart(t) : addDays(t, -29);
  if (p === "month") return [m0, t];
  const pm = jalaliMonthStart(addDays(m0, -1)); return [pm, addDays(m0, -1)];
}
function mkCost(from, to) { // هزینهٔ هر منبع در بازه، به نسبت روزهای کمپین (ریال)
  const out = {}, day = s => Date.parse(`${s}T12:00:00Z`) / 864e5;
  for (const a of ads.data.list) { const n = day(a.end) - day(a.start) + 1, lo = Math.max(day(a.start), day(from)), hi = Math.min(day(a.end), day(to)); if (hi < lo || n <= 0) continue; out[a.source] = (out[a.source] || 0) + a.costRial * (hi - lo + 1) / n; }
  return out;
}
const mkNet = r => { const v = r.invoice || {}; return Math.max(0, (v.amount || 0) - (v.centerDiscount || 0) - (v.doctorDiscount || 0) - (v.festivalDiscount || 0)); };
function mkFunnel(from, to) {
  const st = demo.state, cost = mkCost(from, to), rows = {};
  const leads = st.leads.filter(l => (l.receivedDate || "") >= from && (l.receivedDate || "") <= to);
  for (const l of leads) { const k = l.source || "نامشخص"; (rows[k] ||= { source: k, leads: 0, people: new Set() }).leads++; rows[k].people.add(l.personId); }
  for (const k of Object.keys(cost)) rows[k] ||= { source: k, leads: 0, people: new Set() };
  const caseOf = new Map(st.cases.map(c => [c.id, c]));
  for (const r of Object.values(rows)) {
    const p = r.people; r.cost = Math.round(cost[r.source] || 0);
    r.booked = [...p].filter(id => st.appointments.some(a => a.personId === id && a.date >= from)).length;
    r.came = [...p].filter(id => st.appointments.some(a => a.personId === id && a.status === "arrived" && a.date >= from)).length;
    r.surgery = [...p].filter(id => st.surgeries.some(s => s.status !== "cancelled" && s.date >= from && caseOf.get(s.caseId)?.personId === id)).length;
    r.revenue = st.receptions.filter(x => p.has(caseOf.get(x.caseId)?.personId) && String(x.at || "").slice(0, 10) >= from).reduce((s, x) => s + mkNet(x), 0);
    r.cpl = r.leads && r.cost ? r.cost / r.leads : 0; r.cac = r.surgery && r.cost ? r.cost / r.surgery : 0; r.roi = r.cost ? r.revenue / r.cost : 0;
  }
  return Object.values(rows).filter(r => r.leads || r.cost).sort((a, b) => b.cost - a.cost || b.leads - a.leads);
}
const mkToman = rial => rial ? `${Math.round(rial / 10).toLocaleString("fa-IR")}` : "—";
const mkRoi = x => x ? `${x.toLocaleString("fa-IR", { maximumFractionDigits: 1 })} برابر` : "—";
function mkSection() {
  const box = el("section", undefined, "mk-funnel"), [from, to] = mkRange(mkState.preset), rows = mkFunnel(from, to);
  const head = el("div", undefined, "mk-head"); head.append(el("h3", "قیف و بازده تبلیغات"), el("small", `${dayLabel(from)} تا ${dayLabel(to)}`, "muted"));
  const chips = el("div", undefined, "tg-chips mk-chips"); for (const [id, t] of MK_PRESETS) { const b = el("button", t, mkState.preset === id ? "on" : ""); b.type = "button"; b.setAttribute("aria-pressed", String(mkState.preset === id)); b.addEventListener("click", () => { mkState.preset = id; renderAdsPage(); }); chips.append(b); }
  head.append(chips); box.append(head);
  // دور ۵: اول منبع را انتخاب کن؛ شاخص‌ها برای همان منبع. مقایسهٔ همهٔ منابع جمع‌شده است.
  if (!rows.some(r => r.source === mkState.source)) mkState.source = "all";
  const srcBar = el("div", undefined, "seg mk-sources"); srcBar.setAttribute("aria-label", "منبع");
  for (const [k, t] of [["all", "همهٔ منابع"], ...rows.map(r => [r.source, r.source])]) { const b = el("button", t, mkState.source === k ? "on" : ""); b.type = "button"; b.addEventListener("click", () => { mkState.source = k; renderAdsPage(); }); srcBar.append(b); }
  box.append(srcBar);
  const pick = mkState.source === "all" ? rows : rows.filter(r => r.source === mkState.source);
  const T = pick.reduce((s, r) => { for (const k of ["cost", "leads", "booked", "came", "surgery", "revenue"]) s[k] += r[k]; return s; }, { cost: 0, leads: 0, booked: 0, came: 0, surgery: 0, revenue: 0 });
  const pct = (a, b) => b ? `${Math.round(a * 100 / b).toLocaleString("fa-IR")}٪` : "—";
  // قیف پله‌ای
  const steps = el("div", undefined, "mk-steps");
  for (const [t, n, conv] of [["لید", T.leads, ""], ["نوبت", T.booked, pct(T.booked, T.leads)], ["حضور", T.came, pct(T.came, T.booked)], ["عمل", T.surgery, pct(T.surgery, T.came)]]) {
    const s = el("div", undefined, "mk-step"), bar = el("i"); bar.style.inlineSize = `${T.leads ? Math.max(6, Math.round(n * 100 / T.leads)) : 6}%`;
    s.append(el("span", t), el("b", faDigits(n)), conv ? el("small", `${conv} از قبلی`) : el("small", "ورودی"), bar); steps.append(s);
  }
  box.append(steps);
  const kpi = el("div", undefined, "demo-metrics mk-kpis");
  for (const [t, v, f] of [["هزینه (تومان)", mkToman(T.cost), "سهم روزهای کمپین در بازه"], ["CPL · هزینهٔ هر لید", mkToman(T.leads && T.cost / T.leads), "تومان"], ["CAC · هزینهٔ هر عمل", mkToman(T.surgery && T.cost / T.surgery), "تومان"], ["درآمد پذیرش همین بیماران", mkToman(T.revenue), "تومان"], ["ROI · درآمد به هزینه", mkRoi(T.cost && T.revenue / T.cost), T.cost ? (T.revenue >= T.cost ? "سودآور" : "زیر هزینه") : "هزینه ثبت نشده"]]) {
    const c = el("article", undefined, "panel demo-metric"); c.append(el("span", t), el("strong", v), el("small", f)); kpi.append(c);
  }
  box.append(kpi);
  const wrap = el("div", undefined, "list-table bt-table-scroll"), t = el("table", undefined, "bt-table mk-table"), hr = el("tr"), tb = el("tbody");
  for (const h of ["منبع", "هزینه (تومان)", "لید", "نوبت", "حضور", "عمل", "CPL", "CAC", "درآمد (تومان)", "ROI"]) hr.append(el("th", h));
  const th = el("thead"); th.append(hr); t.append(th, tb); wrap.append(t);
  for (const r of rows) {
    const tr = el("tr"), roi = el("td", mkRoi(r.roi), r.cost ? (r.roi >= 1 ? "mk-good" : "mk-bad") : "muted");
    tr.append(el("td", r.source), el("td", mkToman(r.cost)), el("td", faDigits(r.leads)), el("td", `${faDigits(r.booked)} · ${pct(r.booked, r.leads)}`), el("td", faDigits(r.came)), el("td", faDigits(r.surgery)), el("td", mkToman(r.cpl)), el("td", mkToman(r.cac)), el("td", mkToman(r.revenue)), roi); tb.append(tr);
  }
  if (!rows.length) { const tr = el("tr"), td = el("td", "در این بازه لید یا هزینه‌ای ثبت نشده است.", "bt-empty"); td.colSpan = 10; tr.append(td); tb.append(tr); }
  const cmp = el("details", undefined, "mk-compare"); cmp.append(el("summary", `مقایسهٔ همهٔ منابع (${faDigits(rows.length)})`), wrap); box.append(cmp);
  box.append(el("p", "عمل و درآمد تا امروز برای لیدهای همین بازه شمرده می‌شود. لید تازه هنوز فرصت عمل نداشته؛ برای تصمیم دربارهٔ بودجه، «لیدهای ۳۰ تا ۶۰ روز پیش» را ببینید.", "muted mk-note"));
  return box;
}
if (typeof renderAdsPage === "function") { renderAdsPage = (orig => function (...a) { const r = orig.apply(this, a); try { if (!adsState.open) { const root = byId("adsmanual-root"), bar = root?.querySelector(":scope > .list-filters"); if (root) { const sec = mkSection(); bar ? bar.after(sec) : root.prepend(sec); const rest = []; for (let n = sec.nextElementSibling; n; n = n.nextElementSibling) if (!n.matches(".data-message,[id$='-status']")) rest.push(n); if (rest.length) { const fold = el("details", undefined, "mk-compare mk-campaigns"); fold.append(el("summary", "فهرست کمپین‌ها و هزینه‌ها"), ...rest); root.append(fold); } } } } catch (e) { console.warn(e); } return r; })(renderAdsPage); internalRenderers.adsmanual = renderAdsPage; }
if (typeof TAB_LABEL === "object") TAB_LABEL.adsmanual = "قیف و تبلیغات";
if (typeof titles === "object") titles.adsmanual = "بازاریابی: قیف، هزینه و بازده";
