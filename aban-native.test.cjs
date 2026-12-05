const fs=require('node:fs'),vm=require('node:vm'),test=require('node:test'),assert=require('node:assert/strict');
const source=fs.readFileSync(__dirname+'/js/10-demo-model.js','utf8'),ctx=vm.createContext({});vm.runInContext(source,ctx);
const make=()=>vm.runInContext('createClinicDemo(()=>new Date("2026-11-17T12:00:00Z"),()=>0)',ctx);
const hydrate=ctx.importAbanWorkflow;
const row=(id,stage,tab,key,fields)=>({id,stage,tab,caseKey:key,name:'بیمار آزمایشی '+key,phone:'شماره ساختگی',file:'test.xlsx',linkStatus:key.startsWith('P')?'phone_key':'manual_review_no_key',matchedDates:{'تاریخ':14050825},fields:Object.entries(fields).map(([header,value],column)=>({header,value,column,classification:'F'}))});
test('native import clears synthetic state and attaches real source values to command entities',()=>{
 const d=make();d.createLead(d.people[0].id,d.sources[0],d.owners[0],'surgery');const r=row('r1','sales','سلمانی','P1',{'منبع لید':'فرم سایت','تاریخ دریافت لید':'1405/08/25','نتیجه اولیه':'پیگیری','شرح مکالمه':'متن آزمایشی','تاریخ پیگیری':'1405/08/27'});
 hydrate(d,{records:[r]});assert.equal(d.people.length,1);assert.ok(!d.people[0].id.startsWith('demo-'));assert.equal(d.state.leads.length,1);const l=d.state.leads[0];assert.equal(l.owner,'سلمانی');assert.equal(l.sheetData['شرح مکالمه'],'متن آزمایشی');assert.equal(d.state.salesFollowups.length,3);
 d.consult(l.id,'نوبت کلینیک',{height:'170',weight:'90',insurance:'ثبت نشده',supplementary:'ثبت نشده',note:'تست'});const a=d.book({personId:l.personId,leadId:l.id,owner:l.owner,source:l.source,service:l.service,date:'2026-11-17',time:'10:00'});d.setStatus(a.id,'arrived');assert.equal(d.state.cases.length,1);d.admit(a.id,'اولین مراجعه','ثبت نشده','ثبت نشده');assert.equal(d.state.receptions.length,1);
});
test('support imports both owners and existing notes without fabricating a surgery or visit',()=>{
 const d=make();hydrate(d,{records:[row('1','support','خوش سرور','R1',{'تاریخ':'1405/08/25','نوع تماس':'خروجی','دسته‌بندی موضوع':'سایر','توضیح (علت تماس)':'یادداشت الف'}),row('2','support','غفاری','R2',{'تاریخ':'1405/08/25','نوع تماس':'ورودی','دسته‌بندی موضوع':'سایر','توضیح (علت تماس)':'یادداشت ب'})]});
 assert.equal(d.state.supportLogs.length,2);assert.equal(d.state.supportLogs[1].owner,'غفاری');assert.equal(d.state.supportLogs[1].note,'یادداشت ب');assert.equal(d.state.surgeries.length,0);assert.equal(d.state.followups.length,0);
 const c=d.state.cases[1];d.logDailyContact(c.id,{owner:'غفاری',date:'2026-11-17',callType:'خروجی',category:'سایر',note:'تماس جدید',nextAction:'',referral:'',referralResult:''});assert.equal(d.state.supportLogs.length,3);
});
test('month-only reservations and name-only identity remain unresolved instead of gaining false dates or matches',()=>{
 const d=make();hydrate(d,{records:[row('1','consult','Room','R1',{'تاریخ مراجعه':'1405/08/25','نوبت عمل':'8.0E0','نوع عمل':'اسلیو'}),row('2','sales','سلمانی','P1',{'منبع لید':'فرم سایت'})]});
 assert.equal(d.people.length,2);assert.equal(d.state.cases[0].importedSurgeryMonth,8);assert.equal(d.state.cases[0].room['نوبت عمل'],undefined);assert.equal(d.state.surgeries.length,0);assert.equal(d.state.receptions.length,0);const p=d.timeline(d.state.journeys.find(j=>j.personId===d.state.cases[0].personId).id);assert.equal(p.steps[p.current].key,'preop');
});
test('imported item consumption does not confirm the operation or choose an unsupported supporter',()=>{
 const d=make();hydrate(d,{records:[row('1','doctor','مصرف اقلام جراحی','R1',{'تاریخ عمل/مصرف':'1405/08/25','نوع عمل':'اسلیو','بیمارستان':'فرهیختگان','لیگاشور':'1.0E0'})]});const s=d.state.surgeries[0];assert.equal(s.status,'planned');assert.equal(s.doctorRecord.items[0].quantity,1);assert.equal(s.supportOwnerUnverified,true);assert.equal(d.state.followups.length,0);assert.throws(()=>d.completeSurgery(s.id,'2026-11-16'));
});
test('source owner is preserved and only unassigned incoming leads receive a marked test allocation',()=>{
 const d=make();hydrate(d,{records:[row('1','sales','سلمانی','P1',{'منبع لید':'دایرکت اینستا'}),row('2','lead','لید ستایش','P1',{'درخواست':'جراحی','BMI':'31'}),row('3','lead','لید ستایش','P2',{'درخواست':'جراحی','BMI':'35'}),row('4','lead','لید ستایش','P3',{'درخواست':'آمپول','BMI':'31'})]});
 assert.equal(d.state.leads[0].owner,'سلمانی');assert.equal(d.state.leads[0].service,'surgery');const incoming=d.state.leads.find(l=>l.assignmentIsLocalTest);assert.ok(d.owners.includes(incoming.owner));const amp=d.state.leads.find(l=>l.service==='ampoule');assert.equal(amp.owner,'مسئول آمپول');
});
test('an incomplete imported appointment can be completed through the original reschedule command',()=>{
 const d=make();hydrate(d,{records:[row('1','sales','سلمانی','P1',{'منبع لید':'فرم سایت','تاریخ نوبت':'1405/08/25','نتیجه اولیه':'نوبت مطب جراحی'})]});const a=d.state.appointments[0];assert.equal(a.provider,'');assert.equal(a.time,'');d.reschedule(a.id,{personId:a.personId,source:a.source,owner:a.owner,service:a.service,leadId:a.leadId,date:'2026-11-17',time:'10:00',provider:'دکتر ایرانمنش'});assert.equal(a.provider,'دکتر ایرانمنش');assert.equal(a.time,'10:00');
});
test('source enum options remain selectable and source-completed status never bypasses confirmation',()=>{
 const d=make();hydrate(d,{records:[row('1','consult','Room','R1',{'تاریخ مراجعه':'1405/08/25','نوع عمل':'مینی بایپس/ کیسه صفرا','پشتیبان':'اخلاقی','نوع بیمه':'تامین اجتماعی','وضعیت عمل':'عمل شده'})]});assert.ok(d.surgeryTypes.includes('مینی بایپس/ کیسه صفرا'));assert.ok(d.supportOwners.includes('اخلاقی'));assert.ok(d.roomChoices['نوع بیمه'].includes('تامین اجتماعی'));assert.equal(d.state.cases[0].importedReportedStatus,'عمل شده');assert.equal(d.state.cases[0].room['وضعیت عمل'],undefined);assert.equal(d.state.surgeries.length,0);assert.equal(d.state.followups.length,0);
});
test('manual matching connects support history to a chosen identity without a name-based automatic merge',()=>{
 const d=make();hydrate(d,{records:[row('1','support','غفاری','R1',{'تاریخ':'1405/08/25','توضیح (علت تماس)':'یادداشت منبع'}),row('2','sales','سلمانی','P1',{'منبع لید':'فرم سایت'})]});
 const c=d.state.cases[0],target=d.state.leads[0].personId,linked=ctx.linkImportedCase(d,c.id,target);assert.equal(linked.personId,target);assert.equal(d.state.supportLogs[0].caseId,linked.id);assert.equal(d.state.supportLogs[0].note,'یادداشت منبع');assert.equal(linked.owner,'سلمانی');assert.equal(d.state.importLinks.length,1);
});
test('manual matching rejects conflicting plans before mutating either case',()=>{
 const d=make();hydrate(d,{records:[row('1','consult','Room','R1',{'نوع عمل':'اسلیو'}),row('2','consult','Room','P1',{'نوع عمل':'فتق'})]});const [a,b]=d.state.cases;assert.throws(()=>ctx.linkImportedCase(d,a.id,b.personId));assert.equal(d.state.cases.length,2);assert.equal(a.room['نوع عمل'],'اسلیو');
});
test('explicit source attendance enters reception without inventing a CRM admission',()=>{
 const d=make();hydrate(d,{records:[row('1','sales','سلمانی','P1',{'منبع لید':'فرم سایت','تاریخ نوبت':'1405/08/25','نتیجه اولیه':'نوبت مطب جراحی','حضور در مطب':'بله'})]});assert.equal(d.state.appointments[0].status,'arrived');assert.ok(d.state.appointments[0].caseId);assert.equal(d.state.cases.length,1);assert.equal(d.state.receptions.length,0);const a=d.state.appointments[0];d.admit(a.id,'اولین مراجعه','ثبت نشده','ثبت نشده');assert.equal(d.state.receptions.length,1);
});

test('historical support cases appear before local surgery confirmation, retain unknown stages and accept explicit assignment',()=>{
 const d=make();hydrate(d,{records:[row('s1','support','غفاری','R1',{'تاریخ':'1405/08/25','توضیح (علت تماس)':'پیگیری ثبت‌شده'}),row('s2','support','خوش سرور','R2',{'تاریخ':'1405/08/25'})]});
 const cards=d.visitCards('melika');assert.equal(cards.length,2);assert.ok(cards.every(c=>c.column===-1&&!c.done&&c.dueDate===null&&c.sourceOnly));assert.equal(d.visitCards('melika','غفاری').length,1);
 const c=d.state.cases[0],before=JSON.stringify(d.state.visitPlacements);assert.throws(()=>d.setSupportAssignment(c.id,'melika',{owner:'غفاری',column:2,dueDate:'not-a-date'}));assert.equal(JSON.stringify(d.state.visitPlacements),before);
 d.setSupportAssignment(c.id,'melika',{owner:'غفاری',column:2,dueDate:'2026-11-18',note:'هماهنگی واقعی مسئول'});const changed=d.visitCards('melika').find(r=>r.caseId===c.id);assert.equal(changed.column,2);assert.equal(changed.dueDate,'2026-11-18');assert.equal(changed.done,false);assert.equal(d.state.surgeries.length,0);assert.equal(d.state.followups.length,0);assert.equal(d.visitCards('ima').some(r=>r.caseId===c.id),false);
});
test('historical support can reserve its own follow-up without manufacturing a confirmed operation or changing original sales ownership',()=>{
 const d=make();hydrate(d,{records:[row('s1','support','غفاری','R1',{'تاریخ':'1405/08/25'})]});const c=d.state.cases[0],a=d.book({personId:c.personId,source:c.source,owner:c.owner,service:c.service,date:'2026-11-18',time:'10:00',provider:'دکتر ایرانمنش',recordedBy:'غفاری',createdFrom:'support',category:'supportvisit',supportCaseId:c.id});
 assert.equal(a.category,'supportvisit');assert.equal(a.owner,c.owner);assert.equal(a.supportCaseId,c.id);assert.equal(d.state.surgeries.length,0);assert.equal(d.state.followups.length,0);
 assert.throws(()=>d.book({...a,personId:'another-person',time:'11:00'}));
});
test('live board templates keep duplicate column titles distinct and do not turn source tasks into surgeries',()=>{
 const d=make();hydrate(d,{records:[],supportBoardTemplates:{melika:{columns:[{id:'a',name:'برای انجام'},{id:'b',name:'انجام شده'},{id:'c',name:'انجام شده'},{id:'d',name:'2 هفته (خانم خوش سرور)'}]}}});assert.equal(d.visitBoardColumns.melika.length,4);assert.equal(d.visitBoardColumns.melika[1],d.visitBoardColumns.melika[2]);assert.equal(d.state.surgeries.length,0);
});
test('surgery deposits attach to the existing case without shifting ids; toman becomes rial; blanks are not zero',()=>{
 const base=[row('1','consult','Room','P1',{'تاریخ مراجعه':'1405/08/25','نوع عمل':'اسلیو'}),row('2','sales','سلمانی','P2',{'منبع لید':'فرم سایت'})];
 const before=make();hydrate(before,{records:base});const ids=x=>[x.people,x.state.cases,x.state.journeys].map(list=>list.map(r=>r.id));
 const fin=(id,key,f)=>({...row(id,'surgeryfinance','ثبت واریزی',key,f),matchedDates:{}});
 const d=make();hydrate(d,{records:[...base,
  fin('RF1','P1',{'بیمارستان':'فرهیختگان','نوع عمل':'اسلیو','جمع کل واریزی (تومان)':'1.3E8','تاریخ ۱':'1405/08/20','حساب ۱':'حساب آزمایشی','مبلغ تجهیزات ۱':'6.5E7','تاریخ ۴':'1405/08/21','مبلغ اور ۱':'6.5E7','وضعیت ثبت':'کامل'}),
  fin('RF2','NF1',{'نوع عمل':'فتق','جمع کل واریزی (تومان)':'5.0E7','تاریخ ۷':'1405/07/02','حساب ۷':'حساب آزمایشی','مبلغ ۷':'4.0E7'})]});
 ids(before).forEach((list,i)=>assert.deepEqual(ids(d)[i].slice(0,list.length),list,'existing ids keep their order and value'));
 const [a,b]=d.state.surgeryFinance;const c=d.state.cases.find(c=>c.id===a.caseId);
 assert.equal(c.room['نوع عمل'],'اسلیو');assert.equal(a.payments.length,2);assert.equal(a.payments[0].amount,650000000);assert.equal(a.sum,1300000000);assert.equal(a.control,'تطبیق');
 assert.equal(a.payments[1].missing.join(),'حساب');assert.equal(c.importedFinance,undefined,'deposits live outside the stored case');
 assert.equal(b.control,'مغایرت');assert.ok(b.newCase);const nc=d.state.cases.find(c=>c.id===b.caseId);assert.equal(nc.stage,'عمل شده');assert.ok(nc.id.startsWith('aban-fin-case-'));
 assert.equal(d.state.surgeries.length,0,'deposits never create an operation');
 const again=make();hydrate(again,{records:[...base,fin('RF2','NF1',{'مبلغ ۷':'4.0E7'})]});assert.equal(again.state.surgeryFinance[0].caseId,b.caseId,'stable id for a deposit-only case');
});
