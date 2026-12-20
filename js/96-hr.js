"use strict";
// کارتابل پرسنل (منابع انسانی) — درخواست مدیر ۱۴۰۵/۰۹/۲۹
// برای هر نفر یک پروندهٔ کامل عمودی: رزومه و جایگاه، سابقه در سازمان، فعالیت ماه‌به‌ماه، شاخص‌های عملکرد بر پایهٔ شرح وظایف،
// سهم عملکرد در دریافتی، پرداختی هر ماه با ریز اجزا (از «حقوق و دستمزد»)، حضور و نظم، تشویقی و انضباطی، گزارش کیفی ماهانه.
// فقط مدیر: مجموعه‌های hr.* را سرور فقط به مدیر می‌دهد و فقط از مدیر می‌پذیرد (server._store_allowed و access.pull_allowed).

const hr = { data: { profiles: {}, events: {}, attendance: {}, kpis: {}, kpiValues: {}, reviews: {}, payPolicy: {} } };
const hrState = { open: "", unit: "", status: "", q: "", month: "" };
storeRoots = (orig => function () { const out = orig(); for (const [k, v] of Object.entries(hr.data)) out.push([`hr.${k}`, v]); return out; })(storeRoots);

LUCIDE["id-card"] ||= '<path d="M16 10h2"/><path d="M16 14h2"/><path d="M6.17 15a3 3 0 0 1 5.66 0"/><circle cx="9" cy="11" r="2"/><rect x="2" y="5" width="20" height="14" rx="2"/>';
{
  if (!ALL_HUBS.some(h => h.id === "hr")) {
    const i = ALL_HUBS.findIndex(h => h.id === "settings");
    ALL_HUBS.splice(i < 0 ? ALL_HUBS.length : i, 0, { id: "hr", t: "منابع انسانی", ic: "id-card", v: ["hrdesk", "performance"] });
  }
  TAB_LABEL.hrdesk = "کارتابل پرسنل"; titles.hrdesk = "کارتابل پرسنل"; permViews.hrdesk = "*";
  if (typeof SUB_ICON === "object") SUB_ICON.hrdesk = "id-card";
}

const HR_STATUS = ["فعال", "دورهٔ آزمایشی", "مرخصی طولانی", "ترک همکاری"];
const HR_CONTRACT = ["تمام‌وقت", "پاره‌وقت", "پرکیس", "درصدی", "پروژه‌ای"];
const HR_HISTORY = ["استخدام", "تغییر جایگاه", "ترفیع", "تغییر نوع همکاری", "آموزش و دوره", "ترک همکاری"];
const HR_DISCIPLINE = { "تقدیر شفاهی": "plus", "تشویق کتبی": "plus", "پاداش عملکرد": "plus", "تذکر شفاهی": "minus", "اخطار کتبی": "minus", "کسر از کارانه": "minus", "موضوع انضباطی دیگر": "minus" };
// منبع خودکار شاخص؛ «dir»: بیشتر بهتر (up) یا کمتر بهتر (down)
const HR_SOURCES = {
  manual: ["ورود دستی ماهانه", "up"], leads: ["تعداد لید (پنل)", "up"], leadResult: ["درصد لید دارای نتیجه (پنل)", "up"], booked: ["نوبت ثبت‌شده (پنل)", "up"],
  attendRate: ["درصد حضور نوبت‌ها (پنل)", "up"], fuDone: ["درصد پیگیری سررسیده انجام‌شده (پنل)", "up"], fuLate: ["پیگیری عقب‌افتاده (پنل)", "down"],
  late: ["دفعات تأخیر (حضور و نظم)", "down"], absence: ["روز غیبت (حضور و نظم)", "down"], rating: ["ارزیابی کیفی ماه، ۱ تا ۵", "up"],
};
// الگوی شاخص هر واحد؛ از شرح وظایف رایج و سند استراتژی دی تا اسفند (نوبت کال‌سنتر: ۱۲۶ نوبت دی ÷ ۲ کارشناس).
const HR_TEMPLATES = {
  callcenter: [["درصد تماس دارای نتیجه", "leadResult", 90, 30], ["نوبت ثبت‌شده در ماه", "booked", 63, 30], ["حضور نوبت‌ها", "attendRate", 55, 20], ["تأخیر", "late", 2, 10], ["ارزیابی کیفی سرپرست", "rating", 4, 10]],
  support: [["پیگیری سررسیده انجام‌شده", "fuDone", 95, 40], ["پیگیری عقب‌افتاده", "fuLate", 0, 20], ["رضایت بیماران", "manual", 4.5, 20], ["تأخیر", "late", 2, 10], ["ارزیابی کیفی سرپرست", "rating", 4, 10]],
  reception: [["پذیرش کامل و بدون نقص (٪)", "manual", 100, 35], ["میانگین انتظار بیمار (دقیقه)", "manual", 15, 15, "down"], ["تأخیر", "late", 2, 15], ["غیبت", "absence", 0, 15], ["ارزیابی کیفی سرپرست", "rating", 4, 20]],
  room: [["عمل با مدارک کامل پیش از روز عمل (٪)", "manual", 100, 40], ["پرونده مالی عمل بسته‌شده (٪)", "manual", 100, 25], ["تأخیر", "late", 2, 15], ["ارزیابی کیفی سرپرست", "rating", 4, 20]],
  marketing: [["لید گرم اینستاگرام سطح ۳ و ۴", "manual", 290, 40], ["محتوای منتشرشده طبق برنامه (٪)", "manual", 100, 25], ["تأخیر", "late", 2, 15], ["ارزیابی کیفی سرپرست", "rating", 4, 20]],
  beauty: [["فروش ماه (میلیون تومان)", "manual", 600, 35], ["مشتری تازه", "manual", 40, 20], ["بازگشت ۶۰ روزه (٪)", "manual", 25, 15], ["تأخیر", "late", 2, 10], ["ارزیابی کیفی سرپرست", "rating", 4, 20]],
  other: [["انجام کارهای شرح وظایف (٪)", "manual", 100, 50], ["تأخیر", "late", 2, 20], ["ارزیابی کیفی سرپرست", "rating", 4, 30]],
};
const HR_MIN_SCORE = 70, HR_CAP = 120;

const hrMonthNow = () => sheetDate(todayISO).slice(0, 7);
function hrMonths(n = 12) {
  let [y, m] = hrMonthNow().split("/").map(Number); const out = [];
  for (let i = 0; i < n; i++) { out.push(`${y}/${String(m).padStart(2, "0")}`); if (--m < 1) { m = 12; y--; } }
  return out;
}
const hrToday = () => sheetDate(todayISO);
const hrDateOk = d => /^1[34]\d\d\/(0[1-9]|1[0-2])\/(0[1-9]|[12]\d|3[01])$/.test(d);
const hrNum = v => { const n = Number(normalizeDigits(String(v ?? "")).replace(/[,٬\s]/g, "")); return Number.isFinite(n) ? n : NaN; };
const hrId = p => `${p}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const hrMe = () => staffName(internal.me) || "مدیر";
const hrSave = () => { if (typeof storeSoon === "function") storeSoon(); };
const hrProfile = id => hr.data.profiles[id] || {};
const hrPerson = id => staff.find(s => s.id === id) || { id, name: staffName(id), unit: "" };
function hrTenure(hire) {
  if (!hrDateOk(hire || "")) return "";
  const [y, m] = hire.split("/").map(Number), [ny, nm] = hrMonthNow().split("/").map(Number), t = (ny - y) * 12 + (nm - m);
  if (t < 0) return ""; const yy = Math.floor(t / 12), mm = t % 12;
  return [yy ? `${faDigits(yy)} سال` : "", mm ? `${faDigits(mm)} ماه` : ""].filter(Boolean).join(" و ") || "کمتر از یک ماه";
}

// کار ثبت‌شدهٔ هر نفر در یک ماه، از همان شمارش کارنامهٔ عملکرد
function hrWork(id, month) {
  const p = typeof perfPeople === "function" ? perfPeople(month).find(x => x.name === hrPerson(id).name) : null;
  return p || { leads: 0, result: 0, booked: 0, came: 0, past: 0, due: 0, fuDone: 0, late: 0 };
}
function hrActual(id, month, k) {
  const w = hrWork(id, month), att = hr.data.attendance[`${id}|${month}`], rev = hr.data.reviews[`${id}|${month}`];
  const pct = (a, b) => b ? Math.round(1000 * a / b) / 10 : null;
  switch (k.source) {
    case "leads": return w.leads || null;
    case "leadResult": return pct(w.result, w.leads);
    case "booked": return w.booked || null;
    case "attendRate": return pct(w.came, w.past);
    case "fuDone": return pct(w.fuDone, w.due);
    case "fuLate": return w.due ? w.late : null;
    case "late": return att ? att.lateCount : null;
    case "absence": return att ? att.absences : null;
    case "rating": return rev?.rating ?? null;
    default: { const v = hr.data.kpiValues[`${id}|${month}`]?.[k.id]; return v == null || v === "" ? null : v; }
  }
}
function hrAchieve(k, actual) {
  if (actual == null || !Number.isFinite(actual)) return null;
  const t = Number(k.target) || 0, down = (k.dir || HR_SOURCES[k.source]?.[1]) === "down";
  if (down) return actual <= t ? 1 : t ? Math.max(0, t / actual) : 1 / (1 + actual);
  return t ? Math.min(actual / t, HR_CAP / 100) : 1;
}
function hrScore(id, month) {
  const list = hr.data.kpis[id] || []; let w = 0, s = 0; const rows = [];
  for (const k of list) { const a = hrActual(id, month, k), ach = hrAchieve(k, a); rows.push({ k, a, ach }); if (ach != null && k.weight > 0) { w += k.weight; s += k.weight * ach; } }
  return { rows, score: w ? Math.round(100 * s / w) : null, covered: w, total: list.reduce((t, k) => t + (k.weight || 0), 0) };
}
function hrVariable(id, month) {
  const pol = hr.data.payPolicy[id] || {}, sc = hrScore(id, month).score, ceil = Number(pol.ceiling) || 0, min = pol.min ?? HR_MIN_SCORE, cap = pol.cap ?? HR_CAP;
  if (!ceil || sc == null) return { ceil, score: sc, factor: null, amount: 0, min, cap };
  const factor = sc < min ? 0 : Math.min(sc, cap) / 100;
  return { ceil, score: sc, factor, amount: Math.round(ceil * factor), min, cap };
}
const hrBand = sc => sc == null ? "" : perfBand(sc / 100);

function hrSectionBox(id, title, hint) {
  const box = el("section", undefined, "hr-sec"); box.id = `hr-sec-${id}`; const h = el("h3", title); box.append(h); if (hint) box.append(el("p", hint, "muted")); return box;
}
function hrTable(head, rows, cls = "") {
  const wrap = el("div", undefined, "list-table"), t = el("table", undefined, `bt-table ${cls}`.trim()), th = el("thead"), hrw = el("tr"), tb = el("tbody");
  for (const h of head) hrw.append(el("th", h)); th.append(hrw); t.append(th, tb); for (const r of rows) tb.append(r); wrap.append(t); return wrap;
}
function hrRow(cells, labels, cls) { const tr = el("tr", undefined, cls || ""); cells.forEach((c, i) => { const td = el("td"); td.dataset.label = labels[i]; if (c instanceof Node) td.append(c); else td.textContent = c ?? "—"; tr.append(td); }); return tr; }
function hrSelect(list, value) { const s = el("select"); options(s, list, value); return s; }
function hrArea(value, max = 2000) { const t = el("textarea"); t.value = value || ""; t.maxLength = max; t.rows = 3; return t; }
function hrMonthSelect(value, onChange) { const s = hrSelect(hrMonths().map(m => ({ id: m, name: faDigits(m) })), value); s.addEventListener("change", () => onChange(s.value)); return s; }
function hrFlag(sc) { const b = hrBand(sc); return perfFlag(b, sc == null ? "بدون داده" : `${faDigits(sc)} از ۱۰۰ · ${LIVE_BAND_TEXT[b]}`); }
function hrGuard(fn) { try { fn(); } catch (e) { message("hrdesk-status", e.message || "ثبت نشد.", true); } }

// ───── فهرست پرسنل
function renderHrList(root) {
  // جست‌وجو و فیلتر وضعیت را ابزار عمومی فهرست‌ها روی همین جدول می‌گذارد؛ این‌جا تکرار نمی‌شود.
  const month = hrMonthNow();
  const people = staff.filter(s => s.unit !== "management").filter(s => {
    const p = hrProfile(s.id); if (hrState.unit && s.unit !== hrState.unit) return false; if (hrState.status && (p.status || "فعال") !== hrState.status) return false;
    return !hrState.q || `${s.name} ${p.title || ""}`.includes(hrState.q);
  });
  const rows = people.map(s => {
    const p = hrProfile(s.id), sc = hrScore(s.id, month).score, att = hr.data.attendance[`${s.id}|${month}`];
    const ev = Object.values(hr.data.events).filter(e => e.staffId === s.id).sort((a, b) => String(b.date).localeCompare(String(a.date)))[0];
    const name = action(s.name, () => { hrState.open = s.id; renderHrdesk(); window.scrollTo(0, 0); }, "row-open hr-open");
    return hrRow([name, p.title || "—", units[s.unit] || "—", hrTenure(p.hireDate) || "—", p.status || "فعال", hrFlag(sc), att ? `${faDigits(att.lateCount || 0)} تأخیر · ${faDigits(att.absences || 0)} غیبت` : "ثبت نشده", ev ? `${ev.kind} · ${faDigits(ev.date)}` : "—"],
      ["نام", "جایگاه", "بخش", "سابقه", "وضعیت", `کارنامهٔ ${faDigits(month)}`, "حضور این ماه", "آخرین رویداد"], hrBand(sc) ? `band-${hrBand(sc)}` : "");
  });
  root.append(hrTable(["نام", "جایگاه", "بخش", "سابقه", "وضعیت", `کارنامهٔ ${faDigits(month)}`, "حضور این ماه", "آخرین رویداد"], rows, "hr-list"));
  if (!rows.length) root.append(el("p", "کسی با این فیلترها نیست.", "data-message"));
}

// ───── کارتابل یک نفر
function renderHrFile(root, id) {
  const s = hrPerson(id), p = hrProfile(id), month = hrState.month ||= hrMonthNow(), sc = hrScore(id, month);
  const back = action("بازگشت به فهرست", () => { hrState.open = ""; renderHrdesk(); }, "text-button cc-back hr-back");
  const head = el("header", undefined, "hr-head"), who = el("div");
  who.append(el("h2", s.name), el("p", [p.title || "جایگاه ثبت نشده", units[s.unit] || "", p.contract || "", hrTenure(p.hireDate) ? `${hrTenure(p.hireDate)} سابقه` : ""].filter(Boolean).join(" · "), "muted"));
  head.append(who, hrFlag(sc.score)); root.append(back, head);
  const nav = el("nav", undefined, "hr-index"); nav.setAttribute("aria-label", "بخش‌های کارتابل");
  const secs = [["summary", "خلاصه"], ["resume", "رزومه و جایگاه"], ["history", "سابقه در سازمان"], ["activity", "فعالیت ماه‌به‌ماه"], ["kpi", "شاخص‌ها"], ["variable", "سهم عملکرد"], ["pay", "پرداختی‌ها"], ["attendance", "حضور و نظم"], ["discipline", "تشویقی و انضباطی"], ["review", "گزارش کیفی"]];
  for (const [k, t] of secs) { const a = el("button", t, "hr-chip"); a.type = "button"; a.addEventListener("click", () => byId(`hr-sec-${k}`)?.scrollIntoView({ behavior: "smooth", block: "start" })); nav.append(a); }
  root.append(nav);
  for (const f of [hrSummary, hrResume, hrHistory, hrActivity, hrKpi, hrVariableBox, hrPay, hrAttendance, hrDiscipline, hrReview]) { try { root.append(f(id, month)); } catch (e) { root.append(el("p", `بخشی ساخته نشد: ${e.message}`, "data-message warning")); } }
}

function hrSummary(id, month) {
  const box = hrSectionBox("summary", `خلاصهٔ ${faDigits(month)}`), sc = hrScore(id, month), att = hr.data.attendance[`${id}|${month}`], rev = hr.data.reviews[`${id}|${month}`], v = hrVariable(id, month);
  const evs = Object.values(hr.data.events).filter(e => e.staffId === id && String(e.date).startsWith(month) && HR_DISCIPLINE[e.kind]);
  const tiles = el("div", undefined, "demo-metrics");
  const tile = (label, value, foot) => { const d = el("div", undefined, "demo-metric"); d.append(el("span", label), el("strong", value)); if (foot) d.append(el("small", foot)); tiles.append(d); };
  tile("امتیاز کارنامه", sc.score == null ? "—" : faDigits(sc.score), sc.total ? `${faDigits(sc.covered)} از ${faDigits(sc.total)} وزن داده دارد` : "شاخص تعریف نشده");
  tile("حضور", att ? `${faDigits(att.lateCount || 0)} تأخیر` : "—", att ? `${faDigits(att.absences || 0)} غیبت · ${faDigits(att.leaveDays || 0)} مرخصی` : "ثبت نشده");
  tile("تشویقی / انضباطی", `${faDigits(evs.filter(e => HR_DISCIPLINE[e.kind] === "plus").length)} / ${faDigits(evs.filter(e => HR_DISCIPLINE[e.kind] === "minus").length)}`, "همین ماه");
  tile("ارزیابی کیفی", rev?.rating ? `${faDigits(rev.rating)} از ۵` : "—", rev ? "ثبت شده" : "ثبت نشده");
  tile("سهم عملکرد", v.ceil ? frMoneyHr(v.amount) : "—", v.ceil ? `از سقف ${frMoneyHr(v.ceil)}` : "سقف تعیین نشده");
  box.append(tiles);
  const ms = hrMonthSelect(month, m => { hrState.month = m; renderHrdesk(); }); ms.id = "hr-month";
  box.append(labelled("ماه کارتابل", ms));
  return box;
}
const frMoneyHr = v => typeof frMoney === "function" ? `${frMoney(v)} ریال` : `${faDigits(v)} ریال`;

function hrResume(id) {
  const p = hrProfile(id), box = hrSectionBox("resume", "رزومه و جایگاه"), form = el("form", undefined, "bt-form hr-form"), g = el("div", undefined, "bt-grid");
  const f = {
    title: textInput(p.title, 80), supervisor: staffSelect(p.supervisor || "", "بدون سرپرست"), contract: hrSelect(["", ...HR_CONTRACT].map(x => ({ id: x, name: x || "انتخاب کنید" })), p.contract || ""),
    hireDate: textInput(p.hireDate ? faDigits(p.hireDate) : "", 10), status: hrSelect(HR_STATUS, p.status || "فعال"), education: textInput(p.education, 120),
    skills: hrArea(p.skills, 600), prevJobs: hrArea(p.prevJobs, 1500), duties: hrArea(p.duties, 2000), resume: hrArea(p.resume, 3000),
  };
  f.hireDate.placeholder = "۱۴۰۳/۰۲/۱۰"; f.hireDate.inputMode = "numeric";
  field(g, "جایگاه سازمانی", f.title); field(g, "سرپرست مستقیم", f.supervisor); field(g, "نوع همکاری", f.contract); field(g, "تاریخ شروع همکاری", f.hireDate); field(g, "وضعیت", f.status); field(g, "تحصیلات", f.education);
  field(g, "شرح وظایف (هر وظیفه یک خط؛ شاخص‌ها به همین خط‌ها وصل می‌شوند)", f.duties, true); field(g, "مهارت‌ها و گواهی‌ها", f.skills, true); field(g, "سوابق کاری پیشین (هر مورد یک خط: سازمان، نقش، مدت)", f.prevJobs, true); field(g, "خلاصهٔ رزومه", f.resume, true);
  form.append(g, submitButton("ثبت رزومه و جایگاه"));
  form.addEventListener("submit", e => { e.preventDefault(); hrGuard(() => {
    const hire = normalizeDigits(f.hireDate.value).trim(); if (hire && !hrDateOk(hire)) throw new Error("تاریخ شروع را مثل ۱۴۰۳/۰۲/۱۰ بنویسید.");
    const old = hr.data.profiles[id]; hr.data.profiles[id] = { ...(old || {}), staffId: id, title: f.title.value.trim(), supervisor: f.supervisor.value, contract: f.contract.value, hireDate: hire, status: f.status.value, education: f.education.value.trim(), skills: f.skills.value.trim(), prevJobs: f.prevJobs.value.trim(), duties: f.duties.value.trim(), resume: f.resume.value.trim(), by: hrMe(), at: new Date().toISOString() };
    if (!old && hire && !Object.values(hr.data.events).some(x => x.staffId === id && x.kind === "استخدام")) { const eid = hrId("hr-ev"); hr.data.events[eid] = { id: eid, staffId: id, date: hire, kind: "استخدام", text: f.title.value.trim(), by: hrMe() }; }
    hrSave(); renderHrdesk(); message("hrdesk-status", "رزومه و جایگاه ثبت شد.");
  }); });
  box.append(form); return box;
}

function hrEventForm(id, kinds, label) {
  const form = el("form", undefined, "bt-form hr-inline"), g = el("div", undefined, "bt-grid"), kind = hrSelect(kinds, kinds[0]), date = textInput(faDigits(hrToday()), 10), text = textInput("", 300);
  field(g, "نوع", kind); field(g, "تاریخ", date); field(g, "شرح", text, true); form.append(g, submitButton(label));
  form.addEventListener("submit", e => { e.preventDefault(); hrGuard(() => {
    const d = normalizeDigits(date.value).trim(); if (!hrDateOk(d)) throw new Error("تاریخ را مثل ۱۴۰۵/۰۹/۲۸ بنویسید."); if (text.value.trim().length < 3) throw new Error("شرح را بنویسید.");
    const eid = hrId("hr-ev"); hr.data.events[eid] = { id: eid, staffId: id, date: d, kind: kind.value, text: text.value.trim(), by: hrMe(), at: new Date().toISOString() }; hrSave(); renderHrdesk(); message("hrdesk-status", `«${kind.value}» ثبت شد.`);
  }); });
  return form;
}
function hrEventList(id, pred, empty) {
  const list = Object.values(hr.data.events).filter(e => e.staffId === id && pred(e)).sort((a, b) => String(b.date).localeCompare(String(a.date)));
  if (!list.length) return el("p", empty, "muted");
  const ol = el("ol", undefined, "hr-timeline");
  for (const e of list) { const li = el("li", undefined, HR_DISCIPLINE[e.kind] ? `is-${HR_DISCIPLINE[e.kind]}` : ""); li.append(el("strong", `${e.kind} · ${faDigits(e.date)}`), el("span", e.text || ""), el("small", `ثبت: ${e.by || "—"}`, "muted"));
    const del = action("حذف", () => askThen({ title: "این رویداد حذف شود؟", body: `${e.kind} · ${faDigits(e.date)}`, ok: "حذف" }, () => { delete hr.data.events[e.id]; hrSave(); renderHrdesk(); }), "text-button hr-del"); li.append(del); ol.append(li); }
  return ol;
}
function hrHistory(id) {
  const box = hrSectionBox("history", "سابقه در سازمان", "استخدام، تغییر جایگاه، ترفیع، دوره‌های آموزشی و ترک همکاری.");
  box.append(hrEventList(id, e => HR_HISTORY.includes(e.kind), "هنوز رویدادی ثبت نشده است."), hrEventForm(id, HR_HISTORY, "افزودن به سابقه")); return box;
}

function hrActivity(id) {
  const box = hrSectionBox("activity", "فعالیت ماه‌به‌ماه", "کار ثبت‌شده در پنل، امتیاز کارنامه، حضور و رویدادهای هر ماه؛ دوازده ماه اخیر به تفکیک سال.");
  const rows = [], labels = ["ماه", "لید / دارای نتیجه", "نوبت / حضور", "پیگیری انجام / سررسید", "امتیاز کارنامه", "تأخیر / غیبت", "تشویقی / انضباطی"];
  let year = "", tot = null;
  const flush = () => { if (tot) rows.push(hrRow([`جمع ${faDigits(year)}`, `${faDigits(tot.leads)} / ${faDigits(tot.result)}`, `${faDigits(tot.booked)} / ${faDigits(tot.came)}`, `${faDigits(tot.fuDone)} / ${faDigits(tot.due)}`, "—", `${faDigits(tot.lateCount)} / ${faDigits(tot.absences)}`, `${faDigits(tot.plus)} / ${faDigits(tot.minus)}`], labels, "hr-year")); };
  for (const m of hrMonths()) {
    const y = m.slice(0, 4); if (y !== year) { flush(); year = y; tot = { leads: 0, result: 0, booked: 0, came: 0, fuDone: 0, due: 0, lateCount: 0, absences: 0, plus: 0, minus: 0 }; }
    const w = hrWork(id, m), att = hr.data.attendance[`${id}|${m}`] || {}, sc = hrScore(id, m).score, evs = Object.values(hr.data.events).filter(e => e.staffId === id && String(e.date).startsWith(m));
    const plus = evs.filter(e => HR_DISCIPLINE[e.kind] === "plus").length, minus = evs.filter(e => HR_DISCIPLINE[e.kind] === "minus").length;
    for (const [k, v] of [["leads", w.leads], ["result", w.result], ["booked", w.booked], ["came", w.came], ["fuDone", w.fuDone], ["due", w.due], ["lateCount", att.lateCount || 0], ["absences", att.absences || 0], ["plus", plus], ["minus", minus]]) tot[k] += v || 0;
    rows.push(hrRow([faDigits(m), `${faDigits(w.leads || 0)} / ${faDigits(w.result || 0)}`, `${faDigits(w.booked || 0)} / ${faDigits(w.came || 0)}`, `${faDigits(w.fuDone || 0)} / ${faDigits(w.due || 0)}`, sc == null ? "—" : faDigits(sc), att.lateCount == null ? "—" : `${faDigits(att.lateCount)} / ${faDigits(att.absences || 0)}`, `${faDigits(plus)} / ${faDigits(minus)}`], labels));
  }
  flush(); box.append(hrTable(labels, rows, "hr-activity")); return box;
}

function hrKpi(id, month) {
  const box = hrSectionBox("kpi", "شاخص‌های عملکرد", "هر شاخص به یک خط از شرح وظایف وصل است. امتیاز = میانگین وزنی تحقق هدف (هر شاخص حداکثر ۱۲۰٪). منبع «پنل» خودکار شمرده می‌شود."), list = hr.data.kpis[id] ||= [];
  const duties = String(hrProfile(id).duties || "").split("\n").map(x => x.trim()).filter(Boolean), sc = hrScore(id, month);
  const labels = ["شاخص", "وظیفهٔ مرتبط", "منبع", "هدف", "وزن", `مقدار ${faDigits(month)}`, "تحقق", ""];
  const rows = sc.rows.map(({ k, a, ach }) => {
    let val; if (k.source === "manual") { val = textInput(a == null ? "" : faDigits(a), 12); val.className = "qty-input hr-kpi-val"; val.dataset.kpi = k.id; val.setAttribute("aria-label", `مقدار ${k.title}`); } else val = a == null ? "—" : faDigits(a);
    const del = action("حذف", () => { hr.data.kpis[id] = list.filter(x => x.id !== k.id); hrSave(); renderHrdesk(); }, "text-button hr-del");
    return hrRow([k.title, k.duty || "—", HR_SOURCES[k.source]?.[0] || k.source, `${(k.dir || HR_SOURCES[k.source]?.[1]) === "down" ? "حداکثر " : ""}${faDigits(k.target)}`, faDigits(k.weight), val, ach == null ? "—" : `${faDigits(Math.round(ach * 100))}٪`, del], labels, ach == null ? "" : `band-${perfBand(ach)}`);
  });
  box.append(hrTable(labels, rows, "hr-kpis"));
  if (!list.length) box.append(el("p", "شاخصی تعریف نشده است. از الگوی بخش شروع کنید و بعد هدف و وزن را با شرح وظایف همین نفر تطبیق دهید.", "muted"));
  const bar = el("div", undefined, "hr-actions");
  if (list.some(k => k.source === "manual")) bar.append(action(`ثبت مقدارهای ${faDigits(month)}`, () => hrGuard(() => {
    const vals = hr.data.kpiValues[`${id}|${month}`] ||= {};
    for (const i of box.querySelectorAll(".hr-kpi-val")) { const raw = i.value.trim(); if (raw === "") { delete vals[i.dataset.kpi]; continue; } const n = hrNum(raw); if (!Number.isFinite(n) || n < 0) throw new Error("مقدار شاخص باید عدد نامنفی باشد."); vals[i.dataset.kpi] = n; }
    hrSave(); renderHrdesk(); message("hrdesk-status", "مقدارهای ماه ثبت شد.");
  })));
  const s = hrPerson(id);
  bar.append(action(`الگوی شاخص ${units[s.unit] || "عمومی"}`, () => askThen({ title: "الگوی شاخص بخش اضافه شود؟", body: "شاخص‌های هم‌نام موجود تکرار نمی‌شوند. هدف و وزن را بعد از افزودن با شرح وظایف همین نفر تطبیق دهید.", ok: "افزودن", danger: false }, () => {
    for (const [title, source, target, weight, dir] of HR_TEMPLATES[s.unit] || HR_TEMPLATES.other) if (!list.some(k => k.title === title)) list.push({ id: hrId("kpi"), title, source, target, weight, dir: dir || HR_SOURCES[source][1], duty: duties[0] || "" });
    hrSave(); renderHrdesk(); message("hrdesk-status", "الگوی شاخص اضافه شد.");
  }), "text-button"));
  box.append(bar);
  const form = el("form", undefined, "bt-form hr-inline"), g = el("div", undefined, "bt-grid"), title = textInput("", 80), duty = hrSelect(["", ...duties].map(x => ({ id: x, name: x || "بدون وظیفهٔ مرتبط" })), ""), src = hrSelect(Object.entries(HR_SOURCES).map(([k, [n]]) => ({ id: k, name: n })), "manual"), target = textInput("", 12), weight = textInput("", 4);
  field(g, "شاخص تازه", title); field(g, "وظیفهٔ مرتبط", duty); field(g, "منبع", src); field(g, "هدف ماهانه", target); field(g, "وزن", weight); form.append(g, submitButton("افزودن شاخص"));
  form.addEventListener("submit", e => { e.preventDefault(); hrGuard(() => {
    const t = hrNum(target.value), w = hrNum(weight.value); if (title.value.trim().length < 2) throw new Error("نام شاخص را بنویسید."); if (!Number.isFinite(t) || t < 0) throw new Error("هدف باید عدد نامنفی باشد."); if (!Number.isFinite(w) || w <= 0 || w > 100) throw new Error("وزن بین ۱ تا ۱۰۰ است.");
    list.push({ id: hrId("kpi"), title: title.value.trim(), source: src.value, target: t, weight: w, dir: HR_SOURCES[src.value][1], duty: duty.value }); hrSave(); renderHrdesk(); message("hrdesk-status", "شاخص اضافه شد.");
  }); });
  box.append(form); return box;
}

function hrVariableBox(id, month) {
  const box = hrSectionBox("variable", "سهم عملکرد در دریافتی", `بخشی از دریافتی به امتیاز کارنامه بسته است: زیر حداقل امتیاز صفر، بالاتر از آن به نسبت امتیاز تا سقف ضریب. پیش‌فرض حداقل ${faDigits(HR_MIN_SCORE)} (چراغ قرمز سند استراتژی) و سقف ${faDigits(HR_CAP)}٪.`);
  const pol = hr.data.payPolicy[id] || {}, v = hrVariable(id, month), g = el("div", undefined, "bt-grid"), form = el("form", undefined, "bt-form hr-inline");
  const ceil = textInput(pol.ceiling ? faDigits(pol.ceiling) : "", 14), min = textInput(faDigits(pol.min ?? HR_MIN_SCORE), 3), cap = textInput(faDigits(pol.cap ?? HR_CAP), 3);
  field(g, "سقف ماهانهٔ سهم عملکرد (ریال)", ceil); field(g, "حداقل امتیاز برای پرداخت", min); field(g, "سقف ضریب (٪)", cap); form.append(g, submitButton("ثبت قاعده"));
  form.addEventListener("submit", e => { e.preventDefault(); hrGuard(() => {
    const c = hrNum(ceil.value || 0), mn = hrNum(min.value), cp = hrNum(cap.value); if (!Number.isFinite(c) || c < 0) throw new Error("سقف باید عدد نامنفی باشد."); if (!(mn >= 0 && mn <= 100)) throw new Error("حداقل امتیاز بین ۰ تا ۱۰۰ است."); if (!(cp >= 100 && cp <= 200)) throw new Error("سقف ضریب بین ۱۰۰ تا ۲۰۰ است.");
    hr.data.payPolicy[id] = { ceiling: c, min: mn, cap: cp, by: hrMe(), at: new Date().toISOString() }; hrSave(); renderHrdesk(); message("hrdesk-status", "قاعدهٔ سهم عملکرد ثبت شد.");
  }); });
  box.append(form);
  const calc = el("p", undefined, "hr-calc");
  calc.textContent = !v.ceil ? "سقف سهم عملکرد تعیین نشده است." : v.score == null ? "برای این ماه هنوز امتیاز کارنامه نیست." : `امتیاز ${faDigits(v.score)} ← ضریب ${faDigits(Math.round((v.factor || 0) * 100))}٪ ← سهم عملکرد ${frMoneyHr(v.amount)} از سقف ${frMoneyHr(v.ceil)}`;
  box.append(calc);
  if (v.ceil && v.score != null && typeof pyRow === "function") {
    const run = (fin.data.payrollRuns || []).find(r => r.month === month && r.status === "posted");
    if (run) box.append(el("p", "سند حقوق این ماه خورده است؛ سهم عملکرد دیگر به حقوق این ماه منتقل نمی‌شود.", "muted"));
    else box.append(action(`ثبت در حقوق ${faDigits(month)}`, () => askThen({ title: "سهم عملکرد در حقوق این ماه ثبت شود؟", body: `${frMoneyHr(v.amount)} در ستون «سهم عملکرد» حقوق ${faDigits(month)} این نفر می‌نشیند. سند حقوق را همچنان واحد مالی می‌زند.`, ok: "ثبت", danger: false }, () => {
      const m = (fin.data.payrollInputs ||= {})[month] ||= {}; m[id] = { ...(m[id] || {}), kpi: v.amount }; hrSave(); renderHrdesk(); message("hrdesk-status", "سهم عملکرد در حقوق ماه ثبت شد.");
    }), "refresh-button hr-to-pay"));
  }
  return box;
}

function hrPay(id) {
  const box = hrSectionBox("pay", "پرداختی‌ها", "از «حقوق و دستمزد» واحد مالی: ریز اجزای هر ماه، کسورات، علی‌الحساب و خالص. این‌جا فقط نمایش است؛ ثبت حقوق همان‌جا انجام می‌شود.");
  if (typeof pyPeople !== "function" || typeof pyRow !== "function") { box.append(el("p", "بخش حقوق و دستمزد در این نسخه بارگذاری نشده است.", "muted")); return box; }
  const p = pyPeople().find(x => x.id === id);
  if (!p) { box.append(el("p", "قاعدهٔ حقوق این نفر در «حقوق و دستمزد» ثبت یا فعال نشده است.", "muted")); return box; }
  const labels = ["ماه", "حقوق و مزایا", "کسورات", "علی‌الحساب", "خالص", "وضعیت", "ریز اجزا"], rows = [];
  for (const m of hrMonths()) {
    // فقط ماه‌هایی که سند حقوق یا ورودی ماه برای این نفر دارند، به‌علاوهٔ ماه جاری به‌صورت پیش‌نویس
    const run = (fin.data.payrollRuns || []).find(x => x.month === m && x.status === "posted"), line = run?.rows.find(x => x.staffId === id);
    if (!line && !fin.data.payrollInputs?.[m]?.[id] && m !== hrMonthNow()) continue;
    const r = pyRow(p, m); if (!line && !r.gross && !r.deductions && !r.advances) continue;
    const state = !run ? "پیش‌نویس" : line ? (line.paid >= line.net ? "پرداخت‌شده" : line.paid ? "پرداخت ناقص" : "سند خورده") : "در سند نیست";
    const det = el("details", undefined, "hr-pay-detail"); det.append(el("summary", "نمایش"));
    const parts = line?.parts || r.parts, ul = el("ul"); for (const [k, label] of PY_PARTS) if (parts[k]) ul.append(el("li", `${label}: ${frMoneyHr(parts[k])}`)); for (const [k, label] of PY_DED) if (pyNum(r.inp[k])) ul.append(el("li", `${label}: ${frMoneyHr(pyNum(r.inp[k]))}`)); det.append(ul);
    const v = line ? { gross: line.gross, deductions: line.deductions, advances: line.advances, net: line.net } : r;
    rows.push(hrRow([faDigits(m), frMoneyHr(v.gross), frMoneyHr(v.deductions), frMoneyHr(v.advances), frMoneyHr(v.net), state, det], labels));
  }
  if (!rows.length) box.append(el("p", "در دوازده ماه اخیر پرداختی برای این نفر محاسبه نشده است.", "muted")); else box.append(hrTable(labels, rows, "hr-pay"));
  return box;
}

function hrAttendance(id, month) {
  const box = hrSectionBox("attendance", "حضور و نظم", "خلاصهٔ ماهانه از دستگاه حضور یا دفتر پذیرش؛ دفعات تأخیر و غیبت در شاخص‌های نظم به کار می‌رود.");
  const key = `${id}|${month}`, a = hr.data.attendance[key] || {}, g = el("div", undefined, "bt-grid"), form = el("form", undefined, "bt-form hr-inline");
  const f = Object.fromEntries([["workDays", "روز کاری"], ["lateCount", "دفعات تأخیر"], ["lateMinutes", "جمع دقیقهٔ تأخیر"], ["absences", "روز غیبت"], ["leaveDays", "روز مرخصی"], ["overtime", "ساعت اضافه‌کاری"]].map(([k, l]) => { const i = textInput(a[k] == null ? "" : faDigits(a[k]), 5); i.inputMode = "numeric"; field(g, l, i); return [k, i]; }));
  const note = textInput(a.note, 200); field(g, "یادداشت", note, true); form.append(g, submitButton(`ثبت حضور ${faDigits(month)}`));
  form.addEventListener("submit", e => { e.preventDefault(); hrGuard(() => {
    const rec = { staffId: id, month, note: note.value.trim(), by: hrMe(), at: new Date().toISOString() };
    for (const [k, i] of Object.entries(f)) { const raw = i.value.trim(); if (raw === "") continue; const n = hrNum(raw); if (!Number.isFinite(n) || n < 0) throw new Error("عددهای حضور باید نامنفی باشند."); rec[k] = n; }
    hr.data.attendance[key] = rec; hrSave(); renderHrdesk(); message("hrdesk-status", "حضور ماه ثبت شد.");
  }); });
  box.append(form);
  const labels = ["ماه", "روز کاری", "تأخیر (دفعه / دقیقه)", "غیبت", "مرخصی", "اضافه‌کاری", "یادداشت"], rows = [];
  for (const m of hrMonths()) { const x = hr.data.attendance[`${id}|${m}`]; if (x) rows.push(hrRow([faDigits(m), faDigits(x.workDays ?? "—"), `${faDigits(x.lateCount ?? 0)} / ${faDigits(x.lateMinutes ?? 0)}`, faDigits(x.absences ?? 0), faDigits(x.leaveDays ?? 0), faDigits(x.overtime ?? 0), x.note || "—"], labels)); }
  if (rows.length) box.append(hrTable(labels, rows, "hr-att"));
  return box;
}

function hrDiscipline(id) {
  const box = hrSectionBox("discipline", "تشویقی و انضباطی");
  const kinds = Object.keys(HR_DISCIPLINE), pick = e => !!HR_DISCIPLINE[e.kind];
  box.append(hrEventList(id, pick, "موردی ثبت نشده است."), hrEventForm(id, kinds, "ثبت مورد")); return box;
}

function hrReview(id, month) {
  const box = hrSectionBox("review", "گزارش کیفی ماهانه", "جمع‌بندی سرپرست یا مدیر: نقاط قوت، آنچه باید بهتر شود و امتیاز کلی ۱ تا ۵ (در شاخص «ارزیابی کیفی» به کار می‌رود).");
  const key = `${id}|${month}`, r = hr.data.reviews[key] || {}, g = el("div", undefined, "bt-grid"), form = el("form", undefined, "bt-form hr-inline");
  const rating = hrSelect(["", "1", "2", "3", "4", "5"].map(x => ({ id: x, name: x ? faDigits(x) : "انتخاب کنید" })), r.rating ? String(r.rating) : ""), strong = hrArea(r.strengths, 800), improve = hrArea(r.improve, 800), summary = hrArea(r.summary, 1200);
  field(g, "امتیاز کلی", rating); field(g, "نقاط قوت", strong, true); field(g, "نیاز به بهبود", improve, true); field(g, "خلاصه و تصمیم", summary, true); form.append(g, submitButton(`ثبت گزارش ${faDigits(month)}`));
  form.addEventListener("submit", e => { e.preventDefault(); hrGuard(() => {
    if (!rating.value && !summary.value.trim()) throw new Error("دست‌کم امتیاز یا خلاصه را بنویسید.");
    hr.data.reviews[key] = { staffId: id, month, rating: rating.value ? Number(rating.value) : null, strengths: strong.value.trim(), improve: improve.value.trim(), summary: summary.value.trim(), by: hrMe(), at: new Date().toISOString() }; hrSave(); renderHrdesk(); message("hrdesk-status", "گزارش کیفی ثبت شد.");
  }); });
  box.append(form);
  const past = hrMonths().filter(m => m !== month && hr.data.reviews[`${id}|${m}`]);
  if (past.length) { const ol = el("ol", undefined, "hr-timeline"); for (const m of past) { const x = hr.data.reviews[`${id}|${m}`]; const li = el("li"); li.append(el("strong", `${faDigits(m)}${x.rating ? ` · ${faDigits(x.rating)} از ۵` : ""}`), el("span", x.summary || x.strengths || ""), el("small", `ثبت: ${x.by || "—"}`, "muted")); ol.append(li); } box.append(ol); }
  return box;
}

function renderHrdesk() {
  const root = byId("hrdesk-root"); if (!root) return; root.replaceChildren();
  if (hrState.open && staff.some(s => s.id === hrState.open)) renderHrFile(root, hrState.open); else { hrState.open = ""; renderHrList(root); }
}
document.addEventListener("clinic:view", e => { if (e.detail === "hrdesk") renderHrdesk(); });
