"use strict";
// مرتب‌سازی نهایی ظاهر صفحه پس از هر تغییر DOM.

// Shared presentation rules; domain values, validation and saved records are untouched.
(() => {
  const formTitles={"demo-appointment-form":"زمان و خدمت","demo-reception-form":"اطلاعات پذیرش","demo-hospital-form":"برنامهٔ عمل","demo-lead-form":"دریافت لید","demo-support-form":"نتیجهٔ پیگیری","demo-doctor-form":"انتخاب بیمار"};
  function polishPortal(){
    for(const [id,title] of Object.entries(formTitles)){
      const form=document.getElementById(id);if(!form)continue;
      if(!form.dataset.sectioned){form.dataset.sectioned='true';if(!form.querySelector(':scope > h3')){const heading=document.createElement('h3');heading.textContent=title;form.prepend(heading);}}
    }
    for(const p of document.querySelectorAll('.view p:not([id]):not([role])')){
      if(/داده‌ها نمایشی|ساختار با تصاویر|گزینه‌های.*دمو|اطلاعات واقعی.*وارد|هویت واقعی|فقط برای مراجع ساختگی|نام فیلدها از|معادل دقیق ماه شمسی|طبقه‌بندی برای تطبیق|کارهای نمونهٔ این|کارهای نمونه این|از رزرو نوبت، تایملاین|چک‌لیست قوتی و قبل عمل نمونه|فقط کارهای همین مرحله|ساختار CRM وجود|انتقال در دمو دستی/.test(p.textContent))p.hidden=true;
    }
    for(const tag of document.querySelectorAll('.section-heading > .tag'))if(/دمو|نمایشی|ساختگی/.test(tag.textContent))tag.hidden=true;
    for(const context of document.querySelectorAll('.patient-context')){
      const paragraphs=Array.from(context.querySelectorAll(':scope > .data-message'));
      const automatic=paragraphs.slice(0,-1);
      if(automatic.length){const details=document.createElement('details'),summary=document.createElement('summary');details.className='auto-fields';summary.textContent='اطلاعات پرونده';details.append(summary,...automatic);context.append(details);}
    }
    const form=document.getElementById('demo-appointment-form');
    if(form){
      let auto=form.querySelector(':scope > .booking-auto-fields');
      if(!auto){auto=document.createElement('details');auto.className='auto-fields booking-auto-fields';const summary=document.createElement('summary');summary.textContent='اطلاعات منتقل‌شده از لید';const fields=document.createElement('div');fields.className='demo-fields';auto.append(summary,fields);form.append(auto);}
      let main=form.querySelector(':scope > .demo-fields'),target=auto.querySelector('.demo-fields');if(!main){main=document.createElement('div');main.className='demo-fields';form.prepend(main);}if(!target){target=document.createElement('div');target.className='demo-fields';auto.append(target);}
      for(const id of ['demo-person','demo-source','demo-owner','demo-service']){const input=document.getElementById(id),label=input?.closest('label');if(label && input.disabled && label.parentNode!==target)target.append(label);else if(label && !input.disabled && label.parentNode===target)main.prepend(label);}
      auto.hidden=!target.children.length;
    }
  }
  const originalPolish=polishPortal;polishPortal=()=>{originalPolish();enhanceActiveLists();};
  let scheduled=false;
  const observer=new MutationObserver(()=>{if(!scheduled){scheduled=true;requestAnimationFrame(()=>{observer.disconnect();polishPortal();scheduled=false;observe();});}});
  function observe(){observer.observe(document.querySelector('main'),{childList:true,subtree:true,attributes:true,attributeFilter:['disabled']});}
  polishPortal();observe();
})();

// Explicit local staging review. Operational demo data is never overwritten by this snapshot.
let abanSnapshot=null;
async function loadAbanReview(){
 const root=document.getElementById('aban-review-root'),status=document.getElementById('aban-status');
 if(!root)return;
 status.textContent='در حال دریافت اطلاعات محلی آبان…';
 try{
  if(!abanSnapshot){const response=await fetch('/api/aban-review',{cache:'no-store'});if(!response.ok)throw Error('برای بازبینی داده‌های واقعی، محیط محلی آبان را باز کنید: http://localhost:8002/#abanreview');abanSnapshot=await response.json();}
  root.replaceChildren();const records=abanSnapshot.records || abanSnapshot.state?.sourceRecords || [], summary=abanSnapshot.summary;
  const audit=el('details',undefined,'panel');
  audit.append(el('summary','وضعیت منابع و موارد نیازمند بررسی'),el('p',`${faDigits(summary.linkStatus.phone_conflict_review||0)} ردیف با تعارض نام/شماره و ${faDigits(summary.linkStatus.manual_review_no_key||0)} ردیف بدون کلید تماس معتبر؛ این موارد ادغام نشده‌اند.`));
  audit.append(dataTable(['فایل / تب','ردیف آبان','وضعیت'],summary.sources.map(x=>[`${x.file} / ${x.tab||''}`,faDigits(x.counts?.month_rows||0),x.status==='read_blocked'?'خواندن فایل ناموفق':x.status==='tab_missing_in_export'?'تب در خروجی موجود نیست':x.schemaDrift?'تغییر سرستون؛ تطبیق لازم است':'خوانده شد']),'منبعی نیست'));
  audit.append(el('p','داده‌های CRM و کارت‌های کامل میزیتو وارد نشده‌اند. مقصد طراحی‌شده به معنی تکمیل فرم اجرایی نیست.'));root.append(audit);
  status.textContent=`${faDigits(records.length)} ردیف منبع در آبان · بازبینی واقعی و فقط‌خواندنی؛ این ردیف‌ها هنوز به فرم‌های اجرایی دمو منتقل نشده‌اند.`;
  const filters=el('div',undefined,'panel list-filters'),search=el('input'),select=el('select'),results=el('div'),detail=el('article',undefined,'panel');detail.hidden=true;search.placeholder='جستجوی نام یا شماره';search.setAttribute('aria-label','جستجوی بیمار');options(select,[{id:'all',name:'همهٔ بخش‌ها'},...[...new Set(records.map(r=>r.stage))].map(stage=>({id:stage,name:({sales:'کال‌سنتر',lead:'ورودی لید',consult:'اتاق قوتی',doctor:'کادر و اقلام جراحی',support:'پشتیبانی',ampoule:'آمپول',beauty:'زیبایی'})[stage]||stage}))]);filters.append(search,select);root.append(filters,results,detail);
  const open=record=>{detail.hidden=false;detail.replaceChildren(el('h3',record.name||'نام ثبت نشده'),el('p',`تطبیق: ${record.linkStatus==='phone_key'?'کلید تماس مشترک':record.linkStatus==='phone_conflict_review'?'تعارض نام‌ها برای یک شماره؛ بررسی لازم است':'شناسه مشترک ندارد؛ بررسی دستی'}`));
   const same=records.filter(r=>r.caseKey===record.caseKey);for(const r of same){detail.append(el('h4',`${r.file} › ${r.tab} › ردیف ${faDigits(r.sourceRow)}`));detail.append(dataTable(['فیلد منبع','مقدار ثبت‌شده','مقصد طراحی‌شده'],r.fields.map(f=>[f.header,String(f.value),f.target||'مقصد تعیین نشده']),'داده‌ای نیست'));}detail.scrollIntoView({block:'start'});};
  const draw=()=>{const query=search.value.trim();const shown=records.filter(r=>(select.value==='all'||r.stage===select.value)&&(!query||r.name.includes(query)||(r.phone||'').includes(normalizeDigits(query))));results.replaceChildren(el('p',`${faDigits(shown.length)} ردیف؛ نمایش حداکثر ۱۰۰ ردیف اول`),dataTable(['بیمار','بخش / منبع','تطبیق','رویداد آینده'],shown.slice(0,100).map(r=>[action(r.name||'نام ثبت نشده',()=>open(r),'row-open'),r.tab,r.linkStatus==='phone_key'?'کلید تماس':r.linkStatus==='phone_conflict_review'?'تعارض شماره / نام':'نیازمند تطبیق',r.futureEvent?'دارد':'—']),'ردیفی با این فیلتر نیست'));};search.addEventListener('input',draw);select.addEventListener('change',draw);draw();
 }catch(e){status.textContent=e.message;root.replaceChildren();const a=el('a','باز کردن محیط محلی آبان','text-button');a.href='http://localhost:8002/#abanreview';root.append(a);}
}
document.addEventListener('clinic:view',e=>{if(e.detail==='abanreview'&&location.port!=='8002')loadAbanReview();});
if(location.hash==='#abanreview'&&location.port!=='8002')loadAbanReview();

// BEGIN ABAN SECTION MODEL
function createAbanSectionModel(sourceRecords){
 const drafts=new Map(),clean=v=>String(v??'').replace(/[ي]/g,'ی').replace(/ك/g,'ک').replace(/\u200c/g,' ').replace(/\s+/g,' ').trim();
 const records=()=>sourceRecords.map(r=>drafts.get(r.id)||r);
 const value=(r,label)=>r.fields.find(f=>clean(f.header)===clean(label))?.value??'';
 const isCall=r=>r.file==='فایل_کال_سنتر_نهایی مهر.xlsx';
 const dates=(r,names)=>Object.entries(r.matchedDates||{}).filter(([h])=>names.some(name=>clean(name)===clean(h))).map(([,date])=>date);
 const appointmentDates=r=>{
  const primary=dates(r,['تاریخ نوبت','تاریخ نوبت یا پیگیری بعدی (شمسی)']);
  return(primary.length?primary:dates(r,['تاریخ نوبت (عددی)'])).filter(d=>d>=14050801&&d<=14050830);
 };
 const qualifies=(r,view)=>{
  switch(view){
   case 'ccsalmani':return (isCall(r)||r.stage==='ampoule')&&clean(r.tab)==='سلمانی';
   case 'ccmohseni':return (isCall(r)||r.stage==='ampoule')&&clean(r.tab)==='محسنی پور';
   case 'ccampoule':return r.stage==='ampoule'&&r.tab==='عبداللهی';
   case 'instagramleads':return isCall(r)&&r.tab==='لید ستایش';
   case 'websiteintake':return isCall(r)&&['ICOS_ورودی_فرم','خام_فرم'].includes(r.tab);
   case 'surgeryleads':return isCall(r)&&r.tab==='تقسیم لید'&&!/آمپول|امپول/.test(String(value(r,'خدمت')));
   case 'ampoulepool':return (r.stage==='ampoule'&&r.tab==='ورودی خودکار آمپول')||(isCall(r)&&r.tab==='تقسیم لید'&&/آمپول|امپول/.test(String(value(r,'خدمت'))));
   case 'saleswork':return r.stage==='sales'&&dates(r,['تاریخ پیگیری','تاریخ پیگیری اولیه (عددی)','تاریخ پیگیری نهایی','تاریخ پیگیری نهایی (عددی)']).length>0;
   case 'appointments':case 'clinicday':return ['sales','ampoule'].includes(r.stage)&&appointmentDates(r).length>0;
   case 'reception':return r.stage==='sales'&&(Number(clean(value(r,'حضور در مطب')))==1||['بله','دارد','حاضر','حضور','حضور یافت','آمد','true'].includes(clean(value(r,'حضور در مطب')).toLowerCase()));
   case 'doctors':case 'admitted':return false; // A spreadsheet attendance flag is not a CRM admission.
   case 'hospital':return r.stage==='consult';
   case 'doctor':return r.stage==='doctor';
   case 'postop':case 'supportentry':return r.stage==='support'&&['خوش سرور','غفاری'].includes(clean(r.tab));
   case 'supportvisits':return false; // Contact notes are not confirmed visit appointments.
   case 'beautyentry':return r.stage==='beauty';
   case 'patientfiles':return true;
   default:return false;
  }
 };
 const rowsFor=view=>{
  const result=records().filter(r=>qualifies(r,view));
  if(view!=='patientfiles')return result;
  const grouped=new Map();for(const r of result)if(!grouped.has(r.caseKey))grouped.set(r.caseKey,r);return [...grouped.values()];
 };
 return {records,value,clean,dates,appointmentDates,rowsFor,qualifies,
  linked:r=>records().filter(other=>other.caseKey===r.caseKey),
  save:(id,changes)=>{const original=records().find(r=>r.id===id);if(!original)throw Error('ردیف پیدا نشد.');
   const fields=original.fields.map(f=>({...f,value:Object.hasOwn(changes,f.column)?changes[f.column]:f.value}));
   // Automatic/source-key fields can never be edited through a test form.
   for(const f of original.fields)if(Object.hasOwn(changes,f.column)&&['H','D','K','R'].includes(f.classification))throw Error('فیلد منتقل‌شده یا محاسباتی قابل ویرایش نیست.');
   const matchedDates={...original.matchedDates};
   for(const f of fields)if(Object.hasOwn(changes,f.column)&&f.header.includes('تاریخ')){
    const text=String(f.value).replace(/[۰-۹]/g,c=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(c)).replace(/[٠-٩]/g,c=>'٠١٢٣٤٥٦٧٨٩'.indexOf(c));
    const m=/^(14\d{2})[/-](\d{1,2})[/-](\d{1,2})$/.exec(text);
    if(text&&!m)throw Error('تاریخ را به شکل ۱۴۰۵/۰۸/۲۵ وارد کنید.');
    if(f.header==='تاریخ نوبت')delete matchedDates['تاریخ نوبت (عددی)'];
    if(m){const month=Number(m[2]),day=Number(m[3]);if(month<1||month>12||day<1||day>(month<=6?31:month<=11?30:29))throw Error('تاریخ معتبر نیست.');matchedDates[f.header]=Number(m[1])*10000+month*100+day;}else delete matchedDates[f.header];
   }
   const updated={...original,fields,matchedDates,localDraft:true};drafts.set(id,updated);return updated;
  }
 };
}
// END ABAN SECTION MODEL

// Use the original forms and model in the Aban environment; no parallel read-only UI.
// اجرای واقعی (کاربر واردشده) و محیط بازبینی :8002 هر دو همین مسیر را می‌روند؛ دمو هرگز.
let abanWorkflowLoading;
function loadAbanWorkflow(){
 if(!abanWorkflowLoading)abanWorkflowLoading=readAbanWorkflow().then(result=>{if(!result)abanWorkflowLoading=null;return result;});
 return abanWorkflowLoading;
}
function loadSalesBaseline(payload) {
  demo.people.splice(0, demo.people.length, ...payload.people);
  for (const [k,v] of Object.entries(payload.state)) {
    if (Array.isArray(demo.state[k]) && Array.isArray(v)) demo.state[k].splice(0, demo.state[k].length, ...v);
    else demo.state[k] = v;
  }
  for (const key of ["sources", "supportOwners", "surgeryTypes"]) demo[key].splice(0, demo[key].length, ...payload[key]);
  demo.roomChoices["نوع بیمه"] = payload.insurance;
  demo.services.unknown = "خدمت در CRM مشخص نشده"; demo.stages.unknown = ["برای بررسی"]; demo.appointmentCategories.unknown = "خدمت نامشخص";
  return {leads:demo.state.leads.length, people:demo.people.length};
}
async function readAbanWorkflow(){
 const notice=document.querySelector('.notice p');if(notice)notice.textContent='در حال اتصال اطلاعات آبان به گردش کار پنل…';
 try{
  // دادهٔ پایه بزرگ است؛ اگر اتصال وسط کار قطع شد، تا سه بار دوباره گرفته می‌شود.
  let payload=null;for(let attempt=1;attempt<=3&&!payload;attempt++){try{const response=await fetch('/api/aban-review',{cache:'no-store'});if(response.status===401)throw Error('برای دیدن اطلاعات بیماران وارد شوید.');if(!response.ok)throw Error('دادهٔ آبان دریافت نشد.');payload=await response.json();}catch(e){if(attempt===3||/وارد شوید/.test(e.message))throw e;if(notice)notice.textContent=`اتصال کند است؛ تلاش دوباره (${attempt+1} از ۳)…`;await new Promise(r=>setTimeout(r,2000*attempt));}}
  if(payload.externalImport&&typeof clearDemoSamples==='function')clearDemoSamples();
  const imported=payload.salesScoped ? loadSalesBaseline(payload) : importAbanWorkflow(demo,payload);demo.remapSupportOwners?.();demo.dedupeImported?.();if(typeof unifyPeople==='function')globalThis.unifyReport=unifyPeople(demo,unifyRoots());demo.state.sourceOverview=payload.summary.overview;
  if(payload.externalImport || payload.salesScoped){
   hydrateAbanCsvFinance(demo,fin);
   for(const [kind,records] of Object.entries(demo.state.sheetBeauty)) beauty.data[kind].splice(0,beauty.data[kind].length,...records);
   beautyState.view='all';
   contentData=payload.contentCalendar||null;
   hydrateAbanCatalogs(payload);
  }
  contextJourneyId=null;selectedCaseId=null;selectedJourneyId=null;editingId=null;bookingLeadId=null;roomCaseId=null;sheetDrafts.clear();
  for(const id of ['demo-person','demo-lead-person','demo-sheet-callcenter-person','demo-sheet-instagram-person'])options(byId(id),demo.people);
  for(const id of ['demo-source','demo-lead-source'])options(byId(id),demo.sources);
  for(const id of ['demo-hospital-type'])options(byId(id),demo.surgeryTypes);
  options(byId('demo-hospital-support'),demo.supportOwners);
  options(byId('support-free-owner'),demo.supportOwners);
  for(const id of ['demo-support-filter','support-board-owner'])options(byId(id),[{id:'all',name:'همه'},...demo.supportOwners]);
  for(const select of document.querySelectorAll('select'))if(Array.from(select.options).some(o=>o.value.startsWith('demo-person-')))options(select,demo.people);
  options(byId('demo-lead-filter'),[{id:'all',name:'همهٔ ورودی‌ها'},...demo.sources.map(name=>({id:name,name}))]);
  for(const view of Object.keys(operatorViews))ccView[view]={preset:'all',from:'',to:'',queue:'all',source:'all',open:null}; // همهٔ لیدهای کارشناس در همهٔ مرحله‌ها
  Object.assign(doctorsState,{preset:'all',from:'',to:'',status:'all',ready:true,open:null});
  dailySupportDay='2026-11-16';supportLogsAllMonth=true;byId('demo-support-date').value=todayISO;byId('daily-contact-mode').value='free';byId('demo-support-filter').value='all';byId('demo-support-case-filter').value='all';
  resetForm();
  if(payload.externalImport || payload.salesScoped){
   const days=demo.state.appointments.filter(a=>a.crmSource&&a.date>='2026-10-23'&&a.date<='2026-11-21').map(a=>a.date).sort(),last=days.at(-1)||'2026-11-21';
   bookingState.month=jalaliMonthStart('2026-11-01');bookingState.day=last;surgeryCalendarMonth=bookingState.month;roomCalendarMonth=bookingState.month;
   byId('demo-clinic-day').value=last;byId('demo-doctor-day').value=todayISO;admittedState.day=last;byId('view-appointments').dataset.mode='calendar';
   Object.assign(repState,{preset:'custom',from:'2026-10-23',to:'2026-11-21'});
   Object.assign(billState,{preset:'all',from:'',to:'',status:'all',open:null});
  }
  renderAll();renderAbanSourceWork();document.dispatchEvent(new CustomEvent("clinic:demo-overview"));
  if(notice)notice.textContent='اطلاعات واقعی آبان در گردش کار پنل · هر ثبت روی سرور ذخیره می‌شود و همکاران هم می‌بینند؛ شیت، سی‌آر‌ام و میزیتو تغییر نمی‌کنند.';
  byId('connection-label').textContent='آبان؛ گردش کار فعال';document.body.dataset.abanNative='ready';
  if(location.hash==='#abanreview')navigateToView('overview');
 return imported;
 }catch(error){if(notice)notice.textContent='اتصال دادهٔ آبان کامل نشد؛ صفحه را بازخوانی کنید.';document.body.dataset.abanNative='failed';globalThis.abanLoadError=String(error?.stack||error).slice(0,600);console.error('aban load',error);return null;}
}
if(location.port==='8002'||new URLSearchParams(location.search).get('aban')==='1405-08'){
 api('/api/auth/me').then(me=>{if(me.demo)loadAbanWorkflow();}).catch(()=>{});
}
function hydrateAbanCatalogs(payload){
 const catalog=payload.financeCatalog||{};
 for(const bank of catalog.banks||[]){
  if(!fin.banks.some(b=>b.name===bank))fin.saveBank({name:bank,bank,holder:'intermediary',hasCheque:false});
 }
 for(const name of catalog.parties||[]){
  if(!fin.parties.some(p=>p.name===name))fin.parties.push({id:'crm-party-'+fin.parties.length,type:'person',name,crmSource:true});
  if(!demo.receptionCatalog.counterparties.includes(name))demo.receptionCatalog.counterparties.push(name);
 }
 if(catalog.terminals?.length)demo.receptionCatalog.terminals.splice(0,demo.receptionCatalog.terminals.length,...catalog.terminals);
 options(rf('inv-terminal'),demo.receptionCatalog.terminals);
 options(rf('inv-counterparty'),demo.receptionCatalog.counterparties);
 syncAccountList();
}

// Original source work lives beside its destination queue. Cards are vertical,
// paginated and expanded lazily; large CRM exports never create thousands of
// hidden forms/options on every navigation.
const abanWorkState = new Map();
const abanLedgerViews = {
 'fin-receipts':['accounting-receipts'], 'fin-costs':['accounting-costs-payments'],
 'fin-vouchers':['sanads'], 'inv-factors':['factors'], 'sms':['sms-sent'], 'club':['club-history'],
 'billing':['reception-list'], 'patientaccount':['reception-list']
};
function renderAbanSourceWork() {
 // پنل خام CRM/میزیتو حذف شد: داده فقط در قالب‌های اصلی پنل (پذیرش، صندوق، بورد ویزیت، تغذیه، مشاوره) می‌نشیند.
 document.querySelectorAll('.aban-source-work').forEach(x=>x.remove());return;
 const view=document.querySelector('.view.active'),x=demo.state.externalSources;if(!view||!x)return;
 const name=view.id.replace('view-','');view.querySelector('.aban-source-work')?.remove();
 const crm=(abanLedgerViews[name]||[]).flatMap(k=>(x.crm[k]||[]).map(r=>({...r,kind:k})));
 const work=name==='supportvisits' ? (demo.state.importedWork||[]).filter(t=>t.view===name) : [];
 if(!work.length&&!crm.length)return;
 const st=abanWorkState.get(name)||{query:'',board:'all',page:0,open:null};abanWorkState.set(name,st);
 const root=el('section',undefined,'aban-source-work panel'),head=el('header',undefined,'cc-record-head');
 head.append(el('h3',work.length?'کارهای منتقل‌شده از میزیتو':'سوابق CRM · آبان ۱۴۰۵'),el('span',faDigits(work.length+crm.length),'tag neutral'));root.append(head);
 const bar=el('div',undefined,'list-filters'),search=el('input');search.type='search';search.placeholder='جست‌وجو در همهٔ فیلدهای منبع';search.setAttribute('aria-label','جست‌وجوی اطلاعات واردشده');search.value=st.query;bar.append(search);
 const board=el('select');options(board,[{id:'all',name:'همهٔ ستون‌ها'},...new Set(work.map(t=>t.fields.board))].map(v=>typeof v==='string'?{id:v,name:v}:v),st.board);if(work.length)bar.append(board);
 const normalize=v=>normalizeDigits(String(v||'')).replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/\u200c/g,' ').replace(/\s+/g,' ').trim().toLowerCase();
 let rows=[];const list=el('div',undefined,'vertical-visit-list'),foot=el('div',undefined,'list-filters');
 const download=action('خروجی اکسل',()=>{const headers=[...new Set(rows.flatMap(r=>Object.keys(r.fields)))];const blob=makeExcelWorkbook([{name:'آبان ۱۴۰۵',headers,rows:rows.map(r=>headers.map(h=>r.fields[h]||''))}]);const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='aban-'+name+'.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);},'text-button');bar.append(download);root.append(bar,list,foot);view.append(root);
 function draw(){
  const q=normalize(st.query);rows=[...work,...crm].filter(t=>(st.board==='all'||t.fields.board===st.board)&&(!q||normalize(Object.values(t.fields).join(' ')).includes(q)));
  st.page=Math.min(st.page,Math.max(0,Math.ceil(rows.length/25)-1));list.replaceChildren();foot.replaceChildren();
  for(const t of rows.slice(st.page*25,st.page*25+25)){
   const item=el('details',undefined,'support-stage'),title=t.fields.title||t.fields['نام بیمار']||[t.fields['نام'],t.fields['نام خانوادگی']].filter(Boolean).join(' ')||t.fields['نام مشتری']||t.fields['نوع فاکتور']||t.fields['نوع']||'سابقهٔ CRM';
   const summary=el('summary',undefined,'cc-record-head');summary.append(el('strong',title),el('span',t.fields.board||t.fields['شماره پذیرش']||t.fields['شماره فاکتور']||'', 'tag neutral'),el('small',[t.fields.project,t.date?jalaliText(t.date):'تاریخ در منبع مشخص نشده'].filter(Boolean).join(' · '),'muted'));item.append(summary);
   item.addEventListener('toggle',()=>{if(item.open&&!item.dataset.loaded){item.dataset.loaded='true';item.append(work.includes(t)?abanWorkEditor(t):dataTable(['فیلد','مقدار'],Object.entries(t.fields),'مقداری نیست.'));}});list.append(item);
  }
  if(!rows.length)list.append(el('p','موردی با این جست‌وجو پیدا نشد.','data-message'));
  const prev=action('قبلی',()=>{st.page--;draw();},'text-button'),next=action('بعدی',()=>{st.page++;draw();},'text-button');prev.disabled=st.page===0;next.disabled=(st.page+1)*25>=rows.length;
  foot.append(prev,el('span',`${faDigits(rows.length)} مورد · صفحهٔ ${faDigits(st.page+1)}`),next);
 }
 let timer;search.addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(()=>{st.query=search.value;st.page=0;draw();},150);});board.addEventListener('change',()=>{st.board=board.value;st.page=0;draw();});draw();
}
function abanWorkEditor(task) {
 const f=task.fields,form=el('form',undefined,'bt-form');
 const grid=section(form,'کار و چک‌لیست'),notes=el('textarea');notes.value=f.notes||'';notes.maxLength=20000;field(grid,'توضیحات',notes,true);
 const columns=demo.state.externalSources.columns.filter(c=>c.project===f.project),board=el('select');
 options(board,[{id:'',name:f.board||'ستون در خروجی مشخص نشده'},...columns.map(c=>({id:c.board_id,name:c.board_title}))],task.boardId||'');field(grid,'ستون پروژه',board);
 const date=dateInput(task.dueDate||'');field(grid,'موعد',date);
 field(grid,'مسئول در میزیتو',el('output',f.assignee||f.owner||'ثبت نشده'));
 const checks=el('div',undefined,'check-grid');for(const c of task.checks){const l=el('label'),i=el('input');i.type='checkbox';i.checked=c.done;i.dataset.checkId=c.id;l.append(i,document.createTextNode(c.text));checks.append(l);}field(grid,'چک‌لیست',checks,true);
 const status=el('select');options(status,[{id:'open',name:'باز'},{id:'done',name:'انجام‌شده'}],task.status);field(grid,'وضعیت کار',status);
 const link=el('select');options(link,[{id:'',name:'پروندهٔ بیمار را انتخاب کنید'},...demo.state.cases.map(c=>({id:c.id,name:person(c.personId)+' · '+demo.services[c.service]}))],task.caseId||'');field(grid,'اتصال تأییدشده به پرونده',link,true);
 const feedback=el('p',task.caseId?'به پروندهٔ بیمار متصل است.':'این کارت هنوز به پرونده متصل نشده؛ کارت گروهی را به یک بیمار نسبت ندهید.','data-message');
 const save=submitButton('ثبت تغییرات در پنل'),go=action('پروندهٔ بیمار',()=>{if(task.caseId)openCase(task.caseId);},'text-button');go.disabled=!task.caseId;actionsBar(form,save,go);form.append(feedback);
 form.addEventListener('submit',e=>{e.preventDefault();try{
  const due=readDate(date),newChecks=task.checks.map(c=>({...c,done:checks.querySelector(`[data-check-id="${c.id}"]`).checked}));
  if(status.value==='done'&&newChecks.some(c=>!c.done))throw Error('ابتدا چک‌لیست را کامل کنید.');
  const chosen=columns.find(c=>c.board_id===board.value);
  Object.assign(task,{dueDate:due,status:status.value,done:status.value==='done',checks:newChecks,caseId:link.value||null,personId:demo.state.cases.find(c=>c.id===link.value)?.personId||null,boardId:board.value});f.notes=notes.value;if(chosen)f.board=chosen.board_title;
  if(task.caseId){attachAbanWorkToCase(demo,task);go.disabled=false;}
  task.history.push({at:demo.now(),text:'کار واردشده در پنل ویرایش شد.'});feedback.textContent='ثبت شد. تغییرات این محیط با بازخوانی صفحه پاک می‌شوند.';
 }catch(error){feedback.textContent=error.message;feedback.classList.add('warning');}});
 const original=el('details',undefined,'auto-fields');original.append(el('summary','تمام فیلدهای منبع'),dataTable(['فیلد','مقدار'],Object.entries(f),'مقداری نیست.'));form.append(original);return form;
}
document.addEventListener('clinic:view',()=>renderAbanSourceWork());
