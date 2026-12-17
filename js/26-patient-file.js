"use strict";
// پروندهٔ الکترونیک: فهرست پرونده‌ها و پرونده با تب‌های CRM.

// Electronic record: sections, tab rows and table columns follow the current CRM's patient page. Demo data only.
let emrTab = "surgeries";
const emrTabRows = [
  [["surgeon", "جراح", false], ["heart", "قلب", false], ["nutrition", "تغذیه", false], ["surgeries", "نوبت عمل", true], ["groupforms", "فرم‌های گروهی", true]],
];
const emrInactive = new Set(["documents", "pen", "printform", "printfile", "laser", "groupforms"]);
// به ردیف‌های جدول، شناسهٔ پرونده می‌دهد (به ترتیب ردیف‌ها) تا کلیک روی ردیف کارت جزئیات بیمار را باز کند.
function tagCaseRows(caseIds, wrap) { const rows = wrap.querySelectorAll("tbody tr"); caseIds.forEach((id, i) => { if (rows[i] && id && !rows[i].querySelector(".bt-empty")) rows[i].dataset.caseId = id; }); return wrap; }
const TABLE_PAGE = 300;
// دکمهٔ «نمایش بیشتر» زیر جدول؛ جست‌وجوی صفحه (data-query) همهٔ ردیف‌ها را باز می‌کند.
function moreButton(wrap, total, shown, drawRange) {
  const b = action("", () => { const next = Math.min(total, shown + TABLE_PAGE); drawRange(shown, next); shown = next; if (shown >= total) b.remove(); else label(); }, "text-button table-more");
  const label = () => { b.textContent = `نمایش ردیف‌های بیشتر (${faDigits(shown)} از ${faDigits(total)})`; };
  b.showAll = () => { drawRange(shown, total); shown = total; b.remove(); };
  label(); wrap.append(b);
}
document.addEventListener("input", e => { if (!e.target.closest?.(".data-tools")) return; for (const b of (e.target.closest(".view") || document).querySelectorAll(".table-more")) b.showAll?.(); }, true);
function dataTable(headers, rows, emptyText) {
  const wrap = el("div", undefined, "bt-table-scroll"), table = el("table", undefined, "bt-table"), head = el("tr"), thead = el("thead"), body = el("tbody");
  for (const h of headers) { const th = el("th", h); th.scope = "col"; head.append(th); }
  thead.append(head); table.append(thead);
  if (!rows.length) { const tr = el("tr"), td = el("td", emptyText, "bt-empty"); td.colSpan = headers.length; tr.append(td); body.append(tr); }
  // فهرست‌های بلند: ۳۰۰ ردیف اول ساخته می‌شود، بقیه با «نمایش بیشتر» یا با شروع جست‌وجو.
  const draw = list => { for (const row of list) {
    const tr = el("tr");
    for (const cell of row) { const td = el("td"); if (cell instanceof Node) td.append(cell); else td.textContent = cell === "" || cell == null ? "—" : String(cell); tr.append(td); }
    body.append(tr);
  } };
  draw(rows.slice(0, TABLE_PAGE)); table.append(body); wrap.append(table);
  if (rows.length > TABLE_PAGE) moreButton(wrap, rows.length, TABLE_PAGE, (from, to) => draw(rows.slice(from, to)));
  return wrap;
}
function labelled(label, control, wide) {
  const node = el("label", undefined, `bt-field${wide ? " bt-wide bt-area" : ""}`);
  node.append(el("span", label), control); return node;
}
function triState(value) { const select = el("select"); options(select, insuranceStates, value || "ثبت نشده"); return select; }
function noteBox(value) { const area = el("textarea"); area.maxLength = 300; area.value = value || ""; return area; }
function dayLabel(date) { return dateLabel(date, "").split("،")[0]; }
function buildIdentityBlock(c) {
  const emr = c.emr || {}, ident = emr.identity || {}, med = c.medical || {};
  const reception = demo.state.receptions.find(r => r.caseId === c.id), rp = reception?.profile || {};
  const [firstName = "", ...lastName] = person(c.personId).split(" "), notStored = "—";
  const readOnly = (label, value, wide) => { const row = el("div", undefined, `bt-field${wide ? " bt-wide" : ""}`); row.append(el("span", label), el("output", value === "" || value == null ? "—" : value)); return row; };
  const identity = el("fieldset", undefined, "bt-section bastani-identity"), identityGrid = el("div", undefined, "bt-grid bt-grid-4 bt-identity-grid");
  identity.append(el("legend", "اطلاعات هویتی بیمار"));
  const hasValue=value=>value!==null&&value!==undefined&&!['','—','-','ثبت نشده','ثبت‌نشده'].includes(String(value).trim());
  if(hasValue(ident.tag)){const tag=readOnly("برچسب",ident.tag,true);tag.classList.add("bt-identity-tag");identityGrid.append(tag);}
  for (const [label, value] of [
    ["شماره پرونده", fileNumber(c)], ["تاریخ تشکیل پرونده", (c.history[0]?.at ? jalaliText(admissionIso({at:c.history[0].at})) : "—")], ["نام", firstName], ["نام خانوادگی", lastName.join(" ")],
    ["شماره موبایل", demo.people.find(p=>p.id===c.personId).phone], ["شماره موبایل دوم", demo.people.find(p=>p.id===c.personId)?.phone2], ["کد ملی", ident.nationalCode || demo.people.find(p=>p.id===c.personId)?.nationalCode], ["روش آشنایی", c.source], ["علت مراجعه", rp.reason || demo.services[c.service]],
    ["معرف", rp.referrer && rp.referrer !== "ثبت نشده" ? rp.referrer : ""], ["موجودی کیف پول", hasValue(c.walletBalance)?faNumber(c.walletBalance):undefined], ["شهر", ident.city], ["تاریخ تولد", ident.birthDate?jalaliText(ident.birthDate):(demo.people.find(p=>p.id===c.personId)?.birthDate?jalaliText(demo.people.find(p=>p.id===c.personId).birthDate):"")],
    ["شغل", ident.job], ["تحصیلات", "ثبت نشده"], ["معرف بیمار", ""],
  ]) if(hasValue(value))identityGrid.append(readOnly(label, value));
  identity.append(identityGrid);return identity;
}
function buildCaseRecord(c) {
  const root = el("div", undefined, "bt-record");
  const emr=c.emr || {},med=c.medical || {},ident=emr.identity || {},reception=demo.state.receptions.find(r=>r.caseId===c.id),rp=reception?.profile || {};
  root.append(buildIdentityBlock(c));
  root.append(importedSourceDetails(c));
  const reportsBox = el("details", undefined, "bt-section");
  reportsBox.append(el("summary", "گزارش‌های پرونده"), caseReportsBox(c));
  root.append(reportsBox);
  const history = el("fieldset", undefined, "bt-section"), line = el("p", undefined, "bt-history-line");
  history.append(el("legend", "تاریخچه پزشکی"));
  line.append(el("strong", "سابقه جراحی: "), document.createTextNode(emr["شرح سابقه جراحی"] || (med["سابقه جراحی"] === "دارد" ? "دارد؛ شرح ثبت نشده" : "ثبت نشده")));
  history.append(line); root.append(history);

  const form = el("form", undefined, "bt-emr-form"), tablist = el("div", undefined, "bt-tabs"), panels = new Map(), tabs = new Map(), fields = {};
  tablist.setAttribute("role", "tablist"); tablist.setAttribute("aria-label", "بخش‌های پروندهٔ الکترونیک");
  const choose = id => {
    emrTab = id;
    for (const [key, panel] of panels) panel.hidden = key !== id;
    for (const [key, tab] of tabs) { tab.setAttribute("aria-selected", String(key === id)); tab.tabIndex = key === id ? 0 : -1; }
  };
  const order = emrTabRows.flat().map(t => t[0]);
  for (const row of emrTabRows) {
    const rowNode = el("div", undefined, "bt-tab-row");
    for (const [id, label, plus] of row) {
      const tab = el("button", undefined, "bt-tab"); tab.type = "button"; tab.id = `emr-tab-${id}`; tab.setAttribute("role", "tab"); tab.setAttribute("aria-controls", `emr-panel-${id}`);
      if (plus) tab.append(el("span", "+", "bt-plus")); tab.append(document.createTextNode(label));
      tab.addEventListener("click", () => choose(id));
      tab.addEventListener("keydown", event => {
        const step = event.key === "ArrowLeft" ? 1 : event.key === "ArrowRight" ? -1 : 0; if (!step) return;
        event.preventDefault(); const next = order[(order.indexOf(id) + step + order.length) % order.length]; choose(next); tabs.get(next).focus();
      });
      tabs.set(id, tab); rowNode.append(tab);
    }
    tablist.append(rowNode);
  }
  const panel = (id, ...nodes) => {
    const node = el("section", undefined, "bt-panel"); node.id = `emr-panel-${id}`; node.setAttribute("role", "tabpanel"); node.setAttribute("aria-labelledby", `emr-tab-${id}`); node.hidden = true;
    node.append(...nodes); panels.set(id, node); return node;
  };
  const mode = (id, text) => panel(id, el("p", text, "data-message"));

  const appointments = demo.state.appointments.filter(a => a.caseId === c.id);
  const receptions = demo.state.receptions.filter(r => r.caseId === c.id);
  const surgeries = demo.state.surgeries.filter(s => s.caseId === c.id);
  const lead = demo.state.leads.find(l => l.id === c.leadId);
  const statusText = { planned: "برنامه‌ریزی‌شده؛ انجام تأیید نشده", completed: "انجام‌شده", cancelled: "لغوشده" };
  const surgeryRows = surgeries.map(s => {
    const controls = el("div", undefined, "demo-actions");
    if (s.status === "planned") controls.append(action("لغو", () => askReasonThen({ title: "علت لغو برنامهٔ عمل", body: "نوبت عمل از تقویم برداشته می‌شود؛ وضعیت انجام عمل در پرونده تغییری نمی‌کند.", ok: "لغو برنامهٔ عمل", undo: ["surgeries", "cases"], done: "برنامهٔ عمل لغو شد." }, why => { try { demo.cancelSurgery(s.id, why); renderAll(); message("demo-case-status", "برنامهٔ عمل لغو شد؛ وضعیت انجام عمل در پرونده تغییری نکرد."); } catch (error) { message("demo-case-status", error.message, true); } }), "text-button"));
    controls.append(action("بیمارستان", () => { byId("demo-hospital-case").value = c.id; renderHospitalContext(); navigateToView("hospital"); }, "text-button"));
    return [controls, dayLabel(s.date), timestamp(s.at), s.actualDate ? dayLabel(s.actualDate) : "", s.type, statusText[s.status], "", "", "", "", "", s.doctorRecord ? `محل: ${s.location}؛ ${s.doctorRecord.team} · ${s.doctorRecord.equipment}` : `محل: ${s.location}`];
  });
  const surgeryPanel = panel("surgeries");
  if (c.service === "surgery") surgeryPanel.append(action("＋ ثبت نوبت عمل", () => { byId("demo-hospital-case").value = c.id; renderHospitalContext(); navigateToView("hospital"); }, "text-button"));
  surgeryPanel.append(dataTable(["گزینه‌ها", "تاریخ نوبت", "تاریخ ثبت", "تاریخ عمل", "نوع عمل", "وضعیت", "هزینه کالای مصرفی", "فاکتور تجهیزات", "هزینه اور", "مبلغ چک", "علت کنسلی", "توضیحات"], surgeryRows, c.service === "surgery" ? "نوبت عملی ثبت نشده است." : "نوبت عمل مخصوص پرونده‌های جراحی است."),
    el("p", "ستون‌های مالی و علت کنسلی در این دمو مقدار ندارند؛ هزینهٔ تجهیزات، اور و چک در بخش مالی مدیر تکمیل می‌شوند.", "data-message"));

  panel("finance", dataTable(["تاریخ پذیرش", "خدمت", "مبلغ صورتحساب", "جمع تخفیف", "جمع دریافتی", "مانده بدهی"], receptions.filter(r => r.invoice).map(r => {
    const a = appointments.find(a => a.id === r.appointmentId);
    return [a ? dayLabel(a.date) : "", r.profile.service || "", faNumber(r.invoice.amount), faNumber(r.invoice.amount - r.invoice.payable), faNumber(r.invoice.paid), faNumber(r.invoice.remaining)];
  }), "صورتحسابی ثبت نشده است."), el("p", "مبلغ‌ها نمونه و به ریال‌اند؛ پرداخت و حسابداری واقعی وصل نیست.", "data-message"));
  panel("referred", el("p", "اشخاص معرفی‌شده توسط این بیمار در دمو ثبت نمی‌شوند. معرف خود بیمار در بخش اطلاعات هویتی دیده می‌شود.", "data-message"));
  panel("calls", dataTable(["تاریخ", "منبع", "شرح"], [
    ...(lead?.history || []).map(h => [timestamp(h.at), "فروش", h.text]),
    ...demo.state.supportLogs.filter(r => r.caseId === c.id).map(r => [dayLabel(r.date), `پشتیبانی · ${r.callType}`, `${r.category}${r.note ? `؛ ${r.note}` : ""}`]),
  ], "تماسی ثبت نشده است."));
  const examPanel = panel("exams", dataTable(["تاریخ", "مرحله مراجعه", "پزشک", "بخش / خدمت", "برنامه جلسه"], receptions.map(r => {
    const a = appointments.find(a => a.id === r.appointmentId);
    return [a ? dayLabel(a.date) : "", r.visit, r.profile.doctor, [r.profile.department, r.profile.service].filter(Boolean).join(" / "), r.profile.session];
  }), "پذیرشی ثبت نشده است."));
  const pending = appointments.find(a => a.status === "arrived" && !receptions.some(r => r.appointmentId === a.id));
  if (pending) examPanel.append(action("تکمیل پذیرش", () => { rf("appointment").value = pending.id; receptionDefaults(); setContext(pending.journeyId); navigateToView("reception"); }, "text-button"));
  panel("visits", dataTable(["تاریخ", "ساعت", "خدمت", "ارائه‌دهنده", "وضعیت"], appointments.map(a => [dayLabel(a.date), a.time, demo.services[a.service], a.provider, statusLabels[a.status]]), "ویزیتی ثبت نشده است."));
  panel("surgeon", dataTable(["تاریخ عمل", "نوع عمل", "کادر انجام عمل", "اقلام مصرفی"], surgeries.filter(s => s.doctorRecord).map(s => [s.actualDate ? dayLabel(s.actualDate) : dayLabel(s.date), s.type, s.doctorRecord.team, s.doctorRecord.equipment]), "کادر و اقلام عمل هنوز ثبت نشده است."));

  fields["دیابت"] = triState(med["دیابت"]); fields["چربی خون"] = triState(med["چربی خون"]); fields["حساسیت"] = triState(med["حساسیت"]); fields["بیماری خاص"] = triState(med["بیماری خاص"]); fields["شرح بیماری خاص"] = noteBox(emr["شرح بیماری خاص"]);
  panel("conditions", labelled("دیابت", fields["دیابت"]), labelled("چربی خون", fields["چربی خون"]), labelled("حساسیت", fields["حساسیت"]), labelled("بیماری خاص", fields["بیماری خاص"]), labelled("شرح بیماری خاص", fields["شرح بیماری خاص"], true));
  fields["سابقه جراحی"] = triState(med["سابقه جراحی"]); fields["شرح سابقه جراحی"] = noteBox(emr["شرح سابقه جراحی"]); fields["هدف مراجعه"] = noteBox(med["هدف مراجعه"]);
  panel("history", labelled("سابقه جراحی", fields["سابقه جراحی"]), labelled("شرح سابقه جراحی", fields["شرح سابقه جراحی"], true), labelled("هدف جراحی", fields["هدف مراجعه"], true));
  fields["داروهای مصرفی"] = noteBox(med["داروهای مصرفی"]); panel("meds", labelled("داروهای مصرفی", fields["داروهای مصرفی"], true));
  fields["سابقه بستری"] = noteBox(emr["سابقه بستری"]); panel("admissions", labelled("سابقه بستری", fields["سابقه بستری"], true));
  fields["بیماری قلبی"] = triState(emr["بیماری قلبی"]); panel("heart", labelled("بیماری قلبی", fields["بیماری قلبی"]));
  fields["قد"] = el("input"); fields["وزن"] = el("input");
  for (const [name, key] of [["قد", "قد"], ["وزن", "وزن"]]) { fields[name].type = "number"; fields[name].step = "any"; fields[name].inputMode = "decimal"; fields[name].value = emr[key] || c.consultation?.[name === "قد" ? "height" : "weight"] || ""; }
  const bmi = el("output", bmiText(fields["وزن"].value, fields["قد"].value)), bmiRow = el("div", undefined, "bt-field"); bmiRow.append(el("span", "BMI"), bmi);
  for (const key of ["قد", "وزن"]) fields[key].addEventListener("input", () => { bmi.textContent = bmiText(fields["وزن"].value, fields["قد"].value); });
  fields["توضیح تغذیه"] = noteBox(emr["توضیح تغذیه"]);
  panel("nutrition", labelled("قد (سانتی‌متر)", fields["قد"]), labelled("وزن (کیلوگرم)", fields["وزن"]), bmiRow, labelled("توضیح تغذیه", fields["توضیح تغذیه"], true));
  for (const id of emrInactive) mode(id, "این بخش در دمو فعال نیست و ساختار تفصیلی آن در تصاویر مرجع نبود. اسناد، پرینت و فرم‌های واقعی اینجا بارگذاری نمی‌شوند.");

  form.append(el("p", "فقط اطلاعات ساختگی وارد کنید؛ اطلاعات پزشکی واقعی در این دمو ثبت نمی‌شود.", "data-message"), tablist, ...order.map(id => panels.get(id)));
  const footer = el("div", undefined, "bt-actions"), save = el("button", "ثبت و ویرایش تاریخچهٔ پزشکی", "refresh-button");
  save.type = "submit"; footer.append(save, action("بازگشت به فهرست", () => { selectedCaseId = null; contextJourneyId = null; renderCases(); renderContextBars(); }, "text-button")); form.append(footer);
  form.addEventListener("submit", event => {
    event.preventDefault();
    try {
      demo.saveRecord(c.id,
        Object.fromEntries(["دیابت", "چربی خون", "حساسیت", "سابقه جراحی", "بیماری خاص", "داروهای مصرفی", "هدف مراجعه"].map(name => [name, fields[name].value])),
        Object.fromEntries(["بیماری قلبی", "سابقه بستری", "توضیح تغذیه", "شرح سابقه جراحی", "شرح بیماری خاص", "قد", "وزن"].map(name => [name, fields[name].value])));
      renderAll(); message("demo-case-status", "تاریخچهٔ پزشکی نمونه در پروندهٔ مشترک ثبت شد.");
    } catch (error) { message("demo-case-status", error.message, true); }
  });
  root.append(form); choose(order.includes(emrTab) ? emrTab : "surgeries");
  return root;
}
const caseRange = { preset: "all", from: "", to: "" };
function renderCases() {
  const provisional=byId("demo-provisional-visitors");provisional.replaceChildren();
  for(const v of demo.state.visitors.filter(v=>!v.caseId && !["cancelled","no_show"].includes(v.status))){const a=demo.state.appointments.find(a=>a.id===v.appointmentId);if(!a)continue;const card=el("article",undefined,"panel demo-record");card.append(el("h4",person(v.personId)),el("p",`${demo.services[v.service]} · ${a.provider} · ${dateLabel(a.date,a.time)} · پروندهٔ اولیه؛ در انتظار حضور`),action("روز کلینیک",()=>{byId("demo-clinic-day").value=a.date;renderClinicDay();navigateToView("appointments");},"text-button"));provisional.append(card);}
  if(!provisional.children.length)provisional.append(el("p","مراجعهٔ اولیهٔ منتظر حضور وجود ندارد.","data-message"));
  // List first: date of last visit, service and current stage. A click opens one full record.
  const filter = byId("demo-case-filter").value, stageFilter = byId("demo-case-stage").value;
  byId("demo-case-range").replaceChildren(dateRangeControl(caseRange, renderCases, "تاریخ آخرین مراجعه"));
  const lastVisit = c => c.appointmentIds.map(id => demo.state.appointments.find(a => a.id === id)?.date).filter(Boolean).sort().at(-1) || "";
  const cases = demo.state.cases.filter(c => (filter === "all" || c.service === filter) && (stageFilter === "all" || (stageFilter === "uni-missing" ? caseOperated(c) && c.service === "surgery" && !c.uniRegistered : stageForCase(c.id) === stageFilter)) && (!caseRange.from && !caseRange.to || inRange(lastVisit(c), caseRange)));
  const stages = [...new Set(demo.state.cases.map(c => stageForCase(c.id)))];
  options(byId("demo-case-stage"), [{ id: "all", name: "همهٔ مراحل" }, ...stages.map(n => ({ id: n, name: n })), { id: "uni-missing", name: "عمل‌شده · ثبت‌نشده در دانشگاه ایران" }], stageFilter);
  if (!demo.state.cases.some(c => c.id === selectedCaseId)) selectedCaseId = null;
  const list = byId("demo-case-list"); list.replaceChildren();
  byId("view-patientfiles").classList.toggle("record-open", !!selectedCaseId);
  const table = el("table", undefined, "bt-table"), headRow = el("tr"), body = el("tbody");
  for (const h of ["نام", "خدمت", "مرحلهٔ جاری", "آخرین مراجعه", "مسئول جاری"]) { const th = el("th", h); th.scope = "col"; headRow.append(th); }
  const thead = el("thead"); thead.append(headRow); table.append(thead, body);
  for (const c of cases) {
    const tr = el("tr"); tr.dataset.caseId = c.id; tr.dataset.personId = c.personId;
    const name = el("td"), open = action(person(c.personId), () => { selectedCaseId = c.id; setContext(journeyForCase(c.id)?.id); renderCases(); window.scrollTo({ top: 0 }); }, "row-open"); name.append(open);
    const stage = el("td"); stage.append(el("span", stageForCase(c.id), "tag neutral"));
    tr.append(name, el("td", demo.services[c.service]), stage, el("td", lastVisit(c) ? dayLabel(lastVisit(c)) : "—"), el("td", c.responsible));
    tr.addEventListener("click", event => { if (event.target === tr || event.target.tagName === "TD") open.click(); });
    body.append(tr);
  }
  if (!cases.length) { const tr = el("tr"), td = el("td", demo.state.cases.length ? "پرونده‌ای با این فیلترها نیست؛ بازهٔ تاریخ را «همهٔ تاریخ‌ها» بگذارید." : "پرونده پس از ثبت حضور ساخته می‌شود.", "bt-empty"); td.colSpan = 5; tr.append(td); body.append(tr); }
  const wrap = el("div", undefined, "panel list-table"); wrap.append(table); list.append(wrap);
  const detail = byId("demo-case-detail"); detail.replaceChildren();
  const c = demo.state.cases.find(c => c.id === selectedCaseId);
  if (!c) return;
  detail.append(action("بازگشت به فهرست", () => { selectedCaseId = null; contextJourneyId = null; renderCases(); renderContextBars(); }, "text-button cc-back"));
  detail.append(buildPatientOverview(c));
}

let patientOverviewTab='roadmap';
const patientCases=c=>demo.state.cases.filter(other=>other.personId===c.personId);
function buildPatientOverview(c){
 const root=el('div',undefined,'patient-overview'),tabs=el('div',undefined,'bt-tab-row'),content=el('div');root.append(buildIdentityBlock(c),tabs,content);
 // سوابق مالی فقط برای مالی، مدیر، دکتر و پذیرش.
 const finOk=typeof canView!=='function'||canView('patientaccount');if(!finOk&&patientOverviewTab==='finance')patientOverviewTab='roadmap';
 for(const [key,title] of [['roadmap','نقشهٔ راه و سوابق بیمار'],...(finOk?[['finance','تمام سوابق مالی']]:[]),['ampoule','آمپول و تغذیه'],['comms','پیام و تماس'],['docs','مدارک'],['club','باشگاه و زیبایی']]){const button=action(title,()=>{patientOverviewTab=key;renderCases();},'bt-tab');button.setAttribute('aria-selected',String(patientOverviewTab===key));tabs.append(button);}
 const extra={comms:typeof buildPatientComms==='function'&&buildPatientComms,docs:typeof buildPatientDocs==='function'&&buildPatientDocs,club:typeof buildPatientClub==='function'&&buildPatientClub,ampoule:typeof buildPatientNutrition==='function'&&buildPatientNutrition}[patientOverviewTab];content.append(extra?extra(c):patientOverviewTab==='finance'?buildPatientFinance(c):buildPatientRoadmap(c));return root;
}
// هر بخش پرونده قابل انتخاب است و به صفحهٔ همان بخش (با همین بیمار) می‌رود.
let roadmapCaseId=null;
const roadmapTargets=[[/کال‌سنتر|ورودی/,()=>{const c=demo.state.cases.find(x=>x.id===roadmapCaseId),l=c&&demo.state.leads.filter(x=>x.personId===c.personId).at(-1);if(l)openOperatorLead(l);else navigateToView('saleswork');}],[/نوبت/,()=>navigateToView('appointments')],[/پذیرش/,()=>navigateToView('admitted')],[/نظر پزشکان/,()=>typeof openDoctorCase==='function'&&roadmapCaseId?openDoctorCase(roadmapCaseId,'surgeon'):navigateToView('doctors')],[/آمپول/,()=>navigateToView('ampoulepool')],[/عمل/,()=>roadmapCaseId?openUnifiedRoom(roadmapCaseId):navigateToView('hospital')],[/پشتیبانی/,()=>navigateToView('supportvisits')],[/زیبایی/,()=>navigateToView('beautycalls')]];
function roadmapBlock(root,title,rows,status){
 const section=el('section',undefined,'roadmap-block'),heading=el('header');heading.append(el('h3',title));if(status)heading.append(el('span',status,'tag neutral'));section.append(heading);
 const target=roadmapTargets.find(([re])=>re.test(title));if(target){const go=action('رفتن به بخش',()=>{try{target[1]();}catch{}},'text-button roadmap-go');heading.append(go);section.classList.add('roadmap-link');}
 if(rows.length){const dl=el('dl',undefined,'demo-case-info');for(const [key,value] of rows)if(value!==null&&value!==undefined&&String(value).trim()!==''&&!['ثبت نشده','—'].includes(String(value))){const pair=el('dd',undefined,'pf-pair');pair.append(el('b',key),el('span',String(value)));dl.append(el('dt',key),pair);}section.append(dl);}else section.append(el('p','اطلاعاتی ثبت نشده است.','data-message'));root.append(section);return section;
}
function buildPatientRoadmap(c){roadmapCaseId=c.id;
 const root=el('div',undefined,'patient-roadmap'),cases=patientCases(c),ids=new Set(cases.map(c=>c.id)),leads=demo.state.leads.filter(l=>l.personId===c.personId),appointments=demo.state.appointments.filter(a=>a.personId===c.personId).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time));
 const entry=[];for(const lead of leads){entry.push(['تاریخ ورود',lead.receivedDate?dayLabel(lead.receivedDate):''],['منبع',lead.source],['کال‌سنتر مسئول',lead.owner],['خدمت درخواستی',demo.services[lead.requestedService||lead.service]],['توضیحات ورودی',lead.intakeNote],['شرح مشاوره',lead.consultation?.note],['نتیجه تماس',lead.sheetResult||(demo.hasLeadResult(lead.id)?lead.result:'تماس ثبت نشده')]);}
 if(!leads.length)for(const j of demo.state.journeys.filter(j=>j.personId===c.personId))entry.push(['منبع',j.source],['ثبت‌کنندهٔ اولیه',j.owner]);
 roadmapBlock(root,'۱. ورودی و کال‌سنتر',entry);
 const booking=roadmapBlock(root,'۲. نوبت‌های مراجعه',[]);booking.append(dataTable(['روز','ساعت','بخش','خدمت','پزشک','ثبت‌کننده','وضعیت'],appointments.map(a=>[dayLabel(a.date),faDigits(a.time),a.department,demo.services[a.service],a.provider,a.recordedBy||a.owner,statusLabels[a.status]]),'نوبتی ثبت نشده است.'));booking.querySelector('p')?.remove();
 const clinical=[];for(const rec of demo.state.receptions.filter(r=>ids.has(r.caseId))){clinical.push(['پذیرش',`${timestamp(rec.at)} · ${rec.visit}`],['بیمه پایه',rec.insurance],['بیمه تکمیلی',rec.supplementary]);for(const [key,title] of [['reason','علت مراجعه'],['doctor','پزشک'],['department','بخش'],['service','خدمت'],['height','قد'],['weight','وزن'],['surgeryGoal','هدف مراجعه']])clinical.push([title,rec.profile?.[key]]);}
 for(const cc of cases){for(const [key,value] of Object.entries(cc.medical||{}))clinical.push([key,value]);for(const [key,value] of Object.entries(cc.emr||{}))if(key!=='identity')clinical.push([key,value]);}
 roadmapBlock(root,'۳. پذیرش و اطلاعات بالینی',clinical);
 const opinions=[];for(const cc of cases)for(const [key,values] of Object.entries(cc.doctor||{}))for(const [field,value] of Object.entries(values))opinions.push([key==='heart'?'قلب · '+(field==='at'?'زمان ثبت':field):key==='nutrition'?'تغذیه · '+(field==='at'?'زمان ثبت':field):'جراح · '+(field==='at'?'زمان ثبت':field),field==='at'?timestamp(value):value]);
 roadmapBlock(root,'۴. نظر پزشکان',opinions);
 const doses=cases.flatMap(cc=>cc.doses||[]);if(cases.some(cc=>cc.service==='ampoule')||doses.length){const doseSection=roadmapBlock(root,'۵. درمان آمپول',[],doses.length?`${faDigits(doses.length)} تزریق ثبت‌شده`:undefined);doseSection.append(dataTable(['تاریخ','نام دارو','دوز','واحد','ثبت‌کننده','یادداشت'],doses.map(d=>[dayLabel(d.date),d.medicine,faDigits(d.dose),d.unit,d.provider,d.note]),'تزریقی در پنل ثبت نشده است.'));doseSection.querySelector('p')?.remove();}

 if(cases.some(cc=>cc.service==='surgery')){const surgeryRows=[];for(const s of demo.state.surgeries.filter(s=>ids.has(s.caseId))){surgeryRows.push(['نوع عمل',s.type],['بیمارستان',s.location],['روز رزرو',dayLabel(s.date)],['وضعیت',s.status==='completed'?'انجام‌شده':s.status==='cancelled'?'لغوشده':'رزرو؛ انجام تأیید نشده'],['تاریخ انجام',s.actualDate?dayLabel(s.actualDate):''],['کادر عمل',s.doctorRecord?.team],['اقلام مصرفی',s.doctorRecord?.equipment],['پشتیبان تعیین‌شده',s.supportOwner]);}
 for(const cc of cases)if(cc.importedReportedStatus)surgeryRows.push(['وضعیت گزارش‌شده در منبع',cc.importedReportedStatus]);roadmapBlock(root,'۶. رزرو و انجام عمل',surgeryRows);}
 const followups=demo.state.followups.filter(f=>ids.has(f.caseId)).sort((a,b)=>a.dueDate.localeCompare(b.dueDate)),support=roadmapBlock(root,'۷. پشتیبانی و ویزیت‌های پس از عمل',[]);
 for(const f of followups){const stage=el('article',undefined,`postop-milestone ${f.status==='done'?'done':'pending'}`);stage.append(el("h4",f.label),el("p",`${typeof r6Window==="function"&&f.status!=="done"?r6Window(f.dueDate):dayLabel(f.dueDate)} · ${f.owner} · ${f.status==='done'?'انجام شد':'در انتظار انجام'}`));for(const log of demo.state.supportLogs.filter(l=>l.followupId===f.id))stage.append(el('p',`${dayLabel(log.date)} · ${log.category} · ${log.note}${log.nextAction?' · اقدام بعدی: '+log.nextAction:''}`));support.append(stage);}
 const logs=demo.state.supportLogs.filter(log=>ids.has(log.caseId));support.append(dataTable(['تاریخ تماس','پشتیبان','مرحله / موضوع','نتیجه تماس','اقدام بعدی','ارجاع','نتیجه ارجاع'],logs.map(l=>[dayLabel(l.date),l.owner,l.category,l.note,l.nextAction,l.referral,l.referralResult]),'تماسی ثبت نشده است.'));
 for(const cc of cases)for(const template of ['melika','ima']){const place=demo.state.visitPlacements?.[template+':'+cc.id];if(place)support.append(el('p',`ستون پیگیری ${template==='melika'?'ملیکا':'ایما'}: ${demo.visitBoardColumns[template][place.column]}`));}
 if(followups.length||logs.length)support.querySelector('p')?.remove();
 if(!followups.length&&cases.some(cc=>cc.service==='surgery')){const pending=el('details');pending.append(el('summary','نقشهٔ مراحل ویزیت؛ زمان و نتیجه هنوز ثبت نشده'));for(const label of ['تماس ۷۲ ساعته','ویزیت دو هفته','ویزیت یک‌ونیم ماه','ویزیت سه ماه','هپی‌کال چهار ماه','ویزیت شش ماه','ویزیت نه ماه','ویزیت یک‌سال'])pending.append(el('p',label+' · وضعیت ثبت نشده'));support.append(pending);}
 const cosmetic=cases.filter(cc=>cc.service==='beauty'),referrals=demo.state.referrals.filter(r=>r.personId===c.personId&&r.to==='beauty');if(cosmetic.length||referrals.length)roadmapBlock(root,'زیبایی و ارجاع‌های مرتبط',[...cosmetic.map(cc=>['وضعیت خدمت',cc.stage]),...referrals.flatMap(r=>[['مبدأ ارجاع',r.from],['توضیح',r.note],['نتیجه',r.result||'در انتظار رسیدگی']])]);

 const refs=new Set([...cases.flatMap(cc=>cc.sourceRefs||[]),...leads.flatMap(l=>l.sourceRefs||[])]),records=(demo.state.sourceRecords||[]).filter(r=>refs.has(r.id));
 if(records.length){const detail=el('details',undefined,'auto-fields');detail.append(el('summary','اطلاعات واردشده از منابع'));for(const r of records)detail.append(el('h4',`${r.file} · ${r.tab}`),dataTable(['فیلد','مقدار منبع'],r.fields.map(f=>[f.header,f.value]),'مقداری ثبت نشده است.'));root.append(detail);}
 return root;
}
function buildPatientFinance(c){
 const root=el('div',undefined,'patient-finance-history'),ids=new Set(patientCases(c).map(cc=>cc.id));root.append(el('h3','سوابق پذیرش'));
 for(const cc of patientCases(c))if(cc.room?.['قیمت'])root.append(dataTable(['مبلغ توافق جراحی (ریال)','نوع عمل','بیمارستان'],[[faNumber(cc.room['قیمت']),cc.room['نوع عمل'],cc.room['بیمارستان']]],''));
 for(const r of demo.state.receptions.filter(r=>ids.has(r.caseId)&&r.invoice)){const i=r.invoice;root.append(el('h4',timestamp(r.at)),dataTable(['عنوان','مبلغ / مقدار'],Object.entries(i).map(([k,v])=>[({amount:'مبلغ صورتحساب',centerDiscount:'تخفیف مرکز',doctorDiscount:'تخفیف پزشک',festivalDiscount:'تخفیف جشنواره',cash:'نقدی',card:'کارتخوان',deposit:'ودیعه',installment:'اقساط',counterpartyPayment:'واریز به طرف حساب',remaining:'مانده بدهی',paid:'پرداخت‌شده',payable:'قابل پرداخت',cashDesk:'صندوق',terminal:'کارتخوان',counterparty:'طرف حساب',cardRef:'شماره پیگیری',note:'توضیح',referrerPoints:'امتیاز معرف'})[k]||k,typeof v==='number'?faNumber(v):v]),'صورت‌حسابی ثبت نشده است.'));}
 for(const s of demo.state.surgeries.filter(s=>ids.has(s.caseId)&&s.finance)){const f=s.finance;root.append(el('h3',`مالی عمل ${dayLabel(s.date)} · ${s.type} · ${s.location}`),el('p',`ثبت‌کننده: ${f.recordedBy} · ${timestamp(f.at)}`));
  root.append(dataTable(['پرداخت تجهیزات (ریال)','حساب تجهیزات','طرف حساب','توضیحات','مالیات','مبلغ مالیات','چک','شماره چک','سررسید','بانک چک'],f.equipmentPayments.map(r=>[faNumber(r.amount),r.account,r.counterparty,r.note,r.tax?'دارد':'ندارد',faNumber(r.taxAmount),r.check?'دارد':'ندارد',r.checkNumber,r.checkDate?dayLabel(r.checkDate):'',r.checkBank]),'هزینه تجهیزات ندارد.'),dataTable(['هزینه اتاق عمل (ریال)','نحوه تسویه','طرف حساب','توضیح','چک','شماره چک','سررسید','بانک چک'],f.roomPayments.map(r=>[faNumber(r.amount),r.settlement,r.counterparty,r.note,r.check?'دارد':'ندارد',r.checkNumber,r.checkDate?dayLabel(r.checkDate):'',r.checkBank]),'هزینه اتاق عمل ندارد.'));
  root.append(dataTable(['بدهی بیمارستان','طرف حساب','بانک','مالیات بیمارستان','سهم شرکت','جمع پرداخت طرف حساب','توضیح'],[[faNumber(f.hospitalDebt),f.counterparty,typeof accountText==='function'?accountText(f.bank):f.bank,faNumber(f.hospitalTax),faNumber(f.companyShare),faNumber(f.totals.paidToCounterparties),f.note]],''),dataTable(['چک دریافتی (ریال)','شماره','بانک','سررسید'],f.cheques.map(r=>[faNumber(r.amount),r.number,r.bank,dayLabel(r.dueDate)]),'چکی دریافت نشده است.'),dataTable(['دریافت بانکی (ریال)','بانک','پیگیری','تاریخ'],f.receipts.map(r=>[faNumber(r.amount),typeof accountText==='function'?accountText(r.bank):r.bank,r.reference,dayLabel(r.date)]),'دریافت بانکی ثبت نشده است.'));
  if(s.financeHistory?.length){const history=el('details',undefined,'auto-fields');history.append(el('summary','نسخه‌های قبلی ثبت مالی'));for(const old of s.financeHistory)history.append(el('h4',`${timestamp(old.at)} · ${old.recordedBy}`),dataTable(['تجهیزات','اتاق عمل','چک دریافتی','دریافت بانکی','بدهی بیمارستان','مالیات بیمارستان','سهم شرکت'],[[faNumber(old.totals.equipment),faNumber(old.totals.room),faNumber(old.totals.cheques),faNumber(old.totals.bank),faNumber(old.hospitalDebt),faNumber(old.hospitalTax),faNumber(old.companyShare)]],''));root.append(history);}

 }
 for(const f of (demo.state.surgeryFinance||[]).filter(f=>ids.has(f.caseId))){const money=v=>v===null||v===undefined?'ثبت نشده':faNumber(v);
  root.append(el('h3',`واریزی‌های عمل · ${f.type||'نوع عمل ثبت نشده'} · ${f.hospital||'بیمارستان ثبت نشده'}`),el('p',`منبع: شیت «${f.source}» · وضعیت ثبت: ${f.status||'ثبت نشده'} · کنترل جمع: ${f.control}${f.linkStatus==='name_similar'||f.linkStatus==='name_only'||f.linkStatus==='phone_conflict_review'?' · اتصال به پرونده با نام؛ بررسی شود':''}`,'patient-finance-source'));
  const rows=f.payments.map(x=>[x.kind,x.date?dayLabel(x.date):'ثبت نشده',x.account||'ثبت نشده',money(x.amount),x.missing.length?'کمبود: '+x.missing.join('، '):'']);
  rows.push(['جمع ردیف‌ها','','',faNumber(f.sum),f.total===null?'':f.control==='تطبیق'?'برابر با جمع منبع':`جمع منبع: ${faNumber(f.total)}`]);
  root.append(dataTable(['نوع واریزی','تاریخ','حساب / طرف حساب','مبلغ (ریال)','کنترل'],rows,'واریزی ثبت نشده است.'));
  if(f.chequeTotal!==null||f.note)root.append(dataTable(['جمع چک بیمار (ریال)','توضیحات'],[[money(f.chequeTotal),f.note||'']],''));}
 const refs=new Set([...patientCases(c).flatMap(cc=>cc.sourceRefs||[]),...demo.state.leads.filter(l=>l.personId===c.personId).flatMap(l=>l.sourceRefs||[])]),source=[];for(const r of demo.state.sourceRecords||[])if(refs.has(r.id)&&r.stage!=='surgeryfinance')for(const f of r.fields)if(/مبلغ|هزینه|قیمت|مالیات|چک|بدهی|قسط|پرداخت|تسویه|دریافت|بانک|ودیعه|تخفیف|وام|مالی/.test(f.header)&&!/حقوق|دستمزد|پاداش|پورسانت/.test(f.header))source.push([r.tab,f.header,f.value]);
 if(source.length)root.append(el('h3','اطلاعات مالی واردشده؛ جدا از ثبت‌های جدید'),dataTable(['منبع','عنوان','مقدار گزارش‌شده'],source,'اطلاعاتی نیست.'));
 if(typeof buildPanelFinance==='function')root.append(buildPanelFinance(c.personId));
 if(!root.querySelector('table'))root.append(el('p','سند مالی برای این بیمار ثبت نشده است.','data-message'));return root;
}
