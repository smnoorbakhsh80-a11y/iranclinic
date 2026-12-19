"use strict";
// پزشک‌ها و اتاق قوتی: بعد از ثبت پذیرش، پرونده اینجا فهرست می‌شود تا جراح، قلب و تغذیه بخش خود را تکمیل کنند
// و اتاق قوتی اطلاعات رزرو و مالی عمل را ستون‌به‌ستون مثل تب Room شیت قوتی ثبت کند.

const doctorTabs = [["surgeon", "جراح"], ["heart", "قلب"], ["nutrition", "تغذیه"], ["room", "اتاق قوتی"]];
const doctorsState = { preset: "today", from: "", to: "", section: "all", status: "open", open: null, tab: "surgeon", ready: false };
const sectionDone = (c, key) => key === "room" ? !!c.room : !!c.doctor?.[key];
function firstDoctorAdmissions() {
  const appointments = new Map(demo.state.appointments.map(a => [a.id, a])), admissions = new Map();
  for (const reception of demo.state.receptions) {
    const a = appointments.get(reception.appointmentId);
    const day = a?.date || (Number.isFinite(Date.parse(reception.at)) ? tehranDay(reception.at) : "");
    if (!day) continue;
    const current = admissions.get(reception.caseId);
    if (!current || day < current.day || (day === current.day && String(reception.at || "") < current.at)) {
      admissions.set(reception.caseId, { day, at: String(reception.at || ""), department: reception.profile?.department || a?.department });
    }
  }
  return admissions;
}
const doctorCases = () => {
  const admitted = new Set(demo.state.receptions.map(r => r.caseId));
  // بیماری که برای جراحی حاضر شده (حتی اگر پذیرشش با خدمت دیگری مثل آمپول ثبت شده) هم در اتاق قوتی دیده می‌شود.
  const visited = new Set(demo.state.appointments.filter(a => a.status === "arrived" && a.service === "surgery").map(a => a.personId));
  return demo.state.cases.filter(c => admitted.has(c.id) || c.importedCoordinatorRecord || c.importedOperationRecord || c.roomDirect || (c.service === "surgery" && visited.has(c.personId)));
};
const receptionDay = c => {
  const r = demo.state.receptions.filter(r => r.caseId === c.id).at(-1);
  return (r && demo.state.appointments.find(a => a.id === r.appointmentId)?.date) || c.roomSourceDate || "";
};
const caseBmi = c => bmiText(c.emr?.["وزن"] || c.consultation?.weight, c.emr?.["قد"] || c.consultation?.height);

function renderDoctors() {
  const root = byId("doctors-root"); if (!root) return; root.replaceChildren();
  if (!doctorsState.ready) { Object.assign(doctorsState, rangeFor("today")); doctorsState.ready = true; }
  const current = doctorsState.open && demo.state.cases.find(c => c.id === doctorsState.open);
  if (current) { root.append(action("بازگشت به فهرست", () => { doctorsState.open = null; renderDoctors(); }, "text-button cc-back"), doctorRecord(current)); return; }
  const bar = el("div", undefined, "panel list-filters");
  bar.append(dateRangeControl(doctorsState, renderDoctors, "تاریخ پذیرش"));
  const sl = el("label", "بخش"), section = el("select"); options(section, [{ id: "all", name: "همهٔ بخش‌ها" }, ...doctorTabs.map(([id, name]) => ({ id, name }))], doctorsState.section); sl.append(section);
  section.addEventListener("change", () => { doctorsState.section = section.value; renderDoctors(); });
  const tl = el("label", "وضعیت"), status = el("select"); options(status, [{ id: "open", name: "تکمیل‌نشده" }, { id: "done", name: "تکمیل‌شده" }, { id: "all", name: "همه" }], doctorsState.status); tl.append(status);
  status.addEventListener("change", () => { doctorsState.status = status.value; renderDoctors(); });
  bar.append(sl, tl); root.append(bar);
  const keys = c => (doctorsState.section === "all" ? doctorTabs.map(t => t[0]) : [doctorsState.section]).filter(k => k !== "room" || c.service === "surgery");
  const admitted = firstDoctorAdmissions(), departments = new Map();
  for (const c of demo.state.cases) {
    const first = admitted.get(c.id), applicable = keys(c);
    if (!first || !applicable.length || !inRange(first.day, doctorsState)) continue;
    if (doctorsState.status === "open" && applicable.every(k => sectionDone(c, k))) continue;
    if (doctorsState.status === "done" && !applicable.every(k => sectionDone(c, k))) continue;
    const department = first.department || demo.services[c.service] || "بخش مشخص نشده";
    if (!departments.has(department)) departments.set(department, []);
    departments.get(department).push({ c, day: first.day });
  }
  for (const [department, records] of [...departments].sort(([a], [b]) => a.localeCompare(b, "fa"))) {
    const group = el("section", undefined, "panel doctor-department"), title = el("h3", department);
    title.append(el("small", `${faDigits(records.length)} پرونده`));
    const columns = doctorsState.section === "all" ? doctorTabs : doctorTabs.filter(([k]) => k === doctorsState.section);
    const rows = records.sort((a, b) => b.day.localeCompare(a.day)).map(({ c, day }) => {
      const open = action(person(c.personId), () => {
        const key = doctorsState.section === "all" ? (keys(c).find(k => k !== "room" && !sectionDone(c, k)) || "surgeon") : doctorsState.section;
        if (key === "room") { openUnifiedRoom(c.id); return; }
        doctorsState.open = c.id; doctorsState.tab = key;
        setContext(journeyForCase(c.id)?.id); renderDoctors(); window.scrollTo({ top: 0 });
      }, "row-open");
      const cells = columns.map(([k]) => !keys(c).includes(k) ? "—" : el("span", sectionDone(c, k) ? "ثبت شد" : "مانده", `tag ${sectionDone(c, k) ? "success" : "cc-tag-new"}`));
      return [open, demo.services[c.service], dayLabel(day), ...cells];
    });
    group.append(title, dataTable(["نام", "خدمت", "اولین پذیرش", ...columns.map(([, label]) => label)], rows, ""));
    root.append(group);
  }
  if (!departments.size) root.append(el("p", admitted.size ? "در این بازه پرونده‌ای با فیلترهای انتخابی پیدا نشد." : "پرونده پس از اولین پذیرش در این فهرست قرار می‌گیرد.", "panel data-message"));
}

function doctorRecord(c) {
  const record = el("article", undefined, "panel cc-record bt-form"); record.dataset.caseId = c.id; record.dataset.personId = c.personId;
  const head = el("header", undefined, "cc-record-head"), who = el("div");
  who.append(el("h3", person(c.personId)), el("p", `${demo.services[c.service]} · پذیرش ${receptionDay(c) ? dayLabel(receptionDay(c)) : "—"} · BMI ${caseBmi(c)}`, "muted"));
  head.append(who); record.append(head);

  const tabs = el("div", undefined, "bt-tab-row doctor-tabs"); tabs.setAttribute("role", "tablist");
  for (const [k, label] of (c.service==="ampoule"?[["ampoule","ثبت تزریق"]]:doctorTabs)) {
    if (k === "room" && c.service !== "surgery") continue;
    const t = action(label, () => { if(k==="room"){openUnifiedRoom(c.id);return;}doctorsState.tab = k; renderDoctors(); }, "bt-tab"); t.setAttribute("role", "tab"); t.setAttribute("aria-selected", String(doctorsState.tab === k));
    if (sectionDone(c, k)) t.append(el("span", " ✓", "bt-plus"));
    tabs.append(t);
  }
  record.append(careSummary(c));if(typeof personDocsBox==="function")record.append(personDocsBox(c.personId));record.append(tabs, doctorsState.tab === "ampoule" ? ampouleDoseForm(c) : doctorsState.tab === "room" ? action("باز کردن اتاق قوتی",()=>openUnifiedRoom(c.id),"text-button") : sectionForm(c, doctorsState.tab));
  return record;
}

function sectionForm(c, key) {
  const form = el("form", undefined, "bt-form"), set = el("fieldset", undefined, "bt-section"), grid = el("div", undefined, "bt-grid"), saved = c.doctor?.[key] || {}, inputs = {};
  set.append(el("legend", ({ surgeon: "ویزیت جراح", heart: "مشاورهٔ قلب", nutrition: "تغذیه" })[key]));
  const add = (label, control, wide) => { const l = el("label", undefined, `bt-field${wide ? " bt-wide bt-area" : ""}`); l.append(el("span", label), control); grid.append(l); inputs[label] = control; };
  if (key === "heart") add("بیماری قلبی", triState(c.emr?.["بیماری قلبی"]));
  if (key === "nutrition") {
    for (const f of ["قد", "وزن"]) { const i = el("input"); i.inputMode = "decimal"; i.value = c.emr?.[f] || c.consultation?.[f === "قد" ? "height" : "weight"] || ""; add(f === "قد" ? "قد (سانتی‌متر)" : "وزن (کیلوگرم)", i); inputs[f] = i; }
    const out = el("output", caseBmi(c)); add("BMI", out);
    for (const f of ["قد", "وزن"]) inputs[f].addEventListener("input", () => { out.textContent = bmiText(inputs["وزن"].value, inputs["قد"].value); });
  }
  for (const [field, choices] of Object.entries(demo.doctorSections[key])) {
    if (choices) { const s = el("select"); options(s, choices, saved[field] || "ثبت نشده"); add(field, s); }
    else add(field, noteBox(saved[field]), true);
  }
  set.append(grid); form.append(set, el("p", "گزینه‌ها پیشنهادی‌اند تا تب‌های جراح، قلب و تغذیهٔ CRM دیده شوند.", "data-message"));
  const bar = el("div", undefined, "bt-actions cc-actions"), save = el("button", "ثبت", "refresh-button"); save.type = "submit"; bar.append(save); form.append(bar);
  form.addEventListener("submit", event => {
    event.preventDefault();
    const data = Object.fromEntries(Object.keys(demo.doctorSections[key]).map(f => [f, inputs[f].value]));
    if (key === "heart") data["بیماری قلبی"] = inputs["بیماری قلبی"].value;
    if (key === "nutrition") { data["قد"] = inputs["قد"].value; data["وزن"] = inputs["وزن"].value; }
    try { demo.saveDoctorSection(c.id, key, data); returnToAdmissionList(c); message("admitted-status", "نظر پزشک در پرونده ذخیره شد."); } catch (e) { message("doctors-status", e.message, true); }
  });
  return form;
}

// Columns in the order of the Room tab: تاریخ مراجعه، بی‌ام‌ای، نوع بیمه، نوع عمل، نوبت عمل، بیمارستان، قیمت، توضیحات، وضعیت عمل، ماه مراجعه، پشتیبان، ارجاع جهت دریافت وام
function roomForm(c) {
  const form = el("form", undefined, "bt-form"), set = el("fieldset", undefined, "bt-section"), grid = el("div", undefined, "bt-grid"), room = c.room || {}, inputs = {};
  const done = demo.state.surgeries.find(s => s.caseId === c.id && s.status === "completed"), plan = demo.state.surgeries.find(s => s.caseId === c.id && s.status === "planned");
  set.append(el("legend", "اتاق قوتی", ), el("p", "مثل تب Room شیت قوتی؛ با ثبت تاریخ عمل، نوع، بیمارستان و پشتیبان، برنامهٔ عمل هم ساخته یا جابه‌جا می‌شود.", "data-message"));
  const ro = (label, value) => { const d = el("div", undefined, "bt-field"); d.append(el("span", label), el("output", value || "—")); grid.append(d); };
  const pick = (label, choices, value) => { const l = el("label", undefined, "bt-field"), s = el("select"); options(s, ["", ...choices], value || ""); l.append(el("span", label), s); grid.append(l); inputs[label] = s; };
  ro("تاریخ مراجعه", receptionDay(c) ? dayLabel(receptionDay(c)) : "");
  ro("بی‌ام‌ای", caseBmi(c));
  pick("بیمه پایه", demo.roomChoices["بیمه پایه"], room["بیمه پایه"] || ({"تأمین اجتماعی":"تأمین اجتماعی","سلامت":"سلامت ایرانیان","نیروهای مسلح":"نیروهای مسلح","آزاد":"ندارد (آزاد)"})[room["نوع بیمه"]] || "");
  pick("بیمه تکمیلی", demo.roomChoices["بیمه تکمیلی"], room["بیمه تکمیلی"]);
  pick("نوع عمل", demo.surgeryTypes, room["نوع عمل"] || plan?.type);
  const dl = el("label", undefined, "bt-field"), date = el("input"); date.inputMode = "numeric"; date.placeholder = "۱۴۰۵/۰۹/۱۰"; date.value = jalaliText(room["نوبت عمل"] || plan?.date || ""); dl.append(el("span", "نوبت عمل"), date); grid.append(dl);
  pick("بیمارستان", demo.surgeryLocations, room["بیمارستان"] || plan?.location);
  const pl = el("label", undefined, "bt-field"), price = moneyField(el("input")); price.value = room["قیمت"] ? formatRial(room["قیمت"]) : ""; pl.append(el("span", "قیمت (ریال)"), price); grid.append(pl);
  const tl = el("label", undefined, "bt-field bt-wide bt-area"), note = noteBox(room["توضیحات"]); tl.append(el("span", "توضیحات"), note); grid.append(tl);
  if (done) ro("وضعیت عمل", `عمل شده · ${dayLabel(done.actualDate)}`); else { pick("وضعیت عمل", demo.roomChoices["وضعیت عمل"], room["وضعیت عمل"]); pick("علت تغییر عمل", demo.exitReasons, room["علت تغییر عمل"]); }
  ro("ماه مراجعه", receptionDay(c) ? jalaliMonthName(receptionDay(c)) : "");
  pick("پشتیبان", demo.supportOwners, room["پشتیبان"] || plan?.supportOwner);
  pick("ارجاع جهت دریافت وام", demo.roomChoices["ارجاع جهت دریافت وام"], room["ارجاع جهت دریافت وام"] || "خیر");
  set.append(grid); form.append(set);
  const bar = el("div", undefined, "bt-actions cc-actions"), save = el("button", "ثبت اتاق قوتی", "refresh-button"); save.type = "submit"; bar.append(save);
  if (plan) bar.append(el("span", `برنامهٔ عمل: ${dayLabel(plan.date)} · ${plan.type} · ${plan.location}`, "muted"));
  form.append(bar);
  const feedback=el("p",undefined,"data-message room-save-feedback");feedback.id="room-save-status";feedback.setAttribute("role","status");feedback.setAttribute("aria-live","polite");bar.append(feedback);
  form.noValidate=true;
  const requiredForBooking=["نوع عمل","بیمارستان","پشتیبان"];
  const updateRequired=()=>{for(const field of requiredForBooking)inputs[field].required=Boolean(date.value.trim());};
  date.addEventListener("change",updateRequired);updateRequired();
  for(const control of [date,...Object.values(inputs)])control.addEventListener("change",()=>control.removeAttribute("aria-invalid"));
  const report=(text,error=false)=>{message("room-save-status",text,error);message("unified-room-status",text,error);};
  form.addEventListener("submit", event => {
    event.preventDefault();
    try {
      if(date.value.trim() && inputs["وضعیت عمل"]?.value!=="کنسل شده"){
        const missing=requiredForBooking.filter(field=>!inputs[field].value);
        if(missing.length){for(const field of missing)inputs[field].setAttribute("aria-invalid","true");report(`رزرو ثبت نشد؛ ${missing.join("، ")} را انتخاب کنید.`,true);inputs[missing[0]].focus();return;}
      }
      const data = { "توضیحات": note.value, "قیمت": parseRial(price.value) };
      for (const [k, s] of Object.entries(inputs)) if (s.value) data[k] = s.value;
      if (date.value.trim()) data["نوبت عمل"] = parseSheetDate(date.value);
      demo.saveRoom(c.id, data); renderAll();
      const reservation=demo.state.surgeries.find(s=>s.caseId===c.id&&s.status==="planned");
      if(reservation&&typeof pa==="object"){syncPatient?.();const fb=byId("room-save-status");setTimeout(()=>{if(!fb)return;if(pa.isObesity(reservation.type))fb.append(" ",action("مدارک عمل",()=>{preopState.open=reservation.id;navigateToView("preopcheck");},"text-button"));else fb.append(" · عمل درمانی مرحلهٔ آماده‌سازی قبل عمل ندارد (فقط مالی و توضیحات روز عمل).");});}
      report(reservation?`رزرو عمل ${dayLabel(reservation.date)} در ${reservation.location} ثبت شد؛ چک‌لیست قبل عمل ساخته شد و پرونده برای اطلاعات مالی آماده است.`:data["وضعیت عمل"]==="کنسل شده"?"لغو برنامهٔ عمل ثبت شد.":"اطلاعات اتاق قوتی ذخیره شد؛ هنوز نوبت عملی رزرو نشده است.");
    } catch (e) { report(e.message,true); }
  });
  return form;
}

// One shared room form, reached from both the admitted-patient list and the financial stage.
let roomCaseId=null;
const admittedState={day:todayISO,service:"all"};
const admissionIso=r=>{const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Tehran",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date(r.at));return ["year","month","day"].map(k=>parts.find(p=>p.type===k).value).join("-");};
function openUnifiedRoom(id){roomCaseId=id;contextJourneyId=journeyForCase(id)?.id || null;renderUnifiedRoom();navigateToView("hospital");}
function openDoctorCase(id,tab="surgeon"){
  if(tab==="room"){openUnifiedRoom(id);return;}
  doctorsState.open=id;doctorsState.tab=tab;setContext(journeyForCase(id)?.id);renderDoctors();navigateToView("doctors");
}
function returnToAdmissionList(c){
 const reception=demo.state.receptions.filter(r=>r.caseId===c.id).at(-1);doctorsState.open=null;contextJourneyId=null;
 admittedState.day=reception?admissionIso(reception):admittedState.day;renderAdmitted();navigateToView('admitted');
}
function careSummary(c){
 const box=el('section',undefined,'bt-section clinical-summary'),grid=el('dl',undefined,'demo-case-info');box.append(el('h3','خلاصهٔ بالینی و تصمیم‌های پرونده'),grid);
 const p=demo.people.find(p=>p.id===c.personId),r=demo.state.receptions.filter(r=>r.caseId===c.id).at(-1),m=c.medical||{},e=c.emr||{},con=c.consultation||{},s=demo.state.surgeries.filter(s=>s.caseId===c.id&&s.status!=='cancelled').at(-1);
 const pairs=[['بیمار',p?.name],['شماره تماس',p?.phone],['جنسیت',c.emr?.identity?.gender],['تاریخ تولد',(c.emr?.identity?.birthDate||p?.birthDate)?dayLabel(c.emr?.identity?.birthDate||p.birthDate):''],['خدمت درخواستی',demo.services[c.service]],['هدف جراحی',m['هدف مراجعه']||r?.profile?.surgeryGoal],['قد',e['قد']||con.height],['وزن',e['وزن']||con.weight],['BMI',caseBmi(c)],['داروهای مصرفی',m['داروهای مصرفی']],...Object.entries(m).filter(([k])=>!['داروهای مصرفی','هدف مراجعه'].includes(k)),...Object.entries(e).filter(([k])=>['بیماری قلبی','سابقه بستری','شرح سابقه جراحی','شرح بیماری خاص','توضیح تغذیه'].includes(k)),['بیمه پایه',r?.insurance||con.insurance],['بیمه تکمیلی',r?.supplementary||con.supplementary],['نوع بیمه',c.room?.['نوع بیمه']],['شرح مشاورهٔ فروش',con.note],['کارشناس فروش',c.owner]];
 for(const [key,name] of doctorTabs.filter(([k])=>k!=='room'))for(const [field,value] of Object.entries(c.doctor?.[key]||{}))if(field!=='at')pairs.push([name+' · '+field,value]);
 if(s)pairs.push(['عمل برنامه‌ریزی‌شده',s.type],['روز عمل',dayLabel(s.date)],['بیمارستان',s.location],['پشتیبان',s.supportOwner]);
 const recent=c.doses?.at(-1);if(recent)pairs.push(['آخرین تزریق',`${dayLabel(recent.date)} · ${recent.medicine} · ${faDigits(recent.dose)} ${recent.unit}`]);
 const refs=new Set(c.sourceRefs||[]);for(const record of demo.state.sourceRecords||[])if(refs.has(record.id))for(const field of record.fields)if(/^(قد|وزن|bmi|BMI|بی.ام.آی|دیابت|بیماری.*|حساسیت.*|سابقه.*|داروهای مصرفی|هدف جراحی|هدف مراجعه)$/.test(field.header))pairs.push(['منبع · '+field.header,field.value]);
 for(const [key,value] of pairs)if(value!==undefined&&value!==null&&!['','ثبت نشده','—'].includes(String(value)))grid.append(el('dt',key),el('dd',String(value)));
 box.append(action('دیدن پروندهٔ جامع',()=>openCase(c.id),'text-button'));return box;
}
function renderAdmitted(){
  const controls=byId("admitted-filters"),root=byId("admitted-root");if(!root)return;controls.replaceChildren(dayControl("روز پذیرش",admittedState.day,day=>{admittedState.day=day;renderAdmitted();}));
  const label=el("label","خدمت"),filter=el("select");options(filter,[{id:"all",name:"همهٔ خدمت‌ها"},...Object.entries(demo.services).map(([id,name])=>({id,name}))],admittedState.service);label.append(filter);controls.append(label);filter.addEventListener("change",()=>{admittedState.service=filter.value;renderAdmitted();});root.replaceChildren();
  const entries=demo.state.receptions.filter(r=>admissionIso(r)===admittedState.day).filter(r=>admittedState.service==="all"||demo.state.cases.find(c=>c.id===r.caseId)?.service===admittedState.service);
  const table=el("table",undefined,"bt-table"),head=el("thead"),tr=el("tr"),body=el("tbody"),wrap=el("div",undefined,"panel list-table");for(const name of ["بیمار","خدمت","ساعت نوبت","ساعت پذیرش","ثبت‌کننده نوبت","بخش تکمیل پرونده","عملیات"]){const th=el("th",name);th.scope="col";tr.append(th);}head.append(tr);table.append(head,body);wrap.append(table);root.append(wrap);
  // دسته‌بندی مثل روز مطب: ویزیت جراحی، بعد عمل، آمپول، درمانی، سایر
  const grpOf=r=>{const a=demo.state.appointments.find(x=>x.id===r.appointmentId),k=a?appointmentCategory(a):"";return ({obesity:0,postop:1,supportvisit:1,ampoule:2,therapeutic:3,beauty:4,nutrition:5})[k]??6;},grpNames=["ویزیت جراحی","ویزیت بعد عمل","آمپول","درمانی","زیبایی","تغذیه","سایر"];let lastG=-1;
  for(const r of entries.sort((a,b)=>grpOf(a)-grpOf(b)||a.at.localeCompare(b.at))){if(grpOf(r)!==lastG){lastG=grpOf(r);const gr=el("tr",undefined,"group-row"),gc=el("td",`${grpNames[lastG]} (${faDigits(entries.filter(x=>grpOf(x)===lastG).length)})`);gc.colSpan=7;gr.append(gc);body.append(gr);}const c=demo.state.cases.find(c=>c.id===r.caseId),a=demo.state.appointments.find(a=>a.id===r.appointmentId),row=el("tr"),name=el("td"),roleCell=el("td"),role=el("select"),cell=el("td");row.dataset.caseId=c.id;row.dataset.personId=c.personId;
    options(role,a && appointmentCategory(a)==="nutrition"?[{id:"nutrition",name:"تغذیه"}]:c.service==="surgery"?doctorTabs.map(([id,name])=>({id,name})):c.service==="ampoule"?[{id:"ampoule",name:"ثبت تزریق"}]:[{id:"file",name:"پروندهٔ خدمت"}]);role.setAttribute("aria-label",`بخش تکمیل ${person(c.personId)}`);roleCell.append(role);
    const open=()=>{if(c.service==="beauty" && canView("beautyfile")) { bfState.open=c.personId; navigateToView("beautyfile"); } else if(role.value==="file")openCase(c.id);else openDoctorCase(c.id,role.value);};name.append(action(person(c.personId),open,"row-open"));cell.append(action("باز کردن پرونده",open,"text-button"));row.append(name,el("td",appointmentServiceLabel(a)),el("td",a?.time?faDigits(a.time):"—"),el("td",clockTime(r.at)),el("td",a?.recordedBy || a?.owner || "—"),roleCell,cell);body.append(row);
  }
  if(!entries.length){const row=el("tr"),cell=el("td","پذیرشی در این روز ثبت نشده است.");cell.colSpan=7;row.append(cell);body.append(row);}
}
function renderUnifiedRoom(){
  // اتاق قوتی فقط بیمارانی که هنوز عمل نشده‌اند (پذیرش‌شده یا با رزرو عمل)؛ عمل‌شده‌ها به پشتیبانی رفته‌اند.
  const root=byId("unified-room-root");if(!root)return;root.replaceChildren();const operated=new Set(demo.state.surgeries.filter(s=>s.status==="completed").map(s=>s.caseId)),cases=doctorCases().filter(c=>c.service==="surgery"&&(!operated.has(c.id)||c.id===roomCaseId));
  if(!cases.some(c=>c.id===roomCaseId))roomCaseId=null;
  if(!roomCaseId){
    if (typeof can === "function" && (can("surgery") || can("doctor"))) {
      const add = el("details", undefined, "panel bt-section");
      add.append(el("summary", "ثبت مستقیم بیمار برای جراحی"));
      const form = el("form", undefined, "bt-form"), fields = section(form, "مشخصات بیمار");
      // اول جست‌وجوی بیمار موجود؛ اگر نبود، فقط نام و موبایل کافی است.
      const pick = field(fields, "بیمار موجود (جست‌وجوی نام یا شماره)", textInput("", 120)), list = el("datalist"); list.id = "room-existing-people";
      const label = p => `${p.name}${p.phone ? " · " + faDigits(String(p.phone).slice(-4)) : ""}`, byLabel = new Map();
      pick.addEventListener("focus", () => { if (list.childElementCount) return; for (const p of demo.people) { const t = label(p); byLabel.set(t, p.id); list.append(Object.assign(el("option"), { value: t })); } }, { once: true });
      pick.setAttribute("list", list.id); pick.placeholder = "خالی بگذارید اگر بیمار تازه است"; fields.append(list);
      const name = field(fields, "نام و نام خانوادگی", textInput("", 100));
      const phone = field(fields, "شمارهٔ همراه", textInput("", 15));
      phone.inputMode = "tel";
      pick.addEventListener("input", () => { const on = byLabel.has(pick.value); name.required = phone.required = !on; name.closest("label")?.toggleAttribute("hidden", on); phone.closest("label")?.toggleAttribute("hidden", on); });
      name.required = phone.required = true;
      const status = el("p", "", "data-message");
      status.setAttribute("role", "status");
      form.append(submitButton("ثبت و باز کردن پرونده"), status);
      form.addEventListener("submit", e => {
        e.preventDefault();
        try {
          const chosen = byLabel.get(pick.value);
          const c = demo.registerRoomPatient(chosen ? { personId: chosen } : {name:name.value, phone:normalizeDigits(phone.value)}, staffName(internal.me));
          storeSoon();
          openUnifiedRoom(c.id);
        } catch (error) { status.textContent = error.message; status.classList.add("warning"); }
      });
      add.append(form); root.append(add);
    }
    // E0: ردیف بدون نوع عمل یا روز رزرو «ناقص» است؛ با فیلتر «فقط ناقص‌ها» و دکمهٔ تکمیل (همان باز کردن پرونده).
    const lastPlan=c=>demo.state.surgeries.filter(s=>s.caseId===c.id&&s.status!=='cancelled').at(-1);
    const incomplete=c=>{const s=lastPlan(c);return !(s?.type||c.room?.['نوع عمل'])||!s?.date;};
    const nInc=cases.filter(incomplete).length,onlyInc=globalThis.roomOnlyIncomplete&&nInc>0;
    if(nInc){const lab=el('label',undefined,'room-incomplete-filter'),sel=el('select');sel.append(new Option('همهٔ پرونده‌ها','all'),new Option(`فقط ناقص‌ها (${faDigits(nInc)})`,'inc'));sel.value=onlyInc?'inc':'all';sel.addEventListener('change',()=>{globalThis.roomOnlyIncomplete=sel.value==='inc';renderUnifiedRoom();});lab.append(el('span','نمایش'),sel);root.append(lab);}
    const shownCases=onlyInc?cases.filter(incomplete):cases;
    const wrap=dataTable(['بیمار','تاریخ مراجعه','نوع عمل','روز رزرو','بیمارستان','پشتیبان','وضعیت'],shownCases.map(c=>{const s=lastPlan(c),inc=incomplete(c);return [action(person(c.personId),()=>openUnifiedRoom(c.id),'row-open'),receptionDay(c)?dayLabel(receptionDay(c)):'',s?.type||c.room?.['نوع عمل'],s?.date?dayLabel(s.date):'',s?.location||c.room?.['بیمارستان'],s?.supportOwner||c.room?.['پشتیبان'],inc?action('ناقص · تکمیل کن',()=>openUnifiedRoom(c.id),'tag cc-tag-due room-incomplete'):el('span','کامل','tag success')];}),'پروندهٔ پذیرش‌شده‌ای وجود ندارد.');root.append(wrap);return;}
  root.append(action('بازگشت به فهرست',()=>{roomCaseId=null;renderUnifiedRoom();},'text-button cc-back'));
  const c=cases.find(c=>c.id===roomCaseId);if(!c){root.append(el("p","پس از ثبت پذیرش، پروندهٔ جراحی اینجا نمایش داده می‌شود."));return;}
  const form=roomForm(c),layout=el("div",undefined,"room-reservation-layout");layout.append(roomSurgeryCalendar(c,form),form);root.append(careSummary(c),layout,importedSourceDetails(c));
  const plan=demo.state.surgeries.find(s=>s.caseId===c.id&&s.status==='planned');
  if(plan)root.append(action('ثبت مالی همین عمل',()=>openPatientFinance(plan.id),'text-button'));

}

let roomCalendarMonth=null,roomCalendarCase=null,roomCalendarEditing=false;
function roomSurgeryCalendar(c,form){
  const box=el("div",undefined,"booking-calendar room-surgery-calendar");box.id="room-surgery-calendar";
  const dateField=Array.from(form.querySelectorAll("label")).find(l=>l.querySelector("span")?.textContent==="نوبت عمل")?.querySelector("input");
  if(!dateField)return box;dateField.readOnly=true;dateField.placeholder="از تقویم روزهای عمل انتخاب کنید";
  if(roomCalendarCase!==c.id){roomCalendarCase=c.id;roomCalendarMonth=jalaliMonthStart(c.room?.["نوبت عمل"] || todayISO);roomCalendarEditing=false;}
  const draw=()=>{
    box.replaceChildren();roomCalendarMonth ||= jalaliMonthStart(todayISO);const days=jalaliMonthDays(roomCalendarMonth),head=el("div",undefined,"calendar-head"),grid=el("div",undefined,"calendar-grid");
    head.append(action("ماه قبل",()=>{roomCalendarMonth=jalaliMonthStart(addDays(roomCalendarMonth,-1));draw();},"text-button"),el("strong",`روزهای عمل ${jalaliMonthName(roomCalendarMonth)}`),action("ماه بعد",()=>{roomCalendarMonth=addDays(days.at(-1),1);draw();},"text-button"));
    const edit=action(roomCalendarEditing?"پایان تعیین روزها":"تعیین روزهای عمل",()=>{roomCalendarEditing=!roomCalendarEditing;draw();},"text-button");edit.setAttribute("aria-pressed",String(roomCalendarEditing));box.append(head,edit);
    for(const w of ["ش","ی","د","س","چ","پ","ج"])grid.append(el("span",w,"calendar-weekday"));for(let i=0;i<persianWeekday(roomCalendarMonth);i++)grid.append(el("span","","calendar-blank"));
    const selected=dateField.value?parseSheetDate(dateField.value):null;
    for(const day of days){const available=demo.state.surgeryDays.includes(day),reserved=demo.state.surgeries.filter(s=>s.date===day&&s.status!=="cancelled"),button=action("",()=>{try{
      if(roomCalendarEditing){demo.setSurgeryDay(day,!available);renderSurgeryCalendar();draw();return;}
      dateField.value=jalaliText(day);dateField.dispatchEvent(new Event("change",{bubbles:true}));draw();
    }catch(e){message("unified-room-status",e.message,true);}},`calendar-day${available?" operating-day":""}${reserved.length?" filled":""}${selected===day?" selected":""}`);
      button.dataset.day=day;button.disabled=!roomCalendarEditing&&!available;button.setAttribute("aria-label",`${dayLabel(day)} · ${available?"روز جراحی":"تعریف نشده"}${reserved.length?` · ${reserved.length} رزرو`:""}`);
      button.append(el("strong",faDigits(Number(sheetDate(day).slice(8)))));if(reserved.length)button.append(el("small",`${faDigits(reserved.length)} رزرو`));else if(available)button.append(el("small","روز عمل"));const hosp=demo.state.surgeryDayHospitals?.[day];if(available&&hosp)button.append(el("small",hosp,"muted"));grid.append(button);
    }
    box.append(grid);
    // روز انتخاب‌شده: فهرست بیمارانی که آن روز نوبت عمل دارند (نام، BMI، بیمه، قیمت، پشتیبان) + توازن پشتیبان‌ها
    const pick=selected||(roomCalendarEditing?null:null);if(pick){const list=demo.state.surgeries.filter(x=>x.date===pick&&x.status!=="cancelled");const sec=el("section",undefined,"room-day-list");sec.append(el("h4",`نوبت‌های عمل ${dayLabel(pick)} (${faDigits(list.length)} عمل)`));
      sec.append(tagCaseRows(list.map(x=>x.caseId),dataTable(["بیمار","نوع عمل","BMI","بیمهٔ پایه","بیمهٔ تکمیلی","قیمت (ریال)","پشتیبان"],list.map(x=>{const cc=demo.state.cases.find(k=>k.id===x.caseId)||{},r=cc.room||{};return [person(cc.personId),x.type||r["نوع عمل"]||"—",typeof caseBmi==="function"?caseBmi(cc)||"—":"—",r["بیمه پایه"]||r["نوع بیمه"]||"—",r["بیمه تکمیلی"]||"—",r["قیمت"]?faNumber(r["قیمت"]):"—",x.supportOwner||r["پشتیبان"]||"—"];}),"هنوز نوبتی برای این روز ثبت نشده.")));
      const counts={};for(const o of demo.supportOwners)counts[o]=0;for(const x of list)if(x.supportOwner&&counts[x.supportOwner]!==undefined&&x.caseId!==c.id)counts[x.supportOwner]++;
      sec.append(el("p",`پشتیبان‌ها در این روز: ${Object.entries(counts).map(([o,n])=>`${o} ${faDigits(n)}`).join(" · ")}`,"muted support-balance"));box.append(sec);}
  };draw();return box;
}

function ampouleDoseForm(c){
 const form=el('form',undefined,'bt-form'),set=el('fieldset',undefined,'bt-section'),grid=el('div',undefined,'bt-grid'),inputs={};set.append(el('legend','ثبت تزریق انجام‌شده'));
 for(const [key,label] of [['date','تاریخ تزریق'],['medicine','نام دارو'],['dose','دوز'],['unit','واحد دوز'],['provider','پزشک / ثبت‌کننده'],['note','یادداشت']]){const field=el('input');field.required=key!=='note';field.maxLength=key==='note'?300:100;if(key==='date')field.value=jalaliText(todayISO);if(key==='provider'&&typeof whoAmI==='function')field.value=whoAmI();if(key==='dose')field.inputMode='decimal';inputs[key]=field;grid.append(labelled(label,field));}
 set.append(grid);const save=el('button','ثبت تزریق','refresh-button');save.type='submit';form.append(set,save);
 // دوز تثبیت (پزشک آمپول): بعد از ثبت، موعد تزریق بعدی در گزارش آمپول و میز کار دیده می‌شود.
 const stab=el('details',undefined,'cc-auto-details'),cur=c.ampouleStabilization;stab.append(el('summary',cur?`دوز تثبیت: ${cur.medicine} ${faDigits(cur.dose)} ${cur.unit} هر ${faDigits(cur.intervalDays)} روز · موعد بعدی ${jalaliText(demo.ampouleNextDue(c))}`:'تعیین دوز تثبیت (پزشک آمپول)'));
 const sg=el('div',undefined,'bt-grid'),si={};for(const [k,l,v] of [['medicine','دارو',cur?.medicine||''],['dose','دوز تثبیت',cur?.dose||''],['unit','واحد',cur?.unit||'mg'],['intervalDays','فاصلهٔ تزریق (روز)',cur?.intervalDays||7],['by','پزشک',cur?.by||'']]){const f=el('input');f.value=v;if(k==='dose'||k==='intervalDays')f.inputMode='decimal';si[k]=f;sg.append(labelled(l,f));}
 stab.append(sg,action('ثبت دوز تثبیت',()=>{try{demo.setAmpouleStabilization(c.id,{medicine:si.medicine.value,dose:faToEn(si.dose.value),unit:si.unit.value,intervalDays:faToEn(si.intervalDays.value),by:si.by.value});form.replaceWith(ampouleDoseForm(c));if(typeof storeSoon==='function')storeSoon();}catch(e){stab.append(el('p',e.message,'data-message warning'));}}, 'refresh-button'));form.append(stab);
 form.addEventListener('submit',event=>{event.preventDefault();try{demo.saveAmpouleDose(c.id,{...Object.fromEntries(Object.entries(inputs).map(([k,v])=>[k,v.value])),date:parseSheetDate(inputs.date.value),dose:normalizeDigits(inputs.dose.value)});returnToAdmissionList(c);}catch(e){message('doctors-status',e.message,true);}});return form;
}
