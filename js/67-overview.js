"use strict";
// نمای کلی (درخواست مدیر ۱۴۰۵/۰۹/۰۷): چهار کارت جراحی، آمپول، زیبایی و کل کلینیک — تعداد خدمت‌گیرنده، دریافتی تا امروز (تومان)
// و هدف هر کدام (قابل ویرایش)؛ رزرو ماه بعد برای جراحی؛ کلیک روی کارت ← بخش خودش. زیر آن نمودار مقایسهٔ این ماه با ماه قبل
// یا میانگین شش ماه قبل. عمل‌ها از شیت قوتی (سرور)، بقیه از ثبت‌های پنل.
const ovState = { compare: "prev", series: null, loading: false, editing: null };
const ovMonth = iso => sheetDate(iso).slice(0, 7);
const ovShift = (key, n) => { let [y, m] = key.split("/").map(Number); m += n; while (m < 1) { m += 12; y--; } while (m > 12) { m -= 12; y++; } return `${y}/${String(m).padStart(2, "0")}`; };
const toman = rialValue => `${Math.round((rialValue || 0) / 10).toLocaleString("fa-IR")} تومان`;
const ovNum = v => Number(String(v ?? "").replace(/[^\d.-]/g, "")) || 0;
function ovCollect() {
  const st = demo.state, by = {}, add = (key, dept, field, v) => { const r = (by[key] ||= {}), d = (r[dept] ||= { clients: new Set(), revenue: 0, surgeries: 0 }); if (field === "clients") d.clients.add(v); else d[field] += v; };
  const deptOfCase = c => c?.service === "ampoule" ? "ampoule" : c?.service === "beauty" ? "beauty" : c?.service === "surgery" ? "surgery" : "clinic";
  // پذیرش‌ها (پنل و CRM آبان)
  for (const r of st.receptions) { const c = st.cases.find(x => x.id === r.caseId), k = ovMonth(String(r.at || "").slice(0, 10) || todayISO), d = deptOfCase(c); add(k, d, "clients", c?.personId || r.id); add(k, "clinic", "clients", c?.personId || r.id); if (r.invoice?.paid) { add(k, d, "revenue", r.invoice.paid + (r.invoice.counterpartyPayment || 0)); add(k, "clinic", "revenue", r.invoice.paid + (r.invoice.counterpartyPayment || 0)); } }
  for (const b of st.csvReceptionBills || []) { const f = b.fields || {}, k = ovMonth(b.date || todayISO), d = /آمپول/.test(f["بخش"] || "") ? "ampoule" : /زیبایی/.test(f["بخش"] || "") ? "beauty" : "clinic", v = ovNum(f["مبلغ پرداختی"]) + ovNum(f["مبلغ واریزی به طرف حساب"]); if (d !== "clinic") add(k, d, "revenue", v); add(k, "clinic", "revenue", v); }
  // واریزی عمل (شیت قوتی) و فروش زیبایی
  for (const r of fin.data.receipts.filter(r => r.status !== "void" && /واریزی عمل/.test(r.desc || ""))) { const k = ovMonth(r.date); add(k, "surgery", "revenue", r.total || 0); add(k, "clinic", "revenue", r.total || 0); }
  for (const s of beauty.data.sales) { const k = ovMonth(s.date || todayISO); add(k, "beauty", "clients", s.personId); add(k, "beauty", "revenue", s.total || 0); add(k, "clinic", "clients", s.personId); add(k, "clinic", "revenue", s.total || 0); }
  for (const x of st.surgeries.filter(x => x.status === "completed" && x.actualDate)) { const c = st.cases.find(y => y.id === x.caseId), k = ovMonth(x.actualDate); add(k, "surgery", "clients", c?.personId || x.id); add(k, "surgery", "surgeries", 1); }
  // تعداد عمل ماه‌های قبل از شیت قوتی (سرور)
  for (const m of ovState.series?.months || []) { const k = `${ovState.series.year}/${String(m.month).padStart(2, "0")}`, d = ((by[k] ||= {}).surgery ||= { clients: new Set(), revenue: 0, surgeries: 0 }); d.sheetSurgeries = m.obesity + m.therapeutic; d.bookedNext = m.bookedNext; }
  // پذیرش‌های CRM (مهر و آبان، هر خروجی تازه‌تر هم): تعداد خدمت‌گیرندهٔ یکتا و دریافتی هر بخش
  for (const [k, ds] of Object.entries(ovState.series?.crm || {})) for (const [d, v] of Object.entries(ds)) { if (d === "other") continue; const x = ((by[k] ||= {})[d] ||= { clients: new Set(), revenue: 0, surgeries: 0 }); x.crmClients = v.clients; x.crmRevenue = v.revenue; }
  return by;
}
const ovVal = (by, key, dept, metric) => { const d = by[key]?.[dept]; if (!d) return 0; if (metric === "clients") return Math.max(d.crmClients || 0, d.clients.size); if (metric === "surgeries") return Math.max(d.sheetSurgeries || 0, d.surgeries); if (metric === "revenue") return Math.max(d.crmRevenue || 0, d.revenue || 0); return d[metric] || 0; };
function ovCompare(by, cur, dept, metric) {
  if (ovState.compare === "prev") return ovVal(by, ovShift(cur, -1), dept, metric);
  const vals = [1, 2, 3, 4, 5, 6].map(n => ovVal(by, ovShift(cur, -n), dept, metric)).filter(v => v > 0); return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
}
const OV_TARGET = { surgery: { count: ["کلینیک", "جمع عمل"] }, ampoule: { count: ["آمپول", "تعداد خدمت‌گیرنده"], revenue: ["آمپول", "درآمد"] }, beauty: { count: ["زیبایی", "تعداد خدمت‌گیرنده"], revenue: ["زیبایی", "درآمد"] }, clinic: { revenue: ["کلینیک", "درآمد کل"] } };
async function renderOverviewV2() {
  const root = byId("ov-root"); if (!root) return;
  if (!ovState.series && !ovState.loading && !session.demo) { ovState.loading = true; try { const r = await fetch("/api/overview-series", { credentials: "same-origin", cache: "no-store" }); if (r.ok) ovState.series = await r.json(); } catch {} ovState.loading = false; }
  root.replaceChildren();
  const by = ovCollect(), cur = ovMonth(todayISO), targets = null; if (typeof migrateOverviewTargets === "function") migrateOverviewTargets();
  const bar = el("div", undefined, "ov-bar"), cmp = el("select"); options(cmp, [{ id: "prev", name: "در مقایسه با ماه قبل" }, { id: "avg6", name: "در مقایسه با میانگین ۶ ماه قبل" }], ovState.compare); cmp.addEventListener("change", () => { ovState.compare = cmp.value; renderOverviewV2(); });
  bar.append(el("strong", `${jalaliMonthName(todayISO)} · تا امروز`), cmp); root.append(bar);
  const sheetTarget = ovState.series?.targets?.surgeryTotal?.value;
  const depts = [["surgery", "جراحی", "hospital", "عمل انجام‌شده"], ["ampoule", "آمپول", "ccampoule", "بیمار آمپول"], ["beauty", "زیبایی", "beautysales", "مشتری زیبایی"], ["clinic", "کل کلینیک", "reportsmgmt", "خدمت‌گیرنده"]];
  const lastCrm = Object.keys(ovState.series?.crm || {}).sort().at(-1);
  const grid = el("div", undefined, "ov-grid");
  for (const [key, title, view, unit] of depts) {
    const metric = key === "surgery" ? "surgeries" : "clients", n = ovVal(by, cur, key, metric), rev = ovVal(by, cur, key, "revenue");
    // هدف فقط از صفحهٔ «هدف‌گذاری ماهانه» (بند ۲ دوئت)؛ هدف عمل تا ورود شیت در آن صفحه، از شیت اهداف.
    const [cU, cM] = OV_TARGET[key].count || [], [rU, rM] = OV_TARGET[key].revenue || [];
    const tC = cU ? demo.targetFor(cur, cU, cM) : null, tR = rU ? demo.targetFor(cur, rU, rM) : null;
    const tCount = tC?.value ?? (key === "surgery" ? sheetTarget : undefined), t = { revenue: tR?.value };
    const card = el("article", undefined, `ov-card ov-${key}`); card.tabIndex = 0; card.setAttribute("role", "link"); card.setAttribute("aria-label", `${title}؛ رفتن به بخش`);
    const go = () => { if (typeof canView !== "function" || canView(view)) navigateToView(view); };
    card.addEventListener("click", e => { if (!e.target.closest("button,input,form")) go(); }); card.addEventListener("keydown", e => { if (e.key === "Enter" && e.target === card) go(); });
    const prog = (v, goal, rec, money) => { if (!goal) return el("small", "هدف ثبت نشده", "muted"); const p = Math.round(100 * v / goal), b = el("span", undefined, "ov-progress"), f = el("span"); f.style.width = `${Math.min(100, p)}%`; b.append(f); const w = el("span", undefined, "ov-goal"); w.append(el("small", `${faDigits(p)}٪ از هدف${rec?.status === "پیشنهادی" ? " (پیشنهادی، تأییدنشده)" : !rec ? " (از شیت اهداف)" : ""}`), b);
      const pace = targetPace(cur, v, goal), f2 = x => money ? toman(Math.abs(x)) : faDigits(Math.abs(x));
      if (pace) w.append(el("small", `سهم هدف تا امروز ${money ? toman(pace.share) : faDigits(pace.share)} · ${pace.gap >= 0 ? "مازاد" : "کسری"} ${f2(pace.gap)} · با آهنگ فعلی پایان ماه ≈ ${money ? toman(pace.forecast) : faDigits(pace.forecast)}`, `ov-pace ${pace.gap >= 0 ? "ok" : "behind"}`));
      return w; };
    card.append(el("h3", title), el("strong", faDigits(n), "ov-big"), el("span", unit, "muted"), prog(n, tCount, tC, false), el("span", toman(rev), "ov-money"), el("small", "دریافتی این ماه", "muted"), prog(rev, t.revenue, tR, true));
    if (key === "surgery") { const next = Math.max(ovState.series?.months?.find(m => m.month === Number(cur.slice(5)))?.bookedNext || 0, demo.state.surgeries.filter(s => s.status === "planned" && ovMonth(s.date) === ovShift(cur, 1)).length), thisMonth = demo.state.surgeries.filter(s => s.status === "planned" && ovMonth(s.date) === cur).length; card.append(el("div", `رزرو باقی این ماه: ${faDigits(thisMonth)} · رزرو ماه بعد: ${faDigits(next)}`, "ov-next")); }
    if (session.user?.role === "manager" || session.demo) {
      const edit = action("هدف", () => { targetsState.month = cur; targetsState.unit = "all"; navigateToView("targets"); }, "text-button ov-edit"); card.append(edit); }
    grid.append(card);
  }
  root.append(grid);
  // نمودارهای مقایسه
  const charts = el("div", undefined, "ov-charts"), label = ovState.compare === "prev" ? "ماه قبل" : "میانگین ۶ ماه قبل";
  for (const [metric, title, fmt] of [["clients", "تعداد خدمت‌گیرنده", v => faDigits(Math.round(v))], ["revenue", "دریافتی (تومان)", v => Math.round(v / 10).toLocaleString("fa-IR")], ["surgeries", "عمل انجام‌شده", v => faDigits(Math.round(v))]]) {
    const box = el("section", undefined, "panel ov-chart"); box.append(el("h3", title));
    const rows = (metric === "surgeries" ? depts.filter(d => d[0] === "surgery") : depts).map(([k, t]) => [t, ovVal(by, cur, k, metric), ovCompare(by, cur, k, metric)]), max = Math.max(1, ...rows.flatMap(r => [r[1], r[2]]));
    for (const [t, now, was] of rows) { const r = el("div", undefined, "ov-row"), bars = el("div", undefined, "ov-bars"); for (const [v, cls, name] of [[now, "now", "این ماه"], [was, "was", label]]) { const b = el("span", undefined, `ov-b ${cls}`); b.style.width = `${Math.max(2, 100 * v / max)}%`; b.title = `${name}: ${fmt(v)}`; const lab = el("small", `${name}: ${fmt(v)}`); const line = el("div", undefined, "ov-line"); line.append(b, lab); bars.append(line); } const d = was ? Math.round(100 * (now - was) / was) : null; r.append(el("span", t, "ov-name"), bars, el("span", d == null ? "—" : `${d >= 0 ? "+" : ""}${faDigits(d)}٪`, `ov-delta ${d == null ? "" : d >= 0 ? "up" : "down"}`)); box.append(r); }
    charts.append(box);
  }
  root.append(charts, el("p", `این ماه تا امروز حساب می‌شود. خدمت‌گیرنده و دریافتی ماه‌های قبل از پذیرش‌های CRM${lastCrm ? ` (تا ${lastCrm.replace(/\//, "/")})` : ""} و عمل‌ها از شیت عمل.`, "muted ov-note"));
}
document.addEventListener("clinic:view", e => { if (e.detail === "overview") renderOverviewV2(); });
document.addEventListener("clinic:demo-overview", () => { if (location.hash === "#overview" || !location.hash) renderOverviewV2(); });
