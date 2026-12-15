"use strict";
// فرم نظر پزشکان مثل تب‌های «فرم‌های گرویتی» CRM باستانی‌طب (۱۴۰۵/۰۹/۰۷): سونوگرافی و گوارش، قلب، تغذیه، جراح.
// هر پزشک تب خودش؛ چک‌باکس‌ها، گزینه‌ها و عددها مثل CRM. نظر جراح هر ویزیت جدا در سابقه می‌ماند.
const CH = list => ({ checks: list }), NUM = { num: true }, SHORT = { text: true };
const doctorForms = {
  gastro: { title: "سونوگرافی و گوارش", groups: [
    ["اطلاعات سونوگرافی", { "یافته‌های سونوگرافی": CH(["کبد چرب", "توده", "کیسه صفرا", "جراحی کیسه صفرا", "تخمدان پلی کیستیک"]), "توضیحات سونوگرافی": null }],
    ["اطلاعات گوارش", { "یافته‌های گوارش": CH(["مری نرمال", "زخم معده", "رفلکس صفراوی", "H. pylori"]), "توضیحات گوارش": null }],
    ["توضیحات تکمیلی", { "سابقه خانوادگی چاقی": ["ثبت نشده", "دارد", "ندارد"], "توضیحات تکمیلی": null }]] },
  heart: { title: "قلب", groups: [
    ["علائم و خطر", { "علائم قلبی": CH(["بدون علامت", "تنگی نفس"]), "فاکتورهای خطر": CH(["Smoke", "FH"]), "ظرفیت عملکردی": ["تعیین نشده", "کمتر از ۴ METs", "۴ METs و بیشتر"] }],
    ["معاینه", { "PR": NUM, "BP": SHORT, "PAP": SHORT, "نوار قلب": null }],
    ["نظر متخصص قلب", { "جراحی با رعایت احتیاط معمول با قبول ریسک بلامانع است": CH(["بلامانع"]), "میزان ریسک": ["تعیین نشده", "low", "moderate", "high"], "نظر متخصص قلب": null }]] },
  nutrition: { title: "تغذیه", groups: [
    ["عادت‌ها", { "نوع خوردن": ["ثبت نشده", "ریزه‌خواری", "درشت‌خواری", "هر دو"], "یادداشت نوع خوردن": SHORT, "مصرف قهوه": ["تعیین نشده", "ندارد", "کم", "متوسط", "زیاد"], "مصرف دخانیات": ["تعیین نشده", "ندارد", "گاهی", "روزانه"], "الگوی مصرف": ["تعیین نشده", "منظم", "نامنظم", "شبانه", "پرخوری"], "حجم خوردن غذای بیرون منزل": ["تعیین نشده", "کم", "متوسط", "زیاد"], "عادت‌های غذایی / گروه غذایی حذف‌شده": null, "حساسیت‌های غذایی": null }],
    ["مصرف", { "مصرف تنقلات": CH(["شوری", "ترشی", "شیرینی", "تندی"]), "مصرف نوشیدنی": CH(["شربت", "نوشابه گازدار", "نوشیدنی‌های الکلی", "نوشیدنی‌های دیگر"]), "غذای بیشتر": CH(["غذای برنجی", "غذای چرب", "غذای شور", "نان"]) }],
    ["ترکیب بدن", { "میزان عضله قبل عمل": NUM, "درصد عضله قبل عمل": NUM, "میزان عضله بعد عمل": NUM, "درصد عضله بعد عمل": NUM, "میزان چربی قبل عمل": NUM, "درصد چربی قبل عمل": NUM, "میزان چربی بعد عمل": NUM, "درصد چربی بعد عمل": NUM, "اضافه وزن": NUM }]] },
  surgeon: { title: "جراح", groups: [
    ["ویزیت جراح", { "مرحلهٔ ویزیت": ["قبل جراحی", "۲ هفته بعد عمل", "۱.۵ ماه", "۳ ماه", "۶ ماه", "۹ ماه", "یک سال", "سایر"], "نتیجه ویزیت جراح": ["ثبت نشده", "کاندید عمل", "نیاز به بررسی بیشتر", "کاندید عمل نیست", "نیاز به نوبت مطب (برگشت به کال‌سنتر)"], "نوع عمل پیشنهادی": ["ثبت نشده", "اسلیو", "مینی بای‌پس", "اسلیوپلاس", "اسلیو/کیسه صفرا", "فتق", "کیسه صفرا"], "نظر جراح": null }]] },
};
function saveDoctorForm(c, key, data) {
  const spec = doctorForms[key]; if (!spec) throw new Error("فرم پزشک معتبر نیست.");
  const clean = {};
  for (const [, fields] of spec.groups) for (const [f, t] of Object.entries(fields)) {
    const v = data[f];
    if (Array.isArray(t)) { if (v && !t.includes(v)) throw new Error(`«${f}» معتبر نیست.`); clean[f] = v || t[0]; }
    else if (t?.checks) clean[f] = (v || []).filter(x => t.checks.includes(x));
    else if (t?.num) { const n = faToEn(v || "").trim(); if (n && !Number.isFinite(Number(n))) throw new Error(`«${f}» باید عدد باشد.`); clean[f] = n; }
    else { const s = String(v || "").trim(); if (s.length > (t?.text ? 60 : 1000)) throw new Error(`«${f}» طولانی است.`); clean[f] = s; }
  }
  const by = typeof staffName === "function" ? staffName(internal.me) : "", at = new Date().toISOString();
  c.doctor = { ...(c.doctor || {}), [key]: { ...clean, by, at } };
  if (key === "surgeon" && clean["نظر جراح"]) (c.surgeonNotes ||= []).push({ at, by, stage: clean["مرحلهٔ ویزیت"], text: clean["نظر جراح"], result: clean["نتیجه ویزیت جراح"] });
  c.history.push({ at, text: `فرم ${spec.title} پرونده ثبت شد${by ? ` · ${by}` : ""}` });
  return c.doctor[key];
}
// جراح و سونوگرافی یک تب (تصمیم مدیر ۱۴۰۵/۰۹/۱۱): ویزیت جراح بالا، سونوگرافی و گوارش زیرش؛ دادهٔ قبلی تب سونوگرافی هم دیده می‌شود.
doctorForms.surgeon.title = "جراح و سونوگرافی"; doctorForms.surgeon.groups.push(...doctorForms.gastro.groups);
const doctorSaved = (c, key) => key === "surgeon" ? { ...(c.doctor?.gastro || {}), ...(c.doctor?.surgeon || {}) } : (c.doctor?.[key] || {});
// جایگزین فرم قبلی هر تب پزشک
sectionForm = function (c, key) {
  const spec = doctorForms[key]; if (!spec) return el("p", "فرمی برای این بخش نیست.", "data-message");
  const form = el("form", undefined, "bt-form doctor-form"), saved = doctorSaved(c, key), inputs = {};
  for (const [title, fields] of spec.groups) {
    const set = el("fieldset", undefined, "bt-section"), grid = el("div", undefined, "bt-grid"); set.append(el("legend", title));
    for (const [f, t] of Object.entries(fields)) {
      const wrap = el(t?.checks ? "div" : "label", undefined, `bt-field${t === null ? " bt-wide bt-area" : ""}${t?.checks ? " bt-wide doctor-options" : ""}`); wrap.append(el("span", f));
      if (Array.isArray(t)) { const s = el("select"); let def = saved[f] || t[0];
        if (f === "مرحلهٔ ویزیت") { const done = demo.state.surgeries.some(x => x.caseId === c.id && x.status === "completed"), nx = demo.state.followups.filter(x => x.caseId === c.id && x.status !== "done").sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)))[0]?.label || ""; def = !done ? "قبل جراحی" : t.find(o => o !== "سایر" && nx.includes(o.replace(" بعد عمل", "").replace(/^(\S+) ماه$/, "$1"))) || "سایر"; }
        options(s, t, def); wrap.append(s); inputs[f] = () => s.value; }
      else if (t?.checks) { const box = el("div", undefined, "check-grid"); box.setAttribute("role", "group"); box.setAttribute("aria-label", f); for (const o of t.checks) { const l = el("label"), i = el("input"); i.type = "checkbox"; i.value = o; i.checked = (saved[f] || []).includes(o); l.append(i, el("span", o)); box.append(l); } wrap.append(box); inputs[f] = () => [...box.querySelectorAll("input:checked")].map(i => i.value); }
      else if (t?.num || t?.text) { const i = el("input"); i.value = saved[f] || ""; if (t.num) i.inputMode = "decimal"; i.maxLength = 60; wrap.append(i); inputs[f] = () => i.value; }
      else { const a = el("textarea"); a.value = f === "نظر جراح" ? "" : (saved[f] || ""); a.maxLength = 1000; a.rows = 3; wrap.append(a); inputs[f] = () => a.value; }
      grid.append(wrap);
    }
    set.append(grid); form.append(set);
  }
  { const goal = c.medical?.["هدف مراجعه"] || demo.state.receptions.filter(r => r.caseId === c.id).at(-1)?.profile?.surgeryGoal; if (goal) form.prepend(el("p", `هدف جراحی بیمار (از پذیرش): ${goal}`, "data-message doctor-goal")); }
  if (key === "nutrition") { const h = Number(c.emr?.["قد"] || c.consultation?.height), w = Number(c.emr?.["وزن"] || c.consultation?.weight); form.prepend(el("p", `قد ${h ? faDigits(h) : "—"} · وزن ${w ? faDigits(w) : "—"} · BMI ${h && w ? faDigits((w / ((h / 100) ** 2)).toFixed(1)) : "—"}`, "muted")); }
  if (key === "surgeon" && c.surgeonNotes?.length) form.append(el("h4", "نظر جراح در هر مرحلهٔ ویزیت"), dataTable(["مرحله", "تاریخ", "نتیجه", "نظر", "ثبت‌کننده"], c.surgeonNotes.slice().reverse().map(n => [n.stage || "—", timestamp(n.at), n.result || "—", n.text, n.by || "—"]), ""));
  if (saved.at) form.append(el("p", `آخرین ثبت: ${timestamp(saved.at)}${saved.by ? ` · ${saved.by}` : ""}`, "muted"));
  const bar = el("div", undefined, "bt-actions cc-actions"), save = el("button", "ذخیره", "refresh-button"); save.type = "submit"; bar.append(save); form.append(bar);
  form.addEventListener("submit", e => { e.preventDefault(); try { saveDoctorForm(c, key, Object.fromEntries(Object.entries(inputs).map(([f, g]) => [f, g()]))); returnToAdmissionList(c); message("admitted-status", `فرم ${spec.title} در پرونده ذخیره شد.`); if (typeof storeSoon === "function") storeSoon(); } catch (err) { message("doctors-status", err.message, true); } });
  return form;
};
doctorTabs.splice(0, doctorTabs.length, ["surgeon", "جراح و سونوگرافی"], ["heart", "قلب"], ["nutrition", "تغذیه"], ["room", "هماهنگی عمل"]);
