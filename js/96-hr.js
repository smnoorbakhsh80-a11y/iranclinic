"use strict";
// کارتابل پرسنل (منابع انسانی) — درخواست مدیر ۱۴۰۵/۰۹/۲۹
// برای هر نفر یک پروندهٔ کامل عمودی: رزومه و جایگاه، سابقه در سازمان، فعالیت ماه‌به‌ماه، شاخص‌های عملکرد بر پایهٔ شرح وظایف،
// سهم عملکرد در دریافتی، پرداختی هر ماه با ریز اجزا (از «حقوق و دستمزد»)، حضور و نظم، تشویقی و انضباطی، گزارش کیفی ماهانه.
// فقط مدیر: مجموعه‌های hr.* را سرور فقط به مدیر می‌دهد و فقط از مدیر می‌پذیرد (server._store_allowed و access.pull_allowed).

const hr = { data: { profiles: {}, events: {}, attendance: {}, kpis: {}, kpiValues: {}, reviews: {}, payPolicy: {} } };
const hrState = { open: "", unit: "", status: "", q: "", month: "", tab: "perf", edit: false };
storeRoots = (orig => function () { const out = orig(); for (const [k, v] of Object.entries(hr.data)) out.push([`hr.${k}`, v]); return out; })(storeRoots);

LUCIDE["id-card"] ||= '<path d="M16 10h2"/><path d="M16 14h2"/><path d="M6.17 15a3 3 0 0 1 5.66 0"/><circle cx="9" cy="11" r="2"/><rect x="2" y="5" width="20" height="14" rx="2"/>';
{
  if (!ALL_HUBS.some(h => h.id === "hr")) {
    const i = ALL_HUBS.findIndex(h => h.id === "settings");
    ALL_HUBS.splice(i < 0 ? ALL_HUBS.length : i, 0, { id: "hr", t: "منابع انسانی", ic: "id-card", v: ["hrdesk"] });
  }
  TAB_LABEL.hrdesk = "کارتابل و کارنامهٔ پرسنل"; titles.hrdesk = "کارتابل و کارنامهٔ پرسنل"; permViews.hrdesk = "*";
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
  // کارنامهٔ افراد (منتقل‌شده از «کارنامهٔ عملکرد»): کار ثبت‌شده در پنل، امتیاز شاخص‌ها و موضوع‌های فوری هر نفر
  const labels = ["نام", "جایگاه", "بخش", "کار ثبت‌شده در ماه", "امتیاز شاخص‌ها", "وضعیت", "حضور این ماه", "نیاز به تصمیم"];
  const rank = { red: 0, amber: 1, "": 3, green: 2 };
  const rows = people.map(s => {
    const p = hrProfile(s.id), sc = hrScore(s.id, month).score, att = hr.data.attendance[`${s.id}|${month}`], w = hrWork(s.id, month);
    const parts = typeof perfParts === "function" ? perfParts(w) : [], band = sc != null ? hrBand(sc) : perfBand(typeof perfPersonRatio === "function" ? perfPersonRatio(w) : null);
    const ins = hrInsights(s.id, month), urgent = ins.filter(x => x.level === "high"), mid = ins.filter(x => x.level === "mid");
    const name = action(s.name, () => { hrState.open = s.id; hrState.tab = "perf"; renderHrdesk(); window.scrollTo(0, 0); }, "row-open hr-open");
    const need = urgent.length ? perfFlag("red", `${faDigits(urgent.length)} فوری: ${urgent[0].title}`) : mid.length ? perfFlag("amber", mid[0].title) : perfFlag("", "—");
    const tr = hrRow([name, p.title || "—", units[s.unit] || "—", parts.join("؛ ") || "داده ندارد", sc == null ? "—" : `${faDigits(sc)} از ۱۰۰`,
      band ? perfFlag(band, LIVE_BAND_TEXT[band]) : perfFlag("", parts.length ? "نمونه کم" : "داده ندارد"), att ? `${faDigits(att.lateCount || 0)} تأخیر · ${faDigits(att.absences || 0)} غیبت` : "ثبت نشده", need], labels, band ? `band-${band}` : "");
    tr.dataset.rank = urgent.length ? 0 : mid.length ? 1 : (rank[band] ?? 3) + 1;
    return tr;
  }).sort((a, b) => a.dataset.rank - b.dataset.rank);
  root.append(el("p", `کارنامهٔ افراد در ${faDigits(month)}: فقط کار ثبت‌شده در پنل و شاخص‌های شرح وظایف. با کمتر از ۵ مورد داوری نمی‌شود. کسانی که تصمیم فوری لازم دارند بالای فهرست‌اند.`, "muted hr-list-note"));
  root.append(hrTable(labels, rows, "hr-list"));
  if (!rows.length) root.append(el("p", "کسی با این فیلترها نیست.", "data-message"));
}

// ───── کارتابل یک نفر: سربرگ پروفایل با نوار کارنامه، جمع‌بندی و پیشنهاد، و چهار زبانه
const HR_TABS = [["perf", "کارنامه", ["trend", "kpi", "activity"]], ["role", "جایگاه و سابقه", ["resume", "history"]], ["pay", "دریافتی", ["variable", "pay"]], ["conduct", "نظم و ارزیابی", ["attendance", "discipline", "review"]]];
const hrTabOf = sec => HR_TABS.find(t => t[2].includes(sec))?.[0] || "perf";
function renderHrFile(root, id) {
  const month = hrState.month ||= hrMonthNow(), sc = hrScore(id, month), tab = HR_TABS.some(t => t[0] === hrState.tab) ? hrState.tab : (hrState.tab = "perf");
  const wrap = el("div", undefined, "hr-file"); root.append(wrap);
  wrap.append(action("بازگشت به فهرست", () => { hrState.open = ""; hrState.edit = false; renderHrdesk(); }, "text-button cc-back hr-back"));
  wrap.append(hrProfileCard(id, month, sc));
  try { wrap.append(hrInsightBox(id, month)); } catch (e) { wrap.append(el("p", `جمع‌بندی ساخته نشد: ${e.message}`, "data-message warning")); }
  const nav = el("nav", undefined, "hr-tabs"); nav.setAttribute("role", "tablist"); nav.setAttribute("aria-label", "بخش‌های کارتابل");
  for (const [k, t] of HR_TABS) { const b = el("button", t, "hr-tab"); b.type = "button"; b.setAttribute("role", "tab"); b.setAttribute("aria-selected", String(k === tab)); b.dataset.tab = k; b.addEventListener("click", () => { hrState.tab = k; renderHrdesk(); }); nav.append(b); }
  wrap.append(nav);
  const panel = el("div", undefined, "hr-tabpanel"); panel.setAttribute("role", "tabpanel"); wrap.append(panel);
  const make = { trend: hrTrend, kpi: hrKpi, activity: hrActivity, resume: hrResume, history: hrHistory, variable: hrVariableBox, pay: hrPay, attendance: hrAttendance, discipline: hrDiscipline, review: hrReview };
  for (const sec of HR_TABS.find(t => t[0] === tab)[2]) { try { panel.append(make[sec](id, month)); } catch (e) { panel.append(el("p", `بخشی ساخته نشد: ${e.message}`, "data-message warning")); } }
}

function hrProfileCard(id, month, sc) {
  const s = hrPerson(id), p = hrProfile(id), card = el("section", undefined, "hr-profile"); card.id = "hr-sec-summary";
  const top = el("div", undefined, "hr-profile-top"), who = el("div", undefined, "hr-who");
  const av = el("span", String(s.name || "؟").trim().charAt(0), "hr-avatar"); av.setAttribute("aria-hidden", "true");
  const txt = el("div", undefined, "hr-who-text"); txt.append(el("h2", s.name), el("p", [p.title || "جایگاه ثبت نشده", units[s.unit] || ""].filter(Boolean).join(" · "), "hr-role"));
  const chips = el("ul", undefined, "hr-meta"), sup = p.supervisor ? staffName(p.supervisor) : "";
  for (const [t, cls] of [[p.status || "فعال", (p.status || "فعال") === "فعال" ? "is-ok" : "is-warn"], [p.contract, ""], [hrTenure(p.hireDate) ? `${hrTenure(p.hireDate)} سابقه` : "", ""], [p.hireDate ? `از ${faDigits(p.hireDate)}` : "", ""], [sup ? `سرپرست: ${sup}` : "", ""]]) if (t) chips.append(el("li", t, cls));
  txt.append(chips); who.append(av, txt);
  const side = el("div", undefined, "hr-profile-side"), ms = hrMonthSelect(month, m => { hrState.month = m; renderHrdesk(); }); ms.id = "hr-month"; ms.setAttribute("aria-label", "ماه کارتابل");
  side.append(hrFlag(sc.score), ms);
  top.append(who, side); card.append(top);
  // نوار کارنامهٔ ماه: کار ثبت‌شده در پنل، نظم و ارزیابی (بدون مبلغ)
  const w = hrWork(id, month), att = hr.data.attendance[`${id}|${month}`], rev = hr.data.reviews[`${id}|${month}`], pct = (a, b) => b ? `${faDigits(Math.round(100 * a / b))}٪` : "—";
  const evs = Object.values(hr.data.events).filter(e => e.staffId === id && String(e.date).startsWith(month) && HR_DISCIPLINE[e.kind]);
  const dl = el("dl", undefined, "hr-stats");
  for (const [k, v, sub] of [
    ["امتیاز شاخص‌ها", sc.score == null ? "—" : faDigits(sc.score), sc.total ? `${faDigits(sc.covered)} از ${faDigits(sc.total)} وزن داده دارد` : "شاخص تعریف نشده"],
    ["لید", faDigits(w.leads || 0), w.leads ? `${pct(w.result, w.leads)} دارای نتیجه` : "در این ماه"],
    ["نوبت", faDigits(w.booked || 0), w.past ? `حضور ${pct(w.came, w.past)}` : "در این ماه"],
    ["پیگیری", w.due ? `${faDigits(w.fuDone)} از ${faDigits(w.due)}` : "—", w.late ? `${faDigits(w.late)} عقب` : "سررسیدهٔ ماه"],
    ["نظم", att ? `${faDigits(att.lateCount || 0)} تأخیر` : "—", att ? `${faDigits(att.absences || 0)} غیبت` : "ثبت نشده"],
    ["ارزیابی", rev?.rating ? `${faDigits(rev.rating)} از ۵` : "—", `${faDigits(evs.filter(e => HR_DISCIPLINE[e.kind] === "plus").length)} تشویقی · ${faDigits(evs.filter(e => HR_DISCIPLINE[e.kind] === "minus").length)} انضباطی`],
  ]) { const d = el("div"); d.append(el("dt", k), el("dd", v), el("small", sub)); dl.append(d); }
  card.append(dl);
  return card;
}

// روند شش ماه (همان شمارش کارنامهٔ عملکرد)
function hrTrend(id) {
  const box = hrSectionBox("trend", "روند شش ماه", "کار ثبت‌شده در پنل و امتیاز شاخص‌ها در هر ماه. داوری هر ماه جدا و با دست‌کم ۵ مورد است.");
  const labels = ["ماه", "لید / دارای نتیجه", "نوبت / حضور", "پیگیری انجام / سررسید", "امتیاز شاخص‌ها", "وضعیت"], pct = (a, b) => b ? `${faDigits(Math.round(100 * a / b))}٪` : "—";
  const rows = hrMonths(6).map(m => {
    const w = hrWork(id, m), sc = hrScore(id, m).score, r = typeof perfPersonRatio === "function" ? perfPersonRatio(w) : null, b = sc != null ? hrBand(sc) : perfBand(r);
    return hrRow([faDigits(m), `${faDigits(w.leads || 0)} / ${pct(w.result, w.leads)}`, `${faDigits(w.booked || 0)} / ${pct(w.came, w.past)}`, `${faDigits(w.fuDone || 0)} / ${faDigits(w.due || 0)}`, sc == null ? "—" : `${faDigits(sc)} از ۱۰۰`,
      b ? perfFlag(b, LIVE_BAND_TEXT[b]) : perfFlag("", (w.leads || w.booked || w.due) ? "نمونه کم" : "داده ندارد")], labels, b ? `band-${b}` : "");
  });
  box.append(hrTable(labels, rows, "hr-trend")); return box;
}

// ───── جمع‌بندی و پیشنهاد تصمیم برای هر نفر: از عددها به نتیجه و اقدام (حقوق و دریافتی در تحلیل نمی‌آید)
function hrInsights(id, month) {
  const out = [], s = hrPerson(id), p = hrProfile(id), w = hrWork(id, month), sc = hrScore(id, month), att = hr.data.attendance[`${id}|${month}`];
  const prev = hrMonths(4).slice(1).map(m => hrScore(id, m).score), pct = (a, b) => Math.round(100 * a / b);
  const add = (level, title, why, act) => out.push({ level, title, why, act });
  if (!(hr.data.kpis[id] || []).length) add("mid", "شاخص‌های این نفر تعریف نشده است", "بدون شاخص، امتیاز کارنامه و سهم عملکرد ساخته نمی‌شود و داوری فقط به کار ثبت‌شده در پنل محدود می‌ماند.", `از زبانهٔ «کارنامه» الگوی شاخص ${units[s.unit] || "بخش"} را اضافه کنید و هدف و وزن را با شرح وظایف همین نفر تطبیق دهید.`);
  if (sc.score != null && sc.score < 80) {
    const weak = sc.rows.filter(r => r.ach != null && r.k.weight > 0).sort((a, b) => a.ach - b.ach).slice(0, 2);
    const names = weak.map(r => `«${r.k.title}» ${faDigits(Math.round(r.ach * 100))}٪`).join(" و ");
    add(sc.score < 70 ? "high" : "mid", sc.score < 70 ? "امتیاز کارنامه زیر حد قابل قبول است" : "امتیاز کارنامه زیر نظر است", `امتیاز ${faDigits(sc.score)} از ۱۰۰ است${names ? `؛ بیشترین عقب‌ماندگی در ${names} تحقق است` : ""}.${sc.covered < sc.total ? ` فقط ${faDigits(sc.covered)} از ${faDigits(sc.total)} وزن شاخص‌ها داده دارد؛ مقدارهای خالی را هم پر کنید.` : ""}`,
      sc.score < 70 ? `روی ${weak[0] ? `«${weak[0].k.title}»` : "شاخص ضعیف"} یک هدف هفتگی مشخص با او بگذارید و هفتهٔ بعد مرور کنید. زیر ${faDigits(hrVariable(id, month).min)} سهم عملکرد این ماه صفر می‌شود؛ این را شفاف به او بگویید.` : `دلیل عقب‌ماندگی ${weak[0] ? `«${weak[0].k.title}»` : ""} را با او بررسی کنید تا ماه بعد به محدودهٔ مرتب برسد.`);
  }
  if (!String(p.duties || "").trim()) add("low", "شرح وظایف ثبت نشده است", "شاخص‌ها باید به خط‌های شرح وظایف وصل باشند تا روشن باشد هر عدد از کدام کار می‌آید.", "در زبانهٔ «جایگاه و سابقه» شرح وظایف را خط‌به‌خط بنویسید.");
  if (w.leads >= PERF_MIN_N && w.result / w.leads < 0.8) add(w.result / w.leads < 0.63 ? "high" : "mid", "ثبت نتیجهٔ تماس عقب است", `از ${faDigits(w.leads)} لید این ماه فقط ${faDigits(pct(w.result, w.leads))}٪ نتیجهٔ تماس دارد؛ هدف ۹۰٪ است. لید بی‌نتیجه یعنی پیگیری بعدی گم می‌شود.`, "هر صبح صف «بدون نتیجه» با او مرور شود و قاعدهٔ تماس اول تا ۲۴ ساعت سخت‌گیرانه اجرا شود. اگر حجم لید بیش از ظرفیت است، بخشی به کارشناس دیگر برود.");
  if (w.past >= PERF_MIN_N && w.came / w.past < 0.45) add("mid", "نوبت‌هایش کم به حضور می‌رسد", `حضور نوبت‌های او ${faDigits(pct(w.came, w.past))}٪ است؛ نرخ سند ۵۵٪ است.`, "تماس تأیید یک روز پیش از نوبت را از او بخواهید و ده تماس اخیرش را بشنوید تا ببینید بیمار با تعهد کافی نوبت می‌گیرد یا نه.");
  if (w.due >= PERF_MIN_N && w.late >= 3) add(w.fuDone / w.due < 0.7 ? "high" : "mid", "پیگیری‌های سررسیده عقب مانده است", `${faDigits(w.late)} پیگیری از ${faDigits(w.due)} پیگیری سررسیدهٔ ماه انجام نشده است.`, "اول ببینید بار کار بیش از ظرفیت است یا ترتیب کارها؛ اگر بار زیاد است، تقسیم پرونده‌ها را تغییر دهید، وگرنه برنامهٔ روزانه با او بچینید.");
  if (att && (att.lateCount || 0) > 2) add((att.lateCount || 0) > 5 ? "high" : "mid", "تأخیر بیش از حد مجاز", `${faDigits(att.lateCount)} بار تأخیر در این ماه ثبت شده است؛ حد مجاز ۲ بار است.`, "گفت‌وگوی رودررو و ثبت «تذکر شفاهی» در زبانهٔ «نظم و ارزیابی»؛ اگر ماه بعد تکرار شد، مطابق آیین‌نامه اخطار کتبی.");
  if (att && (att.absences || 0) >= 2) add("mid", "غیبت ثبت شده است", `${faDigits(att.absences)} روز غیبت در این ماه.`, "علت را بپرسید و اگر موجه نیست، در موارد انضباطی ثبت کنید.");
  const last = [sc.score, ...prev].filter(x => x != null);
  if (last.length >= 3 && last[0] < last[1] && last[1] < last[2]) add("high", "سه ماه پیاپی افت امتیاز", `امتیاز از ${faDigits(last[2])} به ${faDigits(last[0])} رسیده است.`, "جلسهٔ مربیگری با هدف مشخص برای ماه بعد بگذارید و نتیجه را در گزارش کیفی همین ماه بنویسید.");
  if (sc.score != null && sc.score >= 100 && prev[0] != null && prev[0] >= 100) add("good", "دو ماه پیاپی بالاتر از هدف", `امتیاز این ماه ${faDigits(sc.score)} و ماه قبل ${faDigits(prev[0])} است.`, "تشویق کتبی ثبت کنید و او را برای آموزش همکاران یا مسئولیت بیشتر در نظر بگیرید.");
  else if (sc.score != null && sc.score >= 80 && !out.some(x => x.level === "high")) add("good", "در مسیر هدف", `امتیاز ${faDigits(sc.score)} از ۱۰۰ است.`, "روال فعلی را حفظ کنید؛ نیاز به اقدام ویژه نیست.");
  if (!w.leads && !w.booked && !w.due && !(hr.data.kpiValues[`${id}|${month}`] && Object.keys(hr.data.kpiValues[`${id}|${month}`]).length)) add("low", "کار این نفر در پنل دیده نمی‌شود", "این ماه هیچ لید، نوبت، پیگیری یا مقدار شاخص دستی برای او ثبت نشده است. این یعنی نبود داده، نه لزوماً نبود کار.", "یا کار او در پنل ثبت شود، یا شاخص دستی ماهانه تعریف و هر ماه پر شود.");
  const order = { high: 0, mid: 1, low: 2, good: 3 };
  return out.sort((a, b) => order[a.level] - order[b.level]);
}
const HR_LEVEL = { high: ["red", "فوری"], mid: ["amber", "مهم"], low: ["", "پیشنهاد"], good: ["green", "خوب"] };
function hrInsightBox(id, month) {
  const box = el("section", undefined, "hr-insight"); box.id = "hr-sec-insight";
  const list = hrInsights(id, month), urgent = list.filter(x => x.level === "high").length;
  box.append(el("h3", "جمع‌بندی و پیشنهاد"));
  box.append(el("p", urgent ? `${faDigits(urgent)} موضوع فوری برای ${faDigits(month)} هست؛ اول همین‌ها را تصمیم بگیرید.` : list.some(x => x.level === "mid") ? "موضوع فوری نیست، اما چند مورد برای بهتر شدن کار هست." : "کار این ماه در مسیر است.", "hr-insight-lead"));
  const ol = el("ol", undefined, "hr-insight-list");
  for (const x of list) {
    const [band, label] = HR_LEVEL[x.level], li = el("li", undefined, `lvl-${x.level}`);
    const head = el("div", undefined, "hr-insight-head"); head.append(perfFlag(band, label), el("strong", x.title));
    li.append(head, el("p", x.why, "hr-insight-why")); const a = el("p", undefined, "hr-insight-act"); a.append(el("b", "پیشنهاد: "), document.createTextNode(x.act)); li.append(a); ol.append(li);
  }
  box.append(ol);
  return box;
}

const frMoneyHr = v => typeof frMoney === "function" ? `${frMoney(v)} ریال` : `${faDigits(v)} ریال`;

function hrResume(id) {
  const p0 = hrProfile(id);
  if (!hrState.edit && p0.staffId) {
    const box = hrSectionBox("resume", "رزومه و جایگاه"), dl = el("dl", undefined, "hr-dl");
    const lines = v => { const ul = el("ul", undefined, "hr-lines"); for (const x of String(v || "").split("\n").map(y => y.trim()).filter(Boolean)) ul.append(el("li", x)); return ul.children.length ? ul : el("span", "—", "muted"); };
    for (const [k, v, multi] of [["جایگاه سازمانی", p0.title], ["سرپرست مستقیم", p0.supervisor ? staffName(p0.supervisor) : ""], ["نوع همکاری", p0.contract], ["شروع همکاری", p0.hireDate ? faDigits(p0.hireDate) : ""], ["تحصیلات", p0.education], ["شرح وظایف", p0.duties, true], ["مهارت‌ها و گواهی‌ها", p0.skills, true], ["سوابق کاری پیشین", p0.prevJobs, true], ["خلاصهٔ رزومه", p0.resume, true]]) {
      const d = el("div", undefined, multi ? "hr-dl-wide" : ""); const dd = el("dd"); dd.append(multi ? lines(v) : document.createTextNode(v || "—")); d.append(el("dt", k), dd); dl.append(d);
    }
    box.append(dl, action("ویرایش رزومه و جایگاه", () => { hrState.edit = true; renderHrdesk(); }, "text-button hr-edit"));
    return box;
  }
  const p = p0, box = hrSectionBox("resume", "رزومه و جایگاه"), form = el("form", undefined, "bt-form hr-form"), g = el("div", undefined, "bt-grid");
  const f = {
    title: textInput(p.title, 80), supervisor: staffSelect(p.supervisor || "", "بدون سرپرست"), contract: hrSelect(["", ...HR_CONTRACT].map(x => ({ id: x, name: x || "انتخاب کنید" })), p.contract || ""),
    hireDate: textInput(p.hireDate ? faDigits(p.hireDate) : "", 10), status: hrSelect(HR_STATUS, p.status || "فعال"), education: textInput(p.education, 120),
    skills: hrArea(p.skills, 600), prevJobs: hrArea(p.prevJobs, 1500), duties: hrArea(p.duties, 2000), resume: hrArea(p.resume, 3000),
  };
  f.hireDate.placeholder = "۱۴۰۳/۰۲/۱۰"; f.hireDate.inputMode = "numeric";
  field(g, "جایگاه سازمانی", f.title); field(g, "سرپرست مستقیم", f.supervisor); field(g, "نوع همکاری", f.contract); field(g, "تاریخ شروع همکاری", f.hireDate); field(g, "وضعیت", f.status); field(g, "تحصیلات", f.education);
  field(g, "شرح وظایف (هر وظیفه یک خط؛ شاخص‌ها به همین خط‌ها وصل می‌شوند)", f.duties, true); field(g, "مهارت‌ها و گواهی‌ها", f.skills, true); field(g, "سوابق کاری پیشین (هر مورد یک خط: سازمان، نقش، مدت)", f.prevJobs, true); field(g, "خلاصهٔ رزومه", f.resume, true);
  form.append(g, submitButton("ثبت رزومه و جایگاه"));
  if (p0.staffId) form.append(action("انصراف", () => { hrState.edit = false; renderHrdesk(); }, "text-button hr-cancel"));
  form.addEventListener("submit", e => { e.preventDefault(); hrGuard(() => {
    const hire = normalizeDigits(f.hireDate.value).trim(); if (hire && !hrDateOk(hire)) throw new Error("تاریخ شروع را مثل ۱۴۰۳/۰۲/۱۰ بنویسید.");
    const old = hr.data.profiles[id]; hr.data.profiles[id] = { ...(old || {}), staffId: id, title: f.title.value.trim(), supervisor: f.supervisor.value, contract: f.contract.value, hireDate: hire, status: f.status.value, education: f.education.value.trim(), skills: f.skills.value.trim(), prevJobs: f.prevJobs.value.trim(), duties: f.duties.value.trim(), resume: f.resume.value.trim(), by: hrMe(), at: new Date().toISOString() };
    if (!old && hire && !Object.values(hr.data.events).some(x => x.staffId === id && x.kind === "استخدام")) { const eid = hrId("hr-ev"); hr.data.events[eid] = { id: eid, staffId: id, date: hire, kind: "استخدام", text: f.title.value.trim(), by: hrMe() }; }
    hrState.edit = false; hrSave(); renderHrdesk(); message("hrdesk-status", "رزومه و جایگاه ثبت شد.");
  }); });
  box.append(form); return box;
}

// فرم‌های افزودن بسته می‌مانند تا کارتابل خلوت باشد؛ بعد از خطا یا برای آزمون باز می‌شوند.
function hrFold(title, node) { const d = el("details", undefined, "hr-fold"); d.append(el("summary", title), node); return d; }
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
  box.append(hrEventList(id, e => HR_HISTORY.includes(e.kind), "هنوز رویدادی ثبت نشده است."), hrFold("افزودن رویداد به سابقه", hrEventForm(id, HR_HISTORY, "افزودن به سابقه"))); return box;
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
  box.append(hrFold("افزودن شاخص تازه", form)); return box;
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
  box.append(hrEventList(id, pick, "موردی ثبت نشده است."), hrFold("ثبت مورد تشویقی یا انضباطی", hrEventForm(id, kinds, "ثبت مورد"))); return box;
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
