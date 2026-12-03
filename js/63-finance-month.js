"use strict";
// «داده ماه» (بازسازی مدل گزارش ماهانهٔ شیت «مبنای مالی» از بستهٔ FINANCE_ABAN_TO_PORTAL.md) + کنترل‌های MD-01..MD-08
// + تطبیق بسته با دفتر پنل. فقط مدیر، دکتر و واحد مالی. «داده ماه» لایهٔ گزارش است و سند حسابداری تازه نمی‌زند.

// BEGIN MONTH MODEL
function createMonthModel() {
  const num = v => { const s = String(v ?? "").replace(/[۰-۹]/g, c => "۰۱۲۳۴۵۶۷۸۹".indexOf(c)).replace(/[,٬\s]/g, ""); const n = Number(s); return Number.isFinite(n) ? n : 0; };
  const COL = { n: "تعداد انجام شده", doctor: "سهم پزشک مستقیم", commission: "پورسانت فردی مستقیم", bonus: "پاداش گروهی مستقیم", salary: "حقوق و دستمزد ثابت", fixed: "هزینه‌های ثابت", current: "هزینه‌های جاری", tax: "ذخیره مالیات عملکرد", orCons: "لوازم مصرفی عمل", hospTax: "مالیات بیمارستان و کارمزد فاکتور", recCons: "هزینه مصرفی از گزارش پذیرش", whCons: "هزینه مصرفی از گزارش انبار", gross: "درآمد کل ناخالص", excess: "هزینه‌های دریافتی مازاد از بیمار", cancel: "کنسلی عمل", net: "درآمد کل خالص" };
  // فرمول‌های شیت (از مهر): خالص = ناخالص − کنسلی؛ متغیر = سهم پزشک + پورسانت + پاداش + مصرفی عمل + مالیات بیمارستان + مصرفی پذیرش (+ مصرفی انبار، از مهر صفر)
  // ثابت و سربار = حقوق ثابت + هزینهٔ ثابت + جاری + ذخیرهٔ مالیات؛ حاشیه = خالص − متغیر؛ سود عملیاتی = حاشیه − ثابت و سربار.
  function row(r) {
    const g = k => num(r[COL[k]]), net = String(r[COL.net] ?? "").trim() !== "" ? g("net") : g("gross") - g("cancel");
    const variable = g("doctor") + g("commission") + g("bonus") + g("orCons") + g("hospTax") + g("recCons") + g("whCons");
    const overhead = g("salary") + g("fixed") + g("current") + g("tax"), margin = net - variable;
    return { service: r["خدمت"], center: r["مرکز سود"], sub: r["زیرگروه"] || "", n: g("n"), gross: g("gross"), net, variable, overhead, margin, profit: margin - overhead, source: r["منبع"] || "", note: r["یادداشت"] || "", confirm: /تأیید شود/.test(`${r["نگاشت"] || ""} ${r["یادداشت"] || ""}`) };
  }
  function summarize(rows) {
    const rs = rows.map(row), by = key => Object.values(rs.reduce((m, r) => { const k = r[key] || "—", x = m[k] ||= { key: k, n: 0, gross: 0, net: 0, variable: 0, overhead: 0, margin: 0, profit: 0 }; for (const f of ["n", "gross", "net", "variable", "overhead", "margin", "profit"]) x[f] += r[f]; return m; }, {}));
    const total = rs.reduce((t, r) => { for (const f of ["n", "gross", "net", "variable", "overhead", "margin", "profit"]) t[f] += r[f]; return t; }, { n: 0, gross: 0, net: 0, variable: 0, overhead: 0, margin: 0, profit: 0 });
    return { rows: rs, centers: by("center"), subs: by("sub"), total };
  }
  // کنترل‌های بسته؛ هر کنترل: [شناسه، عنوان، درست/نادرست/null (داده نیست)، توضیح]
  function controls(pkg, panel) {
    const S = pkg.summary || {}, ds = pkg.docShare || [], out = [];
    const breaks = ds.filter(r => Math.abs(num(r.service_amount) - (num(r.center_discount) + num(r.consumables) + num(r.doctor_share) + num(r.center_share_after_discount))) > 1).length;
    out.push(["MD-01", "اتحاد هر ردیف گزارش سهم پزشک (خدمت = تخفیف مرکز + مصرفی + سهم پزشک + سهم مرکز)", ds.length ? breaks === 0 : null, `${ds.length} ردیف؛ ${breaks} ناهمخوان`]);
    const sa = ds.reduce((t, r) => t + num(r.service_amount), 0), dsh = ds.reduce((t, r) => t + num(r.doctor_share), 0);
    out.push(["MD-02", "جمع مبلغ خدمت و سهم پزشک = پانویس گزارش CRM", S.crm_doc_share ? sa === S.crm_doc_share.service_amount && dsh === S.crm_doc_share.doctor_share : null, `خدمت ${sa} · سهم پزشک ${dsh}`]);
    if (panel.reception) { const p = panel.reception; out.push(["MD-03", "لیست پذیرش: صورتحساب − تخفیف = پرداختی + واریز به طرف حساب + بدهی", p.bill - p.discount === p.paid + p.counterparty + p.debt, `${p.bill - p.discount} در برابر ${p.paid + p.counterparty + p.debt}`]); out.push(["MD-04", "لیست پذیرش در برابر گزارش سهم پزشک", sa === p.bill, `اختلاف ${sa - p.bill} (پذیرش‌های فقط در گزارش سهم پزشک)`]); }
    const sg = S.surgery || {}, orN = (pkg["or-consumption"] || []).length;
    out.push(["MD-05", "تعداد عمل: شیت اقلام = بیماران واریزی = نوبت تأییدشدهٔ CRM = عمل انجام‌شدهٔ قوتی", orN === sg.deposit_patients && sg.deposit_patients === sg.crm_surgery_appointments_confirmed && sg.crm_surgery_appointments_confirmed === panel.surgeriesDone, `اقلام ${orN} · واریزی ${sg.deposit_patients ?? "—"} · CRM ${sg.crm_surgery_appointments_confirmed ?? "—"} · قوتی (پنل) ${panel.surgeriesDone}`]);
    out.push(["MD-06", "جمع واریزی هر بیمار = «جمع کل واریزی» شیت قوتی", null, "ردیف به ردیف در بسته نیست (فقط جمع بیمارستان × دسته)"]);
    const petty = pkg["petty-cash"] || [], clinic = petty.filter(r => !/زیبایی/.test(r["تنخواه"])).reduce((t, r) => t + num(r["مبلغ (ریال)"]), 0);
    out.push(["MD-07", "تنخواه کلینیک: جمع ردیف‌ها = «جمع هزینه‌ها» سربرگ", S.petty_cash ? clinic === S.petty_cash.clinic_rial : null, `ردیف‌ها ${clinic} · سربرگ ${S.petty_cash?.clinic_rial ?? "—"}`]);
    out.push(["MD-08", "۱۳ کنترل تب «کنترل مغایرت» شیت مبنای مالی", null, "تب کنترل آبان هنوز در بسته نیست"]);
    return out;
  }
  // تطبیق بسته با دفتر پنل: [موضوع، بسته، پنل، توضیح اختلاف]
  function reconcile(pkg, panel) {
    const S = pkg.summary || {}, dep = S.surgery?.deposits_by_category || {}, depT = Object.values(dep).reduce((a, b) => a + b, 0), out = [];
    out.push(["واریزی بیمارستان (اور + تجهیزات + سایر)", depT, panel.deposits, panel.deposits === depT ? "" : `اختلاف ${depT - panel.deposits}: واریزی‌های «چک» در پنل در بخش چک‌ها ثبت می‌شوند (${panel.depositsByCheque ?? 0} ریال)`]);
    out.push(["چک بیماران", S.patient_cheques?.amount ?? 0, panel.cheques, ""]);
    out.push(["مبلغ صورتحساب لیست پذیرش CRM", S.crm_reception_list?.bill ?? 0, panel.reception?.bill ?? 0, ""]);
    out.push(["واریز به طرف حساب (پذیرش)", S.crm_reception_list?.paid_to_counterparty ?? 0, panel.reception?.counterparty ?? 0, ""]);
    out.push(["فروش زیبایی (فایل درآمد زیبایی)", S.beauty_file?.sell ?? 0, panel.beauty, ""]);
    const costs = pkg.costs || [], bySrc = src => costs.filter(r => r["منبع"] === src).reduce((t, r) => t + num(r["مبلغ (ریال)"]), 0);
    out.push(["هزینه‌های شیت «هزینه کلینیک»", bySrc("شیت هزینه کلینیک"), panel.sheetCosts, ""]);
    out.push(["CRM «هزینه و درآمد» (بسته همه را هزینه گرفته)", bySrc("سی‌آر‌ام هزینه و درآمد"), panel.crmCosts + panel.crmIncome, `در پنل: ${panel.crmCosts} هزینه + ${panel.crmIncome} درآمد پذیرش؛ ردیف‌های «درآمد» نباید هزینه شمرده شوند`]);
    const petty = (pkg["petty-cash"] || []).reduce((t, r) => t + num(r["مبلغ (ریال)"]), 0);
    out.push(["تنخواه (کلینیک + زیبایی)", petty, panel.petty, ""]);
    return out.map(([a, b, c, d]) => [a, b, c, b === c ? "برابر" : (d || `اختلاف ${b - c}`)]);
  }
  return { num, row, summarize, controls, reconcile };
}
// END MONTH MODEL

const month = createMonthModel();
const monthState = { pkg: null, loaded: false };
async function loadFinanceMonth() {
  if (typeof finCanUse === "function" && !finCanUse()) return null;
  try { const r = await fetch("/api/finance-month?period=1405-08", { credentials: "same-origin", cache: "no-store" }); if (!r.ok) return null; monthState.pkg = await r.json(); monthState.loaded = true; } catch { return null; }
  // تنخواه آبان از بسته، اگر شیت تنخواه هنوز بارگذاری نشده باشد (ردیف تکراری دوباره ثبت نمی‌شود).
  if (typeof importPetty === "function" && !(finUp.petty || []).length && monthState.pkg["petty-cash"]?.length) {
    monthState.petty = importPetty(monthState.pkg["petty-cash"].map(r => ({ box: /زیبایی/.test(r["تنخواه"]) ? "petty-beauty" : "petty-clinic", tab: r["تنخواه"], date: r["تاریخ"], rowKind: "هزینه", desc: r["شرح"], costType: r["نوع هزینه"], center: r["مرکز هزینه"] || r["واحد مبدأ"] || "", party: "", invoice: "", amount: month.num(r["مبلغ (ریال)"]), charge: 0, status: "" })));
    fin.sync();
  }
  // مصرف اتاق عمل آبان (شیت «مصرف اقلام جراحی»): خروج از انبار اتاق عمل برای هر عمل. فقط حرکت انبار؛ سند هزینه تا پاسخ Q6 (قیمت خرید) زده نمی‌شود.
  const items = [["کارتریج آبی", "p-cart-blue"], ["کارتریج طلایی", "p-cart-gold"], ["لیگاشور", "p-ligasure"], ["ترای", "p-tray"]];
  if (!fin.data.moves.some(m => m.source?.kind === "or-aban")) {
    let n = 0; (monthState.pkg["or-consumption"] || []).forEach((r, i) => { const date = typeof parseSheetDate === "function" ? parseSheetDate(r["تاریخ عمل"]) : ""; if (!date) return; for (const [col, pid] of items) { const q = month.num(r[col]); if (q > 0) { try { fin.stockOut({ productId: pid, warehouseId: "wh-or", qty: q, date, source: { kind: "or-aban", id: `or-${i}`, desc: `${r["نوع عمل"]} · ${r["بیمارستان"]}` }, costCenter: "surgery", post: false, negativeOk: true }); n++; } catch {} } } });
    monthState.orMoves = n;
  }
  return monthState.pkg;
}
function monthPanelFigures() {
  const S = (a, f) => a.reduce((t, x) => t + (f(x) || 0), 0), ab = d => d >= "2026-10-23" && d <= "2026-11-21", fv = (b, k) => Number(String(b.fields?.[k] || 0).replace(/[^\d]/g, "")) || 0;
  const dep = fin.data.receipts.filter(r => r.imported && /واریزی عمل/.test(r.desc || "")), bills = demo.state.csvReceptionBills || [], costs = fin.data.costs.filter(c => ab(c.date));
  const snapDeps = (typeof financeImport === "object" && financeImport?.posted) ? financeImport : null;
  return {
    deposits: S(dep, r => r.total), depositsByCheque: snapDeps?.totals?.chequeDeposits || 0, cheques: S(fin.data.cheques, c => c.amount),
    reception: bills.length ? { bill: S(bills, b => fv(b, "مبلغ صورتحساب")), discount: S(bills, b => fv(b, "مجموع تخفیفات")), paid: S(bills, b => fv(b, "مبلغ پرداختی")), counterparty: S(bills, b => fv(b, "مبلغ واریزی به طرف حساب")), debt: S(bills, b => fv(b, "مانده بدهی")) } : null,
    beauty: S(beauty.data.sales.filter(s => s.importedHistorical && ab(s.date)), s => s.total || 0),
    sheetCosts: S(costs.filter(c => c.kind === "cost" && !c.crmRef && !c.petty && !c.pettySource), c => c.total), crmCosts: S(costs.filter(c => c.crmRef && c.kind === "cost"), c => c.total), crmIncome: S(costs.filter(c => c.crmRef && c.kind === "income"), c => c.total),
    petty: S(costs.filter(c => c.petty || c.pettySource), c => c.total),
    surgeriesDone: demo.state.surgeries.filter(s => s.status === "completed" && ab(s.actualDate || s.date)).length,
  };
}
async function renderFinMonth(root) {
  root.replaceChildren(); if (!finCanUse()) { root.append(el("p", "فقط مدیر، دکتر و واحد مالی.", "data-message warning")); return; }
  if (!monthState.loaded) { root.append(el("p", "در حال خواندن بستهٔ مالی آبان…", "data-message")); await loadFinanceMonth(); root.replaceChildren(); }
  const pkg = monthState.pkg; if (!pkg?.available) { root.append(el("p", "بستهٔ مالی آبان (data/ICOS-data/finance-aban) روی سرور نیست.", "data-message warning")); return; }
  const sum = month.summarize(pkg["data-tab"] || []), panel = monthPanelFigures(), money = v => rial(Math.round(v)), grp = t => faDigits(String(t).replace(/-?\d{4,}/g, m => Number(m).toLocaleString("en-US")));
  root.append(el("p", `آبان ۱۴۰۵ · ریال · منبع: شیت مبنای مالی (بازسازی‌شده) + CRM + شیت‌های قوتی، زیبایی، هزینه و تنخواه${monthState.petty ? ` · تنخواه واردشده: ${faDigits(monthState.petty.costs)} ردیف` : ""}`, "muted"));
  repCards(root, [["درآمد ناخالص", money(sum.total.gross)], ["درآمد خالص", money(sum.total.net)], ["حاشیهٔ مشارکت", money(sum.total.margin)], ["سود عملیاتی (ستون‌های دستی هنوز خالی)", money(sum.total.profit)]]);
  root.append(el("h3", "مراکز سود"), dataTable(["مرکز سود", "تعداد", "ناخالص", "خالص", "هزینهٔ متغیر", "حاشیهٔ مشارکت", "ثابت و سربار", "سود عملیاتی"], sum.centers.map(c => [c.key, faDigits(c.n), money(c.gross), money(c.net), money(c.variable), money(c.margin), money(c.overhead), money(c.profit)]), ""));
  root.append(el("h3", "کنترل‌های بسته (MD)"), dataTable(["کد", "کنترل", "نتیجه", "جزئیات"], month.controls(pkg, panel).map(([k, t, ok, d]) => [k, t, ok === null ? "داده نیست" : ok ? "درست" : "مغایرت", grp(d)]), ""));
  root.append(el("h3", "تطبیق بسته با دفتر پنل"), dataTable(["موضوع", "بسته", "پنل", "نتیجه"], month.reconcile(pkg, panel).map(([a, b, c, d]) => [a, money(b), money(c), grp(d)]), ""));
  const det = el("details", undefined, "auto-fields"); det.append(el("summary", `ردیف‌های «داده آبان» (${faDigits(sum.rows.length)}) · ${faDigits(sum.rows.filter(r => r.confirm).length)} نگاشت منتظر تأیید`), dataTable(["خدمت", "مرکز سود", "زیرگروه", "تعداد", "ناخالص", "خالص", "متغیر", "حاشیه", "منبع"], sum.rows.map(r => [r.service, r.center, r.sub, faDigits(r.n), money(r.gross), money(r.net), money(r.variable), money(r.margin), r.source]), "")); root.append(det);
  root.append(el("h3", "پرسش‌های باز برای مدیر (Q1–Q6)"), dataTable(["کد", "پرسش"], [["Q1", "درآمد خالص هر خدمت پس از کسر تخفیف‌های CRM باشد یا مثل مهر بدون تخفیف؟"], ["Q2", "خدمات زیبایی CRM فقط برای تطبیق با «درآمد زیبایی» باشند؟"], ["Q3", "ویزیت‌های گروهی و دو هفته با تخفیف کامل چیست و درآمدشان کجاست؟"], ["Q4", "خرید تکراری در تنخواه و «هزینه کلینیک»: کدام مرجع است؟"], ["Q5", "واریزی «سایر» جزو درآمد جراحی است یا سایر درآمد؟"], ["Q6", "قیمت لوازم عمل: آخرین فاکتور خرید یا میانگین؟"]], ""));
}
finRenderers["fin-month"] = root => { renderFinMonth(root); };
internalRenderers["fin-month"] = rerenderFin;
