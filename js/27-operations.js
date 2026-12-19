"use strict";
// پذیرش‌های ثبت‌شده، برنامهٔ عمل و بیمارستان، ماه قوتی، مرحلهٔ دکتر.

function refreshReceptionChoices() {
  const admitted = new Set(demo.state.receptions.map(r => r.appointmentId));
  const available = demo.state.appointments.filter(a => a.status === "arrived" && !admitted.has(a.id));
  const selectedAppointment = byId("demo-reception-appointment").value;
  options(byId("demo-reception-appointment"), available.map(a => ({ id: a.id, name: `${person(a.personId)} · ${appointmentServiceLabel(a)} · ${appointmentWhen(a)}` })), selectedAppointment);
  if (!available.length) options(byId("demo-reception-appointment"), [{ id: "", name: "ابتدا حضور یک نوبت را ثبت کنید" }]);
  byId("demo-reception-save").disabled = !available.length;
  receptionDefaults();
}
function receptionDocuments(r, appointment) {
  const box = el("details", undefined, "bt-section");
  box.append(el("summary", "مدارک و چاپ پذیرش"));
  box.addEventListener("toggle", () => {
    if (!box.open || box.children.length > 1) return;
    const title = textInput("برگهٔ پذیرش کلینیک", 100), note = el("textarea");
    note.rows = 4; note.maxLength = 1500;
    const paper = el("select");
    options(paper, [{id:"A4",name:"برگهٔ پذیرش · A4"},{id:"A5",name:"برگهٔ بیمه · A5"}], "A4");
    const extra = el("div", undefined, "minutes-rows");
    const addField = action("افزودن فیلد چاپی", () => {
      const line = el("div", undefined, "checklist-add");
      const key = textInput("", 80), value = textInput("", 250);
      key.placeholder = "عنوان فیلد"; value.placeholder = "مقدار";
      key.setAttribute("aria-label", "عنوان فیلد چاپی"); value.setAttribute("aria-label", "مقدار فیلد چاپی");
      line.append(key, value, action("حذف", () => line.remove(), "text-button"));
      extra.append(line); key.focus();
    }, "text-button");
    box.append(personDocsBox(appointment.personId), labelled("اندازه و نوع برگه", paper), labelled("عنوان برگه", title), labelled("توضیحات روی برگه", note, true), extra, addField,
      action("چاپ برگهٔ پذیرش", () => {
        const p = demo.people.find(x => x.id === appointment.personId);
        const sheet = el("section", undefined, "reception-print-sheet"), list = el("dl");
        const logo = el("img"); logo.src = "/clinic-logo.png"; logo.alt = "کلینیک دکتر ایرانمنش"; logo.className = "clinic-brand-logo";
        const rows = [["نام بیمار",p?.name],["موبایل",p?.phone],["تاریخ پذیرش",dayLabel(admissionIso(r))],
          ["خدمت",r.profile?.service || appointmentServiceLabel(appointment)],["پزشک",r.profile?.doctor || appointment.provider],
          ["بیمهٔ پایه",r.insurance],["بیمهٔ تکمیلی",r.supplementary],["توضیحات",note.value.trim()]];
        for (const row of extra.children) {
          const [key,value] = row.querySelectorAll("input");
          if (key.value.trim()) rows.push([key.value.trim(), value.value.trim() || "—"]);
        }
        for (const [label,value] of rows) if (value) list.append(el("dt",label),el("dd",value));
        sheet.append(logo, el("h1",title.value.trim() || "برگهٔ پذیرش کلینیک"), list);
        const a5 = paper.value === "A5";
        document.body.append(sheet);
        document.body.classList.add("reception-printing");
        document.body.classList.toggle("reception-print-a5", a5);
        try { window.print(); } finally { document.body.classList.remove("reception-printing", "reception-print-a5"); sheet.remove(); }
      }));
  });
  return box;
}
function renderOperations() {
  refreshReceptionChoices();
  const receptions = byId("demo-receptions"); receptions.replaceChildren();
  if (!demo.state.receptions.length) receptions.append(el("p", "پذیرشی ثبت نشده؛ از فهرست نوبت‌ها حضور مراجع را ثبت و این فرم را تکمیل کنید.", "panel demo-empty"));
  const appointments = new Map(demo.state.appointments.map(a => [a.id, a]));
  for (const r of demo.state.receptions) {
    const a = appointments.get(r.appointmentId);
    if (!a) continue;
    const card = el("article", undefined, "panel demo-record");
    const details = el("details", undefined, "bt-section");
    details.append(el("summary", person(a.personId)), el("p", `${appointmentServiceLabel(a)} · ${r.visit} · ${dateLabel(a.date, a.time)}`), el("p", `منبع: ${a.source} · مسئول فروش: ${a.owner}`), el("p", `بیمهٔ پایه: ${r.insurance} · تکمیلی: ${r.supplementary}`), el("p", `علت مراجعه: ${r.profile.reason || demo.services[a.service]} · پزشک: ${r.profile.doctor || "ثبت نشده"} · برنامه: ${r.profile.session || "ثبت نشده"}`), el("p", `بخش: ${r.profile.department || "ثبت نشده"} · خدمت: ${r.profile.service || "ثبت نشده"}${r.invoice ? ` · مانده صورتحساب نمونه: ${faNumber(r.invoice.remaining)} ریال` : ""}`), action("پروندهٔ الکترونیک", () => openCase(r.caseId), "text-button"));
    details.addEventListener("toggle", () => { if (!details.open || details.dataset.payment || typeof can !== "function" || !(can("fin") || can("fin-reception") || can("finance-p"))) return;
      details.dataset.payment = "1"; const b = fin.data.bills.find(b => b.appointmentId === a.id); if (r.invoice || b) details.append(receptionPaymentDetails(r,b),receptionCorrectionForm(r)); });
    if (a.service === "surgery" && typeof canView === "function" && canView("reception")) { const edit = receptionServiceForm([r], `rsf-${r.id}`); if (edit) details.append(edit); }
    card.append(details, receptionDocuments(r, a)); receptions.append(card);
  }
  const surgicalCases = demo.state.cases.filter(c => c.service === "surgery");
  const selectedCase = byId("demo-hospital-case").value;
  options(byId("demo-hospital-case"), surgicalCases.map(c => ({ id: c.id, name: `${person(c.personId)} · ${stageForCase(c.id)}` })), selectedCase);
  if (!surgicalCases.length) options(byId("demo-hospital-case"), [{ id: "", name: "ابتدا پروندهٔ جراحی تشکیل دهید" }]);
  byId("demo-hospital-save").disabled = !surgicalCases.length;
  renderHospitalContext();
  const surgeryList = byId("demo-surgeries"); surgeryList.replaceChildren();
  if (!demo.state.surgeries.length) surgeryList.append(el("p", "برنامهٔ عمل نمایشی هنوز ثبت نشده است.", "panel demo-empty"));
  for (const s of demo.state.surgeries) {
    const c = demo.state.cases.find(c => c.id === s.caseId);
    const card = el("article", undefined, "panel demo-record");
    card.append(el("h3", person(c.personId)), el("p", `${s.type} · ${s.location} · ${dateLabel(s.date, "").split("،")[0]}`), el("p", `پشتیبان تعیین‌شده: ${s.supportOwner}`), el("span", s.status === "planned" ? "برنامه‌ریزی‌شده؛ انجام تأیید نشده" : s.status === "completed" ? `انجام‌شده · ${s.actualDate}` : "لغوشده", "tag neutral"));
    const controls = el("div", undefined, "demo-actions"); controls.append(action("پروندهٔ مرتبط", () => openCase(c.id), "text-button"));
    if (s.status === "planned") controls.append(action("لغو برنامهٔ عمل", () => askReasonThen({ title: "علت لغو برنامهٔ عمل", body: "نوبت عمل از تقویم برداشته می‌شود؛ وضعیت انجام عمل در پرونده تغییری نمی‌کند.", ok: "لغو برنامهٔ عمل", undo: ["surgeries", "cases"], done: "برنامهٔ عمل لغو شد." }, why => { demo.cancelSurgery(s.id, why); renderAll(); message("demo-hospital-status", "برنامهٔ عمل لغو شد؛ وضعیت انجام عمل در پرونده تغییری نکرد."); }), "text-button"));
    if (s.status === "planned") {
      const button=action("مرحلهٔ دکتر و تکمیل اتاق عمل",()=>{renderDoctor();byId("demo-doctor-surgery").value=s.id;navigateToView("doctor");},"text-button");const jr=journeyForCase(c.id),tl=jr&&demo.timeline(jr.id);button.disabled=tl?.steps[tl.current]?.key!=="doctor";controls.append(button);
    }
    if (s.status === "completed") controls.append(action("پیگیری‌های پشتیبانی", () => openSupportCase(c.id), "text-button"));
    card.append(controls); surgeryList.append(card);
  }
  renderClinicDay();renderSurgeryMonth();
}
// Clinic day: pick a day, see its appointments. «حضور» goes straight to the reception form, «عدم حضور» to the
// call center's no-show list, «کنسلی» needs a reason. No separate «complete reception» button.
function renderClinicDay(){
  const day=byId("demo-clinic-day").value || todayISO;byId("clinicday-filters").replaceChildren(dayControl("روز",day,next=>{byId("demo-clinic-day").value=next;renderClinicDay();}),action("رزرو مستقیم توسط پذیرش",()=>{resetForm();bookingContext("reception", session.user?.name || staffName(internal.me));navigateToView("appointments");},"text-button"));
  const root=byId("demo-clinic-day-list");root.replaceChildren();
  for(const a of demo.state.appointments.filter(a=>a.date===day).sort((a,b)=>a.time.localeCompare(b.time))){
    const card=el("article",undefined,"panel clinic-time-card"),row=el("div",undefined,"demo-actions clinic-row"),received=demo.state.receptions.some(r=>r.appointmentId===a.id);card.dataset.group=({obesity:"surgery",therapeutic:"therapeutic",ampoule:"ampoule",postop:"postop",supportvisit:"postop",beauty:"beauty",nutrition:"nutrition"})[appointmentCategory(a)]||"other";card.dataset.appointmentId=a.id;card.dataset.personId=a.personId;
    card.append(el("h3",`${faDigits(a.time)} · ${person(a.personId)}`));row.append(el("span",`${person(a.personId)} · ${faDigits(a.time)} · ${a.provider}`),el("span",received?"پذیرش شد":statusLabels[a.status],"tag neutral"));
    card.append(el("p",`${appointmentServiceLabel(a)} · ${demo.appointmentCategories[appointmentCategory(a)]}${a.groupId?" · گروهی":" · فردی"} · ثبت‌کننده: ${a.recordedBy || a.owner}`));
    if(a.status==="booked"){
      row.append(action("حضور",()=>{try{demo.setStatus(a.id,"arrived");renderAll();byId("demo-reception-appointment").value=a.id;receptionDefaults(true);setContext(a.journeyId);navigateToView("reception");}catch(e){message("clinicday-status",e.message,true);}},"text-button"),action("عدم حضور",async()=>{const why=await askExitReason({title:"علت عدم حضور",ok:"ثبت عدم حضور"});if(!why)return;demo.setStatus(a.id,"no_show",why);renderAll();message("clinicday-status","در صف عدم حضور کال سنتر قرار گرفت.");},"text-button"));
      row.append(action("کنسلی",async()=>{const why=await askExitReason({title:"علت کنسلی نوبت",body:"نوبت از برنامهٔ روز برداشته می‌شود.",ok:"ثبت کنسلی"});if(!why)return;try{demo.setStatus(a.id,"cancelled",why);renderAll();}catch(e){message("clinicday-status",e.message,true);}},"text-button"));
    }else if(a.status==="arrived"&&!received)row.append(action("تکمیل پذیرش",()=>{byId("demo-reception-appointment").value=a.id;receptionDefaults(true);setContext(a.journeyId);navigateToView("reception");},"text-button"));
    else if(received)row.append(action("پذیرش‌شده‌های امروز",()=>{admittedState.day=admissionIso(demo.state.receptions.find(r=>r.appointmentId===a.id));renderAdmitted();navigateToView("admitted");},"text-button"));
    card.append(row);root.append(card);
  }
  // دسته‌بندی روز مطب: ویزیت جراحی، بعد عمل، آمپول، درمانی و سایر
  const cards=[...root.children];if(cards.length){root.replaceChildren();for(const [g,t] of [["surgery","ویزیت جراحی"],["postop","ویزیت بعد عمل"],["ampoule","آمپول"],["beauty","زیبایی"],["nutrition","تغذیه"],["therapeutic","درمانی"],["other","سایر"]]){const mine=cards.filter(c=>c.dataset.group===g);if(!mine.length)continue;const sec=el("section",undefined,`clinic-group clinic-group-${g}`);sec.append(el("h3",`${t} (${faDigits(mine.length)})`,"clinic-group-title"),...mine);root.append(sec);}}
  if(!root.children.length)root.append(el("p","برای این روز نوبتی ثبت نشده است.","panel demo-empty"));
}
function renderSurgeryMonth() {
  const monthKey=date=>{const p=new Intl.DateTimeFormat("en-US-u-ca-persian",{year:"numeric",month:"2-digit",timeZone:"Asia/Tehran"}).formatToParts(new Date(`${date}T12:00:00Z`));return `${p.find(i=>i.type==="year").value}-${p.find(i=>i.type==="month").value}`;};
  const keys=[...new Set(demo.state.surgeries.map(s=>monthKey(s.date)))].sort();const old=byId("demo-surgery-month").value;options(byId("demo-surgery-month"),[{id:"all",name:"همهٔ ماه‌های شمسی"},...keys.map(k=>({id:k,name:k}))],keys.includes(old)?old:"all");
  const root=byId("demo-surgery-monthly");root.replaceChildren();
  for(const s of demo.state.surgeries.filter(s=>byId("demo-surgery-month").value==="all" || monthKey(s.date)===byId("demo-surgery-month").value)){const c=demo.state.cases.find(c=>c.id===s.caseId);const card=el("article",undefined,"panel demo-record");card.append(el("h4",person(c.personId)),el("p",`${monthKey(s.date)} · ${s.date} · ${s.type} · ${s.location} · ${s.status==="completed"?"انجام‌شده":s.status==="cancelled"?"لغوشده":"رزرو"} · پشتیبان تعیین‌شده توسط قوتی: ${s.supportOwner}`));root.append(card);}
  if(!root.children.length)root.append(el("p","برنامه‌ای در این ماه نیست.","data-message"));
}
function doctorSelection() {
  const s=demo.state.surgeries.find(s=>s.id===byId("demo-doctor-surgery").value);
  const row=s && demo.operationQueue(byId("demo-doctor-day").value || todayISO,byId("demo-doctor-scope").value).find(r=>r.surgeryId===s.id);
  byId("demo-doctor-save").disabled=!row?.ready;
  for(const input of byId("demo-doctor-members").querySelectorAll("input"))input.checked=s?.doctorRecord?.members?.includes(input.value) || false;
  for(const input of byId("demo-doctor-items").querySelectorAll("input"))input.value=s?.doctorRecord?.items?.find(i=>i.name===input.dataset.item)?.quantity || 0;
  byId("demo-doctor-no-items").checked=s?.doctorRecord?.noEquipment || false;
  for(const input of byId("demo-doctor-items").querySelectorAll("input"))input.disabled=byId("demo-doctor-no-items").checked;
  byId("demo-doctor-selected").textContent=s?`${person(row?.personId || demo.state.cases.find(c=>c.id===s.caseId).personId)} · ${s.date} · ${s.type} · ${s.location} · پشتیبان: ${s.supportOwner}${row?.ready?"":` · ${row?.reason || "در فهرست این روز نیست"}`}`:"در این فهرست برنامهٔ عملی نیست.";
  if(s) setContext(journeyForCase(s.caseId)?.id);
}
function renderDoctor() {
  // روز جراحی (۱۴۰۵/۰۹/۲۶): فقط «روز انتخاب‌شده از تقویم»؛ نمای فهرست حذف شد.
  byId("demo-doctor-scope").value="day";if(!byId("demo-doctor-day").value)byId("demo-doctor-day").value=todayISO;
  const queue=demo.operationQueue(byId("demo-doctor-day").value || todayISO,byId("demo-doctor-scope").value),old=byId("demo-doctor-surgery").value;
  options(byId("demo-doctor-surgery"),queue.length?queue.map(r=>({id:r.surgeryId,name:`${person(r.personId)} · ${r.date}${r.ready?"":" · در انتظار تکمیل مراحل قبل"}`})):[{id:"",name:"برنامهٔ عملی در این فهرست نیست"}],old);
  const root=byId("demo-doctor-records");root.replaceChildren();
  for(const row of queue){
    const s=demo.state.surgeries.find(s=>s.id===row.surgeryId),c=demo.state.cases.find(c=>c.id===s.caseId),card=el("article",undefined,"panel demo-record");card.dataset.surgeryId=s.id;card.dataset.personId=c.personId;
    const pickCard=()=>{byId("demo-doctor-surgery").value=s.id;doctorSelection();for(const x of root.querySelectorAll(".demo-record"))x.classList.toggle("is-picked",x===card);byId("demo-doctor-form").scrollIntoView({block:"nearest",behavior:"smooth"});};
    const chips=el("div",undefined,"surgery-steps");for(const [ok,t] of [[!!s.finance,"مالی"],[!!s.doctorRecord,"کادر و اقلام"]])chips.append(el("span",`${t}: ${ok?"ثبت شد":"مانده"}`,`tag ${ok?"success":"cc-tag-new"}`));
    card.append(action(person(c.personId),pickCard,"text-button"),el("p",`${s.type} · ${s.location} · پشتیبان: ${s.supportOwner}`),chips,el("span",row.ready?(s.doctorRecord?"آمادهٔ تأیید انجام عمل":"آمادهٔ ثبت کادر و اقلام"):row.reason,`tag ${row.ready?"neutral":"cc-tag-due"}`));
    if (!row.ready && row.reason === "مالی عمل ثبت نشده" && canView("patientfinance")) card.append(action("بازکردن مالی عمل", () => openPatientFinance(s.id), "text-button"));
    if (!row.ready && row.reason === "پذیرش تأیید نشده" && canView("hospital")) card.append(action("بازکردن اتاق قوتی", () => openUnifiedRoom(c.id), "text-button"));
    if(s.doctorRecord)card.append(el("p",`${s.doctorRecord.team} · ${s.doctorRecord.equipment} · تعداد ${s.doctorRecord.quantity}`));
    if(row.ready && s.doctorRecord){const form=el("form",undefined,"demo-form"),label=el("label","تاریخ انجام عمل"),date=el("input");date.inputMode="numeric";date.required=true;date.value=jalaliText(s.date<=todayISO?s.date:todayISO);label.append(date);const submit=el("button","تأیید انجام عمل و تحویل به پشتیبان قوتی","refresh-button");submit.type="submit";form.append(label,submit);form.addEventListener("submit",e=>{e.preventDefault();try{demo.completeSurgery(s.id,parseSheetDate(date.value));renderAll();/* صفحه همین‌جا می‌ماند (مدیر، ۱۴۰۵/۰۹/۲۹)؛ بیمار در صف پشتیبان است */message("demo-doctor-status",`انجام عمل ${person(c.personId)} تأیید شد؛ پرونده به پشتیبان (${s.supportOwner}) تحویل شد.`);}catch(error){message("demo-doctor-status",error.message,true);}});card.append(form);}
    root.append(card);
  }
  for(const s of demo.state.surgeries.filter(s=>s.status==="completed"&&s.date===byId("demo-doctor-day").value)){const c=demo.state.cases.find(c=>c.id===s.caseId),card=el("article",undefined,"panel demo-record surgery-done");card.append(el("h3",person(c.personId)),el("p",`عمل انجام شد · ${s.type} · ${s.location} · پشتیبان: ${s.supportOwner}`),action("پروندهٔ پشتیبان",()=>openSupportCase(c.id),"text-button"));root.append(card);}
  if (typeof canView === "function" && canView("hospital")) root.prepend(action("افزودن بیمار یا رزرو عمل", () => { roomCaseId=null; navigateToView("hospital"); renderUnifiedRoom(); }, "text-button"));
  if(!queue.length)root.append(el("p","عمل سررسیدشده‌ای در این فهرست نیست. برای برنامه‌های آینده، نمای همه را انتخاب کنید.","panel demo-empty"));
  byId("demo-doctor-save").disabled=!queue.find(r=>r.surgeryId===byId("demo-doctor-surgery").value)?.ready;
}
function renderHospitalContext() {
  const c = demo.state.cases.find(c => c.id === byId("demo-hospital-case").value);
  byId("demo-hospital-save").disabled=!c;
  if (!c) { byId("demo-hospital-case-context").textContent = ""; return; }
  const a = demo.state.appointments.find(a => a.id === c.appointmentIds[0]);
  const r = demo.state.receptions.find(r => r.caseId === c.id);
  const con = c.consultation || {}; const bmi = Number(con.height) > 0 && Number(con.weight) > 0 ? (Number(con.weight) / ((Number(con.height) / 100) ** 2)).toFixed(1) : "ثبت نشده";
  byId("demo-hospital-case-context").textContent = `اطلاعات مشترک پرونده: مراجعه ${a?.date || "—"}؛ BMI نمونه ${bmi}؛ بیمهٔ پایه ${r?.insurance || con.insurance || "ثبت نشده"}؛ مسئول فروش ${c.owner}. نام فیلدها از فرم جراحی و شیت قوتی آمده‌اند؛ داده‌ها ساختگی‌اند.`;
}

let surgeryCalendarMonth=null;
function renderSurgeryCalendar(){
  const root=byId("surgery-calendar");if(!root)return;root.replaceChildren();surgeryCalendarMonth ||= jalaliMonthStart(byId("demo-doctor-day").value || todayISO);
  const days=jalaliMonthDays(surgeryCalendarMonth),head=el("div",undefined,"calendar-head"),grid=el("div",undefined,"calendar-grid");
  head.append(action("ماه قبل",()=>{surgeryCalendarMonth=jalaliMonthStart(addDays(surgeryCalendarMonth,-1));renderSurgeryCalendar();},"text-button"),el("strong",`جراحی‌های ${jalaliMonthName(surgeryCalendarMonth)}`),action("ماه بعد",()=>{surgeryCalendarMonth=addDays(days.at(-1),1);renderSurgeryCalendar();},"text-button"));
  for(const w of ["ش","ی","د","س","چ","پ","ج"])grid.append(el("span",w,"calendar-weekday"));for(let n=0;n<persianWeekday(surgeryCalendarMonth);n++)grid.append(el("span","","calendar-blank"));
  // رزرو عمل بدون مالی هم در تقویم دیده می‌شود (با برچسب «بدون مالی») تا بیمار از فهرست جا نیفتد.
  for(const day of days){const surgeries=demo.state.surgeries.filter(s=>s.date===day&&s.status!=="cancelled"),button=action("",()=>{byId("demo-doctor-day").value=day;byId("demo-doctor-scope").value="day";renderDoctor();doctorSelection();renderSurgeryCalendar();},`calendar-day${demo.state.surgeryDays.includes(day)?" operating-day":""}${surgeries.length?" filled":""}${day===byId("demo-doctor-day").value?" selected":""}`);button.dataset.day=day;
    button.append(el("strong",faDigits(Number(sheetDate(day).slice(8))),"calendar-num"));if(surgeries.length){const names=surgeries.map(s=>person(demo.state.cases.find(c=>c.id===s.caseId).personId)+(demo.state.financeWorkflow&&!s.finance?" (بدون مالی)":""));button.append(el("small",`${faDigits(surgeries.length)} بیمار`));button.title=names.join("، ");
      // هر نام قابل کلیک است: همان بیمار در «بیمار انتخاب‌شده» می‌نشیند (اگر عمل انجام‌شده یا بدون مالی است، علتش گفته می‌شود).
      const list=el("span",undefined,"calendar-patients");surgeries.forEach((s,k)=>{const pick=el("span",names[k],"calendar-patient");pick.setAttribute("role","button");pick.tabIndex=0;const go=ev=>{ev.stopPropagation();byId("demo-doctor-day").value=day;byId("demo-doctor-scope").value="day";renderDoctor();const sel=byId("demo-doctor-surgery");if([...sel.options].some(o=>o.value===s.id)){sel.value=s.id;doctorSelection();message("demo-doctor-status",`${names[k]} انتخاب شد.`);}else message("demo-doctor-status",s.status==="completed"?`عمل ${names[k]} قبلاً انجام و تأیید شده است؛ پرونده را از «پرونده‌های بیماران» باز کنید.`:demo.state.financeWorkflow&&!s.finance?`برای ${names[k]} هنوز مالی عمل ثبت نشده؛ اول در «مالی عمل» ثبت کنید.`:`${names[k]} در فهرست این روز نیست.`,true);renderSurgeryCalendar();};pick.addEventListener("click",go);pick.addEventListener("keydown",ev=>{if(ev.key==="Enter")go(ev);});list.append(pick,...(k<surgeries.length-1?[document.createTextNode("، ")]:[]));});button.append(list);}grid.append(button);
  }
  root.append(head,grid);
}

const patientFinanceState={open:null,preset:'all',from:'',to:'',status:'pending'};
function openPatientFinance(id){patientFinanceState.open=id;renderPatientFinance();navigateToView('patientfinance');}
function renderPatientFinance(){
 const root=byId('patient-finance-root');if(!root)return;root.replaceChildren();const chosen=demo.state.surgeries.find(s=>s.id===patientFinanceState.open);
 if(chosen){const c=demo.state.cases.find(c=>c.id===chosen.caseId);const card = el('section',undefined,'panel bt-section'); card.append(el('h3',person(c.personId)),dataTable(['روز عمل','نوع عمل','بیمارستان','پشتیبان','وضعیت مالی'],[[dayLabel(chosen.date),chosen.type,chosen.location,chosen.supportOwner,chosen.finance?'ثبت شده':'در انتظار ثبت']],''));
   root.append(action('بازگشت به فهرست',()=>{patientFinanceState.open=null;renderPatientFinance();},'text-button cc-back'),card,surgeryFinanceForm(chosen));return;}
 const bar=el('div',undefined,'panel list-filters'),status=el('select'),label=el('label','وضعیت مالی');options(status,[{id:'pending',name:'در انتظار ثبت مالی'},{id:'recorded',name:'مالی ثبت‌شده'},{id:'all',name:'همه'}],patientFinanceState.status);label.append(status);status.addEventListener('change',()=>{patientFinanceState.status=status.value;renderPatientFinance();});bar.append(dateRangeControl(patientFinanceState,renderPatientFinance,'روز عمل'),label);root.append(bar);
 const rows=demo.state.surgeries.filter(s=>s.status!=='cancelled'&&inRange(s.date,patientFinanceState)&&(patientFinanceState.status==='all'||(patientFinanceState.status==='recorded'?!!s.finance:!s.finance))).sort((a,b)=>a.date.localeCompare(b.date));
 root.append(dataTable(['بیمار','روز عمل','نوع عمل','بیمارستان','پشتیبان','وضعیت مالی'],rows.map(s=>{const c=demo.state.cases.find(c=>c.id===s.caseId);return [action(person(c.personId),()=>openPatientFinance(s.id),'row-open'),dayLabel(s.date),s.type,s.location,s.supportOwner,s.finance?'ثبت شده':'در انتظار ثبت'];}),'رزرو عملی با این فیلتر وجود ندارد.'));
}
function surgeryFinanceForm(s){
 const c=demo.state.cases.find(c=>c.id===s.caseId),saved=s.finance||{},form=el('form',undefined,'panel bt-form surgery-finance-form'),fields={};
 form.append(dataTable(['تاریخ عمل','نوع عمل','محل عمل','مبلغ توافق ثبت‌شده در قوتی'],[[dayLabel(s.date),s.type,s.location,c.room?.['قیمت']?formatRial(String(c.room['قیمت']))+' ریال':'ثبت نشده']],'اطلاعاتی نیست'),el('p','موارد ستاره‌دار اجباری‌اند؛ اگر هزینه یا بدهی ندارد ۰ بنویسید. مبلغ را می‌توانید مثل ۱۵۰٬۰۰۰٬۰۰۰ یا ۱۵۰ میلیون (ریال) بنویسید. هر ردیف پرداخت: مبلغ و طرف حساب لازم است (تجهیزات: حساب؛ اتاق عمل: نحوهٔ تسویه).','data-message'));
 if(!byId('settlement-options')){const dl=el('datalist');dl.id='settlement-options';for(const o of ['واریز بانکی','چک','نقدی','کارت‌خوان','تهاتر'])dl.append(Object.assign(el('option'),{value:o}));document.body.append(dl);}
 // فهرست کشویی طرف حساب، حساب دریافت‌کننده و بانک (از تعاریف پایهٔ مالی؛ مقدار قبلی هم حفظ می‌شود)
 const IR_BANKS=['ملی','ملت','صادرات','تجارت','سپه','کشاورزی','مسکن','رفاه','پاسارگاد','پارسیان','سامان','بلوبانک','اقتصاد نوین','سینا','شهر','دی','آینده','کارآفرین','ایران‌زمین','خاورمیانه','رسالت','مهر ایران','پست بانک','توسعه تعاون','گردشگری','سرمایه'];
 function choiceList(kind,key){const F=typeof fin==='object'?fin:null;if(!F)return null;const companies=F.parties.filter(p=>(p.type==='company'||p.id==='or-team')&&!p.hidden).map(p=>p.name),banks=F.banks.filter(b=>b.active).map(b=>b.name);
  if(key==='account')return [...F.receivingAccounts().map(a=>a.label),'چک'];
  if(key==='counterparty')return kind==='roomPayments'?[F.parties.find(p=>p.id==='or-team').name,...F.parties.filter(p=>p.hospital&&!p.hidden).map(p=>p.name)]:kind==='hospital'?F.parties.filter(p=>p.hospital&&!p.hidden).map(p=>p.name):companies;
  if(key==='bank')return kind==='cheques'?IR_BANKS:banks;return null;}
 function pickSelect(kind,key,value=''){if(key==='account'&&typeof fin==='object'){const s=el('select'),groups=[['bank:','حساب‌های بانکی'],['exchange:','صرافی‌ها']];s.append(Object.assign(el('option','انتخاب کنید'),{value:''}));const accs=fin.receivingAccounts();for(const [pre,title] of groups){const g=document.createElement('optgroup');g.label=title;for(const a of accs.filter(x=>x.key.startsWith(pre))){const b=a.key.startsWith('bank:')&&fin.banks.find(b=>`bank:${b.id}`===a.key);const o=el('option',b?bankLabel(b):a.label);o.value=a.label;g.append(o);}if(g.children.length)s.append(g);}if(value&&![...s.querySelectorAll('option')].some(o=>o.value===value)){const o=el('option',value);o.value=value;s.append(o);}s.value=value||'';return s;}
  const list=choiceList(kind,key);if(!list)return null;const s=el('select');options(s,[{id:'',name:'انتخاب کنید'},...[...new Set([...(value&&!list.includes(value)?[value]:[]),...list])].map(v=>({id:v,name:v}))],value||'');return s;}
 // «واریز به»: هر واریز فقط یکی از «حساب» (بانک/صرافی/حساب واسط) یا «طرف حساب»؛ «کسر سهم»: بیمارستان ۱۰٪ + شرکت ۶٪ یا فقط شرکت ۶٪ (خودکار)
 function specialSelect(key,data){if(key==='payTo'){const s=el('select');options(s,['حساب','طرف حساب'],data.payTo==='counterparty'||(!data.account&&data.counterparty)?'طرف حساب':'حساب');return s;}
  if(key==='share'){const s=el('select');options(s,shareOpts(),data.share||(data.tax?'h10c6':''));return s;}return null;}
 // درصد سهم بیمارستان و شرکت پیش‌فرض ۱۰ و ۶ است و در فرم قابل ویرایش؛ نام گزینه‌ها و مبلغ ردیف‌ها با آن هم‌گام می‌شود
 const PCT={h:Number(saved.hospitalPct??10),c:Number(saved.companyPct??6)};
 const SHARE={get h10c6(){return {hospital:PCT.h/100,company:PCT.c/100};},get c6(){return {hospital:0,company:PCT.c/100};}};
 const shareOpts=()=>[{id:'',name:'بدون کسر'},{id:'h10c6',name:`بیمارستان ${faDigits(String(PCT.h))}٪ + شرکت ${faDigits(String(PCT.c))}٪`},{id:'c6',name:`فقط شرکت ${faDigits(String(PCT.c))}٪`}];
 function wireRow(tr,kind){const f=k=>tr.querySelector(`[data-key="${k}"]`),pay=f('payTo');
  if(pay){const sync=()=>{const acc=pay.value==='حساب';f('account').closest('td').classList.toggle('pay-off',!acc);f('counterparty').closest('td').classList.toggle('pay-off',acc);if(acc)f('counterparty').value='';else f('account').value='';};pay.addEventListener('change',()=>{sync();update();});sync();}
  if(kind==='equipmentPayments'){const share=f('share'),ta=f('taxAmount');ta.readOnly=true;let tax=tr.querySelector('[data-key="tax"]');if(!tax){tax=el('input');tax.type='checkbox';tax.dataset.key='tax';tax.hidden=true;share.closest('td').append(tax);}
   const calc=()=>{const r=SHARE[share.value];let amt=0;try{amt=Number(num(f('amount')))||0;}catch{}tax.checked=!!r;ta.value=r?formatRial(String(Math.round(amt*(r.hospital+r.company)))):'';};share.addEventListener('change',()=>{calc();update();});f('amount').addEventListener('input',calc);calc();}}
 function amountInput(value=''){const input=moneyField(el('input'));input.value=value===''?'':formatRial(String(value));input.maxLength=40;return input;}
 function scalar(key,label,value='',type='text'){const input=type==='amount'?amountInput(value):(['counterparty','bank'].includes(key)&&pickSelect('hospital',key,value))||el('input');if(type!=='amount'&&input.tagName==='INPUT')input.value=value;if(input.tagName==='INPUT')input.maxLength=type==='amount'?40:300;fields[key]=input;return labelled(label,key==='counterparty'&&input.tagName==='SELECT'?withPartyPlus(input,()=>choiceList('hospital',key).map(n=>[n,n]),'انتخاب کنید'):input);}
 const editors={};
 function paymentTable(kind,title,headers){
  const set=el('fieldset',undefined,'bt-section'),wrap=el('div',undefined,'bt-table-scroll'),table=el('table',undefined,'bt-table finance-editor'),thead=el('thead'),head=el('tr'),body=el('tbody');set.append(el('legend',title));for(const h of [...headers,'حذف'])head.append(el('th',h));thead.append(head);table.append(thead,body);wrap.append(table);set.append(wrap);editors[kind]=body;
  const addRow=(data={})=>{const tr=el('tr'),schema=kind==='equipmentPayments'?[['amount','amount'],['payTo','text'],['account','text'],['counterparty','text'],['note','text'],['share','text'],['taxAmount','amount'],['check','checkbox']]:kind==='roomPayments'?[['amount','amount'],['settlement','text'],['payTo','text'],['account','text'],['counterparty','text'],['note','text'],['check','checkbox']]:kind==='cheques'?[['amount','amount'],['number','text'],['bank','text'],['dueDate','date']]:[['amount','amount'],['bank','text'],['reference','text'],['date','date']];
   for(const [key,type] of schema){const td=el('td'),input=type==='amount'?amountInput(data[key]??''):(['account','counterparty','bank'].includes(key)&&pickSelect(kind,key,data[key]||''))||specialSelect(key,data)||el('input');input.dataset.key=key;input.setAttribute('aria-label',headers[schema.findIndex(([k])=>k===key)]);if(type==='checkbox'){input.type='checkbox';input.checked=data[key]===true;}else if(type==='date'){input.value=data[key]?jalaliText(data[key]):'';input.placeholder='۱۴۰۵/۰۸/۲۶';input.inputMode='numeric';}else if(type!=='amount'&&input.tagName==='INPUT')input.value=data[key]||'';if(key==='settlement')input.setAttribute('list','settlement-options');td.append(key==='counterparty'&&input.tagName==='SELECT'?withPartyPlus(input,()=>choiceList(kind,key).map(n=>[n,n]),'انتخاب کنید'):input);tr.append(td);}
   if(['equipmentPayments','roomPayments'].includes(kind)){const td=el('td'),details=el('details');details.append(el('summary','مشخصات چک'));for(const [key,label] of [['checkNumber','شماره چک'],['checkBank','بانک چک'],['checkDate','سررسید چک']]){const input=el('input');input.dataset.key=key;input.value=key==='checkDate'?(data[key]?jalaliText(data[key]):''):(data[key]||'');details.append(labelled(label,input));}tr.children[tr.children.length-1].append(details);}
   const td=el('td');td.append(action('حذف',()=>{tr.remove();update();},'text-button'));tr.append(td);body.append(tr);tr.addEventListener('input',update);wireRow(tr,kind);
  };
  set.append(action('افزودن ردیف',()=>addRow(),'text-button'));for(const row of saved[kind]||[])addRow(row);if(!saved[kind]?.length&&['equipmentPayments','roomPayments'].includes(kind))addRow();
  if(['equipmentPayments','roomPayments'].includes(kind)){const key=kind==='equipmentPayments'?'noEquipmentPayments':'noRoomPayments',check=el('input');check.type='checkbox';check.checked=saved[key]===true;fields[key]=check;const label=el('label',undefined,'demo-check');label.append(check,el('span',kind==='equipmentPayments'?'این عمل هزینهٔ تجهیزات ندارد (مثلاً تجهیزات را بیمارستان یا بیمه داده)':'این عمل هزینهٔ اتاق عمل ندارد (مثلاً با بیمارستان تهاتر یا رایگان)'));set.append(label);}
  form.append(set);
 }
 paymentTable('equipmentPayments','پرداخت هزینهٔ تجهیزات',['مبلغ (ریال)','واریز به','حساب','طرف حساب','توضیحات','کسر سهم','مبلغ کسر (خودکار)','چک']);
 form.append(el('p','هزینهٔ اتاق عمل (اور) یعنی مبلغ جداگانه بابت اتاق یا تیم اتاق عمل؛ مبلغ تجهیزات و بدهی بیمارستان در همین بخش دوباره ثبت نمی‌شوند.','muted'));
 paymentTable('roomPayments','پرداخت هزینهٔ اتاق عمل (اور)',['مبلغ (ریال)','نحوه تسویه','واریز به','حساب','طرف حساب','توضیحات','چک']);
 const hospital=el('fieldset',undefined,'bt-section'),grid=el('div',undefined,'bt-grid');hospital.append(el('legend','بیمارستان و سهم شرکت'));for(const [key,label,type] of [['hospitalTax','سهم بیمارستان (ریال، خودکار)','amount'],['companyShare','سهم شرکت (ریال، خودکار)','amount']])grid.append(scalar(key,label,saved[key]??'',type));fields.hospitalTax.readOnly=fields.companyShare.readOnly=true;
 for(const [key,label,def,field] of [['hospitalPct','درصد سهم بیمارستان (٪)',10,'h'],['companyPct','درصد سهم شرکت (٪)',6,'c']]){const i=el('input');i.inputMode='decimal';i.maxLength=6;i.value=faDigits(String(saved[key]??def));i.setAttribute('aria-label',label);fields[key]=i;
  i.addEventListener('input',()=>{const n=Number(faToEn(i.value).replace('٫','.'));if(!Number.isFinite(n)||n<0||n>100||i.value.trim()===''){i.setAttribute('aria-invalid','true');return;}i.removeAttribute('aria-invalid');PCT[field]=n;
   for(const sel of editors.equipmentPayments?.querySelectorAll('[data-key="share"]')||[]){const v=sel.value;options(sel,shareOpts(),v);sel.dispatchEvent(new Event('change'));}update();});
  grid.append(labelled(label,i));}
 hospital.append(grid);form.append(hospital);
 paymentTable('cheques','چک‌های دریافتی',['مبلغ (ریال)','شماره چک','بانک','سررسید']);
 if (saved.receipts?.length) { const legacy = el('details', undefined, 'bt-section'); legacy.append(el('summary', 'دریافت‌های بانکی قبلی'), dataTable(['تاریخ','بانک','مبلغ','پیگیری'], saved.receipts.map(r => [dayLabel(r.date), r.bank, rial(r.amount), r.reference]), '')); form.append(legacy); }

 for(const k of ['recordedBy'])fields[k]?.closest('label')?.classList.add('is-required');
 const totals=el('dl',undefined,'demo-case-info finance-totals');if(form.children[1])form.children[1].after(totals);else form.append(totals); // جمع‌ها بالای فرم: مالی عمل با یک نگاه (مورد ۱۳)
 const footer=el('div',undefined,'bt-grid');footer.append(scalar('recordedBy','ثبت‌کنندهٔ مالی',saved.recordedBy||(typeof whoAmI==='function'?whoAmI():'')),scalar('note','توضیحات مالی',saved.note||''));form.append(footer);
 const submit=el('button','ثبت مالی و ارسال به لیست روز عمل','refresh-button');submit.type='submit';const feedback=el('p',undefined,'data-message');feedback.setAttribute('role','status');form.append(submit,feedback);
 const num=input=>parseRial(input.value);
 function collect(kind){if(!editors[kind]) return saved[kind] || []; return Array.from(editors[kind].children).filter(tr=>Array.from(tr.querySelectorAll('[data-key]')).filter(i=>!['payTo','share','tax','taxAmount'].includes(i.dataset.key)).some(i=>i.type==='checkbox'?i.checked:i.value.trim()!=='')).map(tr=>Object.fromEntries(Array.from(tr.querySelectorAll('[data-key]')).map(input=>[input.dataset.key,input.type==='checkbox'?input.checked:input.dataset.key==='taxAmount'?(num(input)||'0'):input.dataset.key==='amount'?num(input):['date','dueDate','checkDate'].includes(input.dataset.key)?(input.value.trim()?parseSheetDate(input.value):''):input.value])));}
 function update(){totals.replaceChildren();{let h=0,co=0;for(const tr of editors.equipmentPayments?.children||[]){const sh=tr.querySelector('[data-key="share"]')?.value,r=SHARE[sh];if(!r)continue;let a=0;try{a=Number(num(tr.querySelector('[data-key="amount"]')))||0;}catch{}h+=Math.round(a*r.hospital);co+=Math.round(a*r.company);}if(fields.hospitalTax){fields.hospitalTax.value=h?formatRial(String(h)):'0';fields.companyShare.value=co?formatRial(String(co)):'0';}}for(const [key,title] of [['equipmentPayments','جمع پرداخت تجهیزات'],['roomPayments','جمع هزینه اتاق عمل'],['cheques','جمع چک دریافتی'],['receipts','جمع دریافت بانکی']]){let sum=0;for(const field of editors[key]?.querySelectorAll('[data-key="amount"]')||[]){try{sum+=Number(num(field))||0;}catch{}}totals.append(el('dt',title+' (ریال)'),el('dd',faNumber(sum)));}}
 function problems(){const out=[],mark=(input,text)=>{if(input){input.setAttribute('aria-invalid','true');input.title=text;}out.push(text);};form.querySelectorAll('[aria-invalid]').forEach(i=>i.removeAttribute('aria-invalid'));
  const money=(input,label,required)=>{try{const v=parseRial(input.value);if(required&&v==='')mark(input,`${label}: خالی است؛ اگر ندارد ۰ بنویسید.`);return v;}catch(e){mark(input,`${label}: ${e.message}`);return '';}};
  if(!fields.recordedBy.value.trim())mark(fields.recordedBy,'نام ثبت‌کنندهٔ مالی را بنویسید.');
  money(fields.hospitalTax,'سهم بیمارستان',false);money(fields.companyShare,'سهم شرکت',false);for(const [k,t] of [['hospitalPct','درصد سهم بیمارستان'],['companyPct','درصد سهم شرکت']]){const n=Number(faToEn(fields[k].value).replace('٫','.'));if(fields[k].value.trim()===''||!Number.isFinite(n)||n<0||n>100)mark(fields[k],`${t}: عددی بین ۰ تا ۱۰۰ بنویسید.`);}
  const names={equipmentPayments:'تجهیزات',roomPayments:'اتاق عمل',cheques:'چک دریافتی',receipts:'دریافت بانکی'};
  for(const kind of Object.keys(editors)){const rows=Array.from(editors[kind].children).filter(tr=>Array.from(tr.querySelectorAll('[data-key]')).filter(i=>!['payTo','share','tax','taxAmount'].includes(i.dataset.key)).some(i=>i.type==='checkbox'?i.checked:i.value.trim()!==''));
   if(['equipmentPayments','roomPayments'].includes(kind)){const none=fields[kind==='equipmentPayments'?'noEquipmentPayments':'noRoomPayments'].checked;if(!rows.length&&!none)out.push(`هزینهٔ ${names[kind]} را ثبت کنید یا تیک «این عمل هزینهٔ ${names[kind]} ندارد» را بزنید.`);if(rows.length&&none)out.push(`در ${names[kind]} هم ردیف پرداخت هست و هم «بدون هزینه» زده شده؛ یکی را بردارید.`);}
   rows.forEach((tr,i)=>{const f=k=>tr.querySelector(`[data-key="${k}"]`),label=`${names[kind]}، ردیف ${faDigits(i+1)}`;money(f('amount'),`${label} · مبلغ`,true);
    const dest=f('payTo')?.value==='طرف حساب'?[['counterparty','طرف حساب']]:[['account','حساب']];for(const [k,t] of ({equipmentPayments:dest,roomPayments:[['settlement','نحوهٔ تسویه'],...dest],cheques:[['number','شماره چک'],['bank','بانک'],['dueDate','سررسید']],receipts:[['bank','بانک'],['reference','شماره پیگیری'],['date','تاریخ دریافت']]})[kind])if(!f(k).value.trim())mark(f(k),`${label} · ${t} را بنویسید.`);
    if(kind==='equipmentPayments'){const tax=money(f('taxAmount'),`${label} · مبلغ مالیات`,false);if(Number(tax)>0&&!f('tax').checked)mark(f('tax'),`${label} · مبلغ مالیات بدون تیک «مالیات» ثبت نمی‌شود.`);}
    if(f('check')?.checked)for(const [k,t] of [['checkNumber','شماره چک'],['checkBank','بانک چک'],['checkDate','سررسید چک']])if(!f(k).value.trim())mark(f(k),`${label} · ${t} پرداختی را بنویسید.`);
    for(const k of ['date','dueDate','checkDate'])if(f(k)?.value.trim())try{parseSheetDate(f(k).value);}catch(e){mark(f(k),`${label} · ${e.message}`);}
   });}
  return out;}
 form.addEventListener('submit',event=>{event.preventDefault();const issues=problems();if(issues.length){feedback.replaceChildren(el('strong',`${faDigits(issues.length)} مورد را کامل کنید:`),...issues.map(t=>el('span',t)));feedback.classList.add('warning','finance-issues');form.querySelector('[aria-invalid]')?.focus();return;}feedback.classList.remove('finance-issues');try{const data=Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,v.type==='checkbox'?v.checked:['hospitalDebt','hospitalTax','companyShare'].includes(k)?num(v):v.value]));data.hospitalDebt=saved.hospitalDebt || '0';data.receipts=saved.receipts || [];for(const key of Object.keys(editors))data[key]=collect(key);const vBefore=new Set((typeof fin==="object"?fin.data.vouchers:[]).map(v=>v.id));const record=demo.saveSurgeryFinance(s.id,data);
      if (can("fin")) {
        fin.sync();
        const posting=fin.data.synced[`surgery-finance:${s.id}:${record.at}`];
        if (posting?.error) {
          feedback.textContent=`فرم مالی ثبت شد. صدور سند حسابداری انجام نشد: ${posting.error}`;
          feedback.classList.add("warning");
          return;
        }
        // مورد ۱۶: سند صادرشده با «رویت سند» و «بستن»
        if(typeof voucherPrompt==="function")voucherPrompt(fin.data.vouchers.filter(v=>!vBefore.has(v.id)&&String(v.source?.id||'').includes(s.id))); // فقط سندهای همین عمل، نه سندهای معوق بیماران دیگر
      }
      patientFinanceState.open=null;renderAll();renderPatientFinance();message('patient-finance-status','مالی ثبت شد؛ پرونده در روز عمل برای پزشک در دسترس است.');}catch(e){feedback.textContent=e.message;feedback.classList.add('warning');}});update();return form;
}
