"use strict";
// گزارش مدیریت (درخواست مدیر ۱۴۰۵/۰۹/۱۴، بند ۵): یک گزارش کلی و تفکیکی برای مدیریت؛ گزارش‌های ریز برای حسابدار و مدیر مالی
// در «گزارش‌های جامع» می‌مانند. این صفحه چیزی را دوباره حساب نمی‌کند: فروش از reports.sales، مالی از دفتر پنل و صورتحساب‌های CRM
// (frCostRows)، سود و زیان شیت از /api/finance. برگه‌های «فروش» و «مالی» از «گزارش بخش‌ها» به این‌جا منتقل شده‌اند.

const MG_TABS = { summary: "خلاصهٔ مدیریت", sales: "فروش و کال‌سنتر", finance: "مالی (مبنای ماه)", sheet: "سود و زیان شیت" };
const mgState = { tab: "summary", unit: "", preset: "month", from: jalaliMonthStart(todayISO), to: todayISO, sheet: null, sheetError: "" };
const MG_UNITS = [["", "کل کلینیک"], ["surgery", "جراحی"], ["ampoule", "آمپول"], ["beauty", "زیبایی"], ["clinic", "کلینیک"]];
const mgMonthRange = (k) => { const start = jalaliMonthStart(todayISO); let d = start; for (let i = 0; i < k; i++) d = jalaliMonthStart(new Date(Date.parse(`${d}T12:00:00Z`) - 2 * 864e5).toISOString().slice(0, 10)); const next = new Date(Date.parse(`${d}T12:00:00Z`) + 40 * 864e5).toISOString().slice(0, 10), end = jalaliMonthStart(next); return { from: d, to: new Date(Date.parse(`${end}T12:00:00Z`) - 864e5).toISOString().slice(0, 10) }; };
// یک واحد از جدول مراکز (درآمد پنل + CRM، هزینهٔ مستقیم و جاری)؛ «کل» جمع همه است.
function mgFigures(range, unit) {
  const rows = frCostRows(range).filter(r => !unit || r.id === unit), sum = k => rows.reduce((n, r) => n + (r[k] || 0), 0);
  const ops = demo.state.surgeries.filter(x => x.status !== "cancelled" && inRange(x.actualDate || x.date, range));
  return { revenue: sum("revenue") + sum("crmRevenue"), cost: sum("direct") + sum("running"), patients: rows.reduce((n, r) => n + r.cases, 0), done: ops.filter(x => x.status === "completed").length, booked: ops.filter(x => x.status === "planned").length };
}
function renderMgSummary(root) {
  const r = { from: mgState.preset === "all" ? "" : mgState.from, to: mgState.preset === "all" ? "" : mgState.to }, f = mgFigures(r, mgState.unit), margin = f.revenue - f.cost;
  const cash = [...fin.boxes.map(b => fin.balance(b.kind === "petty" ? "010102" : "010101", `box:${b.id}`)), ...fin.banks.map(b => fin.balance("010201", `bank:${b.id}`))].reduce((a, b) => a + b, 0);
  const debt = frPartyRows({}).rows.filter(x => x.type === "patient" && x.balance > 0), od = frOverdueRows(todayISO);
  const sales = reports.sales(r).total;
  frCards(root, [["درآمد", frMoney(f.revenue), "ریال؛ سند پنل و صورتحساب CRM"], ["هزینه", frMoney(f.cost), "مستقیم و جاری"], ["حاشیه", frMoney(margin), f.revenue ? `${faDigits(Math.round(margin / f.revenue * 100))}٪ درآمد` : "درآمد ثبت نشده"],
    ...(mgState.unit === "" || mgState.unit === "surgery" ? [["عمل", faDigits(f.done), `${faDigits(f.booked)} رزرو در بازه`], ["لید تا عمل", faDigits(sales.surgery), `از ${faDigits(sales.leads)} لید · تبدیل ${faDigits(sales.conv)}٪`]] : []),
    ["نقد و بانک (امروز)", frMoney(cash), "صندوق، تنخواه و بانک"], ["طلب از بیماران", frMoney(frSum(debt, "balance")), `${faDigits(debt.length)} بیمار`], ["قسط معوق", faDigits(od.length), `${frMoney(frSum(od, "rest"))} ریال`]]);
  // روند ۶ ماه
  const months = [5, 4, 3, 2, 1, 0].map(k => { const m = mgMonthRange(k), x = mgFigures(m, mgState.unit); return { label: `${JALALI_MONTHS[Number(sheetDate(m.from).slice(5, 7)) - 1]}`, ...x, margin: x.revenue - x.cost }; });
  frTable(root, "روند شش ماه", ["ماه", "درآمد", "هزینه", "حاشیه", "عمل انجام‌شده", "بیمار دارای گردش"], months.map(m => ({ cells: [m.label, frMoney(m.revenue), frMoney(m.cost), frMoney(m.margin), faDigits(m.done), faDigits(m.patients)] })), "");
  if (!mgState.unit) frTable(root, "به تفکیک واحد", ["واحد", "درآمد", "هزینه", "حاشیه", "بیمار", "بهای هر پرونده"], frCostRows(r).map(c => ({ cells: [c.name, frMoney(c.revenue + c.crmRevenue), frMoney(c.cost), frMoney(c.margin), faDigits(c.cases), frMoney(c.perCase)] })), "در این بازه گردشی نیست.");
  root.append(el("p", "منبع: دفتر پنل و صورتحساب‌های CRM (پذیرش‌های تاریخی). هزینه‌ای که هنوز در پنل ثبت نشده (مثل حقوق پیش از ثبت سند) در هزینه نیست؛ پس حاشیه تا تکمیل ثبت‌ها خوش‌بینانه است.", "muted"));
  const links = el("div", undefined, "mg-links"); links.append(el("span", "ریز برای مدیر مالی: ", "muted"));
  for (const [k, t] of [["controls", "کنترل اسناد"], ["recon", "تطبیق دوره‌ای"], ["cost", "بهای هر پرونده"], ["treasury", "خزانه"], ["overdue", "اقساط معوق"]]) links.append(action(t, () => { finS("fin-reports", {}).kind = k; navigateToView("fin-reports"); }, "text-button"));
  root.append(links);
}
function renderMgSheet(root) {
  if (!isFinManager()) { root.append(el("p", "سود و زیان شیت فقط برای مدیر است.", "data-message")); return; }
  if (mgState.sheet === null && !mgState.sheetError) { root.append(el("p", "در حال خواندن سود و زیان شیت…", "data-message")); fetch("/api/finance", { headers: { Accept: "application/json" }, cache: "no-store" }).then(r => r.json().then(j => [r.ok, j])).then(([ok, j]) => { if (ok) mgState.sheet = j; else mgState.sheetError = j.error || "خوانده نشد."; }).catch(() => { mgState.sheetError = "اتصال برقرار نشد."; }).finally(() => rerenderInternal()); return; }
  if (mgState.sheetError) { root.append(el("p", mgState.sheetError, "data-message warning")); return; }
  const p = mgState.sheet.profitAndLoss, row = x => p.periods.map((_, i) => x?.[i] ?? null);
  frTable(root, `سود و زیان (${p.unit})`, ["شاخص", ...p.periods], [["درآمد ناخالص", p.grossRevenue], ["درآمد خالص", p.netRevenue], ["سود عملیاتی", p.operatingProfit], ["تعداد عمل", p.operations]].map(([t, v]) => ({ cells: [t, ...row(v).map(x => x === null ? "ثبت نشده" : t === "تعداد عمل" ? faDigits(x) : frMoney(x))] })), "");
  const b = mgState.sheet.beautyIncome; if (b?.months?.length) frTable(root, "درآمد زیبایی (تومان)", ["ماه", "خدمت", "فروش", "بهای خرید", "سود"], b.months.map(m => ({ cells: [m.month, faDigits(m.services ?? 0), frMoney(m.sales), frMoney(m.purchaseCost), frMoney(m.profit)] })), "");
  root.append(el("p", `منبع: ${mgState.sheet.sources.map(s => s.file).join("، ")}.`, "muted"));
}
internalRenderers.mgmtreport = () => {
  const root = byId("mgmtreport-root"); if (!root) return; root.replaceChildren(); try { fin.sync(); club.sync(); beauty.sync(); } catch {}
  if (typeof discountRequestsPanel === "function" && isFinManager()) discountRequestsPanel(root, "mgmtreport-status");
  clubTabs(root, Object.fromEntries(Object.entries(MG_TABS).filter(([k]) => k !== "sheet" || isFinManager())), mgState.tab, k => { mgState.tab = k; rerenderInternal(); });
  if (mgState.tab === "sales") {
    // داشبورد بالا؛ زیرش فقط جدول‌های ریز همان گزارش قبلی با همان بازهٔ داشبورد (کارت، قیف و فیلتر تکراری حذف).
    const dash = el("div"); renderSalesDash(dash, rerenderInternal); root.append(dash, el("h3", "جزئیات به تفکیک منبع و کارشناس", "mg-sub"));
    Object.assign(repState, { preset: sdState.preset, from: sdState.from, to: sdState.to });
    const box = el("div"); repState.tab = "sales"; renderMgmtReports(box);
    for (const n of box.querySelectorAll(".club-tabs, .bt-tab-row, .list-filters, .demo-metrics, .panel.funnel")) n.remove();
    root.append(box); return;
  }
  if (mgState.tab === "finance") { const box = el("div"); repState.tab = mgState.tab; renderMgmtReports(box); box.querySelector(".club-tabs, .bt-tab-row")?.remove(); root.append(box); return; }
  const bar = el("div", undefined, "panel list-filters"); if (mgState.tab === "summary") bar.append(dateRangeControl(mgState, rerenderInternal, "بازه"), selectFilter("واحد", MG_UNITS, mgState.unit, v => { mgState.unit = v; rerenderInternal(); })); root.append(bar);
  if (mgState.tab === "summary") renderMgSummary(root); else renderMgSheet(root);
};
// «گزارش بخش‌ها» بدون برگه‌های فروش و مالی (به گزارش مدیریت منتقل شد؛ گزارش واحد کال‌سنتر همچنان فروش را دارد).
{ const orig = internalRenderers.reportsmgmt; internalRenderers.reportsmgmt = () => { if (["sales", "finance"].includes(repState.tab)) repState.tab = "booking"; orig(); const row = byId("reportsmgmt-root")?.querySelector(".club-tabs, .bt-tab-row"); for (const b of [...(row?.querySelectorAll("button") || [])]) if ([repTabs.sales, repTabs.finance].includes(b.textContent.trim())) b.remove(); const root = byId("reportsmgmt-root"); if (root && !root.querySelector(".mg-moved")) root.prepend(el("p", "فروش و مالی به «گزارش مدیریت» منتقل شده است.", "muted mg-moved")); }; }
