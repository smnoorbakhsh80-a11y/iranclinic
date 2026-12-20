"use strict";
// کارنامهٔ عملکرد (شروع واحد منابع انسانی) — ۱۴۰۵/۰۹/۲۹
// فقط شاخص‌های عملکردی که از دادهٔ خود پنل شمرده می‌شوند. هیچ دادهٔ حقوق، دستمزد یا پاداش در این صفحه نیست.
// هدف‌های سند استراتژی دی تا اسفند ۱۴۰۵ فقط با کلیک مدیر و با وضعیت «پیشنهادی» ثبت می‌شوند؛ هدف موجود بازنویسی نمی‌شود.

const PERF_OBESITY = ["اسلیو", "مینی بای‌پس", "اسلیوپلاس", "اسلیو/کیسه صفرا"];
const PERF_THERAPY = ["فتق", "کیسه صفرا"];
// قاعدهٔ پایش هفتگی سند (بخش ۹): زیر ۷۰ تا ۸۰٪ سهم متناسب = چراغ قرمز. اینجا: ۸۰٪ به بالا مرتب، ۷۰ تا ۸۰٪ زیر نظر، زیر ۷۰٪ فوری.
const PERF_BAND = { green: 0.8, amber: 0.7 }, PERF_MIN_N = 5;
// عددهای پایهٔ سند استراتژی؛ مبلغ‌ها میلیون تومان‌اند و به ریال تبدیل می‌شوند.
const PERF_STRATEGY = {
  "1405/10": { "کلینیک|هدف کنترلی عمل چاقی": 60, "آمپول|تعداد دوز": 130, "کلینیک|تعداد عمل چاقی": 45, "کلینیک|تعداد عمل درمانی": 6, "کلینیک|بودجهٔ تبلیغات": 625e7, "کال‌سنتر|تعداد لید": 720, "کال‌سنتر|نوبت مطب": 126, "کال‌سنتر|تعداد حضور در مطب": 69, "کال‌سنتر|نرخ نوبت به لید": 17.5, "کال‌سنتر|نرخ حضور": 55, "زیبایی|درآمد": 600e7 },
  "1405/11": { "کلینیک|هدف کنترلی عمل چاقی": 65, "آمپول|تعداد دوز": 150, "کلینیک|تعداد عمل چاقی": 50, "کلینیک|تعداد عمل درمانی": 8, "کلینیک|بودجهٔ تبلیغات": 873e7, "کال‌سنتر|تعداد لید": 800, "کال‌سنتر|نوبت مطب": 140, "کال‌سنتر|تعداد حضور در مطب": 77, "کال‌سنتر|نرخ نوبت به لید": 17.5, "کال‌سنتر|نرخ حضور": 55, "زیبایی|درآمد": 800e7 },
  "1405/12": { "کلینیک|هدف کنترلی عمل چاقی": 65, "آمپول|تعداد دوز": 160, "کلینیک|تعداد عمل چاقی": 50, "کلینیک|تعداد عمل درمانی": 10, "کلینیک|بودجهٔ تبلیغات": 742e7, "کال‌سنتر|تعداد لید": 800, "کال‌سنتر|نوبت مطب": 140, "کال‌سنتر|تعداد حضور در مطب": 77, "کال‌سنتر|نرخ نوبت به لید": 17.5, "کال‌سنتر|نرخ حضور": 55, "زیبایی|درآمد": 1000e7 },
};
// جدول «مسئول هر مرحله» در سند استراتژی، برای خط جراحی چاقی و زیبایی
const PERF_STAGE = {
  fatemeh: "جذب", setayesh: "محتوا و دایرکت", salmani: "تبدیل به نوبت", mohseni: "تبدیل به نوبت", reception: "حضور و عمل", ghouti: "حضور و عمل",
  ghaffari: "خدمت دوم و بازگشت", ima: "خدمت دوم و بازگشت", zakeri: "خدمت دوم و بازگشت", khoshsorour: "خدمت دوم و بازگشت؛ زیبایی", dorsa: "خدمت دوم و بازگشت؛ زیبایی", ghasemi: "زیبایی",
};
const perfState = { month: "", open: "" };

{
  const rep = ALL_HUBS.find(h => h.id === "reports");
  if (rep && !rep.v.includes("performance")) { rep.v.splice(rep.v.indexOf("targets") + 1, 0, "performance"); for (const g of rep.g || []) if (g[1].includes("targets")) g[1].splice(g[1].indexOf("targets") + 1, 0, "performance"); }
  TAB_LABEL.performance = "کارنامهٔ بخش‌ها"; titles.performance = "کارنامهٔ بخش‌ها"; permViews.performance = "*";
  if (typeof SUB_ICON === "object") SUB_ICON.performance = "users";
}

function perfMonths() {
  const now = targetsMonthNow(), list = [now];
  for (const m of Object.keys(PERF_STRATEGY)) if (!list.includes(m)) list.push(m);
  return list;
}

function perfBand(ratio) { return ratio == null ? "" : ratio >= PERF_BAND.green ? "green" : ratio >= PERF_BAND.amber ? "amber" : "red"; }

// شمارش واقعی هر شاخص در یک ماه؛ null یعنی از پنل شمرده نمی‌شود
function perfActuals(month) {
  const st = demo.state, inMonth = iso => !!iso && sheetDate(String(iso).slice(0, 10)).slice(0, 7) === month;
  const done = st.surgeries.filter(s => s.status === "completed" && inMonth(s.actualDate || s.date));
  const leads = st.leads.filter(l => inMonth(l.receivedDate));
  const appts = st.appointments.filter(a => inMonth(a.date) && a.status !== "cancelled");
  const past = appts.filter(a => a.date < todayISO), came = past.filter(a => a.status === "arrived");
  const due = st.followups.filter(f => inMonth(f.dueDate) && f.dueDate <= todayISO);
  const pct = (a, b) => b ? Math.round(1000 * a / b) / 10 : null;
  return {
    "کلینیک|تعداد عمل چاقی": done.filter(s => PERF_OBESITY.includes(s.type)).length,
    "کلینیک|تعداد عمل درمانی": done.filter(s => PERF_THERAPY.includes(s.type)).length,
    "کلینیک|جمع عمل": done.length,
    "کال‌سنتر|تعداد لید": leads.length,
    "کال‌سنتر|نوبت مطب": appts.length,
    "کال‌سنتر|تعداد حضور در مطب": appts.filter(a => a.status === "arrived").length,
    "کال‌سنتر|نرخ نوبت به لید": pct(leads.filter(l => st.appointments.some(a => a.leadId === l.id && a.status !== "cancelled")).length, leads.length),
    "کال‌سنتر|نرخ حضور": pct(came.length, past.length),
    "کال‌سنتر|درصد تماس دارای نتیجه": pct(leads.filter(l => demo.hasLeadResult(l.id)).length, leads.length),
    "اتاق قوتی|تعیین وقت عمل": st.surgeries.filter(s => inMonth(s.at)).length,
    "پشتیبانی|درصد تماس‌های به‌موقع": pct(due.filter(f => f.status === "done").length, due.length),
  };
}

function perfUnitRows(month) {
  const act = perfActuals(month), rows = [];
  for (const [key, done] of Object.entries(act)) {
    const [unit, metric] = key.split("|"), m = demo.allTargetMetrics().find(x => x.unit === unit && x.metric === metric), t = demo.targetFor(month, unit, metric);
    const rate = m?.measure === "درصد", row = { unit, metric, rate, done, t, share: null, forecast: null, ratio: null, note: "" };
    if (!t) row.note = "هدف ثبت نشده";
    else if (rate) { if (done == null) row.note = "هنوز داده‌ای نیست"; else row.ratio = t.value ? done / t.value : 1; }
    else { const p = targetPace(month, done, t.value); if (!p) row.note = month > targetsMonthNow() ? "ماه شروع نشده" : "ماه گذشته"; if (p) { row.share = p.share; row.forecast = p.forecast; row.ratio = p.share ? done / p.share : 1; } else if (month < targetsMonthNow()) row.ratio = t.value ? done / t.value : 1; }
    rows.push(row);
  }
  return rows;
}

function perfPeople(month) {
  const st = demo.state, inMonth = iso => !!iso && sheetDate(String(iso).slice(0, 10)).slice(0, 7) === month, out = new Map();
  const get = name => { if (!out.has(name)) out.set(name, { name, leads: 0, result: 0, booked: 0, came: 0, past: 0, due: 0, fuDone: 0, late: 0 }); return out.get(name); };
  for (const l of st.leads.filter(l => l.owner && inMonth(l.receivedDate))) { const p = get(l.owner); p.leads++; if (demo.hasLeadResult(l.id)) p.result++; }
  for (const a of st.appointments.filter(a => a.owner && inMonth(a.date) && a.status !== "cancelled")) { const p = get(a.owner); p.booked++; if (a.date < todayISO) { p.past++; if (a.status === "arrived") p.came++; } }
  for (const f of st.followups.filter(f => f.owner && inMonth(f.dueDate) && f.dueDate <= todayISO)) { const p = get(f.owner); p.due++; if (f.status === "done") p.fuDone++; else p.late++; }
  const people = [];
  for (const s of staff.filter(s => s.unit !== "management")) {
    const p = out.get(s.name) || out.get(s.id); out.delete(s.name); out.delete(s.id);
    people.push({ ...(p || { leads: 0, booked: 0, due: 0 }), id: s.id, name: s.name, unitId: s.unit, stage: PERF_STAGE[s.id] || "" });
  }
  for (const p of out.values()) people.push({ ...p, unitId: "", stage: "" });
  return people;
}

function perfCell(text, label, cls) { const td = el("td", text, cls); td.dataset.label = label; return td; }
function perfTable(head, rows, cls = "") {
  const wrap = el("div", undefined, "list-table"), t = el("table", undefined, `bt-table ${cls}`.trim()), th = el("thead"), hr = el("tr"), tb = el("tbody");
  for (const h of head) hr.append(el("th", h)); th.append(hr); t.append(th, tb); for (const r of rows) tb.append(r); wrap.append(t); return wrap;
}
function perfFlag(band, text) {
  const s = el("span", undefined, `live-flag perf-flag band-${band || "none"}`); if (band) s.append(el("i", undefined, "live-shape")); s.append(el("span", text)); return s;
}
const perfRank = tr => ["band-red", "band-amber", "band-green"].findIndex(c => tr.classList.contains(c)) + 1 || (tr.classList.contains("is-empty") ? 5 : 4);
const perfNum = (v, rate) => v == null ? "—" : rate ? `${faDigits(v)}٪` : faDigits(v);

// ───── تحلیل کارنامهٔ بخش‌ها: نتیجه و تصمیم، نه فقط عدد (درخواست مدیر ۱۴۰۵/۰۹/۲۹)
const PERF_FIX = {
  "کلینیک|تعداد عمل چاقی": ["عمل چاقی از هدف عقب است", "در صفحهٔ «برنامهٔ استراتژی» گلوگاه قیف را ببینید و اول همان مرحله را درست کنید؛ اگر تا آخر هفتهٔ بعد جبران نشد، بودجهٔ ذخیره را باز کنید.", "مدیر"],
  "کلینیک|تعداد عمل درمانی": ["عمل درمانی کمتر از برنامه است", "لیدهای فتق و کیسهٔ صفرا را جدا پیگیری کنید و از پذیرش بخواهید ویزیت‌های این خط را زودتر به اتاق عمل برسانند.", "پذیرش"],
  "کلینیک|جمع عمل": ["جمع عمل از برنامه عقب است", "اول خط چاقی را درست کنید؛ بیشترین سهم عمل از آنجاست.", "مدیر"],
  "کال‌سنتر|تعداد لید": ["لید کافی وارد نمی‌شود", "بودجهٔ این هفته را به کانالی ببرید که ارزان‌ترین عمل را داده است و کمپین ضعیف را متوقف کنید.", "بازاریابی"],
  "کال‌سنتر|نوبت مطب": ["نوبت مطب کم گرفته می‌شود", "همهٔ لیدهای تازه تا ۲۴ ساعت تماس اول بگیرند و ده تماس بی‌نتیجه شنیده شود تا اعتراض تکراری پیدا شود.", "سرپرست کال‌سنتر"],
  "کال‌سنتر|نرخ نوبت به لید": ["لید به نوبت تبدیل نمی‌شود", "اسکریپت بخش اعتراض را بازنویسی کنید و کیفیت لید هر منبع را جدا ببینید؛ منبع ضعیف بودجه نگیرد.", "سرپرست کال‌سنتر"],
  "کال‌سنتر|تعداد حضور در مطب": ["بیمار نوبت می‌گیرد ولی نمی‌آید", "یادآوری روز قبل و تماس تأیید صبح همان روز را اجباری کنید و غایب‌ها همان روز نوبت تازه بگیرند.", "پذیرش"],
  "کال‌سنتر|نرخ حضور": ["حضور در نوبت پایین است", "فاصلهٔ نوبت تا ویزیت را کوتاه کنید و یادآوری روز قبل را برای همه بفرستید؛ نوبت‌های دورتر از ده روز بیشتر غیبت دارند.", "پذیرش"],
  "کال‌سنتر|درصد تماس دارای نتیجه": ["نتیجهٔ تماس‌ها ثبت نمی‌شود", "بدون نتیجه‌ی ثبت‌شده، پیگیری بعدی گم می‌شود. هر تماس همان لحظه نتیجه بگیرد و سرپرست روزانه لیدهای بی‌نتیجه را چک کند.", "سرپرست کال‌سنتر"],
  "اتاق قوتی|تعیین وقت عمل": ["وقت عمل کم تعیین می‌شود", "بیماران ویزیت‌شده‌ی بدون تاریخ عمل را این هفته تماس بگیرید و علت تأخیر هر کدام را ثبت کنید.", "اتاق قوتی"],
  "پشتیبانی|درصد تماس‌های به‌موقع": ["تماس‌های پشتیبانی عقب افتاده است", "پیگیری‌های سررسیده را بین همکاران تقسیم کنید و تا پایان هفته صف عقب‌افتاده را صفر کنید؛ بیمار رهاشده نارضایتی و ارجاع کمتر می‌دهد.", "سرپرست پشتیبانی"],
};
function perfAnalyze(rows) {
  const out = [], pctOf = r => Math.round(100 * r.ratio);
  const judged = rows.filter(r => r.ratio != null), bands = judged.map(r => perfBand(r.ratio));
  const red = judged.filter((r, i) => bands[i] === "red").sort((a, b) => a.ratio - b.ratio), amber = judged.filter((r, i) => bands[i] === "amber").sort((a, b) => a.ratio - b.ratio);
  const why = r => r.rate ? `${r.metric} ${perfNum(r.done, true)} است؛ هدف ${perfNum(r.t.value, true)}.` : r.forecast != null ? `تا امروز ${faDigits(r.done)} از سهم ${faDigits(r.share)}؛ با همین روند ماه با حدود ${faDigits(r.forecast)} در برابر هدف ${faDigits(r.t.value)} بسته می‌شود.` : `${faDigits(r.done)} از هدف ${faDigits(r.t.value)} (${faDigits(pctOf(r))}٪).`;
  for (const [list, level] of [[red, "high"], [amber, "mid"]]) for (const r of list) {
    const [title, act, owner] = PERF_FIX[`${r.unit}|${r.metric}`] || [`${r.unit}: ${r.metric} عقب است`, "با مسئول بخش علت را بررسی کنید و تا هفتهٔ بعد یک اقدام مشخص بگذارید.", r.unit];
    out.push({ level, title, why: why(r), act, owner });
  }
  const noTarget = rows.filter(r => !r.t);
  if (noTarget.length) out.push({ level: "low", title: `${faDigits(noTarget.length)} شاخص هدف ندارد`, why: noTarget.slice(0, 4).map(r => `${r.unit} · ${r.metric}`).join("، ") + (noTarget.length > 4 ? " و…" : ""), act: "بدون هدف، عقب‌ماندن دیده نمی‌شود. هدف‌ها را در صفحهٔ «هدف‌ها» ثبت یا از سند استراتژی وارد کنید.", owner: "مدیر" });
  const good = judged.filter((r, i) => bands[i] === "green");
  if (!red.length && !amber.length && judged.length) out.push({ level: "good", title: "همهٔ بخش‌ها در مسیر هدف‌اند", why: `${faDigits(good.length)} شاخص دارای هدف، ۸۰٪ سهم امروز یا بیشتر را دارند.`, act: "روال فعلی را نگه دارید؛ اگر ظرفیت اضافه دارید، هدف ماه بعد را کمی بالاتر ببرید.", owner: "مدیر" });
  let summary;
  if (!judged.length) summary = "برای این ماه هنوز داده یا هدف کافی نیست که بشود دربارهٔ بخش‌ها نتیجه گرفت؛ قدم اول ثبت هدف‌هاست.";
  else {
    const parts = [[good, "در مسیر"], [amber, "زیر نظر"], [red, "فوری"]].filter(([l]) => l.length).map(([l, t]) => `${faDigits(l.length)} ${t}`);
    summary = `از ${faDigits(judged.length)} شاخص قابل سنجش، ${parts.length > 1 ? parts.slice(0, -1).join("، ") + " و " + parts.at(-1) : parts[0]} است.`;
    const w = red[0] || amber[0];
    if (w) summary += ` بیشترین عقب‌ماندگی در «${w.unit} · ${w.metric}» است (${faDigits(pctOf(w))}٪ ${w.rate ? "هدف" : "سهم امروز"})؛ تصمیم اول همین‌جاست.`;
    else summary += " فعلاً تصمیم فوری لازم نیست.";
  }
  const order = { high: 0, mid: 1, low: 2, good: 3 }; out.sort((a, b) => order[a.level] - order[b.level]);
  return { summary, decisions: out };
}
function perfDecisionList(list) {
  if (typeof spDecisionList === "function") return spDecisionList(list);
  const ul = el("ul"); for (const x of list) ul.append(el("li", `${x.title}: ${x.act}`)); return ul;
}

function renderPerformance() {
  const root = byId("performance-root"); if (!root) return;
  const months = perfMonths(), month = perfState.month = months.includes(perfState.month) ? perfState.month : months[0], boss = targetsIsManager();
  root.replaceChildren();

  const bar = el("div", undefined, "perf-bar"), lab = el("label", undefined, "perf-month"), sel = el("select"); sel.id = "perf-month";
  for (const m of months) { const o = el("option", faDigits(m)); o.value = m; o.selected = m === month; sel.append(o); }
  sel.addEventListener("change", () => { perfState.month = sel.value; renderPerformance(); });
  lab.append(el("span", "ماه"), sel);
  bar.append(lab, el("p", "سهم تا امروز یعنی هدف ماه به نسبت روزهای کاری گذشته. ۸۰٪ به بالا مرتب، ۷۰ تا ۸۰٪ زیر نظر، زیر ۷۰٪ فوری؛ برگرفته از قاعدهٔ پایش هفتگی سند استراتژی.", "muted"));
  root.append(bar);

  // ۱) کارنامهٔ بخش‌ها
  const unitBox = el("section", undefined, "perf-block"); unitBox.id = "perf-units";
  unitBox.append(el("h3", "کارنامهٔ بخش‌ها"));
  const rows = perfUnitRows(month), an = perfAnalyze(rows);
  const brief = el("div", undefined, "perf-brief"); brief.id = "perf-brief";
  brief.append(el("h4", "نتیجه‌گیری"), el("p", an.summary, "sp-summary"));
  if (an.decisions.length) brief.append(el("h4", "تصمیم‌های پیشنهادی"), perfDecisionList(an.decisions));
  unitBox.append(brief);
  const nums = el("details", undefined, "sp-numbers"); nums.append(el("summary", "عددهای پشتیبان این تحلیل"));
  const trs = rows.map(r => {
    const band = perfBand(r.ratio), tr = el("tr", undefined, band ? `perf-row band-${band}` : "perf-row");
    tr.dataset.key = `${r.unit}|${r.metric}`;
    const st = el("td"); st.dataset.label = "وضعیت"; st.append(band ? perfFlag(band, LIVE_BAND_TEXT[band]) : perfFlag("", r.note));
    tr.append(perfCell(r.unit, "بخش"), perfCell(r.metric, "شاخص", "perf-metric"), perfCell(r.t ? `${perfNum(r.t.value, r.rate)}${r.t.status === "پیشنهادی" ? " · پیشنهادی" : ""}` : "—", "هدف"),
      perfCell(perfNum(r.done, r.rate), "انجام"), perfCell(r.rate ? "—" : perfNum(r.share), "سهم تا امروز"), perfCell(r.rate ? "—" : perfNum(r.forecast), "پیش‌بینی پایان ماه"), st);
    return tr;
  });
  nums.append(perfTable(["بخش", "شاخص", "هدف", "انجام", "سهم تا امروز", "پیش‌بینی پایان ماه", "وضعیت"], trs, "perf-units")); unitBox.append(nums);
  root.append(unitBox);

  // ۲) هدف‌های سند استراتژی (فقط مدیر، فقط پیشنهادی)
  const plan = PERF_STRATEGY[month];
  if (boss && plan) {
    const box = el("section", undefined, "perf-block perf-strategy"); box.id = "perf-strategy";
    const missing = Object.entries(plan).filter(([k]) => { const [u, m] = k.split("|"); return !demo.targetFor(month, u, m); });
    box.append(el("h3", "هدف‌های سند استراتژی برای این ماه"));
    const ul = el("ul", undefined, "perf-plan");
    for (const [k, v] of Object.entries(plan)) {
      const [u, m] = k.split("|"), measure = demo.allTargetMetrics().find(x => x.unit === u && x.metric === m)?.measure, has = demo.targetFor(month, u, m);
      const fmt = x => measure === "ریال" ? `${faDigits(x / 1e7)} میلیون تومان` : measure === "درصد" ? `${faDigits(x)}٪` : faDigits(x), val = fmt(v);
      const li = el("li", undefined, has ? "is-set" : ""); li.append(el("span", `${u} · ${m}`), el("strong", val), el("small", has ? `ثبت‌شده: ${fmt(has.value)} (${has.status})` : "ثبت نشده", "muted")); ul.append(li);
    }
    box.append(ul);
    if (missing.length) {
      const btn = action(`ثبت ${faDigits(missing.length)} هدف به‌عنوان پیشنهادی`, () => askThen({ title: "هدف‌های سند به‌عنوان پیشنهادی ثبت شود؟", body: "فقط هدف‌هایی که برای این ماه ثبت نشده‌اند اضافه می‌شوند. هدف موجود تغییر نمی‌کند و تأیید نهایی در صفحهٔ هدف‌ها با شماست.", ok: "ثبت پیشنهادی" }, () => {
        let n = 0;
        try { for (const [k, v] of missing) { const [u, m] = k.split("|"); demo.setTarget(month, u, m, { value: v, status: "پیشنهادی", note: "از سند استراتژی دی تا اسفند ۱۴۰۵" }, staffName(internal.me) || "مدیر"); n++; } }
        catch (e) { message("performance-status", e.message, true); }
        if (typeof storeSoon === "function") storeSoon();
        renderPerformance(); message("performance-status", `${faDigits(n)} هدف پیشنهادی ثبت شد. برای قطعی شدن، در صفحهٔ هدف‌ها تأیید کنید.`);
      }), "refresh-button perf-import");
      box.append(btn);
    } else box.append(el("p", "همهٔ هدف‌های سند برای این ماه ثبت شده‌اند.", "muted"));
    root.append(box);
  }

  // ۳) کارنامهٔ افراد به «منابع انسانی ← کارتابل و کارنامهٔ پرسنل» رفت (درخواست مدیر ۱۴۰۵/۰۹/۲۹)
  const pBox = el("section", undefined, "perf-block"); pBox.id = "perf-people";
  pBox.append(el("h3", "کارنامهٔ افراد"), el("p", "کارنامهٔ هر نفر، با جمع‌بندی و پیشنهاد تصمیم، در «منابع انسانی» است.", "muted"),
    action("رفتن به کارنامهٔ افراد", () => { if (typeof hrState === "object") hrState.open = ""; navigateToView("hrdesk"); }, "refresh-button perf-to-hr"));
  root.append(pBox);

  // ۴) شاخص‌های سند که هنوز از پنل شمرده نمی‌شوند
  const gap = el("section", undefined, "perf-block perf-gaps"); gap.id = "perf-gaps";
  gap.append(el("h3", "شاخص‌های سند که هنوز اندازه‌گیری نمی‌شوند"));
  const gl = el("ul", undefined, "perf-gap-list");
  for (const [k, why] of [
    ["لید گرم سطح ۳ و ۴ اینستاگرام", "سطح گفت‌وگو در دایرکت هنوز در پنل ثبت نمی‌شود."],
    ["هزینهٔ جذب هر عمل به تفکیک کانال", "هزینهٔ کمپین ثبت می‌شود، اما عمل هنوز به کمپین وصل نیست."],
    ["لید و عمل ارجاعی با کد کارت", "کد کارت ارجاع در فرم لید فیلد ندارد."],
    ["دوز آمپول در هفته", "دوز تزریق‌شده جدا از نوبت شمرده نمی‌شود."],
    ["بازده تبلیغات زیبایی و بازگشت ۶۰ روزه", "فروش زیبایی به کمپین و مراجعهٔ دوم وصل نیست."],
  ]) { const li = el("li"); li.append(el("strong", k), el("span", why, "muted")); gl.append(li); }
  gap.append(gl, el("p", "این صفحه هیچ دادهٔ حقوق، دستمزد یا پاداشی ندارد.", "perf-foot muted"));
  root.append(gap);
}

document.addEventListener("clinic:view", e => { if (e.detail === "performance") renderPerformance(); });

// ───── کارنامهٔ یک نفر: روند شش ماه، امتیاز شاخص‌های کارتابل پرسنل و پیوند به کارتابل
const PERF_UNIT_NAME = { callcenter: "کال‌سنتر", reception: "پذیرش", room: "هماهنگی عمل", support: "پشتیبانی", nutrition: "تغذیه", marketing: "بازاریابی", finance: "مالی", beauty: "زیبایی" };
// داوری فقط با دست‌کم PERF_MIN_N مورد؛ هدف فردی تماس دارای نتیجه ۹۰٪ (همان کارت تصمیم امروز)
function perfPersonRatio(p) { return p.due >= PERF_MIN_N ? p.fuDone / p.due : p.leads >= PERF_MIN_N ? p.result / p.leads / 0.9 : null; }
function perfParts(p) {
  const pct = (a, b) => b ? `${faDigits(Math.round(100 * a / b))}٪` : "—", parts = [];
  if (p.leads) parts.push(`${faDigits(p.leads)} لید · ${pct(p.result, p.leads)} دارای نتیجه`);
  if (p.booked) parts.push(`${faDigits(p.booked)} نوبت${p.past ? ` · حضور ${pct(p.came, p.past)}` : ""}`);
  if (p.due) parts.push(`${faDigits(p.fuDone)} از ${faDigits(p.due)} پیگیری سررسیده انجام شد${p.late ? ` · ${faDigits(p.late)} عقب` : ""}`);
  return parts;
}
