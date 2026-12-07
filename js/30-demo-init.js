"use strict";
// راه‌اندازی: پر کردن گزینه‌ها، رویدادها، بیماران نمونه، اولین renderAll. همیشه آخرین فایل دمو.

initReceptionForm();
options(byId("demo-person"), demo.people);
options(byId("demo-source"), demo.sources);
options(byId("demo-owner"), [...demo.owners,"مسئول آمپول","پذیرش"]);
options(byId("demo-service"), Object.entries(demo.services).map(([id, name]) => ({ id, name })));
options(byId("demo-lead-person"), demo.people);
options(byId("demo-lead-source"), demo.sources);
options(byId("demo-lead-owner"), demo.owners);
options(byId("demo-lead-service"), Object.entries(demo.services).map(([id, name]) => ({ id, name })));
options(byId("demo-lead-filter"), [{ id: "all", name: "همهٔ ورودی‌ها" }, ...demo.sources.map(name => ({ id: name, name }))]);
options(byId("demo-support-category"), demo.supportCategories);
options(byId("demo-intake-contact"),[{id:"auto",name:"همان مراجع"},...demo.people.map(p=>({id:p.id,name:`کلید ساختگی ${p.name}`}))]);
options(byId("demo-sheet-callcenter-person"),demo.people,demo.people[4].id);
options(byId("demo-sheet-instagram-person"),demo.people,demo.people[5].id);
function transferSheet(kind, schedule = false) {
  try {
    const form=kind==="instagram" ? instagramLeadForm : callCenterForm;
    const field=name=>Array.from(form.querySelectorAll("[name]")).find(f=>f.name===name)?.value || "";
    const personId=byId(kind==="instagram" ? "demo-sheet-instagram-person" : "demo-sheet-callcenter-person").value;
    const source=kind==="instagram" ? demo.sources[2] : field("منبع لید") || demo.sources[0];
    if(!demo.sources.includes(source))throw new Error("منبع این ردیف در فهرست منابع دمو نیست؛ منبع نباید به تماس مستقیم تبدیل شود.");
    if(kind==="instagram"){
      const request=field("درخواست"),service=/آمپول|امپول/.test(request)?"ampoule":/زیبایی/.test(request)?"beauty":"surgery";
      const r=demo.ingest(personId,source,demo.owners[0],service,personId,{bmi:normalizeDigits(field("BMI")),note:field("توضیحات"),receivedDate:parseSheetDate(field("تاریخ")) || todayISO});
      if(!r.duplicate)r.lead.intake=Object.fromEntries(["تاریخ","BMI","درخواست","توضیحات","فوریت","پیج","دایرکت پاسخ‌داده‌شده","کانال ورود"].map(f=>[f,field(f).slice(0,300)]));
      renderAll();navigateToView(r.lead.service==="ampoule"?"ampoulepool":"surgeryleads");message(r.lead.service==="ampoule"?"cc-pool-status":"cc-surgery-status",r.duplicate?"ورودی تکراری مشخص شد؛ مسئول و اطلاعات قبلی حفظ شدند.":"لید با اطلاعات ورودی در فهرست مربوط قرار گرفت.");return;
    }
    const owner=kind==="instagram" ? demo.owners[0] : callCenterOperator.value==="سلمانی" ? demo.owners[1] : demo.owners[0];
    const service=field("خدمت مورد نظر").includes("آمپول") ? "ampoule" : field("خدمت مورد نظر").includes("زیبایی") ? "beauty" : "surgery";
    let lead=demo.state.leads.find(l=>l.personId===personId && l.service===service);
    if(!lead)lead=demo.ingest(personId,source,owner,service,personId,{bmi:kind==="instagram"?normalizeDigits(field("BMI")):"",note:field(kind==="instagram"?"توضیحات":"شرح مکالمه")}).lead;
    else if(lead.source!==source || (service!=="ampoule" && lead.owner!==owner)){demo.ingest(personId,source,owner,service);renderAll();navigateToView("salesflow");message("demo-sales-status","تکراری احتمالی به مسئول قبلی نشان داده شد؛ مسئول تغییر نکرد.");return;}
    lead.intake=Object.fromEntries((kind==="instagram" ? ["تاریخ","BMI","درخواست","فوریت","پیج","دایرکت پاسخ‌داده‌شده","کانال ورود"] : ["تاریخ دریافت لید","نحوه آشنایی","خدمت مورد نظر"]).map(name=>[name,field(name).slice(0,300)]));
    if(kind==="instagram"){renderAll();navigateToView(lead.service==="ampoule"?"ampoulepool":"surgeryleads");return;}
    if(!lead.owner){renderAll();navigateToView("ampoulepool");return;}
    const note=field(kind==="instagram" ? "توضیحات" : "شرح مکالمه").slice(0,300);
    const result=schedule || field("نتیجه اولیه").includes("نوبت") ? "نوبت کلینیک" : "نیاز به پیگیری";
    demo.consult(lead.id,result,{height:field("قد"),weight:field("وزن"),insurance:["دارد","ندارد"].includes(field("بیمه پایه"))?field("بیمه پایه"):"ثبت نشده",supplementary:["دارد","ندارد"].includes(field("بیمه تکمیلی"))?field("بیمه تکمیلی"):"ثبت نشده",note});
    renderAll();byId("demo-lead-filter").value="all";byId("demo-sales-actor").value=lead.owner || "all";renderLeads();
    if(result==="نوبت کلینیک")beginBooking(lead);else navigateToView("salesflow");
    message("demo-sales-status","ردیف نمونه به همان مراجع ساختگی متصل شد؛ نام، شماره تماس و کد ملی از جدول خوانده یا منتقل نشد.");
  } catch(error){const target=kind==="instagram" ? "instagram-leads-status" : "callcenter-form-status";message(target,error.message,true);}
}
byId("demo-sheet-callcenter-transfer").addEventListener("click",()=>transferSheet("callcenter"));
byId("demo-sheet-instagram-transfer").addEventListener("click",()=>{
  const before=demo.state.leads.length,intakes=demo.state.intakes.length;transferSheet("instagram");
  if(demo.state.intakes.length===intakes && demo.state.leads.length===before)return;
  const dup=demo.state.leads.length===before;setayeshState.mode=null;setayeshState.open=null;renderSetayeshForm();renderSetayesh();navigateToView("instagramleads");
  message("setayesh-status",dup?"این ورودی تکراری بود؛ به مسئول قبلی نشان داده شد و لید تازه ساخته نشد.":"لید ثبت شد و به کال‌سنتر مسئول تحویل شد.",dup);
});
byId("setayesh-new").addEventListener("click",()=>{setayeshState.mode="new";setayeshState.open=null;renderSetayeshForm();renderSetayesh();});
byId("setayesh-cancel").addEventListener("click",()=>{setayeshState.mode=null;renderSetayesh();});
renderSetayeshForm();
callCenterFieldsContainer.addEventListener("change",event=>{if(event.target.name==="نتیجه اولیه" && event.target.value.includes("نوبت"))transferSheet("callcenter",true);});
options(byId("cc-site-person"),demo.people,demo.people[2].id);byId("cc-site-date").value=todayISO;
byId("cc-site-intake").addEventListener("submit",event=>{event.preventDefault();try{const r=demo.ingest(byId("cc-site-person").value,"فرم سایت",demo.owners[0],byId("cc-site-service").value,byId("cc-site-person").value,{bmi:byId("cc-site-bmi").value,note:byId("cc-site-note").value,receivedDate:byId("cc-site-date").value});renderAll();navigateToView(r.lead.service==="ampoule"?"ampoulepool":"surgeryleads");message(r.lead.service==="ampoule"?"cc-pool-status":"cc-surgery-status",r.duplicate?"این ورودی تکراری است؛ مسئول قبلی حفظ شد.":"لید سایت به فهرست مربوط وارد شد.");}catch(e){message("cc-site-status",e.message,true);}});
for(const [view,owner] of Object.entries(operatorViews)){
  byId(`${view}-toggle`).addEventListener("click",()=>{const on=byId(`${view}-table`).classList.toggle("show-automatic");byId(`${view}-toggle`).setAttribute("aria-expanded",String(on));});
  byId(`${view}-add`).addEventListener("click",()=>{(ccView[view] ||= {preset:"all",from:"",to:"",queue:"all",source:"all",open:null}).mode="new";ccView[view].open=null;renderOperatorSheets();});
}
resetForm();
byId("demo-appointment-form").addEventListener("submit", event => {
  event.preventDefault();
  const category = bookingState.category && (bookingState.category === "online" || categoryService(bookingState.category) === byId("demo-service").value) ? bookingState.category : undefined;
  const input = { personId: byId("demo-person").value, source: byId("demo-source").value, owner: byId("demo-owner").value, service: byId("demo-service").value, date: byId("demo-date").value, time: byId("demo-time").value, leadId: bookingLeadId,supportCaseId:bookingCaseId,provider:byId("demo-provider").value,department:byId("demo-department").value, category, recordedBy:session.user?.name || byId("booking-registrar").value,createdFrom:byId("booking-origin").value };
  try { const group=byId("booking-mode").value==="group";if(group&&byId("booking-person-mode").value==="new")throw Error("برای مراجع جدید نوبت فردی ثبت کنید.");if(group && editingId)throw new Error("جابجایی گروه را از رزرو جدید انجام دهید.");const result=group?demo.bookGroup({...input,category:"postop",service:"surgery",personIds:Array.from(byId("booking-members").selectedOptions).map(o=>o.value)}):null; const a=result?(result.find(a=>a.personId===input.personId)||result[0]):editingId ? demo.reschedule(editingId, input) : byId("booking-person-mode").value==="new" ? demo.bookDirectPatient(input,collectDirectIdentity()) : demo.book(input); if(input.category==="online"&&typeof pa==="object"){try{pa.openConsult(a.personId,input.leadId,"surgeon","نوبت‌دهی",`ویزیت آنلاین ${dayLabel(a.date)} ساعت ${faDigits(a.time)}`,a.date);}catch{}}refreshPeopleChoices(a.personId);resetForm(); bookingState.day = a.date; setContext(a.journeyId); renderAll(); renderBooking(); message("demo-appointment-status", `نوبت ${person(a.personId)} برای ${dayLabel(a.date)} ساعت ${faDigits(a.time)} ثبت شد؛ در روز مطب برای حضور دیده می‌شود.`); }
  catch (error) { message("demo-appointment-status", error.message, true); }
});
byId("booking-origin").addEventListener("change",()=>{byId("booking-registrar").value=({reception:"پذیرش آزمایشی",support:demo.supportOwners[0],callcenter:demo.owners[0]})[byId("booking-origin").value];});
byId("booking-mode").addEventListener("change",()=>{if(byId("booking-mode").value==="group"){if(bookingLeadId){byId("booking-mode").value="individual";message("demo-appointment-status","برای گروه بعد عمل از پشتیبانی یا رزرو مستقیم وارد شوید.",true);return;}bookingState.category="postop";byId("demo-service").value="surgery";}renderBooking();});
byId("support-stage").addEventListener("change",renderSupport);
byId("demo-new-booking").addEventListener("click",()=>{resetForm();byId("booking-person-mode").value="new";syncDirectBookingMode();renderSlots();renderBooking();byId("view-appointments").dataset.mode="booking";byId("demo-appointment-form").scrollIntoView({behavior:"smooth",block:"start"});});
byId("demo-cancel-edit").addEventListener("click", () => { resetForm(); message("demo-appointment-status", "تغییر نوبت لغو شد."); });
byId("demo-appointment-filter").addEventListener("change", renderAppointments);
byId("demo-case-filter").addEventListener("change", renderCases);
byId("demo-case-stage").addEventListener("change", renderCases);
byId("demo-hospital-date").value = todayISO;
byId("demo-support-date").value = todayISO;
function supportReferralFields() {
  for (const id of ["demo-support-referral", "demo-support-referral-result"]) { byId(id).disabled = byId("demo-support-calltype").value !== "هپی‌کال"; if (byId(id).disabled) byId(id).value = ""; }
}
byId("demo-support-calltype").addEventListener("change", supportReferralFields);
supportReferralFields();
for (const id of ["demo-date", "demo-person", "demo-time"]) byId(id).addEventListener("change", renderSlots);
byId("demo-service").addEventListener("change",()=>{byId("demo-department").value=departmentByService[byId("demo-service").value];if(bookingState.category && categoryService(bookingState.category)!==byId("demo-service").value)bookingState.category=null;byId("demo-provider").value=catalogDoctorFor(byId("demo-department").value) || "";renderSlots();renderBooking();});
byId("demo-reception-appointment").addEventListener("change",()=>{receptionDefaults();const a=demo.state.appointments.find(a=>a.id===byId("demo-reception-appointment").value);setContext(demo.state.journeys.find(j=>j.appointmentIds.includes(a?.id))?.id);});
byId("demo-hospital-case").addEventListener("change",()=>{renderHospitalContext();setContext(journeyForCase(byId("demo-hospital-case").value)?.id);});
byId("demo-lead-filter").addEventListener("change", renderLeads);
byId("demo-sales-actor").addEventListener("change",()=>{renderLeads();renderIntakes();});
byId("demo-sales-queue").addEventListener("change",renderSalesWork);byId("demo-sales-queue-owner").addEventListener("change",renderSalesWork);
byId("demo-advance-clock").addEventListener("click",()=>{clockOffset+=48*3600000;renderSalesWork();});
byId("demo-clinic-day").value=todayISO;
byId("demo-surgery-month").addEventListener("change",renderSurgeryMonth);
for(const button of document.querySelectorAll('[data-view="saleswork"]'))button.addEventListener("click",()=>{byId("demo-sales-queue").value=button.dataset.queue || "followups";renderSalesWork();});
byId("demo-doctor-day").value=todayISO;
for(const id of ["demo-doctor-day","demo-doctor-scope"])byId(id).addEventListener("change",()=>{renderDoctor();doctorSelection();});
byId("demo-doctor-surgery").addEventListener("change",doctorSelection);
for(const name of demo.doctorCatalog.members){const label=el("label",undefined,"demo-check"),input=el("input");input.type="checkbox";input.value=name;label.append(input,el("span",name));byId("demo-doctor-members").append(label);}
for(const name of demo.doctorCatalog.items){const label=el("label",name),input=el("input");input.type="number";input.min=0;input.max=100;input.step=1;input.value=0;input.dataset.item=name;label.append(input);byId("demo-doctor-items").append(label);}
byId("demo-doctor-no-items").addEventListener("change",()=>{for(const input of byId("demo-doctor-items").querySelectorAll("input")){input.disabled=byId("demo-doctor-no-items").checked;if(input.disabled)input.value=0;}});
byId("demo-doctor-form").addEventListener("submit",event=>{event.preventDefault();try{demo.recordDoctor(byId("demo-doctor-surgery").value,{members:Array.from(byId("demo-doctor-members").querySelectorAll("input:checked")).map(i=>i.value),items:Array.from(byId("demo-doctor-items").querySelectorAll("input")).filter(i=>Number(i.value)!==0).map(i=>({name:i.dataset.item,quantity:Number(i.value)})),noEquipment:byId("demo-doctor-no-items").checked});renderAll();message("demo-doctor-status","کادر و اقلام ثبت شد. اکنون انجام عمل را تأیید کنید.");}catch(error){message("demo-doctor-status",error.message,true);}});
for (const button of document.querySelectorAll('[data-view="salesflow"]')) button.addEventListener("click", () => { byId("demo-lead-filter").value = button.dataset.leadSource || "all"; if (button.dataset.leadSource) byId("demo-lead-source").value = button.dataset.leadSource; renderLeads(); });
byId("demo-lead-form").addEventListener("submit", event => {
  event.preventDefault();
  try { const id=byId("demo-lead-person").value,result=demo.ingest(id, byId("demo-lead-source").value, byId("demo-lead-owner").value, byId("demo-lead-service").value,byId("demo-intake-contact").value==="auto"?id:byId("demo-intake-contact").value); byId("demo-lead-filter").value = "all";renderAll();message("demo-sales-status",result.duplicate?"تکراری احتمالی علامت خورد و نزد مسئول قبلی ماند؛ اطلاعات ادغام نشد.":result.lead.owner?`لید به ${result.lead.owner} اختصاص یافت.`:"لید آمپول وارد مخزن مشترک شد؛ هر فرد مجاز می‌تواند آن را بردارد."); }
  catch (error) { message("demo-sales-status", error.message, true); }
});
byId("support-board-template").addEventListener("change",()=>{supportBoardState.open=null;renderVisitBoard();});
byId("support-board-owner").addEventListener("change",()=>{supportBoardState.open=null;renderVisitBoard();});
byId("daily-contact-mode").addEventListener("change",()=>{renderSupport();});
byId("support-free-case").addEventListener("change",()=>{const id=byId("support-free-case").value;setContext(journeyForCase(id)?.id);const owner=demo.state.surgeries.filter(s=>s.caseId===id&&s.status==="completed").at(-1)?.supportOwner;if(owner)byId("support-free-owner").value=owner;syncDailyContactMode();});
byId("demo-support-filter").addEventListener("change", renderSupport);
byId("demo-support-task").addEventListener("change",()=>{const f=demo.state.followups.find(f=>f.id===byId("demo-support-task").value);setContext(journeyForCase(f?.caseId)?.id);});
byId("demo-support-case-filter").addEventListener("change",()=>{renderSupport();setContext(journeyForCase(byId("demo-support-case-filter").value)?.id);});
byId("demo-followup-filter").addEventListener("change", renderSupport);
byId("demo-support-form").addEventListener("submit", event => {
  event.preventDefault();
  try {
    const data={date: byId("demo-support-date").value, callType: byId("demo-support-calltype").value, category: byId("demo-support-category").value, note: byId("demo-support-note").value, nextAction: byId("demo-support-next").value, referral: byId("demo-support-referral").value, referralResult: byId("demo-support-referral-result").value, complete: byId("demo-support-complete").checked};
    const free=byId("daily-contact-mode").value==="free";
    const supportLog=free?demo.logDailyContact(byId("support-free-case").value,{...data,owner:byId("support-free-owner").value}):demo.logSupport(byId("demo-support-task").value,data);
    dailySupportDay=data.date;
    // A happy-call referral is a referral to beauty: it joins the beauty unit's list with the call-center ones.
    const referredCase = demo.state.cases.find(c => c.id === supportLog.caseId);
    if (byId("demo-support-referral").value.trim() && referredCase) demo.refer(referredCase.personId, "beauty", `پشتیبانی · ${referredCase.responsible} (هپی‌کال)`, byId("demo-support-referral").value, referredCase.service);
    for (const id of ["demo-support-note", "demo-support-next", "demo-support-referral", "demo-support-referral-result"]) byId(id).value = "";
    byId("demo-support-complete").checked = false; renderAll(); message("demo-support-status", "تماس و نتیجهٔ پیگیری به سابقهٔ همان پرونده اضافه شد.");
  } catch (error) { message("demo-support-status", error.message, true); }
});
byId("demo-reception-form").addEventListener("submit", event => {
  event.preventDefault();
  try { const r=demo.admit(byId("demo-reception-appointment").value, byId("demo-reception-visit").value, byId("demo-reception-insurance").value, byId("demo-reception-supplementary").value, collectReceptionProfile()); renderAll(); byId("demo-clinic-day").value = demo.state.appointments.find(a => a.id === r.appointmentId)?.date || todayISO; renderClinicDay();admittedState.day=admissionIso(r);renderAdmitted(); navigateToView("clinicday");message("clinicday-status","پذیرش ثبت شد؛ پرونده در پذیرش‌شده‌های همان روز در دسترس پزشک است."); message("demo-reception-status", `پذیرش ${person(demo.state.cases.find(c => c.id === r.caseId).personId)} ثبت شد؛ پرونده در «پزشک‌ها و اتاق قوتی» برای تکمیل است.`); }
  catch (error) { message("demo-reception-status", error.message, true); }
});
byId("demo-hospital-form").addEventListener("submit", event => {
  event.preventDefault();
  try { const s=demo.planSurgery(byId("demo-hospital-case").value, byId("demo-hospital-date").value, byId("demo-hospital-location").value, byId("demo-hospital-type").value, byId("demo-hospital-support").value); renderAll(); openTimeline(journeyForCase(s.caseId).id); message("demo-timeline-status", "برنامهٔ عمل ثبت شد؛ با تکمیل وظایف قوتی مرحلهٔ قبل عمل فعال می‌شود."); }
  catch (error) { message("demo-hospital-status", error.message, true); }
});
// Explicit synthetic surgery days; the coordinator can edit them in the room calendar.
for(const day of [todayISO,addDays(todayISO,7),addDays(todayISO,14)])demo.setSurgeryDay(day);
const leadA = demo.createLead(demo.people[0].id, demo.sources[2], demo.owners[0], "surgery");
const leadB = demo.createLead(demo.people[1].id, demo.sources[3], demo.owners[1], "surgery");
const leadC = demo.createLead(demo.people[2].id, demo.sources[1], demo.owners[0], "ampoule");
demo.createLead(demo.people[3].id, demo.sources[0], demo.owners[1], "surgery");
for (const l of [leadA, leadB, leadC]) demo.consult(l.id, "نوبت کلینیک", { height: "170", weight: "95", insurance: "دارد", supplementary: "ثبت نشده", note: "مشاورهٔ ساختگی برای نمایش انتقال اطلاعات بین مراحل" });
demo.book({ personId: demo.people[0].id, source: demo.sources[2], owner: demo.owners[0], service: "surgery", date: todayISO, time: "10:00", leadId: leadA.id });
const attended = demo.book({ personId: demo.people[1].id, source: demo.sources[3], owner: demo.owners[1], service: "surgery", date: todayISO, time: "11:00", leadId: leadB.id });
demo.setStatus(attended.id, "arrived");
demo.book({ personId: demo.people[2].id, source: demo.sources[1], owner: leadC.owner, service: "ampoule", date: todayISO, time: "12:00", leadId: leadC.id });
demo.ingest(demo.people[4].id,"دایرکت اینستا",demo.owners[0],"surgery",demo.people[4].id,{bmi:35,note:"درخواست مشاوره جراحی از دایرکت؛ توضیحات ساختگی ستایش"});
demo.ingest(demo.people[5].id,"فرم سایت",demo.owners[0],"surgery",demo.people[5].id,{bmi:31,note:"ورودی ساختگی سایت برای نمایش انتقال BMI کمتر از ۳۲"});
renderAll();

for(const nav of document.querySelectorAll(".nav-item[data-view=postop]"))nav.addEventListener("click",()=>{byId("support-stage").value="72";byId("daily-contact-mode").value=demo.state.importedAban?"free":"scheduled";renderSupport();});

for(const id of ["booking-department-filter","booking-provider-filter"])byId(id).addEventListener("change",renderBooking);
byId("demo-department").addEventListener("change",()=>{renderSlots();renderBooking();});
byId("demo-provider").addEventListener("change",()=>{renderSlots();renderBooking();});
byId("demo-advance-clock").addEventListener("click",()=>{Object.assign(salesWorkRange,{preset:"custom",from:"",to:tehranDay(demo.now())});renderSalesWork();});

byId("booking-person-mode").addEventListener("change",syncDirectBookingMode);
// «نوع نوبت» در خود فرم (به‌جای فقط کادرهای بالای صفحه): ویزیت حضوری، آمپول، درمانی، بعد عمل، ویزیت آنلاین…
{ const sel = byId("booking-category"); if (sel) { const fill = () => options(sel, [{ id: "", name: "انتخاب کنید" }, ...Object.entries(demo.appointmentCategories).map(([id, name]) => ({ id, name }))], bookingState.category || ""); fill();
  sel.addEventListener("change", () => { bookingState.category = sel.value || null; if (sel.value) { byId("demo-service").value = categoryService(sel.value); byId("demo-department").value = deptOption(categoryService(sel.value)); } renderSlots(); renderBooking(); });
  document.addEventListener("clinic:view", e => { if (e.detail === "appointments") sel.value = bookingState.category || ""; }); } }

byId('booking-existing-search').addEventListener('input',()=>{const q=normalizeDigits(byId('booking-existing-search').value).replace(/ي/g,'ی').replace(/ك/g,'ک').trim().toLowerCase(),selected=byId('demo-person').value;const nationalByPerson=new Map(demo.state.cases.map(c=>[c.personId,c.emr?.identity?.nationalCode]));const shown=demo.people.filter(p=>[p.name,p.phone,p.nationalCode,nationalByPerson.get(p.id)].some(v=>normalizeDigits(String(v||'')).toLowerCase().includes(q)));options(byId('demo-person'),shown.length?shown:[{id:'',name:'مراجعی پیدا نشد'}],selected);renderSlots();renderBooking();});
