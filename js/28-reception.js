"use strict";
// فرم پذیرش مطابق CRM و صورتحساب نمونه.

const rf = id => byId(`demo-reception-${id}`);
const faNumber = n => Number(n).toLocaleString("fa-IR");
const receptionPaymentMethods = ["ثبت نشده", "نقدی", "کارتخوان", "کارت‌به‌کارت", "ودیعه", "اقساط", "طرف حساب", "ترکیبی"];
const insuranceStates = ["ثبت نشده", "دارد", "ندارد"];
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
  options(rf("insurance"), insuranceStates);
  options(rf("supplementary"), insuranceStates);
  options(rf("department"), catalog.departments.map(d => d.name));
  options(rf("doctor"), catalog.doctors.map(d => d.name));
  options(rf("assistant"), catalog.assistants.map(d => d.name));
  options(rf("device"), catalog.devices.map(d => d.name));
  options(rf("inv-method"), receptionPaymentMethods);
  options(rf("inv-desk"), catalog.cashDesks);
  options(rf("inv-terminal"), catalog.terminals);
  options(rf("inv-counterparty"), catalog.counterparties);
  for (const id of ["weight", "height"]) rf(id).addEventListener("input", syncReceptionDerived);
  rf("department").addEventListener("change", () => { syncReceptionServices(); rf("doctor").value = catalogDoctorFor(rf("department").value) || ""; syncReceptionDerived(); });
  rf("service").addEventListener("change", () => {
    syncAdditionalReceptionServices();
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
  const dept = rf("department").value;
  mergeCustomReceptionServices(dept);
  const names = (demo.receptionCatalog.services[dept] || []).map(s => s.name);
  options(rf("service"), names, selected);
  options(rf("services"), names);
  for (const opt of rf("services").options) opt.selected = additional.includes(opt.value);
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
  rf("height").value = emr["قد"] || a?.consultation?.height || ""; rf("weight").value = emr["وزن"] || a?.consultation?.weight || "";
  rf("flag-bloodfat").checked = med["چربی خون"] === "دارد"; rf("flag-allergy").checked = med["حساسیت"] === "دارد";
  rf("flag-diabetes").checked = med["دیابت"] === "دارد"; rf("flag-heart").checked = emr["بیماری قلبی"] === "دارد";
  rf("tag").value = ident.tag || "";
  const surgeryText = emr["شرح سابقه جراحی"] || "", meds = med["داروهای مصرفی"] || "";
  rf("flag-surgery").checked = med["سابقه جراحی"] === "دارد" || !!surgeryText; rf("surgery-history").value = surgeryText; rf("surgery-history").disabled = !rf("flag-surgery").checked;
  rf("flag-meds").checked = !!meds; rf("meds").value = meds; rf("meds").disabled = !rf("flag-meds").checked;
  rf("special-disease").value = emr["شرح بیماری خاص"] || ""; rf("surgery-goal").value = med["هدف مراجعه"] || ""; rf("address").value = ident.address||identityPerson?.address||"";
  rf("insurance").value = a?.consultation?.insurance || "ثبت نشده"; rf("supplementary").value = a?.consultation?.supplementary || "ثبت نشده";
  rf("cover-social").checked = !["ثبت نشده", "ندارد", ""].includes(rf("insurance").value); rf("cover-supp").checked = !["ثبت نشده", "ندارد", ""].includes(rf("supplementary").value);
  rf("department").value = a && appointmentCategory(a) === "nutrition" ? departmentByService.nutrition : departmentByService[a?.service] || "جراحی"; syncReceptionServices();
  const doctor = catalogDoctorFor(rf("department").value, a?.provider);
  if (doctor) rf("doctor").value = doctor;
  rf("assistant").selectedIndex = 0; rf("device").selectedIndex = 0;
  for (const input of document.querySelectorAll("#demo-reception-form [data-invoice]")) input.value = "0";
  rf("inv-method").selectedIndex = 0; rf("inv-desk").selectedIndex = 0; rf("inv-terminal").selectedIndex = 0; rf("inv-counterparty").selectedIndex = 0; rf("inv-card-ref").value = ""; rf("inv-note").value = "";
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
