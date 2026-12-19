"use strict";
// مسیر بیمار بازشده: نوار مراحل بالای بخش، رفتن به مرحلهٔ بعد، تمرین مسیر.

const contextViews=["salesflow","saleswork","appointments","clinicday","doctors","reception","patientfiles","hospital","surgeryentry","preop","doctor","postop","supportvisits","admitted"];
const stageViews={sales:"salesflow",booking:"appointments",clinic:"reception",preop:"patientfinance",doctor:"doctor",support:"postop",beauty:"beautycalls"};
function nextDestination(path){
  const phase=path.steps[path.current]?.key;
  if(phase==="preop"&&demo.state.financeWorkflow)return path.surgeryId?"patientfinance":"hospital";
  if(phase==="clinic"){
    const a=demo.state.appointments.filter(a=>path.journey.appointmentIds.includes(a.id)).at(-1);
    if(path.caseId && demo.state.receptions.some(r=>r.appointmentId===a?.id))return "admitted";
    return a?.status==="arrived"?"reception":a?.status==="no_show"?"saleswork":"clinicday";
  }
  if(phase==="support"){const next=demo.state.followups.find(f=>f.caseId===path.caseId&&f.status!=="done");if(next&&next.periodUnit!=="hours")return "supportvisits";}
  if(phase==="sales")return ownerView(path.journey.owner);
  return stageViews[phase] || "patientfiles";
}
function continueJourney(id){
  const path=demo.timeline(id),target=nextDestination(path);
  if(target==="saleswork"){byId("demo-sales-queue").value="no_show";byId("demo-sales-queue-owner").value="all";renderSalesWork();}
  selectStagePatient(target,id);navigateToView(target);
  const formId=({reception:"demo-reception-form",hospital:"demo-hospital-form",doctor:"demo-doctor-form",postop:"demo-support-form"})[target];
  if(target==="hospital" && path.steps[path.current]?.tasks.some(t=>t.index!==undefined && !t.done))byId("view-hospital").querySelector(".stage-work")?.scrollIntoView({behavior:"smooth",block:"center"});
  else if(formId)byId(formId).scrollIntoView({behavior:"smooth",block:"center"});
}
function renderWalkthrough(){
  const root=byId("demo-walkthrough-cases");root.replaceChildren();
  for(const [index,scenario,role] of [[3,"مسیر کامل جراحی","فروش، پذیرش، قوتی، مالی، عمل و پشتیبانی"],[0,"عدم حضور و نوبت مجدد","پذیرش، بعد پیگیری کال‌سنتر، بعد رزرو مجدد"],[2,"مسیر خدمت آمپول","نوبت، بعد حضور، بعد پذیرش، بعد ادامهٔ خدمت"]]){
    const p=demo.people[index],j=demo.state.journeys.find(j=>j.personId===p.id),l=demo.state.leads.find(l=>l.personId===p.id),path=j&&demo.timeline(j.id),step=path?.steps[path.current];
    const card=el("article",undefined,"panel walkthrough-case");card.dataset.personId=p.id;
    card.append(el("span",scenario,"eyebrow"),el("h3",p.name),el("p",role),el("span",step?.label || (j?"مراحل تکمیل شد":"تماس و مشاورهٔ فروش"),"tag neutral"));
    if(path){const a=demo.state.appointments.filter(a=>j.appointmentIds.includes(a.id)).at(-1);if(a?.status==="no_show")card.append(el("p","عدم حضور ثبت شده؛ نوبت جدید از پیگیری فروش ثبت می‌شود."));card.append(action("ادامهٔ این بیمار",()=>continueJourney(j.id)));}
    else card.append(action("شروع مشاورهٔ این بیمار",()=>openOperatorLead(l)));
    if(path)card.append(action("همهٔ مراحل همین بیمار",()=>openTimeline(j.id),"text-button"));root.append(card);
  }
}
function renderStageWork(){if(!demo.state.importedAban||document.querySelector(".view.active")?.id==="view-hospital")renderUnifiedRoom();}
function setContext(id) {
  if(id && demo.state.journeys.some(j=>j.id===id)) contextJourneyId=id;
  renderContextBars();
}
function selectStagePatient(view,id) {
  const j=demo.state.journeys.find(j=>j.id===id);if(!j)return;
  contextJourneyId=id;selectedJourneyId=id;
  const path=demo.timeline(id),a=demo.state.appointments.filter(a=>j.appointmentIds.includes(a.id)).at(-1);
  if(path.caseId)selectedCaseId=path.caseId;
  if(operatorViews[view]){const lead=demo.state.leads.find(l=>l.id===j.leadId);if(lead)lead.sheetAccepted=true;renderOperatorSheets();}
  if(view==="reception" && a){byId("demo-reception-appointment").value=a.id;receptionDefaults();}
  if(view==="hospital" && path.caseId){roomCaseId=path.caseId;byId("demo-hospital-case").value=path.caseId;renderHospitalContext();}
  if(view==="patientfiles")renderCases();
  if(view==="clinicday" && a){byId("demo-clinic-day").value=a.date;renderClinicDay();}
  if(view==="doctor" && path.surgeryId){if(!demo.operationQueue(byId("demo-doctor-day").value || todayISO,byId("demo-doctor-scope").value).some(r=>r.surgeryId===path.surgeryId))byId("demo-doctor-scope").value="all";renderDoctor();if(Array.from(byId("demo-doctor-surgery").options).some(o=>o.value===path.surgeryId)){byId("demo-doctor-surgery").value=path.surgeryId;doctorSelection();}}
  if(view==="supportvisits" && path.caseId){const owner=demo.state.surgeries.filter(s=>s.caseId===path.caseId&&s.status==="completed").at(-1)?.supportOwner;if(owner)byId("support-board-owner").value=owner;renderVisitBoard();}
  if(view==="postop" && path.caseId){byId("demo-support-case-filter").value=path.caseId;renderSupport();}
  renderContextBars();
}
function renderContextBars(){document.querySelectorAll('.patient-context').forEach(n=>n.remove());}
document.addEventListener("clinic:view",event=>{if(contextViews.includes(event.detail))renderContextBars();if(event.detail==="doctor"){renderDoctor();renderSurgeryCalendar();doctorSelection();}if(event.detail==="supportvisits")renderVisitBoard();if(event.detail==="admitted")renderAdmitted();if(event.detail==="hospital")renderUnifiedRoom();if(event.detail==="demowalkthrough")renderWalkthrough();if(operatorViews[event.detail])renderOperatorSheets();if(["surgeryleads","ampoulepool"].includes(event.detail))renderLeadQueues();});
function openCase(id) {
  setContext(journeyForCase(id)?.id); selectedCaseId = id; byId("demo-case-filter").value = "all";
  renderCases(); navigateToView("patientfiles");
}
function openTimeline(id) {
  // No standalone timeline page: an opened patient shows their own steps above the section they are in.
  const path = demo.timeline(id); setContext(id); selectedJourneyId = id;
  if (path.caseId) { openCase(path.caseId); return; }
  continueJourney(id);
}
// نمایهٔ پرونده و مسیر (به‌جای جست‌وجوی خطی برای هر ردیف فهرست)؛ با تغییر تعدادها یا هر ذخیره از نو ساخته می‌شود.
const jfcIx = { key: "", cases: null, j: null };
function journeyForCase(id) {
  const st = demo.state, key = `${st.cases.length}:${st.journeys.length}`;
  if (jfcIx.key !== key) { jfcIx.key = key; jfcIx.cases = new Map(st.cases.map(c => [c.id, c])); jfcIx.j = new Map(); for (const j of st.journeys) { const k = `${j.personId}|${j.service}`; if (!jfcIx.j.has(k)) jfcIx.j.set(k, j); } }
  const c = jfcIx.cases.get(id), j = c && jfcIx.j.get(`${c.personId}|${c.service}`);
  if (c && j && j.personId === c.personId) return j;
  return c && st.journeys.find(j => j.personId === c.personId && j.service === c.service);
}
function stageForCase(id) {
  const j = journeyForCase(id); if (!j) return "در انتظار مسیر";
  const t=demo.timeline(j.id); return t.steps[t.current]?.label || "مسیر تکمیل شد";
}
