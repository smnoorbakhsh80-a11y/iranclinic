"use strict";
// فرم پذیرش مطابق CRM و صورتحساب نمونه.

const rf = id => byId(`demo-reception-${id}`);
const faNumber = n => Number(n).toLocaleString("fa-IR");
const receptionPaymentMethods = ["ثبت نشده", "نقدی", "کارتخوان", "کارت‌به‌کارت", "ودیعه", "اقساط", "طرف حساب", "ترکیبی"];
const insuranceStates = ["ثبت نشده", "دارد", "ندارد"];
// فهرست بیمه‌ها (۱۴۰۵/۰۹/۲۱): پایه؛ تکمیلی و سازمانی در یک فهرست با دو گروه.
const INSURANCE_BASIC = ["تأمین اجتماعی", "بیمه سلامت ایران", "خدمات درمانی نیروهای مسلح", "خدمات درمانی کارکنان دولت"];
const INSURANCE_SUPP = ["ایران", "آسیا", "دانا", "البرز", "دی", "سامان", "پارسیان", "پاسارگاد", "کوثر", "ملت", "معلم", "سینا", "رازی", "نوین", "کارآفرین", "ما", "سرمد", "تعاون", "تجارت نو", "آرمان", "میهن", "حکمت صبا", "حافظ", "ایران معین", "آتیه‌سازان حافظ", "کمک‌رسان ایران (SOS)", "درمانت"];
const INSURANCE_ORG = ["صنعت نفت", "بانک مرکزی", "بانک ملی", "بانک ملت", "بانک صادرات", "بانک تجارت", "بانک سپه", "بانک رفاه", "بانک مسکن", "بانک کشاورزی", "بانک توسعه صادرات", "شهرداری تهران", "صداوسیما", "هواپیمایی هما", "هواپیمایی آسمان", "ایران‌خودرو", "سایپا", "مجلس شورای اسلامی"];
function fillInsuranceLists() {
  const fill = (sel, groups) => { const cur = sel.value; sel.replaceChildren(...["ثبت نشده", "ندارد"].map(v => new Option(v, v)));
    for (const [label, list] of groups) { const g = document.createElement("optgroup"); g.label = label; g.append(...list.map(v => new Option(v, v))); sel.append(g); }
    if ([...sel.options].some(o => o.value === cur)) sel.value = cur; };
  fill(rf("insurance"), [["بیمهٔ پایه", INSURANCE_BASIC]]);
  fill(rf("supplementary"), [["بیمهٔ تکمیلی", INSURANCE_SUPP], ["بیمهٔ سازمانی", INSURANCE_ORG]]);
}
// بخش‌ها و خدمت‌های پذیرش از تعریف حسابداری (یک منبع، با قیمت ریالی و کالای مصرفی)؛ بخش‌های زیبایی از CRM/زیبایی می‌مانند.
const RECEPTION_SECTION_IDS = ["s-surgery", "s-therapy", "s-ampoule", "s-nutrition", "s-surgery-post", "s-products"];
let clinicCatalogKey = "";
function applyClinicServiceCatalog(force = false) {
  if (typeof fin !== "object" || !fin.sections) return;
  // فقط وقتی تعریف خدمت‌ها عوض شده دوباره ساخته می‌شود.
  const key = fin.services.map(x => `${x.id}:${x.active ? 1 : 0}:${x.priceFree}`).join("|") + "#" + demo.receptionCatalog.departments.map(d => d.name).join("|");
  if (!force && key === clinicCatalogKey) return;
  const cat = demo.receptionCatalog, beauty = cat.departments.filter(d => /زیبایی|لیزر|پوست/.test(d.name));
  const secs = RECEPTION_SECTION_IDS.map(id => fin.sections.find(s => s.id === id)).filter(Boolean);
  for (const k of Object.keys(cat.services)) if (!beauty.some(d => d.name === k)) delete cat.services[k];
  for (const sec of secs) cat.services[sec.name] = fin.services.filter(x => x.sectionId === sec.id && x.active).map(sv => ({ name: sv.name, code: sv.code || "", price: sv.priceFree, financeServiceId: sv.id, doctorName: sv.doctorId ? partyName(sv.doctorId) : "" }));
  cat.departments.splice(0, cat.departments.length, ...secs.map(s => ({ code: s.code, name: s.name })), ...beauty);
  // فهرست «بخش» فرم با همین تعریف یکی بماند (فرم پیش از حسابداری ساخته می‌شود).
  const sel = rf("department"), names = cat.departments.map(d => d.name);
  if (sel && [...sel.options].map(o => o.value).join("|") !== names.join("|")) options(sel, names, names.includes(sel.value) ? sel.value : names[0]);
  clinicCatalogKey = fin.services.map(x => `${x.id}:${x.active ? 1 : 0}:${x.priceFree}`).join("|") + "#" + cat.departments.map(d => d.name).join("|");
}
// مرحلهٔ مراجعه خودکار از بخش و خدمت: قبل از عمل، مرحلهٔ بعد از عمل از نام خدمت، و شمارهٔ تزریق آمپول.
function receptionVisitStage() {
  const dept = rf("department").value, svc = rf("service").value, a = demo.state.appointments.find(x => x.id === rf("appointment").value);
  if (/قبل از عمل/.test(dept)) return "قبل از عمل";
  if (/بعد از عمل/.test(dept)) return `بعد از عمل · ${svc.replace(/^ویزیت (گروهی )?/, "").replace(/ (اختصاصی|حضوری|آنلاین)$/, "") || "پیگیری"}`;
  if (/آمپول/.test(dept) && a) {
    const c = demo.state.cases.find(x => x.id === a.caseId), prior = demo.state.receptions.filter(r => r.caseId === a.caseId && /آمپول/.test(r.profile?.department || "")).length;
    return `تزریق شمارهٔ ${faNumber(Math.max(prior, c?.doses?.length || 0) + 1)}`;
  }
  return "";
}
function syncVisitStage() {
  const stage = receptionVisitStage(), sel = rf("visit");
  if (!stage) { if (sel.dataset.auto) { sel.querySelector("option[data-auto]")?.remove(); delete sel.dataset.auto; sel.selectedIndex = 0; } return; }
  let o = sel.querySelector("option[data-auto]"); if (!o) { o = new Option(stage, stage); o.dataset.auto = "1"; sel.prepend(o); }
  o.value = o.textContent = stage; sel.value = stage; sel.dataset.auto = "1";
}
// بخش هر خدمت از فهرست فعلی پذیرش (بعد از CRM: «تزریق آمپول» به‌جای «آمپول»)، نه نام ثابت.
const departmentByService = new Proxy({}, { get: (_, k) => { const re = { surgery: /جراحی/, ampoule: /آمپول/, beauty: /زیبایی/, nutrition: /تغذیه/ }[k]; return re ? (demo.receptionCatalog.departments.find(d => re.test(d.name))?.name || { surgery: "جراحی", ampoule: "آمپول", beauty: "زیبایی", nutrition: "تغذیه" }[k]) : undefined; } });
let receptionDefaultsFor = null;
function fileNumber(c) { return faNumber(demo.state.cases.indexOf(c) + 1); }
function bmiText(weight, height) {
  const w = Number(weight), h = Number(height);
  return w > 0 && h > 0 ? faNumber((w / ((h / 100) ** 2)).toFixed(1)) : "—";
}
function initReceptionForm() {
  const catalog = demo.receptionCatalog;
  options(rf("gender"), catalog.genders);
  options(rf("discount"), catalog.discounts);
  options(rf("referrer"), ["ثبت نشده", "مراجع قبلی", "معرف سازمانی"]);
  options(rf("reason"), ["مشاوره جراحی", "ویزیت تغذیه", "آمپول", "زیبایی", "پیگیری پس از عمل"]);
  options(rf("province"), ["ثبت نشده", "تهران", "سایر استان‌ها"]);
  options(rf("visit"), ["اولین مراجعه", "ویزیت پیگیری"]);
  fillInsuranceLists();
  applyClinicServiceCatalog();
  options(rf("department"), catalog.departments.map(d => d.name));
  // خدمت فقط فهرست کشویی ساده است (بدون کادر جست‌وجو).
  rf("service").dataset.search = "off";
  options(rf("doctor"), catalog.doctors.map(d => d.name));
  options(rf("assistant"), catalog.assistants.map(d => d.name));
  options(rf("device"), catalog.devices.map(d => d.name));
  options(rf("inv-method"), receptionPaymentMethods);
  options(rf("inv-desk"), catalog.cashDesks);
  options(rf("inv-terminal"), catalog.terminals);
  options(rf("inv-counterparty"), catalog.counterparties);
  for (const id of ["weight", "height"]) rf(id).addEventListener("input", syncReceptionDerived);
  rf("department").addEventListener("change", () => { syncReceptionServices(); rf("doctor").value = catalogDoctorFor(rf("department").value) || ""; syncVisitStage(); syncReceptionDerived(); });
  rf("service").addEventListener("change", () => {
    syncAdditionalReceptionServices(); syncVisitStage();
    const item = (demo.receptionCatalog.services[rf("department").value] || []).find(s => s.name === rf("service").value);
    if (item?.doctorName && [...rf("doctor").options].some(x => x.value === item.doctorName)) rf("doctor").value = item.doctorName;
  });
  for (const id of ["service", "doctor", "assistant", "device"]) rf(id).addEventListener("change", syncReceptionDerived);
  for (const input of document.querySelectorAll("#demo-reception-form [data-invoice]")) input.addEventListener("input", syncReceptionDerived);
  for (const [flag, area] of [["flag-surgery", "surgery-history"], ["flag-meds", "meds"]]) rf(flag).addEventListener("change", () => { rf(area).disabled = !rf(flag).checked; });
  // The two insurance check boxes and the insurance selects describe the same fact; keep them in step.
  for (const [box, select] of [["cover-social", "insurance"], ["cover-supp", "supplementary"]]) {
    // نام بیمه (از فهرست CRM) یعنی پوشش دارد؛ «ثبت نشده» و «ندارد» یعنی ندارد.
    const has = v => !["ثبت نشده", "ندارد", ""].includes(v);
    rf(box).addEventListener("change", () => { if (rf(box).checked && !has(rf(select).value)) rf(select).value = [...rf(select).options].find(o => has(o.value))?.value || "ثبت نشده"; if (!rf(box).checked) rf(select).value = "ثبت نشده"; });
    rf(select).addEventListener("change", () => { rf(box).checked = has(rf(select).value); });
  }
}
function catalogDoctorFor(dept, preferred) {
  const doctors = demo.receptionCatalog.doctors;
  if (doctors.some(d => d.name === preferred)) return preferred;
  const specialty = /زیبایی/.test(dept) ? /زیبایی|پوست/ : /تغذیه/.test(dept) ? /تغذیه/ : /جراح/;
  return doctors.find(d => specialty.test(d.specialty || ""))?.name || (/زیبایی|تغذیه/.test(dept) ? undefined : doctors.find(d => d.name === "دکتر ایرانمنش")?.name) || doctors[0]?.name;
}
function mergeCustomReceptionServices(dept) {
  if (!dept || typeof fin !== "object") return;
  if (!/زیبایی|لیزر|پوست/.test(dept)) { applyClinicServiceCatalog(); return; }
  const serviceKey = text => String(text || "").replace(/ي/g,"ی").replace(/ك/g,"ک").replace(/[\s‌]+/g," ").trim();
  const rows = demo.receptionCatalog.services[dept] ||= [];
  const section = fin.sections.find(x => serviceKey(x.name) === serviceKey(dept) || (x.id === "s-ampoule" && /آمپول/.test(dept)));
  if (!section) return;
  const names = new Set(rows.map(x => serviceKey(x.name)));
  for (const sv of fin.services.filter(x => x.custom && x.sectionId === section.id && x.active)) if (!names.has(serviceKey(sv.name))) {
    rows.push({name:sv.name,code:sv.code,price:sv.priceFree,financeServiceId:sv.id,doctorName:sv.doctorId ? partyName(sv.doctorId) : ""});
    names.add(serviceKey(sv.name));
  }
}
function syncReceptionServices(selected, additional = []) {
  mergeCustomReceptionServices(rf("department").value);
  const dept = rf("department").value;
  const names = (demo.receptionCatalog.services[dept] || []).map(s => s.name);
  options(rf("service"), names, selected);
  options(rf("services"), names);
  for (const opt of rf("services").options) opt.selected = additional.includes(opt.value);
  // «خدمت‌های دیگر» فقط در زیبایی؛ بقیهٔ بخش‌ها یک خدمت انتخابی دارند.
  const extra = rf("services").closest("label"); if (extra) extra.hidden = !/زیبایی|لیزر|پوست/.test(dept);
  syncAdditionalReceptionServices();
}
function syncAdditionalReceptionServices() {
  for (const opt of rf("services").options) {
    opt.disabled = opt.hidden = opt.value === rf("service").value;
    if (opt.disabled) opt.selected = false;
  }
}
function collectInvoice() {
  return {
    paymentMethod: rf("inv-method").value, amount: rf("inv-amount").value, centerDiscount: rf("inv-center-discount").value, doctorDiscount: rf("inv-doctor-discount").value, festivalDiscount: rf("inv-festival-discount").value,
    cash: rf("inv-cash").value, card: rf("inv-card").value, deposit: rf("inv-deposit").value, installment: rf("inv-installment").value,
    counterpartyPayment: rf("inv-counterparty-payment").value, referrerPoints: rf("inv-points").value, cashDesk: rf("inv-desk").value, terminal: rf("inv-terminal").value,
    counterparty: rf("inv-counterparty").value, cardRef: rf("inv-card-ref").value, note: rf("inv-note").value,
  };
}
function syncReceptionDerived() {
  const catalog = demo.receptionCatalog;
  const department = catalog.departments.find(d => d.name === rf("department").value);
  const service = (catalog.services[rf("department").value] || []).find(s => s.name === rf("service").value);
  const doctor = catalog.doctors.find(d => d.name === rf("doctor").value);
  const assistant = catalog.assistants.find(d => d.name === rf("assistant").value);
  const device = catalog.devices.find(d => d.name === rf("device").value);
  const isBeauty = /زیبایی/.test(department?.name || "");
  for (const id of ["department-code", "service-code", "doctor-code", "doctor-specialty"]) rf(id).closest("label")?.setAttribute("hidden", "");
  for (const id of ["assistant", "assistant-code", "assistant-specialty", "device", "device-serial", "device-max", "device-used"]) { const label = rf(id).closest("label"); if (label) label.hidden = !isBeauty; }
  rf("department-code").value = department?.code || "";
  rf("service-code").value = service?.code || "";
  rf("doctor-code").value = doctor?.code || "";
  rf("doctor-specialty").value = doctor?.specialty || "";
  const rate = isBeauty && typeof pyReceptionRate === "function" ? pyReceptionRate(doctor?.name) : 0;
  rf("per-case").value = rate ? faNumber(rate) : "";
  rf("per-case").closest("label").hidden = !rate;
  rf("assistant-code").value = assistant?.code || "";
  rf("assistant-specialty").value = assistant?.specialty || "";
  rf("device-serial").value = device?.serial || "";
  rf("device-max").value = device?.maxMinutes ? `${faNumber(device.maxMinutes)} دقیقه` : "";
  rf("device-used").value = device?.maxMinutes ? `${faNumber(0)} دقیقه` : "";
  rf("bmi").value = bmiText(rf("weight").value, rf("height").value);
  const out = rf("inv-remaining"), note = byId("demo-reception-inv-message");
  try {
    const invoice = demo.computeInvoice(collectInvoice());
    out.value = faNumber(invoice.remaining); out.classList.toggle("bt-debt", invoice.remaining > 0);
    note.textContent = ""; note.classList.remove("warning");
  } catch (error) {
    out.value = "—"; out.classList.remove("bt-debt"); note.textContent = error.message; note.classList.add("warning");
  }
}
function receptionDefaults(force = false) {
  const a = demo.state.appointments.find(a => a.id === rf("appointment").value);
  rf("save").disabled = !a || a.status !== "arrived" || demo.state.receptions.some(r => r.appointmentId === a.id);
  const key = a?.id || "";
  if (!force && key && receptionDefaultsFor === key) { syncReceptionDerived(); return; }
  receptionDefaultsFor = key;
  const c = a && demo.state.cases.find(c => c.id === a.caseId);
  const emr = c?.emr || {}, med = c?.medical || {}, ident = emr.identity || {};
  const [first = "", ...rest] = (a ? person(a.personId) : "").split(" ");
  rf("file-no").value = c ? fileNumber(c) : "";
  const identityPerson=a&&demo.people.find(p=>p.id===a.personId);
  rf('mobile').value=identityPerson?.phone||'';rf('national').value=ident.nationalCode||identityPerson?.nationalCode||'';rf('birth').value=(ident.birthDate||identityPerson?.birthDate)?jalaliText(ident.birthDate||identityPerson.birthDate):'';

  rf("first-name").value = first; rf("last-name").value = rest.join(" ");
  rf("source").value = a?.source || "";
  rf("date").value = timestamp(demo.now());
  rf("gender").value = ident.gender || "ثبت نشده";
  rf("referrer").value = "ثبت نشده"; rf("discount").value = "بدون تخفیف";
  rf("reason").value = a ? appointmentServiceLabel(a) : "مشاوره جراحی";
  rf("province").value = "ثبت نشده";
  rf("city").value = ident.city || ""; rf("job").value = ident.job || ""; rf("region").value = ident.region || "";
  rf("visit").value = c && c.appointmentIds.length > 1 ? "ویزیت پیگیری" : "اولین مراجعه";
  if (!rf("visit").value) rf("visit").selectedIndex = 0;
  rf("height").value = emr["قد"] || a?.consultation?.height || ""; rf("weight").value = emr["وزن"] || a?.consultation?.weight || "";
  rf("flag-bloodfat").checked = med["چربی خون"] === "دارد"; rf("flag-allergy").checked = med["حساسیت"] === "دارد";
  rf("flag-diabetes").checked = med["دیابت"] === "دارد"; rf("flag-heart").checked = emr["بیماری قلبی"] === "دارد";
  rf("tag").value = ident.tag || "";
  const surgeryText = emr["شرح سابقه جراحی"] || "", meds = med["داروهای مصرفی"] || "";
  rf("flag-surgery").checked = med["سابقه جراحی"] === "دارد" || !!surgeryText; rf("surgery-history").value = surgeryText; rf("surgery-history").disabled = !rf("flag-surgery").checked;
  rf("flag-meds").checked = !!meds; rf("meds").value = meds; rf("meds").disabled = !rf("flag-meds").checked;
  rf("special-disease").value = emr["شرح بیماری خاص"] || ""; rf("surgery-goal").value = med["هدف مراجعه"] || ""; rf("address").value = ident.address||identityPerson?.address||"";
  rf("insurance").value = a?.consultation?.insurance || "ثبت نشده"; rf("supplementary").value = a?.consultation?.supplementary || "ثبت نشده";
  for (const id of ["insurance", "supplementary"]) if (!rf(id).value) rf(id).value = "ثبت نشده";
  rf("cover-social").checked = !["ثبت نشده", "ندارد", ""].includes(rf("insurance").value); rf("cover-supp").checked = !["ثبت نشده", "ندارد", ""].includes(rf("supplementary").value);
  const cat = a ? appointmentCategory(a) : "", postop = ["postop", "supportvisit"].includes(cat), therapy = cat === "therapeutic";
  const deptName = postop ? demo.receptionCatalog.departments.find(d => /بعد از عمل/.test(d.name))?.name : therapy ? demo.receptionCatalog.departments.find(d => d.name === "درمانی")?.name : null;
  rf("department").value = deptName || (cat === "nutrition" ? departmentByService.nutrition : departmentByService[a?.service] || demo.receptionCatalog.departments[0]?.name || ""); syncReceptionServices();
  const doctor = catalogDoctorFor(rf("department").value, a?.provider);
  if (doctor) rf("doctor").value = doctor;
  rf("assistant").selectedIndex = 0; rf("device").selectedIndex = 0;
  for (const input of document.querySelectorAll("#demo-reception-form [data-invoice]")) input.value = "0";
  rf("inv-method").selectedIndex = 0; rf("inv-desk").selectedIndex = 0; rf("inv-terminal").selectedIndex = 0; rf("inv-counterparty").selectedIndex = 0; rf("inv-card-ref").value = ""; rf("inv-note").value = "";
  syncVisitStage();
  rf("person-context").textContent = a ? `${person(a.personId)} · ${a.source} · ${a.owner}${a.requestedServices?.length ? " · خدمت‌های درخواستی: " + a.requestedServices.join("، ") : ""}` : "مراجع حاضرشده انتخاب نشده است.";
  syncReceptionDerived();
}
function collectReceptionProfile() {
  const profile = {
    reason: rf("reason").value, doctor: rf("doctor").value, province: rf("province").value, referrer: rf("referrer").value,
    gender: rf("gender").value, discount: rf("discount").value, department: rf("department").value, service: rf("service").value, assistant: rf("assistant").value, device: rf("device").value,
    city: rf("city").value, job: rf("job").value, region: rf("region").value, tag: rf("tag").value, specialDisease: rf("special-disease").value, surgeryGoal: rf("surgery-goal").value,
    height: rf("height").value, weight: rf("weight").value,
    diabetes: rf("flag-diabetes").checked, bloodFat: rf("flag-bloodfat").checked, allergy: rf("flag-allergy").checked, heart: rf("flag-heart").checked, hasSurgery: rf("flag-surgery").checked,
    services: [...rf("services").selectedOptions].map(opt => opt.value),
    invoice: collectInvoice(),
  };
  // A text box that is switched off is not sent, so it cannot blank what an earlier visit recorded.
  if (rf("flag-surgery").checked) profile.surgeryHistory = rf("surgery-history").value;
  if (rf("flag-meds").checked) profile.meds = rf("meds").value;
  if (!/زیبایی/.test(profile.department)) { delete profile.assistant; delete profile.device; }
  return profile;
}

// اصلاح خدمت اصلی، خدمت‌های دیگر و پزشک یک پذیرش ثبت‌شده (زیبایی و جراحی)؛ پرونده زیبایی و فهرست پذیرش‌شده‌ها هر دو همین را دارند.
function receptionServiceForm(receptions, statusId) {
  const editable = receptions.filter(r => demo.receptionCatalog.services[r.profile?.department]?.length);
  if (!editable.length) return null;
  const visitOf = r => demo.state.appointments.find(a => a.id === r.appointmentId);
  const area = el("details", undefined, "bt-section"), f = el("form", undefined, "bt-form"), g = el("div", undefined, "bt-grid");
  const which = field(g, "نوبت پذیرش", finSel(editable.map(r => [r.id, dateLabel(visitOf(r)?.date, visitOf(r)?.time)]), editable.at(-1).id));
  const main = field(g, "خدمت اصلی", el("select")), doc = field(g, "پزشک", el("select")), extra = field(g, "خدمت‌های دیگر", el("select"));
  extra.multiple = true; extra.size = 3;
  const hideMain = () => { for (const o of extra.options) { o.hidden = o.disabled = o.value === main.value; if (o.disabled) o.selected = false; } };
  const load = () => {
    const r = editable.find(x => x.id === which.value), names = demo.receptionCatalog.services[r.profile.department].map(x => x.name);
    options(main, names, r.profile.service); options(extra, names);
    for (const o of extra.options) o.selected = (r.profile.services || []).includes(o.value);
    options(doc, demo.receptionCatalog.doctors.map(d => d.name), r.profile.doctor); hideMain();
  };
  which.addEventListener("change", load); main.addEventListener("change", hideMain); load();
  f.addEventListener("submit", e => { e.preventDefault(); guarded(statusId, () => {
    demo.editBeautyReception(which.value, { service: main.value, services: [...extra.selectedOptions].map(x => x.value), doctor: doc.value });
    storeSoon(); message(statusId, "خدمت پذیرش ذخیره شد. اگر مبلغ عوض شده، «اصلاح مالی پذیرش» را هم ثبت کنید.");
  }); });
  f.append(g, submitButton("ذخیرهٔ خدمت پذیرش")); area.append(el("summary", "اصلاح خدمت و پزشک پذیرش"), f);
  if (!byId(statusId)) { const p = el("p", "", "data-message"); p.id = statusId; p.setAttribute("role", "status"); area.append(p); }
  return area;
}
