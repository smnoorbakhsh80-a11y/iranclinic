"use strict";
// دو داشبورد ساده (درخواست مدیر ۱۴۰۵/۰۹/۲۱):
// ۱) نمای کلی مدیر — زیر کارت‌های بخش‌ها: منبع لیدهای این ماه (دونات)، روند تبدیل لید به عمل (خطی، ۶ ماه) و کارهای امروز.
// ۲) «داشبورد فروش» برای کال‌سنتر — قیف لید، پیش‌بینی هفتهٔ آینده و آخرین لیدها با گرمی و وضعیت.
// رنگ‌ها فقط سایه‌های سرمه‌ای سازمانی؛ هیچ رنگ تازه‌ای ساخته نمی‌شود.

const SVG_NS = "http://www.w3.org/2000/svg";
const svgEl = (tag, attrs = {}) => { const n = document.createElementNS(SVG_NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); return n; };
const dashPct = (a, b) => b ? Math.round(100 * a / b) : 0;

function dashPanel(title, sub, cls = "") {
  const p = el("section", undefined, `panel dash-panel ${cls}`.trim()), h = el("div", undefined, "dash-head");
  h.append(el("h3", title)); if (sub) h.append(el("small", sub, "muted")); p.append(h); return p;
}

// دونات: هر بخش یک دایره با dasharray؛ پررنگ‌ترین سرمه‌ای برای بزرگ‌ترین سهم.
function dashDonut(parts, centerLabel) {
  const wrap = el("div", undefined, "dash-donut"), total = parts.reduce((s, p) => s + p.value, 0), svg = svgEl("svg", { viewBox: "0 0 120 120", role: "img", "aria-label": parts.map(p => `${p.label}: ${faDigits(p.value)}`).join("، ") });
  const r = 46, c = 2 * Math.PI * r; let off = 0;
  svg.append(svgEl("circle", { cx: 60, cy: 60, r, class: "dash-ring" }));
  parts.forEach((p, i) => { const len = total ? c * p.value / total : 0; if (len > 0) svg.append(svgEl("circle", { cx: 60, cy: 60, r, class: `dash-seg s${i}`, "stroke-dasharray": `${len} ${c - len}`, "stroke-dashoffset": String(-off), transform: "rotate(-90 60 60)" })); off += len; });
  const t1 = svgEl("text", { x: 60, y: 58, class: "dash-donut-n" }); t1.textContent = faDigits(total); const t2 = svgEl("text", { x: 60, y: 76, class: "dash-donut-l" }); t2.textContent = centerLabel; svg.append(t1, t2);
  const legend = el("ul", undefined, "dash-legend");
  parts.forEach((p, i) => { const li = el("li"), dot = el("i", undefined, `dash-dot s${i}`); li.append(dot, el("span", p.label), el("strong", `${faDigits(dashPct(p.value, total))}٪`)); legend.append(li); });
  wrap.append(svg, legend); return wrap;
}

// نمودار خطی ساده با برچسب هر نقطه.
function dashLine(points, fmt) {
  const W = 320, H = 140, pad = 22, max = Math.max(1, ...points.map(p => p.value)), step = points.length > 1 ? (W - 2 * pad) / (points.length - 1) : 0;
  const xy = points.map((p, i) => [W - pad - i * step, H - pad - (H - 2 * pad) * p.value / max]);
  const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H + 18}`, class: "dash-line", role: "img", "aria-label": points.map(p => `${p.label}: ${fmt(p.value)}`).join("، ") });
  for (const f of [0, .5, 1]) svg.append(svgEl("line", { x1: pad, x2: W - pad, y1: H - pad - (H - 2 * pad) * f, y2: H - pad - (H - 2 * pad) * f, class: "dash-grid" }));
  svg.append(svgEl("polygon", { points: `${pad},${H - pad} ${xy.map(p => p.join(",")).join(" ")} ${W - pad},${H - pad}`, class: "dash-area" }), svgEl("polyline", { points: xy.map(p => p.join(",")).join(" "), class: "dash-stroke" }));
  xy.forEach(([x, y], i) => { svg.append(svgEl("circle", { cx: x, cy: y, r: 3.5, class: "dash-pt" })); const v = svgEl("text", { x, y: y - 8, class: "dash-val" }); v.textContent = fmt(points[i].value); const l = svgEl("text", { x, y: H + 10, class: "dash-axis" }); l.textContent = points[i].label; svg.append(v, l); });
  return svg;
}

// ── نمای کلی مدیر ─────────────────────────────────────────
const dashMonthName = key => new Intl.DateTimeFormat("fa-IR-u-ca-persian", { month: "long" }).format(new Date(`${jalaliToISO(key)}T12:00:00Z`));
function jalaliToISO(key) { return parseSheetDate(`${key}/15`); }
function dashLeadRows() { return demo.state.leads.map(l => ({ l, s: ccState(l) })); }

function dashTodayTasks(rows) {
  const t = todayISO, tasks = [
    ["پیگیری سررسید امروز", rows.filter(r => r.s.q.today).length, "saleswork"],
    ["لید بدون نتیجه", rows.filter(r => r.s.q.new).length, "surgeryleads"],
    ["نوبت امروز", demo.state.appointments.filter(a => a.date === t && ["booked", "arrived"].includes(a.status)).length, "clinicday"],
    ["عمل امروز", demo.state.surgeries.filter(s => s.status === "planned" && s.date === t).length, "hospital"],
    ["مدرک منتظر بررسی", typeof intake === "object" ? intake.data.docs.filter(d => d.status === "pending" || d.status === "unmatched").length : 0, "intake"],
  ];
  const ul = el("ul", undefined, "dash-tasks");
  for (const [name, n, view] of tasks) {
    const li = el("li"), b = action(name, () => navigateToView(view), "text-button"); if (typeof canView === "function" && !canView(view)) b.disabled = true;
    li.append(b, el("strong", faDigits(n), n ? "dash-count" : "dash-count zero")); ul.append(li);
  }
  return ul;
}

function renderOverviewDashboards() {
  const root = byId("ov-root"); if (!root) return;
  root.classList.add("dash-soft"); root.querySelector(".dash-row")?.remove();
  const rows = dashLeadRows(), m = rangeFor("month"), row = el("div", undefined, "dash-row");
  // منبع لیدها در این ماه: چهار منبع اول + سایر
  const counts = new Map(); for (const { l, s } of rows) if (inRange(s.received, m)) counts.set(l.source || "نامشخص", (counts.get(l.source || "نامشخص") || 0) + 1);
  const sorted = [...counts].sort((a, b) => b[1] - a[1]), parts = sorted.slice(0, 4).map(([label, value]) => ({ label, value })), rest = sorted.slice(4).reduce((s, x) => s + x[1], 0); if (rest) parts.push({ label: "سایر", value: rest });
  const src = dashPanel("منبع لیدها", `${jalaliMonthName(todayISO)} تا امروز`); src.append(parts.length ? dashDonut(parts, "لید") : el("p", "این ماه هنوز لیدی ثبت نشده.", "muted"));
  // روند تبدیل: از لیدهای هر ماه، چند درصد عمل شده‌اند (۶ ماه اخیر)
  const cur = sheetDate(todayISO).slice(0, 7), months = [5, 4, 3, 2, 1, 0].map(n => ovShift(cur, -n)), byMonth = new Map(months.map(k => [k, [0, 0]]));
  for (const { s } of rows) { const k = s.received ? sheetDate(s.received).slice(0, 7) : ""; const b = byMonth.get(k); if (b) { b[0]++; if (s.done) b[1]++; } }
  const conv = dashPanel("تبدیل لید به عمل", "درصد لیدهای هر ماه که عمل شده‌اند");
  conv.append(dashLine(months.map(k => ({ label: dashMonthName(k), value: dashPct(byMonth.get(k)[1], byMonth.get(k)[0]) })), v => `${faDigits(v)}٪`));
  const tasks = dashPanel("کارهای امروز", "با کلیک به همان صف می‌روید"); tasks.append(dashTodayTasks(rows));
  row.append(src, conv, tasks);
  const grid = root.querySelector(".ov-grid"); grid ? grid.after(row) : root.append(row);
}
if (typeof renderOverviewV2 === "function") renderOverviewV2 = (orig => async function () { const r = await orig.apply(this, arguments); renderOverviewDashboards(); return r; })(renderOverviewV2);

// ── داشبورد فروش (کال‌سنتر) ───────────────────────────────
const sdState = { preset: "month", ...rangeFor("month"), owner: "all", source: "all" };

function renderSalesDash() {
  const root = byId("sd-root"); if (!root) return; root.replaceChildren(); root.classList.add("dash-soft");
  const all = dashLeadRows(), owners = [...new Set(all.map(r => r.l.owner).filter(Boolean))], sources = [...new Set(all.map(r => r.l.source).filter(Boolean))];
  const bar = el("div", undefined, "panel list-filters");
  bar.append(dateRangeControl(sdState, renderSalesDash, "تاریخ ورود لید"),
    selectFilter("کارشناس", [["all", "همه"], ...owners.map(o => [o, o])], sdState.owner, v => { sdState.owner = v; renderSalesDash(); }),
    selectFilter("منبع", [["all", "همه"], ...sources.map(s => [s, s])], sdState.source, v => { sdState.source = v; renderSalesDash(); }));
  root.append(bar);
  const rows = all.filter(({ l, s }) => (sdState.preset === "all" || inRange(s.received, sdState)) && (sdState.owner === "all" || l.owner === sdState.owner) && (sdState.source === "all" || l.source === sdState.source));
  const answered = rows.filter(r => r.s.result && !r.s.q.noanswer), booked = rows.filter(r => r.s.a), came = rows.filter(r => r.s.a?.status === "arrived" || r.s.done || r.s.planned), done = rows.filter(r => r.s.done);
  const warm = { hot: 0, warm: 0, cold: 0 }; for (const r of rows) { const w = leadWarmth(r.l, r.s).level; if (w in warm) warm[w]++; }
  // کارت‌های شاخص
  const kpis = el("div", undefined, "demo-metrics dash-kpis");
  for (const [name, n, sub] of [["لید تازه", rows.length, `داغ ${faDigits(warm.hot)} · گرم ${faDigits(warm.warm)} · سرد ${faDigits(warm.cold)}`], ["پاسخ داده", answered.length, `${faDigits(dashPct(answered.length, rows.length))}٪ از لیدها`], ["نوبت گرفته", booked.length, `${faDigits(dashPct(booked.length, rows.length))}٪ از لیدها`], ["عمل شده", done.length, `${faDigits(dashPct(done.length, rows.length))}٪ تبدیل`]]) {
    const k = el("article", undefined, "panel demo-metric"); k.append(el("span", name), el("strong", faDigits(n)), el("small", sub, "muted")); kpis.append(k);
  }
  root.append(kpis);
  const row = el("div", undefined, "dash-row dash-row-2");
  // قیف
  const funnel = dashPanel("قیف لید", "از ورود تا عمل، در همین بازه"), list = el("ol", undefined, "dash-funnel");
  for (const [name, n] of [["لید", rows.length], ["پاسخ داده", answered.length], ["نوبت یا مشاوره", booked.length], ["حضور", came.length], ["عمل", done.length]]) {
    const li = el("li"), track = el("span", undefined, "dash-track"), fill = el("span", undefined, "dash-fill"); fill.style.width = `${Math.max(rows.length ? 2 : 0, dashPct(n, rows.length))}%`; track.append(fill);
    li.append(el("span", name, "dash-fname"), track, el("strong", `${faDigits(n)}`), el("small", rows.length ? `${faDigits(dashPct(n, rows.length))}٪` : "—", "muted")); list.append(li);
  }
  funnel.append(list);
  // پیش‌بینی هفتهٔ آینده: نوبت‌های رزروشده و عمل‌های برنامه‌ریزی‌شده در ۷ روز آینده
  const week = dashPanel("هفتهٔ پیش رو", "نوبت‌های رزروشده و عمل‌های برنامه‌ریزی‌شده"), days = Array.from({ length: 7 }, (_, i) => addDays(todayISO, i));
  const ap = new Map(days.map(d => [d, 0])), su = new Map(days.map(d => [d, 0]));
  for (const a of demo.state.appointments) if (ap.has(a.date) && a.status === "booked" && (sdState.owner === "all" || (a.recordedBy || a.owner) === sdState.owner)) ap.set(a.date, ap.get(a.date) + 1);
  for (const s of demo.state.surgeries) if (su.has(s.date) && s.status === "planned") su.set(s.date, su.get(s.date) + 1);
  const max = Math.max(1, ...days.map(d => ap.get(d) + su.get(d))), cols = el("div", undefined, "dash-week");
  for (const d of days) {
    const c = el("div", undefined, "dash-day"), stack = el("div", undefined, "dash-stack"), a = el("span", undefined, "dash-ap"), s = el("span", undefined, "dash-su");
    a.style.height = `${100 * ap.get(d) / max}%`; s.style.height = `${100 * su.get(d) / max}%`; stack.append(s, a); stack.title = `نوبت ${faDigits(ap.get(d))} · عمل ${faDigits(su.get(d))}`;
    c.append(el("strong", faDigits(ap.get(d) + su.get(d))), stack, el("small", d === todayISO ? "امروز" : new Intl.DateTimeFormat("fa-IR", { weekday: "short", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`)))); cols.append(c);
  }
  const key = el("div", undefined, "dash-key"); key.append(el("i", undefined, "dash-ap"), el("span", "نوبت"), el("i", undefined, "dash-su"), el("span", "عمل")); week.append(cols, key);
  row.append(funnel, week); root.append(row);
  // آخرین لیدها
  const recent = dashPanel("آخرین لیدها", "هشت لید تازهٔ همین بازه"), table = el("div", undefined, "list-table bt-table-scroll"), t = el("table", undefined, "bt-table"), head = el("tr"), body = el("tbody");
  for (const h of ["نام", "منبع", "کارشناس", "گرمی", "وضعیت", "تاریخ ورود"]) head.append(el("th", h));
  const thead = el("thead"); thead.append(head); t.append(thead, body); table.append(t); recent.append(table);
  for (const { l, s } of rows.slice().sort((a, b) => String(b.s.received).localeCompare(String(a.s.received))).slice(0, 8)) {
    const tr = el("tr"), name = el("td"); name.append(action(person(l.personId), () => openOperatorLead(l, "salesdash"), "row-open"));
    const w = el("td"), st = el("td"); w.append(leadWarmthTag(leadWarmth(l, s))); st.append(ccStatusTag(s));
    tr.append(name, el("td", l.source || "—"), el("td", l.owner || "—"), w, st, el("td", s.received ? jalaliText(s.received) : "—")); body.append(tr);
  }
  if (!body.children.length) emptyRow(body, "در این بازه لیدی نیست. بازهٔ تاریخ را بزرگ‌تر کنید.", 6);
  root.append(recent);
}
document.addEventListener("clinic:view", e => { if (e.detail === "salesdash") renderSalesDash(); });
if (location.hash === "#salesdash") renderSalesDash();
