"use strict";
// پیگیری پس از عمل و renderAll.

function openSupportCase(id) {
  supportEditorOpen=true;
  byId("daily-contact-mode").value="scheduled";
  setContext(journeyForCase(id)?.id);
  byId("demo-support-case-filter").value = id; byId("demo-support-filter").value = demo.state.surgeries.filter(s=>s.caseId===id&&s.status==="completed").at(-1)?.supportOwner || "all";byId("support-stage").value="all"; byId("demo-followup-filter").value = "open"; renderSupport(); navigateToView("postop");
}
let supportLogsAllMonth=false,supportEditorOpen=false;
function renderSupport() {
  const filters=byId("daily-contact-filters");filters.replaceChildren(dayControl("روز تماس",dailySupportDay,day=>{supportLogsAllMonth=false;dailySupportDay=day;byId("demo-support-date").value=day;renderSupport();}),action("همهٔ تماس‌های آبان",()=>{supportLogsAllMonth=true;renderSupport();},"text-button"));
  const oldFree=byId("support-free-case").value;options(byId("support-free-case"),demo.state.cases.map(c=>({id:c.id,name:person(c.personId)})),oldFree);

  const selectedCase = byId("demo-support-case-filter").value;
  const supportedCases = demo.state.cases;
  options(byId("demo-support-case-filter"), [{ id: "all", name: "همهٔ پرونده‌ها" }, ...supportedCases.map(c => ({ id: c.id, name: person(c.personId) }))], supportedCases.some(c => c.id === selectedCase) ? selectedCase : "all");
  const caseFilter = byId("demo-support-case-filter").value;
  const owner = byId("demo-support-filter").value; const status = byId("demo-followup-filter").value;
  const stage=byId("support-stage").value,tabs=byId("support-owner-tabs");tabs.replaceChildren();for(const who of demo.supportOwners){const count=demo.state.followups.filter(f=>f.owner===who&&f.status==="open"&&f.periodUnit==="hours").length;const button=action(`${who} · ${demo.state.importedAban?`${faDigits(demo.state.supportLogs.filter(r=>r.owner===who).length)} تماس ثبت‌شده · `:""}${faDigits(count)} تماس ۷۲ساعته`,()=>{byId("demo-support-filter").value=who;byId("demo-support-case-filter").value="all";byId("support-stage").value="72";renderSupport();},"bt-tab");button.setAttribute("aria-selected",String(owner===who));tabs.append(button);}
  const followups = demo.state.followups.filter(f => (caseFilter === "all" || f.caseId === caseFilter) && (owner === "all" || f.owner === owner) && (status === "all" || f.status === status) && (stage==="all" || (stage==="72"?f.periodUnit==="hours":f.periodUnit==="months")));
  const selected = byId("demo-support-task").value;
  options(byId("demo-support-task"), followups.map(f => { const c = demo.state.cases.find(c => c.id === f.caseId); return { id: f.id, name: `${person(c.personId)} · ${f.label} · ${f.dueDate} · ${f.owner}` }; }), selected);
  if (!followups.length) options(byId("demo-support-task"), [{ id: "", name: "پیگیری‌ای با این فیلتر وجود ندارد" }]);
  byId("demo-support-save").disabled = !followups.length;
  const root = byId("demo-support-context"); root.replaceChildren();
  if (!followups.length) root.append(el("p", "پس از تأیید انجام عمل در اتاق عمل، پرونده و برنامهٔ پیگیری اینجا ظاهر می‌شوند.", "panel demo-empty"));
  for (const caseId of [...new Set(followups.map(f => f.caseId))]) {
    const c = demo.state.cases.find(c => c.id === caseId);
    const s = demo.state.surgeries.find(s => s.id === followups.find(f => f.caseId === caseId).surgeryId);
    const r = demo.state.receptions.find(r => r.caseId === caseId);
    const card = el("article", undefined, "panel demo-record");
    card.append(el("h3", person(c.personId)), el("p", `منبع ${c.source} · مسئول فروش اولیه ${c.owner} · پشتیبان ${s.supportOwner}`), el("p", `${s.type} · ${s.location} · تاریخ انجام ${s.actualDate}`), el("p", `پذیرش ${r?.visit || "تکمیل نشده"}؛ بیمه ${r?.insurance || c.consultation?.insurance || "ثبت نشده"}`), action("پروندهٔ مشترک", () => openCase(c.id), "text-button"));
    if(s.doctorRecord)card.append(el("p",`اطلاعات تکمیلی اتاق عمل: ${s.doctorRecord.team} · ${s.doctorRecord.equipment} · تعداد ${s.doctorRecord.quantity}`));
    card.append(action("نوبت ویزیت فردی",()=>beginCaseBooking(c.id,"support"),"text-button"),action("نوبت ویزیت گروهی",()=>beginCaseBooking(c.id,"support","group"),"text-button"));
    const list = el("ul");
    for (const f of followups.filter(f => f.caseId === caseId)) list.append(el("li", `${f.label} · ${dateLabel(f.dueDate, "").split("،")[0]} · ${f.status === "done" ? "انجام‌شده" : "باز"}`));
    if(typeof supportExtras==="function")card.append(supportExtras(c)); // پشتیبانی: خرید محصول و ارجاع؛ چک‌لیست جراحی اینجا نمی‌آید
    card.append(list, el("p", "ویزیت‌های ماهانه بر اساس ماه تقویم شمسی از تاریخ عمل تنظیم می‌شوند؛ تماس ۷۲ ساعت و ویزیت دو هفته جدا هستند.", "data-message")); root.append(card);

  }
  syncDailyContactMode();
  const logs = byId("demo-support-logs"); logs.replaceChildren(el("h3", "سوابق تماس و پیگیری"));
  byId("demo-support-form").hidden=demo.state.importedAban&&!supportEditorOpen;
  if(demo.state.importedAban){
    const rows=demo.state.supportLogs.filter(r=>(owner==="all"||r.owner===owner)&&(caseFilter==="all"||r.caseId===caseFilter)&&(supportLogsAllMonth?r.date>=jalaliMonthStart(todayISO)&&r.date<=todayISO:r.date===dailySupportDay)).slice().reverse();
    const edit=(caseId,who)=>{supportEditorOpen=true;byId("daily-contact-mode").value="free";byId("support-free-case").value=caseId;byId("support-free-owner").value=who;byId("demo-support-form").hidden=false;setContext(journeyForCase(caseId)?.id);syncDailyContactMode();byId("demo-support-form").scrollIntoView({block:"center"});};
    logs.replaceChildren(el("h3",`سوابق تماس و پیگیری · ${faDigits(rows.length)} تماس`),action("ثبت تماس جدید",()=>edit(byId("support-free-case").value,owner==="all"?demo.supportOwners[0]:owner),"refresh-button"));
    const list=el('div',undefined,'support-contact-list');for(const row of rows)list.append(supportContactCard(row));if(!rows.length)list.append(el('p','تماسی با این فیلتر ثبت نشده است.','data-message'));logs.append(list);root.hidden=!followups.length;byId('view-postop').insertBefore(logs,root);return;
  }
  root.hidden=false;

  for (const row of demo.state.supportLogs.filter(r => (owner === "all" || r.owner === owner) && (caseFilter === "all" || r.caseId === caseFilter) && (supportLogsAllMonth?r.date>=jalaliMonthStart(todayISO)&&r.date<=todayISO:r.date===dailySupportDay)).slice().reverse()) {
    const c = demo.state.cases.find(c => c.id === row.caseId);
    const count = row.reportedDailyCount || demo.state.supportLogs.filter(r => r.caseId === row.caseId && r.date === row.date).length;
    const card = el("article", undefined, "panel demo-record");
    card.append(el("h4", `${person(c.personId)} · ${row.owner}`), el("p", `${row.date} · ${row.callType} · ${row.category} · ${row.daysAfter===null?"تماس مستقل":`${row.daysAfter} روز پس از عمل`}`), el("p", `تعداد تماس این پرونده در روز: ${count.toLocaleString("fa-IR")} · ${count > 1 ? "تماس تکراری" : "اولین تماس روز"}`));
    card.append(action("ثبت تماس برای همین بیمار",()=>{byId("daily-contact-mode").value="free";byId("support-free-case").value=c.id;byId("support-free-owner").value=row.owner;setContext(journeyForCase(c.id)?.id);syncDailyContactMode();byId("demo-support-form").scrollIntoView({block:"center"});},"text-button"));
    if(row.reportedDaysAfter)card.append(el("p",`فاصلهٔ عمل در منبع: ${row.reportedDaysAfter}`));
    for (const [title, value] of [["شرح", row.note], ["اقدام بعدی", row.nextAction], ["ارجاع", row.referral], ["نتیجهٔ ارجاع", row.referralResult]]) if (value) card.append(el("p", `${title}: ${value}`)); logs.append(card);
  }
}
function renderTimeline() {}
function renderNativeView(view){
 const renderers={patientfinance:renderPatientFinance,appointments:()=>{renderAppointments();renderBooking();},clinicday:renderClinicDay,reception:renderOperations,patientfiles:renderCases,saleswork:renderSalesWork,salesflow:()=>{renderLeads();renderIntakes();},doctors:renderDoctors,admitted:renderAdmitted,hospital:renderUnifiedRoom,doctor:()=>{renderDoctor();renderSurgeryCalendar();},postop:()=>{renderSupport();renderReferrals("support");},supportvisits:renderVisitBoard,instagramleads:renderSetayesh,surgeryleads:renderLeadQueues,ampoulepool:renderLeadQueues,demowalkthrough:renderWalkthrough,beautyentry:()=>renderReferrals("beauty"),overview:()=>document.dispatchEvent(new CustomEvent("clinic:demo-overview"))};
 if(operatorViews[view])renderOperatorSheets();else renderers[view]?.();
}
document.addEventListener('clinic:view',e=>{if(demo.state.importedAban&&operatorViews[e.detail])renderOperatorSheets();else if(demo.state.importedAban&&!['hospital','doctor','admitted','supportvisits','surgeryleads','ampoulepool','demowalkthrough'].includes(e.detail))renderNativeView(e.detail);});
function renderAll() { if(demo.state.importedAban){refreshReceptionChoices();renderSlots();renderContextBars();renderNativeView(document.querySelector('.view.active')?.id.replace('view-',''));return;}renderAppointments(); renderCases(); renderOperations(); renderLeads(); renderSlots(); renderSupport(); renderIntakes(); renderSalesWork(); renderDoctor(); renderContextBars(); renderWalkthrough(); renderOperatorSheets(); renderLeadQueues(); renderSetayesh(); renderReferrals("support"); renderReferrals("beauty"); renderDoctors(); renderBooking(); renderAdmitted(); renderUnifiedRoom(); renderSurgeryCalendar(); renderVisitBoard();renderPatientFinance(); }

let dailySupportDay=todayISO;
function openVisitResult(card){
  if(!card.nextFollowupId){openCase(card.caseId);return;}
  openSupportCase(card.caseId);byId("support-stage").value="all";byId("daily-contact-mode").value="scheduled";renderSupport();byId("demo-support-task").value=card.nextFollowupId;byId("demo-support-complete").checked=true;byId("demo-support-form").scrollIntoView({behavior:"smooth",block:"center"});
}
const supportBoardState={open:null,queue:'all',collapsed:new Set()};
function renderVisitBoard(){
  const root=byId('support-visit-board');if(!root)return;root.replaceChildren();const template=byId('support-board-template').value,owner=byId('support-board-owner').value,all=demo.visitCards(template,owner);
  let filters=byId('support-visit-filters');if(!filters){filters=el('div',undefined,'panel list-filters');filters.id='support-visit-filters';root.before(filters);}filters.replaceChildren();const label=el('label','فهرست'),queue=el('select');options(queue,[{id:'all',name:`همهٔ پرونده‌ها (${faDigits(all.length)})`},{id:'review',name:`نیازمند تعیین مرحله (${faDigits(all.filter(c=>c.needsReview).length)})`},{id:'today',name:'موعد امروز'},{id:'overdue',name:'عقب‌افتاده‌ها'},{id:'undated',name:'بدون موعد'}],supportBoardState.queue);label.append(queue);filters.append(label);queue.addEventListener('change',()=>{supportBoardState.queue=queue.value;supportBoardState.open=null;renderVisitBoard();});
  const current=all.find(c=>c.caseId===supportBoardState.open);if(current){root.append(supportCaseDetail(current,template));return;}
  const cards=all.filter(c=>supportBoardState.queue==='all'||supportBoardState.queue==='review'&&c.needsReview||supportBoardState.queue==='today'&&c.dueDate===todayISO&&!c.done||supportBoardState.queue==='overdue'&&c.dueDate&&c.dueDate<todayISO&&!c.done||supportBoardState.queue==='undated'&&!c.dueDate);
  const groups=[...demo.visitBoardColumns[template].map((title,index)=>({title,index})),{title:'نیازمند تعیین مرحله · سوابق واردشده',index:-1}];
  // Incoming historical records stay visible, but never acquire a fabricated Mizito stage or visit date.
  if(cards.some(c=>c.needsReview)){const last=groups.pop();groups.unshift(last);}
  // نمای فشرده: نوار شمارش ستون‌ها (کلیک = فقط همان ستون)، ستون‌های خالی پنهان، ستون‌ها کنار هم
  const strip=el('div',undefined,'visit-strip');for(const {title,index}of groups){const n=cards.filter(c=>c.column===index).length;if(index<0&&!n)continue;const chip=action(`${title} · ${faDigits(n)}`,()=>{supportBoardState.column=supportBoardState.column===index?null:index;renderVisitBoard();},'visit-chip');chip.setAttribute('aria-pressed',String(supportBoardState.column===index));if(!n)chip.classList.add('empty');strip.append(chip);}
  strip.append(action(supportBoardState.showEmpty?'پنهان کردن ستون‌های خالی':'نمایش ستون‌های خالی',()=>{supportBoardState.showEmpty=!supportBoardState.showEmpty;renderVisitBoard();},'text-button'));root.append(strip);
  const board=el('div',undefined,'visit-board-grid');root.append(board);
  for(const {title,index}of groups){const own=cards.filter(c=>c.column===index);if(index<0&&!own.length)continue;if(supportBoardState.column!=null&&supportBoardState.column!==index)continue;if(!own.length&&!supportBoardState.showEmpty&&supportBoardState.column==null)continue;const column=el('section',undefined,index<0?'support-unassigned support-stage':'visit-column support-stage');column.dataset.column=index;
    const header=el('h3',title);header.append(el('span',faDigits(own.length),'tag neutral'));column.append(header);const list=el('div',undefined,'vertical-visit-list');list.dataset.column=index;column.append(list);
    for(const card of own){const node=el('article',undefined,'visit-card');node.dataset.caseId=card.caseId;node.dataset.personId=card.personId;const head=el('header'),info=el('div'),actions=el('div',undefined,'support-card-actions');info.append(action(person(card.personId),()=>{supportBoardState.open=card.caseId;renderVisitBoard();},'row-open'),el('p',`${card.owner} · ${card.dueDate?dayLabel(card.dueDate):'موعد ثبت نشده'}`));head.append(info,el('span',card.done?'ویزیت‌های ثبت‌شده تکمیل شده':card.needsReview?'نیازمند تعیین مرحله':card.dueDate&&card.dueDate<todayISO?'سررسید گذشته':'در حال پیگیری',`tag ${card.done?'success':card.needsReview?'neutral':'cc-tag-follow'}`));node.append(head);
      if(card.lastContact)node.append(el('p',`آخرین تماس: ${dayLabel(card.lastContact)} · ${faDigits(card.contactCount)} سابقه`));if(card.lastNote)node.append(el('p',card.lastNote,'support-note-preview'));
      const select=el('select');select.setAttribute('aria-label','مرحلهٔ پیگیری');options(select,[{id:'-1',name:'مرحله تعیین نشده'},...demo.visitBoardColumns[template].map((name,id)=>({id:String(id),name}))],String(card.column));select.addEventListener('change',()=>{try{demo.setVisitColumn(card.caseId,template,Number(select.value));renderVisitBoard();}catch(e){message('support-board-status',e.message,true);}});actions.append(select,action('پرونده و پیگیری',()=>{supportBoardState.open=card.caseId;renderVisitBoard();},'text-button'));
      if(card.nextFollowupId)actions.append(action('ثبت نتیجهٔ ویزیت',()=>openVisitResult(card),'text-button'));
      actions.append(action('نوبت ویزیت',()=>bookSupportVisitCard(card),'text-button'));node.append(actions);list.append(node);
    }
    if(!own.length)list.append(el('p','پرونده‌ای در این مرحله نیست.','data-message'));board.append(column);
  }
  if(!all.length)root.prepend(el('p','سابقه یا پروندهٔ پشتیبانی در این فیلتر نیست.','panel data-message'));
}
function bookSupportVisitCard(card){
 try{beginCaseBooking(card.caseId,'support');if(card.dueDate){bookingState.day=card.dueDate;bookingState.month=jalaliMonthStart(card.dueDate);byId('demo-date').value=card.dueDate;renderSlots();renderBooking();}}
 catch(e){message('support-board-status',e.message,true);}
}
function supportCaseDetail(card,template){
 const c=demo.state.cases.find(c=>c.id===card.caseId),root=el('article',undefined,'panel support-case-detail');root.append(action('بازگشت به فهرست',()=>{supportBoardState.open=null;renderVisitBoard();},'text-button cc-back'),el('h3',person(c.personId)),careSummary(c));
 const form=el('form',undefined,'bt-form'),grid=el('div',undefined,'bt-grid'),owner=el('select'),column=el('select'),date=el('input'),note=noteBox(demo.state.supportAssignments?.[template+':'+c.id]?.note||'');date.inputMode='numeric';date.placeholder='۱۴۰۵/۰۸/۲۶';date.value=card.dueDate?jalaliText(card.dueDate):'';
 options(owner,[{id:'',name:'پشتیبان را انتخاب کنید'},...demo.supportOwners],card.owner);options(column,[{id:'-1',name:'مرحله را انتخاب کنید'},...demo.visitBoardColumns[template].map((name,id)=>({id:String(id),name}))],String(card.column));grid.append(labelled('پشتیبان',owner),labelled('مرحلهٔ میزیتو',column),labelled('موعد هماهنگ‌شده',date),labelled('یادداشت پیگیری',note,true));const save=el('button','ثبت مرحله و موعد','refresh-button'),status=el('p',undefined,'data-message');save.type='submit';status.setAttribute('role','status');form.append(el('h4','مرحله و موعد ویزیت'),grid,save,status);form.addEventListener('submit',event=>{event.preventDefault();try{demo.setSupportAssignment(c.id,template,{owner:owner.value,column:Number(column.value),dueDate:date.value.trim()?parseSheetDate(date.value):null,note:note.value});renderVisitBoard();message('support-board-status','مرحله و موعد ثبت شد؛ انجام ویزیت تغییری نکرد.');}catch(e){status.textContent=e.message;status.classList.add('warning');}});root.append(form,action('نوبت‌دهی برای همین بیمار',()=>bookSupportVisitCard(card),'text-button'),supportContactForm(c,card.owner));
 const history=el('section',undefined,'support-contact-history');history.append(el('h4','سوابق تماس همین پرونده'));for(const log of demo.state.supportLogs.filter(l=>l.caseId===c.id).slice().reverse())history.append(supportContactCard(log,false));root.append(history,importedSourceDetails(c));return root;
}
function supportContactForm(c,who){
 const form=el('form',undefined,'bt-form inline-support-contact'),grid=el('div',undefined,'bt-grid'),inputs={};form.append(el('h4','ثبت تماس جدید'));
 for(const [key,title,choices]of [['owner','پشتیبان',demo.supportOwners],['callType','نوع تماس',['ورودی','خروجی','هپی‌کال']],['category','موضوع تماس',demo.supportCategories],['date','تاریخ تماس',null],['note','شرح تماس',null],['nextAction','اقدام بعدی',null],['referral','ارجاع (هپی‌کال)',null],['referralResult','نتیجه ارجاع',null]]){const field=choices?el('select'):['date'].includes(key)?el('input'):noteBox('');if(choices)options(field,choices,key==='owner'?who:choices[0]);if(key==='date'){field.value=jalaliText(todayISO);field.inputMode='numeric';}if(key==='note')field.required=true;field.dataset.contactField=key;inputs[key]=field;grid.append(labelled(title,field,['note','nextAction','referral','referralResult'].includes(key)));}
 const save=el('button','ثبت تماس','refresh-button'),status=el('p',undefined,'data-message');save.type='submit';status.setAttribute('role','status');form.append(grid,save,status);form.addEventListener('submit',event=>{event.preventDefault();try{const data=Object.fromEntries(Object.entries(inputs).map(([k,v])=>[k,v.value]));data.date=parseSheetDate(data.date);demo.logDailyContact(c.id,data);if(data.referral.trim())demo.refer(c.personId,'beauty','پشتیبانی · '+data.owner,data.referral,c.service);renderVisitBoard();message('support-board-status','تماس به همین پرونده اضافه شد.');}catch(e){status.textContent=e.message;status.classList.add('warning');}});return form;
}
function supportContactCard(log,editable=true){
 const c=demo.state.cases.find(c=>c.id===log.caseId),node=el('article',undefined,'support-contact-record');node.dataset.supportLog='true';node.dataset.supportLogId=log.id;node.dataset.caseId=c.id;node.dataset.personId=c.personId;const head=el('header');head.append(action(person(c.personId),()=>{byId('support-board-owner').value='all';supportBoardState.open=c.id;navigateToView('supportvisits');renderVisitBoard();},'row-open'),el('span',`${dayLabel(log.date)} · ${log.owner}`,'muted'));node.append(head,el('p',`${log.callType} · ${log.category}`));
 for(const [title,value]of [['شرح تماس',log.note],['اقدام بعدی',log.nextAction],['ارجاع',log.referral],['نتیجه ارجاع',log.referralResult],['فاصلهٔ عمل در منبع',log.reportedDaysAfter]])if(value)node.append(el('p',`${title}: ${value}`));
 if(editable)node.append(action('ثبت تماس برای همین بیمار',()=>{supportEditorOpen=true;byId('daily-contact-mode').value='free';byId('support-free-case').value=c.id;byId('support-free-owner').value=log.owner;byId('demo-support-form').hidden=false;syncDailyContactMode();byId('demo-support-form').scrollIntoView({block:'center'});},'text-button'));return node;
}
function syncDailyContactMode(){
  const free=byId("daily-contact-mode").value==="free";
  byId("support-free-case-label").hidden=!free;byId("support-free-owner-label").hidden=!free;byId("demo-support-task").disabled=free;byId("demo-support-task").closest("label").hidden=free;byId("demo-support-complete").disabled=free;
  if(free)byId("demo-support-complete").checked=false;
  byId("demo-support-save").disabled=free?!byId("support-free-case").value:!byId("demo-support-task").value;
}

document.addEventListener("clinic:view",event=>{if(event.detail==="patientfinance"&&!demo.state.importedAban)renderPatientFinance();});
