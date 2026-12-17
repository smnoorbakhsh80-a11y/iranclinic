"use strict";
// پروندهٔ کامل بیمار: تب‌های «پیام و تماس»، «مدارک»، «باشگاه و زیبایی» و ثبت‌های مالی پنل در «تمام سوابق مالی».
// هر کس پرونده را باز کند همهٔ ارتباط‌ها و وضعیت بیمار را یک‌جا می‌بیند و برای پیامک یا تماس به ابزار دیگری نیاز ندارد.

const fmtTime = iso => new Date(iso).toLocaleString("fa-IR", { timeZone: "Asia/Tehran", dateStyle: "short", timeStyle: "short" });
function buildPatientComms(c) {
  const pid = c.personId, root = el("div", undefined, "patient-comms"), p = demo.people.find(x => x.id === pid);
  const bar = el("div", undefined, "panel list-filters"), tpl = finSel(club.templates.map(t => [t.id, `${t.name} (${club.kindNames[t.kind]})`]), "visit"); tpl.setAttribute("aria-label", "قالب پیامک");
  const ext = finSel(voip.extensions.map(e => [e.ext, `${e.ext} · ${staffName(e.staff)}`]), voip.extensions.find(e => e.staff === internal.me)?.ext || "101"); ext.setAttribute("aria-label", "داخلی من");
  bar.append(tpl, action("ارسال پیامک", () => guarded("patientfiles-status", () => { const s = club.queueSms(pid, tpl.value); club.dispatch(); renderCases(); message("patientfiles-status", s.status === "blocked" ? `متوقف شد: ${s.reason}` : "پیامک در صف ارسال رفت."); })), ext, action("تماس از پنل", () => guarded("patientfiles-status", () => { voip.originate(ext.value, p?.phone); renderCases(); message("patientfiles-status", "تماس برقرار شد و در سوابق ثبت شد."); })), action("گفت‌وگوی تازه در صندوق پیام", () => { const th = inbox.receive({ channel: "sms", externalId: pid, name: p?.name, phone: p?.phone, text: "(شروع گفت‌وگو از پرونده)" }); inboxState.open = th.id; navigateToView("inbox"); }, "text-button"));
  root.append(bar);
  const calls = voip.data.calls.filter(x => x.personId === pid).slice().reverse();
  root.append(el("h3", "تماس‌ها"), dataTable(["زمان", "جهت", "خط", "داخلی", "وضعیت", "مکالمه"], calls.map(x => [fmtTime(x.at), { inbound: "ورودی", outbound: "خروجی", internal: "داخلی" }[x.direction], voip.lines.find(l => l.id === x.lineId)?.name || "—", x.ext || "—", voip.statusNames[x.status], secs(x.talk)]), "تماسی ثبت نشده است."));
  const sms = club.data.sms.filter(x => x.personId === pid).slice().reverse();
  root.append(el("h3", "پیامک‌ها"), dataTable(["زمان ارسال", "قالب", "نوع", "متن", "وضعیت"], sms.map(x => [fmtTime(x.scheduledAt), club.templates.find(t => t.id === x.templateId)?.name || "—", club.kindNames[x.kind], x.text.slice(0, 80), `${smsStatusNames[x.status]}${x.reason ? ` · ${x.reason}` : ""}`]), "پیامکی نیست."));
  const th = inbox.forPerson(pid);
  root.append(el("h3", "گفت‌وگوها (بله، سایت، دایرکت، واتساپ)"), dataTable(["کانال", "آخرین پیام", "مسئول", "وضعیت"], th.map(t => [inbox.channels[t.channel].name, t.messages.at(-1)?.text.slice(0, 80) || "", staffName(t.assignee), { open: "باز", waiting: "منتظر بیمار", closed: "بسته" }[t.status]]), "گفت‌وگویی نیست."));
  return root;
}
function buildPatientDocs(c) {
  const root = el("div", undefined, "patient-docs"), cases = demo.state.cases.filter(x => x.personId === c.personId);
  const surg = cases.find(x => x.service === "surgery");
  if (surg) { const bar = el("div", undefined, "panel list-filters"); bar.append(action("ساخت لینک بارگذاری و پیامک", () => guarded("patientfiles-status", () => { const r = sendUploadLink(surg.id); renderCases(); message("patientfiles-status", r.s?.status === "blocked" ? `لینک ساخته شد؛ پیامک متوقف: ${r.s.reason}` : "لینک ساخته و پیامک شد."); }))); root.append(bar); }
  const docs = [...new Map(cases.flatMap(x => intake.docsFor(x.id)).map(x => [x.id, x])).values()];
  // مدارک سایت مستقیم در پرونده: دیدن فایل، تأیید (تیک چک‌لیست قبل عمل) یا رد با علت و پیامک.
  root.append(el("h3", "مدارک دریافتی از سایت"));
  const body = finTable(root, ["مدرک", "فایل", "رسید", "وضعیت", ""], [], "مدرکی از سایت نرسیده است."); body.replaceChildren();
  for (const x of docs.slice().reverse()) { const t = intake.docTypes.find(k => k.id === x.docType), tr = el("tr"), td = el("td"); for (const v of [t?.name, x.fileName, jalaliText(String(x.receivedAt).slice(0, 10)), `${intake.statusNames[x.status]}${x.by ? ` · ${x.by}` : ""}${x.note ? ` · ${x.note}` : ""}`]) tr.append(el("td", v || "—")); tr.append(td); body.append(tr);
    if (x.remoteId) td.append(action("دیدن فایل", () => window.open(`/api/integrations/site/file?id=${encodeURIComponent(x.remoteId)}`, "_blank", "noopener"), "text-button"));
    if (x.status === "pending") { const note = textInput("", 120); note.placeholder = "علت رد"; note.setAttribute("aria-label", "علت رد"); td.append(action("تأیید", () => guarded("patientfiles-status", () => { intake.review(x.id, { decision: "approve", by: staffName(internal.me) }); renderCases(); }), "text-button"), note, action("رد و پیامک", () => guarded("patientfiles-status", () => { intake.review(x.id, { decision: "reject", note: note.value, by: staffName(internal.me) }); club?.queueSms(x.personId, "reupload", { extra: { "مدرک": t?.name || "", "علت": note.value.trim() } }); club?.dispatch(); renderCases(); }), "text-button")); } }
  if (!docs.length) emptyRow(body, "مدرکی از سایت نرسیده است. بیمار در سایت با موبایل و کد ملی بارگذاری می‌کند.", 5);
  if (surg) { const list = demo.mizitoChecklist(surg.id).slice(0, 8); root.append(el("h3", "چک‌لیست قبل عمل"), dataTable(["مورد", "وضعیت"], list.map(i => [i.label, i.done ? "تکمیل" : "باز"]), "")); }
  return root;
}
function buildPatientClub(c) {
  const pid = c.personId, root = el("div", undefined, "patient-club"), m = club.member(pid), tier = club.tiers.find(t => t.id === m.tier);
  repCards(root, [["سطح", tier?.name || "بدون سطح"], ["موجودی امتیاز", pts(club.balance(pid)), rial(club.balance(pid) * club.POINT)], ["کد معرف", m.code], ["نیازها", m.needs.join("، ") || "—"]]);
  root.append(action("باز کردن در باشگاه", () => { clubState.open = pid; navigateToView("club"); }, "text-button"));
  root.append(el("h3", "زیبایی"));
  const calls = beauty.data.calls.filter(x => x.personId === pid && x.callDate), sales = beauty.data.sales.filter(x => x.personId === pid);
  root.append(dataTable(["تاریخ", "فروشنده", "مرحله", "نیاز", "نتیجه", "رزرو"], calls.map(x => [jalaliText(x.callDate), x.seller, x.stage || "—", x.need || "—", x.result || x.callStatus, x.bookedService ? `${x.bookedService} · ${x.serviceStatus}` : "—"]), "تماس زیبایی ثبت نشده است."), dataTable(["تاریخ", "خدمات", "مبلغ", "وضعیت پرداخت"], sales.map(x => [jalaliText(x.date), x.lines.map(l => l.name).join("، "), rial(x.total), x.payStatus]), "خرید زیبایی ندارد."), action("ثبت تماس زیبایی", () => { beautyState.callOpen = pid; navigateToView("beautycalls"); }, "text-button"));
  const history=(demo.state.csvClubHistory||[]).filter(r=>r.personId===pid);
  if(history.length)root.append(el('h3','سوابق باشگاه در CRM'),dataTable(['تاریخ','شماره پذیرش','شماره فاکتور','سطح ثبت‌شده','امتیاز منبع','کیف پول منبع'],history.map(r=>[jalaliText(r.date),r.fields['شماره پذیرش'],r.fields['شماره فاکتور'],r.fields['سطح باشگاه'],r.fields['امتیاز'],r.fields['موجودی کیف پول']]),''));
  return root;
}
function buildPanelFinance(pid) {
  const root = el("div", undefined, "panel-finance"); fin.sync();
  root.append(el("h3", "ثبت‌های مالی پنل (ریال)"));
  repCards(root, [["ماندهٔ حساب بیمار", rial(fin.balance("010303", `party:${pid}`)), "مثبت = بدهکار"], ["ودیعهٔ آزاد", rial(fin.data.deposits.filter(x => x.patientId === pid).reduce((a, x) => a + fin.depositFree(x), 0))], ["اقساط باز", rial(fin.data.installments.filter(i => i.partyId === pid && i.status !== "paid").reduce((a, i) => a + i.amount - i.paid, 0))]]);
  root.append(dataTable(["تاریخ", "صورتحساب", "قابل پرداخت", "پرداخت", "مانده"], fin.data.bills.filter(b => b.patientId === pid).map(b => [jalaliText(b.date), b.rows.map(r => r.service.name).join("، "), rial(b.payable), rial(b.paid), rial(b.remaining)]), "صورتحساب صندوق ندارد."));
  const caseIds = new Set(demo.state.cases.filter(c => c.personId === pid).map(c => c.id));
  // مالی عمل (فرم مالی عمل) هم در پرونده دیده می‌شود.
  const surg = demo.state.surgeries.filter(s => caseIds.has(s.caseId) && s.finance);
  root.append(el("h3", "مالی عمل"), dataTable(["روز عمل", "نوع عمل", "وضعیت عمل", "واریزی تجهیزات", "واریزی اتاق عمل", "چک", "دریافت بانکی", "بدهی بیمارستان", "ثبت‌کننده"], surg.map(s => { const t = s.finance.totals || {}; return [dayLabel(s.date), s.type || "—", ({ planned: "برنامه‌ریزی‌شده", completed: "انجام شد", cancelled: "لغو" })[s.status] || s.status, rial(t.equipment || 0), rial(t.room || 0), rial(t.cheques || 0), rial(t.bank || 0), rial(s.finance.hospitalDebt || 0), s.finance.recordedBy || "—"]; }), "مالی عملی ثبت نشده است."));
  const billsByAp = new Map(fin.data.bills.filter(b => b.patientId === pid).map(b => [b.appointmentId,b]));
  for (const r of demo.state.receptions.filter(r => caseIds.has(r.caseId) && (r.invoice?.paid || billsByAp.get(r.appointmentId)?.paid))) {
    const det = el("details", undefined, "bt-section"); det.append(el("summary", `مقصد پرداخت · ${timestamp(r.at)}`), receptionPaymentDetails(r, billsByAp.get(r.appointmentId))); root.append(det);
  }
  if(fin.data.bills.some(b=>b.patientId===pid&&b.externalLedger))root.append(el('p','صورتحساب‌های CRM با ماندهٔ اصلی نمایش داده شده‌اند؛ در ماندهٔ دفتر جدید دوباره سند نشده‌اند.','data-message'));
  for(const kind of ['factors','accounting-receipts','accounting-costs-payments','sanads']){
    const rows=(demo.state.externalSources?.crm[kind]||[]).filter(r=>r.personId===pid);
    if(rows.length){const details=el('details',undefined,'auto-fields');details.append(el('summary',({'factors':'فاکتورهای CRM','accounting-receipts':'دریافت‌های CRM','accounting-costs-payments':'پرداخت‌های CRM','sanads':'اسناد CRM'})[kind]));for(const r of rows)details.append(dataTable(['فیلد','مقدار'],Object.entries(r.fields),''));root.append(details);}
  }
  root.append(dataTable(["تاریخ", "دریافت/پرداخت", "روش‌ها", "مبلغ"], fin.data.receipts.filter(r => r.status !== "void" && r.partyId === pid).map(r => [jalaliText(r.date), r.direction === "in" ? "دریافت" : "پرداخت", r.payments.map(x => fin.methods[x.method]).join("، "), rial(r.total)]), "دریافت جداگانه‌ای ثبت نشده."));
  root.append(dataTable(["چک", "بانک", "سررسید", "مبلغ", "وضعیت"], fin.data.cheques.filter(x => x.partyId === pid).map(x => [faDigits(x.no), x.bank || "—", jalaliText(x.dueDate), rial(x.amount), fin.chequeStatus?.[x.status] || x.status]), "چکی ندارد."));
  root.append(action("ودیعه و حساب بیمار", () => openPatientAccount(pid), "text-button"));
  return root;
}
