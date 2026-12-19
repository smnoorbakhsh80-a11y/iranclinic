const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const vm = require("node:vm");
const test = require("node:test");
const assert = require("node:assert/strict");
const source = readFileSync(join(__dirname, "js", "10-demo-model.js"), "utf8");
const model = source.split("// BEGIN CLINIC DEMO MODEL")[1].split("// END CLINIC DEMO MODEL")[0];
const createModel = vm.runInNewContext(`// BEGIN CLINIC DEMO MODEL${model}\ncreateClinicDemo;`);
const create = clock => createModel(clock, () => 0);
const input = (demo, change = {}) => ({ personId: demo.people[0].id, source: demo.sources[0], owner: demo.owners[0], service: "surgery", date: "2026-11-11", time: "10:00", ...change });
const financeInput=()=>({equipmentPayments:[],roomPayments:[],noEquipmentPayments:true,noRoomPayments:true,hospitalDebt:'0',hospitalTax:'0',companyShare:'0',recordedBy:'ثبت‌کننده آزمایشی',cheques:[],receipts:[]});

test('direct reception booking creates one identity and provisional visitor atomically without a call-center lead',()=>{
 const d=create(),before=d.people.length,identity={name:'مراجع تست مستقیم',phone:'۰۹۱۲۱۲۳۴۵۶۷',nationalCode:'0000000000',address:'نشانی آزمایشی'};
 assert.throws(()=>d.bookDirectPatient(input(d,{date:'bad'}),identity));assert.equal(d.people.length,before);assert.equal(d.state.appointments.length,0);
 const a=d.bookDirectPatient(input(d),identity);assert.equal(d.people.length,before+1);assert.equal(a.owner,'پذیرش');assert.equal(a.source,'تماس مستقیم کلینیک');assert.equal(d.state.leads.length,0);assert.equal(d.state.cases.length,0);assert.equal(d.state.visitors.length,1);
 assert.throws(()=>d.bookDirectPatient(input(d,{time:'11:00'}),identity));assert.equal(d.people.length,before+1);
 d.setStatus(a.id,'arrived');d.admit(a.id,'اولین مراجعه','ثبت نشده','ثبت نشده');assert.equal(d.state.cases[0].emr.identity.nationalCode,identity.nationalCode);
});

test('finance workflow gates operation day and handoff, keeps exact rows and audits later financial corrections',()=>{
 const d=create(()=>new Date('2026-11-11T15:00:00Z'));d.state.financeWorkflow=true;const a=d.book(input(d));d.setStatus(a.id,'arrived');d.admit(a.id,'اولین مراجعه','ثبت نشده','ثبت نشده');const s=d.planSurgery(a.caseId,a.date,'فرهیختگان','اسلیو','غفاری');
 assert.equal(d.operationQueue(a.date)[0].ready,true);assert.match(d.operationQueue(a.date)[0].warn,/مالی عمل ثبت نشده/);assert.throws(()=>d.completeSurgery(s.id,a.date),/تجهیزات/);
 assert.throws(()=>d.saveSurgeryFinance(s.id,{...financeInput(),equipmentPayments:[{amount:'1000',account:'حساب تجهیزات',counterparty:'طرف حساب',check:true}]}));assert.equal(s.finance,undefined);
 const f=d.saveSurgeryFinance(s.id,{...financeInput(),noEquipmentPayments:false,noRoomPayments:false,equipmentPayments:[{amount:'1000',account:'تجهیزات',counterparty:'فروشنده',tax:true,taxAmount:'100',check:false}],roomPayments:[{amount:'2000',settlement:'واریز بانکی',counterparty:'بیمارستان'}],cheques:[{amount:'5000',number:'test-cheque',bank:'بانک تست',dueDate:'2026-12-01'}],receipts:[{amount:'3000',bank:'بانک تست',reference:'test-ref',date:a.date}]});
 assert.equal(f.hospitalPct,10);assert.equal(f.companyPct,6);
 assert.throws(()=>d.saveSurgeryFinance(s.id,{...financeInput(),hospitalPct:'120'}));assert.throws(()=>d.saveSurgeryFinance(s.id,{...financeInput(),companyPct:'-1'}));
 assert.equal(f.totals.paidToCounterparties,3000);assert.equal(f.totals.cheques,5000);assert.equal(f.totals.bank,3000);assert.equal(d.operationQueue(a.date)[0].ready,true);
 d.recordDoctor(s.id,{members:[d.doctorCatalog.members[0]],items:[],noEquipment:true});d.completeSurgery(s.id,a.date);assert.equal(d.state.followups.length,8);assert.ok(d.state.followups.every(f=>f.owner==='غفاری'));
 d.saveSurgeryFinance(s.id,financeInput());assert.equal(s.financeHistory.length,1);assert.equal(d.state.followups.length,8);assert.equal(s.status,'completed');
});

test('ampoule doses retain clinician-entered medicine, dose, unit and dates without creating a surgery',()=>{
 const d=create(),a=d.book(input(d,{service:'ampoule'}));d.setStatus(a.id,'arrived');d.admit(a.id,'اولین مراجعه','ثبت نشده','ثبت نشده');
 assert.throws(()=>d.saveAmpouleDose(a.caseId,{date:a.date,medicine:'داروی آزمایشی',dose:-1,unit:'mg',provider:'پزشک آزمایشی'}));assert.equal(d.state.cases[0].doses,undefined);
 d.saveAmpouleDose(a.caseId,{date:a.date,medicine:'داروی آزمایشی',dose:2.5,unit:'mg',provider:'پزشک آزمایشی',note:'نمونه تست نرم‌افزار'});assert.equal(d.state.cases[0].doses[0].dose,2.5);assert.equal(d.state.surgeries.length,0);
});
function prepareOperation(d,caseId) {
  const a=d.state.appointments.find(a=>a.caseId===caseId);
  if(!d.state.receptions.some(r=>r.caseId===caseId)) d.admit(a.id,"اولین مراجعه","ثبت نشده","ثبت نشده");
  for(const phase of ["consult","preop"]) for(let i=0;i<2;i++) d.setWorkflowTask(caseId,phase,i,true);
  const s=d.state.surgeries.find(s=>s.caseId===caseId && s.status==="planned");
  d.recordDoctor(s.id,{members:[d.doctorCatalog.members[0]],items:[{name:"لیگاشور",quantity:1}],noEquipment:false});
}

test('shared queues finish when a contact result is registered, while the lead and followups remain',()=>{
 const d=create(()=>new Date('2026-11-17T09:00:00Z')),l=d.createLead(d.people[0].id,d.sources[0],d.owners[0],'surgery');
 assert.equal(d.hasLeadResult(l.id),false);
 d.consult(l.id,'نیاز به پیگیری',{height:'',weight:'',insurance:'ثبت نشده',supplementary:'ثبت نشده',note:'نیازمند تماس بعدی'});
 assert.equal(d.hasLeadResult(l.id),true);assert.ok(d.state.leads.includes(l));assert.equal(d.state.salesFollowups.filter(f=>f.leadId===l.id).length,3);
});

test('booking retains department, uses the selected doctor for capacity, and never partially completes an invalid imported appointment',()=>{
 const d=create(),a=d.book(input(d,{department:'جراحی',provider:'دکتر ایرانمنش'}));
 assert.equal(a.department,'جراحی');
 assert.throws(()=>d.book(input(d,{personId:d.people[1].id,department:'تغذیه',provider:'دکتر ایرانمنش'})));
 const b=d.book(input(d,{personId:d.people[1].id,department:'تغذیه',provider:'متخصص تغذیه'}));
 assert.equal(b.department,'تغذیه');
 assert.ok(!d.slots(a.date,'surgery',d.people[2].id,null,{provider:'دکتر ایرانمنش'}).includes(a.time));
 a.department='';a.provider='';const before=JSON.stringify(a);
 assert.throws(()=>d.reschedule(a.id,{...input(d),department:'جراحی',provider:'ن'.repeat(81)}));assert.equal(JSON.stringify(a),before);
 assert.throws(()=>d.reschedule(a.id,{...input(d),department:'آمپول',provider:'دکتر ایرانمنش'}));assert.equal(JSON.stringify(a),before);
 a.status='recorded';
 assert.ok(d.slots(a.date,'surgery',d.people[2].id,null,{provider:'دکتر ایرانمنش'}).includes(a.time));
 assert.doesNotThrow(()=>d.book(input(d,{personId:d.people[2].id,provider:'دکتر ایرانمنش'})));
});

test('booking accepts any doctor name from the schedule (no invalid-provider error)',()=>{
 const d=create(),a=d.book(input(d,{department:'جراحی',provider:'دکتر تازهٔ جدول نوبت‌دهی'}));
 assert.equal(a.provider,'دکتر تازهٔ جدول نوبت‌دهی');
});
test('reception saves an edited national code to the case and the person; rejects a wrong length',()=>{
 const d=create(),a=d.book(input(d));d.setStatus(a.id,'arrived');
 assert.throws(()=>d.admit(a.id,'اولین مراجعه','ثبت نشده','ثبت نشده',{nationalCode:'123'}),/۱۰ رقم/);
 const b=d.book(input(d,{time:'11:00'}));d.setStatus(b.id,'arrived');d.admit(b.id,'اولین مراجعه','ثبت نشده','ثبت نشده',{nationalCode:'۰۰۱۲۳۴۵۶۷۸'});
 const c=d.state.cases.find(x=>x.id===b.caseId);assert.equal(c.emr.identity.nationalCode,'0012345678');assert.equal(d.people.find(p=>p.id===c.personId).nationalCode,'0012345678');
});
test('walk-in moved to ampoule with its doctor before reception: no surgery case left behind',()=>{
 const d=create(()=>new Date('2026-11-11T08:00:00Z')),pid=d.people[5].id,n=d.state.cases.length;
 const a=d.registerWalkIn({personId:pid,service:'surgery',recordedBy:'پذیرش'});assert.equal(d.state.cases.length,n+1);
 d.retargetWalkIn(a.id,{service:'ampoule',provider:'دکتر نمونهٔ آمپول'});
 const c=d.state.cases.find(x=>x.id===a.caseId);assert.equal(a.service,'ampoule');assert.equal(a.provider,'دکتر نمونهٔ آمپول');assert.equal(c.service,'ampoule');
 assert.equal(d.state.cases.filter(x=>x.personId===pid&&x.service==='surgery').length,0);assert.equal(d.state.cases.length,n+1);
 d.admit(a.id,'اولین مراجعه','ثبت نشده','ثبت نشده');assert.equal(d.retargetWalkIn(a.id,{service:'surgery'}).service,'ampoule');
});
test("booking is distinct from attendance and case creation", () => {
  const d = create(); const a = d.book(input(d));
  assert.equal(a.status, "booked"); assert.equal(d.state.cases.length, 0);
  d.setStatus(a.id, "arrived"); const c = d.state.cases[0];
  assert.equal(c.personId, a.personId); assert.equal(a.caseId, c.id);
  assert.equal(c.appointmentIds.length, 1);
});
test("repeated attendance and later visits do not duplicate a case", () => {
  const d = create(); const a = d.book(input(d));
  d.setStatus(a.id, "arrived"); d.setStatus(a.id, "arrived");
  assert.equal(d.state.cases.length, 1); assert.equal(d.state.cases[0].appointmentIds.length, 1);
  const b = d.book(input(d, { time: "11:00" })); d.setStatus(b.id, "arrived");
  assert.equal(d.state.cases.length, 1); assert.equal(d.state.cases[0].appointmentIds.length, 2);
});
test("different services maintain separate workflows for the same demo person", () => {
  const d = create(); const a = d.book(input(d)); const b = d.book(input(d, { service: "beauty", time: "12:00" }));
  d.setStatus(a.id, "arrived"); d.setStatus(b.id, "arrived"); assert.equal(d.state.cases.length, 2);
});
test("cancellation and no-show never create patient cases", () => {
  for (const status of ["cancelled", "no_show"]) {
    const d = create(); const a = d.book(input(d)); d.setStatus(a.id, status, "زمان");
    assert.equal(d.state.cases.length, 0); assert.throws(() => d.setStatus(a.id, "arrived"));
    d.reschedule(a.id, input(d, { time: "12:00" }));
    assert.equal(a.status, "booked"); d.setStatus(a.id, "arrived"); assert.equal(d.state.cases.length, 1);
  }
});
test("conflicting person or service slots are rejected without partial writes", () => {
  const d = create(); d.book(input(d));
  assert.throws(() => d.book(input(d, { personId: d.people[1].id })));
  assert.throws(() => d.book(input(d, { service: "ampoule" })));
  assert.equal(d.state.appointments.length, 1);
  d.book(input(d, { personId: d.people[1].id, service: "beauty" }));
  assert.equal(d.state.appointments.length, 2);
});
test("invalid dates, unknown identities and unknown services are rejected", () => {
  const d = create();
  for (const change of [{ date: "2026-02-30" }, { time: "25:00" }, { personId: "real-person" }, { service: "unknown" }, { owner: "unknown" }]) assert.throws(() => d.book(input(d, change)));
  assert.equal(d.state.appointments.length, 0);
});
test("rescheduling keeps an audit and cannot move an attended appointment", () => {
  const d = create(); const a = d.book(input(d)); d.reschedule(a.id, input(d, { time: "11:00" }));
  assert.equal(a.history.length, 2); assert.equal(a.time, "11:00");
  assert.throws(() => d.reschedule(a.id, input(d, { personId: d.people[1].id, time: "12:00" })));
  d.setStatus(a.id, "arrived"); assert.throws(() => d.reschedule(a.id, input(d, { time: "12:00" })));
});
test("case handoff keeps original salesperson and validates service stages", () => {
  const d = create(); const a = d.book(input(d)); d.setStatus(a.id, "arrived"); const c = d.state.cases[0];
  d.updateCase(c.id, d.stages.surgery[1], "قوتی");
  assert.equal(c.owner, d.owners[0]); assert.equal(c.responsible, "قوتی");
  assert.throws(() => d.updateCase(c.id, d.stages.beauty[0], "قوتی"));
  assert.equal(c.stage, d.stages.surgery[1]);
  const count = c.history.length; d.updateCase(c.id, c.stage, c.responsible); assert.equal(c.history.length, count);
});
test("checklist completion and reopening both leave audit events", () => {
  const d = create(); const a = d.book(input(d)); d.setStatus(a.id, "arrived"); const c = d.state.cases[0];
  const count = c.history.length;
  d.toggleTask(c.id, 0); assert.equal(c.tasks[0].done, true);
  d.toggleTask(c.id, 0); assert.equal(c.tasks[0].done, false); assert.equal(c.history.length, count + 2);
});

test("reception requires attendance and cannot duplicate an admission", () => {
  const d = create(); const a = d.book(input(d));
  assert.throws(() => d.admit(a.id, "اولین مراجعه", "ثبت نشده", "ثبت نشده"));
  assert.equal(d.state.receptions.length, 0);
  d.setStatus(a.id, "arrived");
  const r = d.admit(a.id, "اولین مراجعه", "دارد", "ندارد");
  assert.equal(r.caseId, a.caseId); assert.equal(d.state.cases.length, 1);
  assert.throws(() => d.admit(a.id, "ویزیت پیگیری", "دارد", "ندارد"));
  assert.equal(d.state.receptions.length, 1);
});
test("planned surgery never marks the case as operated and retains cancellation history", () => {
  const d = create(); const a = d.book(input(d)); d.setStatus(a.id, "arrived");
  const c = d.state.cases[0]; const stage = c.stage;
  const s = d.planSurgery(c.id, "2026-11-12", "فرهیختگان", "اسلیو");
  assert.equal(c.stage, stage); assert.equal(s.status, "planned");
  assert.throws(() => d.planSurgery(c.id, "2026-11-13", "فرهیختگان", "اسلیو"));
  d.cancelSurgery(s.id); const n = c.history.length; d.cancelSurgery(s.id);
  assert.equal(c.history.length, n); assert.equal(c.stage, stage);
  d.planSurgery(c.id, "2026-11-13", "فیاض بخش", "اسلیو");
  assert.equal(d.state.surgeries.length, 2);
});
test("surgery rejects parallel records for an identity and flags unresolved same-name records", () => {
  const d = create(), first = d.registerRoomPatient({name:"بیمار آزمایشی",phone:"09129992221"},"هماهنگی");
  d.planSurgery(first.id, "2026-11-12", "فرهیختگان", "اسلیو");
  const twin = d.registerRoomPatient({name:"بیمار آزمایشی",phone:"09129992222"},"هماهنگی");
  const p = d.people.find(p => p.id === twin.personId);
  p.phone = "";
  assert.throws(() => d.planSurgery(twin.id, "2026-11-12", "فرهیختگان", "اسلیو"), /هم‌نام/);
  p.phone = "۰۹۱۲۹۹۹۲۲۲۱";
  assert.throws(() => d.planSurgery(twin.id, "2026-11-12", "فرهیختگان", "اسلیو"), /هم‌هویت/);
  p.phone = "09129992222";
  d.planSurgery(twin.id, "2026-11-12", "فرهیختگان", "اسلیو");
  assert.equal(d.state.surgeries.length, 2);
});
test("surgery planning rejects other services and invalid dates without records", () => {
  const d = create(); const a = d.book(input(d, {service: "beauty"})); d.setStatus(a.id, "arrived");
  assert.throws(() => d.planSurgery(a.caseId, "2026-11-12", "فرهیختگان", "اسلیو"));
  const b = d.book(input(d, {time: "12:00"})); d.setStatus(b.id, "arrived");
  assert.throws(() => d.planSurgery(b.caseId, "2026-02-30", "فرهیختگان", "اسلیو"));
  assert.equal(d.state.surgeries.length, 0);
});

test("lead context and consultation travel through booking, attendance and reception", () => {
  const d = create(); const l = d.createLead(d.people[0].id, d.sources[1], d.owners[0], "surgery");
  d.consult(l.id, "نوبت کلینیک", {height:"170", weight:"95", insurance:"دارد", supplementary:"ندارد", note:"demo consultation"});
  assert.equal(d.state.cases.length,0);
  assert.throws(() => d.book(input(d,{leadId:l.id,source:d.sources[0]})));
  const a = d.book(input(d,{leadId:l.id,source:l.source}));
  assert.throws(() => d.book(input(d,{leadId:l.id,source:l.source,time:"11:00"})));
  assert.equal(a.consultation.insurance,"دارد");
  d.setStatus(a.id,"arrived"); const c=d.state.cases[0];
  assert.equal(c.leadId,l.id); assert.equal(c.consultation.note,"demo consultation");
  const r=d.admit(a.id,"اولین مراجعه",a.consultation.insurance,a.consultation.supplementary);
  assert.equal(r.caseId,c.id); assert.equal(r.insurance,"دارد");
});
test("free slots remove booked capacity and release cancellations", () => {
  const d=create(); assert.ok(d.slots("2026-11-11","surgery",d.people[0].id).includes("10:00"));
  const a=d.book(input(d));
  assert.ok(!d.slots(a.date,"surgery",d.people[1].id).includes(a.time));
  assert.ok(!d.slots(a.date,"beauty",d.people[0].id).includes(a.time));
  assert.ok(d.slots(a.date,"surgery",d.people[0].id,a.id).includes(a.time));
  d.setStatus(a.id,"cancelled","زمان"); assert.ok(d.slots(a.date,"surgery",d.people[0].id).includes(a.time));
});
test("only confirmed operation creates support tasks, once, assigned to chosen supporter", () => {
  const d=create(); const a=d.book(input(d)); d.setStatus(a.id,"arrived"); const c=d.state.cases[0];
  const s=d.planSurgery(c.id,"2026-11-11","فرهیختگان","اسلیو","غفاری");
  assert.equal(d.state.followups.length,0);
  assert.throws(()=>d.updateCase(c.id,"عمل شده","قوتی"));
  prepareOperation(d,c.id);
  d.completeSurgery(s.id,"2026-11-11");
  assert.equal(d.state.followups.length,8); assert.equal(c.owner,d.owners[0]); assert.equal(c.responsible,"غفاری");
  assert.ok(d.state.followups.every(f=>f.caseId===c.id && f.surgeryId===s.id && f.owner==="غفاری"));
  d.completeSurgery(s.id,"2026-11-11"); assert.equal(d.state.followups.length,8);
  assert.throws(()=>d.completeSurgery(s.id,"2026-11-12"));
  assert.throws(()=>d.cancelSurgery(s.id));
});
test("cancelled and future-dated operations cannot trigger handoff", () => {
  const d=create(); const a=d.book(input(d)); d.setStatus(a.id,"arrived");
  const s=d.planSurgery(a.caseId,"2099-01-01","فرهیختگان","اسلیو");
  prepareOperation(d,a.caseId);
  assert.throws(()=>d.completeSurgery(s.id,"2099-01-01"));
  d.cancelSurgery(s.id); assert.throws(()=>d.completeSurgery(s.id,"2026-11-11"));
  assert.equal(d.state.followups.length,0);
});
test("support records reference the same case and retain follow-up notes and completion", () => {
  const d=create(); const a=d.book(input(d)); d.setStatus(a.id,"arrived");
  const s=d.planSurgery(a.caseId,"2026-11-11","فرهیختگان","اسلیو"); prepareOperation(d,a.caseId); d.completeSurgery(s.id,"2026-11-11");
  const f=d.state.followups[0];
  const data={date:"2026-11-14",callType:"خروجی",category:d.supportCategories[0],note:"demo call",nextAction:"demo next",referral:"",referralResult:"",complete:true};
  const r=d.logSupport(f.id,data);
  assert.equal(r.caseId,a.caseId); assert.equal(r.daysAfter,3); assert.equal(r.nextAction,"demo next"); assert.equal(f.status,"done");
  assert.throws(()=>d.logSupport(f.id,{...data,date:"2026-11-10"}));
  assert.throws(()=>d.logSupport(f.id,{...data,referral:"requires happy call"}));
  assert.equal(d.state.supportLogs.length,1);
});

test("timeline exists at reservation before a reception case and automatically advances by prerequisites",()=>{
  const d=create();const a=d.book(input(d));const j=a.journeyId;
  assert.equal(d.state.cases.length,0);assert.equal(d.timeline(j).current,2);assert.equal(d.timeline(j).caseId,null);
  d.setStatus(a.id,"arrived");assert.equal(d.timeline(j).current,2);
  assert.throws(()=>d.setWorkflowTask(a.caseId,"consult",0,true));
  d.admit(a.id,"اولین مراجعه","دارد","ندارد");assert.equal(d.timeline(j).current,3);
  assert.throws(()=>d.setWorkflowTask(a.caseId,"preop",0,true));
  d.setWorkflowTask(a.caseId,"consult",0,true);d.setWorkflowTask(a.caseId,"consult",1,true);
  assert.equal(d.timeline(j).current,3);
  const s=d.planSurgery(a.caseId,"2026-11-11","فرهیختگان","اسلیو");assert.equal(d.timeline(j).current,3);
  assert.throws(()=>d.completeSurgery(s.id,"2026-11-11"));
  d.setWorkflowTask(a.caseId,"preop",0,true);d.setWorkflowTask(a.caseId,"preop",1,true);
  assert.equal(d.timeline(j).current,4);
  assert.throws(()=>d.completeSurgery(s.id,"2026-11-11"));
  d.recordDoctor(s.id,{members:[d.doctorCatalog.members[0]],items:[],noEquipment:true});
  d.completeSurgery(s.id,"2026-11-11");assert.equal(d.timeline(j).current,5);
  assert.throws(()=>d.setWorkflowTask(a.caseId,"consult",0,false));
});
test("subsequent appointments retain one patient journey",()=>{
  const d=create();const a=d.book(input(d));const b=d.book(input(d,{time:"12:00"}));
  assert.equal(a.journeyId,b.journeyId);assert.equal(d.state.journeys.length,1);assert.equal(d.state.journeys[0].appointmentIds.length,2);
});
test("support stages cannot be skipped and completion advances the same timeline",()=>{
  const d=create();const a=d.book(input(d));d.setStatus(a.id,"arrived");const s=d.planSurgery(a.caseId,"2026-11-11","فرهیختگان","اسلیو");prepareOperation(d,a.caseId);d.completeSurgery(s.id,"2026-11-11");
  const data={date:"2027-11-11",callType:"خروجی",category:d.supportCategories[0],note:"demo",nextAction:"",referral:"",referralResult:"",complete:true};
  assert.throws(()=>d.logSupport(d.state.followups[1].id,data));assert.equal(d.state.supportLogs.length,0);
  for(const f of d.state.followups)d.logSupport(f.id,data);
  assert.equal(d.timeline(a.journeyId).current,7);assert.equal(d.state.supportLogs.length,8);
});
test("admission profile and synthetic medical history belong to the existing case",()=>{
  const d=create();const a=d.book(input(d));d.setStatus(a.id,"arrived");
  const r=d.admit(a.id,"اولین مراجعه","دارد","ندارد",{doctor:"دکتر ایرانمنش",reason:"مشاوره جراحی",province:"تهران",referrer:"ثبت نشده",session:"ویزیت اولیه"});
  assert.equal(r.profile.doctor,"دکتر ایرانمنش");
  const data={"دیابت":"ثبت نشده","چربی خون":"ندارد","حساسیت":"ثبت نشده","سابقه جراحی":"ثبت نشده","بیماری خاص":"ندارد","داروهای مصرفی":"demo only","هدف مراجعه":"demo goal"};
  d.saveMedical(a.caseId,data);assert.equal(d.state.cases[0].medical["هدف مراجعه"],"demo goal");assert.equal(d.state.cases.length,1);
  assert.throws(()=>d.saveMedical(a.caseId,{...data,"دیابت":"unknown"}));
});

test("site, Instagram and referrals balance independently; direct lines keep fixed owners",()=>{
  const d=create();
  const a=d.ingest(d.people[0].id,"فرم سایت",d.owners[1],"surgery").lead;
  const b=d.ingest(d.people[1].id,"فرم سایت",d.owners[0],"surgery").lead;
  assert.equal(a.owner,d.owners[0]);assert.equal(b.owner,d.owners[1]);
  const c=d.ingest(d.people[2].id,"ارجاع پشتیبانی",d.owners[1],"surgery").lead;
  const e=d.ingest(d.people[3].id,"ارجاع مطب / ارتباط با فروش",d.owners[0],"surgery").lead;
  assert.equal(c.owner,d.owners[0]);assert.equal(e.owner,d.owners[1]);
  assert.equal(d.ingest(d.people[4].id,"تماس مستقیم ۰۹۲۰",d.owners[1],"surgery").lead.owner,d.owners[0]);
  assert.equal(d.ingest(d.people[5].id,"تماس مستقیم ۰۹۲۱ (سایت)",d.owners[0],"surgery").lead.owner,d.owners[1]);
});
test("duplicate intake retains original ownership without merging or rotating distribution",()=>{
  const d=create();const a=d.ingest(d.people[0].id,"فرم سایت",d.owners[0],"surgery").lead;
  const result=d.ingest(d.people[0].id,"ارجاع پشتیبانی",d.owners[1],"surgery");
  assert.equal(result.duplicate,true);assert.equal(result.lead.id,a.id);assert.equal(a.source,"فرم سایت");assert.equal(a.owner,d.owners[0]);assert.equal(d.state.leads.length,1);assert.equal(d.state.intakes.length,2);
  d.resolveDuplicate(result.intake.id,"same");assert.equal(result.intake.status,"linked");
  const next=d.ingest(d.people[1].id,"فرم سایت",d.owners[0],"surgery").lead;assert.equal(next.owner,d.owners[1]);
});
test("shared synthetic contact keys require review and may be separated explicitly",()=>{
  const d=create();d.ingest(d.people[0].id,"فرم سایت",d.owners[0],"surgery");
  const duplicate=d.ingest(d.people[1].id,"فرم سایت",d.owners[0],"surgery",d.people[0].id);
  assert.equal(d.state.leads.length,1);const separate=d.resolveDuplicate(duplicate.intake.id,"distinct");
  assert.equal(separate.personId,d.people[1].id);assert.equal(d.state.leads.length,2);assert.equal(duplicate.intake.status,"distinct");
});
test("ampoule leads go to Abdollahi automatically; a special reassignment needs a reason",()=>{
  const d=create();const l=d.ingest(d.people[0].id,"تماس مستقیم ۰۹۲۰",d.owners[0],"ampoule").lead;
  assert.equal(l.owner,"مسئول آمپول");
  const consult={height:"",weight:"",insurance:"ثبت نشده",supplementary:"ثبت نشده",note:"demo"};
  assert.throws(()=>d.claimAmpoule(l.id,d.owners[0]));d.claimAmpoule(l.id,"مسئول آمپول");
  assert.throws(()=>d.reassignLead(l.id,d.owners[1]," "));
  d.reassignLead(l.id,d.owners[1],"آشنای قبلی کارشناس");assert.equal(l.owner,d.owners[1]);
  d.reassignLead(l.id,"عبداللهی","بازگشت به مسئول آمپول");assert.equal(l.owner,"مسئول آمپول");
  const surgery=d.ingest(d.people[1].id,"تماس مستقیم",d.owners[0],"surgery").lead;assert.throws(()=>d.reassignLead(surgery.id,d.owners[1],"خاص"));
  d.consult(l.id,"نوبت کلینیک",consult);
  const a=d.book(input(d,{leadId:l.id,service:"ampoule",source:l.source,owner:l.owner}));assert.equal(a.owner,"مسئول آمپول");
});
test("three follow-ups enforce 48-hour spacing and do not restart after exhaustion",()=>{
  let now=Date.UTC(2026,10,11,12);const d=create(()=>new Date(now));const l=d.ingest(d.people[0].id,"فرم سایت",d.owners[0],"surgery").lead;
  const data={height:"",weight:"",insurance:"ثبت نشده",supplementary:"ثبت نشده",note:"demo"};d.consult(l.id,"نیاز به پیگیری",data);
  assert.equal(d.state.salesFollowups.length,3);assert.equal(new Date(d.state.salesFollowups[0].dueAt).getTime()-now,48*3600000);
  assert.throws(()=>d.recordSalesFollowup(d.state.salesFollowups[0].id,"not yet"));
  d.consult(l.id,"بی‌پاسخ",data);assert.equal(d.state.salesFollowups.length,3);
  for(const f of d.state.salesFollowups){now+=48*3600000;d.recordSalesFollowup(f.id,"demo call");}
  d.consult(l.id,"نیاز به پیگیری",data);assert.equal(d.state.salesFollowups.length,3);assert.ok(d.state.salesFollowups.every(f=>f.status==="done"));
});
test("manual follow-ups have no cap: a fourth and fifth can be added after the automatic three",()=>{
  let now=Date.UTC(2026,10,11,12);const d=create(()=>new Date(now));const l=d.ingest(d.people[0].id,"فرم سایت",d.owners[0],"surgery").lead;
  const data={height:"",weight:"",insurance:"ثبت نشده",supplementary:"ثبت نشده",note:"demo"};d.consult(l.id,"نیاز به پیگیری",data);
  for(const f of [...d.state.salesFollowups]){now+=48*3600000;d.recordSalesFollowup(f.id,"demo call");}
  const f4=d.addSalesFollowup(l.id,"");assert.equal(f4.attempt,4);assert.equal(new Date(f4.dueAt).getTime()-now,48*3600000);
  const f5=d.addSalesFollowup(l.id,"2026-12-20");assert.equal(f5.attempt,5);assert.equal(f5.scheduleType,"dated");
  assert.equal(d.state.salesFollowups.filter(f=>f.leadId===l.id).length,5);
  assert.throws(()=>d.addSalesFollowup(l.id,"2026-01-01"),/گذشته/);
  now+=48*3600000;d.recordSalesFollowup(f4.id,"called again");assert.equal(f4.status,"done");
});
test("booking cancels pending call follow-ups and creates only a provisional visitor before attendance",()=>{
  const d=create();const l=d.ingest(d.people[0].id,"فرم سایت",d.owners[0],"surgery").lead;const data={height:"",weight:"",insurance:"ثبت نشده",supplementary:"ثبت نشده",note:"demo"};d.consult(l.id,"نیاز به پیگیری",data);
  const a=d.book(input(d,{leadId:l.id,source:l.source,owner:l.owner,provider:"دکتر ایرانمنش"}));
  assert.ok(d.state.salesFollowups.every(f=>f.status==="cancelled"));assert.equal(d.state.cases.length,0);assert.equal(d.state.visitors[0].caseId,null);
  d.setStatus(a.id,"no_show","بی‌پاسخ");assert.equal(d.state.visitors[0].status,"no_show");assert.equal(a.owner,l.owner);
  d.reschedule(a.id,input(d,{leadId:l.id,source:l.source,owner:l.owner,time:"12:00"}));d.setStatus(a.id,"arrived");assert.equal(d.state.visitors[0].caseId,a.caseId);
});

test("doctor queue lists due operations including blocked cases, excludes future and cancelled plans",()=>{
  const d=create(()=>new Date("2026-11-11T12:00:00Z"));
  const a=d.book(input(d));d.setStatus(a.id,"arrived");
  const b=d.book(input(d,{personId:d.people[1].id,time:"11:00"}));d.setStatus(b.id,"arrived");
  const due=d.planSurgery(a.caseId,"2026-11-11","فرهیختگان","اسلیو");
  const future=d.planSurgery(b.caseId,"2026-11-12","فرهیختگان","اسلیو");
  let rows=d.operationQueue("2026-11-11");assert.equal(rows.length,1);assert.equal(rows[0].surgeryId,due.id);assert.equal(rows[0].ready,false);
  assert.equal(d.operationQueue("2026-11-12","day")[0].surgeryId,future.id);
  assert.equal(d.operationQueue("2026-11-11","all").length,2);
  prepareOperation(d,a.caseId);assert.equal(d.operationQueue("2026-11-11")[0].ready,true);
  d.completeSurgery(due.id,"2026-11-11");assert.equal(d.operationQueue("2026-11-11").length,0);
  d.cancelSurgery(future.id);assert.equal(d.operationQueue("2026-11-12","all").length,0);
});

test("doctor catalog accepts multiple sheet members and items and rejects conflicting or unknown consumption",()=>{
 const d=create(()=>new Date("2026-11-11T12:00:00Z")),a=d.book(input(d));d.setStatus(a.id,"arrived");
 const s=d.planSurgery(a.caseId,"2026-11-11","فرهیختگان","اسلیو");prepareOperation(d,a.caseId);
 const payload={members:[d.doctorCatalog.members[0],d.doctorCatalog.members[1]],items:[{name:"کارتریج آبی",quantity:2},{name:"لیگاشور",quantity:1}],noEquipment:false};
 d.recordDoctor(s.id,payload);assert.equal(s.doctorRecord.quantity,3);assert.equal(s.doctorRecord.members.length,2);assert.equal(s.doctorRecord.items.length,2);
 payload.items[0].quantity=99;assert.equal(s.doctorRecord.items[0].quantity,2);
 assert.throws(()=>d.recordDoctor(s.id,{...payload,noEquipment:true}));
 assert.throws(()=>d.recordDoctor(s.id,{...payload,items:[{name:"قلم ناشناخته",quantity:1}]}));
 assert.throws(()=>d.recordDoctor(s.id,{...payload,members:["نام ناشناخته"]}));
 assert.throws(()=>d.recordDoctor(s.id,{...payload,items:[{name:"لیگاشور",quantity:-1}]}));
 d.recordDoctor(s.id,{members:[d.doctorCatalog.members[0]],items:[],noEquipment:true});assert.equal(s.doctorRecord.quantity,0);
});

test("Mizito reference checklist stays on the same case and derives visit status from support",()=>{
 const d=create(()=>new Date("2026-11-11T12:00:00Z")),a=d.book(input(d));d.setStatus(a.id,"arrived");
 assert.equal(d.mizitoChecklist(a.caseId).length,13);d.setMizitoTask(a.caseId,0,true);assert.equal(d.mizitoChecklist(a.caseId)[0].done,true);
 assert.throws(()=>d.setMizitoTask(a.caseId,8,true));
 const s=d.planSurgery(a.caseId,"2026-11-11","فرهیختگان","اسلیو");prepareOperation(d,a.caseId);d.completeSurgery(s.id,"2026-11-11");
 const f=d.state.followups.find(f=>f.days===14);f.status="done";
 assert.equal(d.mizitoChecklist(a.caseId)[8].done,true);assert.equal(d.mizitoChecklist(a.caseId)[8].followupId,f.id);
});

test("random tie-breaking keeps source allocation equal and intake metadata intact",()=>{
 const d=createModel(()=>new Date("2026-11-15T10:00:00Z"),()=>0.99);
 for(const p of d.people)d.ingest(p.id,"دایرکت اینستا",d.owners[0],"surgery",p.id,{bmi:32,note:"شرح ورودی",receivedDate:"2026-11-14"});
 assert.equal(d.state.leads[0].owner,d.owners[1]);
 for(const owner of d.owners)assert.equal(d.state.leads.filter(l=>l.owner===owner).length,3);
 assert.equal(d.state.leads[0].intakeNote,"شرح ورودی");assert.equal(d.state.leads[0].receivedDate,"2026-11-14");
});
test("site and Instagram BMI strictly below 32 routes to shared ampoule, blank and 32 do not",()=>{
 const d=create();
 const low=d.ingest(d.people[0].id,"فرم سایت",d.owners[0],"surgery",d.people[0].id,{bmi:31.9}).lead;
 assert.equal(low.service,"ampoule");assert.equal(low.requestedService,"surgery");assert.equal(low.owner,"مسئول آمپول");
 assert.equal(d.ingest(d.people[1].id,"دایرکت اینستا",d.owners[0],"surgery",d.people[1].id,{bmi:32}).lead.service,"surgery");
 assert.equal(d.ingest(d.people[2].id,"فرم سایت",d.owners[0],"surgery",d.people[2].id,{bmi:""}).lead.service,"surgery");
 assert.equal(d.ingest(d.people[3].id,"تماس مستقیم",d.owners[0],"surgery",d.people[3].id,{bmi:25}).lead.service,"surgery");
 assert.throws(()=>d.ingest(d.people[4].id,"فرم سایت",d.owners[0],"surgery",d.people[4].id,{bmi:0}));
 assert.equal(d.state.intakes.length,4);
});
test("a changed BMI in a duplicate never silently moves the original owner or service",()=>{
 const d=create(),p=d.people[0].id,original=d.ingest(p,"فرم سایت",d.owners[0],"surgery",p,{bmi:35,note:"اصلی"}).lead;
 const r=d.ingest(p,"دایرکت اینستا",d.owners[1],"surgery",p,{bmi:30,note:"تکراری"});
 assert.equal(r.duplicate,true);assert.equal(r.lead.id,original.id);assert.equal(r.lead.service,"surgery");assert.equal(r.lead.owner,d.owners[0]);assert.equal(r.lead.intakeNote,"اصلی");assert.equal(d.state.leads.length,1);
});
test("Abdollahi claims ampoule under the same canonical owner used by bookings",()=>{
 const d=create(),l=d.ingest(d.people[0].id,"فرم سایت",d.owners[0],"ampoule").lead;
 d.claimAmpoule(l.id,"عبداللهی");assert.equal(l.owner,"مسئول آمپول");assert.throws(()=>d.claimAmpoule(l.id,d.owners[0]));
 d.consult(l.id,"نوبت کلینیک",{height:"",weight:"",insurance:"ثبت نشده",supplementary:"ثبت نشده",note:"تماس"});
 l.sheetData={"توضیحات":"اطلاعات جدول"};const a=d.book(input(d,{leadId:l.id,service:"ampoule",source:l.source,owner:l.owner}));d.setStatus(a.id,"arrived");
 assert.equal(d.state.cases[0].sheetData["توضیحات"],"اطلاعات جدول");
});
test("dated followups retain 48-hour intervals and invalid changes do not alter the queue",()=>{
 const d=create(()=>new Date("2026-11-15T10:00:00Z")),l=d.createLead(d.people[0].id,d.sources[0],d.owners[0],"surgery");
 d.consult(l.id,"نیاز به پیگیری",{height:"",weight:"",insurance:"ثبت نشده",supplementary:"ثبت نشده",note:"پیگیری"});
 d.setFollowupDate(l.id,"2026-11-20");const dates=d.state.salesFollowups.map(f=>f.dueAt);
 assert.equal(new Date(dates[1])-new Date(dates[0]),48*3600000);assert.equal(d.state.salesFollowups[0].scheduleType,"dated");
 assert.throws(()=>d.setFollowupDate(l.id,"2026-11-14"));assert.equal(d.state.salesFollowups[0].dueAt,dates[0]);
 d.consult(l.id,"نوبت کلینیک",{height:"",weight:"",insurance:"ثبت نشده",supplementary:"ثبت نشده",note:"رزرو"});assert.ok(d.state.salesFollowups.every(f=>f.status==="cancelled"));
});

// Reception form and electronic record (structure follows the current CRM's pages; synthetic data only).
function arrivedCase(d) { const a = d.book(input(d)); d.setStatus(a.id, "arrived"); return a; }
test("extended reception profile is validated and mirrored into the shared record", () => {
  const d = create(), a = arrivedCase(d);
  assert.throws(() => d.admit(a.id, "اولین مراجعه", "ثبت نشده", "ثبت نشده", { department: "جراحی", service: "ویزیت تغذیه" }));
  assert.throws(() => d.admit(a.id, "اولین مراجعه", "ثبت نشده", "ثبت نشده", { height: "9999" }));
  assert.throws(() => d.admit(a.id, "اولین مراجعه", "ثبت نشده", "ثبت نشده", { diabetes: "yes" }));
  assert.equal(d.state.receptions.length, 0);
  const r = d.admit(a.id, "اولین مراجعه", "دارد", "ثبت نشده", { department: "جراحی", service: "مشاوره جراحی", gender: "زن", city: "نمونه", height: "170", weight: "95", diabetes: true, surgeryHistory: "نمونه", meds: "نمونه دارو", heart: true });
  const c = d.state.cases[0];
  assert.equal(r.profile.service, "مشاوره جراحی"); assert.equal(c.medical["دیابت"], "دارد"); assert.equal(c.medical["سابقه جراحی"], "دارد");
  assert.equal(c.medical["داروهای مصرفی"], "نمونه دارو"); assert.equal(c.emr["بیماری قلبی"], "دارد"); assert.equal(c.emr.identity.city, "نمونه"); assert.equal(c.emr["وزن"], "95");
});
test("a later visit never downgrades a condition recorded earlier", () => {
  const d = create(), a = arrivedCase(d);
  d.admit(a.id, "اولین مراجعه", "ثبت نشده", "ثبت نشده", { allergy: true });
  const b = d.book(input(d, { time: "11:00" })); d.setStatus(b.id, "arrived");
  d.admit(b.id, "ویزیت پیگیری", "ثبت نشده", "ثبت نشده", { allergy: false, diabetes: false });
  assert.equal(d.state.cases[0].medical["حساسیت"], "دارد"); assert.equal(d.state.cases[0].medical["دیابت"], "ثبت نشده");
});
test("demo invoice arithmetic rejects impossible amounts and reports the remainder", () => {
  const d = create();
  assert.deepEqual(JSON.parse(JSON.stringify(d.computeInvoice({ amount: 5000000, centerDiscount: 500000, cash: 2000000, card: 1000000 }))).remaining, 1500000);
  for (const bad of [{ amount: 100, cash: 200 }, { amount: 100, centerDiscount: 150 }, { amount: 100, installment: 200 }, { amount: -1 }, { amount: 1.5 }, { amount: "abc" }, { amount: 100, note: "x".repeat(301) }])
    assert.throws(() => d.computeInvoice(bad));
  const a = arrivedCase(d);
  assert.throws(() => d.admit(a.id, "اولین مراجعه", "ثبت نشده", "ثبت نشده", { invoice: { amount: 100, cash: 200 } }));
  assert.equal(d.state.receptions.length, 0);
  assert.equal(d.admit(a.id, "اولین مراجعه", "ثبت نشده", "ثبت نشده", { invoice: { amount: 1000, cash: 400 } }).invoice.remaining, 600);
});
test("saving the electronic record is all-or-nothing", () => {
  const d = create(), a = arrivedCase(d), id = a.caseId;
  const medical = { "دیابت": "دارد", "چربی خون": "ثبت نشده", "حساسیت": "ثبت نشده", "سابقه جراحی": "ثبت نشده", "بیماری خاص": "ثبت نشده", "داروهای مصرفی": "", "هدف مراجعه": "هدف نمونه" };
  d.saveRecord(id, medical, { "بیماری قلبی": "ندارد", "سابقه بستری": "نمونه", "قد": "170", "وزن": "80" });
  const before = JSON.stringify(d.state.cases[0]);
  assert.throws(() => d.saveRecord(id, { ...medical, "دیابت": "ندارد" }, { "قد": "9999" }));
  assert.equal(JSON.stringify(d.state.cases[0]), before);
  assert.equal(d.state.cases[0].emr["سابقه بستری"], "نمونه");
});

test("call-center referrals reach the destination once and keep their origin", () => {
  const d = create(), p = d.people[0].id;
  const r = d.refer(p, "beauty", "کال‌سنتر · سلمانی", "درخواست مشاوره");
  assert.equal(d.refer(p, "beauty", "پشتیبانی · خوش‌سرور").id, r.id);
  assert.equal(d.state.referrals.length, 1); assert.equal(r.history.length, 2); assert.equal(r.from, "کال‌سنتر · سلمانی");
  assert.throws(() => d.refer(p, "finance", "کال‌سنتر"));
  assert.throws(() => d.closeReferral(r.id, " "));
  d.closeReferral(r.id, "نوبت مشاوره داده شد");
  assert.notEqual(d.refer(p, "beauty", "کال‌سنتر").id, r.id);
});

test("appointments carry a category; post-op only after a confirmed operation; cancel keeps its reason",()=>{
  const d=create();
  const a=d.book(input(d,{category:"therapeutic"}));assert.equal(a.category,"therapeutic");
  assert.throws(()=>d.book(input(d,{personId:d.people[1].id,category:"ampoule"})));
  assert.throws(()=>d.book(input(d,{personId:d.people[2].id,category:"postop",time:"11:00"})));
  assert.equal(d.book(input(d,{personId:d.people[3].id,service:"ampoule",time:"12:00"})).category,"ampoule");
  d.setStatus(a.id,"cancelled","سایر؛ بیمار سفر است");assert.equal(a.statusReason,"سایر؛ بیمار سفر است");assert.equal(a.exitReason,"سایر");assert.ok(a.history.at(-1).text.includes("بیمار سفر است"));
});
test("doctor sections validate options and the room books, moves and cancels the surgery plan",()=>{
  const d=create(),a=d.book(input(d));d.setStatus(a.id,"arrived");d.admit(a.id,"اولین مراجعه","ثبت نشده","ثبت نشده");const id=a.caseId;
  assert.throws(()=>d.saveDoctorSection(id,"surgeon",{"نتیجه ویزیت جراح":"شاید"}));
  d.saveDoctorSection(id,"heart",{"نتیجه مشاوره قلب":"بلامانع","یادداشت قلب":"نمونه","بیماری قلبی":"ندارد"});
  assert.equal(d.state.cases[0].doctor.heart["نتیجه مشاوره قلب"],"بلامانع");assert.equal(d.state.cases[0].emr["بیماری قلبی"],"ندارد");
  assert.throws(()=>d.saveRoom(id,{"قیمت":"۲۰۰ میلیون"}));
  d.saveRoom(id,{"نوع عمل":"اسلیو","نوبت عمل":"2026-12-01","بیمارستان":"عرفان نیایش","پشتیبان":"غفاری","قیمت":"250000000","وضعیت عمل":"نیاز به پیگیری"});
  assert.equal(d.state.surgeries.filter(s=>s.status==="planned").length,1);
  d.saveRoom(id,{"نوبت عمل":"2026-12-03"});
  assert.equal(d.state.surgeries.filter(s=>s.status==="planned")[0].date,"2026-12-03");assert.equal(d.state.surgeries.filter(s=>s.status==="cancelled").length,1);
  d.saveRoom(id,{"وضعیت عمل":"کنسل شده","علت تغییر عمل":"قیمت"});assert.equal(d.state.surgeries.filter(s=>s.status==="planned").length,0);
});

test("journey has seven requested sections and cosmetic work is not imposed on surgical patients",()=>{
 const d=create(),a=d.book(input(d)),t=d.timeline(a.journeyId);
 assert.deepEqual(Array.from(t.steps,s=>s.label),["کال سنتر","نوبت دهی","پذیرش و پرونده‌ها","مالی و قبل عمل","عمل","پشتیبانی","زیبایی"]);
 assert.equal(t.steps[6].skipped,true);assert.equal(t.steps[3].key,"preop");
});
test("monthly postoperative dates use Persian calendar months, including month-end clamping",()=>{
 const d=create(),parts=iso=>new Intl.DateTimeFormat("en-US-u-ca-persian",{year:"numeric",month:"2-digit",day:"2-digit",timeZone:"Asia/Tehran"}).formatToParts(new Date(iso+"T12:00:00Z")).filter(p=>["month","day","year"].includes(p.type)).map(p=>p.value).join("/");
 assert.equal(parts(d.addCalendarMonths("2026-03-21",3)),"04/01/1405");
 assert.equal(parts(d.addCalendarMonths("2026-03-21",1.5)),"02/16/1405");
 assert.equal(parts(d.addCalendarMonths("2025-03-20",12)),"12/29/1404");
 const a=d.book(input(d,{date:"2026-03-21"}));d.setStatus(a.id,"arrived");const s=d.planSurgery(a.caseId,"2026-03-21","فرهیختگان","اسلیو","غفاری");prepareOperation(d,a.caseId);d.completeSurgery(s.id,"2026-03-21");
 const visit=d.state.followups.find(f=>f.periodValue===3&&f.periodUnit==="months");assert.equal(visit.dueDate,"2026-06-22");assert.equal(visit.days,93);assert.equal(visit.owner,"غفاری");
 assert.equal(d.state.followups[0].periodUnit,"hours");assert.equal(d.state.followups[0].periodValue,72);
});
test("group postoperative booking is atomic, shares one slot and retains each patient's original salesperson",()=>{
 const d=create(()=>new Date("2026-11-16T12:00:00Z"));
 for(let i=0;i<2;i++){const a=d.book(input(d,{personId:d.people[i].id,owner:d.owners[i],time:i?"11:00":"10:00"}));d.setStatus(a.id,"arrived");const s=d.planSurgery(a.caseId,"2026-11-11","فرهیختگان","اسلیو");prepareOperation(d,a.caseId);d.completeSurgery(s.id,"2026-11-11");}
 const shared={...input(d,{date:"2026-11-20",time:"12:00"}),personIds:[d.people[0].id,d.people[1].id],category:"postop",createdFrom:"support",recordedBy:"غفاری"};
 const before=d.state.appointments.length;assert.throws(()=>d.bookGroup({...shared,personIds:[d.people[0].id,d.people[2].id]}));assert.equal(d.state.appointments.length,before);
 const booked=d.bookGroup(shared);assert.equal(booked.length,2);assert.equal(booked[0].groupId,booked[1].groupId);assert.equal(booked[0].recordedBy,"غفاری");assert.equal(booked[1].owner,d.owners[1]);
 assert.throws(()=>d.book({...shared,personId:d.people[0].id,personIds:undefined}));
 assert.throws(()=>d.bookGroup({...shared,date:"2026-11-21",recordedBy:""}));assert.equal(d.state.appointments.length,before+2);
});

test("unified room rejects invalid replacement dates without cancelling the current plan and protects confirmed handoff",()=>{
 const d=create(()=>new Date("2026-11-16T12:00:00Z")),a=d.book(input(d));d.setStatus(a.id,"arrived");d.admit(a.id,"اولین مراجعه","ثبت نشده","ثبت نشده");
 d.saveRoom(a.caseId,{"نوع عمل":"اسلیو","نوبت عمل":"2026-11-11","بیمارستان":"فرهیختگان","پشتیبان":"غفاری"});const s=d.state.surgeries[0];
 assert.throws(()=>d.saveRoom(a.caseId,{"نوبت عمل":"2026-99-30"}));assert.equal(s.status,"planned");assert.equal(d.state.surgeries.length,1);
 prepareOperation(d,a.caseId);d.completeSurgery(s.id,"2026-11-11");assert.throws(()=>d.saveRoom(a.caseId,{"پشتیبان":"خوش‌سرور"}));assert.equal(s.supportOwner,"غفاری");assert.ok(d.state.followups.every(f=>f.owner==="غفاری"));
});

test("configured surgery days gate reservation and cannot be removed while reserved",()=>{
 const d=create(),a=d.book(input(d));d.setStatus(a.id,"arrived");d.admit(a.id,"اولین مراجعه","ثبت نشده","ثبت نشده");
 assert.throws(()=>d.setSurgeryDay("2026-02-30"));assert.equal(d.state.surgeryScheduleEnabled,false);
 d.setSurgeryDay("2026-11-11");d.setSurgeryDay("2026-11-11");assert.equal(d.state.surgeryDays.length,1);
 assert.throws(()=>d.planSurgery(a.caseId,"2026-11-12","فرهیختگان","اسلیو"));assert.equal(d.state.surgeries.length,0);
 d.saveRoom(a.caseId,{"نوع عمل":"اسلیو","نوبت عمل":"2026-11-11","بیمارستان":"فرهیختگان","پشتیبان":"غفاری"});const s=d.state.surgeries[0];
 assert.throws(()=>d.saveRoom(a.caseId,{"نوبت عمل":"2026-11-12"}));assert.equal(s.status,"planned");
 assert.throws(()=>d.setSurgeryDay(s.date,false));assert.equal(d.operationQueue(s.date).length,1);
 d.cancelSurgery(s.id);d.setSurgeryDay(s.date,false);assert.equal(d.state.surgeryDays.length,0);assert.throws(()=>d.planSurgery(a.caseId,s.date,"فرهیختگان","اسلیو"));
});
function operatedFixture(){const d=create(()=>new Date("2026-11-16T12:00:00Z")),a=d.book(input(d));d.setStatus(a.id,"arrived");const s=d.planSurgery(a.caseId,"2026-11-11","فرهیختگان","اسلیو","غفاری");prepareOperation(d,a.caseId);d.completeSurgery(s.id,"2026-11-11");return {d,a,s};}
const contact=d=>({date:"2026-11-16",owner:"غفاری",callType:"خروجی",category:d.supportCategories[0],note:"تماس آزمایشی",nextAction:"",referral:"",referralResult:"",complete:false});
test("visit boards preserve source templates, move without completing, and advance after actual visit",()=>{
 const {d,a}=operatedFixture();assert.equal(d.visitBoardColumns.melika.length,9);assert.equal(d.visitBoardColumns.ima.length,7);
 assert.equal(d.visitBoardColumns.melika[4],"۶ ماهه فروردین تا خرداد (خانم خوش سرور)");assert.equal(d.visitBoardColumns.ima[6],"یکسال و یکسال به بالا");
 assert.equal(d.visitCards("melika")[0].column,0);assert.equal(d.visitCards("ima")[0].column,1);assert.equal(d.visitCards("ima","خوش‌سرور").length,0);
 d.setVisitColumn(a.caseId,"melika",4);assert.equal(d.visitCards("melika")[0].column,4);assert.ok(d.state.followups.every(f=>f.status==="open"));
 assert.throws(()=>d.setVisitColumn(a.caseId,"melika",100));
 for(const f of d.state.followups.slice(0,2))d.logSupport(f.id,{...contact(d),complete:true});
 assert.equal(d.visitCards("melika")[0].column,2);assert.equal(d.visitCards("ima")[0].column,2);
});
test("independent daily calls do not complete scheduled tasks and accept repeated calls after 72-hour completion",()=>{
 const {d,a}=operatedFixture(),f=d.state.followups[0];const independent=d.logDailyContact(a.caseId,{...contact(d),owner:"خوش‌سرور",complete:true});assert.equal(f.status,"open");assert.equal(independent.owner,"خوش‌سرور");assert.equal(independent.followupId,null);assert.equal(f.owner,"غفاری");
 d.logSupport(f.id,{...contact(d),complete:true});d.logDailyContact(a.caseId,contact(d));assert.equal(d.state.supportLogs.length,3);assert.equal(d.state.followups[1].status,"open");
 const before=d.state.supportLogs.length;assert.throws(()=>d.logDailyContact(a.caseId,{...contact(d),date:"2026-02-30"}));assert.equal(d.state.supportLogs.length,before);
 const b=d.book(input(d,{personId:d.people[1].id,time:"11:00"}));d.setStatus(b.id,"arrived");const row=d.logDailyContact(b.caseId,contact(d));assert.equal(row.followupId,null);assert.equal(row.daysAfter,null);assert.equal(row.owner,"غفاری");assert.equal(d.state.followups.length,8);
});

test("booking schedule: weekday rows make times and capacity; closed day has none; without a table the default times remain", () => {
  const d = createModel(() => new Date("2026-11-18T08:00:00Z"), () => 0);
  assert.ok(d.daySlots("2026-11-22").length > 0, "default times without a table");
  // 2026-11-22 = یکشنبه → weekday 1 (۰ شنبه)
  d.setBookingSchedule({ rows: [{ weekday: 1, doctor: "دکتر ایرانمنش", department: "جراحی", start: "16:00", end: "17:00", slot: 20, capacity: 2 }], closed: ["2026-11-29"] });
  assert.equal(JSON.stringify(d.daySlots("2026-11-22").map(x => x.time)), JSON.stringify(["16:00", "16:20", "16:40"]));
  assert.equal(d.daySlots("2026-11-22")[0].capacity, 2);
  assert.equal(d.daySlots("2026-11-23").length, 0, "no row for Monday");
  assert.equal(d.daySlots("2026-11-29").length, 0, "closed day");
  assert.throws(() => d.setBookingSchedule({ rows: [{ weekday: 1, doctor: "x", start: "17:00", end: "16:00" }] }), /ساعت/);
});
test("booking slots: a department row with another doctor and a looser department name still offers capacity",()=>{
  const d=create(()=>new Date("2026-12-01T08:00:00Z"));
  d.setBookingSchedule({rows:[{weekday:3,doctor:"دکتر نمونه",department:"تزریق آمپول",services:[],start:"16:00",end:"17:00",slot:30,capacity:1}],closed:[]});
  const tue="2026-12-01"; // سه‌شنبه
  assert.equal(d.daySlots(tue,{provider:"دکتر ایرانمنش",department:"آمپول"}).length,2);
  assert.equal(d.daySlots(tue,{provider:"دکتر ایرانمنش",department:"جراحی"}).length,0);
});
test("second phone: valid mobile stored, same-as-first and malformed rejected, empty clears", () => {
  const d = create(() => new Date("2026-12-05T08:00:00Z")), p = d.people[0]; p.phone = "09121112233";
  d.setPhone2(p.id, "۰۹۱۲۳۴۵۶۷۸۹"); assert.equal(p.phone2, "09123456789");
  assert.throws(() => d.setPhone2(p.id, p.phone), /یکی است/); assert.throws(() => d.setPhone2(p.id, "123"), /۱۱ رقمی/);
  d.setPhone2(p.id, ""); assert.equal(p.phone2, "");
});
test("reception invoice: card-to-card counts as paid and needs a destination account", () => {
  const d = create(() => new Date("2026-12-05T08:00:00Z"));
  assert.throws(() => d.computeInvoice({ amount: 10_000_000, cardToCard: 2_000_000 }), /حساب مقصد/);
  const v = d.computeInvoice({ amount: 10_000_000, cash: 3_000_000, cardToCard: 2_000_000, cardToCardAccount: "سامان – حساب کلینیک" });
  assert.equal(v.paid, 5_000_000); assert.equal(v.remaining, 5_000_000);
});

test('beauty walk-in reuses an existing booking and a reception amendment does not duplicate its invoice', () => {
  const d = create(() => new Date('2026-11-11T21:15:00Z'));
  const booking = { personId: d.people[0].id, service: 'beauty', department: 'زیبایی', recordedBy: 'پذیرش آزمایشی' };
  const ap = d.registerWalkIn(booking);
  assert.equal(ap.date, '2026-11-12');
  assert.equal(ap.status, 'arrived');
  assert.equal(d.registerWalkIn(booking).id, ap.id);
  d.receptionCatalog.services['زیبایی'].push({ name: 'خدمت آزمایشی دوم', code: 'QA' });
  const primary = d.receptionCatalog.services['زیبایی'][0].name;
  const r = d.admit(ap.id, 'اولین مراجعه', 'ثبت نشده', 'ثبت نشده', {
    department: 'زیبایی', service: primary, services: [primary, 'خدمت آزمایشی دوم'],
    invoice: { amount: 10000, cash: 10000, paymentMethod: 'نقدی' },
  });
  assert.equal(r.profile.services.length, 2);
  assert.throws(() => d.editBeautyReception(r.id, { service: primary, services: ['خدمت نامعتبر'] }));
  d.editBeautyReception(r.id, { service: primary, services: [] });
  assert.equal(r.profile.services.length, 1);
  assert.equal(d.state.receptions.length, 1);
  assert.equal(r.invoice.paymentMethod, 'نقدی');
  assert.equal(r.invoice.paid, 10000);
});
test("exit reasons: no-show, cancel and surgery cancel need a reason from the closed list", () => {
  const d = create();
  const a = d.book(input(d, {}));
  assert.throws(() => d.setStatus(a.id, "no_show"), /علت عدم حضور/);
  assert.throws(() => d.setStatus(a.id, "cancelled", "بیمار نخواست"), /علت لغو نوبت/);
  assert.equal(a.status, "booked");
  d.setStatus(a.id, "no_show", "مسافت؛ شهرستانی");
  assert.equal(a.exitReason, "مسافت"); assert.equal(a.statusReason, "مسافت؛ شهرستانی");
  assert.deepEqual([...d.exitReasons], ["قیمت", "ترس", "مسافت", "بیمه", "رقیب", "بی‌پاسخ", "زمان", "سایر"]);
});
test("lead sources: closed list with «نامشخص»; a custom source needs a valid name and is recorded", () => {
  const d = create();
  assert.ok(d.sources.includes("نامشخص"));
  assert.throws(() => d.createLead(d.people[0].id, "منبع آزاد", d.owners[0], "surgery"), /منبع معتبر نیست/);
  assert.throws(() => d.addSource("۱۲۳", "مدیر"), /فقط عدد/);
  assert.throws(() => d.addSource("فرم سایت", "مدیر"), /در فهرست هست/);
  assert.throws(() => d.addSource("نمایشگاه", ""), /ثبت‌کننده/);
  d.addSource("نمایشگاه  پاییز", "مدیر");
  assert.ok(d.sources.includes("نمایشگاه پاییز")); assert.equal(d.state.customSources[0].by, "مدیر");
  d.createLead(d.people[0].id, "نمایشگاه پاییز", d.owners[0], "surgery");
});
test("monthly targets: fixed metrics, validation, approve, empty = not set, change history", () => {
  const d = create();
  assert.equal(d.targetFor("1405/09", "کلینیک", "جمع عمل"), null);
  assert.throws(() => d.setTarget("1405/13", "کلینیک", "جمع عمل", { value: 40 }, "مدیر"), /ماه/);
  assert.throws(() => d.setTarget("1405/09", "کلینیک", "شاخص من", { value: 40 }, "مدیر"), /فهرست/);
  assert.throws(() => d.setTarget("1405/09", "کلینیک", "جمع عمل", { value: -1 }, "مدیر"), /نامنفی/);
  assert.throws(() => d.setTarget("1405/09", "کلینیک", "جمع عمل", { value: 4.5 }, "مدیر"), /صحیح/);
  assert.throws(() => d.setTarget("1405/09", "کال‌سنتر", "نرخ حضور", { value: 120 }, "مدیر"), /۱۰۰/);
  assert.throws(() => d.setTarget("1405/09", "کلینیک", "جمع عمل", { value: 40 }, ""), /ثبت‌کننده/);
  const t = d.setTarget("1405/09", "کلینیک", "جمع عمل", { value: "40" }, "مدیر");
  assert.equal(t.status, "پیشنهادی"); assert.equal(t.value, 40);
  d.approveTarget("1405/09", "کلینیک", "جمع عمل", "مدیر"); assert.equal(d.targetFor("1405/09", "کلینیک", "جمع عمل").status, "تأییدشده");
  d.setTarget("1405/09", "کلینیک", "جمع عمل", { value: 45, status: "تأییدشده" }, "مدیر");
  assert.equal(d.targetFor("1405/10", "کلینیک", "جمع عمل"), null); // ماه دیگر جدا است
  d.setTarget("1405/09", "کلینیک", "جمع عمل", { value: "" }, "مدیر"); assert.equal(d.targetFor("1405/09", "کلینیک", "جمع عمل"), null);
  assert.equal(JSON.stringify(d.state.targetHistory.map(h => [h.before, h.after])), JSON.stringify([[null, 40], [40, 40], [40, 45], [45, null]]));
  d.addTargetMetric("کلینیک", "هدف تعداد عمل اسلیو", "عمل", "مدیر"); d.setTarget("1405/09", "کلینیک", "تعداد عمل اسلیو", { value: 10 }, "مدیر");
  assert.throws(() => d.addTargetMetric("کلینیک", "تعداد عمل اسلیو", "عمل", "مدیر"), /هست/);
});
test("monthly targets: one-time sheet import is idempotent and sends unknowns to review", () => {
  const d = create(), rows = [
    { month: "1405-09", unit: "کلینیک", metric: "هدف تعداد عمل", value: "۴۰", note: "" },
    { month: "1405-09", unit: "آمپول", metric: "هدف تعداد بیمار", value: "120", note: "پیشنهاد Claude" },
    { month: "1405-09", unit: "تبلیغات", metric: "بودجه", value: "", note: "" },
    { month: "1405-09", unit: "کلینیک", metric: "بودجهٔ تبلیغات", value: "", note: "" },
    { month: "1405-09", unit: "کلینیک", metric: "هدف درآمد کل", value: "۱۲٬۵۰۰", measure: "میلیون تومان", note: "پیشنهاد Claude" },
    { month: "1405-09", unit: "کال سنتر", metric: "هدف تعداد نوبت مطب", value: "90", measure: "عدد", note: "" },
  ];
  const a = d.importTargets(rows, "مدیر");
  assert.deepEqual([a.imported, a.empty, a.review.length], [4, 1, 1]);
  assert.equal(d.targetFor("1405/09", "کلینیک", "درآمد کل").value, 125_000_000_000); // ۱۲٬۵۰۰ میلیون تومان = ۱۲۵ میلیارد ریال
  assert.equal(d.targetFor("1405/09", "کال‌سنتر", "نوبت مطب").value, 90);
  assert.equal(d.targetFor("1405/09", "کلینیک", "جمع عمل").status, "تأییدشده");
  assert.equal(d.targetFor("1405/09", "آمپول", "تعداد خدمت‌گیرنده").status, "پیشنهادی");
  const b = d.importTargets(rows, "مدیر"); assert.deepEqual([b.imported, b.existing], [0, 4]); assert.equal(d.state.targets.length, 4);
});

test("a patient can enter surgery coordination directly and reach the first support contact", () => {
  const day = "2026-11-11", d = create(() => new Date(day + "T15:00:00Z"));
  d.state.financeWorkflow = true;
  const id = { name: "بیمار آزمایشی قوتی", phone: "۰۹۱۲۰۰۰۰۰۲۵" };
  assert.throws(() => d.registerRoomPatient({ ...id, phone: "123" }, "قوتی"));
  const c = d.registerRoomPatient(id, "قوتی");
  assert.equal(d.registerRoomPatient(id, "قوتی"), c);
  assert.equal(d.state.appointments.length + d.state.receptions.length + d.state.leads.length, 0);
  const s = d.planSurgery(c.id, day, "فرهیختگان", "اسلیو", "غفاری");
  assert.match(d.operationQueue(day)[0].warn, /مالی عمل ثبت نشده/);
  assert.throws(() => d.recordDoctor(s.id, { members: [], items: [], noEquipment: true }));  // کادر خالی هنوز رد می‌شود
  d.saveSurgeryFinance(s.id, financeInput());
  assert.equal(d.operationQueue(day)[0].ready, true);
  assert.throws(() => d.completeSurgery(s.id, day), /تجهیزات/);
  d.recordDoctor(s.id, { members: [d.doctorCatalog.members[0]], items: [], noEquipment: true });
  d.completeSurgery(s.id, day);
  const f = d.state.followups.find(x => x.periodUnit === "hours");
  const contact = { date: f.dueDate, callType: "خروجی", category: "تماس ۷۲ ساعت/تماس معرفی",
    note: "تماس آزمایشی", nextAction: "", referral: "", referralResult: "", complete: true };
  assert.throws(() => d.logSupport(f.id, { ...contact, date: "2026-11-10" }), /قبل از عمل/);
  const log = d.logSupport(f.id, contact);
  assert.equal(log.owner, "غفاری");
  assert.equal(f.status, "done");
  assert.equal(d.state.followups.length, 8);
});

test("lead retries, missed appointment and rebooking lead to the same surgery and first contact", () => {
  const day = "2026-11-11", d = create(() => new Date(day + "T15:00:00Z"));
  d.state.financeWorkflow = true;
  const lead = d.createLead(d.people[0].id, d.sources[0], d.owners[0], "surgery");
  const consult = { insurance:"ثبت نشده", supplementary:"ثبت نشده", note:"تماس آزمایشی" };
  d.consult(lead.id, "بی‌پاسخ", consult);
  assert.equal(d.state.salesFollowups.filter(f => f.leadId === lead.id && f.status === "open").length, 3);
  d.consult(lead.id, "نوبت کلینیک", consult);
  const missed = d.book(input(d, { leadId:lead.id }));
  d.setStatus(missed.id, "no_show", d.exitReasons[0]);
  assert.equal(d.state.cases.length, 0);
  const a = d.book(input(d, { leadId:lead.id, time:"11:00" }));
  d.setStatus(a.id, "arrived");
  d.admit(a.id, "اولین مراجعه", "ثبت نشده", "ثبت نشده");
  const s = d.planSurgery(a.caseId, day, "فرهیختگان", "اسلیو", "غفاری");
  d.saveSurgeryFinance(s.id, financeInput());
  d.recordDoctor(s.id, { members:[d.doctorCatalog.members[0]], items:[], noEquipment:true });
  d.completeSurgery(s.id, day);
  const first = d.state.followups.find(f => f.surgeryId === s.id && f.periodUnit === "hours");
  const log = d.logSupport(first.id, { date:first.dueDate, callType:"خروجی", category:d.supportCategories[0],
    note:"تماس آزمایشی", nextAction:"", referral:"", referralResult:"", complete:true });
  assert.equal(log.caseId, a.caseId);
  assert.equal(d.state.cases.length, 1);
});

test("doctor-entered surgery completes despite missing finance and documents; gaps stay as warnings and clear when filled", () => {
  const day = "2026-11-11", d = create(() => new Date(day + "T15:00:00Z"));
  d.state.financeWorkflow = true;
  const c = d.registerRoomPatient({ name: "بیمار آزمایشی نقص", phone: "۰۹۱۲۰۰۰۰۰۲۶" }, "قوتی");
  const s = d.planSurgery(c.id, day, "فرهیختگان", "اسلیو", "غفاری");
  assert.equal(d.surgeryGaps(s).map(g => g.kind).sort().join(), "docs,finance");
  d.recordDoctor(s.id, { members: [d.doctorCatalog.members[0]], items: [], noEquipment: true });
  d.completeSurgery(s.id, day);
  assert.equal(s.status, "completed"); assert.equal(d.state.followups.length, 8);
  assert.equal(s.gapsAtCompletion.length, 2);
  assert.ok(c.history.some(h => /عمل با نقص تأیید شد/.test(h.text)));
  d.saveSurgeryFinance(s.id, financeInput());
  assert.equal(d.surgeryGaps(s).map(g => g.kind).join(), "docs");
  for (let i = 0; i < 8; i++) d.setMizitoTask(c.id, i, true);
  assert.equal(d.surgeryGaps(s).length, 0);
});
