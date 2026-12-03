"use strict";
// فهرست‌های فرم پذیرش دقیقاً مثل CRM (ClinicReceptions/New، ۱۴۰۵/۰۹/۰۵): بخش‌ها و ۱۴۴ خدمت با قیمت، پزشک، دستیار، دستگاه،
// صندوق، کارتخوان، ۳۷۹ طرف حساب، روش آشنایی، معرف پرسنل، علت مراجعه، استان، شهر، منطقه، مرحلهٔ مراجعه و برچسب.
// منبع: /api/crm-reception-spec (بدون دادهٔ بیمار؛ فقط بعد از ورود). قیمت خدمت ریال است و اگر مبلغ صورتحساب خالی باشد پر می‌شود.

function applyCrmReceptionSpec(spec) {
  const cat = demo.receptionCatalog, F = spec.full_dropdowns || {}, L = spec.lookups || {};
  const rows = list => (Array.isArray(list) ? list.slice(1) : []).filter(r => Array.isArray(r) && r.some(v => String(v || "").trim() && v !== "خالی"));
  const clean = v => String(v ?? "").replace(/\s+/g, " ").trim();
  const opts = (key, first) => [...new Set((F[key] || []).map(clean).filter(v => v && v !== "خالی" && !/^انتخاب/.test(v)))].concat([]).filter(Boolean);
  const set = (id, values, keep = true) => { const s = rf(id); if (!s || !values.length) return; const cur = s.value; if (s.tagName === "SELECT") { options(s, ["ثبت نشده", ...values.filter(v => v !== "ثبت نشده")], keep && values.includes(cur) ? cur : "ثبت نشده"); } else { let dl = byId(`dl-${id}`); if (!dl) { dl = document.createElement("datalist"); dl.id = `dl-${id}`; document.body.append(dl); s.setAttribute("list", dl.id); } dl.replaceChildren(...values.map(v => new Option(v))); } };

  const sections = rows(L.sections).map(([code, name]) => ({ code: clean(code), name: clean(name) }));
  if (sections.length) {
    cat.departments.splice(0, cat.departments.length, ...sections);
    const services = {};
    for (const [code, name, price, insurance, consumable, section] of rows(L.services)) {
      const sec = clean(section); if (!sec || !clean(name)) continue;
      (services[sec] ||= []).push({ code: clean(code), name: clean(name), price: Number(String(price || "").replace(/[^\d]/g, "")) || 0, insuranceShare: Number(String(insurance || "").replace(/[^\d]/g, "")) || 0, consumable: /✔|true|1|دارد/.test(String(consumable)) });
    }
    for (const k of Object.keys(cat.services)) delete cat.services[k];
    Object.assign(cat.services, services);
  }
  const docs = rows(L.doctors).map(([code, kind, name, specialty]) => ({ code: clean(code), name: clean(name), specialty: clean(specialty) || clean(kind) })).filter(d => d.name);
  if (docs.length) cat.doctors.splice(0, cat.doctors.length, ...docs);
  const techs = rows(L.technicians).map(([code, name, specialty]) => ({ code: clean(code), name: clean(name), specialty: clean(specialty) })).filter(d => d.name);
  if (techs.length) cat.assistants.splice(0, cat.assistants.length, { code: "", name: "بدون دستیار", specialty: "" }, ...techs);
  const devs = rows(L.devices).map(([name, serial, max]) => ({ name: clean(name), serial: clean(serial), maxMinutes: Number(max) || 0 })).filter(d => d.name);
  if (devs.length) cat.devices.splice(0, cat.devices.length, { serial: "", name: "بدون دستگاه", maxMinutes: 0 }, ...devs);
  const desks = opts("Cashbankname"), terms = opts("number"), parties = opts("AccountId");
  if (desks.length) cat.cashDesks.splice(0, cat.cashDesks.length, ...desks);
  // کارتخوان و طرف حساب: فهرست CRM + حساب‌هایی که از حسابداری CRM آمده‌اند (بدون تکرار).
  if (terms.length) cat.terminals.splice(0, cat.terminals.length, ...new Set([...terms, ...cat.terminals]));
  if (parties.length) cat.counterparties.splice(0, cat.counterparties.length, ...new Set([...parties, ...cat.counterparties]));
  cat.lists = { sources: opts("Introduction_id"), referrers: opts("ReferralFromDoctor_id"), reasons: opts("patient.ReasonReference"), provinces: opts("State_id"), cities: opts("City_id"), regions: opts("PatientLocation"), visits: opts("ReceptionType"), tags: opts("Labels_Id"), insurance: opts("Insurance_id"), supplementary: opts("SupplementaryInsurance_id") };

  // مقدارهایی که در پذیرش‌های واقعی CRM به‌کار رفته‌اند هم به فهرست اضافه می‌شوند (بدون ساختن گزینهٔ تازه).
  const used = col => [...new Set((demo.state.externalSources?.crm?.["reception-list"] || []).map(r => clean(r.fields?.[col])).filter(v => v && v !== "-"))];
  const merge = (list, col) => [...new Set([...list, ...used(col)])];
  cat.lists.sources = merge(cat.lists.sources, "روش آشنایی"); cat.lists.provinces = merge(cat.lists.provinces, "استان"); cat.lists.cities = merge(cat.lists.cities, "شهر"); cat.lists.regions = merge(cat.lists.regions, "محل زندگی");
  cat.lists.insurance = merge(cat.lists.insurance, "بیمه پایه / اصلی"); cat.lists.supplementary = merge(cat.lists.supplementary, "بیمه تکمیلی");
  set("insurance", cat.lists.insurance); set("supplementary", cat.lists.supplementary);
  set("source", cat.lists.sources); set("referrer", cat.lists.referrers); set("reason", cat.lists.reasons); set("province", cat.lists.provinces);
  set("city", cat.lists.cities); set("region", cat.lists.regions); set("visit", cat.lists.visits);
  options(rf("department"), cat.departments.map(d => d.name)); options(rf("doctor"), cat.doctors.map(d => d.name));
  options(rf("assistant"), cat.assistants.map(d => d.name)); options(rf("device"), cat.devices.map(d => d.name));
  options(rf("inv-desk"), cat.cashDesks); options(rf("inv-terminal"), cat.terminals); options(rf("inv-counterparty"), ["", ...cat.counterparties]);
  // فرم نوبت‌دهی هم همین بخش‌ها و پزشک‌ها را دارد (نام‌های قدیمی برای نوبت‌های ثبت‌شده می‌مانند).
  for (const [id, list] of [["demo-department", cat.departments.map(d => d.name)], ["demo-provider", [...new Set(["دکتر ایرانمنش", ...cat.doctors.map(d => d.name)])]]]) { const sel = byId(id); if (sel && list.length) { const cur = sel.value; options(sel, list, list.includes(cur) ? cur : list[0]); } }
  if (typeof syncReceptionServices === "function") syncReceptionServices();
  if (typeof syncReceptionDerived === "function") syncReceptionDerived();
  return { sections: sections.length, services: Object.values(cat.services).flat().length, doctors: docs.length, counterparties: cat.counterparties.length };
}

// قیمت خدمت CRM: انتخاب خدمت، مبلغ صورتحساب خالی را با تعرفهٔ همان خدمت پر می‌کند.
document.addEventListener("change", e => {
  if (e.target?.id !== "demo-reception-service") return;
  const s = (demo.receptionCatalog.services[rf("department").value] || []).find(x => x.name === rf("service").value), amount = rf("inv-amount");
  if (s?.price && amount && !String(amount.value).replace(/\D/g, "")) { amount.value = typeof formatRial === "function" ? formatRial(String(s.price)) : String(s.price); amount.dispatchEvent(new Event("input", { bubbles: true })); }
});

async function loadCrmReceptionSpec() {
  try { const r = await fetch("/api/crm-reception-spec", { credentials: "same-origin", cache: "no-store" }); if (!r.ok) return null; return applyCrmReceptionSpec(await r.json()); } catch { return null; }
}
