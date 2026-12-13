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
  const q = typeof leadsState === "object" ? leadsState.queue : "";
  if (["docs", "noshow", "booked", "waiting", "operated", "noanswer"].includes(q) && s.q?.[q]) return q;
  if (s.a?.status === "no_show") return "noshow";
  if (s.planned) return "waiting";
  if (s.done) return "operated";
  if (s.a && ["booked", "arrived"].includes(s.a.status)) return "booked";
  const res = String(l.result || "") + " " + String((typeof sheetValues === "function" ? Object.values(sheetValues(l) || {}).join(" ") : ""));
  if (/تکمیل مدارک/.test(res)) return "docs";
  if (/بی ?‌?پاسخ/.test(l.result || "")) return "noanswer";
  return "";
}
function leadSummary(l, s) {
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
    const ul = el("ul", undefined, "lq-docs"); for (const t of need) ul.append(el("li", t.name, have.has(t.id) ? "done" : "open")); box.append(ul);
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
    tags.after(...[stageBox, leadSummary(l, s)].filter(Boolean));
  } catch (e) { console.warn(e); }
  return r;
})(openLeadDrawer);
// فهرست نوبت‌ها گاهی پیش از این فایل ساخته می‌شود؛ هر بار کارت تازه آمد، فشرده می‌شود.
{ const t = byId("demo-appointments"); if (t) { let busy = false; new MutationObserver(() => { if (busy || !t.querySelector(":scope > article.demo-record:not(.appt-row)")) return; busy = true; try { apptCompact(); } finally { busy = false; } }).observe(t, { childList: true }); apptCompact(); } }
