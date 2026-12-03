const fs=require('node:fs'),vm=require('node:vm'),test=require('node:test'),assert=require('node:assert/strict');
const context=vm.createContext({});vm.runInContext(fs.readFileSync(__dirname+'/js/10-demo-model.js','utf8'),context);
const model=fs.readFileSync(__dirname+'/js/44-finance-model.js','utf8').split('// BEGIN FINANCE MODEL')[1].split('// END FINANCE MODEL')[0];vm.runInContext(model,context);
const fixture=()=>({records:[],externalImport:{version:1,columns:[{project:'برنامه ویزیت ملیکا',board_id:'one',board_title:'دو هفته'}],tasks:[{id:'mizito-fixture',fields:{project:'برنامه ویزیت ملیکا',board:'دو هفته',title:'گروه آزمایشی',notes:'متن آزمایشی',assignee:''},view:'supportvisits',date:'2026-11-02',dueDate:'',checks:[{id:'c',text:'تماس',done:false}],phones:[],done:false}],crm:{
 'doctor-appointments':[{id:'a',identityKey:'person-one',name:'مراجع آزمایشی',phone:'09120000001',date:'2026-11-02',fields:{'سرویس و خدمات':'آمپول','وضعیت':'ویزیت شده','ساعت شروع':'۱۰:۳۰','نام کاربر':'پذیرش'}}],
 'reception-list':[{id:'r',identityKey:'person-one',name:'مراجع آزمایشی',phone:'09120000001',date:'2026-11-02',fields:{'بخش':'تزریق آمپول','خدمت':'اسپارتینا 2.5','مبلغ صورتحساب':'۱,۰۰۰','مبلغ پرداختی':'۷۰۰','مانده بدهی':'۳۰۰'}}],
 'surgery-appointments':[{id:'s',identityKey:'person-two',name:'بیمار آزمایشی دوم',phone:'09120000002',date:'2026-11-03',actualDate:'',fields:{'شرح عمل':'اسلیو','وضعیت':'تایید شده'}}],
 'club-history':[],factors:[],sanads:[]}}});
test('CSV encounters populate native appointment, reception and cashier and stay idempotent',()=>{
 const d=context.createClinicDemo(),p=fixture();context.importAbanWorkflow(d,p);
 assert.equal(d.people.length,2);assert.equal(d.state.receptions.length,1);assert.equal(d.state.appointments.length,1);assert.equal(d.state.appointments[0].time,'10:30');assert.equal(d.state.appointments[0].status,'arrived');
 const fin=context.createFinance(d,()=> '2026-11-24');context.hydrateAbanCsvFinance(d,fin);context.hydrateAbanCsvFinance(d,fin);assert.equal(fin.data.bills.length,1);assert.equal(fin.data.bills[0].remaining,300);
 const counts=[d.people.length,d.state.cases.length,d.state.appointments.length];context.importAbanWorkflow(d,p);assert.deepEqual([d.people.length,d.state.cases.length,d.state.appointments.length],counts);
});
test('approved operation appointment without actual date never fabricates a completed surgery or followups',()=>{
 const d=context.createClinicDemo();context.importAbanWorkflow(d,fixture());assert.equal(d.state.surgeries[0].status,'planned');assert.equal(d.state.followups.length,0);
 const fin=context.createFinance(d,()=> '2026-11-24'),n=fin.data.vouchers.length;fin.sync();assert.equal(fin.data.vouchers.length,n);
});
test('Mizito group task does not fabricate a patient; explicit linking retains source stage and checklist',()=>{
 const d=context.createClinicDemo();context.importAbanWorkflow(d,fixture());const t=d.state.importedWork[0];assert.equal(t.caseId,null);assert.equal(d.people.length,2);t.caseId=d.state.cases[0].id;context.attachAbanWorkToCase(d,t);
 assert.equal(d.state.supportBoardRecords.length,1);assert.equal(d.state.supportBoardRecords[0].column,0);assert.equal(d.state.supportBoardRecords[0].checklist[0].done,false);assert.ok(d.state.cases[0].sourceRefs.includes(t.id));
});
test('ambiguous phone does not select the first patient and unknown service is preserved',()=>{
 const p=fixture();p.externalImport.crm['doctor-appointments'][0].fields['سرویس و خدمات']='';p.externalImport.tasks[0].phones=['09120000001','09120000002'];const d=context.createClinicDemo();context.importAbanWorkflow(d,p);
 assert.equal(d.state.importedWork[0].caseId,null);assert.equal(d.state.appointments.find(a=>a.crmSource==='a').service,'unknown');
});
test('an explicit new operation confirmation resumes automation for an imported planned record',()=>{
 const d=context.createClinicDemo(()=>new Date('2026-11-24T12:00:00Z'));context.importAbanWorkflow(d,fixture());const s=d.state.surgeries[0],c=d.state.cases.find(c=>c.id===s.caseId);
 d.state.financeWorkflow=true;s.finance={};s.supportOwner='غفاری';s.doctorRecord={members:[],items:[]};
 d.state.appointments.push({id:'test-arrived',caseId:c.id,personId:c.personId,status:'arrived',date:'2026-11-03'});c.appointmentIds.push('test-arrived');d.state.receptions.push({caseId:c.id,appointmentId:'test-arrived'});
 d.completeSurgery(s.id,'2026-11-03');assert.equal(s.importedHistorical,false);assert.ok(d.state.followups.length>0);
});
test('dropdown arrows are not service names and a CRM reception can provide the missing department',()=>{
 const p=fixture(),r=p.externalImport.crm['doctor-appointments'][0];r.fields['سرویس و خدمات']='';r.fields['دیگر خدمات']='▼';r.departmentHint='تزریق آمپول';const d=context.createClinicDemo();context.importAbanWorkflow(d,p);assert.equal(d.state.appointments[0].service,'ampoule');
});
