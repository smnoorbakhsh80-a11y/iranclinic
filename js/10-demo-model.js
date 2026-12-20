"use strict";
// مدل دموی مسیر بیمار؛ بین نشانگرهای BEGIN/END که آزمون مدل آن را می‌خواند. منطق کسب‌وکار فقط اینجا.

// BEGIN CLINIC DEMO MODEL — synthetic records, memory only; no external writes.
function createClinicDemo(clock = () => new Date(), random = Math.random) {
  const sources = ["تماس مستقیم", "فرم سایت", "شماره‌های اینستاگرام در شیت", "ارجاع مطب / ارتباط با فروش", "دایرکت اینستا", "باکس اینستا", "تماس مستقیم ۰۹۲۰", "تماس مستقیم ۰۹۲۱ (سایت)", "ورودی مطب (ووایپ)", "واتساپ", "ارجاع پشتیبانی", "تلگرام", "ایتا", "روبیکا", "بله", "پیامک", "فرم BMI", "ارجاع سایر بخش‌ها", "ارجاع", "تماس مستقیم کلینیک", "نامشخص"];
  const owners = ["محسنی‌پور", "سلمانی"];
  const services = { surgery: "مشاوره جراحی", ampoule: "آمپول", beauty: "زیبایی" };
  const stages = {
    surgery: ["در انتظار مشاوره با آقای قوتی", "نیازمند مشاوره مالی", "مشاوره غیرحضوری با آقای قوتی", "در انتظار مشاوره آنلاین با دکتر", "تکمیل مدارک ماه جاری", "تکمیل مدارک ماه‌های آتی", "نیاز به مشورت", "عمل شده", "کنسل شده"],
    ampoule: ["برای انجام", "پیگیری مجدد", "نوبت تنظیم‌شده", "مراجعه نکرده به مطب"],
    beauty: ["برای بررسی", "پیگیری خدمت", "بسته شده"],
  };
  const people = Array.from({ length: 6 }, (_, i) => ({ id: `demo-person-${i + 1}`, name: `مراجع نمایشی ${i + 1}`, phone: `شمارهٔ آزمایشی ${i + 1}` }));
  const state = { intakes: [], leads: [], salesFollowups: [], visitors: [], journeys: [], appointments: [], cases: [], receptions: [], surgeries: [], followups: [], supportLogs: [], referrals: [], surgeryDays: [], surgeryScheduleEnabled: false, visitPlacements: {} };
  const workflowDefinitions = { consult: ["نتیجهٔ مشاورهٔ اتاق قوتی ثبت شد", "تصمیم و مسیر درمان با مراجع مشخص شد"], preop: ["مدارک لازم برای این پرونده بررسی شد", "هماهنگی‌های قبل عمل و بیمارستان بررسی شد"] };
  const supportOwners = ["خوش‌سرور", "غفاری", "ایما"];
  // تصمیم مدیر ۱۴۰۵/۰۹/۱۱: پشتیبان «اخلاقی» و «ذاکری» حذف؛ بیماران هر دو به «غفاری» می‌روند.
  const ownerRemap = { "اخلاقی": "غفاری", "ذاکری": "غفاری" };
  const remapOwner = v => { const t = String(v || "").trim(); for (const [k, to] of Object.entries(ownerRemap)) if (t.includes(k)) return to; return v; };
  function remapSupportOwners() { let n = 0; const fix = (o, k) => { if (o && o[k] && remapOwner(o[k]) !== o[k]) { o[k] = remapOwner(o[k]); n++; } };
    for (const x of state.surgeries) fix(x, "supportOwner"); for (const x of state.followups) fix(x, "owner"); for (const x of state.supportLogs) fix(x, "owner");
    for (const x of Object.values(state.supportAssignments || {})) fix(x, "owner"); for (const c of state.cases) { fix(c, "responsible"); if (c.room) fix(c.room, "پشتیبان"); } for (const x of state.supportBoardRecords || []) fix(x, "owner"); return n; }
  const slotTimes = ["09:00", "09:30", "10:00", "10:30", "11:00", "11:30", "12:00", "12:30", "13:00", "13:30"];
  const supportCategories = ["سوال تغذیه/رژیم", "هماهنگی نوبت/جلسه", "ثبت آزمایش/پیگیری", "عارضه بعد از جراحی", "سوال دارو/مکمل", "ارجاع اورژانسی", "روند وزن‌کاهی", "مشکل زخم/بخیه", "نارضایتی/اعتراض", "ارجاع به واحد دیگر", "سوال مالی/بیمه", "تماس ۷۲ ساعت/تماس معرفی", "ثبت سفارش پودر", "سایر"];
  let sequence = 0;
  const nextId = (prefix) => `${prefix}-${globalThis.clinicId ? globalThis.clinicId(() => ++sequence) : ++sequence}`;
  const stamp = () => clock().toISOString();
  const persianFormatter=new Intl.DateTimeFormat("en-US-u-ca-persian",{timeZone:"Asia/Tehran",year:"numeric",month:"2-digit",day:"2-digit"});
  const jalaliCache=new Map();
  function persianParts(iso){const p=persianFormatter.formatToParts(new Date(`${iso}T12:00:00Z`));return ["year","month","day"].map(k=>Number(p.find(v=>v.type===k).value));}
  function calendarIso(y,m,d){
    const key=`${y}/${m}/${d}`;if(jalaliCache.has(key))return jalaliCache.get(key);
    const start=Date.UTC(y+621,2,15,12);
    for(let i=0;i<375;i++){const iso=new Date(start+i*86400000).toISOString().slice(0,10),parts=persianParts(iso);if(parts[0]===y&&parts[1]===m&&parts[2]===d){jalaliCache.set(key,iso);return iso;}}
    throw new Error("تاریخ تقویمی معتبر نیست.");
  }
  function addCalendarMonths(iso,months){
    if(!Number.isFinite(months)||months<0||months>120||months*2!==Math.floor(months*2))throw new Error("فاصلهٔ ماه معتبر نیست.");
    const [year,month,day]=persianParts(iso),whole=Math.floor(months),index=year*12+month-1+whole,y=Math.floor(index/12),m=index%12+1;
    const first=calendarIso(y,m,1),next=calendarIso(m===12?y+1:y,m===12?1:m+1,1),length=Math.round((new Date(next)-new Date(first))/86400000);
    const offset=Math.min(day,length)-1+(months%1?Math.floor(length/2):0);
    return new Date(new Date(`${first}T12:00:00Z`).getTime()+offset*86400000).toISOString().slice(0,10);
  }
  function requireValue(value, allowed, message) {
    if (!allowed.includes(value)) throw new Error(message);
  }
  // بخش‌ها و پزشک‌ها از فهرست پذیرش (CRM) می‌آیند؛ نام‌های قدیمی هم معتبر می‌مانند.
  const deptFor=(re,legacy)=>receptionCatalog.departments.find(d=>re.test(d.name))?.name||legacy;
  const defaultDepartment=service=>service==='ampoule'?deptFor(/آمپول/,'آمپول'):service==='beauty'?deptFor(/زیبایی/,'زیبایی'):deptFor(/جراحی/,'جراحی');
  const defaultProvider=service=>service==='beauty'?(receptionCatalog.doctors.find(d=>/زیبایی/.test(d.specialty||''))?.name||'پزشک زیبایی'):'دکتر ایرانمنش';
  // پزشک نوبت: هر نام پزشک از جدول نوبت‌دهی یا CRM پذیرفته می‌شود (خطای «ارائه‌دهنده معتبر نیست» برداشته شد، درخواست ۱۴۰۵/۰۹/۲۲).
  const cleanProvider=p=>{if(typeof p!=="string"||!p.trim()||p.length>80)throw new Error("پزشک نوبت را انتخاب کنید.");return p.trim();};
  const providerNames=()=>[...new Set(["دکتر ایرانمنش","پزشک زیبایی","متخصص تغذیه",...receptionCatalog.doctors.map(d=>d.name)])];
  function bookingDepartment(input){
    const department=input.department||defaultDepartment(input.service);
    requireValue(department,[...new Set([...receptionCatalog.departments.map(d=>d.name),'جراحی','آمپول','زیبایی','تغذیه'])],'بخش نوبت معتبر نیست.');
    if(/آمپول/.test(department)!==(input.service==='ampoule')||(input.service==='beauty'&&!/زیبایی/.test(department)))throw new Error('بخش انتخاب‌شده با خدمت نوبت هم‌خوان نیست.');
    return department;
  }
  function validDay(value,label='تاریخ'){
    if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(new Date(value+'T12:00:00Z').getTime())||new Date(value+'T12:00:00Z').toISOString().slice(0,10)!==value)throw Error(label+' معتبر نیست.');return value;
  }
  const textValue=(value,max=300)=>{if(typeof value!=='string'||value.length>max)throw Error('متن واردشده معتبر نیست.');return value.trim();};
  function pctValue(value,def){const raw=String(value??'').replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/٫/g,'.').trim();if(raw==='')return def;const n=Number(raw);if(!Number.isFinite(n)||n<0||n>100)throw Error('درصد سهم باید عددی بین ۰ تا ۱۰۰ باشد.');return Math.round(n*100)/100;}
  function moneyValue(value){const n=String(value??'').trim();if(!/^\d+$/.test(n)||!Number.isSafeInteger(Number(n))||Number(n)>1e12)throw Error('مبلغ را به ریال و به صورت عدد صحیح وارد کنید.');return Number(n);}
  // ثبت مراجع تازه بدون نوبت (صندوق پیام، فرم سایت): همان اعتبارسنجی نام و موبایل؛ شمارهٔ تکراری رد می‌شود.
  function registerPerson(identity){
    const name=textValue(identity.name||'',100),phone=String(identity.phone||'').replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[\s()-]/g,'').replace(/^\+98/,'0');
    if(name.length<2||!/^09\d{9}$/.test(phone))throw Error('نام و شمارهٔ موبایل معتبر را وارد کنید.');
    const old=people.find(p=>p.phone===phone);if(old)return old;
    // هم‌نامِ بی‌شماره همان بیمار است: شماره روی همان پرونده می‌نشیند و پروندهٔ تازه ساخته نمی‌شود.
    const twin=sameNameNoPhone(name);if(twin){twin.phone=phone;return twin;}
    const p={id:nextId('portal-person'),name,phone,nationalCode:'',birthDate:'',address:''};people.push(p);return p;
  }
  function sameNameNoPhone(name){
    const k=s=>String(s||'').replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/[\s\u200c]+/g,' ').trim();const n=k(name);if(n.split(' ').length<2)return null;
    const list=people.filter(p=>!p.phone&&k(p.name)===n);return list.length===1?list[0]:null;
  }
  // شمارهٔ تماس دوم (پذیرش و پرونده؛ درخواست مدیر ۱۴۰۵/۰۹/۱۴). خالی = حذف؛ تکراری با شمارهٔ اول پذیرفته نمی‌شود.
  function setPhone2(personId, value){
    const p=people.find(x=>x.id===personId);if(!p)throw Error('بیمار پیدا نشد.');
    let t=String(value||'').replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[\s()-]/g,'').replace(/^\+98/,'0');if(/^9\d{9}$/.test(t))t='0'+t;
    if(t&&!/^09\d{9}$/.test(t))throw Error('شمارهٔ دوم باید موبایل ۱۱ رقمی باشد.');if(t&&t===String(p.phone||'').replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[\s()-]/g,''))throw Error('شمارهٔ دوم با شمارهٔ اول یکی است.');
    p.phone2=t;return p;
  }
  // بیمار واردشده از منبع مالی که در پنل نیست (بدون شماره؛ برای بررسی علامت دارد)
  function addImportedPerson(name,linkStatus='finance_only'){const p={id:nextId('import-person'),name:textValue(String(name||'نام ثبت نشده').slice(0,100),100)||'نام ثبت نشده',phone:'',nationalCode:'',birthDate:'',address:'',linkStatus};people.push(p);return p;}
  function bookDirectPatient(input,identity){
    const name=textValue(identity.name,100),phone=String(identity.phone||'').replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[\s()-]/g,'').replace(/^\+98/,'0');
    if(name.length<2||!/^09\d{9}$/.test(phone))throw Error('نام و شمارهٔ موبایل معتبر را وارد کنید.');
    if(people.some(p=>p.phone===phone))throw Error('این شماره در پنل وجود دارد؛ مراجع قبلی را انتخاب کنید.');
    const nationalCode=textValue(identity.nationalCode||'',10);if(nationalCode&&!/^\d{10}$/.test(nationalCode))throw Error('کد ملی باید ۱۰ رقم باشد.');
    const birthDate=identity.birthDate?validDay(identity.birthDate,'تاریخ تولد'):'';
    const twin=sameNameNoPhone(name);
    if(twin){const before={...twin};Object.assign(twin,{phone,nationalCode:nationalCode||twin.nationalCode||'',birthDate:birthDate||twin.birthDate||'',address:textValue(identity.address||'',500)||twin.address||''});
      try{return book({...input,personId:twin.id,source:'تماس مستقیم کلینیک',owner:'پذیرش',createdFrom:'reception',leadId:null});}catch(error){Object.assign(twin,before);throw error;}}
    const p={id:nextId('portal-person'),name,phone,nationalCode,birthDate,address:textValue(identity.address||'',500)};
    people.push(p);
    try{return book({...input,personId:p.id,source:'تماس مستقیم کلینیک',owner:'پذیرش',createdFrom:'reception',leadId:null});}
    catch(error){people.splice(people.indexOf(p),1);throw error;}
  }
  // دوز تثبیت (به تصمیم پزشک آمپول): دارو، دوز، فاصلهٔ تزریق‌ها؛ موعد بعدی = آخرین تزریق + فاصله.
  function setAmpouleStabilization(caseId,data){
    const c=caseRecord(caseId);if(c.service!=='ampoule')throw Error('این پرونده مربوط به آمپول نیست.');
    const dose=Number(data.dose),interval=Number(data.intervalDays||7);if(!Number.isFinite(dose)||dose<=0)throw Error('دوز تثبیت را بنویسید.');if(!(interval>=1&&interval<=60))throw Error('فاصلهٔ تزریق بین ۱ تا ۶۰ روز.');
    c.ampouleStabilization={dose,unit:textValue(data.unit||'mg',20),medicine:textValue(data.medicine||'',100),intervalDays:interval,from:data.from?validDay(data.from):stamp().slice(0,10),by:textValue(data.by||'',80),at:stamp()};
    c.history.push({at:stamp(),text:`دوز تثبیت تعیین شد: ${c.ampouleStabilization.medicine} ${dose} ${c.ampouleStabilization.unit} هر ${interval} روز`});return c.ampouleStabilization;
  }
  function ampouleNextDue(c){const st=c.ampouleStabilization;if(!st)return null;const last=(c.doses||[]).map(d=>d.date).sort().at(-1)||st.from;const t=new Date(`${last}T12:00:00Z`);t.setUTCDate(t.getUTCDate()+st.intervalDays);return t.toISOString().slice(0,10);}
  function saveAmpouleDose(caseId,data){
    const c=caseRecord(caseId);if(c.service!=='ampoule')throw Error('این پرونده مربوط به آمپول نیست.');
    const date=validDay(data.date),medicine=textValue(data.medicine,100),provider=textValue(data.provider,80),unit=textValue(data.unit,20),dose=Number(data.dose);
    if(!medicine||!provider||!unit||!Number.isFinite(dose)||dose<=0)throw Error('دارو، دوز، واحد و ثبت‌کننده را کامل کنید.');
    const row={id:nextId('dose'),date,medicine,dose,unit,provider,note:textValue(data.note||''),at:stamp()};
    (c.doses ||= []).push(row);c.history.push({at:row.at,text:'تزریق ثبت شد: '+medicine+'؛ '+dose+' '+unit});return row;
  }
    // درخواست مدیر: هیچ فیلدی در مالی عمل اجباری نیست؛ فقط شکل عدد و تاریخ بررسی می‌شود.
  function saveSurgeryFinance(surgeryId,data){
    const s=state.surgeries.find(s=>s.id===surgeryId);if(!s||s.status==='cancelled')throw Error('رزرو عمل معتبر نیست.');
    const cleanRows=(rows,kind)=>{
      if(!Array.isArray(rows)||rows.length>100)throw Error('ردیف‌های پرداخت معتبر نیستند.');
      return rows.map(row=>{
        const amount=moneyValue(row.amount),out={amount,counterparty:textValue(row.counterparty||'',100),note:textValue(row.note||''),check:row.check===true};
        out.payTo=row.payTo==='طرف حساب'||row.payTo==='counterparty'?'counterparty':'account';out.account=textValue(row.account||'',100);
        if(kind==='equipment'){out.share=['h10c6','c6'].includes(row.share)?row.share:'';out.tax=row.tax===true||!!out.share;out.taxAmount=moneyValue(row.taxAmount??0);if(!out.tax&&out.taxAmount)throw Error('مبلغ کسر سهم بدون انتخاب «کسر سهم» قابل ثبت نیست.');}
        if(kind==='room'){out.settlement=textValue(row.settlement||'',80);}
        if(out.payTo==='account'&&out.counterparty&&out.account)out.counterparty='';if(out.payTo==='counterparty'&&out.counterparty)out.account='';
        
        if(out.check){out.checkNumber=textValue(row.checkNumber||'',80);out.checkDate=validDay(row.checkDate,'سررسید چک');out.checkBank=textValue(row.checkBank||'',100);}
        return out;
      });
    };
    const equipmentPayments=cleanRows(data.equipmentPayments,'equipment'),roomPayments=cleanRows(data.roomPayments,'room');
    
    
    
    const cheques=(data.cheques||[]).map(row=>{const out={amount:moneyValue(row.amount),number:textValue(row.number||'',80),bank:textValue(row.bank||'',100),dueDate:validDay(row.dueDate,'سررسید چک دریافتی')};return out;});
    const receipts=(data.receipts||[]).map(row=>{const out={amount:moneyValue(row.amount),bank:textValue(row.bank||'',100),reference:textValue(row.reference||'',80),date:validDay(row.date,'تاریخ دریافت بانکی')};return out;});
    if(cheques.length>100||receipts.length>100)throw Error('تعداد اسناد مالی بیش از حد مجاز است.');
    const record={currency:'IRR',equipmentPayments,roomPayments,cheques,receipts,noEquipmentPayments:data.noEquipmentPayments===true,noRoomPayments:data.noRoomPayments===true,hospitalDebt:moneyValue(data.hospitalDebt),hospitalTax:moneyValue(data.hospitalTax),companyShare:moneyValue(data.companyShare),hospitalPct:pctValue(data.hospitalPct,10),companyPct:pctValue(data.companyPct,6),counterparty:textValue(data.counterparty||'',100),bank:textValue(data.bank||'',100),note:textValue(data.note||''),recordedBy:textValue(data.recordedBy||'',80),at:stamp()};
    if(!record.recordedBy)record.recordedBy='ثبت‌نشده';
    
    record.totals={equipment:equipmentPayments.reduce((n,r)=>n+r.amount,0),room:roomPayments.reduce((n,r)=>n+r.amount,0),tax:equipmentPayments.reduce((n,r)=>n+r.taxAmount,0),cheques:cheques.reduce((n,r)=>n+r.amount,0),bank:receipts.reduce((n,r)=>n+r.amount,0)};
    record.totals.paidToCounterparties=record.totals.equipment+record.totals.room;
    const c=caseRecord(s.caseId);if(s.finance)(s.financeHistory ||= []).push(s.finance);s.finance=record;c.responsible=s.status==='completed'?s.supportOwner:'پزشک';c.history.push({at:record.at,text:'اطلاعات مالی عمل ثبت شد؛ '+record.recordedBy});return record;
  }
  function validate(input, exceptId, walkIn = false) {
    const supportCase=input.supportCaseId&&state.cases.find(c=>c.id===input.supportCaseId);if(input.supportCaseId&&(!supportCase||supportCase.personId!==input.personId||supportCase.owner!==input.owner||supportCase.source!==input.source||supportCase.service!==input.service))throw Error("نوبت باید به همین پروندهٔ پشتیبانی وصل باشد.");
    requireValue(input.personId, people.map(p => p.id), "مراجع نمایشی را انتخاب کنید.");
    requireValue(input.source, sources, "منبع لید معتبر نیست.");
    requireValue(input.owner, [...owners,"مسئول آمپول","پذیرش",...(supportCase?[supportCase.owner]:[])], "مسئول فروش معتبر نیست.");
    requireValue(input.service, Object.keys(services), "خدمت معتبر نیست.");
    if (input.leadId) {
      const lead = state.leads.find(l => l.id === input.leadId);
      if (!lead || ["personId", "source", "owner", "service"].some(k => lead[k] !== input[k])) throw new Error("اطلاعات نوبت باید از همان لید انتخاب‌شده بیاید.");
      if (state.appointments.some(a => a.id !== exceptId && a.leadId === input.leadId && a.status === "booked")) throw new Error("این لید نوبت باز دارد؛ همان نوبت را تغییر دهید.");
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date) || !/^\d{2}:\d{2}$/.test(input.time)) throw new Error("تاریخ و ساعت را کامل وارد کنید.");
    const parsed = new Date(`${input.date}T${input.time}:00Z`);
    if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 16) !== `${input.date}T${input.time}`) throw new Error("تاریخ یا ساعت معتبر نیست.");
    const active = state.appointments.filter(a => a.id !== exceptId && ["booked","arrived"].includes(a.status));
    if (active.some(a => a.date === input.date && a.time === input.time && (a.personId === input.personId || (!walkIn && !a.walkIn && (a.provider?(a.provider===(input.provider||defaultProvider(input.service))):a.service===input.service) && !(input.groupId && input.appointmentMode==="group" && a.groupId===input.groupId && a.provider===(input.provider || "دکتر ایرانمنش")))))) {
      throw new Error("این مراجع یا جایگاه خدمت در این ساعت نوبت دارد؛ ساعت دیگری انتخاب کنید.");
    }
  }
  function appointment(id) {
    const a = state.appointments.find(a => a.id === id);
    if (!a) throw new Error("نوبت پیدا نشد.");
    return a;
  }
  function caseRecord(id) {
    const c = state.cases.find(c => c.id === id);
    if (!c) throw new Error("پرونده پیدا نشد.");
    return c;
  }
  function hasLeadResult(id){const lead=typeof leadById==="function"?leadById(id):state.leads.find(l=>l.id===id);return !!lead&&(!!String(lead.sheetResult||'').trim()||lead.history.some(h=>h.text.startsWith('نتیجهٔ تماس')));}
  // منبع سفارشی: فقط با نام معتبر و ثبت‌کننده؛ در فهرست بسته می‌ماند و سابقه‌اش نگه داشته می‌شود.
  function addSource(name, by = "") {
    const n = String(name || "").trim().replace(/\s+/g, " ");
    if (n.length < 2 || n.length > 40) throw new Error("نام منبع ۲ تا ۴۰ نویسه باشد.");
    if (/^[\d۰-۹\s.,/-]+$/.test(n)) throw new Error("نام منبع نمی‌تواند فقط عدد باشد.");
    if (sources.some(s => s.replace(/\s+/g, "") === n.replace(/\s+/g, ""))) throw new Error("این منبع در فهرست هست؛ همان را انتخاب کنید.");
    if (!String(by).trim()) throw new Error("ثبت‌کنندهٔ منبع مشخص نیست.");
    sources.push(n); (state.customSources ||= []).push({ name: n, by: String(by).trim(), at: stamp() }); return n;
  }
  function createLead(personId, source, owner, service) {
    requireValue(personId, people.map(p => p.id), "مراجع نمایشی معتبر نیست.");
    requireValue(source, sources, "منبع معتبر نیست.");
    requireValue(owner, owners, "مسئول فروش معتبر نیست.");
    requireValue(service, Object.keys(services), "خدمت معتبر نیست.");
    if (state.leads.some(l => l.personId === personId && l.service === service)) throw new Error("برای این مراجع و خدمت لید موجود است؛ همان را پیگیری کنید.");
    const l = { id: nextId("demo-lead"), personId, source, owner:service==="ampoule" ? "مسئول آمپول" : owner, service, contactKey:personId, result: "نیاز به پیگیری", consultation: { height: "", weight: "", insurance: "ثبت نشده", supplementary: "ثبت نشده", note: "" }, history: [{ at: stamp(), text: `لید از ${source} دریافت شد` }] };
    state.leads.push(l); return l;
  }
  function allocation(source,receiver,service) {
    if(service==="ampoule")return null;
    const groupOf=s=>["فرم سایت","فرم BMI"].includes(s)?"site":["شماره‌های اینستاگرام در شیت","دایرکت اینستا","باکس اینستا"].includes(s)?"instagram":s.includes("ارجاع")?"referral":null;
    const group=groupOf(source);
    if(group){const counts=owners.map(owner=>state.leads.filter(l=>l.service!=="ampoule" && l.owner===owner && groupOf(l.source)===group).length);const candidates=owners.filter((_,i)=>counts[i]===Math.min(...counts));return candidates[Math.min(candidates.length-1,Math.max(0,Math.floor(random()*candidates.length)))];}
    if(source==="تماس مستقیم ۰۹۲۰")return owners[0];
    if(source==="تماس مستقیم ۰۹۲۱ (سایت)")return owners[1];
    requireValue(receiver,owners,"گیرندهٔ مستقیم را مشخص کنید.");return receiver;
  }
  function ingest(personId,source,receiver,service,contactKey=personId,metadata={}) {
    requireValue(personId,people.map(p=>p.id),"مراجع نمایشی معتبر نیست.");requireValue(source,sources,"منبع معتبر نیست.");requireValue(service,Object.keys(services),"خدمت معتبر نیست.");
    if(!people.some(p=>p.id===contactKey))throw new Error("کلید تماس فقط از شناسه‌های ساختگی قابل انتخاب است.");
    const requestedService=service;
    const bmiText=String(metadata.bmi ?? "").trim().replace(/[۰-۹٠-٩]/g,d=>String(d.charCodeAt(0)>0x6ef?d.charCodeAt(0)-0x6f0:d.charCodeAt(0)-0x660)),bmi=bmiText?Number(bmiText):null;
    if(bmiText && (!Number.isFinite(bmi) || bmi<=0 || bmi>150))throw new Error("BMI معتبر وارد کنید یا آن را خالی بگذارید.");
    const imported=["فرم سایت","فرم BMI","شماره‌های اینستاگرام در شیت","دایرکت اینستا","باکس اینستا"].includes(source);
    if(imported && (service==="ampoule" || (bmi!==null && bmi<32)))service="ampoule";
    const note=String(metadata.note || "").trim();if(note.length>300)throw new Error("توضیحات حداکثر ۳۰۰ نویسه است.");
    const receivedDate=metadata.receivedDate || stamp().slice(0,10);
    if(!/^\d{4}-\d{2}-\d{2}$/.test(receivedDate) || !Number.isFinite(new Date(`${receivedDate}T12:00:00Z`).getTime()) || new Date(`${receivedDate}T12:00:00Z`).toISOString().slice(0,10)!==receivedDate)throw new Error("تاریخ لید معتبر نیست.");
    const existing=state.leads.find(l=>(l.service===service || l.service===requestedService) && (l.personId===personId || l.contactKey===contactKey));
    const intake={id:nextId("demo-intake"),personId,source,service,contactKey,at:stamp(),status:existing?"duplicate":"accepted",leadId:existing?.id || null,receiver,requestedService,bmi,note,receivedDate};
    if(existing){state.intakes.push(intake);existing.history.push({at:stamp(),text:`ورودی تکراری احتمالی از ${source}؛ مسئول قبلی حفظ شد و داده‌ها ادغام نشدند`});return {lead:existing,intake,duplicate:true};}
    // لیدی که خود کارشناس در صفحه‌اش ثبت می‌کند برای همان کارشناس می‌ماند (قاعدهٔ تقسیم فقط برای ورودی‌های عمومی).
    const owner=metadata.keepReceiver&&owners.includes(receiver)?receiver:allocation(source,receiver,service);
    const lead=createLead(personId,source,owner || owners[0],service);lead.contactKey=contactKey;lead.requestedService=requestedService;lead.bmi=bmi;lead.intakeNote=note;lead.receivedDate=receivedDate;lead.routingReason=service!==requestedService?"BMI کمتر از ۳۲":"خدمت درخواستی";intake.leadId=lead.id;state.intakes.push(intake);return {lead,intake,duplicate:false};
  }
  function resolveDuplicate(id,decision) {
    const entry=state.intakes.find(i=>i.id===id && i.status==="duplicate");if(!entry)throw new Error("ورودی تکراری باز پیدا نشد.");
    requireValue(decision,["same","distinct"],"تصمیم معتبر نیست.");
    if(decision==="same"){entry.status="linked";return state.leads.find(l=>l.id===entry.leadId);}
    if(state.leads.some(l=>l.personId===entry.personId && l.service===entry.service))throw new Error("برای این مراجع و خدمت لید موجود است؛ فرد جدا نیست.");
    const owner=allocation(entry.source,entry.receiver,entry.service),lead=createLead(entry.personId,entry.source,owner || owners[0],entry.service);
    lead.contactKey=entry.contactKey;lead.requestedService=entry.requestedService;lead.bmi=entry.bmi;lead.intakeNote=entry.note;lead.receivedDate=entry.receivedDate;entry.status="distinct";entry.resolvedLeadId=lead.id;return lead;
  }
  // Ampoule leads go to Abdollahi automatically; a special case may move one, always with a reason on record.
  function reassignLead(id, owner, reason) {
    const l = state.leads.find(l => l.id === id);
    if (!l) throw new Error("لید پیدا نشد.");
    if (l.service !== "ampoule") throw new Error("تغییر مسئول دستی فقط برای لید آمپول است؛ لید جراحی با قاعدهٔ تقسیم می‌ماند.");
    if (owner === "عبداللهی") owner = "مسئول آمپول";
    requireValue(owner, [...owners, "مسئول آمپول"], "مسئول تازه معتبر نیست.");
    if (typeof reason !== "string" || !reason.trim() || reason.length > 200) throw new Error("علت تغییر مسئول را بنویسید (حداکثر ۲۰۰ نویسه).");
    if (l.owner === owner) return l;
    l.history.push({ at: stamp(), text: `مسئول از ${l.owner || "—"} به ${owner} تغییر کرد؛ علت: ${reason.trim()}` });
    l.owner = owner; l.ownerChangeReason = reason.trim();
    return l;
  }
  function claimAmpoule(id,actor) {
    if(actor==="عبداللهی")actor="مسئول آمپول";
    const l=state.leads.find(l=>l.id===id && l.service==="ampoule");if(!l)throw new Error("لید آمپول پیدا نشد.");requireValue(actor,[...owners,"مسئول آمپول"],"بردارندهٔ لید معتبر نیست.");
    if(l.owner && l.owner!==actor)throw new Error("این لید قبلاً توسط فرد دیگری برداشته شده است.");
    if(l.owner===actor)return l;
    l.owner=actor;l.history.push({at:stamp(),text:`لید از فهرست مشترک آمپول توسط ${actor} برداشته شد`});return l;
  }
  function scheduleSalesFollowups(l) {
    if(state.salesFollowups.some(f=>f.leadId===l.id && f.status==="open"))return;
    if(state.salesFollowups.some(f=>f.leadId===l.id && f.status==="done"))return;
    for(let i=1;i<=3;i++)state.salesFollowups.push({id:nextId("demo-sales-followup"),leadId:l.id,attempt:i,dueAt:new Date(clock().getTime()+i*48*3600000).toISOString(),status:"open"});
  }
  // پیگیری دستیِ اضافه، بدون سقف تعداد: تاریخ خالی = ۴۸ ساعت بعد.
  function addSalesFollowup(leadId,date) {
    const l=state.leads.find(l=>l.id===leadId);if(!l)throw new Error("لید پیدا نشد.");
    let due=new Date(clock().getTime()+48*3600000);
    if(date){due=new Date(`${date}T09:00:00+03:30`);if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(due.getTime()))throw new Error("تاریخ پیگیری معتبر نیست.");if(due.getTime()<clock().getTime()-86400000)throw new Error("تاریخ پیگیری نباید در گذشته باشد.");}
    const attempt=Math.max(0,...state.salesFollowups.filter(f=>f.leadId===leadId).map(f=>f.attempt||0))+1;
    const f={id:nextId("demo-sales-followup"),leadId,attempt,dueAt:due.toISOString(),status:"open",manual:true,...(date?{scheduleType:"dated"}:{})};
    state.salesFollowups.push(f);l.history.push({at:stamp(),text:`پیگیری ${attempt} اضافه شد · موعد ${date||"۴۸ ساعت بعد"}`});return f;
  }
  function closeSalesFollowups(id) {for(const f of state.salesFollowups.filter(f=>f.leadId===id && f.status==="open"))f.status="cancelled";}
  function recordSalesFollowup(id,note) {
    const f=state.salesFollowups.find(f=>f.id===id && f.status==="open");if(!f)throw new Error("پیگیری باز پیدا نشد.");
    if(new Date(f.dueAt)>clock())throw new Error("هنوز ۴۸ ساعتِ این پیگیری نرسیده است.");
    if(state.salesFollowups.some(other=>other.leadId===f.leadId && other.attempt<f.attempt && other.status==="open"))throw new Error("ابتدا پیگیری قبلی را انجام دهید.");
    if(typeof note!=="string" || !note.trim() || note.length>300)throw new Error("نتیجهٔ کوتاه تماس نمونه را بنویسید.");
    f.status="done";f.note=note.trim();f.doneAt=stamp();
    for(const next of state.salesFollowups.filter(other=>other.leadId===f.leadId && other.status==="open"))next.dueAt=new Date(clock().getTime()+(next.attempt-f.attempt)*48*3600000).toISOString();
    state.leads.find(l=>l.id===f.leadId).history.push({at:stamp(),text:`پیگیری ${f.attempt}: ${f.note}`});return f;
  }
  function consult(id, result, data) {
    const l = state.leads.find(l => l.id === id);
    if (!l) throw new Error("لید پیدا نشد.");
    if(!l.owner)throw new Error("ابتدا لید آمپول را از فهرست مشترک بردارید.");
    requireValue(result, ["نیاز به پیگیری", "بی‌پاسخ", "نوبت کلینیک", "عدم تمایل", "سایر"], "نتیجه معتبر نیست.");
    for (const [key, min, max] of [["height", 50, 250], ["weight", 10, 400]]) {
      const value = String(data[key] ?? "");
      if (value && (!Number.isFinite(Number(value)) || Number(value) < min || Number(value) > max)) throw new Error("قد یا وزن نمونه خارج از محدودهٔ فرم است.");
    }
    for (const key of ["insurance", "supplementary"]) if (typeof data[key] !== "string" || !data[key].trim() || data[key].length > 60) throw new Error("بیمه معتبر نیست."); // نام بیمه از فهرست CRM یا «دارد/ندارد/ثبت نشده»
    if (typeof data.note !== "string" || data.note.length > 300) throw new Error("یادداشت نمونه حداکثر ۳۰۰ نویسه است.");
    l.consultation = { height: String(data.height || ""), weight: String(data.weight || ""), insurance: data.insurance, supplementary: data.supplementary, note: data.note.trim() };
    l.result = result; l.history.push({ at: stamp(), text: `نتیجهٔ تماس: ${result}` });
    if(["نیاز به پیگیری","بی‌پاسخ"].includes(result))scheduleSalesFollowups(l);else closeSalesFollowups(l.id);
    return l;
  }
  function setFollowupDate(leadId,date){
    const l=state.leads.find(l=>l.id===leadId);if(!l || !["نیاز به پیگیری","بی‌پاسخ"].includes(l.result))throw new Error("ابتدا نتیجهٔ نیاز به پیگیری را ثبت کنید.");
    const target=new Date(`${date}T09:00:00+03:30`);
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(target.getTime()) || new Date(`${date}T12:00:00Z`).toISOString().slice(0,10)!==date)throw new Error("تاریخ پیگیری معتبر نیست.");
    const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Tehran",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(clock());const today=["year","month","day"].map(k=>parts.find(p=>p.type===k).value).join("-");
    if(date<today)throw new Error("تاریخ پیگیری نباید در گذشته باشد.");
    const pending=state.salesFollowups.filter(f=>f.leadId===leadId && f.status==="open").sort((a,b)=>a.attempt-b.attempt);
    if(!pending.length)return addSalesFollowup(leadId,date);
    pending.forEach((f,i)=>{f.dueAt=new Date(target.getTime()+i*48*3600000).toISOString();f.scheduleType="dated";});l.followupDate=date;return pending[0];
  }
  const appointmentCategories = { nutrition: "ویزیت تغذیه", obesity: "جراحی چاقی", ampoule: "آمپول", therapeutic: "درمانی", postop: "بعد عمل", beauty: "زیبایی", supportvisit:"ویزیت پشتیبانی", online:"ویزیت آنلاین" };
  // جدول نوبت‌دهی: هر ردیف = روز هفته (۰ شنبه … ۶ جمعه)، پزشک، بخش، خدمات، ساعت شروع و پایان، طول نوبت (دقیقه) و ظرفیت هر نوبت.
  // اگر جدولی تعریف نشده باشد، همان ساعت‌های پیش‌فرض با ظرفیت یک استفاده می‌شود. روز تعطیل نوبت ندارد.
  const hhmm=v=>/^([01]\d|2[0-3]):[0-5]\d$/.test(String(v));
  const toMin=v=>Number(v.slice(0,2))*60+Number(v.slice(3)),fromMin=m=>`${String(Math.floor(m/60)).padStart(2,"0")}:${String(m%60).padStart(2,"0")}`;
  function setBookingSchedule({rows=[],closed=[]}){
    const clean=rows.map((r,i)=>{const w=Number(r.weekday),slot=Number(r.slot||30),cap=Number(r.capacity||1);
      if(!(w>=0&&w<=6))throw new Error(`ردیف ${i+1}: روز هفته معتبر نیست.`);if(!hhmm(r.start)||!hhmm(r.end)||toMin(r.end)<=toMin(r.start))throw new Error(`ردیف ${i+1}: ساعت شروع و پایان معتبر نیست.`);
      if(!(slot>=5&&slot<=240))throw new Error(`ردیف ${i+1}: طول نوبت بین ۵ تا ۲۴۰ دقیقه.`);if(!(cap>=1&&cap<=50))throw new Error(`ردیف ${i+1}: ظرفیت بین ۱ تا ۵۰.`);
      return {id:r.id||nextId("sched"),weekday:w,doctor:String(r.doctor||"").trim(),department:String(r.department||"").trim(),services:(r.services||[]).map(String).slice(0,60),start:r.start,end:r.end,slot,capacity:cap};});
    for(const d of closed)if(!/^\d{4}-\d{2}-\d{2}$/.test(d))throw new Error("روز تعطیل معتبر نیست.");
    state.bookingSchedule={rows:clean,closed:[...new Set(closed)].sort()};return state.bookingSchedule;
  }
  function daySlots(date,criteria={}){
    const sch=state.bookingSchedule||{rows:[],closed:[]};if(sch.closed.includes(date))return [];
    if(!sch.rows.length)return slotTimes.map(time=>({time,capacity:1,doctor:criteria.provider||"",department:criteria.department||""}));
    const w=(new Date(`${date}T12:00:00Z`).getUTCDay()+1)%7,out=new Map();
    // نام بخش منعطف («آمپول» = «تزریق آمپول»)؛ اگر برای آن بخش ردیفی با پزشک انتخاب‌شده نیست، ردیف‌های همان بخش با هر پزشکی (مثلاً ظرفیت آمپول با پزشک دیگر).
    const norm=v=>String(v||"").replace(/تزریق|نوبت|خدمات|\s+/g,"").trim(),sameDept=(a,b)=>{const x=norm(a),y=norm(b);return !x||!y||x===y||x.includes(y)||y.includes(x);};
    const cand=sch.rows.filter(r=>r.weekday===w&&(!criteria.department||!r.department||sameDept(r.department,criteria.department))&&(!criteria.serviceName||!r.services.length||r.services.includes(criteria.serviceName)));
    const byDoc=criteria.provider?cand.filter(r=>!r.doctor||r.doctor===criteria.provider):cand,useRows=byDoc.length||!criteria.department?byDoc:cand;
    for(const r of useRows)
      for(let m=toMin(r.start);m+r.slot<=toMin(r.end);m+=r.slot){const t=fromMin(m),x=out.get(t);out.set(t,{time:t,capacity:(x?.capacity||0)+r.capacity,doctor:r.doctor,department:r.department});}
    return [...out.values()].sort((a,b)=>a.time.localeCompare(b.time));
  }
  function slots(date,service,personId,exceptId,criteria={}){
    const provider=criteria.provider||defaultProvider(service);
    const taken = new Map();
    for (const a of criteria.appointments || state.appointments) {
      if (a.id === exceptId || a.date !== date || !["booked", "arrived"].includes(a.status)) continue;
      const used = taken.get(a.time) || { self: false, count: 0 };
      if (a.personId === personId) used.self = true;
      if (!a.walkIn && (a.provider ? a.provider === provider : a.service === service)) used.count++;
      taken.set(a.time, used);
    }
    return daySlots(date, { ...criteria, provider: state.bookingSchedule?.rows?.length ? criteria.provider : undefined })
      .filter(x => { const used = taken.get(x.time); return !used || (!used.self && used.count < x.capacity); }).map(x => x.time);
  }
  function bookingMeta(input){
    const recordedBy=input.recordedBy===undefined?input.owner:input.recordedBy,createdFrom=input.createdFrom || (input.leadId?"callcenter":"reception"),mode=input.appointmentMode || "individual";
    if(typeof recordedBy!=="string"||!recordedBy.trim()||recordedBy.length>80)throw new Error("نام ثبت‌کنندهٔ نوبت را بنویسید.");
    requireValue(createdFrom,["callcenter","support","reception","room","beauty","nutrition"],"بخش ثبت‌کننده معتبر نیست.");requireValue(mode,["individual","group"],"نوع جلسه معتبر نیست.");
    if(mode==="group" && (!input.groupId || input.category!=="postop"))throw new Error("جلسهٔ گروهی از رزرو گروه ویزیت بعد عمل ساخته می‌شود.");
    return {recordedBy:recordedBy.trim(),createdFrom,appointmentMode:mode,groupId:input.groupId || null};
  }
  function bookGroup(input){
    if(!Array.isArray(input.personIds)||input.personIds.length<2||input.personIds.length>30||new Set(input.personIds).size!==input.personIds.length)throw new Error("برای جلسهٔ گروهی، ۲ تا ۳۰ بیمار متفاوت انتخاب کنید.");
    if(input.category!=="postop"||input.service!=="surgery"||input.leadId)throw new Error("جلسهٔ گروهی برای ویزیت بعد عمل است.");
    cleanProvider(input.provider || "دکتر ایرانمنش");
    const groupId=`demo-group-${sequence+1}`;
    const batch=input.personIds.map(personId=>{const c=state.cases.find(c=>c.personId===personId&&c.service==="surgery"&&state.surgeries.some(s=>s.caseId===c.id&&s.status==="completed"));return {...input,personId,owner:c?.owner || input.owner,source:c?.source || input.source,supportCaseId:input.supportCaseId?c?.id:undefined,groupId,appointmentMode:"group"};});
    for(const row of batch){validate(row);bookingMeta(row);bookingDepartment(row);if(!state.surgeries.some(s=>s.status==="completed"&&caseRecord(s.caseId).personId===row.personId))throw new Error("همهٔ اعضای گروه باید عمل تأییدشده داشته باشند.");}
    nextId("demo-group");return batch.map(row=>book(row));
  }
  function registerWalkIn({personId, service, provider, department, recordedBy, source = "تماس مستقیم کلینیک"}) {
    const parts = new Intl.DateTimeFormat("en-CA", {timeZone:"Asia/Tehran", year:"numeric", month:"2-digit", day:"2-digit", hour:"2-digit", minute:"2-digit", hourCycle:"h23"}).formatToParts(clock());
    const get = k => parts.find(p => p.type === k).value;
    const date = `${get("year")}-${get("month")}-${get("day")}`, time = `${get("hour")}:${get("minute")}`;
    const existing = state.appointments.find(a => a.personId === personId && a.service === service && a.date === date && ["arrived", "booked"].includes(a.status) && !state.receptions.some(r => r.appointmentId === a.id));
    if (existing) return existing.status === "arrived" ? existing : setStatus(existing.id, "arrived");
    const a = book({personId, service, provider, department, date, time, source, owner:"پذیرش", createdFrom:"reception", recordedBy}, true);
    return setStatus(a.id, "arrived");
  }
  // دور ۵: پذیرش بدون نوبت با بخش پیش‌فرض ساخته می‌شود؛ اگر در فرم پذیرش بخش دیگری (مثلاً آمپول) و پزشک دیگری انتخاب شد،
  // پیش از ثبت پذیرش، نوبت و پرونده به همان بخش و پزشک منتقل می‌شود تا پرونده «مشاوره جراحی» نشود.
  function retargetWalkIn(appointmentId, { service, department, provider } = {}) {
    const a = appointment(appointmentId);
    if (!a.walkIn || a.status !== "arrived" || state.receptions.some(r => r.appointmentId === a.id)) return a;
    if (!Object.hasOwn(services, service)) throw new Error("خدمت معتبر نیست.");
    const dep = bookingDepartment({ service, department: department || defaultDepartment(service) });
    const prov = provider ? cleanProvider(provider) : a.provider;
    if (a.service === service) { a.department = dep; a.provider = prov; return a; }
    const old = state.cases.find(c => c.id === a.caseId);
    if (old) { old.appointmentIds = old.appointmentIds.filter(x => x !== a.id);
      const used = old.appointmentIds.length || state.receptions.some(r => r.caseId === old.id) || state.surgeries.some(x => x.caseId === old.id) || state.leads.some(l => l.id === old.leadId);
      if (!used) state.cases.splice(state.cases.indexOf(old), 1); }
    const from = services[a.service];
    Object.assign(a, { service, department: dep, provider: prov, category: service === "ampoule" ? "ampoule" : service === "beauty" ? "beauty" : /تغذیه/.test(dep) ? "nutrition" : "obesity", caseId: null, status: "booked" });
    setStatus(a.id, "arrived"); a.history.at(-1).text = `بخش نوبت از ${from} به ${services[service]} تغییر کرد؛ حضور ثبت شد`;
    return a;
  }
  function book(input, walkIn = false) {
    validate(input, undefined, walkIn);
    const meta=bookingMeta(input);
    const department=bookingDepartment(input);
    const provider=input.provider||defaultProvider(input.service);cleanProvider(provider);
    const category = /تغذیه/.test(department || "") || meta.createdFrom === "nutrition" ? "nutrition" : input.category || (input.service === "ampoule" ? "ampoule" : input.service === "beauty" ? "beauty" : "obesity");
    requireValue(category, Object.keys(appointmentCategories), "نوع نوبت معتبر نیست.");
    if(category==='supportvisit'&&(!input.supportCaseId||meta.createdFrom!=='support'||!state.supportLogs.some(l=>l.caseId===input.supportCaseId)&&!(state.supportBoardRecords||[]).some(r=>r.caseId===input.supportCaseId)))throw Error('ویزیت پشتیبانی باید به پروندهٔ دارای سابقهٔ پشتیبانی متصل باشد.');
    if ((category === "ampoule") !== (input.service === "ampoule")) throw new Error("نوع نوبت با خدمت هم‌خوان نیست.");
    if (category === "postop" && !state.surgeries.some(s => s.status === "completed" && state.cases.find(c => c.id === s.caseId)?.personId === input.personId)) throw new Error("نوبت بعد عمل فقط برای بیماری است که عملش تأیید شده.");
    const a = { id: nextId("demo-appointment"), personId: input.personId, source: input.source, owner: input.owner, service: input.service, ...meta, department, category, date: input.date, time: input.time, status: "booked", history: [{ at: stamp(), text: `رزرو نوبت ${appointmentCategories[category]} توسط ${meta.recordedBy}` }] };
    a.provider=provider;if(walkIn)a.walkIn=true;if(input.supportCaseId)a.supportCaseId=input.supportCaseId;
    state.appointments.push(a);
    if (input.leadId) {
      const l = state.leads.find(l => l.id === input.leadId);
      a.leadId = l.id; a.consultation = { ...l.consultation }; a.sheetData={...(l.sheetData || {})};
      a.intake = { ...(l.intake || {}) };
      l.history.push({ at: stamp(), text: `نوبت کلینیک: ${a.date} ${a.time}` });
    }
    let journey = state.journeys.find(j => j.personId === a.personId && j.service === a.service);
    if (!journey) { journey = { id: nextId("demo-journey"), personId: a.personId, service: a.service, source: a.source, owner: a.owner, leadId: a.leadId || null, appointmentIds: [] }; state.journeys.push(journey); }
    journey.appointmentIds.push(a.id); a.journeyId = journey.id;
    state.visitors.push({id:nextId("demo-visitor"),appointmentId:a.id,journeyId:journey.id,personId:a.personId,service:a.service,source:a.source,owner:a.owner,status:"scheduled",caseId:null});
    if(a.leadId)closeSalesFollowups(a.leadId);
    return a;
  }
  function reschedule(id, input) {
    const a = appointment(id);
    if (a.status === "arrived") throw new Error("نوبت حاضرشده قابل جابه‌جایی نیست؛ نوبت جدید ثبت کنید.");
    if (a.personId !== input.personId || a.service !== input.service || a.owner !== input.owner || a.source !== input.source) throw new Error("برای جابه‌جایی فقط تاریخ و ساعت را تغییر دهید.");
    validate(input, id);
    const department=bookingDepartment({...input,department:a.department||input.department});
    const provider=a.provider||input.provider;
    cleanProvider(provider);
    if((a.provider&&input.provider&&a.provider!==input.provider)||(a.department&&input.department&&a.department!==input.department))throw new Error("پزشک و بخش نوبت ثبت‌شده ثابت هستند.");
    a.department=department;a.provider=provider;
    if (a.status === "booked" && a.date === input.date && a.time === input.time) return a;
    a.history.push({ at: stamp(), text: `تغییر نوبت از ${a.date} ${a.time} به ${input.date} ${input.time}` });
    a.date = input.date; a.time = input.time; a.status = "booked";
    const visitor=state.visitors.find(v=>v.appointmentId===id);if(visitor)visitor.status="scheduled";
    return a;
  }
  function setStatus(id, status, reason = "") {
    const a = appointment(id);
    requireValue(status, ["arrived", "no_show", "cancelled"], "وضعیت معتبر نیست.");
    if (typeof reason !== "string" || reason.length > 200) throw new Error("علت حداکثر ۲۰۰ نویسه است.");
    if (a.status === status) return a;
    if (a.status !== "booked") throw new Error("فقط نوبت رزروشده قابل تغییر وضعیت است.");
    if (status !== "arrived" && !exitReasonOf(reason)) throw new Error(`علت ${status === "no_show" ? "عدم حضور" : "لغو نوبت"} را از فهرست انتخاب کنید.`);
    a.status = status; if (reason.trim()) a.statusReason = reason.trim();
    if (status !== "arrived") a.exitReason = exitReasonOf(reason);
    if (status === "arrived") a.arrivedAt = stamp();
    const visitor=state.visitors.find(v=>v.appointmentId===a.id);if(visitor)visitor.status=status;
    const label = { arrived: "حضور ثبت شد", no_show: "عدم مراجعه ثبت شد", cancelled: "نوبت لغو شد" }[status];
    a.history.push({ at: stamp(), text: reason.trim() ? `${label}؛ علت: ${reason.trim()}` : label });
    if (status === "arrived") {
      let c = state.cases.find(c => c.personId === a.personId && c.service === a.service);
      if (!c) {
        c = { id: nextId("demo-case"), personId: a.personId, service: a.service, owner: a.owner, responsible: a.owner, source: a.source, leadId: a.leadId || null, consultation: { ...(a.consultation || {}) }, sheetData:{...(a.sheetData || {})}, workflowTasks: { consult: [false, false], preop: [false, false] }, stage: stages[a.service][0], appointmentIds: [], tasks: [{ title: "بررسی نتیجهٔ مشاوره", done: false }, { title: "تعیین اقدام و زمان پیگیری بعدی", done: false }], history: [{ at: stamp(), text: "پروندهٔ نمایشی پس از حضور ایجاد شد" }] };
        state.cases.push(c);
      }
      if (!c.appointmentIds.includes(a.id)) {
        c.appointmentIds.push(a.id);
        c.history.push({ at: stamp(), text: `ثبت حضور نوبت ${a.date} ${a.time}` });
      }
      a.caseId = c.id;
      if(visitor)visitor.caseId=c.id;
      if(a.intake && !c.intake)c.intake={...a.intake};
    }
    return a;
  }
  function updateCase(id, stage, responsible) {
    const c = caseRecord(id);
    requireValue(stage, stages[c.service], "مرحله برای این خدمت معتبر نیست.");
    if (stage === "عمل شده" && !state.surgeries.some(s => s.caseId === id && s.status === "completed")) throw new Error("انجام عمل را ابتدا در بخش اتاق عمل با تاریخ واقعی تأیید کنید.");
    if (state.surgeries.some(s => s.caseId === id && s.status === "completed") && stage !== "عمل شده") throw new Error("پروندهٔ عمل‌شده از مسیر پشتیبانی پیگیری می‌شود؛ اصلاح عمل مسیر جداگانه لازم دارد.");
    if (state.surgeries.some(s => s.caseId === id && s.status === "completed") && responsible !== c.responsible) throw new Error("تغییر پشتیبان پروندهٔ تحویل‌شده نیازمند انتقال هماهنگ پیگیری‌هاست و در این دمو فعال نیست.");
    requireValue(responsible, [...owners, "مسئول آمپول", "پذیرش", "قوتی", "اتاق عمل", "پزشک", "خوش‌سرور", "غفاری"], "مسئول پیگیری معتبر نیست.");
    if (c.stage === stage && c.responsible === responsible) return c;
    c.history.push({ at: stamp(), text: `مرحله: ${c.stage} به ${stage}؛ مسئول پیگیری: ${c.responsible} به ${responsible}` });
    c.stage = stage; c.responsible = responsible;
    return c;
  }
  function toggleTask(id, index) {
    const c = caseRecord(id);
    if (!Number.isInteger(index) || !c.tasks[index]) throw new Error("کار پیدا نشد.");
    c.tasks[index].done = !c.tasks[index].done;
    c.history.push({ at: stamp(), text: `${c.tasks[index].done ? "انجام شد" : "بازگشایی شد"}: ${c.tasks[index].title}` });
  }
  const receptionCatalog = {
    genders: ["ثبت نشده", "زن", "مرد"],
    discounts: ["بدون تخفیف", "تخفیف جشنواره (نمونه)", "تخفیف مرکز (نمونه)"],
    departments: [{ code: "۱۰۱", name: "جراحی" }, { code: "۱۰۲", name: "آمپول" }, { code: "۱۰۳", name: "زیبایی" }, { code: "۱۰۴", name: "تغذیه" }],
    services: { "جراحی": [{ code: "۲۰۱", name: "مشاوره جراحی" }, { code: "۲۰۲", name: "پیگیری پس از عمل" }], "آمپول": [{ code: "۲۱۱", name: "مشاوره و تزریق آمپول" }], "زیبایی": [{ code: "۲۲۱", name: "مشاوره زیبایی" }], "تغذیه": [{ code: "۲۳۱", name: "ویزیت تغذیه" }] },
    doctors: [{ code: "۱", name: "دکتر ایرانمنش", specialty: "جراحی" }, { code: "۲", name: "پزشک زیبایی", specialty: "زیبایی" }, { code: "۳", name: "متخصص تغذیه", specialty: "تغذیه" }],
    assistants: [{ code: "", name: "بدون دستیار", specialty: "" }, { code: "۱", name: "دستیار نمونه ۱", specialty: "پرستاری" }, { code: "۲", name: "دستیار نمونه ۲", specialty: "پرستاری" }],
    devices: [{ serial: "", name: "بدون دستگاه", maxMinutes: 0 }, { serial: "نمونه-۱", name: "دستگاه نمونه ۱", maxMinutes: 30 }],
    cashDesks: ["صندوق"], terminals: ["۱", "۲"], counterparties: ["دکتر ایرانمنش"],
  };
  const medicalConditionNames = ["دیابت", "چربی خون", "حساسیت", "سابقه جراحی", "بیماری خاص"];
  const profileTextLimits = { howFound: 60, referrer: 100, address: 500, city: 40, job: 40, region: 40, tag: 300, surgeryHistory: 300, meds: 300, specialDisease: 300, surgeryGoal: 300 };
  const profileFlagNames = ["diabetes", "bloodFat", "allergy", "heart", "hasSurgery"];
  const invoiceAmountFields = [["amount", "مبلغ صورتحساب"], ["centerDiscount", "کل تخفیف مرکز"], ["doctorDiscount", "کل تخفیف سهم پزشک"], ["festivalDiscount", "کل تخفیف جشنواره"], ["cash", "مبلغ نقدی"], ["card", "مبلغ کارتخوان"], ["cardToCard", "مبلغ کارت به کارت"], ["deposit", "ودیعه"], ["installment", "بدهی / اقساط"], ["counterpartyPayment", "مبلغ واریز به طرف حساب"], ["referrerPoints", "امتیاز معرف"]];
  function cleanMeasure(value, min, max, label) {
    if (value === undefined || value === null || value === "") return "";
    const n = Number(value);
    if (!Number.isFinite(n) || n < min || n > max) throw new Error(`${label} معتبر نیست.`);
    return String(n);
  }
  // Demo-only arithmetic on sample amounts (rial). It is not a confirmed accounting rule of the clinic or the source CRM.
  const INVOICE_DISCOUNT_CAP = 10;
  function computeInvoice(input = {}) {
    const v = {};
    for (const [key, label] of invoiceAmountFields) {
      const n = Number(input[key] === undefined || input[key] === "" ? 0 : input[key]);
      if (!Number.isInteger(n) || n < 0 || n > 1e12) throw new Error(`«${label}» باید عدد صحیح نامنفی باشد.`);
      v[key] = n;
    }
    for (const [key, max, label] of [["note", 300, "توضیحات صورتحساب"], ["cardRef", 40, "پیگیری / ارجاع کارت"], ["cardToCardAccount", 80, "حساب مقصد کارت به کارت"], ["cardToCardRef", 40, "پیگیری کارت به کارت"]]) {
      const text = input[key] === undefined ? "" : input[key];
      if (typeof text !== "string" || text.length > max) throw new Error(`«${label}» حداکثر ${max} نویسه است.`);
      v[key] = text.trim();
    }
    v.cashDesk = input.cashDesk === undefined ? receptionCatalog.cashDesks[0] : input.cashDesk;
    v.terminal = input.terminal === undefined ? receptionCatalog.terminals[0] : input.terminal;
    v.counterparty = input.counterparty ?? "";
    requireValue(v.cashDesk, receptionCatalog.cashDesks, "نام صندوق معتبر نیست.");
    requireValue(v.terminal, receptionCatalog.terminals, "شمارهٔ کارتخوان معتبر نیست.");
    if (v.counterparty || v.counterpartyPayment) requireValue(v.counterparty, receptionCatalog.counterparties, "طرف حساب معتبر نیست؛ حساب را انتخاب کنید.");
    if (input.paymentMethod && input.paymentMethod !== "ثبت نشده") {
      requireValue(input.paymentMethod, ["نقدی", "کارتخوان", "کارت‌به‌کارت", "ودیعه", "اقساط", "طرف حساب", "ترکیبی"], "نوع پرداخت معتبر نیست.");
      v.paymentMethod = input.paymentMethod;
    }
    const discount = v.centerDiscount + v.doctorDiscount + v.festivalDiscount;
    if (discount > v.amount) throw new Error("جمع تخفیف‌ها از مبلغ صورتحساب بیشتر است.");
    if (Number(input.tariffReduction) > 0) {
      if (!String(input.discountApprovedBy || "").trim()) throw Error("کاهش تعرفهٔ پذیرش نیاز به تأیید مدیر دارد.");
      v.tariffReduction = Math.round(Number(input.tariffReduction));
    }
    // سقف تخفیف بدون تأیید مدیر: ۱۰٪ مبلغ (تصمیم مدیر ۱۴۰۵/۰۹/۱۴)؛ تخفیف جشنواره قاعدهٔ خودش را دارد.
    const approvedBy = typeof input.discountApprovedBy === "string" ? input.discountApprovedBy.trim().slice(0, 60) : "";
    if (v.centerDiscount + v.doctorDiscount > Math.floor(v.amount * INVOICE_DISCOUNT_CAP / 100) && !approvedBy) throw new Error(`تخفیف بیش از ${INVOICE_DISCOUNT_CAP}٪ مبلغ صورتحساب است؛ تأیید مدیر لازم است.`);
    if (approvedBy) v.discountApprovedBy = approvedBy;
    if (v.cardToCard && !v.cardToCardAccount) throw new Error("حساب مقصد کارت به کارت را انتخاب کنید.");
    const payable = v.amount - discount, paid = v.cash + v.card + v.cardToCard + v.deposit;
    if (paid > payable) throw new Error("جمع نقدی، کارتخوان، کارت به کارت و ودیعه از مبلغ قابل پرداخت بیشتر است.");
    const remaining = payable - paid;
    if (v.installment > remaining) throw new Error("مبلغ بدهی / اقساط از مانده بیشتر است.");
    return { ...v, payable, paid, remaining };
  }
  function normalizeProfile(profile = {}) {
    const allowed = {
      // فهرست‌های CRM (receptionCatalog.lists) به‌علاوهٔ مقدارهای قدیمی معتبرند.
      reason: ["ثبت نشده", "ویزیت تغذیه", "مشاوره جراحی", "آمپول", "درمانی", "ویزیت بعد عمل", "زیبایی", "پیگیری پس از عمل", ...(receptionCatalog.lists?.reasons || [])], doctor: ["ثبت نشده", ...receptionCatalog.doctors.map(d => d.name)],
      province: ["ثبت نشده", "تهران", "سایر استان‌ها", ...(receptionCatalog.lists?.provinces || []), ...(typeof IRAN_PROVINCES !== "undefined" ? IRAN_PROVINCES : [])], session: ["ثبت نشده", "ویزیت اولیه", "ویزیت پیگیری", ...(receptionCatalog.lists?.visits || [])],
      gender: receptionCatalog.genders, discount: receptionCatalog.discounts, department: receptionCatalog.departments.map(d => d.name),
      assistant: receptionCatalog.assistants.map(d => d.name), device: receptionCatalog.devices.map(d => d.name),
    };
    const out = {};
    const fieldNames = { reason: "علت مراجعه", doctor: "پزشک", province: "استان", referrer: "نام معرف", session: "مرحلهٔ مراجعه", gender: "جنسیت", discount: "تخفیفات و جشنواره", department: "بخش", assistant: "دستیار", device: "دستگاه" };
    for (const key of Object.keys(allowed)) if (profile[key] !== undefined && profile[key] !== "") { requireValue(profile[key], allowed[key], `«${fieldNames[key]}» معتبر نیست؛ از فهرست انتخاب کنید.`); out[key] = profile[key]; }
    if (profile.service !== undefined) {
      requireValue(profile.service, (receptionCatalog.services[profile.department] || []).map(s => s.name), "خدمت با بخش انتخاب‌شده سازگار نیست.");
      out.service = profile.service;
    }
    if (profile.services !== undefined) {
      const available = (receptionCatalog.services[profile.department] || []).map(s => s.name);
      if (!Array.isArray(profile.services) || profile.services.some(s => !available.includes(s))) throw new Error("خدمت‌های دیگر باید از فهرست همان بخش انتخاب شوند.");
      out.services = [...new Set([out.service, ...profile.services].filter(Boolean))];
    }
    for (const [key, max] of Object.entries(profileTextLimits)) if (profile[key] !== undefined) {
      if (typeof profile[key] !== "string" || profile[key].length > max) throw new Error(`متن «${({ city: "شهر", job: "شغل", region: "منطقه", tag: "برچسب", surgeryHistory: "سابقه جراحی", meds: "داروهای مصرفی", specialDisease: "بیماری خاص", surgeryGoal: "هدف جراحی" })[key] || key}» حداکثر ${max} نویسه است.`);
      out[key] = profile[key].trim();
    }
    for (const key of profileFlagNames) if (profile[key] !== undefined) {
      if (typeof profile[key] !== "boolean") throw new Error("وضعیت گزینه‌های بله/خیر معتبر نیست.");
      out[key] = profile[key];
    }
    if (profile.height !== undefined) out.height = cleanMeasure(profile.height, 50, 250, "قد");
    if (profile.weight !== undefined) out.weight = cleanMeasure(profile.weight, 10, 400, "وزن");
    if (profile.invoice !== undefined) out.invoice = computeInvoice(profile.invoice);
    return out;
  }
  function ensureEmr(c) {
    if (!c.medical) c.medical = Object.fromEntries([...medicalConditionNames, "داروهای مصرفی", "هدف مراجعه"].map(name => [name, ["داروهای مصرفی", "هدف مراجعه"].includes(name) ? "" : "ثبت نشده"]));
    if (!c.emr) c.emr = { "بیماری قلبی": "ثبت نشده", "سابقه بستری": "", "توضیح تغذیه": "", "شرح سابقه جراحی": "", "شرح بیماری خاص": "", "قد": "", "وزن": "", identity: {} };
    return c.emr;
  }
  // Reception only adds what the visit reports; an unchecked box never overwrites an earlier recorded condition.
  function mirrorProfile(c, p) {
    const emr = ensureEmr(c), medical = c.medical;
    const identityPerson=people.find(p=>p.id===c.personId);for(const key of ['nationalCode','birthDate','address'])if(identityPerson?.[key])emr.identity[key]=identityPerson[key];
    if (p.diabetes) medical["دیابت"] = "دارد";
    if (p.bloodFat) medical["چربی خون"] = "دارد";
    if (p.allergy) medical["حساسیت"] = "دارد";
    if (p.hasSurgery || p.surgeryHistory) medical["سابقه جراحی"] = "دارد";
    if (p.specialDisease) medical["بیماری خاص"] = "دارد";
    if (p.meds !== undefined) medical["داروهای مصرفی"] = p.meds;
    if (p.surgeryGoal !== undefined) medical["هدف مراجعه"] = p.surgeryGoal;
    if (p.heart) emr["بیماری قلبی"] = "دارد";
    if (p.surgeryHistory !== undefined) emr["شرح سابقه جراحی"] = p.surgeryHistory;
    if (p.specialDisease !== undefined) emr["شرح بیماری خاص"] = p.specialDisease;
    if (p.height) emr["قد"] = p.height;
    if (p.weight) emr["وزن"] = p.weight;
    for (const key of ["gender", "job", "city", "region", "tag", "referrer", "howFound", "province"]) if (p[key] !== undefined) emr.identity[key] = p[key];
    // تاریخ تولد و نشانی اگر قبلاً خالی بود، از پذیرش ثبت می‌شود (روی پرونده و خود شخص).
    const who = people.find(x => x.id === c.personId);
    if (p.birthDate) { emr.identity.birthDate ||= p.birthDate; if (who && !who.birthDate) who.birthDate = p.birthDate; }
    if (p.address) { emr.identity.address ||= p.address; if (who && !who.address) who.address = p.address; }
    if (p.nationalCode) { emr.identity.nationalCode = p.nationalCode; if (who) who.nationalCode = p.nationalCode; }
    if (p.meds !== undefined && c.medical) c.medical["داروهای مصرفی"] = p.meds;
  }
  function admit(appointmentId, visit, insurance, supplementary, profile = {}) {
    const a = appointment(appointmentId);
    if (a.status !== "arrived" || !a.caseId) throw new Error("ابتدا حضور مراجع را ثبت کنید.");
    // مرحلهٔ مراجعه از فهرست CRM (۱۸ گزینه) یا دو مقدار قدیمی.
    if (typeof visit !== "string" || !visit.trim() || visit.length > 60 || visit === "ثبت نشده") throw new Error("مرحلهٔ مراجعه معتبر نیست.");
    for (const value of [insurance, supplementary]) if (typeof value !== "string" || !value.trim() || value.length > 60) throw new Error("بیمه معتبر نیست.");
    if (state.receptions.some(r => r.appointmentId === appointmentId)) throw new Error("پذیرش این نوبت قبلاً ثبت شده است.");
    const clean = normalizeProfile(profile), { invoice, ...profileOnly } = clean;
    if (profile.birthDate) profileOnly.birthDate = validDay(profile.birthDate, "تاریخ تولد");
    // کد ملی در پذیرش ویرایش‌پذیر است (دور ۴): ۱۰ رقم، روی پرونده و خود شخص.
    if (profile.nationalCode !== undefined && String(profile.nationalCode).trim()) { const n = String(profile.nationalCode).trim().replace(/[۰-۹]/g, d => "۰۱۲۳۴۵۶۷۸۹".indexOf(d)); if (!/^\d{10}$/.test(n)) throw new Error("کد ملی باید ۱۰ رقم باشد."); profileOnly.nationalCode = n; }
    const r = { id: nextId("demo-reception"), appointmentId, caseId: a.caseId, visit, insurance, supplementary, profile: profileOnly, invoice: invoice || null, at: stamp() };
    state.receptions.push(r);
    const c = caseRecord(a.caseId);
    mirrorProfile(c, profileOnly);
    c.history.push({ at: r.at, text: `پذیرش ثبت شد: ${visit}` });
    if (c.service === "surgery") c.responsible = "قوتی";
    return r;
  }
  function editBeautyReception(receptionId, updates) {
    const r = state.receptions.find(x => x.id === receptionId);
    // اصلاح خدمت و پزشک بعد از ثبت پذیرش: زیبایی و جراحی (۱۴۰۵/۰۹/۲۱).
    if (!r || !["beauty", "surgery"].includes(appointment(r.appointmentId).service)) throw new Error("پذیرش زیبایی یا جراحی پیدا نشد.");
    const { department } = r.profile || {};
    const clean = normalizeProfile({ department, service: updates.service, services: updates.services, doctor: updates.doctor });
    const c = caseRecord(r.caseId);
    r.profile = { ...r.profile, ...clean };
    r.editedAt = stamp();
    c.history.push({ at: r.editedAt, text: `خدمت پذیرش اصلاح شد: ${clean.service || "—"}` });
    return r;
  }
  // Referral to another unit (support or beauty). One open referral per person and destination; the origin is kept.
  const referralTargets = { support: "پشتیبانی", beauty: "زیبایی" };
  function refer(personId, to, from, note = "", service = "") {
    requireValue(personId, people.map(p => p.id), "مراجع معتبر نیست.");
    requireValue(to, Object.keys(referralTargets), "مقصد ارجاع معتبر نیست.");
    if (typeof from !== "string" || !from.trim() || from.length > 60) throw new Error("مبدأ ارجاع معتبر نیست.");
    if (typeof note !== "string" || note.length > 300) throw new Error("توضیح ارجاع حداکثر ۳۰۰ نویسه است.");
    const open = state.referrals.find(r => r.personId === personId && r.to === to && r.status === "open");
    if (open) { open.history.push({ at: stamp(), text: `ارجاع دوباره از ${from}` }); return open; }
    const r = { id: nextId("demo-referral"), personId, to, from: from.trim(), note: note.trim(), service, status: "open", at: stamp(), history: [{ at: stamp(), text: `ارجاع از ${from} به ${referralTargets[to]}` }] };
    state.referrals.push(r);
    return r;
  }
  function closeReferral(id, result) {
    const r = state.referrals.find(r => r.id === id);
    if (!r) throw new Error("ارجاع پیدا نشد.");
    if (typeof result !== "string" || !result.trim() || result.length > 300) throw new Error("نتیجهٔ رسیدگی را بنویسید.");
    r.status = "done"; r.result = result.trim(); r.history.push({ at: stamp(), text: `رسیدگی شد: ${result.trim()}` });
    return r;
  }
  function saveEmr(caseId, data) {
    const c = caseRecord(caseId), emr = ensureEmr(c), next = {};
    if (data["بیماری قلبی"] !== undefined) { requireValue(data["بیماری قلبی"], ["ثبت نشده", "دارد", "ندارد"], "وضعیت بیماری قلبی معتبر نیست."); next["بیماری قلبی"] = data["بیماری قلبی"]; }
    for (const name of ["سابقه بستری", "توضیح تغذیه", "شرح سابقه جراحی", "شرح بیماری خاص"]) if (data[name] !== undefined) {
      if (typeof data[name] !== "string" || data[name].length > 300) throw new Error("یادداشت نمونه حداکثر ۳۰۰ نویسه است.");
      next[name] = data[name].trim();
    }
    if (data["قد"] !== undefined) next["قد"] = cleanMeasure(data["قد"], 50, 250, "قد");
    if (data["وزن"] !== undefined) next["وزن"] = cleanMeasure(data["وزن"], 10, 400, "وزن");
    Object.assign(emr, next);
    c.history.push({ at: stamp(), text: "بخش‌های پروندهٔ الکترونیک نمونه به‌روزرسانی شد" });
  }
  // One save for the whole electronic-record form: both parts validate or nothing changes.
  function saveRecord(caseId, medical, emr) {
    const c = caseRecord(caseId), backup = JSON.stringify({ medical: c.medical || null, emr: c.emr || null, history: c.history });
    try { saveMedical(caseId, medical); saveEmr(caseId, emr); }
    catch (error) { const old = JSON.parse(backup); c.medical = old.medical || undefined; c.emr = old.emr || undefined; c.history = old.history; throw error; }
  }
  const surgeryLocations = ["فرهیختگان", "عرفان نیایش", "هاشمی رفسنجانی", "فیاض بخش"];
  const surgeryTypes = ["اسلیو", "مینی بای‌پس", "اسلیوپلاس", "اسلیو/کیسه صفرا", "فتق", "کیسه صفرا"];
  // Doctors' sections of the record. Option lists are proposals until the CRM tabs for surgeon, heart and nutrition are seen.
  const doctorSections = {
    surgeon: { "نتیجه ویزیت جراح": ["ثبت نشده", "کاندید عمل", "نیاز به بررسی بیشتر", "کاندید عمل نیست"], "نوع عمل پیشنهادی": ["ثبت نشده", ...surgeryTypes], "یادداشت جراح": null },
    heart: { "نتیجه مشاوره قلب": ["ثبت نشده", "بلامانع", "نیاز به اکو یا تست", "منع عمل"], "یادداشت قلب": null },
    nutrition: { "رژیم قبل عمل": ["ثبت نشده", "شروع شد", "لازم نیست"], "یادداشت تغذیه": null },
  };
  function saveDoctorSection(caseId, section, data) {
    const c = caseRecord(caseId), spec = doctorSections[section];
    if (!spec) throw new Error("بخش پزشک معتبر نیست.");
    const clean = {};
    for (const [field, choices] of Object.entries(spec)) {
      const value = data[field] === undefined ? (choices ? "ثبت نشده" : "") : data[field];
      if (choices) requireValue(value, choices, `گزینهٔ «${field}» معتبر نیست.`);
      else if (typeof value !== "string" || value.length > 300) throw new Error(`«${field}» حداکثر ۳۰۰ نویسه است.`);
      clean[field] = typeof value === "string" ? value.trim() : value;
    }
    if (section === "heart" && data["بیماری قلبی"] !== undefined) saveEmr(caseId, { "بیماری قلبی": data["بیماری قلبی"] });
    if (section === "nutrition" && (data["قد"] !== undefined || data["وزن"] !== undefined)) saveEmr(caseId, { "قد": data["قد"], "وزن": data["وزن"] });
    c.doctor = { ...(c.doctor || {}), [section]: { ...clean, at: stamp() } };
    c.history.push({ at: stamp(), text: `بخش ${({ surgeon: "جراح", heart: "قلب", nutrition: "تغذیه" })[section]} پرونده تکمیل شد` });
    return c.doctor[section];
  }
  // Ghaouti's room, column for column like the Room tab; a dated operation also books the surgery plan.
  // علت خروج از مسیر (فهرست بسته، بند ۳ راهنمای دوئت): برای عدم حضور، لغو نوبت، کنسلی یا جابه‌جایی عمل و عدم تمایل.
  const exitReasons = ["قیمت", "ترس", "مسافت", "بیمه", "رقیب", "بی‌پاسخ", "زمان", "سایر"];
  const exitReasonOf = text => exitReasons.find(r => String(text || "").trim().startsWith(r)) || "";
  const roomChoices = { "وضعیت عمل": ["نیاز به پیگیری", "جابجایی نوبت عمل", "کنسل شده", "نیاز به نوبت مطب (برگشت به کال‌سنتر)"], "ارجاع جهت دریافت وام": ["خیر", "بله"], "نوع بیمه": ["ثبت نشده", "تأمین اجتماعی", "سلامت", "نیروهای مسلح", "آزاد", "سایر"],
    "بیمه پایه": ["ثبت نشده", "ندارد (آزاد)", "تأمین اجتماعی", "سلامت ایرانیان", "نیروهای مسلح", "بانک‌ها", "شهرداری", "کمیته امداد", "سایر"],
    "بیمه تکمیلی": ["ثبت نشده", "ندارد", "ایران", "آسیا", "البرز", "دانا", "دی", "پارسیان", "سامان", "ملت", "معلم", "کوثر", "رازی", "تعاون", "سینا", "تجارت نو", "میهن", "آرمان", "حافظ", "ما", "نوین", "سرمد", "پاسارگاد", "سایر"] };
  function registerRoomPatient(identity, recordedBy) {
    // بیمار موجود (مثلاً آمپولی که حالا عمل می‌خواهد): عمل در همان پرونده ثبت می‌شود، پروندهٔ تازه ساخته نمی‌شود.
    const p = identity.personId ? people.find(x => x.id === identity.personId) : registerPerson(identity);
    if (!p) throw Error("بیمار انتخاب‌شده پیدا نشد.");
    const existing = state.cases.find(c => c.personId === p.id && c.service === "surgery");
    if (existing?.roomDirect || (existing && state.receptions.some(r => r.caseId === existing.id))) return existing;
    const by = textValue(recordedBy || "", 80);
    const entry = { at: stamp(), by, text: "ورود مستقیم به هماهنگی جراحی" };
    const c = existing || {
      id: nextId("demo-case"), personId: p.id, service: "surgery", owner: "قوتی",
      responsible: "قوتی", source: "ورود مستقیم اتاق قوتی", leadId: null,
      consultation: {}, workflowTasks: { consult: [false, false], preop: [false, false] },
      stage: stages.surgery[0], appointmentIds: [], history: [], tasks: [],
    };
    c.roomDirect = { at: entry.at, by };
    c.history.push(entry);
    if (!existing) state.cases.push(c);
    if (!state.journeys.some(j => j.personId === p.id && j.service === "surgery")) {
      state.journeys.push({ id: nextId("demo-journey"), personId: p.id, service: "surgery", source: c.source,
        owner: c.owner, leadId: c.leadId, appointmentIds: c.appointmentIds.slice() });
    }
    return c;
  }
  function saveRoom(caseId, data) {
    const c = caseRecord(caseId);
    if (c.service !== "surgery") throw new Error("اتاق قوتی برای پروندهٔ جراحی است.");
    for (const [field, choices] of Object.entries(roomChoices)) if (data[field] !== undefined) requireValue(data[field], choices, `گزینهٔ «${field}» معتبر نیست.`);
    if (data["نوع عمل"]) requireValue(data["نوع عمل"], surgeryTypes, "نوع عمل معتبر نیست.");
    if (data["بیمارستان"]) requireValue(data["بیمارستان"], surgeryLocations, "بیمارستان معتبر نیست.");
    if (data["پشتیبان"]) requireValue(data["پشتیبان"], supportOwners, "پشتیبان معتبر نیست.");
    const price = String(data["قیمت"] ?? "").trim();
    if (price && (!/^\d+$/.test(price) || Number(price) > 1e12)) throw new Error("قیمت را به عدد (ریال) وارد کنید.");
    if (typeof (data["توضیحات"] ?? "") !== "string" || (data["توضیحات"] || "").length > 300) throw new Error("توضیحات حداکثر ۳۰۰ نویسه است.");
    const room = { ...(c.room || {}), ...Object.fromEntries(Object.entries(data).filter(([k]) => ["نوع بیمه", "بیمه پایه", "بیمه تکمیلی", "نوع عمل", "نوبت عمل", "بیمارستان", "قیمت", "توضیحات", "وضعیت عمل", "پشتیبان", "ارجاع جهت دریافت وام", "علت تغییر عمل"].includes(k)).map(([k, v]) => [k, typeof v === "string" ? v.trim() : v])), at: stamp() };
    if(room["نوبت عمل"] && (!/^\d{4}-\d{2}-\d{2}$/.test(room["نوبت عمل"]) || !Number.isFinite(new Date(`${room["نوبت عمل"]}T12:00:00Z`).getTime()) || new Date(`${room["نوبت عمل"]}T12:00:00Z`).toISOString().slice(0,10)!==room["نوبت عمل"]))throw new Error("تاریخ عمل معتبر نیست.");
    if(room["نوبت عمل"] && room["وضعیت عمل"]!=="کنسل شده" && state.surgeryScheduleEnabled && !state.surgeryDays.includes(room["نوبت عمل"]))throw new Error("تاریخ را از روزهای جراحی ماه انتخاب کنید.");
    const completed=state.surgeries.find(s=>s.caseId===caseId&&s.status==="completed");
    if(completed && (room["وضعیت عمل"]==="کنسل شده" || [["نوبت عمل","date"],["نوع عمل","type"],["بیمارستان","location"],["پشتیبان","supportOwner"]].some(([field,key])=>room[field] && room[field]!==completed[key])))throw new Error("تغییر برنامه یا پشتیبان عمل تأییدشده نیازمند فرایند اصلاح جداگانه است.");
    const open = state.surgeries.find(s => s.caseId === caseId && s.status === "planned");
    if (/کنسل شده|جابجایی نوبت عمل/.test(data["وضعیت عمل"] || "") && data["وضعیت عمل"] !== (c.room || {})["وضعیت عمل"] && !exitReasonOf(data["علت تغییر عمل"])) throw new Error("علت کنسلی یا جابه‌جایی عمل را از فهرست انتخاب کنید.");
    if (data["علت تغییر عمل"] !== undefined && data["علت تغییر عمل"] && !exitReasonOf(data["علت تغییر عمل"])) throw new Error("علت تغییر عمل معتبر نیست.");
    if (room["وضعیت عمل"] !== "کنسل شده" && room["نوبت عمل"] && room["نوع عمل"] && room["بیمارستان"] && room["پشتیبان"] && !completed) checkSurgeryConflict(c, open?.id);
    if (room["وضعیت عمل"] === "کنسل شده" && open) cancelSurgery(open.id, room["علت تغییر عمل"] || "");
    else if (room["نوبت عمل"] && room["نوع عمل"] && room["بیمارستان"] && room["پشتیبان"]) {
      if (open && (open.date !== room["نوبت عمل"] || open.type !== room["نوع عمل"] || open.location !== room["بیمارستان"] || open.supportOwner !== room["پشتیبان"])) { cancelSurgery(open.id); planSurgery(caseId, room["نوبت عمل"], room["بیمارستان"], room["نوع عمل"], room["پشتیبان"]); }
      else if (!open && !state.surgeries.some(s => s.caseId === caseId && s.status === "completed")) planSurgery(caseId, room["نوبت عمل"], room["بیمارستان"], room["نوع عمل"], room["پشتیبان"]);
      else if (open && data["پشتیبان"] === open.supportOwner) delete open.supportOwnerUnverified;
    }
    c.room = room;
    c.history.push({ at: stamp(), text: "اطلاعات اتاق قوتی ثبت شد" });
    return room;
  }
  function setSurgeryDay(date,enabled=true){
    if(typeof date!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(new Date(`${date}T12:00:00Z`).getTime())||new Date(`${date}T12:00:00Z`).toISOString().slice(0,10)!==date)throw new Error("روز جراحی معتبر نیست.");
    if(typeof enabled!=="boolean")throw new Error("وضعیت روز جراحی معتبر نیست.");
    if(!enabled&&state.surgeries.some(s=>s.date===date&&s.status!=="cancelled"))throw new Error("این روز پروندهٔ رزروشده دارد؛ ابتدا رزروها را تعیین تکلیف کنید.");
    state.surgeryScheduleEnabled=true;
    if(enabled&&!state.surgeryDays.includes(date))state.surgeryDays.push(date);
    if(!enabled)state.surgeryDays=state.surgeryDays.filter(d=>d!==date);
    state.surgeryDays.sort();return [...state.surgeryDays];
  }
  // کلیدهای هویت هر فرد (موبایل، کد ملی، نام) یک بار ساخته و تا عوض شدن همان فیلدها نگه داشته می‌شود؛
  // پیش‌تر برای هر عمل همهٔ افراد دوباره نرمال می‌شدند و با دادهٔ زیاد منو و صف عمل کند می‌شد.
  const identityMemo = new WeakMap();
  function identityKeys(p) {
    if (!p) return { phone: "", nid: "", name: "" };
    const raw = `${p.phone ?? ""}\u0001${p.nationalCode ?? ""}\u0001${p.name ?? ""}`, hit = identityMemo.get(p);
    if (hit && hit.raw === raw) return hit;
    const normalize = v => String(v || "").replace(/[۰-۹٠-٩]/g, d => String("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩".indexOf(d) % 10)).replace(/[^0-9]/g, "");
    const phone = normalize(p.phone).replace(/^98(?=9[0-9]{9}$)/, "0").replace(/^9(?=[0-9]{9}$)/, "09"), nid = normalize(p.nationalCode);
    const keys = { raw, phone, nid, name: String(p.name || "").replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/[\s‌]+/g, " ").trim(),
      validPhone: /^09[0-9]{9}$/.test(phone), validNid: /^\d{10}$/.test(nid) && !/^(\d)\1{9}$/.test(nid) };
    identityMemo.set(p, keys); return keys;
  }
  // نمایهٔ هویت برای یک دور محاسبه (صف عمل): نامزدها فقط افراد هم‌کد، هم‌شماره یا هم‌نام‌اند؛ داوری نهایی همان قاعدهٔ قبلی است.
  function identityIndex() {
    const by = { nid: new Map(), phone: new Map(), name: new Map() }, put = (m, k, p) => { if (!k) return; const a = m.get(k); if (a) a.push(p); else m.set(k, [p]); };
    for (const p of people) { const o = identityKeys(p); if (o.validNid) put(by.nid, o.nid, p); if (o.validPhone) put(by.phone, o.phone, p); put(by.name, o.name, p); }
    return { byId: new Map(people.map(p => [p.id, p])), candidates: me => new Set([...(me.validNid && by.nid.get(me.nid) || []), ...(me.validPhone && by.phone.get(me.phone) || []), ...(by.name.get(me.name) || [])]) };
  }
  function conflictingSurgery(c, excludeId, includeUnverified = false, idx = null) {
    const patient = idx ? idx.byId.get(c.personId) : people.find(p => p.id === c.personId), me = identityKeys(patient);
    const identity = new Set([c.personId]);
    for (const p of idx ? idx.candidates(me) : people) {
      const o = identityKeys(p);
      const haveNationalIds = me.validNid && o.validNid;
      const havePhones = me.validPhone && o.validPhone;
      const sameIdentity = haveNationalIds ? me.nid === o.nid : havePhones && me.phone === o.phone;
      const unresolved = includeUnverified && me.name.length >= 6 && me.name === o.name && !haveNationalIds && !havePhones;
      if (sameIdentity || unresolved) identity.add(p.id);
    }
    const cases = new Set(state.cases.filter(x => x.service === "surgery" && identity.has(x.personId)).map(x => x.id));
    return state.surgeries.find(s => s.id !== excludeId && cases.has(s.caseId) && ["planned", "completed"].includes(s.status));
  }

  function checkSurgeryConflict(c, excludeId) {
    const existing = conflictingSurgery(c, excludeId);
    if (!existing) {
      if (conflictingSurgery(c, excludeId, true)) throw new Error("برای پروندهٔ هم‌نام عمل فعال یا انجام‌شده وجود دارد. قبل از ثبت، شمارهٔ همراه یا کد ملی پرونده‌ها را تطبیق دهید.");
      return;
    }
    if (existing.status === "completed") throw new Error("برای این بیمار عمل انجام‌شده ثبت شده است. رزرو دوباره را پس از بررسی پرونده با مسئول جراحی ثبت کنید.");
    throw new Error("این بیمار در همین پرونده یا پروندهٔ هم‌هویت رزرو باز دارد؛ همان رزرو را بررسی کنید.");
  }
  function planSurgery(caseId, date, location, type, supportOwner = supportOwners[0]) {
    const c = caseRecord(caseId);
    if (c.service !== "surgery") throw new Error("این پرونده مربوط به جراحی نیست.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(new Date(`${date}T12:00:00Z`).getTime()) || new Date(`${date}T12:00:00Z`).toISOString().slice(0, 10) !== date) throw new Error("تاریخ عمل معتبر نیست.");
    if(state.surgeryScheduleEnabled&&!state.surgeryDays.includes(date))throw new Error("این تاریخ در روزهای جراحی تعریف نشده است.");
    requireValue(location, surgeryLocations, "محل عمل معتبر نیست.");
    requireValue(type, surgeryTypes, "نوع عمل معتبر نیست.");
    requireValue(supportOwner, supportOwners, "پشتیبان معتبر نیست.");
    checkSurgeryConflict(c);
    const s = { id: nextId("demo-surgery"), caseId, date, location, type, supportOwner, status: "planned", at: stamp() };
    state.surgeries.push(s);
    if(c.workflowTasks.consult.every(Boolean))c.responsible="اتاق عمل";
    c.history.push({ at: s.at, text: `برنامهٔ عمل ثبت شد: ${date}، ${location}؛ انجام عمل تأیید نشده` });
    return s;
  }
  function cancelSurgery(id, reason = "") {
    const s = state.surgeries.find(s => s.id === id);
    if (!s) throw new Error("برنامهٔ عمل پیدا نشد.");
    if (s.status === "completed") throw new Error("عمل انجام‌شده با لغو برنامه اصلاح نمی‌شود.");
    if (s.status === "cancelled") return;
    s.status = "cancelled"; if (exitReasonOf(reason)) { s.exitReason = exitReasonOf(reason); s.cancelReason = String(reason).trim().slice(0, 200); }
    caseRecord(s.caseId).history.push({ at: stamp(), text: `برنامهٔ عمل لغو شد؛ وضعیت پرونده تغییر نکرد${s.cancelReason ? `؛ علت: ${s.cancelReason}` : ""}` });
  }
  // نقص‌های یک عمل: مالی (برای مالی)، پذیرش و مدارک قبل عمل (برای فروش). با تکمیل، خودبه‌خود برداشته می‌شوند.
  function surgeryGaps(s, admitted) {
    const c = state.cases.find(x => x.id === s?.caseId); if (!c || s.status === "cancelled") return [];
    const out = [];
    if (state.financeWorkflow && !s.finance) out.push({ kind: "finance", unit: "finance", text: "مالی عمل ثبت نشده" });
    if (state.financeWorkflow && !readyForSurgeryPath(c, admitted)) out.push({ kind: "reception", unit: "sales", text: "پذیرش ثبت نشده" });
    if (/اسلیو|بای/.test(s.type || "")) { const n = mizitoChecklistLabels.filter((_, i) => !c.mizitoChecklist?.[i]).length; if (n) out.push({ kind: "docs", unit: "sales", n, text: `مدارک قبل عمل ناقص (${n.toLocaleString("fa-IR")} مورد)` }); }
    return out;
  }
  function readyForSurgeryPath(c, admitted) {
    return !!(c.roomDirect || c.room || (admitted ? admitted.has(c.id) : state.receptions.some(r => r.caseId === c.id)) || state.appointments.some(a => a.personId === c.personId && a.status === "arrived"));
  }
  function completeSurgery(id, actualDate) {
    const s = state.surgeries.find(s => s.id === id);
    if (!s || s.status === "cancelled") throw new Error("برنامهٔ عمل معتبر نیست.");
    if (s.status === "completed") {
      if (s.actualDate !== actualDate) throw new Error("تاریخ عمل تأییدشده با تأیید دوباره تغییر نمی‌کند.");
      return s;
    }
    if(s.supportOwnerUnverified)throw new Error("ابتدا پشتیبان واقعی این پرونده را در اتاق قوتی انتخاب کنید.");
    const beforeCase = caseRecord(s.caseId);
    checkSurgeryConflict(beforeCase, s.id);
    // تصمیم مدیر ۱۴۰۵/۰۹/۲۸: عملی که دکتر انجام داده و کادر و تجهیزاتش ثبت شده، با نقص مالی/پذیرش/مدارک هم تأیید می‌شود؛ نقص به‌صورت هشدار در پرونده می‌ماند.
    if(!s.doctorRecord)throw new Error(state.financeWorkflow?"ابتدا مرحلهٔ دکتر، کادر اتاق عمل و تجهیزات مصرفی را تکمیل کنید.":(!readyForSurgeryPath(beforeCase)||!beforeCase.workflowTasks.consult.every(Boolean)||!beforeCase.workflowTasks.preop.every(Boolean))?"ابتدا پذیرش و کارهای اتاق قوتی و قبل عمل را تکمیل کنید.":"ابتدا مرحلهٔ دکتر، کادر اتاق عمل و تجهیزات مصرفی را تکمیل کنید.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(actualDate) || !Number.isFinite(new Date(`${actualDate}T12:00:00Z`).getTime()) || new Date(`${actualDate}T12:00:00Z`).toISOString().slice(0, 10) !== actualDate) throw new Error("تاریخ واقعی انجام عمل معتبر نیست.");
    const todayParts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(clock());
    const todayDate = ["year", "month", "day"].map(k => todayParts.find(p => p.type === k).value).join("-");
    if (actualDate > todayDate) throw new Error("انجام عمل در تاریخ آینده قابل تأیید نیست؛ آن را فقط برنامه‌ریزی کنید.");
    const c = caseRecord(s.caseId);
    const firstVisit = state.appointments.find(a => a.id === c.appointmentIds[0]);
    if (firstVisit && actualDate < firstVisit.date) throw new Error("تاریخ عمل نباید قبل از اولین حضور این پرونده باشد.");
    s.status = "completed"; s.actualDate = actualDate;s.importedHistorical=false;
    c.stage = "عمل شده"; c.responsible = s.supportOwner;
    const periods=[["تماس ۷۲ ساعته","hours",72],["ویزیت دو هفته","weeks",2],["ویزیت یک‌ونیم ماه","months",1.5],["ویزیت سه ماه","months",3],["هپی‌کال چهار ماه","months",4],["ویزیت شش ماه","months",6],["ویزیت نه ماه","months",9],["ویزیت یک‌سال","months",12]];
    for(const [label,unit,value] of periods){
      const dueDate=unit==="months"?addCalendarMonths(actualDate,value):new Date(new Date(`${actualDate}T12:00:00Z`).getTime()+(unit==="hours"?value*3600000:value*7*86400000)).toISOString().slice(0,10);
      const days=Math.round((new Date(dueDate)-new Date(actualDate))/86400000);
      if(state.followups.some(f=>f.caseId===c.id&&f.label===label))continue; // مرحلهٔ واردشده از منبع دوباره ساخته نشود
      state.followups.push({id:nextId("demo-followup"),caseId:c.id,surgeryId:s.id,owner:s.supportOwner,label,days,periodUnit:unit,periodValue:value,dueDate,status:"open"});
    }
    c.history.push({ at: stamp(), text: `انجام عمل در ${actualDate} تأیید شد؛ پرونده و ۸ پیگیری نمایشی به ${s.supportOwner} تحویل شد` });
    const gaps=surgeryGaps(s);if(gaps.length){s.gapsAtCompletion=gaps.map(g=>g.text);c.history.push({at:stamp(),text:`عمل با نقص تأیید شد: ${s.gapsAtCompletion.join("، ")}`});}
    return s;
  }
  function logSupport(followupId, data) {
    const f = state.followups.find(f => f.id === followupId);
    if (!f) throw new Error("پیگیری پیدا نشد.");
    requireValue(data.callType, ["ورودی", "خروجی", "هپی‌کال"], "نوع تماس معتبر نیست.");
    requireValue(data.category, supportCategories, "موضوع تماس معتبر نیست.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data.date) || !Number.isFinite(new Date(`${data.date}T12:00:00Z`).getTime()) || new Date(`${data.date}T12:00:00Z`).toISOString().slice(0, 10) !== data.date) throw new Error("تاریخ تماس معتبر نیست.");
    const s = state.surgeries.find(s => s.id === f.surgeryId);
    if (data.date < s.actualDate) throw new Error("تماس پس از عمل نمی‌تواند قبل از عمل باشد.");
    for (const k of ["note", "nextAction", "referral", "referralResult"]) if (typeof data[k] !== "string" || data[k].length > 300) throw new Error("متن نمونه حداکثر ۳۰۰ نویسه است.");
    if (data.callType !== "هپی‌کال" && (data.referral.trim() || data.referralResult.trim())) throw new Error("فیلد ارجاع این فرم مطابق شیت برای هپی‌کال است.");
    const row = { id: nextId("demo-support-log"), followupId, caseId: f.caseId, surgeryId: f.surgeryId, owner: f.owner, date: data.date, callType: data.callType, category: data.category, note: data.note.trim(), nextAction: data.nextAction.trim(), referral: data.referral.trim(), referralResult: data.referralResult.trim(), daysAfter: Math.round((new Date(`${data.date}T12:00:00Z`) - new Date(`${s.actualDate}T12:00:00Z`)) / 86400000) };
    state.supportLogs.push(row);
    if (data.complete === true) {
      const earlier = state.followups.some(other => other.surgeryId === f.surgeryId && other.days < f.days && other.status !== "done");
      if (earlier) { state.supportLogs.pop(); throw new Error("برای عبور مرحله‌ای، ابتدا پیگیری قبلی را تکمیل کنید."); }
      f.status = "done";
    }
    caseRecord(f.caseId).history.push({ at: stamp(), text: `تماس پشتیبانی: ${f.label}؛ ${data.category}؛ ${f.owner}` });
    return row;
  }
  const legacyVisitBoardColumns=Object.freeze({
    melika:Object.freeze(["برای انجام","انجام شده","1/5 ماهه (خانم خوش سرور)","3 ماهه (خانم خوش سرور)","۶ ماهه فروردین تا خرداد (خانم خوش سرور)","9 ماهه (خانم خوش سرور)","۶ ماهه نیاز به ویزیت","۶ ماهه تیر تا شهريور (خانم خوش سرور)","تماس چهارماهه هپی کال"]),
    ima:Object.freeze(["برای انجام","دو‌ هفته(خانم ذاکری)","1/5 ماهه","3 ماهه","تماس چهار ماهه","6 ماهه","یکسال و یکسال به بالا"])
  });
  const visitBoardColumns={get melika(){return state.supportBoardTemplates?.melika?.columns?.map(c=>c.name)||legacyVisitBoardColumns.melika;},get ima(){return state.supportBoardTemplates?.ima?.columns?.map(c=>c.name)||legacyVisitBoardColumns.ima;}};
  function visitStageIndex(template,next){
    const names=visitBoardColumns[template];let match;
    if(next.periodUnit==='weeks')match=name=>/هفته/.test(name);
    else if(next.periodValue===1.5)match=name=>/1[/.]5|۱[/.]۵/.test(name);
    else if(next.periodValue===3)match=name=>/^(3|۳)/.test(name);
    else if(next.periodValue===4)match=name=>/چهار|چهارماهه|4|۴/.test(name);
    else if(next.periodValue===6){const specific=names.findIndex(name=>/نیاز به ویزیت/.test(name));if(specific>=0)return specific;match=name=>/^(6|۶)/.test(name);}
    else if(next.periodValue===9)match=name=>/^(9|۹)/.test(name);
    else if(next.periodValue===12)match=name=>/یکسال|یک سال|12|۱۲/.test(name);
    const index=match?names.findIndex(match):-1;return index<0?0:index;
  }
  function visitCards(template,owner="all"){
    requireValue(template,Object.keys(visitBoardColumns),"الگوی بورد معتبر نیست.");
    if(owner!=="all")requireValue(owner,supportOwners,"پشتیبان معتبر نیست.");
    return state.cases.flatMap(c=>{
      const surgery=state.surgeries.filter(s=>s.caseId===c.id&&s.status==="completed").at(-1),logs=state.supportLogs.filter(l=>l.caseId===c.id).sort((a,b)=>b.date.localeCompare(a.date)),sourceCards=(state.supportBoardRecords||[]).filter(r=>r.caseId===c.id&&r.template===template);
      if(!surgery&&!logs.length&&!sourceCards.length)return [];
      const meta=state.supportAssignments?.[template+':'+c.id];if(!surgery&&!sourceCards.length&&!meta&&!state.visitPlacements?.[template+':'+c.id]&&Object.keys({...state.supportAssignments,...state.visitPlacements}).some(k=>k.endsWith(':'+c.id)))return [];const knownOwners=[...new Set(logs.map(l=>l.owner))],who=meta?.owner||surgery?.supportOwner||(sourceCards.length===1?sourceCards[0].owner:'')||(knownOwners.length===1?knownOwners[0]:'تعیین نشده');
      if(owner!=="all"&&who!==owner&&!(who==='تعیین نشده'&&knownOwners.includes(owner)))return [];
      const visits=surgery?state.followups.filter(f=>f.surgeryId===surgery.id&&f.periodUnit!=="hours"):[],next=visits.find(f=>f.status!=="done"),stored=state.visitPlacements[`${template}:${c.id}`];let column=-1;
      if(visits.length&&!next)column=template==="melika"?1:6;
      else if(next)column=visitStageIndex(template,next);
      if(sourceCards.length===1&&Number.isInteger(sourceCards[0].column))column=sourceCards[0].column;
      if(stored&&stored.followupId===(next?.id || null))column=stored.column;
      return [{caseId:c.id,personId:c.personId,owner:who,surgeryId:surgery?.id||null,column,nextFollowupId:next?.id||null,label:next?.label||(visits.length?'ویزیت‌های ثبت‌شده تکمیل شده‌اند':meta?.label||'مرحلهٔ ویزیت تعیین نشده'),dueDate:(meta?.followupId===(next?.id||null)?meta?.dueDate:null)||next?.dueDate||sourceCards[0]?.dueDate||null,done:visits.length>0&&!next,sourceOnly:!surgery,needsReview:column<0,lastContact:logs[0]?.date||null,contactCount:logs.length,lastNote:logs[0]?.note||'',sourceCards}];
    });
  }
  function setSupportAssignment(caseId,template,data){
    const c=caseRecord(caseId);requireValue(template,Object.keys(visitBoardColumns),'الگوی بورد معتبر نیست.');requireValue(data.owner,supportOwners,'پشتیبان را انتخاب کنید.');
    if(!Number.isInteger(data.column)||!visitBoardColumns[template][data.column])throw Error('مرحله را انتخاب کنید.');
    const dueDate=data.dueDate?validDay(data.dueDate,'موعد ویزیت'):null,note=textValue(data.note||'');
    const surgery=state.surgeries.find(s=>s.caseId===caseId&&s.status==='completed');if(surgery&&surgery.supportOwner!==data.owner)throw Error('پشتیبان عمل تأییدشده همان فرد تعیین‌شده در قوتی است.');
    const card=visitCards(template).find(c=>c.caseId===caseId);
    setVisitColumn(caseId,template,data.column);state.supportAssignments ||= {};state.supportAssignments[template+':'+caseId]={owner:data.owner,dueDate,note,followupId:card?.nextFollowupId||null,label:visitBoardColumns[template][data.column],at:stamp()};
    c.history.push({at:stamp(),text:'مسئول و موعد پیگیری ثبت شد؛ '+data.owner});return state.supportAssignments[template+':'+caseId];
  }
  function setVisitColumn(caseId,template,column){
    const card=visitCards(template).find(c=>c.caseId===caseId);if(!card)throw new Error("پروندهٔ پشتیبانی برای این بورد پیدا نشد.");
    if(!Number.isInteger(column)||!visitBoardColumns[template][column])throw new Error("ستون بورد معتبر نیست.");
    state.visitPlacements[`${template}:${caseId}`]={column,followupId:card.nextFollowupId};caseRecord(caseId).history.push({at:stamp(),text:`ستون پیگیری ویزیت: ${visitBoardColumns[template][column]}`});
  }
  function logDailyContact(caseId,data){
    const c=caseRecord(caseId),s=state.surgeries.filter(s=>s.caseId===caseId&&s.status==="completed").at(-1),f=s&&state.followups.find(f=>f.surgeryId===s.id);
    requireValue(data.owner,supportOwners,"نام پشتیبان را انتخاب کنید.");
    if(f){const row=logSupport(f.id,{...data,complete:false});row.kind="daily";row.owner=data.owner;row.followupId=null;c.history.at(-1).text=`تماس روزانه پشتیبانی: ${data.category}؛ ${data.owner}`;return row;}
    requireValue(data.owner,supportOwners,"نام پشتیبان را انتخاب کنید.");requireValue(data.callType,["ورودی","خروجی","هپی‌کال"],"نوع تماس معتبر نیست.");requireValue(data.category,supportCategories,"موضوع تماس معتبر نیست.");
    if(typeof data.date!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(data.date)||!Number.isFinite(new Date(`${data.date}T12:00:00Z`).getTime())||new Date(`${data.date}T12:00:00Z`).toISOString().slice(0,10)!==data.date)throw new Error("تاریخ تماس معتبر نیست.");
    for(const key of ["note","nextAction","referral","referralResult"])if(typeof data[key]!=="string"||data[key].length>300)throw new Error("شرح تماس حداکثر ۳۰۰ نویسه است.");
    if(data.callType!=="هپی‌کال"&&(data.referral.trim()||data.referralResult.trim()))throw new Error("ارجاع این فرم مخصوص هپی‌کال است.");
    const row={id:nextId("demo-support-log"),kind:"daily",followupId:null,caseId,surgeryId:null,owner:data.owner,date:data.date,callType:data.callType,category:data.category,note:data.note.trim(),nextAction:data.nextAction.trim(),referral:data.referral.trim(),referralResult:data.referralResult.trim(),daysAfter:null};state.supportLogs.push(row);c.history.push({at:stamp(),text:`تماس روزانه پشتیبانی: ${data.category}؛ ${data.owner}`});return row;
  }
  // دو راه یافتن دادهٔ یک مسیر: «دقیق» با جست‌وجوی خطی (برای ثبت‌ها و اعتبارسنجی) و «نمایه‌ای» برای نمایش فهرست‌های بزرگ.
  // ساخت مرحله‌ها یکی است (timelineOf)؛ نمایه با تغییر تعداد رکوردها یا پس از ۳۰۰ میلی‌ثانیه دوباره ساخته می‌شود.
  const exactLookup = {
    journey: id => state.journeys.find(j => j.id === id),
    appointments: j => state.appointments.filter(a => j.appointmentIds.includes(a.id)),
    caseOf: j => state.cases.find(c => c.personId === j.personId && c.service === j.service),
    reception: c => state.receptions.find(r => r.caseId === c.id),
    surgery: c => state.surgeries.filter(s => s.caseId === c.id && s.status !== "cancelled").at(-1),
    followups: s => state.followups.filter(f => f.surgeryId === s.id),
    beautyRef: j => state.referrals.some(r => r.personId === j.personId && r.to === "beauty"),
  };
  let tlIndex = null;
  function indexedLookup() {
    const sig = [state.journeys, state.appointments, state.cases, state.receptions, state.surgeries, state.followups, state.referrals].map(a => a.length).join(":"), now = Date.now();
    if (tlIndex && tlIndex.sig === sig && tlIndex.state === state && now - tlIndex.at < 300) return tlIndex.lookup;
    const first = (list, key) => { const m = new Map(); for (const x of list) { const k = key(x); if (!m.has(k)) m.set(k, x); } return m; };
    const group = (list, key) => { const m = new Map(); for (const x of list) { const k = key(x), a = m.get(k); if (a) a.push(x); else m.set(k, [x]); } return m; };
    const journeys = first(state.journeys, j => j.id), appts = first(state.appointments, a => a.id), cases = first(state.cases, c => `${c.personId}\u0001${c.service}`);
    const receptions = first(state.receptions, r => r.caseId), surgeries = group(state.surgeries, s => s.caseId), followups = group(state.followups, f => f.surgeryId);
    const beauty = new Set(state.referrals.filter(r => r.to === "beauty").map(r => r.personId));
    const lookup = {
      journey: id => journeys.get(id),
      appointments: j => (j.appointmentIds || []).map(id => appts.get(id)).filter(Boolean),
      caseOf: j => cases.get(`${j.personId}\u0001${j.service}`),
      reception: c => receptions.get(c.id),
      surgery: c => (surgeries.get(c.id) || []).filter(s => s.status !== "cancelled").at(-1),
      followups: s => followups.get(s.id) || [],
      beautyRef: j => beauty.has(j.personId),
    };
    tlIndex = { sig, state, at: now, lookup };
    return lookup;
  }
  function timeline(journeyId) { return timelineOf(journeyId, exactLookup); }
  function timelineFast(journeyId) { return timelineOf(journeyId, indexedLookup()); }
  function timelineOf(journeyId, L) {
    const j = L.journey(journeyId);
    if (!j) throw new Error("مسیر پیدا نشد.");
    const appointments = L.appointments(j);
    const c = L.caseOf(j);
    const reception = c && L.reception(c);
    const surgery = c && L.surgery(c);
    const followups = surgery ? L.followups(surgery) : [];
    const surgical=j.service==="surgery",beauty=j.service==="beauty" || L.beautyRef(j);
    const steps=[
      {key:"sales",label:"کال سنتر",tasks:[{label:"ثبت منبع و مسئول",done:!!j.source&&!!j.owner}]},
      {key:"booking",label:"نوبت دهی",tasks:[{label:"ثبت نوبت و ثبت‌کننده",done:!!(c?.roomDirect||c?.importedCoordinatorRecord||c?.importedOperationRecord)||appointments.some(a=>a.status!=="cancelled")}]},
      {key:"clinic",label:"پذیرش و پرونده‌ها",tasks:[{label:c?.importedCoordinatorRecord||c?.importedOperationRecord?"پروندهٔ قبلی از شیت وارد شده":"ثبت حضور",done:!!(c?.roomDirect||c?.importedCoordinatorRecord||c?.importedOperationRecord)||appointments.some(a=>a.status==="arrived")},{label:c?.importedCoordinatorRecord||c?.importedOperationRecord?"مرجع پروندهٔ قبلی حفظ شد؛ پذیرش CRM دریافت نشده":"تکمیل پذیرش و پرونده",done:!!reception||!!(c?.roomDirect||c?.importedCoordinatorRecord||c?.importedOperationRecord)}]},
      {key:"preop",label:state.financeWorkflow?"مالی":"مالی و قبل عمل",skipped:!surgical,tasks:state.financeWorkflow?[{label:"رزرو عمل",done:!!surgery},{label:"ثبت اطلاعات مالی عمل",done:!!surgery?.finance}]:[...workflowDefinitions.consult.map((label,index)=>({label,index,section:"consult",done:!!c?.workflowTasks.consult[index]})),{label:"ثبت برنامهٔ عمل، محل و پشتیبان",done:!!surgery},...workflowDefinitions.preop.map((label,index)=>({label,index,section:"preop",done:!!c?.workflowTasks.preop[index]}))]},
      {key:"doctor",label:"عمل",skipped:!surgical,tasks:[{label:"ثبت کادر و اقلام مصرفی",done:!!surgery?.doctorRecord},{label:"تأیید عمل با تاریخ واقعی",done:surgery?.status==="completed"}]},
      {key:"support",label:"پشتیبانی",skipped:!surgical,tasks:followups.map(f=>({label:f.label,done:f.status==="done",followupId:f.id}))},
      {key:"beauty",label:"زیبایی",skipped:!beauty,tasks:[{label:"تکمیل خدمت زیبایی",done:c?.stage==="بسته شده"}]},
    ];
    if(j.service==="ampoule")steps[5]={key:"support",label:"پشتیبانی",tasks:[{label:"ادامهٔ اختصاصی آمپول هنوز تکمیل نشده",done:false}]};
    steps.forEach(step=>{step.done=step.skipped || (step.tasks.length>0&&step.tasks.every(t=>t.done));});
    const current = steps.findIndex(s=>!s.done);
    return { journey:j, caseId:c?.id || null, surgeryId:surgery?.id || null, steps, current:current<0 ? steps.length : current };
  }
  function saveMedical(caseId, data) {
    const c=caseRecord(caseId), conditions=["دیابت","چربی خون","حساسیت","سابقه جراحی","بیماری خاص"];
    for(const name of conditions) requireValue(data[name],["ثبت نشده","دارد","ندارد"],"وضعیت سابقه معتبر نیست.");
    for(const name of ["داروهای مصرفی","هدف مراجعه"]) if(typeof data[name]!=="string" || data[name].length>300) throw new Error("یادداشت نمونه حداکثر ۳۰۰ نویسه است.");
    c.medical=Object.fromEntries([...conditions,"داروهای مصرفی","هدف مراجعه"].map(name=>[name,data[name]]));
    c.history.push({at:stamp(),text:"بخش سوابق و هدف مراجعهٔ پروندهٔ نمایشی تکمیل شد"});
  }
  const doctorCatalog={source:"مصرف اقلام جراحی · سرستون ردیف ۳ و فهرست اعضای ستون L",members:["دکتر حکمت","مرتضی رحمانی","محسن مقتدایی","محمد فاتح زاده","وهب نوروزی","مهدی کاظمی","فائزه رمضانی","سهیلا فردوسی","مهتاب عسگری"],items:["کارتریج آبی","کارتریج طلایی","لیگاشور","ترای"]};
  function recordDoctor(id,data) {
    const s=state.surgeries.find(s=>s.id===id && s.status==="planned");if(!s)throw new Error("برنامهٔ عمل باز پیدا نشد.");
    const c=caseRecord(s.caseId); checkSurgeryConflict(c, s.id);
    const j=state.journeys.find(j=>j.personId===c.personId && j.service===c.service),t=timeline(j.id);
    // با روال مالی، نقص پذیرش/مالی/مدارک جلوی ثبت کادر را نمی‌گیرد (هشدار در پرونده)؛ فقط مرحلهٔ بعد از عمل نباشد.
    const doctorAt=t.steps.findIndex(x=>x.key==="doctor");
    if(state.financeWorkflow?t.current>doctorAt:t.steps[t.current]?.key!=="doctor")throw new Error(state.financeWorkflow?"این عمل قبلاً تکمیل شده است.":"ابتدا مراحل قوتی و قبل عمل را تکمیل کنید.");
    if(!Array.isArray(data.members) || !Array.isArray(data.items))throw new Error("اعضا و اقلام را از فهرست انتخاب کنید.");

      if(!data.members.length || new Set(data.members).size!==data.members.length || data.members.some(m=>!doctorCatalog.members.includes(m)))throw new Error("اعضای حاضر در عمل را از فهرست انتخاب کنید.");
      if(new Set(data.items.map(i=>i.name)).size!==data.items.length || data.items.some(i=>!doctorCatalog.items.includes(i.name) || !Number.isInteger(i.quantity) || i.quantity<1 || i.quantity>100))throw new Error("تعداد هر قلم مصرفی باید عددی بین ۱ تا ۱۰۰ باشد.");
      if((!data.items.length && data.noEquipment!==true) || (data.items.length && data.noEquipment===true))throw new Error("اقلام مصرفی یا گزینهٔ مصرفی نداشت را مشخص کنید.");
      const record={members:[...data.members],items:data.items.map(i=>({...i})),noEquipment:data.noEquipment===true,team:data.members.join("، "),equipment:data.items.length?data.items.map(i=>`${i.name}: ${i.quantity}`).join("، "):"مصرفی نداشت",quantity:data.items.reduce((n,i)=>n+i.quantity,0)};
    s.doctorRecord={...record,at:stamp()};s.importedHistorical=false;c.responsible="پزشک";c.history.push({at:stamp(),text:"کادر و اقلام مصرفی ثبت شد"});
  }

  // کنترل اقلام عمل (مدیر، ۱۴۰۵/۰۹/۲۹): برای عملی که کادر و اقلامش اصلاً ثبت نشده، حتی اگر انجام‌شده باشد، از همان صفحه ثبت شود.
  // فقط وقتی هیچ ثبت قبلی نیست؛ اصلاح ثبتِ موجود از این راه نیست تا مصرف انبار دوبار کم نشود.
  function fillDoctorRecord(id,data){
    const s=state.surgeries.find(s=>s.id===id);if(!s||s.status==="cancelled")throw new Error("عمل پیدا نشد.");
    if(s.doctorRecord)throw new Error("کادر و اقلام این عمل قبلاً ثبت شده است.");
    if(s.status==="planned")return recordDoctor(id,data);
    if(!Array.isArray(data.members)||!Array.isArray(data.items)||!data.members.length||new Set(data.members).size!==data.members.length||data.members.some(m=>!doctorCatalog.members.includes(m)))throw new Error("اعضای حاضر در عمل را از فهرست انتخاب کنید.");
    if(new Set(data.items.map(i=>i.name)).size!==data.items.length||data.items.some(i=>!doctorCatalog.items.includes(i.name)||!Number.isInteger(i.quantity)||i.quantity<1||i.quantity>100))throw new Error("تعداد هر قلم مصرفی باید عددی بین ۱ تا ۱۰۰ باشد.");
    if((!data.items.length&&data.noEquipment!==true)||(data.items.length&&data.noEquipment===true))throw new Error("اقلام مصرفی یا گزینهٔ مصرفی نداشت را مشخص کنید.");
    const c=caseRecord(s.caseId);
    s.doctorRecord={members:[...data.members],items:data.items.map(i=>({...i})),noEquipment:data.noEquipment===true,team:data.members.join("، "),equipment:data.items.length?data.items.map(i=>`${i.name}: ${i.quantity}`).join("، "):"مصرفی نداشت",quantity:data.items.reduce((n,i)=>n+i.quantity,0),at:stamp(),late:true};
    /* عمل تاریخی تاریخی می‌ماند تا سند درآمد یا مصرف گذشته دوباره ساخته نشود */c.history.push({at:stamp(),text:"کادر و اقلام مصرفی بعد از عمل از «کنترل اقلام عمل» ثبت شد"});
    return s.doctorRecord;
  }
  function operationQueue(day,scope="due") {
    requireValue(scope,["due","day","all"],"نمای فهرست عمل معتبر نیست.");
    if(!/^\d{4}-\d{2}-\d{2}$/.test(day))throw new Error("روز فهرست عمل را انتخاب کنید.");
    const cases = new Map(state.cases.map(c => [c.id, c]));
    const admitted = new Set(state.receptions.map(r => r.caseId)), journeyOf = new Map(), idx = identityIndex();
    for (const j of state.journeys) { const k = `${j.personId}\u0001${j.service}`; if (!journeyOf.has(k)) journeyOf.set(k, j); }
    return state.surgeries.filter(s => s.status === "planned" && cases.has(s.caseId) &&
      (scope === "all" || (scope === "day" ? s.date === day : s.date <= day)))
      .sort((a, b) => a.date.localeCompare(b.date)).map(s => {
        const c = cases.get(s.caseId), j = journeyOf.get(`${c.personId}\u0001${c.service}`);
        const t = j && timelineFast(j.id), phase = t?.steps[t.current]?.key;
        // با روال مالی، نقص مالی/پذیرش/مدارک فقط هشدار است (warn) و جلوی ثبت عمل را نمی‌گیرد (تصمیم مدیر ۱۴۰۵/۰۹/۲۸).
        const gaps = j ? surgeryGaps(s, admitted) : [], warn = gaps.map(g => g.text).join("، ");
        const reason = !j ? "مسیر پرونده ناقص است" :
          conflictingSurgery(c, s.id, true, idx) ? "سابقهٔ عمل یا رزرو متعارض؛ پرونده را تطبیق دهید" :
          s.supportOwnerUnverified ? "پشتیبان را در اتاق قوتی تعیین کنید" :
          !state.financeWorkflow && phase !== "doctor" ? "مرحلهٔ قبلی هنوز باز است" : "";
        return { surgeryId:s.id, caseId:c.id, personId:c.personId, date:s.date, phase, ready:!reason, reason: reason || warn, warn, gaps };
      });

  }
  // چک‌لیست استاندارد پیش از عمل (تصمیم مدیر ۲۷ آبان ۱۴۰۵؛ برای همهٔ فروشنده‌ها یکسان).
  const mizitoChecklistLabels=["اندوسکوپی","سونوگرافی","آزمایش خون","اکو / قلب","بادی‌آنالیز","تغذیه","سلفی","تأییدیهٔ اندو"];
  function setMizitoTask(caseId,index,done){
    const c=caseRecord(caseId);if(c.service!=="surgery" || !Number.isInteger(index) || !mizitoChecklistLabels[index] || typeof done!=="boolean")throw new Error("مورد چک‌لیست معتبر نیست.");
    c.mizitoChecklist ||= mizitoChecklistLabels.map(()=>false);if(c.mizitoChecklist[index]===done)return;
    c.mizitoChecklist[index]=done;c.history.push({at:stamp(),text:`${done?"تکمیل":"بازگشایی"} چک‌لیست: ${mizitoChecklistLabels[index]}`});
  }
  function mizitoChecklist(caseId){
    const c=caseRecord(caseId);return [...mizitoChecklistLabels.map((label,index)=>({label,index,done:c.mizitoChecklist?.[index] || false})),...[14,45,90,180,270].map(days=>{const f=state.followups.find(f=>f.caseId===caseId && (days===14?f.periodUnit==="weeks":f.periodUnit==="months"&&f.periodValue===({45:1.5,90:3,180:6,270:9})[days]));return {label:({14:"ویزیت دو هفته",45:"ویزیت یک‌ونیم ماه",90:"ویزیت سه ماه",180:"ویزیت شش ماه",270:"ویزیت نه ماه"})[days],done:f?.status==="done",followupId:f?.id || null};})];
  }
  function setWorkflowTask(caseId, section, index, done) {
    const c = caseRecord(caseId);
    if (!workflowDefinitions[section] || !Number.isInteger(index) || !workflowDefinitions[section][index] || typeof done !== "boolean") throw new Error("کار مرحله معتبر نیست.");
    const j = state.journeys.find(j=>j.personId===c.personId && j.service===c.service);
    const path = timeline(j.id); const stepIndex = path.steps.findIndex(s=>s.key==="preop");
    if (stepIndex<0 || path.current<stepIndex) throw new Error("ابتدا وظایف مرحلهٔ قبلی را تکمیل کنید.");
    if (path.current>stepIndex && !done) throw new Error("بازگشایی مرحلهٔ عبورشده نیاز به اصلاح هماهنگ مراحل بعد دارد.");
    if(section==="preop" && (!c.workflowTasks.consult.every(Boolean) || !state.surgeries.some(s=>s.caseId===caseId&&s.status==="planned")))throw new Error("ابتدا اطلاعات و برنامهٔ عمل قوتی را تکمیل کنید.");
    if (c.workflowTasks[section][index]===done) return;
    c.workflowTasks[section][index]=done;
    if(section==="consult" && c.workflowTasks.consult.every(Boolean) && state.surgeries.some(s=>s.caseId===c.id && s.status==="planned"))c.responsible="اتاق عمل";
    if(section==="preop" && c.workflowTasks.preop.every(Boolean))c.responsible="پزشک";
    c.history.push({at:stamp(),text:`${done ? "تکمیل" : "بازگشایی"}: ${workflowDefinitions[section][index]}`});
  }
  // ادغام تکراری‌های واردشده: یک مرحله برای هر پرونده؛ برای هر نفر در یک روز یک نوبت (حاضرشده بر «عدم حضور» همان روز مقدم است).
  function dedupeImported() {
    let fu = 0, ap = 0; const seen = new Map();
    for (const f of [...state.followups].sort((a, b) => (b.status === "done") - (a.status === "done"))) { const k = f.caseId + "|" + f.label; if (seen.has(k)) { const keep = seen.get(k); for (const l of state.supportLogs) if (l.followupId === f.id) l.followupId = keep.id; state.followups.splice(state.followups.indexOf(f), 1); fu++; } else seen.set(k, f); }
    const groups = new Map(); for (const a of state.appointments) { if (!String(a.id).startsWith("aban") || a.status === "cancelled") continue; const k = a.personId + "|" + a.date; (groups.get(k) || groups.set(k, []).get(k)).push(a); }
    const rank = a => (a.status === "arrived" ? 4 : a.status === "booked" ? 2 : 1) + (a.time ? 0.5 : 0);
    for (const list of groups.values()) { if (list.length < 2) continue; list.sort((a, b) => rank(b) - rank(a)); const keep = list[0];
      for (const o of list.slice(1)) { const known = x => x.service && x.service !== "unknown"; if (keep.status === "arrived" && o.status === "arrived" && known(keep) && known(o) && keep.service !== o.service) continue;
        if (!keep.time && o.time) keep.time = o.time; if ((!keep.service || keep.service === "unknown") && known(o)) keep.service = o.service;
        for (const r of state.receptions) if (r.appointmentId === o.id) r.appointmentId = keep.id;
        for (const v of [...state.visitors]) if (v.appointmentId === o.id) { if (state.visitors.some(x => x.appointmentId === keep.id)) state.visitors.splice(state.visitors.indexOf(v), 1); else v.appointmentId = keep.id; }
        for (const j of state.journeys) if (j.appointmentIds?.includes(o.id)) { j.appointmentIds = j.appointmentIds.filter(x => x !== o.id); if (!j.appointmentIds.includes(keep.id)) j.appointmentIds.push(keep.id); } for (const c of state.cases) if (c.appointmentIds?.includes(o.id)) { c.appointmentIds = c.appointmentIds.filter(x => x !== o.id); if (!c.appointmentIds.includes(keep.id)) c.appointmentIds.push(keep.id); }
        state.appointments.splice(state.appointments.indexOf(o), 1); ap++; } }
    return { followups: fu, appointments: ap };
  }
  // ---------- هدف‌گذاری ماهانه (بند ۲ دوئت): هدف را فقط مدیر می‌دهد؛ خالی = «هدف ثبت نشده»؛ هیچ عدد پیش‌فرض ساخته نمی‌شود ----------
  const targetStatuses = ["پیشنهادی", "تأییدشده"];
  const targetMetrics = [
    ["کلینیک", "تعداد عمل چاقی", "عمل"], ["کلینیک", "تعداد عمل درمانی", "عمل"], ["کلینیک", "جمع عمل", "عمل"], ["کلینیک", "هدف کنترلی عمل چاقی", "عمل"], ["کلینیک", "درآمد کل", "ریال"], ["کلینیک", "سود خالص", "ریال"], ["کلینیک", "بودجهٔ تبلیغات", "ریال"],
    ["کال‌سنتر", "تعداد لید", "لید"], ["کال‌سنتر", "نوبت مطب", "نوبت"], ["کال‌سنتر", "تعداد حضور در مطب", "نفر"], ["کال‌سنتر", "نرخ نوبت به لید", "درصد"], ["کال‌سنتر", "نرخ حضور", "درصد"], ["کال‌سنتر", "درصد تماس دارای نتیجه", "درصد"],
    ["اتاق قوتی", "تعداد مراجعه", "نفر"], ["اتاق قوتی", "تعیین وقت عمل", "نفر"],
    ["پشتیبانی", "درصد تماس‌های به‌موقع", "درصد"], ["پشتیبانی", "امتیاز رضایت", "امتیاز"],
    ["زیبایی", "درآمد", "ریال"], ["زیبایی", "تعداد خدمت‌گیرنده", "نفر"], ["زیبایی", "نرخ بازگشت", "درصد"],
    ["آمپول", "تعداد دوز", "دوز"], ["آمپول", "درآمد", "ریال"], ["آمپول", "تعداد خدمت‌گیرنده", "نفر"], ["آمپول", "نرخ بازگشت", "درصد"],
  ].map(([unit, metric, measure]) => ({ unit, metric, measure }));
  const targetUnits = () => [...new Set(allTargetMetrics().map(m => m.unit))];
  const allTargetMetrics = () => [...targetMetrics, ...(state.targetMetrics || [])];
  const targetId = (month, unit, metric) => `${month}|${unit}|${metric}`;
  const validMonth = m => /^1[34]\d\d\/(0[1-9]|1[0-2])$/.test(String(m || ""));
  function targetFor(month, unit, metric) { return (state.targets || []).find(t => t.id === targetId(month, unit, metric)) || null; }
  function setTarget(month, unit, metric, { value, status = "پیشنهادی", note = "" } = {}, by = "") {
    if (!validMonth(month)) throw new Error("ماه معتبر نیست (مثل ۱۴۰۵/۰۹).");
    const m = allTargetMetrics().find(x => x.unit === unit && x.metric === metric); if (!m) throw new Error("شاخص در فهرست نیست.");
    if (!String(by).trim()) throw new Error("ثبت‌کننده مشخص نیست.");
    requireValue(status, targetStatuses, "وضعیت هدف معتبر نیست.");
    if (typeof note !== "string" || note.length > 200) throw new Error("یادداشت حداکثر ۲۰۰ نویسه است.");
    const raw = String(value ?? "").trim(), list = (state.targets ||= []), old = targetFor(month, unit, metric);
    if (raw === "") { if (old) { list.splice(list.indexOf(old), 1); (state.targetHistory ||= []).push({ id: nextId("target-change"), target: old.id, before: old.value, after: null, by, at: stamp() }); } return null; }
    const n = Number(raw); if (!Number.isFinite(n) || n < 0) throw new Error("هدف باید عدد نامنفی باشد.");
    if (m.measure === "درصد" && n > 100) throw new Error("درصد حداکثر ۱۰۰ است.");
    if (["عمل", "لید", "نوبت", "نفر", "دوز"].includes(m.measure) && !Number.isInteger(n)) throw new Error("این هدف عدد صحیح است.");
    const t = old || { id: targetId(month, unit, metric), month, unit, metric, measure: m.measure };
    const before = old ? { value: old.value, status: old.status } : null;
    Object.assign(t, { value: n, status, note: note.trim(), by: String(by).trim(), at: stamp() }); if (!old) list.push(t);
    if (!before || before.value !== n || before.status !== status) (state.targetHistory ||= []).push({ id: nextId("target-change"), target: t.id, before: before?.value ?? null, after: n, beforeStatus: before?.status || "ثبت نشده", afterStatus: status, by: t.by, at: t.at });
    return t;
  }
  function approveTarget(month, unit, metric, by) { const t = targetFor(month, unit, metric); if (!t) throw new Error("هدفی برای تأیید نیست."); return setTarget(month, unit, metric, { value: t.value, status: "تأییدشده", note: t.note }, by); }
  function addTargetMetric(unit, metric, measure, by) {
    const u = String(unit || "").trim(), name = String(metric || "").trim().replace(/^هدف\s+/, "");
    if (!u || !name || name.length > 60) throw new Error("بخش و نام شاخص را درست بنویسید.");
    requireValue(measure, ["عمل", "لید", "نوبت", "نفر", "دوز", "درصد", "ریال", "امتیاز"], "واحد شاخص معتبر نیست.");
    if (!String(by).trim()) throw new Error("ثبت‌کننده مشخص نیست.");
    if (allTargetMetrics().some(x => x.unit === u && x.metric === name)) throw new Error("این شاخص در فهرست هست.");
    const m = { id: nextId("target-metric"), unit: u, metric: name, measure, by, at: stamp() }; (state.targetMetrics ||= []).push(m); return m;
  }
  // ورود یک‌بارهٔ شیت اهداف: ردیف تکراری دوباره وارد نمی‌شود؛ «پیشنهاد…» با وضعیت پیشنهادی؛ شاخص ناشناخته یا عدد نامعتبر به بازبینی.
  const SHEET_METRIC = { "تعداد عمل": "جمع عمل", "تعداد بیمار": "تعداد خدمت‌گیرنده", "تعداد نوبت مطب": "نوبت مطب", "بودجه تبلیغات": "بودجهٔ تبلیغات" };
  const SHEET_UNIT = { "کال سنتر": "کال‌سنتر", "کالسنتر": "کال‌سنتر", "اتاق قوتی": "اتاق قوتی" };
  // واحد مبلغ ستون «واحد» شیت به ریال: «میلیون تومان» × ۱۰٬۰۰۰٬۰۰۰، «تومان» × ۱۰.
  const sheetMoney = measure => /میلیون\s*تومان/.test(measure || "") ? 1e7 : /میلیارد\s*تومان/.test(measure || "") ? 1e10 : /تومان/.test(measure || "") ? 10 : 1;
  function importTargets(rows, by) {
    const out = { imported: 0, existing: 0, empty: 0, review: [] };
    for (const r of rows || []) {
      const month = String(r.month || "").replace(/[۰-۹]/g, d => "۰۱۲۳۴۵۶۷۸۹".indexOf(d)).replace("-", "/"), unit = SHEET_UNIT[String(r.unit || "").trim()] || String(r.unit || "").trim(), rawName = String(r.metric || "").trim().replace(/^هدف\s+/, "");
      const metric = SHEET_METRIC[rawName] || rawName, value = String(r.value ?? "").replace(/[۰-۹]/g, d => "۰۱۲۳۴۵۶۷۸۹".indexOf(d)).replace(/[,٬\s]/g, "").replace(/٫/g, ".");
      if (!allTargetMetrics().some(x => x.unit === unit && x.metric === metric)) { out.review.push({ month, unit, metric: rawName, why: "شاخص در فهرست نیست" }); continue; }
      if (!value) { out.empty++; continue; }
      if (targetFor(month, unit, metric)) { out.existing++; continue; }
      const def = allTargetMetrics().find(x => x.unit === unit && x.metric === metric), num = Number(value);
      const rial = def.measure === "ریال" && Number.isFinite(num) ? String(Math.round(num * sheetMoney(r.measure))) : value;
      try { setTarget(month, unit, metric, { value: rial, status: /پیشنهاد/.test(String(r.note || "")) ? "پیشنهادی" : "تأییدشده", note: String(r.note || "").slice(0, 200) }, by); out.imported++; }
      catch (e) { out.review.push({ month, unit, metric: rawName, why: e.message }); }
    }
    return out;
  }
  return { surgeryGaps, retargetWalkIn, targetStatuses, allTargetMetrics, targetUnits, targetFor, setTarget, approveTarget, addTargetMetric, importTargets, exitReasons, exitReasonOf, addSource, setPhone2, dedupeImported, remapSupportOwners, addSalesFollowup, setAmpouleStabilization, ampouleNextDue, setBookingSchedule, daySlots, setSupportAssignment, registerPerson, addImportedPerson, registerWalkIn, bookDirectPatient, saveAmpouleDose, saveSurgeryFinance, state, sources, owners, services, stages, people, hasLeadResult, supportOwners, supportCategories, createLead, ingest, resolveDuplicate, claimAmpoule, recordSalesFollowup, setFollowupDate, now:stamp, consult, slots, book, bookGroup, addCalendarMonths, reschedule, setStatus, updateCase, toggleTask, admit, editBeautyReception, setSurgeryDay, planSurgery, cancelSurgery, completeSurgery, logSupport, logDailyContact, visitCards, visitBoardColumns, setVisitColumn, timeline: timelineFast, timelineExact: timeline, setWorkflowTask, saveMedical, saveEmr, saveRecord, saveDoctorSection, saveRoom, slotTimes, doctorSections, roomChoices, surgeryTypes, surgeryLocations, appointmentCategories, reassignLead, refer, closeReferral, referralTargets, computeInvoice, receptionCatalog, recordDoctor, fillDoctorRecord, registerRoomPatient, operationQueue, doctorCatalog, mizitoChecklist, setMizitoTask };
}
// END CLINIC DEMO MODEL

// BEGIN ABAN NATIVE IMPORT
// Source records populate the same entities and commands as the normal portal.
function importAbanWorkflow(demo,payload,now=new Date().toISOString()){
 // عنوان ستون‌ها هزاران بار تکرار می‌شوند؛ نتیجهٔ یکسان‌سازی یک بار حساب و نگه داشته می‌شود.
 const normMemo=new Map(),norm=v=>{const k=String(v??'');let out=normMemo.get(k);if(out===undefined){out=k.replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/\u200c/g,' ').replace(/\s+/g,' ').trim();if(normMemo.size<50000)normMemo.set(k,out);}return out;};
 const digits=v=>String(v??'').replace(/[۰-۹]/g,c=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(c)).replace(/[٠-٩]/g,c=>'٠١٢٣٤٥٦٧٨٩'.indexOf(c));
 const val=(r,...names)=>{for(const name of names){const f=r.fields.find(f=>norm(f.header)===norm(name));if(f&&f.value!=='')return String(f.value);}return '';};
 const num=v=>{const n=Number(digits(v));return Number.isFinite(n)&&String(v).trim()!==''?n:null;};
 const cache=new Map(), jalaliYears=new Map(),fmt=new Intl.DateTimeFormat('en-US-u-ca-persian',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Asia/Tehran'});
 function iso(value){
  let text=digits(value).trim();if(!text)return '';if(cache.has(text))return cache.get(text);
  if(/^\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(text)){const n=Number(text);if(n>=30000&&n<=60000){const out=new Date(Date.UTC(1899,11,30)+Math.floor(n)*86400000).toISOString().slice(0,10);cache.set(text,out);return out;}if(Number.isInteger(n)&&n>13000000&&n<15000000)text=String(n).replace(/^(\d{4})(\d{2})(\d{2})$/,'$1/$2/$3');}
  const m=/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:\s|T|$)/.exec(text);if(!m)return '';const [y,mo,d]=m.slice(1).map(Number);
  if(y>1700){const result=`${y}-${String(mo).padStart(2,'0')}-${String(d).padStart(2,'0')}`;if(!Number.isFinite(Date.parse(result))||new Date(result+'T12:00:00Z').toISOString().slice(0,10)!==result)return '';cache.set(text,result);return result;}
  if (!jalaliYears.has(y)) {
   const dates = new Map(), start=Date.UTC(y+621,2,15,12);
   for(let i=0;i<375;i++){
    const date=new Date(start+i*86400000), parts=fmt.formatToParts(date);
    const part=k=>Number(parts.find(x=>x.type===k).value);
    if(part('year')===y) dates.set(`${part('month')}/${part('day')}`,date.toISOString().slice(0,10));
   }
   jalaliYears.set(y, dates);
  }
  const result=jalaliYears.get(y).get(`${mo}/${d}`) || '';
  cache.set(text,result);return result;
 }
 const jtext=day=>{if(!day)return '';const p=fmt.formatToParts(new Date(day+'T12:00:00Z'));return ['year','month','day'].map(k=>p.find(x=>x.type===k).value).join('/');};
 const arrays=['intakes','leads','salesFollowups','visitors','journeys','appointments','cases','receptions','surgeries','followups','supportLogs','referrals','surgeryDays'];
 const out=Object.fromEntries(arrays.map(k=>[k,[]])),people=[],personMap=new Map(),caseMap=new Map(),leadMap=new Map(),journeyMap=new Map();let seq=0;
 const id=type=>'aban-'+type+'-'+(++seq),unknown='منبع ثبت نشده',issues=[];
 const service=r=>r.stage==='support'||r.stage==='consult'||r.stage==='doctor'||r.stage==='surgeryfinance'?'surgery':r.stage==='ampoule'||/[اآ]مپول|تزریق/.test(val(r,'خدمت مورد نظر','خدمت','درخواست'))?'ampoule':r.stage==='beauty'||/زیبایی/.test(val(r,'خدمت مورد نظر','خدمت'))?'beauty':'surgery';
 const owner=r=>r.stage==='ampoule'?'مسئول آمپول':norm(r.tab)==='سلمانی'?'سلمانی':norm(r.tab)==='محسنی پور'?'محسنی‌پور':norm(val(r,'کارشناس')).includes('سلمانی')?'سلمانی':norm(val(r,'کارشناس')).includes('محسنی')?'محسنی‌پور':null;
 const source=r=>val(r,'منبع لید','منبع ورودی','منبع فعلی در کال‌سنتر')||(r.tab==='لید ستایش'?'دایرکت اینستا':r.tab==='ICOS_ورودی_فرم'?'فرم سایت':unknown);
 const at=r=>{const day=Object.values(r.matchedDates||{}).find(Boolean);return day?iso(day)+'T12:00:00Z':now;};
 function person(r){let p=personMap.get(r.caseKey);if(p&&r.linkStatus==='phone_key')p.linkStatus='phone_key';if(!p){p={id:id('person'),name:r.name||'نام در منبع ثبت نشده',phone:r.phone||'',importKey:r.caseKey,linkStatus:r.linkStatus};personMap.set(r.caseKey,p);people.push(p);}else if(!p.name&&r.name)p.name=r.name;return p;}
 function journey(r,who,svc=service(r)){
  const key=who.id+':'+svc;let j=journeyMap.get(key);if(!j){j={id:id('journey'),personId:who.id,service:svc,source:source(r),owner:owner(r)||'ثبت نشده',leadId:null,appointmentIds:[]};journeyMap.set(key,j);out.journeys.push(j);}return j;
 }
 function theCase(r,who=person(r)){
  const svc=service(r),key=who.id+':'+svc;let c=caseMap.get(key);if(!c){c={id:id('case'),personId:who.id,service:svc,source:source(r),owner:owner(r)||'ثبت نشده',responsible:r.stage==='support'?norm(r.tab).replace('خوش سرور','خوش‌سرور'):'قوتی',leadId:null,consultation:{},sheetData:{},workflowTasks:{consult:[false,false],preop:[false,false]},stage:demo.stages[svc][0],appointmentIds:[],tasks:[],history:[{at:at(r),text:'پروندهٔ قبلی از شیت وارد شد؛ پذیرش CRM تأیید نشده است.'}],sourceRefs:[],emr:{identity:{}}};caseMap.set(key,c);out.cases.push(c);}c.sourceRefs.push(r.id);journey(r,who,svc);return c;
 }
 const rows=payload.records;
 // Preserve source enum spellings as selectable options; never substitute a different person/type.
 for(const r of rows.filter(r=>['consult','doctor'].includes(r.stage))){
  const type=val(r,'نوع عمل');if(type&&!demo.surgeryTypes.includes(type))demo.surgeryTypes.push(type);
  const supporter=norm(val(r,'پشتیبان')).replace('خوش سرور','خوش‌سرور');if(supporter&&!demo.supportOwners.includes(supporter))demo.supportOwners.push(supporter);
  const insurance=val(r,'نوع بیمه');if(insurance&&!demo.roomChoices['نوع بیمه'].includes(insurance))demo.roomChoices['نوع بیمه'].push(insurance);
 }

 for(const r of rows.filter(r=>r.stage!=='surgeryfinance')){const p=person(r);journey(r,p);}
 const beautyRows={calls:[],consults:[],sales:[]};
 for(const r of rows.filter(r=>r.stage==='beauty')){
  const value=(key)=>val(r,key);
  const c=theCase(r), entry={id:'sheet-beauty-'+r.id,personId:c.personId,source:value('منبع ورودی لید'),need:value('نیاز بیمار'),offered:value('خدمت پیشنهادی'),nextDate:iso(value('تاریخ پیگیری بعدی')),note:value('توضیحات'),at:at(r),sourceRefs:[r.id],importedHistorical:true};
  if(r.tab==='مشاوره حضوری'){
   beautyRows.consults.push({...entry,date:iso(value('تاریخ مشاوره (اجباری)')),consultant:value('مشاور'),arrival:value('نحوه مراجعه'),result:value('نتیجه مشاوره'),offerAmount:(num(value('مبلغ پیشنهادی (تومان)'))||0)*10});
  }else{
   beautyRows.calls.push({...entry,seller:r.tab,callDate:iso(value('تاریخ تماس')),surgeryDate:iso(value('تاریخ دقیق عمل')),range:value('بازه پس از عمل (فقط وقتی تاریخ عمل نامعلوم است)'),stage:value('مرحله اسکریپت (خودکار)'),callType:value('نوع تماس'),callStatus:value('پیگیری تماس'),attempts:num(value('تعداد تلاش'))||0,result:value('نتیجه پیگیری'),bookedService:value('خدمت رزرو شده'),bookedDate:iso(value('تاریخ رزرو خدمات')),serviceStatus:value('پیگیری انجام خدمات')});
  }
 }
 const byPhone=new Map();
 for(const who of people){if(who.phone)byPhone.set(who.phone, byPhone.has(who.phone)?null:who);}
 for(const [i,r] of (payload.beautySales||[]).entries()){
  const ref='beauty-sale-'+i;
  const sourceRow={id:ref,caseKey:'sale:'+i,name:r.name,phone:r.phone,stage:'beauty',tab:'آبان',fields:[],matchedDates:{date:r.date},linkStatus:'manual_review_no_key'};
  const who=(r.phone && byPhone.get(r.phone)) || person(sourceRow);
  if(r.phone && !byPhone.has(r.phone))byPhone.set(r.phone,who);
  theCase(sourceRow,who);
  beautyRows.sales.push({id:ref,personId:who.id,date:iso(r.date),seller:r.seller,source:r.source,lines:[{name:r.desc||r.category,category:r.category,performer:r.performer,qty:1,price:r.sell}],total:r.sell,cost:r.buy,profit:r.sell-r.buy,payStatus:r.payStatus,debt:r.debt,note:'شیت درآمد زیبایی · آبان',at:at(sourceRow),importedHistorical:true,imported:true});
 }
 demo.state.sheetBeauty=beautyRows;
 // نمایه‌های یک‌باره به‌جای جست‌وجوی خطی در هر ردیف (ترتیب و شناسه‌ها همان می‌ماند)
 const fuLeads=new Set(out.salesFollowups.map(f=>f.leadId)),apptKeys=new Set(out.appointments.map(a=>`${a.personId}\u0001${a.service}\u0001${a.date}`));
 for(const r of rows.filter(r=>['sales','ampoule'].includes(r.stage))){
  const who=person(r),svc=service(r),key=who.id+':'+svc,own=owner(r);if(!own)continue;
  let l=leadMap.get(key);if(!l){l={id:id('lead'),personId:who.id,source:source(r),owner:own,service:svc,contactKey:r.caseKey,result:'',consultation:{height:'',weight:'',insurance:'ثبت نشده',supplementary:'ثبت نشده',note:''},history:[],sheetData:{},sheetAccepted:true,sourceRefs:[],imported:true};leadMap.set(key,l);out.leads.push(l);const j=journey(r,who);j.leadId=l.id;j.owner=own;j.source=l.source;}
  if(l.owner!==own)issues.push({kind:'owner_conflict',recordId:r.id,leadId:l.id});
  l.sourceRefs.push(r.id);l.history.push({at:at(r),text:'ردیف کال‌سنتر از شیت وارد شد.'});
  for(const f of r.fields){if(['H','R','X'].includes(f.classification))continue;let value=String(f.value);if(f.header.startsWith('تاریخ')){const day=iso(value);if(day)value=jtext(day);else if(value)value='';}else if(/^(\d+(\.\d+)?)[eE][+-]?\d+$/.test(value))value=String(Number(value));l.sheetData[f.header]=value;}
  if(l.sheetData['1405-08-20'])delete l.sheetData['1405-08-20'];
  if(l.owner==='سلمانی'){l.sheetData['تاریخ پیگیری اولیه'] ||= l.sheetData['تاریخ پیگیری']||'';l.sheetData['نتیجه پیگیری اولیه'] ||= l.sheetData['نتیجه پیگیری']||'';}
  const note=val(r,'شرح مکالمه','توضیحات');if(note.length>300){l.importedLongNote=note;l.sheetData[svc==='ampoule'?'توضیحات':'شرح مکالمه']='';}
  const h=num(val(r,'قد')),w=num(val(r,'وزن'));l.consultation={height:h>=80&&h<=250?String(h):'',weight:w>=10&&w<=400?String(w):'',insurance:val(r,'بیمه پایه')?'دارد':'ثبت نشده',supplementary:val(r,'بیمه تکمیلی')?'دارد':'ثبت نشده',note:note.length<=300?note:''};
  l.sheetData['قد']=l.consultation.height;l.sheetData['وزن']=l.consultation.weight;
  l.sheetResult=val(r,'نتیجه اولیه','نتیجه فعلی');l.result=/نوبت/.test(l.sheetResult)?'نوبت کلینیک':/پیگیری|پاسخ/.test(l.sheetResult)?'نیاز به پیگیری':'سایر';l.receivedDate=iso(val(r,'تاریخ دریافت لید','تاریخ ورود (شمسی)'))||iso(Object.values(r.matchedDates||{})[0]);l.bmi=num(val(r,'bmi','BMI'));
  const due=iso(val(r,'تاریخ پیگیری','تاریخ پیگیری اولیه','تاریخ پیگیری نهایی'));if(due&&!fuLeads.has(l.id)){fuLeads.add(l.id);for(let i=0;i<3;i++)out.salesFollowups.push({id:id('sales-followup'),leadId:l.id,attempt:i+1,status:'open',dueAt:new Date(Date.parse(due+'T12:00:00Z')+i*48*3600000).toISOString(),scheduleType:'dated'});}
  const reportedPresence=norm(val(r,'حضور در مطب','حضور یا عدم حضور در نوبت')).toLowerCase(),present=['بله','دارد','حاضر','حضور','حضور یافت','آمد','true'].includes(reportedPresence)||Number(reportedPresence)===1;
  const date=iso(val(r,'تاریخ نوبت','تاریخ نوبت (عددی)','تاریخ نوبت یا پیگیری بعدی (شمسی)'));if(date&&(/نوبت/.test(l.sheetResult)||present)&&!apptKeys.has(`${who.id}\u0001${svc}\u0001${date}`)){apptKeys.add(`${who.id}\u0001${svc}\u0001${date}`);
   const j=journey(r,who),a={id:id('appointment'),personId:who.id,source:l.source,owner:l.owner,service:svc,recordedBy:l.owner,createdFrom:'callcenter',appointmentMode:'individual',groupId:null,category:svc==='ampoule'?'ampoule':svc==='beauty'?'beauty':'obesity',date,time:val(r,'ساعت نوبت یا ویزیت')||'',provider:'',department:'',status:'booked',leadId:l.id,journeyId:j.id,consultation:{...l.consultation},sheetData:{...l.sheetData},imported:true,sourceRefs:[r.id],history:[{at:at(r),text:'تاریخ نوبت از شیت؛ ساعت و پزشک نیازمند تکمیل است.'}]};
   const presence=norm(val(r,'حضور در مطب','حضور یا عدم حضور در نوبت')).toLowerCase();if(['نیامد','عدم حضور','عدم مراجعه','no_show'].includes(presence))a.status='no_show';
   if(present){a.status='arrived';const c=theCase(r,who);c.leadId=l.id;c.owner=l.owner;c.source=l.source;c.consultation={...l.consultation};c.sheetData={...l.sheetData};c.responsible='پذیرش';}
   out.appointments.push(a);j.appointmentIds.push(a.id);out.visitors.push({id:id('visitor'),appointmentId:a.id,journeyId:j.id,personId:who.id,service:svc,source:l.source,owner:l.owner,status:'scheduled',caseId:null});
  }
 }
 const firstLeadOf=new Map();for(const l of leadMap.values())if(!firstLeadOf.has(l.personId))firstLeadOf.set(l.personId,l);
 for(const r of rows.filter(r=>r.stage==='lead'&&['لید ستایش','تقسیم لید','ICOS_ورودی_فرم','خام_فرم'].includes(r.tab))){
  const who=person(r),previous=firstLeadOf.get(who.id);let svc=previous?.service||service(r);
  const bmi=num(val(r,'BMI'));if(!previous&&bmi!==null&&bmi>0&&bmi<32&&['لید ستایش','ICOS_ورودی_فرم','خام_فرم'].includes(r.tab))svc='ampoule';
  const existing=leadMap.get(who.id+':'+svc),own=existing?.owner||(svc==='ampoule'?'مسئول آمپول':owner(r)),j=journey(r,who,svc);let l=existing;
  if(!l){l={id:id('lead'),personId:who.id,service:svc,source:source(r),owner:own,result:'',consultation:{height:'',weight:'',insurance:'ثبت نشده',supplementary:'ثبت نشده',note:''},history:[{at:at(r),text:'ورودی از شیت ثبت شد.'}],receivedDate:iso(Object.values(r.matchedDates||{})[0]),sheetData:{},sheetAccepted:false,sourceRefs:[r.id],intakeNote:val(r,'توضیحات','جزئیات فرم'),bmi:num(val(r,'BMI')),intake:{'درخواست':val(r,'درخواست','خدمت'),'توضیحات':val(r,'توضیحات')}};out.leads.push(l);leadMap.set(who.id+':'+svc,l);if(!firstLeadOf.has(l.personId))firstLeadOf.set(l.personId,l);j.leadId=l.id;j.owner=own||'تعیین نشده';}
  out.intakes.push({id:id('intake'),personId:who.id,source:source(r),receiver:own||demo.owners[0],service:svc,contactKey:r.caseKey,status:existing?'duplicate':own?'assigned':'unclaimed',duplicate:!!existing,leadId:l.id,owner:l.owner,at:at(r),bmi:l.bmi,note:val(r,'توضیحات','جزئیات فرم'),metadata:{receivedDate:l.receivedDate},sourceRefs:[r.id]});
 }
 const ownerSrc=new Map();for(const x of out.leads)if(x.owner){const k=`${x.owner}\u0001${x.source}`;ownerSrc.set(k,(ownerSrc.get(k)||0)+1);}
 for(const l of out.leads.filter(l=>!l.owner&&l.service==='surgery')){
  const counts=demo.owners.map(owner=>ownerSrc.get(`${owner}\u0001${l.source}`)||0);
  l.owner=demo.owners[counts[0]<=counts[1]?0:1];{const k=`${l.owner}\u0001${l.source}`;ownerSrc.set(k,(ownerSrc.get(k)||0)+1);}l.assignmentIsLocalTest=true;l.history.push({at:now,text:'تخصیص آزمایشیِ ورودی بدون کارشناس؛ فایل منبع تغییر نکرد.'});
  const j=journeyMap.get(l.personId+':'+l.service);if(j)j.owner=l.owner;
 }
 {const leadById=new Map();for(const l of out.leads)if(!leadById.has(l.id))leadById.set(l.id,l);
 for(const i of out.intakes){const lead=leadById.get(i.leadId);if(lead){i.owner=lead.owner;if(!i.duplicate)i.status=lead.owner?'assigned':'unclaimed';}}}
 for(const r of rows.filter(r=>['consult','doctor','support'].includes(r.stage))){
  const c=theCase(r),l=leadMap.get(c.personId+':'+c.service);if(l){c.owner=l.owner;c.source=l.source;c.leadId=l.id;c.consultation={...l.consultation};c.sheetData={...l.sheetData};}
  if(r.stage==='consult'){
   c.importedCoordinatorRecord=true;c.roomSourceDate=iso(val(r,'تاریخ مراجعه'));c.importedReportedStatus=val(r,'وضعیت عمل');c.room={...(c.room||{})};
   for(const h of ['نوع بیمه','نوع عمل','بیمارستان','قیمت','توضیحات','وضعیت عمل','پشتیبان','ارجاع جهت دریافت وام']){const v=val(r,h);if(v){if(h==='وضعیت عمل'&&!demo.roomChoices[h].includes(v))continue;c.room[h]=h==='قیمت'&&num(v)!==null?String(num(v)):h==='پشتیبان'?norm(v).replace('خوش سرور','خوش‌سرور'):v;}}
   const date=iso(val(r,'نوبت عمل'));if(date)c.room['نوبت عمل']=date;else c.importedSurgeryMonth=num(val(r,'نوبت عمل'));
  }
  if(r.stage==='doctor'){
   c.importedOperationRecord=true;const date=iso(val(r,'تاریخ عمل/مصرف'));if(!date){issues.push({kind:'missing_operation_date',recordId:r.id});continue;}
   const items=demo.doctorCatalog.items.map(name=>({name,quantity:num(val(r,name))||0})).filter(i=>i.quantity>0),members=demo.doctorCatalog.members.filter(name=>{const v=norm(val(r,name));return v&&!['0','false','FALSE'].includes(v)&&num(v)!==0;});
   out.surgeries.push({id:id('surgery'),caseId:c.id,date,type:val(r,'نوع عمل')||'ثبت نشده',location:val(r,'بیمارستان')||'ثبت نشده',supportOwner:'تعیین نشده',supportOwnerUnverified:true,status:'planned',at:at(r),sourceRefs:[r.id],imported:true,doctorRecord:{members,items,noEquipment:items.length===0,team:val(r,'اعضای حاضر در عمل')||members.join('، '),equipment:items.map(i=>`${i.name}: ${i.quantity}`).join('، '),quantity:items.reduce((n,i)=>n+i.quantity,0),at:at(r)}});out.surgeryDays.push(date);
  }
  if(r.stage==='support'){
   const date=iso(val(r,'تاریخ','تاریخ عددی (کمکی)'));if(!date){issues.push({kind:'missing_contact_date',recordId:r.id});continue;}
   out.supportLogs.push({id:id('support-log'),kind:'daily',caseId:c.id,followupId:null,surgeryId:null,owner:norm(r.tab).replace('خوش سرور','خوش‌سرور'),date,callType:val(r,'نوع تماس'),category:val(r,'دسته‌بندی موضوع'),note:val(r,'توضیح (علت تماس)'),nextAction:val(r,'یادداشت/نیاز به پیگیری'),referral:val(r,'ارجاع (فقط هپی‌کال)'),referralResult:val(r,'نتیجه ارجاع'),daysAfter:null,sourceRefs:[r.id],reportedDaysAfter:val(r,'مدت زمان بعد از جراحی'),reportedDailyCount:num(val(r,'تعداد تماس (در روز)')),reportedRepeat:val(r,'تماس تکراری')});
  }
 }
 const apptsOfLead=new Map();for(const a of out.appointments){const g=apptsOfLead.get(a.leadId);if(g)g.push(a);else apptsOfLead.set(a.leadId,[a]);}
 for(const lead of out.leads){const booked=(apptsOfLead.get(lead.id)||[]).filter(a=>a.status==='booked').sort((a,b)=>b.date.localeCompare(a.date));for(const old of booked.slice(1)){old.status='recorded';old.history.push({at:now,text:'سابقهٔ منبع؛ وضعیت نهایی مشخص نیست. نوبت جدیدتر جدا نگه داشته شد.'});}}
 for(const a of out.appointments){const c=caseMap.get(a.personId+':'+a.service);if(c&&a.status==='arrived'){a.caseId=c.id;c.appointmentIds.push(a.id);}}
 // مرجع عمل‌ها شیت اتاق قوتی است (همان شمارش نمای کلی): هر پرونده با «نوبت عمل» یک عمل دارد و ردیف اقلام فقط کادر و اقلام همان عمل را تکمیل می‌کند.
 {const schedule=payload.surgerySchedule||[],nameKey=v=>norm(v).replace(/^(خانم|آقای|آقا)\s+/,'').replace(/\s+/g,'');
  const kindName=t=>{t=norm(t);return /مینی|بای ?پس/.test(t)?'مینی بای‌پس':/اسلیو ?پلاس/.test(t)?'اسلیوپلاس':/اسلیو/.test(t)&&/کیسه/.test(t)?'اسلیو/کیسه صفرا':/اسلیو/.test(t)?'اسلیو':/فتق/.test(t)?'فتق':/کیسه/.test(t)?'کیسه صفرا':'';};
  const ms=d=>Date.parse(d)||0,doctorOps=out.surgeries.slice();out.surgeries.length=0;
  for(const c of out.cases){if(!c.importedCoordinatorRecord)continue;const m=c.importedSurgeryMonth,exact=c.room?.['نوبت عمل'];if(!exact&&!(m>=1&&m<=12))continue;const st=norm(c.importedReportedStatus||c.room?.['وضعیت عمل']||'');
   // «نوبت عمل» در شیت قوتی شمارهٔ ماه است؛ روز دقیق از ردیف اقلام همان بیمار در همان ماه، وگرنه نیمهٔ ماه (تقریبی).
   const sameMonth=o=>exact?Math.abs(ms(o.date)-ms(exact))<=20*864e5:Number(jtext(o.date).slice(5,7))===m;
   const done=/عمل شده/.test(st),i=doctorOps.findIndex(o=>o.caseId===c.id&&sameMonth(o));
   // تقویم «نوبت عمل <ماه>» قوتی روز دقیق را می‌دهد (تطبیق با نام در همان ماه، فقط اگر یکتا باشد).
   if(!exact&&i<0){const who=nameKey(people.find(p=>p.id===c.personId)?.name),hits=who?schedule.filter(x=>x.month===m&&!x.cancelled&&nameKey(x.name)===who):[];
    if(hits.length===1){const sd=iso(hits[0].date);if(sd){c.room={...(c.room||{}),'نوبت عمل':sd};if(hits[0].hospital&&!c.room['بیمارستان'])c.room['بیمارستان']=hits[0].hospital;c.surgeryDateFromSchedule=true;}}}
   const exact2=c.room?.['نوبت عمل'];if(exact2&&!exact){const date=exact2;const base={id:id('surgery'),caseId:c.id,sourceRefs:[...(c.sourceRefs||[])],imported:true,supportOwner:'تعیین نشده',supportOwnerUnverified:true};
    Object.assign(base,{date,type:kindName(c.room['نوع عمل'])||'ثبت نشده',location:c.room['بیمارستان']||'ثبت نشده',status:/کنسل/.test(st)?'cancelled':done?'completed':'planned',ghoutiRoom:true,importedHistorical:true,at:c.at});if(done)base.actualDate=date;if(done)c.stage='عمل شده';out.surgeries.push(base);continue;}
   // رزرو فقط‌ماه بدون ردیف اقلام تاریخ ساختگی نمی‌گیرد (حل‌نشده می‌ماند)؛ عمل انجام‌شده برای شمارش با تاریخ تقریبی و نشان ثبت می‌شود.
   if(!exact&&i<0&&!done)continue;
   const date=exact||(i>=0?doctorOps[i].date:iso(`1405/${m}/15`));if(!date)continue;if(!exact&&i<0)c.surgeryDateApprox=true;else c.room={...(c.room||{}),'نوبت عمل':date};
   const base=i>=0?doctorOps.splice(i,1)[0]:{id:id('surgery'),caseId:c.id,sourceRefs:[...(c.sourceRefs||[])],imported:true,supportOwner:'تعیین نشده',supportOwnerUnverified:true};
   const status=/کنسل/.test(st)?'cancelled':/عمل شده/.test(st)?'completed':'planned';
   Object.assign(base,{date,type:kindName(c.room['نوع عمل'])||kindName(base.type)||'ثبت نشده',location:c.room['بیمارستان']||base.location||'ثبت نشده',status,ghoutiRoom:true,importedHistorical:true,at:base.at||c.at});if(status==='completed')base.actualDate=date;
   if(status==='completed')c.stage='عمل شده';out.surgeries.push(base);}
  // ردیف اقلام بدون ردیف اتاق: نگه داشته می‌شود ولی در شمارش عمل انجام‌شده نمی‌آید تا قوتی تأیید کند.
  // ردیف اقلامی که با نام به پروندهٔ قوتی نرسید: اگر در همان ماه، بیمارستان و نوع فقط یک عمل قوتیِ بدون اقلام باشد، همان است (نام دو شیت متفاوت نوشته شده).
  const cat=t=>/اسلیو|بای/.test(t)?'ob':/فتق|کیسه/.test(t)?'th':'x',mo=d=>jtext(d).slice(0,7),hosp=v=>norm(v).replace(/بیمارستان\s*/,'');
  for(const o of doctorOps.splice(0)){const t=kindName(o.type)||'ثبت نشده',hits=out.surgeries.filter(g=>g.ghoutiRoom&&!g.doctorRecord&&g.status!=='cancelled'&&mo(g.date)===mo(o.date)&&cat(g.type)===cat(t)&&(!g.location||g.location==='ثبت نشده'||!o.location||hosp(g.location)===hosp(o.location)));
   const exactDay=hits.filter(g=>g.date===o.date),pick=hits.length===1?hits:exactDay.length===1?exactDay:[];if(pick.length===1){const g=pick[0];g.doctorRecord=o.doctorRecord;g.sourceRefs=[...new Set([...(g.sourceRefs||[]),...(o.sourceRefs||[])])];g.itemsMatchedBy='month-hospital-type';if(o.date){g.date=o.date;if(g.status==='completed')g.actualDate=o.date;const gc=out.cases.find(c=>c.id===g.caseId);if(gc){gc.surgeryDateApprox=false;}}continue;}
   o.type=t;o.needsRoomMatch=true;out.surgeries.push(o);issues.push({kind:'operation_without_room_row',recordId:o.sourceRefs?.[0]});}}
 // برنامهٔ ۸ پیگیری پشتیبانی برای عمل‌های چاقیِ انجام‌شدهٔ واردشده (همان دوره‌های completeSurgery)؛ اگر تماس پشتیبانی تا یک هفته
 // پیرامون موعد ثبت شده باشد، انجام‌شده حساب می‌شود. عمل درمانی برنامه نمی‌گیرد تا مدیر تصمیم بگیرد.
 {const addMonths=(iso,m)=>{const d=new Date(iso+'T12:00:00Z'),whole=Math.floor(m);d.setUTCMonth(d.getUTCMonth()+whole);if(m-whole)d.setUTCDate(d.getUTCDate()+Math.round((m-whole)*30));return d.toISOString().slice(0,10);};
  const plan=[["تماس ۷۲ ساعته","hours",72],["ویزیت دو هفته","weeks",2],["ویزیت یک‌ونیم ماه","months",1.5],["ویزیت سه ماه","months",3],["هپی‌کال چهار ماه","months",4],["ویزیت شش ماه","months",6],["ویزیت نه ماه","months",9],["ویزیت یک‌سال","months",12]];
  for(const sg of out.surgeries.filter(x=>x.status==='completed'&&x.actualDate&&/اسلیو|بای/.test(x.type))){
   const c=out.cases.find(k=>k.id===sg.caseId);if(!c)continue;const owner=norm(c.room?.['پشتیبان']||sg.supportOwner||'').replace('خوش سرور','خوش‌سرور')||'تعیین نشده';sg.supportOwner=owner;
   const logs=out.supportLogs.filter(l=>l.caseId===c.id).map(l=>l.date);
   plan.forEach(([label,unit,value],i)=>{const due=unit==='months'?addMonths(sg.actualDate,value):new Date(Date.parse(sg.actualDate+'T12:00:00Z')+(unit==='hours'?value*3600000:value*7*864e5)).toISOString().slice(0,10);
    const done=logs.some(d=>Math.abs(Date.parse(d)-Date.parse(due))<=7*864e5);
    out.followups.push({id:`aban-fu-${sg.id}-${i}`,caseId:c.id,surgeryId:sg.id,owner,label,days:Math.round((Date.parse(due)-Date.parse(sg.actualDate))/864e5),periodUnit:unit,periodValue:value,dueDate:due,status:done?'done':'open',importedPlan:true});});
   if(c.stage!=='عمل شده')c.stage='عمل شده';c.responsible=owner;}}
 // Apply only after constructing the import; imported ids never collide with command-generated ids.
 demo.people.splice(0,demo.people.length,...people);for(const k of arrays)demo.state[k].splice(0,demo.state[k].length,...out[k]);
 demo.state.supportBoardTemplates=payload.supportBoardTemplates||{};demo.state.supportSourceTasks=payload.supportSourceTasks||[];demo.state.supportBoardRecords=payload.supportBoardRecords||[];demo.state.supportAssignments={};
 // روزهای جراحی از تقویم «نوبت عمل <ماه>» شیت قوتی (با بیمارستان هر روز)؛ همان تقویم پنل.
 for(const x of payload.surgeryDays||[]){const d=iso(x.date);if(d){out.surgeryDays.push(d);(demo.state.surgeryDayHospitals||={})[d]=x.hospital||'';}}
 demo.state.surgeryDays=[...new Set(out.surgeryDays)].sort();demo.state.surgeryScheduleEnabled=false;demo.state.visitPlacements={};demo.state.sourceRecords=rows;demo.state.importIssues=issues;demo.state.importedAban=true;
 // منبع خالی، عددی یا خطای شیت = «نامشخص» (بند ۳ دوئت)؛ «بله» نام پیام‌رسان است و معتبر می‌ماند.
 const badSource=s=>!String(s??'').trim()||/^[\d۰-۹\s.,/-]+$/.test(String(s))||/^#|error|n\/a|undefined|null/i.test(String(s));
 for(const x of [...demo.state.leads,...demo.state.cases])if(badSource(x.source))x.source='نامشخص';
 for(const l of demo.state.leads)if(!demo.sources.includes(l.source))demo.sources.push(l.source);
 for(const p of demo.state.cases)if(!demo.sources.includes(p.source))demo.sources.push(p.source);
 delete demo.state.csvImportVersion;
 if(payload.externalImport)importAbanCsvWorkflow(demo,payload);
 // واریزی‌های عمل از شیت «ثبت واریزی» (همهٔ ماه‌ها، F2). بعد از ورود CRM اجرا می‌شود و هیچ شناسهٔ قبلی را جابه‌جا نمی‌کند:
 // پروندهٔ جراحیِ موجود همان بیمار (از هر منبع) پیدا می‌شود؛ اگر نبود، پرونده با شناسهٔ ثابتِ کلید بیمار ساخته می‌شود.
 // خود واریزی‌ها در demo.state.surgeryFinance می‌مانند (ذخیره نمی‌شود) تا ویرایش پرونده توسط کارکنان آن‌ها را نپوشاند.
 // مبلغ منبع تومان است و ریال ذخیره می‌شود؛ خانهٔ خالی صفر شمرده نمی‌شود.
 {const hash=t=>{let h=2166136261;for(const ch of t)h=Math.imul(h^ch.charCodeAt(0),16777619);return (h>>>0).toString(36);},fid=(type,key)=>'aban-fin-'+type+'-'+hash(key);
  const caseBy=new Map();for(const c of demo.state.cases)if(!caseBy.has(c.personId+':'+c.service))caseBy.set(c.personId+':'+c.service,c);
  const rial=v=>{const n=num(v);return n===null?null:Math.round(n*10);},fa=n=>'۰۱۲۳۴۵۶۷۸۹'[n],list=[];
  const kinds=[[1,'تجهیزات','مبلغ تجهیزات ۱'],[2,'تجهیزات','مبلغ تجهیزات ۲'],[3,'تجهیزات','مبلغ تجهیزات ۳'],[4,'اتاق عمل','مبلغ اور ۱'],[5,'اتاق عمل','مبلغ اور ۲'],[6,'اتاق عمل','مبلغ اور ۳'],[7,'سایر','مبلغ ۷'],[8,'سایر','مبلغ ۸']];
  for(const r of rows.filter(r=>r.stage==='surgeryfinance')){
   let p=personMap.get(r.caseKey);
   if(!p){p={id:fid('person',r.caseKey),name:r.name||'نام در منبع ثبت نشده',phone:r.phone||'',importKey:r.caseKey,linkStatus:r.linkStatus};personMap.set(r.caseKey,p);demo.people.push(p);}
   let c=caseBy.get(p.id+':surgery'),fresh=false;
   if(!c){fresh=true;c={id:fid('case',r.caseKey),personId:p.id,service:'surgery',source:'شیت ثبت واریزی',owner:'ثبت نشده',responsible:'مالی',leadId:null,consultation:{},sheetData:{},workflowTasks:{consult:[false,false],preop:[false,false]},stage:'عمل شده',financeOnly:true,appointmentIds:[],tasks:[],history:[],sourceRefs:[r.id]};demo.state.cases.push(c);caseBy.set(p.id+':surgery',c);
    if(!demo.state.journeys.some(j=>j.personId===p.id&&j.service==='surgery'))demo.state.journeys.push({id:fid('journey',r.caseKey),personId:p.id,service:'surgery',source:'شیت ثبت واریزی',owner:'ثبت نشده',leadId:null,appointmentIds:[]});}
   const payments=[];
   for(const [n,kind,amountHeader] of kinds){const amount=rial(val(r,amountHeader)),date=iso(val(r,'تاریخ '+fa(n))),account=norm(val(r,'حساب '+fa(n)));if(amount===null&&!date&&!account)continue;payments.push({slot:n,kind,date,account,amount,missing:[amount===null?'مبلغ':'',!date?'تاریخ':'',!account?'حساب':''].filter(Boolean)});}
   const sum=payments.reduce((n,x)=>n+(x.amount||0),0),total=rial(val(r,'جمع کل واریزی (تومان)'));
   list.push({id:'fin-'+r.id,caseId:c.id,personId:p.id,source:'ثبت واریزی',sourceRef:r.id,linkStatus:r.linkStatus,newCase:fresh,hospital:val(r,'بیمارستان'),type:val(r,'نوع عمل'),payments,total,sum,
    status:val(r,'وضعیت ثبت'),note:val(r,'توضیحات'),chequeTotal:rial(val(r,'جمع مبلغ چک بیمار (تومان)')),control:total===null?'بدون جمع منبع':total===sum?'تطبیق':'مغایرت'});
  }
  demo.state.surgeryFinance=list;}
 return {people:demo.people.length,leads:demo.state.leads.length,cases:demo.state.cases.length,appointments:demo.state.appointments.length,supportLogs:demo.state.supportLogs.length,issues:demo.state.importIssues.length};
}
// END ABAN NATIVE IMPORT

// CSV hydration is deliberately separate from commands: importing history must not
// send a message, consume stock, award points, or assert a medical examination.
function importAbanCsvWorkflow(d, payload) {
 const x=payload.externalImport,s=d.state;if(!x||s.csvImportVersion===x.version)return;
 const norm=v=>String(v||'').replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/\u200c/g,' ').replace(/\s+/g,' ').trim();
 const digits=v=>String(v||'').replace(/[۰-۹]/g,c=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(c)).replace(/[٠-٩]/g,c=>'٠١٢٣٤٥٦٧٨٩'.indexOf(c));
 const mobile=v=>{let t=digits(v).replace(/\D/g,'');if(t.startsWith('0098'))t='0'+t.slice(4);else if(t.startsWith('98')&&t.length===12)t='0'+t.slice(2);else if(t.length===10&&t[0]==='9')t='0'+t;return /^09\d{9}$/.test(t)?t:'';};
 const number=v=>{const t=digits(v).replace(/[,٬\s]/g,'');return t!==''&&Number.isSafeInteger(Number(t))?Number(t):null;};
 const hash=t=>{let h=2166136261;for(const c of t)h=Math.imul(h^c.charCodeAt(0),16777619);return (h>>>0).toString(36);};
 const id=(type,key)=>'aban-csv-'+type+'-'+hash(key),at=date=>(date||'2026-11-22')+'T12:00:00Z';
 const service=(f)=>/زیبایی/.test(f)?'beauty':/تزریق|آمپول|امپول|اسپارتینا|مونجارو|لانیسا/.test(f)?'ampoule':'surgery';
 const category=f=>service(f)==='ampoule'?'ampoule':service(f)==='beauty'?'beauty':/ماه|هفته|بعد عمل/.test(f)?'supportvisit':/درمانی|صفرا|فتق/.test(f)?'therapeutic':'obesity';
 const refs=(a,key)=>{a.sourceRefs||=[];if(!a.sourceRefs.includes(key))a.sourceRefs.push(key);};
 const rawIds=new Set(s.sourceRecords.map(a=>a.id)); // جست‌وجوی یک‌باره به جای پیمایش کل فهرست برای هر ردیف
 const raw=(r,tab,stage='crm')=>{if(!rawIds.has(r.id)&&rawIds.add(r.id))s.sourceRecords.push({id:r.id,file:'CRM آبان ۱۴۰۵',tab,stage,sourceRow:r.sourceRow,name:r.name||'',phone:r.phone||'',caseKey:r.identityKey||r.id,linkStatus:r.identityConflict?'phone_conflict_review':r.phone?'phone_key':'manual_review_no_key',fields:Object.entries(r.fields).map(([header,value],i)=>({column:String(i),header,value,classification:'F'})),matchedDates:{}});};
 const identity=new Map(),cases=new Map(s.cases.map(c=>[c.personId+':'+c.service,c]));
 // نمایه‌های یک‌باره به‌جای جست‌وجوی خطی در هر ردیف CRM؛ نخستین مورد همان ترتیب قبلی است و شناسه‌ها تغییر نمی‌کنند.
 const journeyOf=new Map();for(const j of s.journeys){const k=j.personId+':'+j.service;if(!journeyOf.has(k))journeyOf.set(k,j);}
 const phonePeople=new Map();for(const p of d.people){if(p.linkStatus!=='phone_key')continue;const key=mobile(p.phone);if(key){const list=phonePeople.get(key)||[];list.push(p);phonePeople.set(key,list);}}
 for(const a of ['consults','nutritionVisits','productPurchases'])s[a]||=[];
 s.externalSources=x;s.importedWork=[];s.csvReceptionBills=[];s.csvClubHistory=[];
 d.services.unknown='خدمت در CRM مشخص نشده';d.stages.unknown=['برای بررسی'];d.appointmentCategories.unknown='خدمت نامشخص';
 // Stable source IDs make hydration repeatable. Shared phones with conflicting
 // national IDs are not resolved by choosing the first name or first row.
 function person(r){
  if(identity.has(r.identityKey))return identity.get(r.identityKey);
  const candidates=!r.identityConflict&&r.phone?(phonePeople.get(r.phone)||[]):[];
  let p=candidates.length===1?candidates[0]:null;
  if(p&&p.nationalCode&&r.nationalCode&&p.nationalCode!==r.nationalCode)p=null;
  if(!p){p={id:id('person',r.identityKey),name:r.name||'نام در منبع ثبت نشده',phone:r.phone||'',importKey:r.identityKey,linkStatus:r.identityConflict?'phone_conflict_review':r.phone?'phone_key':'manual_review_no_key'};d.people.push(p);}
  if(r.nationalCode)p.nationalCode=r.nationalCode;
  p.crmName=r.name;p.crmIdentityKey=r.identityKey;identity.set(r.identityKey,p);
  if(r.phone&&!r.identityConflict){const a=phonePeople.get(r.phone)||[];if(!a.includes(p))a.push(p);phonePeople.set(r.phone,a);}
  return p;
 }
 function theCase(p,svc){
  const key=p.id+':'+svc;let c=cases.get(key);
  if(!c){c={id:id('case',key),personId:p.id,service:svc,source:'CRM باستانی',owner:'ثبت نشده',responsible:'ثبت نشده',leadId:null,consultation:{},sheetData:{},workflowTasks:{consult:[false,false],preop:[false,false]},stage:d.stages[svc][0],appointmentIds:[],tasks:[],history:[],sourceRefs:[],emr:{identity:{}}};s.cases.push(c);cases.set(key,c);}
  c.emr||={identity:{}};c.emr.identity||={};
  if(p.nationalCode)c.emr.identity.nationalCode=p.nationalCode;
  let j=journeyOf.get(key);if(!j){j={id:id('journey',key),personId:p.id,service:svc,source:c.source,owner:c.owner,leadId:c.leadId,appointmentIds:[]};s.journeys.push(j);journeyOf.set(key,j);}
  return c;
 }
 const crm=x.crm;
 const known=v=>{const text=norm(v).replace(/▼+$/,'').trim();return ['','-','—','–','ثبت نشده','null','None'].includes(text)?'':text;};
 // Create identities before matching appointments and tasks to admissions.
 for(const kind of ['reception-list','surgery-appointments','doctor-appointments','club-history'])for(const r of crm[kind]||[]){person(r);raw(r,kind);}
 const appointments=[];
 const sheetGuess=new Map();for(const a of s.appointments)if(a.imported&&!a.crmSource){const k=a.personId+'\u0001'+a.date+'\u0001'+a.service,g=sheetGuess.get(k);if(g)g.push(a);else sheetGuess.set(k,[a]);}
 for(const r of crm['doctor-appointments']||[]){
  const f=r.fields,p=person(r),hint=[known(f['سرویس و خدمات']),known(f['دیگر خدمات'])].filter(Boolean).join(' ')||r.departmentHint||'',svc=hint?service(hint):'unknown';
  if(!r.date){s.importIssues.push({kind:'crm_invalid_appointment_date',recordId:r.id});continue;}
  const time=digits(f['ساعت شروع']).match(/\d{1,2}:\d{2}/)?.[0]||'';
  // Replace only a sheet estimate of the same person's same-day visit. Other
  // genuine appointments, including different providers, remain independent.
  const old=(sheetGuess.get(p.id+'\u0001'+r.date+'\u0001'+svc)||[]).find(a=>a.imported&&!a.crmSource&&a.personId===p.id&&a.date===r.date&&a.service===svc);
  const a=old||{id:id('appointment',r.id),personId:p.id,leadId:null,history:[],sourceRefs:[]};
  Object.assign(a,{date:r.date,time,provider:f['پزشک']||'',department:r.departmentHint||f['سرویس و خدمات']||f['دیگر خدمات']||'',service:svc,category:hint?category(hint):'unknown',source:'CRM باستانی',owner:old?.owner||'پذیرش',recordedBy:f['نام کاربر']||'ثبت نشده',createdFrom:'reception',appointmentMode:'individual',groupId:null,status:f['وضعیت']==='ویزیت شده'?'arrived':f['وضعیت']==='کنسل شده'?'cancelled':f['وضعیت']==='مراجعه نشده'?'no_show':'booked',consultation:old?.consultation||{},sheetData:old?.sheetData||{},crmSource:r.id,imported:true,importedHistorical:true});
  if(a.status==='arrived'){const c=theCase(p,svc);a.caseId=c.id;if(!c.appointmentIds.includes(a.id))c.appointmentIds.push(a.id);refs(c,r.id);}
  const j=journeyOf.get(p.id+':'+svc);if(j){a.journeyId=j.id;if(!j.appointmentIds.includes(a.id))j.appointmentIds.push(a.id);}
  refs(a,r.id);a.history.push({at:at(r.date),text:'نوبت و وضعیت حضور از خروجی CRM وارد شد.'});if(!old)s.appointments.push(a);appointments.push(a);
 }
 // Admissions are encounters, not people: one patient may have multiple real
 // admissions on the same day. Never collapse them by name or date alone.
 const arrivedAt=new Map();for(const a of appointments){const k=a.personId+'\u0001'+a.date+'\u0001'+a.service,g=arrivedAt.get(k);if(g)g.push(a);else arrivedAt.set(k,[a]);}
 const receivedAppt=new Set(s.receptions.map(r=>r.appointmentId));
 for(const r of crm['reception-list']||[]){
  const f=r.fields,p=person(r),hint=f['بخش']+' '+f['خدمت'],svc=service(hint),c=theCase(p,svc);refs(c,r.id);
  if(!r.date){s.importIssues.push({kind:'crm_invalid_reception_date',recordId:r.id});continue;}
  const matches=(arrivedAt.get(p.id+'\u0001'+r.date+'\u0001'+svc)||[]).filter(a=>a.personId===p.id&&a.date===r.date&&a.service===svc&&a.status==='arrived'&&!receivedAppt.has(a.id));
  let a=matches.length===1?matches[0]:null;
  if(!a){a={id:id('appointment',r.id),personId:p.id,caseId:c.id,date:r.date,time:'',provider:f['پزشک']||'',department:f['بخش']||'',service:svc,category:category(hint),source:'پذیرش CRM',owner:c.owner,recordedBy:f['نام کاربر']||'ثبت نشده',createdFrom:'reception',appointmentMode:'individual',status:'arrived',leadId:c.leadId,consultation:{},sheetData:{},history:[],sourceRefs:[],crmSource:r.id,imported:true,importedHistorical:true,receptionOnly:true};s.appointments.push(a);}
  a.caseId=c.id;refs(a,r.id);if(!c.appointmentIds.includes(a.id))c.appointmentIds.push(a.id);
  c.crmPatientId=f['شماره پرونده'];c.emr.identity={...c.emr.identity,nationalCode:f['کد ملی']||c.emr.identity.nationalCode,gender:f['جنسیت']||'',job:f['شغل']||'',city:f['شهر']||'',region:f['استان']||'',tag:f['برچسب']||''};
  c.crmAdmission={number:f['شماره پذیرش'],fileNumber:f['شماره پرونده'],department:f['بخش'],service:f['خدمت'],provider:f['پزشک'],note:f['توضیحات']};
  c.history.push({at:at(r.date),text:'پذیرش و صورتحساب از CRM وارد شد.'});
  const rec={id:id('reception',r.id),caseId:c.id,appointmentId:a.id,visit:f['مراجعه قبلی']?'ویزیت پیگیری':'اولین مراجعه',insurance:f['بیمه پایه / اصلی']||'ثبت نشده',supplementary:f['بیمه تکمیلی']?'دارد':'ثبت نشده',profile:{gender:f['جنسیت']||'',city:f['شهر']||'',job:f['شغل']||''},at:at(r.date),crmSource:r.id,sourceRefs:[r.id],importedHistorical:true,invoice:null};s.receptions.push(rec);receivedAppt.add(rec.appointmentId);
  s.csvReceptionBills.push({sourceId:r.id,receptionId:rec.id,appointmentId:a.id,personId:p.id,date:r.date,service:f['خدمت']||f['بخش'],fields:f});
 }
 for(const r of crm['surgery-appointments']||[]){
  const f=r.fields,p=person(r),c=theCase(p,'surgery');refs(c,r.id);
  // A recorded actual date is stronger evidence than "appointment approved".
  const actual=r.actualDate||'',date=r.date;if(!date){s.importIssues.push({kind:'crm_invalid_surgery_date',recordId:r.id});continue;}
  // شیت اتاق قوتی مرجع شمارش عمل است؛ ردیف CRM همان عمل (همان پرونده، فاصلهٔ کمتر از ۲۰ روز) را تکمیل می‌کند و تکراری نمی‌سازد.
  const near=a=>a.caseId===c.id&&Math.abs((Date.parse(a.date)||0)-(Date.parse(date)||0))<=35*864e5;
  let op=s.surgeries.find(a=>near(a)&&!a.crmSource)||s.surgeries.find(a=>near(a));
  // نوبت عمل CRM بدون ردیف اتاق قوتی و بدون تاریخ واقعی: عمل جدید ساخته نمی‌شود؛ برای بررسی ثبت می‌شود.
  if(!op&&(actual||date<String(d.now()).slice(0,10))&&s.surgeries.some(a=>a.ghoutiRoom)){s.importIssues.push({kind:'crm_surgery_not_in_room',recordId:r.id});continue;}
  if(!op){op={id:id('surgery',r.id),caseId:c.id,date,sourceRefs:[],crmOnly:true};s.surgeries.push(op);}
  // «شرح عمل» متن آزاد است (گاهی نام و یادداشت دارد)؛ فقط نوع عمل از آن برداشته می‌شود و متن خام در یادداشت پرونده می‌ماند.
  const crmType=t=>{t=norm(t);return /مینی|mini/i.test(t)?'مینی بای‌پس':/اسلیو ?پلاس|sleeve ?plus/i.test(t)?'اسلیوپلاس':/اسلیو|sleeve/i.test(t)&&/کیسه|کوله/.test(t)?'اسلیو/کیسه صفرا':/اسلیو|sleeve/i.test(t)?'اسلیو':/بای ?پس|bypass|rygb/i.test(t)?'مینی بای‌پس':/فتق|هرنی|hernia/i.test(t)?'فتق':/کیسه|کوله|chole/i.test(t)?'کیسه صفرا':'';};
  if(known(f['شرح عمل']))op.crmNote=known(f['شرح عمل']);
  Object.assign(op,{type:(op.crmSource||!op.type||op.type==='ثبت نشده'?'':op.type)||crmType(f['شرح عمل'])||known(op.type)||'ثبت نشده',location:op.location||c.room?.['بیمارستان']||'ثبت نشده',status:!op.crmOnly&&op.status?(actual&&op.status==='planned'&&!op.needsRoomMatch?'completed':op.status):/کنسل/.test(f['وضعیت'])?'cancelled':actual?'completed':'planned',supportOwner:c.room?.['پشتیبان']||'تعیین نشده',at:at(date),crmSource:r.id,imported:true,importedHistorical:true});if(actual)op.actualDate=actual;
  refs(op,r.id);c.room||={};if(op.crmOnly||!c.room['نوبت عمل'])c.room['نوبت عمل']=date;if(!c.room['نوع عمل']||op.crmOnly)c.room['نوع عمل']=op.type;c.importedCoordinatorRecord=true;c.importedReportedStatus=f['وضعیت'];
  if(!d.surgeryTypes.includes(op.type))d.surgeryTypes.push(op.type);if(op.status==='completed')c.stage='عمل شده';
  s.surgeryDays.push(date);
 }
 s.surgeryDays=[...new Set(s.surgeryDays)];
 // Original column order and duplicate titles remain distinct.
 for(const [key,word] of [['melika','ملیکا'],['ima','ایما']]){
  const project=x.columns.find(c=>c.project.includes('برنامه ویزیت')&&c.project.includes(word))?.project;
  if(project)s.supportBoardTemplates[key]={project,columns:x.columns.filter(c=>c.project===project).map(c=>({id:c.board_id,name:c.board_title}))};
 }
 for(const t of x.tasks){
  const f=t.fields,candidates=[...new Set(t.phones.flatMap(p=>phonePeople.get(p)||[]))];
  const p=candidates.length===1?candidates[0]:null;
  const patientViews=['supportvisits','consults','ccsalmani','ccmohseni','ccampoule','nutrition','preopcheck','hospital','doctor','appointments','beautyconsult'];
  const c=p&&patientViews.includes(t.view)?theCase(p,t.view==='ccampoule'?'ampoule':t.view==='beautyconsult'?'beauty':'surgery'):null;
  const task={...t,personId:p?.id||null,caseId:c?.id||null,linkStatus:c?'phone_key':'manual_review_no_key',status:t.done?'done':'open',history:[],importedHistorical:true};s.importedWork.push(task);
  // کارت میزیتو به‌صورت خام به پرونده و رکورد لید وصل نمی‌شود (کارت‌های گروهی و نامرتبط بالای پرونده می‌آمدند)؛ فقط نگاشت ساخت‌یافتهٔ زیر.
  if(c&&t.view==='supportvisits'&&/برنامه ویزیت/.test(f.project)){
   const template=f.project.includes('ملیکا')?'melika':'ima',columns=s.supportBoardTemplates[template]?.columns||[],matches=columns.map((v,i)=>norm(v.name)===norm(f.board)?i:-1).filter(i=>i>=0);
   const own=norm(f.assignee+' '+f.board),owner=own.includes('خوش سرور')?'خوش‌سرور':own.includes('ذاکری')?'غفاری':own.includes('غفاری')?'غفاری':'تعیین نشده';if(owner!=='تعیین نشده'&&!d.supportOwners.includes(owner))d.supportOwners.push(owner);
   s.supportBoardRecords.push({id:t.id,taskId:t.id,caseId:c.id,template,column:matches.length===1?matches[0]:-1,owner,dueDate:t.dueDate||null,title:f.title,notes:f.notes,checklist:t.checks,done:t.done});
  }
  if(c&&['ccsalmani','ccmohseni','consults','nutrition'].includes(t.view)){
   if(t.view==='nutrition')s.nutritionVisits.push({id:t.id,key:t.id,personId:p.id,caseId:c.id,leadId:c.leadId||'',group:'online',from:f.project,note:f.notes,dueDate:t.dueDate||'',scheduled:!!t.dueDate,payment:/پرداخت شده/.test(norm(f.board))?'paid':'unpaid',status:/ویزیت شده|انجام شده/.test(norm(f.board))||t.done?'visited':'open',sixMonth:/۶ ماه|6 ماه/.test(f.board),createdAt:at(t.date),history:[],sourceRefs:[t.id],importedHistorical:true});
   else if(/مشاوره|ویزیت.*[اآ]نلاین/.test(f.board+' '+f.project))s.consults.push({id:t.id,personId:p.id,leadId:c.leadId||'',type:/مالی/.test(f.board)?'finance':/غیر حضوری|غیرحضوری/.test(f.board)?'remote':'surgeon',from:f.project,owner:/مالی|قوتی|غیر حضوری|غیرحضوری/.test(f.board)?'قوتی':'دکتر ایرانمنش',date:t.dueDate||'',note:f.notes,status:t.done?'done':'open',createdAt:at(t.date),history:[],sourceRefs:[t.id],importedHistorical:true});
  }
 }
 for(const r of crm['club-history']||[]){const p=person(r);s.csvClubHistory.push({...r,personId:p.id});}
 const casesOf=new Map();for(const c of s.cases){const g=casesOf.get(c.personId);if(g)g.push(c);else casesOf.set(c.personId,[c]);}
 for(const kind of ['factors','accounting-receipts','accounting-costs-payments','sanads'])for(const r of crm[kind]||[]){
  const p=identity.get(r.identityKey);if(!p)continue;r.personId=p.id;raw(r,kind);
  for(const c of casesOf.get(p.id)||[])refs(c,r.id);
 }
 // All imported histories (including legacy sheet records) are exempt from
 // generating retroactive notifications, rewards or accounting movements.
 for(const key of ['leads','appointments','receptions','surgeries','followups','consults','nutritionVisits','supportLogs'])for(const r of s[key]||[])r.importedHistorical=true;
 s.csvImportVersion=x.version;
 s.csvImportCounts={appointments:appointments.length,receptions:s.csvReceptionBills.length,surgeries:(crm['surgery-appointments']||[]).length,tasks:s.importedWork.length,linkedTasks:s.importedWork.filter(t=>t.caseId).length};
}

function hydrateAbanCsvFinance(d, fin) {
 const numeric=v=>{const t=String(v??'').replace(/[۰-۹]/g,c=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(c)).replace(/[٠-٩]/g,c=>'٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/[,٬\s]/g,'');return t!==''&&Number.isSafeInteger(Number(t))?Number(t):null;};
 for(const r of d.state.csvReceptionBills||[]){
  if(fin.data.bills.some(b=>b.crmSource===r.sourceId))continue;
  const f=r.fields,payable=numeric(f['مبلغ صورتحساب']),paid=numeric(f['مبلغ پرداختی']),remaining=numeric(f['مانده بدهی']);
  if([payable,paid,remaining].some(n=>n===null)){d.state.importIssues.push({kind:'crm_incomplete_bill_amount',recordId:r.sourceId});continue;}
  const insurance=(numeric(f['سهم بیمه پایه / اصلی'])||0)+(numeric(f['سهم بیمه تکمیلی'])||0);
  fin.data.bills.push({id:'bill-'+r.sourceId,crmSource:r.sourceId,appointmentId:r.appointmentId,patientId:r.personId,date:r.date,payable,paid,remaining,gross:payable,center:numeric(f['تخفیف مرکز'])||0,fromDoctor:numeric(f['تخفیف پزشک'])||0,festival:numeric(f['تخفیف جشنواره'])||0,shares:[],payments:[],rows:[{service:{id:'service-'+r.sourceId,name:r.service,sectionId:'crm-external'},price:payable,net:payable,insurance,qty:1}],at:r.date+'T12:00:00Z',sourceRefs:[r.sourceId],importedHistorical:true,externalLedger:true});
 }
 // These source totals are not journal lines. Re-posting them alongside the
 // original reception receipts/factors would count the same money twice.
 return fin.data.bills.filter(b=>b.externalLedger).length;
}

function attachAbanWorkToCase(d, task) {
 const s=d.state,c=s.cases.find(c=>c.id===task.caseId);if(!c)throw Error('پرونده را انتخاب کنید.');
 for(const other of s.cases)if(other.id!==c.id)other.sourceRefs=(other.sourceRefs||[]).filter(id=>id!==task.id);
 c.sourceRefs||=[];if(!c.sourceRefs.includes(task.id))c.sourceRefs.push(task.id);
 const p=d.people.find(p=>p.id===c.personId);task.personId=p.id;task.linkStatus='manually_linked';
 const record={id:task.id,file:'میزیتو · آبان ۱۴۰۵',tab:task.fields.project,stage:'mizito',sourceRow:task.sourceRow,name:p.name,phone:p.phone,caseKey:p.importKey||p.id,linkStatus:'phone_key',fields:Object.entries(task.fields).map(([header,value],i)=>({column:String(i),header,value,classification:'F'})),matchedDates:{}};
 const index=s.sourceRecords.findIndex(r=>r.id===task.id);if(index>=0)s.sourceRecords[index]=record;else s.sourceRecords.push(record);
 const old=s.supportBoardRecords.findIndex(r=>r.id===task.id);if(old>=0)s.supportBoardRecords.splice(old,1);
 if(task.view==='supportvisits'&&/برنامه ویزیت/.test(task.fields.project)){
  const template=task.fields.project.includes('ملیکا')?'melika':'ima',columns=s.supportBoardTemplates[template]?.columns||[];
  const matches=columns.map((v,i)=>(task.boardId?v.id===task.boardId:v.name===task.fields.board)?i:-1).filter(i=>i>=0);
  s.supportBoardRecords.push({id:task.id,taskId:task.id,caseId:c.id,template,column:matches.length===1?matches[0]:-1,owner:'تعیین نشده',dueDate:task.dueDate||null,title:task.fields.title,notes:task.fields.notes,checklist:task.checks,done:task.done});
 }
 for(const list of [s.consults||[],s.nutritionVisits||[]]){const row=list.find(r=>r.id===task.id);if(row){row.caseId=c.id;row.personId=p.id;row.note=task.fields.notes;}}
 return c;
}

// Explicit local operator confirmation; names are never used as an automatic join.
function linkImportedCase(demo,caseId,personId){
 const source=demo.state.cases.find(c=>c.id===caseId),person=demo.people.find(p=>p.id===personId);
 if(!source||!person||!person.phone||!['phone_key','name_match','name_similar'].includes(person.linkStatus))throw Error('پرونده و شخص دارای کلید تماس معتبر را انتخاب کنید.');
 if(source.personId===personId)return source;
 const oldPerson=source.personId,target=demo.state.cases.find(c=>c.personId===personId&&c.service===source.service);
 const sourceLead=demo.state.leads.find(l=>l.personId===oldPerson&&l.service===source.service),targetLead=demo.state.leads.find(l=>l.personId===personId&&l.service===source.service);
 if(sourceLead&&targetLead)throw Error('هر دو پرونده لید مستقل دارند؛ ابتدا تعارض مسئول و لید را تعیین تکلیف کنید.');
 if(target){
  if(source.room&&target.room&&['نوع عمل','نوبت عمل','بیمارستان','پشتیبان'].some(k=>source.room[k]&&target.room[k]&&source.room[k]!==target.room[k]))throw Error('اطلاعات قوتی دو پرونده تعارض دارد؛ ادغام انجام نشد.');
  if(demo.state.surgeries.some(s=>s.caseId===source.id&&s.status!=='cancelled')&&demo.state.surgeries.some(s=>s.caseId===target.id&&s.status!=='cancelled'))throw Error('هر دو پرونده برنامهٔ عمل دارند؛ ابتدا برنامه‌ها را تعیین تکلیف کنید.');
 }
 const result=target||source,fromJourney=demo.state.journeys.find(j=>j.personId===oldPerson&&j.service===source.service),toJourney=demo.state.journeys.find(j=>j.personId===personId&&j.service===source.service);
 if(target){
  for(const key of ['room','roomSourceDate','importedSurgeryMonth','importedReportedStatus'])if(target[key]===undefined&&source[key]!==undefined)target[key]=source[key];
  target.importedCoordinatorRecord ||=source.importedCoordinatorRecord;target.importedOperationRecord ||=source.importedOperationRecord;
  target.sourceRefs=[...new Set([...(target.sourceRefs||[]),...(source.sourceRefs||[])])];target.appointmentIds=[...new Set([...target.appointmentIds,...source.appointmentIds])];target.history.push(...source.history);
  demo.state.cases.splice(demo.state.cases.indexOf(source),1);
 }
 result.personId=personId;result.manuallyLinked=true;
 if(targetLead){result.leadId=targetLead.id;result.owner=targetLead.owner;result.source=targetLead.source;result.consultation={...targetLead.consultation};}
 for(const name of ['supportLogs','surgeries','followups','receptions','visitors','appointments'])for(const entry of demo.state[name])if(entry.caseId===caseId){entry.caseId=result.id;if('personId' in entry)entry.personId=personId;}
 for(const entry of demo.state.appointments)if(entry.personId===oldPerson&&entry.service===source.service){entry.personId=personId;if(toJourney)entry.journeyId=toJourney.id;}
 if(sourceLead)sourceLead.personId=personId;
 if(fromJourney&&toJourney){toJourney.appointmentIds=[...new Set([...toJourney.appointmentIds,...fromJourney.appointmentIds])];demo.state.journeys.splice(demo.state.journeys.indexOf(fromJourney),1);}
 else if(fromJourney)fromJourney.personId=personId;
 demo.state.importLinks ||= [];demo.state.importLinks.push({caseId:result.id,sourceRefs:[...(source.sourceRefs||[])],confirmedAt:demo.now()});
 result.history.push({at:demo.now(),text:'تطبیق دستی پرونده با تأیید کاربر در محیط آزمایشی انجام شد.'});return result;
}

// یک بیمار = یک پرونده (درخواست مدیر ۱۴۰۵/۰۹/۲۶): ورودی‌های بی‌شماره یا تکراری با نام کامل یکسان، اگر شمارهٔ موبایل یا کد ملی
// متفاوت نداشته باشند، یک نفر می‌شوند و هر خدمت (آمپول، جراحی، زیبایی…) فقط یک مسیر در همان پرونده دارد.
// هم‌نام‌هایی که دو شمارهٔ متفاوت دارند خودکار یکی نمی‌شوند و فقط شمرده می‌شوند تا کارشناس بررسی کند.
const personAlias = new Map(), caseAlias = new Map(), journeyAlias = new Map();
const aliasOf = (m, id) => { let x = id, n = 0; while (m.has(x) && n++ < 20) x = m.get(x); return x; };
function unifyPeople(demo, extraRoots = []) {
 const st = demo.state, people = demo.people;
 const key = s => String(s || "").replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/[ً-ٰٟ]/g, "").replace(/[\s‌‏‎‌.,،-]+/g, " ").trim();
 const tel = s => { const d = String(s || "").replace(/[۰-۹]/g, c => "۰۱۲۳۴۵۶۷۸۹".indexOf(c)).replace(/\D/g, ""); return d.length >= 10 ? d.slice(-10) : ""; };
 const arrays = []; const seen = new Set();
 const addArrays = obj => { for (const v of Object.values(obj || {})) if (Array.isArray(v) && !seen.has(v)) { seen.add(v); arrays.push(v); } };
 addArrays(st); for (const r of extraRoots) addArrays(r);
 const refs = new Map(); for (const a of arrays) for (const x of a) if (x && typeof x === "object" && x.personId) refs.set(x.personId, (refs.get(x.personId) || 0) + 1);
 const groups = new Map();
 for (const p of people) { const k = key(p.name); if (k.split(" ").length < 2 || k.length < 6 || /ثبت نشده|نامشخص|بدون نام/.test(k)) continue; (groups.get(k) || groups.set(k, []).get(k)).push(p); }
 const personMap = new Map(); let review = 0;
 for (const list of groups.values()) {
  if (list.length < 2) continue;
  const phones = new Set(list.map(p => tel(p.phone)).filter(Boolean)), codes = new Set(list.map(p => String(p.nationalCode || "").trim()).filter(Boolean));
  if (phones.size > 1 || codes.size > 1) { review++; continue; }
  list.sort((a, b) => (personAlias.has(a.id) - personAlias.has(b.id)) || (!!tel(b.phone) - !!tel(a.phone)) || ((refs.get(b.id) || 0) - (refs.get(a.id) || 0)));
  const keep = list[0];
  for (const o of list.slice(1)) {
   for (const f of ["phone", "phone2", "nationalCode", "birthDate", "address", "gender", "city", "province"]) if (!keep[f] && o[f]) keep[f] = o[f];
   if (o.id === keep.id || aliasOf(personAlias, keep.id) === o.id) continue;
   personMap.set(o.id, keep.id); personAlias.set(o.id, keep.id);
  }
  if (keep.linkStatus && keep.linkStatus !== "phone_key") keep.linkStatus = tel(keep.phone) ? "phone_key" : "name_unified";
 }
 // شناسه‌های قدیمی (این دور و دورهای قبل، مثلاً ثبت ذخیره‌شده‌ای که هنوز به پروندهٔ تکراری اشاره دارد) به پروندهٔ اصلی برمی‌گردند.
 if (!personMap.size && !personAlias.size) return { people: 0, cases: 0, review };
 for (const a of arrays) for (const x of a) if (x && typeof x === "object" && personAlias.has(x.personId)) x.personId = aliasOf(personAlias, x.personId);
 // هر خدمت یک پرونده: پروندهٔ دارای عمل/اتاق قوتی/بیشترین نوبت می‌ماند و بقیه در آن ادغام می‌شوند.
 const caseMap = new Map(), byKey = new Map();
 const weight = c => (st.surgeries.some(s => s.caseId === c.id && s.status !== "cancelled") ? 1000 : 0) + (c.room ? 100 : 0) + (st.receptions.some(r => r.caseId === c.id) ? 50 : 0) + (c.appointmentIds?.length || 0);
 for (const c of st.cases) (byKey.get(c.personId + "|" + c.service) || byKey.set(c.personId + "|" + c.service, []).get(c.personId + "|" + c.service)).push(c);
 for (const list of byKey.values()) {
  if (list.length < 2) continue; list.sort((a, b) => (caseAlias.has(a.id) - caseAlias.has(b.id)) || weight(b) - weight(a)); const keep = list[0];
  const last = c => (c.history || []).reduce((m, h) => String(h.at || "") > m ? String(h.at || "") : m, "");
  for (const o of list.slice(1)) {
   // فیلد خالی پر می‌شود؛ در اختلاف، ثبت تازه‌تر (آخرین سابقه) می‌ماند تا ویرایش‌های ذخیره‌شده گم نشوند.
   const newer = last(o) > last(keep);
   for (const [k, v] of Object.entries(o)) if (!["id", "personId", "service", "appointmentIds", "sourceRefs", "history"].includes(k) && v !== undefined && v !== null && v !== "" && (keep[k] === undefined || keep[k] === null || keep[k] === "" || newer)) keep[k] = v;
   keep.appointmentIds = [...new Set([...(keep.appointmentIds || []), ...(o.appointmentIds || [])])];
   keep.sourceRefs = [...new Set([...(keep.sourceRefs || []), ...(o.sourceRefs || [])])];
   keep.history = [...(keep.history || []), ...(o.history || [])].sort((x, y) => String(x.at || "").localeCompare(String(y.at || "")));
   if (aliasOf(caseAlias, keep.id) !== o.id) { caseMap.set(o.id, keep.id); caseAlias.set(o.id, keep.id); }
  }
 }
 const jMap = new Map(), jKey = new Map();
 for (const j of st.journeys || []) (jKey.get(j.personId + "|" + j.service) || jKey.set(j.personId + "|" + j.service, []).get(j.personId + "|" + j.service)).push(j);
 for (const list of jKey.values()) { if (list.length < 2) continue; list.sort((a, b) => (journeyAlias.has(a.id) - journeyAlias.has(b.id)) || (b.appointmentIds?.length || 0) - (a.appointmentIds?.length || 0)); const keep = list[0];
  for (const o of list.slice(1)) { keep.appointmentIds = [...new Set([...(keep.appointmentIds || []), ...(o.appointmentIds || [])])]; jMap.set(o.id, keep.id); journeyAlias.set(o.id, keep.id); } }
 for (const a of arrays) for (const x of a) if (x && typeof x === "object") { if (caseAlias.has(x.caseId)) x.caseId = aliasOf(caseAlias, x.caseId); if (journeyAlias.has(x.journeyId)) x.journeyId = aliasOf(journeyAlias, x.journeyId); }
 const drop = (arr, ids) => { for (let i = arr.length - 1; i >= 0; i--) if (ids.has(arr[i].id)) arr.splice(i, 1); };
 drop(st.cases, caseAlias); if (st.journeys) drop(st.journeys, journeyAlias); drop(people, personAlias);
 demo.dedupeImported?.();
 return { people: personMap.size, cases: caseMap.size, review };
}
// داده‌ی بخش‌های دیگر که به شناسهٔ بیمار یا پرونده اشاره دارند (در زمان اجرا همه تعریف شده‌اند).
function unifyRoots() { return [typeof fin === "object" ? fin.data : null, typeof beauty === "object" ? beauty.data : null, typeof club === "object" ? club.data : null, typeof intake === "object" ? intake.data : null, typeof inbox === "object" ? inbox.data : null].filter(Boolean); }
