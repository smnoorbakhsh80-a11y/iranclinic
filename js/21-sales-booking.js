"use strict";
// بخش نوبت هر خدمت از فهرست فعلی (CRM: «تزریق آمپول»، «جراحی»، «زیبایی») پیدا می‌شود، نه نام ثابت.
const deptOption = svc => { const re = { surgery: /جراحی/, ampoule: /آمپول/, beauty: /زیبایی/, nutrition: /تغذیه/ }[svc] || /جراحی/; return [...(byId("demo-department")?.options || [])].find(o => re.test(o.value))?.value || ""; };
// نوبت‌دهی، فهرست لیدها و کارهای ۴۸ ساعتهٔ فروش.

function resetForm() {
  byId("view-appointments").dataset.mode="booking";
  editingId = null;byId("booking-person-mode").disabled=false;
  bookingLeadId = null;bookingCaseId=null;
  byId("booking-existing-search").value="";options(byId("demo-person"),demo.people,byId("demo-person").value);
  if(byId("booking-person-mode")){byId("booking-person-mode").value="existing";syncDirectBookingMode();}
  bookingContext();
  byId("demo-booking-context").textContent = "مراجع موجود را انتخاب کنید یا اطلاعات تماس مستقیم را وارد کنید.";
  ["demo-person", "demo-source", "demo-owner", "demo-service", "demo-provider","demo-department"].forEach(id => { byId(id).disabled = false; });
  byId("demo-department").value=deptOption(byId("demo-service").value);
  byId("demo-date").value = todayISO;
  byId("demo-time").value = "10:00";
  byId("demo-cancel-edit").hidden = true;
  byId("demo-appointment-form").querySelector('button[type="submit"]').textContent = "ثبت نوبت";
}
function edit(a) {
  byId("booking-person-mode").value="existing";syncDirectBookingMode();
  setContext(a.journeyId);byId("view-appointments").dataset.mode="booking";
  editingId = a.id;bookingCaseId=a.supportCaseId||null;byId("booking-person-mode").disabled=true;
  byId("demo-department").value=a.department||"";byId("demo-department").disabled=Boolean(a.department);
  byId("demo-provider").value=a.provider;byId("demo-provider").disabled=Boolean(a.provider);
  bookingLeadId = a.leadId || null;
  bookingContext(a.createdFrom || "reception",a.recordedBy || a.owner);byId("booking-registrar").readOnly=true;
  for (const [key, value] of Object.entries({ person: a.personId, source: a.source, owner: a.owner, service: a.service })) {
    byId(`demo-${key}`).value = value; byId(`demo-${key}`).disabled = true;
  }
  byId("demo-date").value = a.date; byId("demo-time").value = a.time;
  byId("demo-cancel-edit").hidden = false;
  byId("demo-appointment-form").querySelector('button[type="submit"]').textContent = "ذخیرهٔ زمان جدید";
  message("demo-appointment-status", `تغییر زمان نوبت ${person(a.personId)}؛ سایر اطلاعات ثابت می‌مانند.`);
  byId("demo-date").focus();
  byId("demo-appointment-form").scrollIntoView({ behavior: "smooth", block: "start" });
  bookingState.day=a.date;bookingState.month=jalaliMonthStart(a.date);bookingState.category=appointmentCategory(a);renderSlots();renderBooking();navigateToView("appointments");
}
function renderSlots() {
  const free = demo.slots(byId("demo-date").value, byId("demo-service").value, bookingPersonId(), editingId,{provider:byId("demo-provider").value,department:byId("demo-department").value});
  const root = byId("demo-free-slots"); root.replaceChildren();
  if (!free.length) { root.append(el("p", "برای این روز زمان خالی نمونه‌ای نمانده است؛ روز دیگری انتخاب کنید.")); byId("demo-time").value = ""; return; }
  if (!free.includes(byId("demo-time").value)) byId("demo-time").value = free[0];
}
function beginBooking(lead, category) {
  const existing = demo.state.appointments.find(a => a.leadId === lead.id && a.status === "booked");
  resetForm();
  if (existing) { edit(existing); message("demo-appointment-status", "نوبت باز همین بیمار برای تکمیل یا تغییر زمان باز شد."); return; }
  byId("view-appointments").dataset.mode="booking";
  bookingContext("callcenter",lead.owner);byId("booking-origin").disabled=true;byId("booking-registrar").readOnly=true;
  byId("demo-department").value=deptOption(category === "nutrition" ? "nutrition" : lead.service);
  bookingLeadId = lead.id;byId("booking-person-mode").disabled=true; bookingState.category = category || (lead.service === "ampoule" ? "ampoule" : "obesity");
  byId("demo-provider").value=lead.service==="beauty"?"پزشک زیبایی":"دکتر ایرانمنش";
  for (const [key, value] of Object.entries({ person: lead.personId, source: lead.source, owner: lead.owner, service: lead.service })) { byId(`demo-${key}`).value = value; byId(`demo-${key}`).disabled = true; }
  byId("demo-booking-context").textContent = `${person(lead.personId)} · ${lead.source} · ${lead.owner}؛ اطلاعات مشاوره و بیمه همراه نوبت منتقل می‌شوند.`;
  renderSlots(); renderBooking(); navigateToView("appointments");
}
function renderLeads() {
  const root = byId("demo-leads"); root.replaceChildren();
  const filter = byId("demo-lead-filter").value;
  const actor=byId("demo-sales-actor").value;
  const list = demo.state.leads.filter(l => (filter === "all" || l.source === filter) && (actor==="all" || l.owner===actor));
  if (!list.length) root.append(el("p", "در این منبع لید نمایشی ندارید؛ از فرم بالا اضافه کنید.", "panel demo-empty"));
  for (const l of list) {
    const card = el("article", undefined, "panel demo-record");
    card.append(el("h3", person(l.personId)), el("p", `${l.source} · ${l.owner || "فهرست مشترک؛ هنوز برداشته نشده"} · ${demo.services[l.service]}`), el("span", l.result, "tag neutral"));
    const journey=demo.state.journeys.find(j=>j.leadId===l.id);if(journey)card.append(action("انتخاب مسیر این بیمار",()=>selectStagePatient("salesflow",journey.id),"text-button"));
    if(!l.owner){card.append(action("برداشتن از مخزن مشترک آمپول",()=>navigateToView("ampoulepool"),"text-button"));root.append(card);continue;}
    const form = el("form", undefined, "demo-form"); const fields = el("div", undefined, "demo-fields"); const inputs = {};
    for (const [key, title] of [["height", "قد (سانتی‌متر)"], ["weight", "وزن (کیلوگرم)"], ["insurance", "بیمهٔ پایه"], ["supplementary", "بیمهٔ تکمیلی"], ["note", "شرح مشاوره"], ["result", "نتیجهٔ تماس"]]) {
      const label = el("label", title); let field;
      if (["insurance", "supplementary", "result"].includes(key)) { field = el("select"); options(field, key === "result" ? ["نیاز به پیگیری", "بی‌پاسخ", "نوبت کلینیک", "عدم تمایل"] : ["ثبت نشده", "دارد", "ندارد"], key === "result" ? l.result : l.consultation[key]); }
      else { field = el(key === "note" ? "textarea" : "input"); field.value = l.consultation[key]; if (key === "note") field.maxLength = 300; else { field.type = "number"; field.step = "any"; } }
      inputs[key] = field; label.append(field); fields.append(label);
    }
    const save = () => {
      try {
        demo.consult(l.id, inputs.result.value, { height: inputs.height.value, weight: inputs.weight.value, insurance: inputs.insurance.value, supplementary: inputs.supplementary.value, note: inputs.note.value });
        renderAll();
        if (l.result === "نوبت کلینیک") beginBooking(l);
        else message("demo-sales-status", "اطلاعات مشاوره و نتیجهٔ تماس در مسیر نمایشی ثبت شد.");
      } catch (error) { message("demo-sales-status", error.message, true); }
    };
    inputs.result.addEventListener("change", () => { if (inputs.result.value === "نوبت کلینیک") save(); });
    const submit = el("button", "ثبت نتیجه و ادامهٔ مسیر", "refresh-button"); submit.type = "submit";
    form.append(fields, submit); form.addEventListener("submit", event => { event.preventDefault(); save(); }); card.append(form);
    const audit = el("details"); audit.append(el("summary", "سابقهٔ دریافت و تماس"), renderHistory(l.history)); card.append(audit); root.append(card);
  }
}
function renderIntakes() {
  const stats=byId("demo-intake-summary");stats.replaceChildren();
  for(const [label,count] of [["لید یکتا",demo.state.leads.length],["تکراری نیازمند بررسی",demo.state.intakes.filter(i=>i.status==="duplicate").length],["آمپول در انتظار برداشت",demo.state.leads.filter(l=>l.service==="ampoule" && !l.owner).length]]){const card=el("div",undefined,"panel demo-metric");card.append(el("span",label),el("strong",count.toLocaleString("fa-IR")));stats.append(card);}
  const root=byId("demo-duplicates");root.replaceChildren();const actor=byId("demo-sales-actor").value;
  for(const i of demo.state.intakes.filter(i=>i.status==="duplicate")){
    const l=demo.state.leads.find(l=>l.id===i.leadId);if(actor!=="all" && l.owner!==actor)continue;
    const card=el("article",undefined,"panel demo-record");card.append(el("h3",`ورودی تکراری احتمالی · ${person(i.personId)}`),el("p",`مسئول قبلی ${l.owner || "مخزن آمپول"}؛ منبع جدید ${i.source}. اطلاعات دو ورودی ادغام نشده است.`));
    const controls=el("div",undefined,"demo-actions");for(const [label,decision] of [["همان لید؛ حفظ مسئول","same"],["فرد جدا؛ ایجاد مستقل","distinct"]])controls.append(action(label,()=>{try{demo.resolveDuplicate(i.id,decision);renderAll();message("demo-sales-status","بررسی تکراری ثبت شد؛ سابقهٔ ورودی حفظ شد.");}catch(error){message("demo-sales-status",error.message,true);}},"text-button"));card.append(controls);root.append(card);
  }
  const pool=byId("demo-ampoule-leads");pool.replaceChildren();
  for(const l of demo.state.leads.filter(l=>l.service==="ampoule")){
    const card=el("article",undefined,"panel demo-record");card.append(el("h3",person(l.personId)),el("p",`${l.source} · ${l.owner ? `برداشته‌شده توسط ${l.owner}` : "آزاد برای برداشت"}`));
    if(!l.owner)card.append(action("من این لید را برمی‌دارم",()=>{try{demo.claimAmpoule(l.id,byId("demo-ampoule-actor").value);renderAll();message("demo-ampoule-status","لید به بردارنده متصل شد؛ فرد دیگری نمی‌تواند هم‌زمان آن را بردارد.");}catch(error){message("demo-ampoule-status",error.message,true);}}));
    else card.append(action("ادامهٔ تماس و پیگیری",()=>{byId("demo-sales-actor").value=l.owner;byId("demo-lead-filter").value="all";renderLeads();navigateToView("salesflow");},"text-button"));pool.append(card);
  }
  if(!pool.children.length)pool.append(el("p","لید آمپولی ثبت نشده است.","panel demo-empty"));
}
const salesWorkRange={preset:'today',...rangeFor('today')};
function renderSalesWork() {
 const root=byId('demo-sales-work'),actor=typeof leadsMyOwner === 'function' && leadsMyOwner() !== 'all' ? leadsMyOwner() : byId('demo-sales-queue-owner').value,queue=byId('demo-sales-queue').value;
 root.replaceChildren();let dates=byId('sales-work-date-filter');if(!dates){dates=el('div',undefined,'panel list-filters');dates.id='sales-work-date-filter';byId('view-saleswork').querySelector('.section-heading').after(dates);}const controls=byId('view-saleswork').querySelector('.demo-filters');dates.replaceChildren(dateRangeControl(salesWorkRange,renderSalesWork,'تاریخ پیگیری'),controls);
 byId('demo-sales-clock').textContent='';
 const table=el('table',undefined,'bt-table'),head=el('thead'),tr=el('tr'),body=el('tbody'),wrap=el('div',undefined,'panel list-table');
 for(const title of ['بیمار','مسئول','موعد','پیگیری','ثبت نتیجه'])tr.append(el('th',title));head.append(tr);table.append(head,body);wrap.append(table);root.append(wrap);
 const matches=day=>(!salesWorkRange.to||day<=salesWorkRange.to)&&(salesWorkRange.preset==='today'||!salesWorkRange.from||day>=salesWorkRange.from);
 if(queue==='unanswered'||queue==='noresult'){
  // «بی‌پاسخ»: آخرین نتیجهٔ تماس بی‌پاسخ؛ «بدون نتیجه»: هنوز هیچ نتیجه‌ای برای لید ثبت نشده.
  const leads=demo.state.leads.filter(l=>(actor==='all'||l.owner===actor)&&matches(l.receivedDate||String(l.history?.[0]?.at||'').slice(0,10))&&(queue==='unanswered'?/بی ?پاسخ|بی‌پاسخ/.test(l.sheetResult||l.result||''):ccState(l).q.new));
  for(const l of leads){const row=el('tr'),name=el('td'),cell=el('td');name.append(action(person(l.personId),()=>openOperatorLead(l,'saleswork'),'row-open'));cell.append(action('ثبت نتیجه',()=>openOperatorLead(l,'saleswork'),'text-button'));row.dataset.leadId=l.id;row.append(name,el('td',l.owner),el('td',l.receivedDate?dayLabel(l.receivedDate):'—'),el('td',queue==='unanswered'?'بی‌پاسخ':'بدون نتیجه'),cell);body.append(row);}
 }else if(queue==='no_show'){
  for(const a of demo.state.appointments.filter(a=>a.status==='no_show'&&(actor==='all'||a.owner===actor)&&matches(a.date))){const row=el('tr'),cell=el('td');cell.append(action('تنظیم نوبت مجدد',()=>edit(a),'text-button'));row.append(el('td',person(a.personId)),el('td',a.owner),el('td',dayLabel(a.date)),el('td','عدم حضور'),cell);body.append(row);}
 }else{
  const next=new Map();for(const f of demo.state.salesFollowups.filter(f=>f.status==='open').sort((a,b)=>a.attempt-b.attempt))if(!next.has(f.leadId))next.set(f.leadId,f);
  for(const f of Array.from(next.values()).filter(f=>(queue!=='dated'||f.scheduleType==='dated')&&matches(tehranDay(f.dueAt))).sort((a,b)=>a.dueAt.localeCompare(b.dueAt))){
   const lead=demo.state.leads.find(l=>l.id===f.leadId);if(!lead||(actor!=='all'&&lead.owner!==actor))continue;
   { const cs=demo.state.cases.filter(c=>c.personId===lead.personId); if(demo.state.appointments.some(x=>x.personId===lead.personId&&x.status==='arrived')||demo.state.surgeries.some(x=>cs.some(c=>c.id===x.caseId)&&['completed','planned'].includes(x.status)))continue; }
   const ready=new Date(f.dueAt)<=new Date(demo.now()),row=el('tr'),name=el('td'),cell=el('td'),form=el('form',undefined,'followup-inline'),pick=el('select'),note=el('input'),save=el('button','ثبت پیگیری','refresh-button');
   // نتیجهٔ پیگیری مثل «نتیجه اولیه» از فهرست کشویی؛ توضیح اختیاری. نوبت مطب ← مستقیم نوبت‌دهی.
   options(pick,[{id:'',name:'نتیجهٔ تماس'},...(callCenterOptions['نتیجه اولیه']||[]).map(v=>({id:v,name:v}))]);pick.required=true;pick.setAttribute('aria-label','نتیجهٔ پیگیری');note.maxLength=250;note.placeholder='توضیح (اختیاری)';note.setAttribute('aria-label','توضیح پیگیری');save.type='submit';save.disabled=!ready;
   const values = {}, financial = financeConsultFields(values); financial.hidden = true;
   pick.addEventListener("change", () => { financial.hidden = pick.value !== "مشاوره مالی"; });
   form.append(pick, note, financial, save);
   form.addEventListener('submit',event=>{event.preventDefault();try{const text=`${pick.value}${note.value.trim()?` · ${note.value.trim()}`:''}`;const consultNote = callConsultNote(pick.value, values, note.value.trim());
   demo.recordSalesFollowup(f.id,text);consultFromCallResult(lead,pick.value,consultNote);
   lead.sheetResult=pick.value;Object.assign(lead.sheetData ||= {},values);renderAll();message('demo-sales-queue-status','پیگیری ثبت شد؛ موعد بعدی ۴۸ ساعت بعد است.');if(/نوبت مطب|نوبت کلینیک/.test(pick.value))beginBooking(lead,/[اآ]مپول/.test(pick.value)?'ampoule':/درمانی/.test(pick.value)?'therapeutic':/زیبایی/.test(pick.value)?'beauty':lead.service==='ampoule'?'ampoule':'obesity');}catch(e){message('demo-sales-queue-status',e.message,true);}});
   row.dataset.leadId=lead.id;name.append(action(person(lead.personId),()=>openOperatorLead(lead,'saleswork'),'row-open'));cell.append(form);row.append(name,el('td',lead.owner),el('td',timestamp(f.dueAt)),el('td',`پیگیری ${faDigits(f.attempt)} · ${ready?'سررسیدشده':'آینده'}`),cell);body.append(row);
  }
 }
 if(!body.children.length){const row=el('tr'),cell=el('td','در این تاریخ و فیلتر، پیگیری‌ای وجود ندارد.','bt-empty');cell.colSpan=5;row.append(cell);body.append(row);}
}

// ── Booking calendar ───────────────────────────────────────────────────────
// Four category boxes filter the month and set the category of a new booking. A month grid shows each day;
// a day opens its slots: booked slots green with the patient, empty slots plain and clickable to book this lead.
const bookingState = { category: null, month: null, day: null };
const bookingBoxes = [["obesity", "جراحی چاقی"], ["ampoule", "آمپول"], ["therapeutic", "درمانی"], ["postop", "بعد عمل"]];
const appointmentCategory = a => /تغذیه/.test(a?.department || "") || a?.createdFrom === "nutrition" || /تغذیه/.test(a?.provider || "") && !a.category ? "nutrition" : a.category || (a.service === "ampoule" ? "ampoule" : a.service === "beauty" ? "beauty" : "obesity");
const appointmentServiceLabel = a => a && appointmentCategory(a) === "nutrition" ? "ویزیت تغذیه" : demo.services[a?.service] || "خدمت ثبت نشده";
const categoryService = category => category === "ampoule" ? "ampoule" : category === "beauty" ? "beauty" : "surgery";
function matchesBookingFilters(a){
  const department=byId('booking-department-filter').value,provider=byId('booking-provider-filter').value;
  return (department==='all'||(department==='unknown'?!a.department:a.department===department))&&(provider==='all'||(provider==='unknown'?!a.provider:a.provider===provider));
}
function bookingAppointments(day) {
  return demo.state.appointments.filter(a => a.date === day && matchesBookingFilters(a) && ["booked", "arrived"].includes(a.status) && (!bookingState.category || appointmentCategory(a) === bookingState.category));
}
function renderBookingBoxes() {
  const root = byId("demo-appointment-metrics"); root.replaceChildren();
  const month = sheetDate(bookingState.month || todayISO).slice(0, 7), lead = demo.state.leads.find(l => l.id === bookingLeadId);
  // بازهٔ شمارش کادرها: این هفته یا ماهِ تقویم
  const period = bookingState.boxPeriod || "month", wk0 = addDays(bookingState.day || todayISO, -persianWeekday(bookingState.day || todayISO)), wk1 = addDays(wk0, 6);
  const inPeriod = a => period === "week" ? a.date >= wk0 && a.date <= wk1 : sheetDate(a.date).startsWith(month);
  const pf = el("div", undefined, "booking-period"); for (const [k, t] of [["week", "هفته"], ["month", "ماه"]]) { const b = action(t, () => { bookingState.boxPeriod = k; renderBookingBoxes(); }, `sched-weekday${period === k ? " active" : ""}`); b.setAttribute("aria-pressed", String(period === k)); pf.append(b); } root.append(pf);
  for (const [key, label] of bookingBoxes) {
    const n = demo.state.appointments.filter(a => a.status !== "cancelled" && matchesBookingFilters(a) && appointmentCategory(a) === key && inPeriod(a)).length;
    const box = action("", () => { bookingState.category = bookingState.category === key ? null : key;if(bookingState.category){byId("demo-service").value=categoryService(key);byId("demo-department").value=deptOption(categoryService(key));byId("demo-provider").value=byId("demo-service").value==="beauty"?"پزشک زیبایی":"دکتر ایرانمنش";}renderSlots(); renderBooking(); }, `booking-box${bookingState.category === key ? " active" : ""}`);
    box.append(el("span", label), el("strong", n.toLocaleString("fa-IR")), el("small", period === "week" ? `نوبت ${faDigits(Number(sheetDate(wk0).slice(8)))} تا ${faDigits(Number(sheetDate(wk1).slice(8)))}` : "نوبت در این ماه"));
    box.setAttribute("aria-pressed", String(bookingState.category === key));
    if (lead && categoryService(key) !== lead.service) box.disabled = true;
    root.append(box);
  }
}
function renderBookingCalendar() {
  const root = byId("booking-calendar"); root.replaceChildren();
  const service = byId("demo-service").value, start = bookingState.month, days = jalaliMonthDays(start);
  const head = el("div", undefined, "calendar-head");
  head.append(action("ماه قبل", () => { bookingState.month = jalaliMonthStart(addDays(start, -1)); renderBooking(); }, "text-button"), el("strong", jalaliMonthName(start)), action("ماه بعد", () => { bookingState.month = addDays(days.at(-1), 1); renderBooking(); }, "text-button"));
  const multiBtn = action(bookingState.multi ? "حالت چند روز: روشن" : "انتخاب چند روز", () => { bookingState.multi = !bookingState.multi; if (!bookingState.multi) bookingState.days = null; renderBooking(); }, `text-button${bookingState.multi ? " active" : ""}`);
  const monthAppointments = new Map(), calendarEntries = new Map();
  for (const a of demo.state.appointments) {
    if (a.date < days[0] || a.date > days.at(-1)) continue;
    if (!monthAppointments.has(a.date)) monthAppointments.set(a.date, []);
    monthAppointments.get(a.date).push(a);
    if (a.status === "cancelled" || !matchesBookingFilters(a) || (bookingState.category && appointmentCategory(a) !== bookingState.category)) continue;
    if (!calendarEntries.has(a.date)) calendarEntries.set(a.date, []);
    calendarEntries.get(a.date).push(a);
  }
  const provider = byId("demo-provider").value, department = byId("demo-department").value, personId = bookingPersonId();
  const allBtn = action("نمای کل ماه", () => { bookingState.multi = true; bookingState.days = days.filter(d => demo.state.appointments.some(a => a.date === d && a.status !== "cancelled" && matchesBookingFilters(a)) || demo.daySlots(d, { provider: byId("demo-provider").value, department: byId("demo-department").value }).length); renderBooking(); }, "text-button");
  head.append(multiBtn, allBtn);
  const grid = el("div", undefined, "calendar-grid");
  for (const w of ["ش", "ی", "د", "س", "چ", "پ", "ج"]) grid.append(el("span", w, "calendar-weekday"));
  for (let i = 0; i < persianWeekday(start); i++) grid.append(el("span", "", "calendar-blank"));
  for (const day of days) {
    const count = calendarEntries.get(day)?.length || 0;
    const free = demo.slots(day, service, personId, editingId, { provider, department, appointments: monthAppointments.get(day) || [] }).length;
    // چند روز هم‌زمان: با حالت «چند روز» یا Ctrl/⌘ روی هر روز؛ ساعت‌های همهٔ روزهای انتخاب‌شده زیر هم می‌آید.
    const cell = action("", ev => { const multi = bookingState.multi || ev?.ctrlKey || ev?.metaKey; if (multi) { const set = new Set(bookingState.days || [bookingState.day]); set.has(day) && set.size > 1 ? set.delete(day) : set.add(day); bookingState.days = [...set].sort(); bookingState.day = day; } else bookingState.days = null; bookingState.day = day; byId("demo-date").value = day; renderSlots(); renderBooking(); }, `calendar-day${count ? " filled" : ""}${!free ? " full" : ""}${day === bookingState.day || (bookingState.days || []).includes(day) ? " selected" : ""}${day === todayISO ? " today" : ""}${day < todayISO ? " past" : ""}`);
    cell.append(el("span", faDigits(Number(sheetDate(day).slice(8))), "calendar-num"), el("small", count ? `${count.toLocaleString("fa-IR")} نوبت` : ""));
    cell.dataset.day=day;cell.setAttribute("aria-label", `${dayLabel(day)}${count ? ` · ${count.toLocaleString("fa-IR")} نوبت` : " · خالی"}`);
    grid.append(cell);
  }
  root.append(head, grid);
  return calendarEntries;
}
function renderBookingDay() {
  const root = byId("booking-day"); root.replaceChildren();
  const day = bookingState.day, service = byId("demo-service").value, free = new Set(demo.slots(day, service, bookingPersonId(), editingId,{provider:byId("demo-provider").value,department:byId("demo-department").value}));
  root.append(el("h3", dayLabel(day)));
  const taken = demo.state.appointments.filter(a => a.date === day && matchesBookingFilters(a) && ["booked", "arrived"].includes(a.status));
  const list = el("div", undefined, "slot-list");
  // ساعت‌ها از «تقویم و نوبت‌دهی» (جدول هر روز، پزشک و بخش)؛ نوبت‌های ثبت‌شده بیرون از جدول هم نشان داده می‌شوند.
  const dayTimes = [...new Set([...demo.daySlots(day, { provider: byId("demo-provider").value, department: byId("demo-department").value }).map(x => x.time), ...taken.map(a => a.time)])].sort();
  if (!dayTimes.length) list.append(el("p", "برای این روز، پزشک و بخش نوبتی در «تنظیم نوبت‌دهی» تعریف نشده یا روز تعطیل است.", "data-message"));
  for (const time of dayTimes) {
    const here = taken.filter(a => a.time === time && (a.service === service) && (!bookingState.category || appointmentCategory(a) === bookingState.category));
    if (here.length) {
      const cell = el("div", undefined, "slot booked");cell.dataset.appointmentId=here[0].id;cell.dataset.personId=here[0].personId;
      // نام هر بیمار ← پروندهٔ همان بیمار
      const names = el("span"); here.forEach((a, k) => { const go = action(person(a.personId), () => { const c = demo.state.cases.find(x => x.id === a.caseId) || demo.state.cases.filter(x => x.personId === a.personId).at(-1); if (c) openCase(c.id); }, "text-button slot-person"); names.append(go, document.createTextNode(` · ${demo.appointmentCategories[appointmentCategory(a)]} · ثبت: ${a.recordedBy || a.owner}${a.groupId ? " · گروهی" : ""}${k < here.length - 1 ? "، " : ""}`)); });
      cell.append(el("span", faDigits(time), "slot-time"), names);
      list.append(cell);
    } else if (free.has(time) && day >= todayISO) {
      const cell = action("", () => { byId("demo-date").value = day; byId("demo-time").value = time; byId("demo-appointment-form").requestSubmit(); }, "slot empty");
      cell.append(el("span", faDigits(time), "slot-time"), el("span", "خالی · رزرو برای این مراجع"));
      list.append(cell);
    } else list.append(Object.assign(el("div", undefined, "slot unavailable"), { textContent: `${faDigits(time)} · ${day < todayISO ? "گذشته" : "این مراجع در این ساعت نوبت دارد"}` }));
  }
  root.append(list);
}
function renderBooking() {
  bookingState.month ||= jalaliMonthStart(todayISO);
  bookingState.day ||= byId("demo-date").value || todayISO;
  if (sheetDate(bookingState.day).slice(0, 7) !== sheetDate(bookingState.month).slice(0, 7)) bookingState.day = bookingState.month < jalaliMonthStart(todayISO) || bookingState.month > todayISO ? bookingState.month : todayISO;
  byId("demo-date").value = bookingState.day;
  renderGroupMembers();renderBookingBoxes(); renderBookingCalendar(); renderBookingDay();
  const cat = bookingState.category ? demo.appointmentCategories[bookingState.category] : "بر اساس خدمت";
  byId("booking-selection").textContent = `نوع نوبت: ${cat} · ${dayLabel(bookingState.day)}`;
}
const slotTimes = demo.slotTimes;

function bookingContext(origin="reception",name="پذیرش آزمایشی"){
  byId("booking-registrar").readOnly=false;byId("booking-origin").value=origin;byId("booking-origin").disabled=false;byId("booking-registrar").value=name;byId("booking-mode").value="individual";byId("booking-members-label").hidden=true;
}
function renderGroupMembers(){
  const select = byId("booking-members"), isGroup = byId("booking-mode").value === "group";
  byId("booking-members-label").hidden = !isGroup;
  if (!isGroup) return;
  const selected = new Set(Array.from(select.selectedOptions, o => o.value));
  const completedCases = new Set(demo.state.surgeries.filter(s => s.status === "completed").map(s => s.caseId));
  const eligible = new Set(demo.state.cases.filter(c => completedCases.has(c.id)).map(c => c.personId));
  select.replaceChildren(...demo.people.filter(p => eligible.has(p.id)).map(p => {
    const option = el("option", p.name); option.value = p.id; option.selected = selected.has(p.id); return option;
  }));
}
function beginCaseBooking(caseId,origin="support",mode="individual"){
  const c=demo.state.cases.find(c=>c.id===caseId);if(!c)return;resetForm();bookingContext(origin,origin==="support"?(demo.state.surgeries.filter(s=>s.caseId===caseId&&s.status==="completed").at(-1)?.supportOwner || "پشتیبان آزمایشی"):"پذیرش آزمایشی");
  bookingCaseId=c.id;byId("booking-person-mode").disabled=true;if(!Array.from(byId("demo-owner").options).some(o=>o.value===c.owner)){const option=el("option",c.owner);option.value=c.owner;byId("demo-owner").append(option);}
  byId("demo-person").value=c.personId;byId("demo-source").value=c.source;byId("demo-owner").value=c.owner;byId("demo-service").value=c.service;byId("demo-department").value=deptOption(c.service);bookingState.category=origin==="support"?(demo.state.surgeries.some(s=>s.caseId===c.id&&s.status==="completed")?"postop":"supportvisit"):c.service==="ampoule"?"ampoule":"obesity";
  const chosen=demo.state.followups.find(f=>f.id===byId("demo-support-task").value&&f.caseId===caseId&&f.periodUnit!=="hours") || demo.state.followups.find(f=>f.caseId===caseId&&f.status==="open"&&f.periodUnit!=="hours");
  if(origin==="support"&&chosen){bookingState.day=chosen.dueDate;bookingState.month=jalaliMonthStart(chosen.dueDate);byId("demo-date").value=chosen.dueDate;}
  byId("booking-mode").value=mode;renderGroupMembers();for(const o of byId("booking-members").options)o.selected=o.value===c.personId;
  setContext(journeyForCase(c.id)?.id);renderSlots();renderBooking();navigateToView("appointments");
}

function collectDirectIdentity(){return {name:byId('direct-patient-name').value,phone:normalizeDigits(byId('direct-patient-phone').value),nationalCode:normalizeDigits(byId('direct-patient-national').value),birthDate:byId('direct-patient-birth').value.trim()?parseSheetDate(byId('direct-patient-birth').value):'',address:byId('direct-patient-address').value};}
function syncDirectBookingMode(){
 const fresh=byId('booking-person-mode').value==='new';byId('direct-patient-fields').hidden=!fresh;byId('booking-existing-search-label').hidden=fresh||!!bookingLeadId;
 for(const field of byId('direct-patient-fields').querySelectorAll('input')){field.disabled=!fresh;field.required=fresh&&['direct-patient-name','direct-patient-phone'].includes(field.id);}
 byId('demo-person').disabled=fresh||!!bookingLeadId;
 if(fresh){bookingLeadId=null;byId('booking-origin').value='reception';byId('demo-source').value='تماس مستقیم کلینیک';byId('demo-owner').value='پذیرش';byId('demo-source').disabled=true;byId('demo-owner').disabled=true;byId('booking-mode').value='individual';}
 else if(!bookingLeadId&&!editingId){byId('demo-source').disabled=false;byId('demo-owner').disabled=false;}
}
function refreshPeopleChoices(selected){for(const id of ['demo-person','demo-lead-person','demo-sheet-callcenter-person','demo-sheet-instagram-person','cc-site-person']){const control=byId(id);if(control)options(control,demo.people,id==='demo-person'?selected:control.value);}}

function bookingPersonId(){return byId("booking-person-mode").value==="new"?"":byId("demo-person").value;}
