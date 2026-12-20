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
  TAB_LABEL.performance = "کارنامهٔ عملکرد"; titles.performance = "کارنامهٔ عملکرد"; permViews.performance = "*";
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

function renderPerformance() {
  const root = byId("performance-root"); if (!root) return;
  const months = perfMonths(), month = perfState.month = months.includes(perfState.month) ? perfState.month : months[0], boss = targetsIsManager();
  root.replaceChildren();
  if (perfState.open) { perfPersonCard(root, perfState.open, month); return; }

  const bar = el("div", undefined, "perf-bar"), lab = el("label", undefined, "perf-month"), sel = el("select"); sel.id = "perf-month";
  for (const m of months) { const o = el("option", faDigits(m)); o.value = m; o.selected = m === month; sel.append(o); }
  sel.addEventListener("change", () => { perfState.month = sel.value; renderPerformance(); });
  lab.append(el("span", "ماه"), sel);
  bar.append(lab, el("p", "سهم تا امروز یعنی هدف ماه به نسبت روزهای کاری گذشته. ۸۰٪ به بالا مرتب، ۷۰ تا ۸۰٪ زیر نظر، زیر ۷۰٪ فوری؛ برگرفته از قاعدهٔ پایش هفتگی سند استراتژی.", "muted"));
  root.append(bar);

  // ۱) کارنامهٔ بخش‌ها
  const unitBox = el("section", undefined, "perf-block"); unitBox.id = "perf-units";
  unitBox.append(el("h3", "کارنامهٔ بخش‌ها"));
  const rows = perfUnitRows(month), trs = rows.map(r => {
    const band = perfBand(r.ratio), tr = el("tr", undefined, band ? `perf-row band-${band}` : "perf-row");
    tr.dataset.key = `${r.unit}|${r.metric}`;
    const st = el("td"); st.dataset.label = "وضعیت"; st.append(band ? perfFlag(band, LIVE_BAND_TEXT[band]) : perfFlag("", r.note));
    tr.append(perfCell(r.unit, "بخش"), perfCell(r.metric, "شاخص", "perf-metric"), perfCell(r.t ? `${perfNum(r.t.value, r.rate)}${r.t.status === "پیشنهادی" ? " · پیشنهادی" : ""}` : "—", "هدف"),
      perfCell(perfNum(r.done, r.rate), "انجام"), perfCell(r.rate ? "—" : perfNum(r.share), "سهم تا امروز"), perfCell(r.rate ? "—" : perfNum(r.forecast), "پیش‌بینی پایان ماه"), st);
    return tr;
  });
  unitBox.append(perfTable(["بخش", "شاخص", "هدف", "انجام", "سهم تا امروز", "پیش‌بینی پایان ماه", "وضعیت"], trs, "perf-units"));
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

  // ۳) کارنامهٔ افراد
  const pBox = el("section", undefined, "perf-block"); pBox.id = "perf-people";
  pBox.append(el("h3", "کارنامهٔ افراد"), el("p", "فقط کار ثبت‌شده در پنل. «داده ندارد» یعنی کار این فرد هنوز در پنل ثبت نمی‌شود، نه اینکه کاری نکرده است. با کمتر از ۵ مورد داوری نمی‌شود.", "muted"));
  const unitName = { callcenter: "کال‌سنتر", reception: "پذیرش", room: "هماهنگی عمل", support: "پشتیبانی", nutrition: "تغذیه", marketing: "بازاریابی", finance: "مالی", beauty: "زیبایی" };
  const pct = (a, b) => b ? `${faDigits(Math.round(100 * a / b))}٪` : "—";
  const ptrs = perfPeople(month).map(p => {
    const parts = perfParts(p);
    // داوری فقط با دست‌کم PERF_MIN_N مورد؛ هدف فردی تماس دارای نتیجه ۹۰٪ (همان کارت تصمیم امروز)
    const ratio = perfPersonRatio(p), band = perfBand(ratio);
    const tr = el("tr", undefined, band ? `perf-row band-${band}` : parts.length ? "perf-row" : "perf-row is-empty");
    const st = el("td"); st.dataset.label = "وضعیت"; st.append(band ? perfFlag(band, LIVE_BAND_TEXT[band]) : perfFlag("", parts.length ? "نمونه کم برای داوری" : "داده ندارد"));
    const open = action(p.name, () => { perfState.open = p.id || p.name; renderPerformance(); window.scrollTo(0, 0); }, "row-open perf-open");
    const nameTd = el("td", undefined, "perf-metric"); nameTd.dataset.label = "نام"; nameTd.append(open);
    tr.append(nameTd, perfCell(unitName[p.unitId] || "—", "بخش"), perfCell(p.stage || "—", "مرحله در استراتژی"), perfCell(parts.join("؛ ") || "داده ندارد", "کار ثبت‌شده در پنل"), st);
    return tr;
  }).sort((a, b) => perfRank(a) - perfRank(b));
  pBox.append(perfTable(["نام", "بخش", "مرحله در استراتژی", "کار ثبت‌شده در پنل", "وضعیت"], ptrs, "perf-people"));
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
function perfLastMonths(month, n = 6) {
  let [y, m] = month.split("/").map(Number); const out = [];
  for (let i = 0; i < n; i++) { out.push(`${y}/${String(m).padStart(2, "0")}`); if (--m < 1) { m = 12; y--; } }
  return out;
}
function perfPersonCard(root, key, month) {
  const find = mm => perfPeople(mm).find(p => p.id === key || p.name === key);
  const me = find(month) || { name: staffName(key) || key, leads: 0, booked: 0, due: 0 };
  root.append(action("بازگشت به فهرست", () => { perfState.open = ""; renderPerformance(); }, "text-button cc-back perf-back"));
  const band = perfBand(perfPersonRatio(me)), head = el("header", undefined, "perf-person-head"), who = el("div");
  who.append(el("h2", me.name), el("p", [PERF_UNIT_NAME[me.unitId] || "", me.stage ? `مرحله در استراتژی: ${me.stage}` : ""].filter(Boolean).join(" · ") || "بخش ثبت نشده", "muted"));
  head.append(who, band ? perfFlag(band, LIVE_BAND_TEXT[band]) : perfFlag("", perfParts(me).length ? "نمونه کم برای داوری" : "داده ندارد"));
  root.append(head);
  const box = el("section", undefined, "perf-block"); box.id = "perf-person-trend";
  box.append(el("h3", "روند شش ماه"), el("p", "کار ثبت‌شده در پنل در هر ماه. داوری هر ماه جدا و با دست‌کم ۵ مورد است.", "muted"));
  const hasHr = typeof hrScore === "function" && targetsIsManager() && me.id && staff.some(s => s.id === me.id);
  const labels = ["ماه", "لید", "دارای نتیجه", "نوبت", "حضور", "پیگیری انجام / سررسید", ...(hasHr ? ["امتیاز شاخص‌ها"] : []), "وضعیت"];
  const pct = (a, b) => b ? `${faDigits(Math.round(100 * a / b))}٪` : "—";
  const trs = perfLastMonths(month).map(mm => {
    const p = find(mm) || { leads: 0, result: 0, booked: 0, came: 0, past: 0, due: 0, fuDone: 0 }, b = perfBand(perfPersonRatio(p)), tr = el("tr", undefined, b ? `perf-row band-${b}` : "perf-row");
    const cells = [faDigits(mm), faDigits(p.leads || 0), pct(p.result, p.leads), faDigits(p.booked || 0), pct(p.came, p.past), `${faDigits(p.fuDone || 0)} / ${faDigits(p.due || 0)}`];
    if (hasHr) { const sc = hrScore(me.id, mm).score; cells.push(sc == null ? "—" : `${faDigits(sc)} از ۱۰۰`); }
    cells.forEach((c, i) => tr.append(perfCell(c, labels[i])));
    const st = el("td"); st.dataset.label = "وضعیت"; st.append(b ? perfFlag(b, LIVE_BAND_TEXT[b]) : perfFlag("", (p.leads || p.booked || p.due) ? "نمونه کم" : "داده ندارد")); tr.append(st);
    return tr;
  });
  box.append(perfTable(labels, trs, "perf-person")); root.append(box);
  if (hasHr) {
    const k = el("section", undefined, "perf-block"); k.id = "perf-person-kpi";
    const sc = hrScore(me.id, month);
    k.append(el("h3", "شاخص‌های شرح وظایف"), el("p", sc.rows.length ? `امتیاز ${faDigits(month)}: ${sc.score == null ? "هنوز داده‌ای نیست" : `${faDigits(sc.score)} از ۱۰۰`} · ${faDigits(sc.rows.length)} شاخص تعریف شده` : "هنوز شاخصی برای این نفر در کارتابل پرسنل تعریف نشده است.", "muted"));
    k.append(action("باز کردن کارتابل پرسنل", () => { hrState.open = me.id; hrState.month = month; navigateToView("hrdesk"); }, "refresh-button perf-to-hr"));
    root.append(k);
  }
}
