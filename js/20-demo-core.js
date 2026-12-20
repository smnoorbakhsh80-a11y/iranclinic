"use strict";
// وضعیت مشترک دمو (demo، todayISO، بیمار و مسیر باز) و قطعه‌های پایه (el، options، action، message، renderHistory).

let clockOffset=0;
const demo = createClinicDemo(()=>new Date(Date.now()+clockOffset));
demo.state.financeWorkflow=true;
const byId = id => document.getElementById(id);
const statusLabels = { recorded:"سابقهٔ نوبت؛ نیازمند بررسی", booked: "رزروشده", arrived: "حاضرشده", no_show: "عدم مراجعه", cancelled: "لغوشده" };
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
const part = kind => today.find(p => p.type === kind).value;
const todayISO = `${part("year")}-${part("month")}-${part("day")}`;
let editingId = null;
let selectedCaseId = null;
let bookingLeadId = null;let bookingCaseId=null;
let selectedJourneyId = null;
let contextJourneyId = null;
function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}
function options(select, values, selected) {
  select.replaceChildren(...values.map(value => {
    const option = el("option", typeof value === "string" ? value : value.name);
    option.value = typeof value === "string" ? value : value.id;
    option.selected = option.value === selected;
    return option;
  }));
}
let peopleIndex=null,peopleIndexHead=null;
function person(id){if(!peopleIndex||peopleIndex.size!==demo.people.length||peopleIndexHead!==demo.people[0]){peopleIndex=new Map(demo.people.map(p=>[p.id,p]));peopleIndexHead=demo.people[0];}return (peopleIndex.get(id)||peopleIndex.get(typeof personAlias!=='undefined'?personAlias.get(id):''))?.name||'نام ثبت نشده';}
// جست‌وجوی لید با شناسه از نمایه (نه پیمایش همهٔ لیدها برای هر ردیف).
let leadIndex = null, leadIndexArr = null, leadIndexN = -1;
function leadById(id) { const a = demo.state.leads; if (leadIndexArr !== a || leadIndexN !== a.length) { leadIndex = new Map(a.map(l => [l.id, l])); leadIndexArr = a; leadIndexN = a.length; } return leadIndex.get(id); }
// قالب‌بندی تاریخ یک‌بار ساخته می‌شود؛ ساختن Intl برای هر ردیف در فهرست‌های هزارتایی کند است.
const FMT_DAY = new Intl.DateTimeFormat("fa-IR-u-ca-persian", { dateStyle: "medium", timeZone: "Asia/Tehran" });
const FMT_CLOCK = new Intl.DateTimeFormat("fa-IR", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Tehran" });
const FMT_STAMP = new Intl.DateTimeFormat("fa-IR", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Tehran" });
function dateLabel(date, time) {
  const formatted = FMT_DAY.format(new Date(`${date}T12:00:00Z`));
  return `${formatted}، ساعت ${time}`;
}
// ساعت تهران یک لحظهٔ ثبت‌شده (ISO)، مثل «۱۰:۲۵».
function clockTime(iso) { return iso ? FMT_CLOCK.format(new Date(iso)) : ""; }
// زمان نوبت برای فهرست‌ها: ساعت نوبت، وگرنه ساعت ثبت حضور؛ هیچ‌وقت «ساعت» خالی.
function appointmentWhen(a) { const day = dateLabel(a.date, "").replace(/،\s*ساعت\s*$/, ""); return a.time ? `${day}، ساعت ${faDigits(a.time)}` : a.arrivedAt ? `${day}، حضور ${clockTime(a.arrivedAt)}` : `${day}، بدون ساعت`; }
function timestamp(iso) { return FMT_STAMP.format(new Date(iso)); }
function message(id, text, error = false) {
  const node = byId(id); node.textContent = text; node.classList.toggle("warning", error);
}
function action(text, callback, className = "refresh-button") {
  const button = el("button", text.replace(/\s*←\s*$/, ""), className); button.type = "button";
  button.addEventListener("click", callback); return button;
}
function renderHistory(items) {
  const list = el("ol", undefined, "demo-timeline");
  items.slice().reverse().forEach(item => { const row = el("li"); row.append(el("span", item.text), el("small", timestamp(item.at))); list.append(row); });
  return list;
}

// ── Rial amounts (تصمیم مدیر: همهٔ مالی به ریال): accepts «۱۵۰٬۰۰۰٬۰۰۰»، «۱۵۰.۰۰۰.۰۰۰»، «۱۵۰ میلیون»، «۱.۵ میلیارد»، «ریال».
// اگر کاربر «تومان» بنویسد، صریحاً ×۱۰ به ریال تبدیل می‌شود. Returns digits or "".
function parseRial(text) {
  let v = normalizeDigits(String(text ?? "")).replace(/[٬،,]/g, "").replace(/ریال/g, "").trim();
  if (!v) return "";
  const toman = /تومان|تومن/.test(v); v = v.replace(/تومان|تومن/g, "").trim();
  const unit = /میلیارد/.test(v) ? 1e9 : /میلیون/.test(v) ? 1e6 : /هزار/.test(v) ? 1e3 : 1;
  v = v.replace(/میلیارد|میلیون|هزار/g, "").replace(/\s+/g, "").replace(/٫/g, ".");
  if (unit === 1) v = v.replace(/\./g, "");
  if (!/^\d+(\.\d+)?$/.test(v)) throw new Error(`«${text}» مبلغ معتبر نیست؛ مثل ۱۵۰٬۰۰۰٬۰۰۰ یا ۱۵۰ میلیون بنویسید.`);
  const n = Math.round(Number(v) * unit * (toman ? 10 : 1));
  if (!Number.isSafeInteger(n) || n > 1e12) throw new Error("مبلغ بیش از حد مجاز است.");
  return String(n);
}
const formatRial = digits => digits === "" ? "" : Number(digits).toLocaleString("fa-IR");
// روی خروج از فیلد مبلغ را با جداکننده نشان می‌دهد؛ اگر نامعتبر بود فیلد را علامت می‌زند.
function moneyField(input) {
  input.inputMode = "text"; input.placeholder ||= "ریال؛ مثلاً ۱۵۰٬۰۰۰٬۰۰۰ یا ۱۵۰ میلیون";
  input.addEventListener("input", () => {
    if (!/^[0-9۰-۹٠-٩,٬]+$/.test(input.value)) return;
    const pos = input.selectionStart ?? input.value.length;
    const count = input.value.slice(pos).replace(/[,٬]/g, "").length;
    const digits = normalizeDigits(input.value).replace(/[,٬]/g, "");
    if (digits.length > 13) return;
    input.value = formatRial(digits);
    let at = input.value.length, rest = count;
    while (at && rest > 0) { if (!/[,٬]/.test(input.value[--at])) rest--; }
    input.setSelectionRange?.(at, at);
  });
  input.addEventListener("blur", () => { try { const d = parseRial(input.value); input.value = formatRial(d); input.removeAttribute("aria-invalid"); input.title = ""; } catch (e) { input.setAttribute("aria-invalid", "true"); input.title = e.message; } });
  return input;
}

// ── Persian dates for every filter and calendar ─────────────────────────────
// Stored values stay ISO (YYYY-MM-DD); people only ever see and type Jalali with Persian digits.
const faDigits = value => String(value).replace(/\d/g, d => "۰۱۲۳۴۵۶۷۸۹"[d]);
const jalaliText = iso => iso ? faDigits(sheetDate(iso)) : "";
const addDays = (iso, n) => new Date(new Date(`${iso}T12:00:00Z`).getTime() + n * 86400000).toISOString().slice(0, 10);
// فرد هر پرونده (نخستین پروندهٔ هم‌شناسه، همان نتیجهٔ cases.find)؛ برای حلقه‌هایی که پذیرش‌ها را به فرد می‌رسانند.
const personOfCaseMap = () => { const m = new Map(); for (const k of demo.state.cases) if (!m.has(k.id)) m.set(k.id, k.personId); return m; };
const jalaliMonthStartMemo = new Map();
const jalaliMonthStart = iso => { const key = sheetDate(iso).slice(0, 7); let out = jalaliMonthStartMemo.get(key); if (out === undefined) { const [y, m] = key.split("/"); out = parseSheetDate(`${y}/${m}/01`); jalaliMonthStartMemo.set(key, out); } return out; };
function jalaliMonthDays(startISO) {
  const days = [], key = sheetDate(startISO).slice(0, 7);
  for (let d = startISO; sheetDate(d).slice(0, 7) === key; d = addDays(d, 1)) days.push(d);
  return days;
}
const persianWeekday = iso => (new Date(`${iso}T12:00:00Z`).getUTCDay() + 1) % 7; // شنبه = ۰
const jalaliMonthName = iso => new Intl.DateTimeFormat("fa-IR-u-ca-persian", { month: "long", year: "numeric", timeZone: "Asia/Tehran" }).format(new Date(`${iso}T12:00:00Z`));
const rangePresets = [["today", "امروز"], ["yesterday", "دیروز"], ["week", "این هفته"], ["month", "این ماه"], ["last30", "۳۰ روز گذشته"], ["lastMonth", "ماه قبل"], ["all", "همهٔ تاریخ‌ها"], ["custom", "بازهٔ دلخواه"]];
function rangeFor(key) {
  const t = todayISO;
  if (key === "today") return { from: t, to: t };
  if (key === "yesterday") return { from: addDays(t, -1), to: addDays(t, -1) };
  if (key === "week") return { from: addDays(t, -persianWeekday(t)), to: t };
  if (key === "month") return { from: jalaliMonthStart(t), to: t };
  if (key === "last30") return { from: addDays(t, -29), to: t };
  if (key === "lastMonth") { const end = addDays(jalaliMonthStart(t), -1); return { from: jalaliMonthStart(end), to: end }; }
  return { from: "", to: "" };
}
const inRange = (iso, r) => !!iso && (!r.from || iso >= r.from) && (!r.to || iso <= r.to);
// One control: preset + «از» + «تا». `state` keeps {preset, from, to}; onChange re-renders the section.
function dateRangeControl(state, onChange, label = "بازهٔ تاریخ") {
  const box = el("div", undefined, "range-control");
  const pl = el("label", label), preset = el("select"); options(preset, rangePresets.map(([id, name]) => ({ id, name })), state.preset); pl.append(preset);
  const field = (text, key) => {
    const l = el("label", text), input = el("input"); input.inputMode = "numeric"; input.dataset.date = "1"; input.placeholder = state.preset === "all" ? "بدون محدودیت" : "۱۴۰۵/۰۸/۰۱"; input.value = jalaliText(state[key]);
    input.addEventListener("change", () => {
      try { state[key] = input.value.trim() ? parseSheetDate(input.value) : ""; state.preset = "custom"; input.classList.remove("invalid"); onChange(); }
      catch (e) { input.classList.add("invalid"); input.title = e.message; }
    });
    l.append(input); return l;
  };
  preset.addEventListener("change", () => { state.preset = preset.value; if (preset.value !== "custom") Object.assign(state, rangeFor(preset.value)); onChange(); });
  box.append(pl, field("از", "from"), field("تا", "to"));
  return box;
}
// A single Persian day with previous/next/today.
function dayControl(label, iso, onChange) {
  const box = el("div", undefined, "range-control day-control"), l = el("label", label), input = el("input");
  input.dataset.date = "1"; input.inputMode = "numeric"; input.value = jalaliText(iso); input.placeholder = "۱۴۰۵/۰۸/۲۵";
  input.addEventListener("change", () => { try { onChange(parseSheetDate(input.value) || todayISO); } catch (e) { input.classList.add("invalid"); input.title = e.message; } });
  l.append(input);
  box.append(action("روز قبل", () => onChange(addDays(iso, -1)), "text-button"), l, action("روز بعد", () => onChange(addDays(iso, 1)), "text-button"), action("امروز", () => onChange(todayISO), "text-button"));
  return box;
}

function importedSourceDetails(entity){
 const refs=entity.sourceRefs||[],rows=(demo.state.sourceRecords||[]).filter(r=>refs.includes(r.id));
 const details=el('details',undefined,'auto-fields imported-source');details.append(el('summary','اطلاعات کامل منبع و موارد نیازمند تطبیق'));
 for(const r of rows){details.append(el('h4',`${r.file} · ${r.tab} · ردیف ${faDigits(r.sourceRow)}`));if(['name_match','name_similar'].includes(r.linkStatus))details.append(el('p',r.linkStatus==='name_match'?'این ردیف شماره نداشت و با نام یکسان به این پرونده وصل شد؛ اگر اشتباه است اصلاح کنید.':'این ردیف شماره نداشت و با نام بسیار شبیه به این پرونده وصل شد؛ بررسی کنید.','data-message warning'));else if(r.linkStatus!=='phone_key'&&!entity.manuallyLinked)details.append(el('p','اتصال این ردیف به پرونده‌های دیگر هنوز به تطبیق نیاز دارد.','data-message'));
  details.append(dataTable(['فیلد','مقدار منبع'],r.fields.map(f=>[f.header,String(f.value)]),'مقداری ثبت نشده است.'));
 }
 if(demo.state.importedAban&&entity.personId&&entity.id.startsWith('aban-case')&&!entity.manuallyLinked){
  const label=el('label','اتصال به شخص موجود با شمارهٔ تماس معتبر'),select=el('select'),status=el('p',undefined,'data-message');
  options(select,[{id:'',name:'شخص درست را انتخاب کنید'},...demo.people.filter(p=>p.id!==entity.personId&&p.phone&&['phone_key','name_match','name_similar'].includes(p.linkStatus)).map(p=>({id:p.id,name:`${p.name} · ${p.phone}`}))]);label.append(select);
  const button=action('تأیید تطبیق این پرونده',()=>{try{const linked=linkImportedCase(demo,entity.id,select.value);selectedCaseId=linked.id;roomCaseId=linked.id;doctorsState.open=linked.id;contextJourneyId=journeyForCase(linked.id)?.id;renderAll();}catch(e){status.textContent=e.message;status.classList.add('warning');}},'text-button');details.append(label,button,status);
 }
 details.hidden=!rows.length;return details;
}

// Local Excel export: Open XML, inline strings (including phone numbers), no external service.
function makeExcelWorkbook(sheets){
 const encoder=new TextEncoder(),xml=value=>String(value??'').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
 const column=i=>{let s='';for(i++;i;i=Math.floor((i-1)/26))s=String.fromCharCode(65+(i-1)%26)+s;return s;};
 const moneyHeaders=new Set(['مبلغ (تومان)','هزینه اتاق عمل (تومان)','پرداخت تجهیزات (تومان)','مبلغ مالیات','بدهی بیمارستان','مالیات بیمارستان','سهم شرکت','جمع پرداخت طرف حساب','دریافت بانکی (تومان)','چک دریافتی (تومان)','مبلغ توافق جراحی (تومان)']);
 const cell=(value,header,ref)=>{const normalized=String(value??'').replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[,٬\s]/g,'');if((typeof value==='number'||moneyHeaders.has(header))&&/^-?\d+(?:\.\d+)?$/.test(normalized)&&Number.isFinite(Number(normalized)))return `<c r="${ref}"><v>${Number(normalized)}</v></c>`;return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xml(value)}</t></is></c>`;};
 const files=[],add=(name,value)=>files.push({name:encoder.encode(name),body:encoder.encode(value)}),names=new Set();
 const tabs=sheets.map((s,i)=>{let name=(s.name||'داده‌ها').replace(/[\\/?*\[\]:]/g,' ').slice(0,26)||'داده‌ها';const base=name;let suffix=1;while(names.has(name))name=base+' '+(++suffix);names.add(name);return {...s,name};});
 add('[Content_Types].xml','<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'+tabs.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')+'</Types>');
 add('_rels/.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>');
 add('xl/workbook.xml','<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>'+tabs.map((s,i)=>`<sheet name="${xml(s.name)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')+'</sheets></workbook>');
 add('xl/_rels/workbook.xml.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+tabs.map((_,i)=>`<Relationship Id="rId${i+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')+'</Relationships>');
 tabs.forEach((s,i)=>{const rows=[s.headers,...s.rows];add(`xl/worksheets/sheet${i+1}.xml`,'<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0" rightToLeft="1"><pane ySplit="1" topLeftCell="A2" state="frozen"/></sheetView></sheetViews><sheetData>'+rows.map((row,ri)=>`<row r="${ri+1}">`+row.map((v,ci)=>ri===0?`<c r="${column(ci)}1" t="inlineStr"><is><t>${xml(v)}</t></is></c>`:cell(v,s.headers[ci],column(ci)+(ri+1))).join('')+'</row>').join('')+`</sheetData><autoFilter ref="A1:${column(Math.max(s.headers.length-1,0))}${Math.max(rows.length,1)}"/></worksheet>`);});
 const crc=data=>{let n=0xffffffff;for(const b of data){n^=b;for(let i=0;i<8;i++)n=(n>>>1)^((n&1)?0xedb88320:0);}return (n^0xffffffff)>>>0;};
 const local=[],central=[];let offset=0,centralSize=0;
 for(const f of files){const checksum=crc(f.body),h=new Uint8Array(30),v=new DataView(h.buffer);v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint32(14,checksum,true);v.setUint32(18,f.body.length,true);v.setUint32(22,f.body.length,true);v.setUint16(26,f.name.length,true);local.push(h,f.name,f.body);const c=new Uint8Array(46),d=new DataView(c.buffer);d.setUint32(0,0x02014b50,true);d.setUint16(4,20,true);d.setUint16(6,20,true);d.setUint32(16,checksum,true);d.setUint32(20,f.body.length,true);d.setUint32(24,f.body.length,true);d.setUint16(28,f.name.length,true);d.setUint32(42,offset,true);central.push(c,f.name);centralSize+=c.length+f.name.length;offset+=h.length+f.name.length+f.body.length;}
 const end=new Uint8Array(22),e=new DataView(end.buffer);e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,centralSize,true);e.setUint32(16,offset,true);
 return new Blob([...local,...central,end],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
const dataToolState=new Map();
function enhanceActiveLists(){
 const view=document.querySelector('.view.active');if(!view)return;
 const normal=value=>normalizeDigits(String(value??'')).replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/\u200c/g,' ').replace(/\s+/g,' ').trim().toLowerCase();
 const cellValue=cell=>{if(!cell.querySelector('input,select,textarea,button,.data-tools,details'))return cell.textContent.trim();const copy=cell.cloneNode(true);for(const control of copy.querySelectorAll('input,select,textarea'))control.replaceWith(document.createTextNode(control.type==='checkbox'?(control.checked?'بله':'خیر'):control.tagName==='SELECT'?Array.from(control.selectedOptions).map(o=>o.textContent).join('، '):control.value));for(const n of copy.querySelectorAll('button:not(.row-open),.data-tools,details:not([open])'))n.remove();return copy.textContent.trim();};
 const visible=node=>{for(let p=node;p&&p!==view;p=p.parentElement)if(p.hidden||(p.tagName==='DETAILS'&&!p.open))return false;return true;};
 const people=new Map(demo.people.map(p=>[p.id,p])),leads=new Map(demo.state.leads.map(l=>[l.id,l])),cases=new Map(demo.state.cases.map(c=>[c.id,c]));
 const extras=node=>{const lead=leads.get(node.dataset.leadId),cc=cases.get(node.dataset.caseId),p=people.get(node.dataset.personId||lead?.personId||cc?.personId);return p?{'شماره تماس':p.phone||'','کد ملی':cc?.emr?.identity?.nationalCode||p.nationalCode||'','منبع':lead?.source||cc?.source||'','کال‌سنتر':lead?.owner||cc?.owner||''}:{};};
 const models=[];
 for(const table of view.querySelectorAll('table')){
  // جدول ریز (داخل ردیف بازشدهٔ جدول دیگر) جدا شمرده نمی‌شود؛ وگرنه باز کردن جزئیات یک سند تعداد را بالا می‌برد.
  if(!visible(table)||table.parentElement?.closest('table'))continue;const headers=Array.from(table.querySelector('thead tr')?.children||[]).map(n=>n.textContent.trim());if(!headers.length)continue;
  const indices=headers.map((h,i)=>!/^(حذف|عملیات|گزینه ها|گزینه‌ها|ثبت نتیجه)$/.test(h)?i:-1).filter(i=>i>=0),rows=[];
  for(const node of table.querySelectorAll('tbody >tr')){if(node.querySelector('td[colspan]')||node.children.length!==headers.length)continue;const values=Object.fromEntries(indices.map(i=>[headers[i]||'ستون '+(i+1),cellValue(node.children[i])])),extra=extras(node);for(const [k,v]of Object.entries(extra))if(!(k in values)&&v)values[k]=v;rows.push({node,values});}
  models.push({name:table.closest('fieldset')?.querySelector('legend')?.textContent||'فهرست '+(models.length+1),rows,headers:indices.map(i=>headers[i]),form:table.classList.contains('finance-editor')});
 }
 const cardSpecs=[['#booking-day .slot.booked','#booking-day'],['#demo-clinic-day-list article.clinic-time-card','#demo-clinic-day-list'],['#demo-appointments >article','#demo-appointments'],['#demo-doctor-records >article','#demo-doctor-records'],['#demo-support-logs .support-contact-record','#demo-support-logs'],['#support-visit-board .visit-card','#support-visit-board'],['#demo-provisional-visitors >article','#demo-provisional-visitors']];
 let byIdx=null;const idx=()=>byIdx||(byIdx={log:new Map(demo.state.supportLogs.map(x=>[x.id,x])),ap:new Map(demo.state.appointments.map(x=>[x.id,x])),su:new Map(demo.state.surgeries.map(x=>[x.id,x]))});
 for(const [selector,parent]of cardSpecs){const root=view.querySelector(parent);if(!root||!visible(root))continue;const rows=[];for(const node of view.querySelectorAll(selector)){const ix=idx(),log=ix.log.get(node.dataset.supportLogId);const a=ix.ap.get(node.dataset.appointmentId),s=ix.su.get(node.dataset.surgeryId),cc=cases.get(node.dataset.caseId||s?.caseId),p=people.get(node.dataset.personId||a?.personId||cc?.personId);let values=log?{'بیمار':p?.name,'شماره تماس':p?.phone,'پشتیبان':log.owner,'تاریخ':jalaliText(log.date),'نوع تماس':log.callType,'موضوع':log.category,'شرح تماس':log.note,'اقدام بعدی':log.nextAction,'ارجاع':log.referral,'نتیجه ارجاع':log.referralResult}:a?{'بیمار':p?.name,'شماره تماس':p?.phone,'تاریخ':jalaliText(a.date),'ساعت':a.time,'بخش':a.department,'خدمت':demo.services[a.service],'پزشک':a.provider,'ثبت‌کننده':a.recordedBy||a.owner,'وضعیت':statusLabels[a.status]}:s?{'بیمار':p?.name,'شماره تماس':p?.phone,'تاریخ عمل':jalaliText(s.date),'نوع عمل':s.type,'بیمارستان':s.location,'پشتیبان':s.supportOwner}: {'بیمار':p?.name||node.querySelector('.row-open,h3,h4')?.textContent,'شماره تماس':p?.phone,'اطلاعات':Array.from(node.querySelectorAll('p')).map(p=>p.textContent).join(' · '),'مرحله':node.closest('.visit-column,.support-unassigned')?.querySelector('h3')?.textContent};rows.push({node,values});}if(rows.length)models.push({name:titles[view.id.replace('view-','')]||'فهرست',rows});}
 for(const dl of view.querySelectorAll('.roadmap-block dl,.clinical-summary dl')){if(!visible(dl))continue;const rows=Array.from(dl.querySelectorAll('dt')).map(dt=>({node:dt,values:{'فیلد':dt.textContent,'مقدار':dt.nextElementSibling?.textContent||''},searchValues:{[dt.textContent]:dt.nextElementSibling?.textContent||''}}));if(rows.length)models.push({name:dl.closest('section')?.querySelector('h3')?.textContent||'خلاصه پرونده',rows,form:true});}
 const outputs=Array.from(view.querySelectorAll('.bt-field >output')).filter(visible).map(output=>{const node=output.parentElement,title=node.querySelector(':scope >span')?.textContent||'مقدار';return {node,values:{'فیلد':title,'مقدار':output.textContent},searchValues:{[title]:output.textContent}};});if(outputs.length)models.push({name:'اطلاعات ثبت‌شدهٔ پرونده',rows:outputs,form:true});
 const metrics=Array.from(view.querySelectorAll('.summary-card,.demo-metric,.metric-card,.kpi-card')).filter(n=>{n.hidden=false;return visible(n);}).map(node=>({node,values:{'شاخص':node.querySelector('.card-label,h3,span')?.textContent||'', 'مقدار':node.querySelector('strong')?.textContent||'', 'توضیح':node.querySelector('.card-foot,p,small')?.textContent||''}}));if(metrics.length)models.push({name:'شاخص‌های نمایش‌داده‌شده',rows:metrics,form:true}); // کارت خلاصه با جست‌وجو پنهان نمی‌شود (فقط برجسته)؛ وگرنه بعد از پاک کردن برنمی‌گشت
 let formFields=[];
 {for(const label of view.querySelectorAll('form label')){if(label.closest('.data-tools')||!visible(label))continue;const control=label.querySelector('input:not([type="hidden"]):not([type="password"]),select,textarea');if(!control)continue;const title=label.querySelector('span')?.textContent||label.firstChild?.textContent;const value=control.tagName==='SELECT'?Array.from(control.selectedOptions).map(o=>o.textContent).join('، '):control.type==='checkbox'?(control.checked?'بله':'خیر'):control.value;formFields.push({node:label,values:{'فیلد':title,'مقدار':value},searchValues:{[title]:value}});}if(formFields.length)models.push({name:'اطلاعات فرم',rows:formFields,form:true});}
 if(!models.length){const rows=Array.from(view.querySelectorAll('article.panel')).filter(visible).map(node=>({node,values:{'عنوان':node.querySelector('h2,h3,h4')?.textContent||'', 'اطلاعات':Array.from(node.querySelectorAll('p,li')).map(n=>n.textContent).join(' · ')}}));if(rows.length)models.push({name:titles[view.id.replace('view-','')]||'اطلاعات صفحه',rows});}
 let bar=view.querySelector(':scope >.data-tools');
 if(!bar){bar=el('div',undefined,'panel data-tools');const field=el('select'),search=el('input'),download=el('button','خروجی اکسل','refresh-button'),count=el('span',undefined,'muted');field.setAttribute('aria-label','فیلد جست‌وجو');field.className='data-field-search';search.placeholder='جست‌وجو…';search.className='data-query';search.setAttribute('aria-label','عبارت جست‌وجو');download.type='button';download.className+=' data-export';count.className='data-result-count';bar.append(labelled('جست‌وجو بر اساس',field),labelled('عبارت',search),download,count);const heading=view.querySelector(':scope >.section-heading');if(heading)heading.after(bar);else view.prepend(bar);}
 const state=dataToolState.get(view.id)||{field:'all',query:''};dataToolState.set(view.id,state);const select=bar.querySelector('select'),input=bar.querySelector('input'),count=bar.querySelector('.data-result-count'),button=bar.querySelector('button');
 const fields=[...new Set(models.flatMap(m=>[...(m.headers||[]),...m.rows.flatMap(r=>[...Object.keys(r.values),...Object.keys(r.searchValues||{})])]))].filter(Boolean),signature=JSON.stringify(fields);
 if(select.dataset.signature!==signature){options(select,[{id:'all',name:'همهٔ فیلدها'},...fields.map(name=>({id:name,name}))],fields.includes(state.field)?state.field:'all');select.dataset.signature=signature;state.field=select.value;}
 input.value=state.query;
 const apply=()=>{const q=normal(state.query);let total=0;for(const model of models)for(const row of model.rows){const hit=!q||Object.entries({...row.values,...row.searchValues}).some(([k,v])=>(state.field==='all'||state.field===k)&&normal(v).includes(q));row.match=hit;if(model.form){row.node.classList.toggle('field-search-match',!!q&&hit);}else row.node.hidden=!hit;if(hit)total++;}const text=faDigits(total)+' نتیجه';if(count.textContent!==text)count.textContent=text;button.disabled=!total;};
 input.oninput=()=>{state.query=input.value;apply();};select.onchange=()=>{state.field=select.value;apply();};button.onclick=()=>{const sheets=models.map(model=>{const rows=model.rows.filter(r=>r.match),headers=[...new Set(rows.flatMap(r=>Object.keys(r.values)))];return {name:model.name,headers,rows:rows.map(r=>headers.map(h=>r.values[h]??''))};}).filter(s=>s.rows.length);if(!sheets.length)return;const url=URL.createObjectURL(makeExcelWorkbook(sheets)),a=document.createElement('a');a.href=url;a.download=(titles[view.id.replace('view-','')]||'خروجی')+'-'+sheetDate(todayISO).replaceAll('/','-')+'.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);};apply();
 // نوار جست‌وجوی صفحه فقط جایی که فهرست یا جدول هست؛ برای بیمار، جست‌وجوی بالای صفحه (⌘K).
 bar.hidden=!models.some(m=>!m.form&&m.rows.length>1);input.placeholder='جست‌وجو در همین فهرست…';
}
