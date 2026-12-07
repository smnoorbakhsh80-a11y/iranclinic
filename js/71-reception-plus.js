"use strict";
// پذیرش (درخواست مدیر ۱۴۰۵/۰۹/۰۸): تاریخ تولد، نشانی، دارو و سابقهٔ جراحی اگر خالی بود قابل نوشتن؛ معرف از بیماران خودمان (جست‌وجو) یا دستی؛
// علت مراجعه چهار گزینه و خودکار از نوع نوبت؛ مرحلهٔ مراجعه از سابقهٔ پرونده؛ بیمهٔ پایه و تکمیلی «دارد / ندارد» و نوع بیمه؛
// تخفیفات و جشنواره و برچسب حذف.
const RECEPTION_REASONS = ["مشاوره جراحی", "آمپول", "درمانی", "ویزیت بعد عمل", "زیبایی"];
const reasonForAppointment = a => !a ? "مشاوره جراحی" : a.service === "beauty" ? "زیبایی" : a.category === "ampoule" || a.service === "ampoule" ? "آمپول" : a.category === "therapeutic" ? "درمانی" : ["postop", "supportvisit"].includes(a.category) ? "ویزیت بعد عمل" : "مشاوره جراحی";
{
  const hideField = id => { const l = rf(id)?.closest("label, .bt-field"); if (l) l.hidden = true; };
  hideField("discount"); hideField("tag");
  // معرف: کادر متن با پیشنهاد نام بیماران پرونده‌دار؛ select قدیمی پنهان می‌ماند.
  const oldRef = rf("referrer"), refBox = el("input"), list = el("datalist"); refBox.id = "demo-reception-referrer-text"; refBox.maxLength = 100; refBox.placeholder = "نام بیمار معرف را بنویسید یا انتخاب کنید"; refBox.setAttribute("aria-label", "نام معرف"); list.id = "reception-referrer-list"; refBox.setAttribute("list", list.id);
  if (oldRef) { oldRef.hidden = true; oldRef.after(refBox, list); }
  refBox.addEventListener("focus", () => { if (list.children.length) return; const names = [...new Set(demo.state.cases.map(c => person(c.personId)).filter(n => n && n.length > 1))].slice(0, 3000); for (const n of names) { const o = el("option"); o.value = n; list.append(o); } });
  // بیمه: دارد / ندارد + نوع بیمه
  for (const id of ["insurance", "supplementary"]) { const sel = rf(id), type = el("input"); if (!sel) continue; type.id = `demo-reception-${id}-type`; type.maxLength = 40; type.placeholder = "نوع بیمه (مثلاً تأمین اجتماعی)"; type.setAttribute("aria-label", `نوع ${id === "insurance" ? "بیمهٔ پایه" : "بیمهٔ تکمیلی"}`); type.hidden = true; sel.after(type); sel.addEventListener("change", () => { type.hidden = sel.value !== "دارد"; }); }
}
const setInsurance = (id, raw) => { const sel = rf(id), type = byId(`demo-reception-${id}-type`); options(sel, ["ثبت نشده", "دارد", "ندارد"]); const v = String(raw || ""); const has = v && !["ثبت نشده", "ندارد", "آزاد", "-"].includes(v); sel.value = !v || v === "ثبت نشده" ? "ثبت نشده" : has ? "دارد" : "ندارد"; if (type) { type.value = has && v !== "دارد" ? v.replace(/^دارد\s*·\s*/, "") : ""; type.hidden = sel.value !== "دارد"; } };
const insuranceValue = id => { const sel = rf(id), type = byId(`demo-reception-${id}-type`); return sel.value === "دارد" && type?.value.trim() ? `دارد · ${type.value.trim()}`.slice(0, 60) : sel.value; };
receptionDefaults = (orig => function (force = false) {
  orig(force);
  const a = demo.state.appointments.find(x => x.id === rf("appointment").value), c = a && demo.state.cases.find(x => x.id === a.caseId);
  options(rf("reason"), RECEPTION_REASONS, reasonForAppointment(a));
  // مرحلهٔ مراجعه: اگر پذیرش قبلی دارد «پیگیری»، وگرنه «اولین مراجعه» (از گزینه‌های همان فهرست)
  const prior = a && demo.state.receptions.some(r => demo.state.cases.find(k => k.id === r.caseId)?.personId === a.personId);
  const visitOpts = [...rf("visit").options].map(o => o.value), pick = visitOpts.find(v => prior ? /پیگیری|مجدد|بعدی/.test(v) : /اول|نخست|جدید/.test(v));
  if (pick) rf("visit").value = pick;
  // فیلدهای خالی قابل نوشتن
  for (const id of ["birth", "address", "meds", "surgery-history"]) { const f = rf(id); f.disabled = !!f.value.trim() && (id === "birth" || id === "address"); if (!f.value.trim()) { f.disabled = false; f.placeholder = id === "birth" ? "۱۳۶۵/۰۴/۱۲" : "اگر خالی است بنویسید"; } }
  rf("birth").dataset.date = "1";
  const ref = byId("demo-reception-referrer-text"); if (ref) ref.value = c?.emr?.identity?.referrer || "";
  setInsurance("insurance", a?.consultation?.insurance); setInsurance("supplementary", a?.consultation?.supplementary);
})(receptionDefaults);
collectReceptionProfile = (orig => function () {
  const p = orig(); delete p.discount; delete p.tag;
  p.referrer = (byId("demo-reception-referrer-text")?.value || "").trim();
  if (!rf("birth").disabled && rf("birth").value.trim()) p.birthDate = parseSheetDate(rf("birth").value);
  if (!rf("address").disabled && rf("address").value.trim()) p.address = rf("address").value.trim();
  if (rf("meds").value.trim()) p.meds = rf("meds").value; if (rf("surgery-history").value.trim()) { p.surgeryHistory = rf("surgery-history").value; p.hasSurgery = true; }
  return p;
})(collectReceptionProfile);
demo.admit = (orig => (id, visit, ins, supp, profile) => orig(id, visit, insuranceValue("insurance") || ins, insuranceValue("supplementary") || supp, profile))(demo.admit);
