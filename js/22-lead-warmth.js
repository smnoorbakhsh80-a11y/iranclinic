"use strict";
// گرمی لید (درخواست مدیر ۱۴۰۵/۰۹/۲۱): فقط سه دسته «داغ / گرم / سرد» به کارشناس نشان داده می‌شود؛ عدد داخلی است.
// معیارها: منبع لید (نرخ تبدیل واقعی همان منبع)، نتیجهٔ اولیه، تعداد تماس و پیگیری و نتیجهٔ هر کدام، تازگی لید،
// نزدیکی به پرسونای فعلی (از عمل‌های واقعی ۶ ماه اخیر: جنسیت، شهر، دستهٔ BMI، منبع، بیمه)، BMI، بیمه، مبلغ اولیه و روش‌های امتحان‌شده.
// دادهٔ نبوده امتیاز صفر می‌گیرد، نه منفی.

const LW_LABEL = { hot: "داغ", warm: "گرم", cold: "سرد" };
const LW_NEGATIVE = /عدم تمایل|کنسلی|کیس عمل نیست|عمل کرده جای دیگر|مخالفت|انصراف|منصرف|شماره اشتباه|ترس از عوارض/;
const LW_POSITIVE = /نوبت|تکمیل مدارک|رزرو/;
const LW_NURTURE = /نیاز به پرورش|اقساط بلندمدت|بررسی مالی|خرید در کمپین|پیگیری/;
const lwNoAnswer = t => /بی[ ‌]?پاسخ|خاموش|در دسترس نیست|رد تماس/.test(t || "");
const lwBand = bmi => !(bmi > 0) ? "" : bmi >= 40 ? "40+" : bmi >= 35 ? "35-40" : bmi >= 30 ? "30-35" : "<30";
const lwCity = t => String(t || "").replace(/[\s‌]+/g, " ").trim();

function lwFacts(l) {
  const v = l.sheetData || {}, c = l.consultation || {}, pick = re => Object.entries(v).find(([k, x]) => re.test(k) && String(x || "").trim())?.[1] || "";
  const h = Number(c.height || v["قد"]), w = Number(c.weight || v["وزن"]), bmi = Number(l.bmi) || (h > 0 && w > 0 ? w / (h / 100) ** 2 : 0);
  const gender = lwIndex().gender.get(l.personId) || "";
  const has = x => x && !/ثبت نشده|ندارد|^خیر$|^-$/.test(x);
  return { bmi, band: lwBand(bmi), gender, city: lwCity(v["شهر"]), source: l.source || "", basic: has(c.insurance) || has(v["بیمه پایه"]), supp: has(c.supplementary) || has(v["بیمه تکمیلی"]),
    amount: Number(normalizeDigits(String(pick(/مبلغ|بودجه/))).replace(/[^\d]/g, "")) || 0, tried: String(pick(/روش.*(امتحان|آزمایش)|سابقه.*(رژیم|لاغری)/)) };
}
// شاخص‌های یک‌باره (جنسیت هر نفر، پیگیری‌های هر لید) تا با هزاران پرونده هم فهرست سریع بماند.
let lwIndexCache = { key: "", lens: "", at: 0, idx: null };
function lwIndex() {
  // این تابع برای هر لید صدا زده می‌شود؛ در یک نوبت رسم (۳۰۰ میلی‌ثانیه) کلید دوباره شمرده نمی‌شود.
  const st = demo.state, now = performance.now(), lens = `${st.cases.length}:${st.receptions.length}:${st.salesFollowups.length}`;
  if (lwIndexCache.idx && lwIndexCache.lens === lens && now - lwIndexCache.at < 300) return lwIndexCache.idx;
  const key = `${lens}:${st.salesFollowups.filter(f => f.status === "done").length}`;
  if (lwIndexCache.key === key) { lwIndexCache.at = now; lwIndexCache.lens = lens; return lwIndexCache.idx; }
  const caseOwner = new Map(st.cases.map(c => [c.id, c.personId])), gender = new Map(), done = new Map();
  for (const c of st.cases) if (c.emr?.identity?.gender && !gender.has(c.personId)) gender.set(c.personId, c.emr.identity.gender);
  for (const r of st.receptions) { const g = r.profile?.gender, pid = caseOwner.get(r.caseId); if (pid && g && g !== "ثبت نشده") gender.set(pid, g); }
  for (const f of st.salesFollowups) if (f.status === "done") (done.get(f.leadId) || done.set(f.leadId, []).get(f.leadId)).push(f);
  return (lwIndexCache = { key, lens, at: now, idx: { gender, done } }).idx;
}
// پرسونا و نرخ تبدیل منبع از دادهٔ خود پنل؛ هر بار که تعداد لید یا عمل عوض شود دوباره ساخته می‌شود.
let lwModelCache = { key: "", model: null };
function lwModel() {
  const st = demo.state, key = `${st.leads.length}:${st.surgeries.length}:${st.cases.length}`;
  if (lwModelCache.key === key) return lwModelCache.model;
  const since = new Date(Date.parse(`${todayISO}T12:00:00Z`) - 183 * 86400000).toISOString().slice(0, 10);
  const doneCase = new Set(st.surgeries.filter(s => s.status === "completed" && String(s.actualDate || s.date) >= since).map(s => s.caseId));
  const persons = new Set(st.cases.filter(c => doneCase.has(c.id)).map(c => c.personId));
  const won = st.leads.filter(l => l.service === "surgery" && persons.has(l.personId)), facts = won.map(lwFacts);
  const share = k => { const m = new Map(), n = facts.filter(f => f[k]).length; for (const f of facts) if (f[k]) m.set(f[k], (m.get(f[k]) || 0) + 1); return { n, of: x => n >= 5 && x ? (m.get(x) || 0) / n : null }; };
  const persona = { gender: share("gender"), city: share("city"), band: share("band"), source: share("source"), size: facts.length };
  // نرخ تبدیل هر منبع (عمل ÷ لید) با هموارسازی؛ منبع کم‌داده به میانگین نزدیک می‌ماند.
  const bySource = new Map(); for (const l of st.leads.filter(x => x.service === "surgery")) { const r = bySource.get(l.source) || { n: 0, won: 0 }; r.n++; if (persons.has(l.personId)) r.won++; bySource.set(l.source, r); }
  const total = [...bySource.values()].reduce((a, r) => ({ n: a.n + r.n, won: a.won + r.won }), { n: 0, won: 0 }), base = total.n ? total.won / total.n : 0;
  const rate = src => { const r = bySource.get(src); return r ? (r.won + 10 * base) / (r.n + 10) : base; };
  return (lwModelCache = { key, model: { persona, rate, base } }).model;
}
// امتیاز داخلی ۰ تا ۱۰۰ و دلیل‌ها (برای بازبینی مدیر)؛ رابط فقط دسته را نشان می‌دهد.
function leadWarmth(l, s = ccState(l)) {
  if (s.done) return { level: "done", score: 100, reasons: ["عمل شده"] };
  const f = lwFacts(l), m = lwModel(), why = [], parts = [], add = (n, t) => { if (n) { score += n; why.push(t); parts.push([n, t]); } };
  let score = 40;
  const results = [s.result, ...Object.entries(l.sheetData || {}).filter(([k]) => /^نتیجه/.test(k)).map(([, x]) => x)].filter(Boolean);
  if (results.some(r => LW_NEGATIVE.test(r))) add(-35, "نتیجهٔ منفی");
  else if (s.planned || (s.a && ["booked", "arrived"].includes(s.a.status))) add(30, "نوبت یا برنامهٔ عمل دارد");
  else if (LW_POSITIVE.test(s.result)) add(20, "نتیجهٔ اولیه مثبت");
  else if (LW_NURTURE.test(s.result)) add(8, "نیاز به پیگیری و پرورش");
  // تماس‌ها و پیگیری‌ها: پاسخ‌دادن گرم می‌کند، بی‌پاسخ پیاپی سرد.
  const fus = lwIndex().done.get(l.id) || [], notes = [...fus.map(x => x.note), ...results];
  const answered = notes.filter(t => t && !lwNoAnswer(t)).length, silent = notes.filter(lwNoAnswer).length;
  add(Math.min(answered, 3) * 4, "پاسخ‌گو در تماس‌ها"); add(-Math.min(silent, 4) * 5, "بی‌پاسخ پیاپی");
  if (s.a?.status === "no_show") add(-10, "نیامدن به نوبت");
  const age = dayDiff(todayISO, s.received || todayISO);
  add(age <= 3 ? 10 : age <= 14 ? 5 : age > 90 ? -10 : age > 45 ? -5 : 0, age <= 14 ? "لید تازه" : "لید قدیمی");
  // منبع: نسبت نرخ تبدیل همین منبع به میانگین.
  if (m.base > 0) { const r = m.rate(f.source) / m.base; add(r >= 1.5 ? 10 : r >= 1.1 ? 5 : r <= 0.5 ? -8 : r <= 0.8 ? -4 : 0, r >= 1.1 ? "منبع پرتبدیل" : "منبع کم‌تبدیل"); }
  if (l.service === "surgery") add(f.bmi >= 35 ? 8 : f.bmi >= 30 ? 4 : f.bmi > 0 && f.bmi < 27 ? -10 : 0, "BMI");
  add((f.basic ? 2 : 0) + (f.supp ? 4 : 0), "بیمه");
  if (f.amount > 0) add(10, "مبلغ اولیه پرداخت کرده");
  if (/رژیم|آمپول|بالون|قرص|ورزش|اسلیو|بای ?پس/.test(f.tried)) add(4, "روش‌های دیگر را امتحان کرده");
  // پرسونا: سهم همین ویژگی در بیماران عمل‌شدهٔ ۶ ماه اخیر.
  const fit = ["gender", "city", "band", "source"].map(k => m.persona[k].of(f[k])).filter(x => x !== null);
  if (fit.length) add(Math.round(fit.reduce((a, b) => a + b, 0) / fit.length * 20) - 4, "نزدیکی به پرسونا");
  score = Math.max(0, Math.min(100, score));
  return { level: score >= 62 ? "hot" : score >= 40 ? "warm" : "cold", score, reasons: why, parts };
}
function leadWarmthTag(w) {
  if (w.level === "done") return el("span", "عمل شده", "tag success");
  const t = el("span", LW_LABEL[w.level], `tag lw-${w.level}`); t.title = w.reasons.slice(0, 4).join("، "); return t;
}
