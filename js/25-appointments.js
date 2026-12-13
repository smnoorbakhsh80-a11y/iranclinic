"use strict";
// روز کلینیک و فهرست نوبت‌ها؛ چک‌لیست مرجع ملیکا.

function renderAppointments() {
  const filter = byId("demo-appointment-filter").value;
  const list = demo.state.appointments.filter(a => filter === "all" || a.status === filter).slice().sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
  const target = byId("demo-appointments"); target.replaceChildren();
  if (!list.length) target.append(el("p", "نوبتی با این وضعیت وجود ندارد.", "panel demo-empty"));
  for (const a of list) {
    const card = el("article", undefined, "panel demo-record");card.dataset.appointmentId=a.id;
    const heading = el("div", undefined, "demo-record-heading"); heading.append(el("h3", person(a.personId)), el("span", statusLabels[a.status], `tag ${a.status === "arrived" ? "success" : "neutral"}`));
    card.append(el("p",`ثبت‌کننده: ${a.recordedBy || a.owner} · ${({callcenter:"کال سنتر",support:"پشتیبانی",reception:"پذیرش"})[a.createdFrom] || "کال سنتر"}${a.groupId?" · جلسهٔ گروهی":""}`),heading, el("p", `${demo.services[a.service]} · ${dateLabel(a.date, a.time)}`), el("p", `منبع: ${a.source} · مسئول فروش: ${a.owner}`, "muted"));
    const controls = el("div", undefined, "demo-actions");
    if (a.status === "booked") {
      controls.append(action("ثبت حضور و تشکیل پرونده", () => {
        try { demo.setStatus(a.id, "arrived"); if (editingId === a.id) resetForm(); renderAll(); message("demo-appointment-status", `حضور ثبت شد؛ پروندهٔ ${person(a.personId)} آماده است.`); }
        catch (error) { message("demo-appointment-status", error.message, true); }
      }));
      for (const [label, status] of [["عدم مراجعه", "no_show"], ["لغو نوبت", "cancelled"]]) {
        // علت از فهرست بسته اجباری است (بند ۳ دوئت).
        const run = async () => { const why = await askExitReason({ title: status === "cancelled" ? "علت لغو نوبت" : "علت عدم مراجعه", body: status === "cancelled" ? "نوبت از برنامهٔ روز برداشته می‌شود." : "", ok: label }); if (!why) return;
          try { demo.setStatus(a.id, status, why); if (editingId === a.id) resetForm(); renderAll(); message("demo-appointment-status", statusLabels[status]); } catch (e) { message("demo-appointment-status", e.message, true); } };
        controls.append(action(label, run, "text-button"));
      }
    }
    if (a.status !== "arrived") controls.append(action(a.status === "booked" ? "تغییر زمان" : "نوبت مجدد", () => edit(a), "text-button"));
    if (a.caseId) controls.append(action("باز کردن پرونده", () => openCase(a.caseId), "text-button"));
    else card.append(el("p","پروندهٔ اولیهٔ مراجعه ثبت شده؛ تکمیل پرونده پس از حضور و پذیرش است.","data-message"));

    if (a.status === "arrived" && !demo.state.receptions.some(r => r.appointmentId === a.id)) controls.append(action("تکمیل پذیرش", () => { byId("demo-reception-appointment").value = a.id; receptionDefaults(); setContext(a.journeyId); navigateToView("reception"); }, "text-button"));
    card.append(controls);
    const audit = el("details"); audit.append(el("summary", "سابقهٔ نوبت"), renderHistory(a.history)); card.append(audit); target.append(card);
  }
}
function renderMizitoChecklist(caseId){
  const details=el("details",undefined,"auto-fields mizito-checklist"),summary=el("summary","چک‌لیست پرونده · مرجع ملیکا"),list=el("div",undefined,"doctor-members");details.append(summary,list);
  for(const item of demo.mizitoChecklist(caseId)){
    const row=el("label",undefined,"demo-check"),check=el("input");check.type="checkbox";check.checked=item.done;
    if(item.index!==undefined){check.dataset.mizitoCase=caseId;check.dataset.mizitoIndex=item.index;check.addEventListener("change",()=>{demo.setMizitoTask(caseId,item.index,check.checked);for(const input of document.querySelectorAll("input[data-mizito-case]"))if(input.dataset.mizitoCase===caseId && Number(input.dataset.mizitoIndex)===item.index)input.checked=check.checked;});row.append(check,el("span",item.label));}
    else {check.disabled=true;row.append(check,el("span",item.label));if(item.followupId)row.append(action("ثبت نتیجهٔ ویزیت",()=>{openSupportCase(caseId);byId("demo-support-task").value=item.followupId;},"text-button"));}
    list.append(row);
  }
  return details;
}
