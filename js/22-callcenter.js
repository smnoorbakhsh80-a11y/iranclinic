"use strict";
// صفحهٔ کارشناس‌ها: فهرست با صف‌ها و پروندهٔ کامل، لید جدید، ستایش.

const operatorViews={ccsalmani:"سلمانی",ccmohseni:"محسنی‌پور",ccampoule:"مسئول آمپول"};
const sheetDrafts=new Map();
const ampouleSheetFields=["شماره لید","تاریخ ورود (شمسی)","نام و نام خانوادگی","شماره تماس","نوع لید","منبع لید","نتیجه فعلی","تاریخ نوبت یا پیگیری بعدی (شمسی)","تعداد تزریق انجام‌شده","تاریخ آخرین تزریق (شمسی)","توضیحات","تاریخ میلادی","هفته","وضعیت زمانی","روز هفته","نوع تماس (ویپ یا شماره)","حضور یا عدم حضور در نوبت","ساعت نوبت یا ویزیت"];
const ownerView=owner=>Object.keys(operatorViews).find(v=>operatorViews[v]===owner) || "ccampoule";
const faDate=new Intl.DateTimeFormat("en-US-u-ca-persian",{timeZone:"Asia/Tehran",year:"numeric",month:"2-digit",day:"2-digit"});
// هر روز فقط یک بار به شمسی تبدیل می‌شود (Intl کند است و در حلقه‌های بزرگ هزاران بار صدا زده می‌شد).
const sheetDateMemo=new Map();
function sheetDate(iso){if(!iso)return "";const k=String(iso).slice(0,10);let out=sheetDateMemo.get(k);if(out!==undefined)return out;const p=faDate.formatToParts(new Date(`${k}T12:00:00Z`));out=["year","month","day"].map(x=>p.find(v=>v.type===x).value).join("/");if(sheetDateMemo.size>20000)sheetDateMemo.clear();sheetDateMemo.set(k,out);return out;}
function parseSheetDate(text){
  const value=normalizeDigits(String(text).trim());if(!value)return "";
  const m=/^(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})$/.exec(value);if(!m)throw new Error("تاریخ را به شکل ۱۴۰۵/۰۸/۲۴ وارد کنید.");
  const y=Number(m[1]),mo=Number(m[2]),d=Number(m[3]);
  if(y>1700){const iso=`${m[1]}-${m[2].padStart(2,"0")}-${m[3].padStart(2,"0")}`;if(!Number.isFinite(new Date(`${iso}T12:00:00Z`).getTime()) || new Date(`${iso}T12:00:00Z`).toISOString().slice(0,10)!==iso)throw new Error("تاریخ معتبر نیست.");return iso;}
  if(!isValidJalaliDate(value))throw new Error("تاریخ شمسی معتبر نیست.");
  const wanted=`${y}/${String(mo).padStart(2,"0")}/${String(d).padStart(2,"0")}`,start=new Date(`${y+621}-03-15T12:00:00Z`);
  for(let i=0;i<375;i++){const candidate=new Date(start.getTime()+i*86400000).toISOString().slice(0,10);if(sheetDate(candidate)===wanted)return candidate;}
  throw new Error("این روز در تقویم شمسی وجود ندارد.");
}
function openOperatorLead(lead,returnView=null){
  if (typeof leadsMyOwner === "function" && leadsMyOwner() !== "all" && leadsMyOwner() !== lead.owner) throw new Error("این لید به شما تخصیص ندارد.");
  if(!lead.owner)throw new Error("ابتدا لید آمپول را بردارید.");
  lead.sheetAccepted=true;const view=ownerView(lead.owner);(ccView[view] ||= {preset:"all",from:"",to:"",queue:"all",source:"all",open:null}).open=lead.id;ccView[view].returnView=returnView;ccView[view].mode=null;navigateToView(view);if(!demo.state.importedAban)renderOperatorSheets();
  const record=byId(`${view}-table`).querySelector(`.cc-record[data-lead-id="${lead.id}"]`);record?.scrollIntoView({block:"start"});record?.querySelector('[data-field="شرح مکالمه"], [data-field="توضیحات"]')?.focus({preventScroll:true});
}
function sheetValues(l){
  const p=demo.people.find(p=>p.id===l.personId),a=demo.state.appointments.filter(a=>a.leadId===l.id).at(-1);
  const values={"نوع لید":"جدید","نتیجه اولیه":l.sheetResult || (l.result==="نوبت کلینیک"?(l.service==="ampoule"?"نوبت مطب امپول":"نوبت مطب جراحی"):""),"نتیجه فعلی":l.sheetResult || (l.result==="نوبت کلینیک"?"نوبت مطب":""),"نام و نام خانوادگی":p.name,"شماره تماس":p.phone,"منبع لید":l.source,"خدمت مورد نظر":demo.services[l.service],"تاریخ دریافت لید":sheetDate(l.receivedDate || l.history[0].at),"تاریخ ورود (شمسی)":sheetDate(l.receivedDate || l.history[0].at),"شماره لید":l.id,"توضیحات ورودی":l.intakeNote || l.intake?.["توضیحات"] || "","تاریخ ثبت در دایرکت (از لید ستایش)":sheetDate(l.receivedDate),"bmi":l.bmi ?? "","قد":l.consultation.height,"وزن":l.consultation.weight,"بیمه پایه":l.consultation.insurance,"بیمه تکمیلی":l.consultation.supplementary,"تاریخ نوبت":a?sheetDate(a.date):"","حضور در مطب":a?statusLabels[a.status]:"","حضور یا عدم حضور در نوبت":a?statusLabels[a.status]:"","ساعت نوبت یا ویزیت":a?.time || "",...l.sheetData,...sheetDrafts.get(l.id)};
  // Surgery outcome comes from the operating-room confirmation on the same case, never typed by the call center.
  const c=demo.state.cases.find(c=>c.personId===l.personId && c.service===l.service),done=c && demo.state.surgeries.find(s=>s.caseId===c.id && s.status==="completed");
  if(l.service==="surgery"){values["عمل شده"]=done?"شد":"";values["تاریخ عمل شده"]=done?sheetDate(done.actualDate):"";
    // نوبت عمل قوتی و وضعیت مدارک قبل عمل برای کال‌سنتر (فقط‌خواندنی، از مرحلهٔ خودش).
    const planned=c&&demo.state.surgeries.filter(s=>s.caseId===c.id&&s.status==="planned").sort((x,y)=>x.date.localeCompare(y.date))[0];
    if(planned){values["نوبت عمل (قوتی)"]=`${sheetDate(planned.date)} · ${planned.type} · ${planned.location}`;const items=demo.mizitoChecklist(c.id).filter(i=>i.index!==undefined),open=items.filter(i=>!i.done).map(i=>i.label);values["مدارک قبل عمل"]=open.length?`ناقص: ${open.join("، ")}`:"کامل";}}
  if(a){values["تاریخ نوبت"]=sheetDate(a.date);if(l.owner==="مسئول آمپول" && /نوبت مطب/.test(l.sheetResult || ""))values["تاریخ نوبت یا پیگیری بعدی (شمسی)"]=sheetDate(a.date);}
  return values;
}
const EXIT_GENERIC=/^(عدم تمایل|سایر|کنسل)$/;
const EXIT_FROM_RESULT=[[/هزینه/,"قیمت"],[/رفت و آمد|شهرستانی/,"مسافت"],[/جای دیگر/,"رقیب"],[/ترس/,"ترس"],[/مخالفت|موارد پزشکی|کیس عمل نیست/,"سایر"]];
const NEEDS_REASON=/نیازمند پیگیری|نیاز به پیگیری|عدم تمایل|کنسلی بخاطر هزینه|تماس مجدد/;
function financeConsultFields(values) {
  const box = el("fieldset", undefined, "consult-finance");
  box.append(el("legend", "مشاوره مالی"));
  for (const key of ["مبلغ اولیه", "توضیحات مالی"]) {
    const label = el("label", key === "مبلغ اولیه" ? "مبلغ اولیه (تومان)" : key);
    const input = el(key === "مبلغ اولیه" ? "input" : "textarea");
    if (key === "مبلغ اولیه") input.inputMode = "numeric";
    input.value = values[key] || "";
    input.addEventListener("input", () => { values[key] = input.value; });
    label.append(input); box.append(label);
  }
  return box;
}
function callConsultNote(raw, values, note) {
  if (raw === "مشاوره مالی") {
    const amount = normalizeDigits(String(values["مبلغ اولیه"] || "")).replace(/[,٬]/g, "").trim();
    const explanation = String(values["توضیحات مالی"] || "").trim();
    if (!/^\d+$/.test(amount) || !Number.isSafeInteger(Number(amount)) || Number(amount) <= 0 || !explanation)
      throw new Error("مبلغ اولیه به تومان و توضیحات مالی را وارد کنید.");
    values["مبلغ اولیه"] = amount;
    return [amount + " تومان", explanation, note].filter(Boolean).join(" · ");
  }
  return note;
}
function saveOperatorRow(lead,values,view,goBooking=false){
  const isAmp=lead.owner==="مسئول آمپول",firstRaw=values[isAmp?"نتیجه فعلی":"نتیجه اولیه"] || "";
  // نتیجهٔ آخرین پیگیری (نهایی، بعد اولیه) اگر نوبت مطب باشد، همان مسیر نوبت‌دهی را می‌رود؛ نه فقط نتیجهٔ تماس اول.
  const fuRaw=values["نتیجه پیگیری نهایی"]||values["نتیجه پیگیری اولیه"]||values["نتیجه پیگیری"]||"",raw=/نوبت مطب|نوبت کلینیک/.test(fuRaw)&&!/نوبت مطب|نوبت کلینیک/.test(firstRaw)?fuRaw:firstRaw;
  // علت خروج (بند ۳ دوئت): نتیجه‌های خروج کلی علت از فهرست بسته می‌خواهند؛ نتیجه‌های مشخص خودشان علت دارند.
  const exitGiven=demo.exitReasonOf(values["علت خروج"]),exitAuto=EXIT_FROM_RESULT.find(([re])=>re.test(raw))?.[1]||"";
  if(EXIT_GENERIC.test(raw)&&!exitGiven){const e=new Error("علت خروج را از فهرست انتخاب کنید.");e.needsExitReason=true;throw e;}
  if(exitGiven&&!String(values["توضیح نتیجه"]||"").trim())values["توضیح نتیجه"]=String(values["علت خروج"]).trim();
  const note=String(values[isAmp?"توضیحات":"شرح مکالمه"] || "").trim();if(note.length>300)throw new Error("شرح تماس حداکثر ۳۰۰ نویسه است.");
  const dated=values[isAmp?"تاریخ نوبت یا پیگیری بعدی (شمسی)":lead.owner==="محسنی‌پور"?"تاریخ پیگیری":"تاریخ پیگیری اولیه"] || "";
  const booking=/نوبت مطب|نوبت کلینیک/.test(raw),follow=/پیگیری|بی پاسخ|بی‌پاسخ|تماس مجدد/.test(raw)||(typeof CALL_FOLLOW_RESULTS!=="undefined"&&CALL_FOLLOW_RESULTS.test(raw));
  // نتیجه‌هایی که توضیح اجباری دارند (درخواست مدیر): نیازمند پیگیری، عدم تمایل، کنسلی بخاطر هزینه، تماس مجدد
  // توضیح اجباری: «توضیح نتیجه» یا اگر خالی است، همان «شرح مکالمه» کافی است. کادر خالیِ اجباری قرمز می‌شود.
  const rec0=document.querySelector(`.cc-record[data-lead-id="${lead.id}"]`);rec0?.querySelectorAll('[aria-invalid="true"]').forEach(n=>n.removeAttribute("aria-invalid"));
  if(NEEDS_REASON.test(raw)&&!String(values["توضیح نتیجه"]||"").trim()){if(note)values["توضیح نتیجه"]=note;else{for(const n of rec0?.querySelectorAll(`.result-reason textarea, [data-field="${isAmp?"توضیحات":"شرح مکالمه"}"]`)||[]){n.setAttribute("aria-invalid","true");}rec0?.querySelector('[aria-invalid="true"]')?.focus();throw new Error(`برای نتیجهٔ «${raw}» توضیح لازم است؛ «شرح مکالمه» یا «توضیح نتیجه» را بنویسید (کادر قرمز).`);}}
  if(String(values["توضیح نتیجه"]||"").length>300)throw new Error("توضیح نتیجه حداکثر ۳۰۰ نویسه است.");
  let due="";if(follow && dated){due=parseSheetDate(dated);if(due<new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Tehran",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(demo.now())))throw new Error("تاریخ پیگیری نباید در گذشته باشد.");if(demo.state.salesFollowups.some(f=>f.leadId===lead.id && f.status==="done") && !demo.state.salesFollowups.some(f=>f.leadId===lead.id && f.status==="open"))throw new Error("سه پیگیری انجام شده؛ نیازمند تصمیم مسئول است.");}
  for(const [field,value] of Object.entries(values))if(field.startsWith("تاریخ") && value && !["تاریخ دریافت لید","تاریخ ورود (شمسی)","تاریخ ثبت در دایرکت (از لید ستایش)","تاریخ نوبت"].includes(field))parseSheetDate(value);
  if(booking && ((/جراحی/.test(raw)&&lead.service!=="surgery") || (/[اآ]مپول/.test(raw)&&lead.service!=="ampoule")))throw new Error("نوع نوبت با خدمت این لید هم‌خوان نیست؛ خدمت درست را انتخاب کنید.");

  if(booking && /زیبایی/.test(raw) && lead.service !== "beauty")throw new Error("نوبت زیبایی را برای لید با خدمت زیبایی ثبت کنید.");
  if(booking && /درمانی/.test(raw) && lead.service!=="surgery")throw new Error("نوبت درمانی برای لید جراحی است.");
  const consultNote = callConsultNote(raw, values, note);
  const referTo=/ارجاع به پشتیبانی/.test(raw)?"support":/ارجاع زیبایی/.test(raw)?"beauty":"";
  if(referTo)demo.refer(lead.personId,referTo,`کال‌سنتر · ${isAmp?"عبداللهی":lead.owner}`,note,lead.service);
  if(typeof consultFromCallResult==="function")consultFromCallResult(lead,raw,consultNote); // مشاوره‌ها و پیگیری بیمار (42-patient-work.js)
  if(raw){const result=booking?"نوبت کلینیک":follow?"نیاز به پیگیری":raw==="عدم تمایل"?raw:"سایر";
    demo.consult(lead.id,result,{height:faToEn(values["قد"] || lead.consultation.height || ""),weight:faToEn(values["وزن"] || lead.consultation.weight || ""),insurance:["دارد","ندارد"].includes(values["بیمه پایه"])?values["بیمه پایه"]:"ثبت نشده",supplementary:["دارد","ندارد"].includes(values["بیمه تکمیلی"])?values["بیمه تکمیلی"]:"ثبت نشده",note});
    if(due)demo.setFollowupDate(lead.id,due);
  }
  if(lead.consultation.height && lead.consultation.weight)lead.bmi=Number((Number(lead.consultation.weight)/(Number(lead.consultation.height)/100)**2).toFixed(1));
  if(raw)delete lead.backTag; // برچسب «برگشت از …» با نتیجهٔ تازهٔ کارشناس پاک می‌شود
  { const lock = ccSourceLock(lead); if (lock) values["نحوه آشنایی"] = lock; }
  if(EXIT_GENERIC.test(raw)||exitAuto)lead.exitReason=exitGiven||exitAuto;else delete lead.exitReason;
  lead.sheetData={...values};lead.sheetResult=raw;if(values["توضیح نتیجه"])lead.resultNote=String(values["توضیح نتیجه"]).trim();sheetDrafts.set(lead.id,{...values});
  renderAll();message(`${view}-status`,follow?(due?"تماس و تاریخ پیگیری ثبت شد.":"تماس ثبت شد؛ پیگیری با فاصلهٔ ۴۸ ساعت در صف قرار گرفت."):"اطلاعات این ردیف ثبت شد.");
  if(booking && goBooking)beginBooking(lead,/درمانی/.test(raw)?"therapeutic":/[اآ]مپول/.test(raw)?"ampoule":/زیبایی/.test(raw)?"beauty":/تغذیه/.test(raw)?"nutrition":lead.service==="ampoule"?"ampoule":"obesity");
}
// Call-center workspace. First a filtered list (date + queue + source); a click opens one full patient record.
const ccView = {};
// روش آشنایی که همکاران سایت و اینستاگرام ثبت کرده‌اند قفل است (درخواست مدیر ۱۴۰۵/۰۹/۱۴): بیمار ممکن است بعداً روش دیگری بگوید.
const CC_INTAKE_SOURCE = /سایت|اینستا|دایرکت|ستایش/;
function ccSourceLock(l) { if (!l || !(l.intake || CC_INTAKE_SOURCE.test(l.source || ""))) return ""; return l.intake?.["نحوه آشنایی"] || l.sheetData?.["نحوه آشنایی"] || l.source || ""; }
const ccSections = {
  surgery: [
    ["اطلاعات لید", "از ورودی ستایش، فاطمه یا تماس مستقیم", ["نام و نام خانوادگی", "شماره تماس", "تاریخ دریافت لید", "منبع لید", "خدمت مورد نظر", "تاریخ ثبت در دایرکت (از لید ستایش)", "توضیحات ورودی"]],
    ["مشخصات و مشاوره", "", ["نحوه آشنایی", "شهر", "قد", "وزن", "bmi", "بیمه پایه", "بیمه تکمیلی"]],
    ["تماس اولیه", "", ["تاریخ ارتباط با لید", "نتیجه اولیه", "شرح مکالمه"]],
    ["پیگیری‌ها", "تاریخ خالی یعنی ۴۸ ساعت بعد", ["تاریخ پیگیری اولیه", "نتیجه پیگیری اولیه", "تاریخ پیگیری نهایی", "نتیجه پیگیری نهایی"]],
    ["مسیر بعد از تماس", "خودکار از نوبت، روز کلینیک و اتاق عمل", ["تاریخ نوبت", "حضور در مطب", "نوبت عمل (قوتی)", "مدارک قبل عمل", "عمل شده", "تاریخ عمل شده"]],
  ],
  ampoule: [
    ["اطلاعات لید", "از ورودی آمپول یا مخزن مشترک", ["نام و نام خانوادگی", "شماره تماس", "شماره لید", "تاریخ ورود (شمسی)", "نوع لید", "منبع لید", "توضیحات ورودی"]],
    ["تماس", "", ["نوع تماس (ویپ یا شماره)", "نتیجه فعلی", "تاریخ نوبت یا پیگیری بعدی (شمسی)", "توضیحات"]],
    ["نوبت و تزریق", "حضور و ساعت از روز کلینیک می‌آید", ["ساعت نوبت یا ویزیت", "حضور یا عدم حضور در نوبت", "تعداد تزریق انجام‌شده", "تاریخ آخرین تزریق (شمسی)"]],
  ],
};
const ccQueues = [
  ["all", "همهٔ لیدها"],
  ["today", "پیگیری (همه)"], ["fu48", "پیگیری ۴۸ ساعته"], ["fudated", "پیگیری تاریخ‌دار"], ["new", "بدون نتیجه"], ["noanswer", "بی پاسخ"], ["docs", "در حال تکمیل مدارک"],
  ["booked", "نوبت گرفته"], ["noshow", "عدم مراجعه به کلینیک"], ["waiting", "در انتظار عمل"], ["operated", "عمل‌شده‌ها"],
];
const ccQueueHints = {
  all:"تمام لیدهای دریافت‌شده در محیط فعلی",
  today: "پیگیری‌های ۴۸ ساعته و تاریخ‌دار که تا پایان بازه سررسید شده‌اند (عقب‌افتاده‌ها هم)",
  fu48: "پیگیری خودکار ۴۸ ساعت بعد از تماس که سررسید شده", fudated: "پیگیری با تاریخی که کارشناس تعیین کرده و سررسید شده",
  new: "لیدهای دریافت‌شده در بازه که هنوز نتیجهٔ تماس ندارند", noanswer: "لیدهای دریافت‌شده در بازه با نتیجهٔ «بی پاسخ»",
  docs: "لیدهای دریافت‌شده در بازه با نتیجهٔ «تکمیل مدارک»", booked: "نوبت مطب در بازه",
  noshow: "نوبتِ بدون حضور یا پذیرش در بازه؛ هر نفر تا یک هفته پس از تاریخ نوبت", waiting: "برنامهٔ عمل در بازه، به ترتیب تاریخ عمل", operated: "عمل‌های تأییدشده در بازه",
};
const TEHRAN_DAY_FMT = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit" });
const tehranDay = iso => TEHRAN_DAY_FMT.format(new Date(iso));
// نمایهٔ ساختاری برای وضعیت لید (نوبت، پرونده، عمل، پیگیری)؛ وضعیت‌ها هنگام خواندن روی فهرست کوچک هر لید سنجیده می‌شوند.
let ccIdx = { key: "", v: null };
function ccIndex() {
  const st = demo.state, key = `${st.appointments.length}:${st.cases.length}:${st.surgeries.length}:${st.salesFollowups.length}:${demo.people.length}`;
  if (ccIdx.key === key) return ccIdx.v;
  const push = (m, k, x) => { const a = m.get(k); if (a) a.push(x); else m.set(k, [x]); };
  const apLead = new Map(), apPerson = new Map(), caseBy = new Map(), surg = new Map(), fus = new Map(), pos = new Map();
  st.appointments.forEach((a, i) => pos.set(a, i));
  for (const a of st.appointments) { if (a.leadId) push(apLead, a.leadId, a); push(apPerson, `${a.personId}|${a.service}`, a); }
  for (const c of st.cases) { const k = `${c.personId}|${c.service}`; if (!caseBy.has(k)) caseBy.set(k, c); }
  for (const s of st.surgeries) push(surg, s.caseId, s);
  for (const f of st.salesFollowups) push(fus, f.leadId, f);
  // پروندهٔ هم‌نامِ نوبت‌دار: ورودی‌های بی‌شماره گاهی پروندهٔ جدا می‌سازند؛ خودکار ادغام نمی‌شوند ولی در فهرست علامت می‌خورند.
  const nm = s => String(s || "").replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/[\s\u200c]+/g, " ").trim(), booked = new Set();
  const nameOf = new Map(demo.people.map(p => [p.id, nm(p.name)]));
  for (const a of st.appointments) if (["booked", "arrived"].includes(a.status)) booked.add(nameOf.get(a.personId) + "|" + a.service);
  const twin = l => { const n = nameOf.get(l.personId); return !!n && n.length > 4 && booked.has(n + "|" + l.service); };
  return (ccIdx = { key, v: { apLead, apPerson, caseBy, surg, fus, pos, twin } }).v;
}
const dayDiff = (a, b) => Math.round((new Date(`${a}T12:00:00Z`) - new Date(`${b}T12:00:00Z`)) / 86400000);
// A result counts as recorded whether it came from this page (sheetResult) or from a consult saved elsewhere.
function ccResult(l) {
  if (l.sheetResult) return l.sheetResult;
  const saved = l.sheetData?.["نتیجه فعلی"] || l.sheetData?.["نتیجه اولیه"];
  if (saved) return saved;
  if (l.result === "نوبت کلینیک") return "نوبت مطب";
  if (!l.history.some(h => h.text.startsWith("نتیجهٔ تماس"))) return "";
  return ({ "نوبت کلینیک": "نوبت مطب", "بی‌پاسخ": "بی پاسخ", "نیاز به پیگیری": "نیازمند پیگیری مجدد" })[l.result] || l.result;
}
function ccState(l) {
  const result = ccResult(l);
  const ix = ccIndex();
  const open = (ix.fus.get(l.id) || []).filter(f => f.status === "open").sort((a, b) => a.dueAt.localeCompare(b.dueAt))[0];
  const a = [...new Set([...(ix.apLead.get(l.id) || []), ...(ix.apPerson.get(`${l.personId}|${l.service}`) || [])])].sort((x, y) => x.date.localeCompare(y.date) || ix.pos.get(x) - ix.pos.get(y)).at(-1);
  const c = ix.caseBy.get(`${l.personId}|${l.service}`);
  const surgeries = c ? ix.surg.get(c.id) || [] : [];
  const done = surgeries.find(s => s.status === "completed"), planned = surgeries.find(s => s.status === "planned");
  const missed = a && (a.status === "no_show" || (a.status === "booked" && a.date < todayISO)) && dayDiff(todayISO, a.date) <= 7;
  const received = l.receivedDate || tehranDay(l.history[0].at);
  const q = { all:true,today: !!open && tehranDay(open.dueAt) <= todayISO && !(a?.status === "arrived" || done || planned), new: !result && !a && !done && !planned && !open, ghouti: result === "ارجاع به قوتی", onlineDoctor: ["ارجاع ویزیت آنلاین دکتر", "مشاوره انلاین جراحی"].includes(result), noanswer: /بی پاسخ|بی‌پاسخ/.test(result), booked: !!a && ["booked", "arrived"].includes(a.status) && !missed, docs: /تکمیل مدارک/.test(result), noshow: !!missed, operated: !!done, waiting: !!planned };
  // یک بیمار فقط در صف وضعیت فعلی‌اش: نتیجهٔ آخرین پیگیری جای نتیجهٔ اولیه را می‌گیرد، و نوبت، برنامهٔ عمل یا عمل
  // (هر جای پنل ثبت شده باشد) لید را از صف‌های «بدون نتیجه»، «بی‌پاسخ»، «تکمیل مدارک» و ارجاع‌ها بیرون می‌برد.
  const sd = l.sheetData || {}, latest = sd["نتیجه پیگیری نهایی"] || sd["نتیجه پیگیری اولیه"] || sd["نتیجه پیگیری"] || result;
  if (latest !== result) { q.noanswer = /بی پاسخ|بی‌پاسخ/.test(latest); q.docs = /تکمیل مدارک/.test(latest); q.ghouti = latest === "ارجاع به قوتی"; q.onlineDoctor = ["ارجاع ویزیت آنلاین دکتر", "مشاوره انلاین جراحی"].includes(latest); }
  if (q.noshow || done || planned || q.booked) q.new = q.noanswer = q.docs = q.ghouti = q.onlineDoctor = false;
  if (done) q.waiting = false;
  if (done || planned) q.booked = q.noshow = false;
  if (q.docs || q.ghouti || q.onlineDoctor) q.noanswer = false;
  // «نتیجه» یعنی نتیجهٔ فعلی (آخرین پیگیری)؛ نتیجهٔ تماس اول جدا در first می‌ماند.
  return { result: latest, first: result, open, a, done, planned, received, q, twin: q.new && ix.twin(l) };
}
// Each queue is filtered on its own relevant date within the chosen range.
function ccMatches(s, queue, r) {
  if(queue==="all")return inRange(s.received,r)||(s.a&&inRange(s.a.date,r))||(s.open&&inRange(tehranDay(s.open.dueAt),r));
  if (!s.q[queue] && !["today", "fu48", "fudated"].includes(queue)) return false;
  // بیماری که به مطب آمد یا عمل شد دیگر در صف پیگیری نمی‌آید.
  if (["today", "fu48", "fudated"].includes(queue) && (s.a?.status === "arrived" || s.done || s.planned)) return false;
  if (queue === "fu48" && s.open?.scheduleType === "dated") return false;
  if (queue === "fudated" && s.open?.scheduleType !== "dated") return false;
  if (["today", "fu48", "fudated"].includes(queue)) return !!s.open && (!r.to || tehranDay(s.open.dueAt) <= r.to) && (r.preset === "today" || !r.from || tehranDay(s.open.dueAt) >= r.from);
  if (["new", "noanswer", "docs", "ghouti", "onlineDoctor"].includes(queue)) return inRange(s.received, r);
  if (queue === "booked") return inRange(s.a?.date, r);
  if (queue === "noshow") return (!r.from || s.a.date >= r.from) && (!r.to || s.a.date <= r.to);
  if (queue === "waiting") return inRange(s.planned?.date, r);
  if (queue === "operated") return inRange(s.done?.actualDate, r);
  return true;
}
function ccStatusTag(s) {
  if (s.q.noshow) return el("span", s.a.status === "no_show" ? "عدم حضور" : "پذیرش نشده", "tag cc-tag-due");
  if (s.done) return el("span", "عمل شده", "tag cc-tag-booked");
  if (s.planned) return el("span", `در انتظار عمل · ${dayLabel(s.planned.date)}`, "tag cc-tag-follow");
  if (s.q.booked) return el("span", "نوبت گرفته", "tag cc-tag-booked");
  if (s.q.docs) return el("span", "تکمیل مدارک", "tag cc-tag-follow");
  if (s.q.today) return el("span", `پیگیری ${s.open?.scheduleType === "dated" ? "تاریخ‌دار" : "۴۸ ساعته"} · نوبت ${faDigits(s.open?.attempt || 1)}`, "tag cc-tag-due");
  if (!s.result && s.twin) return el("span", "هم‌نامِ نوبت‌دار؛ تکرار را بررسی کنید", "tag cc-tag-follow");
  if (!s.result) return el("span", "بدون نتیجه", "tag cc-tag-new");
  // نوبتِ بی‌حضورِ قدیمی که بعدش پیگیری شده: وضعیت فعلی همان نتیجهٔ پیگیری است، با یادآوری عدم حضور.
  const after = s.a?.status === "no_show" && s.result !== s.first ? ` · بعد از عدم حضور ${dayLabel(s.a.date)}` : "";
  if (s.q.noanswer) return el("span", `بی پاسخ${after}`, "tag cc-tag-due");
  return el("span", `${s.result}${after}`, "tag neutral");
}
function ccWhen(s, key) {
  if (key === "waiting" && s.planned) return `عمل: ${dayLabel(s.planned.date)}`;
  if (key === "operated" && s.done) return `عمل: ${dayLabel(s.done.actualDate)}`;
  if ((key === "noshow" || key === "booked") && s.a) return `نوبت: ${dayLabel(s.a.date)}`;
  if (s.open) return `موعد پیگیری: ${timestamp(s.open.dueAt)}`;
  return s.a ? `نوبت: ${dayLabel(s.a.date)}` : "";
}
function ccControl(l, f, values, view, amp, readonly, record) {
  if (readonly.has(f)) { const o = el("output", String(f === "نحوه آشنایی" && ccSourceLock(l) ? ccSourceLock(l) : values[f] ?? "") || "—"); if (f === "نحوه آشنایی" && ccSourceLock(l)) o.title = "ثبت‌شده توسط ورودی سایت یا اینستاگرام؛ قابل تغییر نیست"; if (f === "bmi") o.dataset.bmi = "1"; return o; }
  const choices = (amp ? ampouleOptions : callCenterOptions)[f], input = el(choices ? "select" : /شرح|توضیحات/.test(f) ? "textarea" : "input");
  input.dataset.field = f; input.setAttribute("aria-label", `${person(l.personId)} · ${f}`);
  if (choices) options(input, ["", ...choices,...(values[f]&&!choices.includes(values[f])?[values[f]]:[])], values[f] || "");
  else {
    input.value = values[f] || "";
    if (input.tagName === "TEXTAREA") input.maxLength = 300;
    else if (["قد", "وزن", "تعداد تزریق انجام‌شده"].includes(f)) { input.type = "number"; input.min = 0; input.step = f.includes("تعداد") ? 1 : "any"; }
    else if (f.startsWith("تاریخ")) { input.dataset.date = "1"; input.placeholder = f.includes("پیگیری") ? "خالی = ۴۸ ساعت" : "۱۴۰۵/۰۸/۲۴"; input.inputMode = "numeric"; }
  }
  const capture = () => { values[f] = input.value; sheetDrafts.set(l.id, { ...values });
    // BMI بلافاصله از قد و وزن (اعداد فارسی هم)
    if (f === "قد" || f === "وزن") { const h = Number(faToEn(values["قد"] || "")), w = Number(faToEn(values["وزن"] || "")), out = record?.querySelector("[data-bmi]"); if (out && h >= 80 && h <= 250 && w >= 20 && w <= 400) { const b = (w / ((h / 100) ** 2)).toFixed(1); out.textContent = faDigits(b); values.bmi = b; } } };
  input.addEventListener("input", capture);
  input.addEventListener("change", () => {
    capture();
    if (f !== "نتیجه اولیه" && f !== "نتیجه فعلی") return;
    // باکس دوم: توضیح اجباری برای نتیجه‌های نیازمند علت
    const financial = record.querySelector(".consult-finance");
    if (financial) financial.hidden = input.value !== "مشاوره مالی";
    let reason = record.querySelector(".result-reason");
    if (NEEDS_REASON.test(input.value)) {
      if (!reason) { reason = el("label", undefined, "bt-field bt-wide result-reason"); const box = el("textarea"); box.maxLength = 300; box.required = true; box.value = values["توضیح نتیجه"] || ""; box.addEventListener("input", () => { values["توضیح نتیجه"] = box.value; sheetDrafts.set(l.id, { ...values }); }); reason.append(el("span", "توضیح نتیجه (اجباری)"), box); input.closest("label, .bt-field, div")?.after(reason); }
      reason.querySelector("span").textContent = `توضیح «${input.value}» (اجباری)`; reason.querySelector("textarea").focus();
    } else if (reason) { reason.remove(); delete values["توضیح نتیجه"]; }
    if (/نوبت مطب|نوبت کلینیک/.test(input.value)) { try { saveOperatorRow(l, values, view, true); } catch (e) { message(`${view}-status`, e.message, true); } }
    else if (/پیگیری|بی پاسخ|بی‌پاسخ|تماس مجدد/.test(input.value)) {
      const target = record.querySelector('[data-field="تاریخ پیگیری اولیه"], [data-field="تاریخ پیگیری"], [data-field="تاریخ نوبت یا پیگیری بعدی (شمسی)"]');
      target?.classList.add("needs-date"); target?.focus();
    }
  });
  return input;
}
function journeySteps(j) {
  const path = demo.timeline(j.id), list = el("ol", undefined, "record-steps");
  list.setAttribute("aria-label", "مراحل همین پرونده");
  path.steps.forEach((step, i) => {
    const item = el("li", step.label, i < path.current ? "done" : i === path.current ? "current" : "");
    if (i === path.current) item.setAttribute("aria-current", "step");
    list.append(item);
  });
  return list;
}
function ccRecord(l, view, owner, amp, adapt, readonly, fields) {
  const values = sheetValues(l), s = ccState(l), p = demo.people.find(p => p.id === l.personId);
  const record = el("article", undefined, "panel cc-record bt-form"); record.dataset.leadId = l.id; record.dataset.personId = l.personId;
  const head = el("header", undefined, "cc-record-head"), who = el("div");
  who.append(el("h3", p.name), el("p", `${demo.services[l.service]} · ${l.source} · ${amp ? "مسئول آمپول" : owner}`, "muted"));
  head.append(who, ccStatusTag(s)); record.append(head);if(l.assignmentIsLocalTest)head.append(el("span","تخصیص آزمایشی","tag neutral"));
  const j = demo.state.journeys.find(j => j.personId === l.personId && j.service === l.service);

  const placed = new Set();
  for (const [title, hint, names] of ccSections[amp ? "ampoule" : "surgery"]) {
    const set = el("fieldset", undefined, "bt-section"), grid = el("div", undefined, "bt-grid");
    const legend = el("legend", title); if (hint) legend.append(el("small", ` · ${hint}`)); set.append(legend);
    for (const raw of names) {
      const f = adapt(raw); if (!fields.includes(f) && f !== "توضیحات ورودی") continue; placed.add(f);
      const wide = /شرح|توضیحات/.test(f), label = el(readonly.has(f) ? "div" : "label", undefined, `bt-field${wide ? " bt-wide bt-area" : ""}`);
      label.append(el("span", f === "bmi" ? "BMI" : f), ccControl(l, f, values, view, amp, readonly, record)); grid.append(label);
    }
    set.append(grid); record.append(set);
  }
  const financeFields = financeConsultFields(values); financeFields.hidden = s.first !== "مشاوره مالی"; record.append(financeFields);
  const rest = fields.filter(f => !placed.has(f));
  if (rest.length) {
    // ستون‌های خودکار شیت جمع‌شده زیر پرونده؛ با یک کلیک باز می‌شود (دکمهٔ جدای بالای صفحه حذف شد).
    const auto = el("details", undefined, "cc-auto-details"), grid = el("div", undefined, "bt-grid bt-grid-4");
    auto.append(el("summary", `ستون‌های خودکار و کمکی شیت (${faDigits(rest.length)})`));
    for (const f of rest) { const row = el(readonly.has(f) ? "div" : "label", undefined, "bt-field"); row.append(el("span", f), ccControl(l, f, values, view, amp, readonly, record)); grid.append(row); }
    auto.append(grid); record.append(auto);
  }
  // هر نوبت پیگیری یک بخش جدا در پرونده: موعد، وضعیت، نتیجه و زمان ثبت.
  const fus = demo.state.salesFollowups.filter(f => f.leadId === l.id).sort((a, b) => a.attempt - b.attempt);
  for (const f of fus) { const fs = el("fieldset", undefined, "bt-section cc-followup"), g2 = el("div", undefined, "bt-grid"); fs.append(el("legend", `پیگیری ${faDigits(f.attempt)}${f.manual ? " (دستی)" : ""}`));
    for (const [k, v] of [["موعد", timestamp(f.dueAt)], ["وضعیت", f.status === "done" ? "انجام شد" : new Date(f.dueAt) <= new Date(demo.now()) ? "سررسید شده" : "در انتظار موعد"], ["نتیجه", f.note || "—"], ["زمان ثبت", f.doneAt ? timestamp(f.doneAt) : "—"]]) { const r = el("div", undefined, "bt-field"); r.append(el("span", k), el("output", v)); g2.append(r); }
    if (f.status === "open" && new Date(f.dueAt) <= new Date(demo.now())) { const r = el("div", undefined, "bt-field bt-wide cc-fu-note"), note = textInput("", 300); note.placeholder = "نتیجهٔ کوتاه این پیگیری"; note.setAttribute("aria-label", `نتیجهٔ پیگیری ${faDigits(f.attempt)}`); r.append(el("span", "ثبت نتیجه"), note, action("ثبت نتیجهٔ پیگیری", () => { try { demo.recordSalesFollowup(f.id, note.value); renderOperatorSheets(); if (typeof storeSoon === "function") storeSoon(); } catch (e) { message(`${view}-status`, e.message, true); } }, "text-button")); g2.append(r); }
    fs.append(g2); record.append(fs); }
  { // افزودن پیگیری دستی بدون سقف تعداد
    const fs = el("fieldset", undefined, "bt-section cc-followup-add"), g2 = el("div", undefined, "bt-grid"), d = dateInput(""); d.dataset.date = "1"; d.placeholder = "خالی = ۴۸ ساعت بعد"; d.setAttribute("aria-label", "تاریخ پیگیری تازه");
    fs.append(el("legend", "پیگیری تازه"), el("small", "هر تعداد پیگیری که لازم است اضافه کنید.")); const r = el("label", undefined, "bt-field"); r.append(el("span", "تاریخ پیگیری"), d); g2.append(r);
    const add = action("افزودن پیگیری", () => { try { demo.addSalesFollowup(l.id, readDate(d) || ""); renderOperatorSheets(); message(`${view}-status`, "پیگیری تازه اضافه شد."); if (typeof storeSoon === "function") storeSoon(); } catch (e) { message(`${view}-status`, e.message, true); } }, "text-button"); g2.append(add); fs.append(g2); record.append(fs); }
  { // چک‌لیست چکاپ قبل عمل برای کال‌سنتر (فقط‌خواندنی؛ تیک‌ها در «آماده‌سازی قبل عمل» زده می‌شود)
    const pc = demo.state.cases.find(x => x.personId === l.personId && x.service === "surgery"), ps = pc && demo.state.surgeries.find(x => x.caseId === pc.id && x.status === "planned");
    if (ps) { const items = demo.mizitoChecklist(pc.id).filter(i => i.index !== undefined), fs = el("fieldset", undefined, "bt-section cc-checkup"), ul = el("ul", undefined, "checkup-list");
      fs.append(el("legend", `چک‌لیست چکاپ قبل عمل · ${faDigits(items.filter(i => i.done).length)} از ${faDigits(items.length)}`), el("small", `عمل ${dayLabel(ps.date)} · ${ps.location}. موارد ناقص را به بیمار یادآوری کنید.`));
      for (const i of items) ul.append(el("li", `${i.done ? "انجام شد" : "ناقص"} · ${i.label}`, i.done ? "done" : "open"));
      fs.append(ul); if (typeof canView !== "function" || canView("preopcheck")) fs.append(action("مدارک عمل", () => { preopState.open = ps.id; navigateToView("preopcheck"); }, "text-button")); record.append(fs); } }
  if (typeof personDocsBox === "function") record.append(personDocsBox(l.personId));
  const bar = el("div", undefined, "bt-actions cc-actions");
  bar.append(action("ثبت", () => { try { saveOperatorRow(l, values, view, true); } catch (e) { message(`${view}-status`, e.message, true); } }));
  if (/نوبت مطب|نوبت کلینیک/.test(l.sheetResult || "")) bar.append(action("نوبت‌دهی", () => beginBooking(l), "text-button"));
  const c = demo.state.cases.find(c => c.personId === l.personId && c.service === l.service);
  if (c) bar.append(action("پروندهٔ کامل بیمار", () => openCase(c.id), "text-button"));
  record.append(bar);
  if(l.importedLongNote)record.append(el("p",l.importedLongNote,"data-message"));
  record.append(importedSourceDetails(l));
  return record;
}
function renderOperatorSheets() {
  for (const [view, owner] of Object.entries(operatorViews)) {
    if(demo.state.importedAban&&document.querySelector(".view.active")?.id!==`view-${view}`)continue;
    const root = byId(`${view}-table`), showAuto = root.classList.contains("show-automatic"); root.replaceChildren();
    if (typeof leadsMyOwner === "function" && leadsMyOwner() !== "all" && leadsMyOwner() !== owner) continue;
    const state = ccView[view] ||= { preset: "all", from: "", to: "", queue: "today", source: "all", open: null }; // پیش‌فرض: پیگیری‌های سررسید تا امروز (قاعدهٔ طراحی)
    const amp = owner === "مسئول آمپول", adapt = f => owner === "محسنی‌پور" ? ({ "تاریخ پیگیری اولیه": "تاریخ پیگیری", "نتیجه پیگیری اولیه": "نتیجه پیگیری" }[f] || f) : f;
    const fields = amp ? ampouleSheetFields : callCenterFields.map(adapt);
    const readonly = new Set(["نام و نام خانوادگی", "شماره تماس", "منبع لید", "خدمت مورد نظر", "تاریخ دریافت لید", "تاریخ ورود (شمسی)", "شماره لید", "تاریخ میلادی", "هفته", "وضعیت زمانی", "روز هفته", "حضور در مطب", "حضور یا عدم حضور در نوبت", "ساعت نوبت یا ویزیت", "تاریخ ثبت در دایرکت (از لید ستایش)", "توضیحات ورودی", "تاریخ نوبت", "نوبت عمل (قوتی)", "مدارک قبل عمل", "عمل شده", "تاریخ عمل شده", ...generatedFields]);
    if (state.mode === "new") { root.append(ccNewLead(view, owner)); continue; }
    const leads = demo.state.leads.filter(l => l.owner === owner); // همهٔ لیدهای این کارشناس؛ باز کردن/نتیجه، لید را از فهرست کال‌سنتر حذف نمی‌کند
    const current = state.open && leads.find(l => l.id === state.open);
    if (current && ccSourceLock(current)) readonly.add("نحوه آشنایی");
    if (current) {
      const back = action("بازگشت به فهرست", () => { state.open = null;const origin=state.returnView;state.returnView=null;if(origin){navigateToView(origin);if(origin==="saleswork")renderSalesWork();else renderLeadQueues();}else renderOperatorSheets(); }, "text-button cc-back");
      root.append(back, ccRecord(current, view, owner, amp, adapt, readonly, fields));
      root.classList.toggle("show-automatic", showAuto);
      continue;
    }
    const queues = amp ? ccQueues.filter(([k]) => !["docs", "operated", "waiting"].includes(k)) : ccQueues;
    if (!queues.some(([k]) => k === state.queue)) state.queue = "all";
    const rows = leads.map(l => ({ l, s: ccState(l) }));
    // اولین باز شدن: پیگیری سررسید؛ اگر خالی بود «بدون نتیجه»، وگرنه همه. بعد از انتخاب دستی کاربر، دست نمی‌خورد.
    if (!state.queuePicked) { state.queuePicked = true; state.queue = ["today", "new"].find(q => queues.some(([k]) => k === q) && rows.some(r => ccMatches(r.s, q, state))) || "all"; }
    const bar = el("div", undefined, "panel list-filters");
    bar.append(dateRangeControl(state, renderOperatorSheets));
    const queueLabel = el("label", "صف"), queue = el("select");
    options(queue, queues.map(([id, name]) => ({ id, name: `${name} (${rows.filter(r => ccMatches(r.s, id, state)).length.toLocaleString("fa-IR")})` })), state.queue); queueLabel.append(queue);
    queue.addEventListener("change", () => { state.queue = queue.value; renderOperatorSheets(); });
    const sourceLabel = el("label", "منبع لید"), source = el("select");
    const known = amp ? ampouleOptions["منبع لید"] : callCenterOptions["منبع لید"];
    const allSources = [...new Set([...known, ...demo.sources, ...leads.map(l => l.source)])];
    options(source, [{ id: "all", name: "همهٔ منابع" }, ...allSources.map(name => ({ id: name, name }))], state.source); sourceLabel.append(source);
    source.addEventListener("change", () => { state.source = source.value; renderOperatorSheets(); });
    // گرمی لید: فیلتر «داغ / گرم / سرد» و ترتیب (پیش‌فرض: داغ‌ها بالا، بعد موعد).
    const warmLabel = el("label", "گرمی"), warm = el("select");
    const warmOf = new Map(rows.map(r => [r.l.id, leadWarmth(r.l, r.s).level]));
    options(warm, [{ id: "all", name: "همه" }, ...["hot", "warm", "cold"].map(k => ({ id: k, name: `${LW_LABEL[k]} (${[...warmOf.values()].filter(x => x === k).length.toLocaleString("fa-IR")})` }))], state.warm || "all"); warmLabel.append(warm);
    warm.addEventListener("change", () => { state.warm = warm.value; renderOperatorSheets(); });
    bar.append(queueLabel, sourceLabel, warmLabel);
    // نمای ستونی (کانبان): هر لید فقط در ستون مرحلهٔ فعلی‌اش؛ ستون‌ها به ترتیب مسیر کار. انتخاب در همین مرورگر می‌ماند.
    let layout = "table"; try { layout = localStorage.getItem("cc-layout") || "table"; } catch {}
    const lay = el("div", undefined, "booking-period cc-layout"); for (const [k, t] of [["table", "فهرست"], ["board", "ستونی"]]) { const b = action(t, () => { try { localStorage.setItem("cc-layout", k); } catch {} renderOperatorSheets(); }, `sched-weekday${layout === k ? " active" : ""}`); b.setAttribute("aria-pressed", String(layout === k)); lay.append(b); }
    bar.append(lay); queueLabel.hidden = layout === "board";
    if (layout === "board") { root.append(bar, ccBoard(rows.filter(r => state.source === "all" || r.l.source === state.source), queues, state, l => { state.open = l.id; renderOperatorSheets(); window.scrollTo({ top: 0 }); })); continue; }
    root.append(bar, el("p", ccQueueHints[state.queue], "data-message"));
    let shown = rows.filter(r => ccMatches(r.s, state.queue, state) && (state.source === "all" || r.l.source === state.source) && (!state.warm || state.warm === "all" || warmOf.get(r.l.id) === state.warm));
    const lastAct = l => String(l.history?.at(-1)?.at || l.receivedDate || "");
    const warmRank = { hot: 0, warm: 1, cold: 2, done: 3 };
    shown.sort((x, y) => (state.queue === "waiting" || state.queue === "operated" ? 0 : warmRank[warmOf.get(x.l.id)] - warmRank[warmOf.get(y.l.id)]) || (state.queue === "waiting" ? x.s.planned.date.localeCompare(y.s.planned.date) : state.queue === "all" ? lastAct(y.l).localeCompare(lastAct(x.l)) : (x.s.open?.dueAt || x.s.received || "").localeCompare(y.s.open?.dueAt || y.s.received || ""))); // «همه»: آخرین فعالیت بالا
    const wrap = el("div", undefined, "panel list-table"), table = el("table", undefined, "bt-table"), head = el("tr"), body = el("tbody");
    for (const h of ["نام", "گرمی", "خدمت", "منبع", "وضعیت", "تاریخ مرتبط", "نتیجهٔ تماس"]) { const th = el("th", h); th.scope = "col"; head.append(th); }
    const thead = el("thead"); thead.append(head); table.append(thead, body); wrap.append(table);
    const drawLead = ({ l, s }) => {
      const tr = el("tr"); tr.dataset.leadId = l.id; tr.dataset.personId = l.personId;
      const name = el("td"), open = action(person(l.personId), () => { state.open = l.id; renderOperatorSheets(); window.scrollTo({ top: 0 }); }, "row-open");
      name.append(open);
      const status = el("td"); status.append(ccStatusTag(s));
      const heat = el("td"); heat.append(leadWarmthTag(leadWarmth(l, s)));
      tr.append(name, heat, el("td", demo.services[l.service]), el("td", l.source), status, el("td", ccWhen(s, state.queue) || "—"), el("td", s.result ? `${s.result}${s.first && s.first !== s.result ? ` (تماس اول: ${s.first})` : ""}${l.history?.at(-1)?.at ? ` · ${timestamp(l.history.at(-1).at)}` : ""}` : "—", "cc-result-cell"));
      tr.addEventListener("click", event => { if (event.target === tr || event.target.tagName === "TD") open.click(); });
      body.append(tr);
    };
    shown.slice(0, TABLE_PAGE).forEach(drawLead);
    if (shown.length > TABLE_PAGE) moreButton(wrap, shown.length, TABLE_PAGE, (from, to) => shown.slice(from, to).forEach(drawLead));
    if (!shown.length) { const tr = el("tr"), td = el("td", leads.length ? "در این صف و تاریخ موردی نیست." : "لیدی برای این کارشناس نیست؛ از فهرست لیدها بردارید یا لید جدید ثبت کنید.", "bt-empty"); td.colSpan = 7; tr.append(td); body.append(tr); }
    root.append(wrap);
    root.classList.toggle("show-automatic", showAuto);
  }
}
// نمای ستونی: هر ستون دقیقاً همان صف فهرست است (همان فیلتر تاریخ و همان شمارش)، به ترتیب مسیر کار؛ کارت همان ستون‌های فهرست را دارد.
function ccBoard(rows, queues, state, onOpen) {
  const order = ["new", "noanswer", "fu48", "fudated", "docs", "booked", "noshow", "waiting", "operated"], names = Object.fromEntries(queues);
  const board = el("div", undefined, "cc-board"); board.setAttribute("aria-label", "لیدها به ترتیب مرحله");
  for (const k of order) { if (!names[k]) continue; const items = rows.filter(r => ccMatches(r.s, k, state)).sort((x, y) => k === "waiting" ? x.s.planned.date.localeCompare(y.s.planned.date) : (x.s.open?.dueAt || x.s.received || "").localeCompare(y.s.open?.dueAt || y.s.received || ""));
    const col = el("section", undefined, `cc-col cc-col-${k}`), head = el("header"); head.append(el("h4", names[k]), el("span", items.length.toLocaleString("fa-IR"), "cc-col-count")); col.append(head);
    for (const { l, s } of items.slice(0, 80)) { const card = el("article", undefined, "cc-card"); card.dataset.leadId = l.id; card.dataset.personId = l.personId; const open = action(person(l.personId), () => onOpen(l), "row-open");
      const meta = el("dl", undefined, "cc-card-meta"); for (const [t, v] of [["خدمت", demo.services[l.service]], ["منبع", l.source], ["تاریخ مرتبط", ccWhen(s, k) || "—"]]) { meta.append(el("dt", t), el("dd", v || "—")); }
      card.append(open, ccStatusTag(s), meta); card.addEventListener("click", e => { if (!e.target.closest("button")) open.click(); }); col.append(card); }
    if (items.length > 80) col.append(el("small", `و ${faDigits(items.length - 80)} لید دیگر؛ بازه را کوچک‌تر کنید.`, "muted"));
    if (!items.length) col.append(el("small", "در این بازه موردی نیست", "muted cc-col-empty"));
    board.append(col); }
  return board;
}
// New lead page for an operator (vertical form). Ampoule follows the «ورودی خودکار آمپول» columns of the ampoule sheet.
function ccNewLead(view, owner) {
  const amp = owner === "مسئول آمپول", state = ccView[view];
  const form = el("form", undefined, "panel bt-form cc-record"); form.noValidate = false;
  const head = el("header", undefined, "cc-record-head"); head.append(el("h3", amp ? "لید جدید آمپول" : "لید جدید (تماس مستقیم)")); form.append(head);
  const set = el("fieldset", undefined, "bt-section"), grid = el("div", undefined, "bt-grid"); set.append(el("legend", "اطلاعات لید"));
  const field = (label, control, wide) => { const l = el("label", undefined, `bt-field${wide ? " bt-wide bt-area" : ""}`); l.append(el("span", label), control); grid.append(l); return control; };
  const personSelect = field("مراجع", el("select"));
  options(personSelect, [{id:"", name:"مراجع جدید"}, ...demo.people]);
  const nameInput = field("نام و نام خانوادگی", textInput("", 100));
  const phoneInput = field("شماره موبایل", textInput("", 15));
  phoneInput.type = "tel";
  const updateIdentity = () => {
    for (const input of [nameInput, phoneInput]) {
      input.closest("label").hidden = !!personSelect.value;
      input.required = !personSelect.value;
    }
  };
  personSelect.addEventListener("change", updateIdentity);
  // هشدار زنده: شمارهٔ تکراری پیش از ثبت دیده می‌شود؛ همان مراجع انتخاب یا پروندهٔ لید قبلی باز می‌شود.
  const dupBox = el("p", "", "data-message warning cc-dup-hint"); dupBox.hidden = true; phoneInput.closest("label").after(dupBox);
  phoneInput.addEventListener("input", () => {
    const ph = String(phoneInput.value || "").replace(/[۰-۹]/g, d => "۰۱۲۳۴۵۶۷۸۹".indexOf(d)).replace(/[\s()-]/g, "").replace(/^\+98/, "0");
    const p = /^09\d{9}$/.test(ph) && demo.people.find(x => x.phone === ph), lead = p && demo.state.leads.filter(l => l.personId === p.id).at(-1);
    dupBox.hidden = !p; if (!p) return;
    dupBox.replaceChildren(el("span", `این شماره قبلاً ثبت شده: ${p.name}${lead ? ` · مسئول ${lead.owner || "—"}` : ""}. `),
      action("انتخاب همین مراجع", () => { personSelect.value = p.id; updateIdentity(); dupBox.hidden = true; }, "text-button"));
    if (lead && (leadsMyOwner() === "all" || lead.owner === leadsMyOwner()) && typeof openOperatorLead === "function") dupBox.append(action("باز کردن پروندهٔ قبلی", () => openOperatorLead(lead, view), "text-button"));
  });
  updateIdentity();
  const date = field(amp ? "تاریخ ورود (شمسی)" : "تاریخ دریافت لید", el("input")); date.value = sheetDate(todayISO); date.inputMode = "numeric";
  const sourceChoices = amp ? ampouleOptions["منبع لید"].filter(s => demo.sources.includes(s)) : demo.sources;
  const source = field("منبع لید", el("select")); options(source, sourceChoices, amp ? "تماس مستقیم ۰۹۲۰" : "تماس مستقیم"); if (!amp && typeof sourceSelectWithAdd === "function") sourceSelectWithAdd(source);
  const kind = amp ? field("نوع لید", el("select")) : null; if (kind) options(kind, ampouleOptions["نوع لید"]);
  // همان موارد لید اینستاگرام: درخواست، پیج، کانال ورود، فوریت، قد و وزن و BMI
  const req = field("درخواست", leadExtraControl("درخواست")), page = field("پیج", leadExtraControl("پیج")), chan = field("کانال ورود", leadExtraControl("کانال ورود")), urg = field("فوریت", leadExtraControl("فوریت"));
  const hgt = field("قد (سانتی‌متر)", el("input")), wgt = field("وزن (کیلوگرم)", el("input")), bmiOut = field("BMI", el("output")); hgt.inputMode = wgt.inputMode = "decimal";
  const calcBmi = () => { const h = Number(faToEn(hgt.value)), w = Number(faToEn(wgt.value)); bmiOut.textContent = h >= 80 && w >= 20 ? faDigits((w / ((h / 100) ** 2)).toFixed(1)) : "—"; };
  hgt.addEventListener("input", calcBmi); wgt.addEventListener("input", calcBmi); calcBmi();
  if (amp) req.value = "آمپول لاغری";
  const note = field("توضیحات", el("textarea"), true); note.maxLength = 300;
  set.append(grid); form.append(set);
  const bar = el("div", undefined, "bt-actions cc-actions"), save = el("button", "ثبت لید و باز کردن پرونده", "refresh-button"); save.type = "submit";
  bar.append(save, action("انصراف", () => { state.mode = null; renderOperatorSheets(); }, "text-button")); form.append(bar);
  form.addEventListener("submit", event => {
    event.preventDefault();
    try {
      const received = parseSheetDate(date.value) || todayISO;
      const pid = personSelect.value || demo.registerPerson({name:nameInput.value, phone:normalizeDigits(phoneInput.value)}).id;
      const h = Number(faToEn(hgt.value)), w = Number(faToEn(wgt.value)), bmi = h >= 80 && w >= 20 ? (w / ((h / 100) ** 2)).toFixed(1) : "";
      const svc = amp || /آمپول/.test(req.value) ? "ampoule" : /زیبایی/.test(req.value) ? "beauty" : "surgery";
      const r = demo.ingest(pid, source.value, demo.owners.includes(owner) ? owner : demo.owners[0], svc, pid, { note: note.value, receivedDate: received, keepReceiver: !amp, bmi });
      if (!r.duplicate) { r.lead.intake = { ...(r.lead.intake || {}), "درخواست": req.value, "پیج": page.value, "کانال ورود": chan.value, "فوریت": urg.value, "BMI": bmi }; if (h && w) Object.assign(r.lead.consultation ||= {}, { height: String(h), weight: String(w) }); }
      if (r.duplicate) { message(`${view}-status`, "این مراجع قبلاً ثبت شده؛ مسئول قبلی حفظ شد و لید تکراری ساخته نشد.", true); return; }
      if (!r.lead.owner) demo.claimAmpoule(r.lead.id, "عبداللهی");
      if (kind) r.lead.sheetData = { ...(r.lead.sheetData || {}), "نوع لید": kind.value };
      r.lead.sheetAccepted = true; state.mode = null; renderAll();
      if (leadsMyOwner() !== "all" && r.lead.owner !== leadsMyOwner()) {
        navigateToView("leads"); message("leads-status", "لید برای " + r.lead.owner + " ثبت شد."); return;
      }
      openOperatorLead(r.lead);
      message(`${view}-status`, "لید ثبت شد؛ پرونده برای ثبت تماس باز است.");
    } catch (e) { message(`${view}-status`, e.message, true); }
  });
  return form;
}

// Setayesh: list of direct-message leads first; a separate vertical page for a new lead.
const setayeshState = { preset: "today", ...rangeFor("today"), page: "all", status: "all", open: null, mode: null };
const setayeshEntryFields = [["تاریخ", "input"], ["BMI", "input"], ["درخواست", "input"], ["پیج", "select"], ["کانال ورود", "input"], ["فوریت", "input"], ["توضیحات", "textarea"]];
const isSetayeshLead = l => !!l.intake?.["پیج"] || ["دایرکت اینستا", "باکس اینستا", "شماره‌های اینستاگرام در شیت"].includes(l.source);
function setayeshStatus(l) {
  const s = ccState(l);
  if (!l.owner) return el("span", "در مخزن آمپول", "tag cc-tag-new");
  return ccStatusTag(s);
}
// گزینه‌های مشترک لید (اینستاگرام و کال‌سنتر): درخواست بر اساس خدمات مطب، کانال ورود، فوریت ۱ تا ۳.
const leadRequestOptions = () => [...new Set(["جراحی چاقی", "جراحی درمانی (فتق، کیسه صفرا)", "آمپول لاغری", "تغذیه", "قلب", "زیبایی", "ویزیت آنلاین", ...(demo.receptionCatalog?.departments || []).map(d => d.name)])];
const leadChannelOptions = ["دایرکت", "باکس"];
const leadUrgencyOptions = [["1", "۱ (فوری)"], ["2", "۲ (معمولی)"], ["3", "۳ (کم)"]];
function leadExtraControl(name) {
  const c = el("select");
  if (name === "درخواست") options(c, ["", ...leadRequestOptions()]);
  else if (name === "کانال ورود") options(c, ["", ...leadChannelOptions]);
  else if (name === "فوریت") options(c, [{ id: "", name: "" }, ...leadUrgencyOptions.map(([id, n]) => ({ id, name: n }))]);
  else if (name === "پیج") options(c, ["", "چاقی", "زیبایی"]);
  return c;
}
function renderSetayeshForm() {
  instagramLeadFieldsContainer.replaceChildren();
  const grid = el("div", undefined, "bt-grid");
  for (const [name, type] of setayeshEntryFields) {
    const label = el("label", undefined, `bt-field${type === "textarea" ? " bt-wide bt-area" : ""}`), control = ["درخواست", "کانال ورود", "فوریت", "پیج"].includes(name) ? leadExtraControl(name) : el(type);
    control.name = name;
    if (name === "تاریخ") { control.value = sheetDate(todayISO); control.inputMode = "numeric"; }
    if (name === "BMI") control.inputMode = "decimal";
    if (type === "textarea") control.maxLength = 300;
    label.append(el("span", name), control); grid.append(label);
  }
  instagramLeadFieldsContainer.append(grid);
}
function renderSetayesh() {
  if(demo.state.importedAban){setayeshState.mode="new";setayeshState.open=null;if(!instagramLeadFieldsContainer.children.length)renderSetayeshForm();}
  const root = byId("setayesh-list"), form = byId("instagram-leads-form"); if (!root) return;
  root.replaceChildren(); form.hidden = setayeshState.mode !== "new"; root.hidden = setayeshState.mode === "new";
  if (setayeshState.mode === "new") return;
  const leads = demo.state.leads.filter(isSetayeshLead);
  const current = setayeshState.open && leads.find(l => l.id === setayeshState.open);
  if (current) {
    const p = demo.people.find(p => p.id === current.personId), intake = current.intake || {};
    const record = el("article", undefined, "panel cc-record bt-form"), head = el("header", undefined, "cc-record-head"), who = el("div");
    who.append(el("h3", p.name), el("p", `${current.source} · ${current.owner ? `کال‌سنتر: ${current.owner === "مسئول آمپول" ? "عبداللهی" : current.owner}` : "مخزن آمپول"}`, "muted"));
    head.append(who, setayeshStatus(current)); record.append(head);
    const set = el("fieldset", undefined, "bt-section"), grid = el("div", undefined, "bt-grid"); set.append(el("legend", "اطلاعات ثبت‌شده توسط ستایش"));
    for (const [name] of setayeshEntryFields) { const row = el("div", undefined, `bt-field${name === "توضیحات" ? " bt-wide" : ""}`); row.append(el("span", name), el("output", intake[name] || (name === "تاریخ" ? sheetDate(current.receivedDate || current.history[0].at) : name === "BMI" ? String(current.bmi ?? "") : name === "توضیحات" ? current.intakeNote || "" : "") || "—")); grid.append(row); }
    set.append(grid); record.append(set);
    const bar = el("div", undefined, "bt-actions cc-actions");
    if (current.owner) bar.append(action("باز کردن در کال‌سنتر", () => openOperatorLead(current), "text-button"));
    else bar.append(action("رفتن به مخزن آمپول", () => navigateToView("ampoulepool"), "text-button"));
    record.append(bar);
    root.append(action("بازگشت به فهرست", () => { setayeshState.open = null; renderSetayesh(); }, "text-button cc-back"), record);
    return;
  }
  const bar = el("div", undefined, "panel list-filters");
  const dl = dateRangeControl(setayeshState, renderSetayesh, "تاریخ ثبت");
  const pl = el("label", "پیج"), page = el("select"); options(page, [{ id: "all", name: "همهٔ پیج‌ها" }, { id: "چاقی", name: "چاقی" }, { id: "زیبایی", name: "زیبایی" }], setayeshState.page); pl.append(page);
  page.addEventListener("change", () => { setayeshState.page = page.value; renderSetayesh(); });
  const sl = el("label", "وضعیت در کال‌سنتر"), status = el("select");
  options(status, [{ id: "all", name: "همه" }, { id: "new", name: "بدون نتیجه" }, { id: "booked", name: "نوبت گرفته" }, { id: "pool", name: "در مخزن آمپول" }], setayeshState.status); sl.append(status);
  status.addEventListener("change", () => { setayeshState.status = status.value; renderSetayesh(); });
  bar.append(dl, pl, sl); root.append(bar);
  const shown = leads.filter(l => {
    const day = l.receivedDate || tehranDay(l.history[0].at), s = ccState(l);
    return inRange(day, setayeshState) && (setayeshState.page === "all" || l.intake?.["پیج"] === setayeshState.page)
      && (setayeshState.status === "all" || (setayeshState.status === "pool" ? !l.owner : setayeshState.status === "new" ? l.owner && !s.result : s.q.booked));
  });
  const wrap = el("div", undefined, "panel list-table"), table = el("table", undefined, "bt-table"), head = el("tr"), body = el("tbody");
  for (const h of ["نام", "تاریخ", "درخواست", "BMI", "کال‌سنتر مسئول", "وضعیت"]) { const th = el("th", h); th.scope = "col"; head.append(th); }
  const thead = el("thead"); thead.append(head); table.append(thead, body); wrap.append(table);
  for (const l of shown) {
    const tr = el("tr"); tr.dataset.leadId = l.id; tr.dataset.personId = l.personId;
    const name = el("td"), open = action(person(l.personId), () => { setayeshState.open = l.id; renderSetayesh(); }, "row-open"); name.append(open);
    const st = el("td"); st.append(setayeshStatus(l));
    tr.append(name, el("td", sheetDate(l.receivedDate || l.history[0].at)), el("td", l.intake?.["درخواست"] || demo.services[l.requestedService || l.service]), el("td", String(l.bmi ?? "—")), el("td", l.owner ? (l.owner === "مسئول آمپول" ? "عبداللهی" : l.owner) : "—"), st);
    tr.addEventListener("click", event => { if (event.target === tr || event.target.tagName === "TD") open.click(); });
    body.append(tr);
  }
  if (!shown.length) { const tr = el("tr"), td = el("td", "لیدی با این فیلترها نیست.", "bt-empty"); td.colSpan = 6; tr.append(td); body.append(tr); }
  root.append(wrap);
}
