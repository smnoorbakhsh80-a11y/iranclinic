"use strict";
// ورود اطلاعات مالی شیت‌ها به مالی پنل + تطبیق کامل و گزارش اشکال‌ها (فقط اجرای واقعی؛ مدیر و مالی).
// منبع: .local/finance-snapshot.json (scripts/finance_snapshot.py)؛ ردیف‌های حقوق و پاداش همان‌جا حذف شده‌اند.
// هر ردیف یک سند متوازن؛ بیمار با شماره یا نام (یکسان‌سازی حروف و عنوان) پیدا می‌شود، وگرنه پروندهٔ «فقط مالی» ساخته می‌شود.

// BEGIN FINANCE IMPORT MODEL
function importFinanceSnapshot(x, snap) {
  const { d, fin, beauty } = x, rep = { posted: {}, issues: [], created: { people: 0, banks: 0, exchanges: 0, companies: 0 }, totals: {} };
  const add = (k, n = 1) => { rep.posted[k] = (rep.posted[k] || 0) + n; };
  const issue = (kind, text, n = 1) => { const e = rep.issues.find(i => i.kind === kind && i.text === text); if (e) e.n += n; else rep.issues.push({ kind, text, n }); };
  const pname = v => { let t = String(v || "").replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/ة/g, "ه").replace(/[أإآ]/g, "ا").replace(/‌/g, " ").replace(/[^\p{L}\s]/gu, " ").replace(/\s+/g, " ").trim(); for (let i = 0; i < 2; i++) t = t.replace(/^(خانم|آقای|آقا|دکتر|سرکار|جناب|مرحوم)\s+/, ""); return t; };
  const iso = n => { if (!n) return ""; const s = String(n); const g = x.parseDate(`${s.slice(0, 4)}/${s.slice(4, 6)}/${s.slice(6, 8)}`); return g || ""; };
  const byName = new Map(); for (const p of d.people) { const k = pname(p.name); if (k && !byName.has(k)) byName.set(k, p); }
  const byPhone = new Map(d.people.filter(p => p.phone).map(p => [p.phone, p]));
  const personFor = (name, phone) => { let p = (phone && byPhone.get(phone)) || byName.get(pname(name)); if (!p) { p = d.addImportedPerson(name); byName.set(pname(name), p); rep.created.people++; } fin.party(p.id); return p; };
  const step = (kind, fn) => { try { return fn(); } catch (e) { issue(kind, e.message); return null; } };
  // حساب دریافت‌کننده: نام واقعی شیت؛ اگر در پنل نیست ساخته می‌شود (صرافی، بیمارستان، شرکت تجهیزات یا حساب واسط).
  const account = text => {
    const t = String(text || "").trim(); if (!t) return null;
    let a = fin.resolveAccount(t); if (a) return a;
    if (/صرافی/.test(t)) { const id = `ex-imp-${fin.exchanges.length + 1}`; fin.exchanges.push({ id, name: t }); rep.created.exchanges++; }
    else if (/بیمارستان/.test(t)) { fin.parties.push({ id: `hosp-imp-${fin.parties.length}`, type: "company", name: t, hospital: t.replace("بیمارستان", "").trim(), deductPercent: 10 }); rep.created.companies++; }
    else if (/کارتریج|تجهیزات|شرکت/.test(t)) { fin.parties.push({ id: `co-imp-${fin.parties.length}`, type: "company", name: t, feePercent: 6 }); rep.created.companies++; }
    else { fin.saveBank({ name: t, bank: "", holder: "intermediary", hasCheque: false }); rep.created.banks++; }
    return fin.resolveAccount(t);
  };
  const bankId = text => { const a = account(text); return a?.key.startsWith("bank:") ? a.key.slice(5) : "bank-b"; };

  // ۱. واریزی‌های عمل (ثبت واریزی): بدهکار حساب دریافت‌کننده، بستانکار بیمار.
  for (const r of snap.deposits || []) {
    const p = personFor(r.name); let sum = 0;
    for (const pay of r.payments) {
      if (pay.account === "چک") { add("depositByCheque"); rep.totals.chequeDeposits = (rep.totals.chequeDeposits || 0) + pay.amount; continue; }
      const a = account(pay.account), date = iso(pay.date) || x.today();
      if (!a) { issue("deposit", "واریزی بدون نام حساب"); continue; }
      const v = step("deposit", () => fin.post({ date, desc: `واریزی عمل (${pay.category}) · ${r.type || ""} · ${r.hospital || ""}`, source: { kind: "import-deposit", id: p.id }, costCenter: "surgery", lines: [{ moein: a.moein, tafsili: a.tafsili, debit: pay.amount }, { moein: "010303", tafsili: `party:${p.id}`, credit: pay.amount }] }));
      if (v) { add("deposits"); sum += pay.amount; fin.data.receipts.push({ id: `rcp-imp-${fin.data.receipts.length + 1}`, direction: "in", date, partyId: p.id, payments: [{ method: "bank", amount: pay.amount, account: pay.account }], total: pay.amount, desc: `واریزی عمل (${pay.category}) به «${pay.account}» · از شیت`, installmentId: "", cheques: [], at: d.now(), voucherId: v.id, imported: true }); }
    }
    rep.totals.deposits = (rep.totals.deposits || 0) + sum;
    if (/ناقص/.test(r.status)) issue("deposit", "بیمار با «واریزی ناقص» در شیت");
  }
  // ۲. چک بیماران (گزارش حساب‌ها)
  const chqStatus = s => /وصول|پاس/.test(s) ? "cleared" : /برگشت/.test(s) ? "bounced" : /عودت/.test(s) ? "returned" : "received";
  (snap.patientCheques || []).forEach((r, i) => {
    const p = personFor(r.name), due = iso(r.due) || x.today();
    const c = step("cheque", () => fin.registerCheque({ direction: "in", no: `شیت-${i + 1}`, bank: r.payTo || "نامشخص", amount: r.amount, dueDate: due, partyId: p.id, payTo: r.payTo }));
    if (!c) return; step("cheque", () => fin.post({ date: due <= x.today() ? due : x.today(), desc: "چک دریافتی بیمار (از شیت)", source: { kind: "import-cheque", id: c.id }, costCenter: "surgery", lines: [{ moein: "010401", tafsili: `cheque:${c.id}`, debit: r.amount }, { moein: "010303", tafsili: `party:${p.id}`, credit: r.amount }] }));
    const to = chqStatus(r.status); if (to !== "received") step("cheque", () => fin.chequeAction(c.id, to, { bankId: "bank-a", date: due }));
    if (!r.due) issue("cheque", "چک بدون تاریخ وصول"); if (!r.status) issue("cheque", "چک بدون وضعیت");
    add("cheques"); rep.totals.cheques = (rep.totals.cheques || 0) + r.amount;
  });
  // ۳. صدور فاکتور شرکت‌ها
  for (const r of snap.companyInvoices || []) {
    let h = fin.parties.find(q => q.hospital && (r.hospital.includes(q.hospital) || q.hospital.includes(r.hospital))); if (!h) { account(`بیمارستان ${r.hospital}`); h = fin.parties.find(q => q.name === `بیمارستان ${r.hospital}`); }
    let co = fin.parties.find(q => q.type === "company" && !q.hospital && q.name === r.company); if (!co) { fin.parties.push(co = { id: `co-imp-${fin.parties.length}`, type: "company", name: r.company }); rep.created.companies++; }
    const dp = r.amount ? r.deduct * 100 / r.amount : 0, fp = r.amount - r.deduct ? r.fee * 100 / (r.amount - r.deduct) : 0;
    const inv = step("companyInvoice", () => fin.saveCompanyInvoice({ date: iso(r.date), hospitalId: h.id, companyId: co.id, amount: r.amount, deductPercent: dp, feePercent: fp }));
    if (!inv) continue; add("companyInvoices");
    if (r.net && Math.abs(inv.net - r.net) > 100) issue("companyInvoice", "خالص فاکتور با محاسبهٔ پنل نمی‌خواند (کسر/کارمزد)");
    const settle = Math.min(r.settled || (/پرداخت|تسویه/.test(r.status) ? r.net : 0), inv.net);
    if (settle > 0) step("companyInvoice", () => fin.settleCompanyInvoice(inv.id, { date: iso(r.settledDate) || iso(r.date), bankId: "bank-b", amount: settle }));
    if (/تسویه/.test(r.status) && settle < inv.net) issue("companyInvoice", "فاکتور «تسویه شد» ولی مبلغ تسویه کمتر از خالص است");
    if (/پرداخت|تسویه/.test(r.status) && !r.settledDate) issue("companyInvoice", "فاکتور پرداخت‌شده بدون تاریخ تسویه");
  }
  // ۴. صرافی: واریز ریالی، تبدیل دلار، سکه
  const exId = name => { const a = account(name); return a?.key.startsWith("exchange:") ? a.key.slice(9) : (account(`صرافی ${name}`)?.key.slice(9)); };
  for (const r of snap.exchangeRial || []) if (step("exchange", () => fin.exchangeOp({ kind: "deposit", exchangeId: exId(r.exchange), bankId: "bank-a", date: iso(r.date), amount: r.amount }))) add("exchangeDeposits");
  for (const r of snap.exchangeUsd || []) { const o = step("exchange", () => fin.exchangeOp({ kind: "usd", exchangeId: exId(r.exchange), date: iso(r.date), amount: r.amount, rate: r.rate || 1 })); if (o) { add("usd"); if (r.received) fin.exchangeReceive(o.id); if (r.usd && Math.abs(o.usdCents / 100 - r.usd) > 1) issue("exchange", "دلار خریداری‌شده با مبلغ ÷ نرخ نمی‌خواند"); } }
  const coinMap = t => ["تمام", "نیم", "ربع", "گرمی"].find(c => String(t).includes(c)) || "گرمی";
  // شیت سکه صرافی ندارد: از صرافی‌ای که ماندهٔ کافی دارد؛ وگرنه مستقیم از بانک (و اشکال گزارش می‌شود).
  for (const r of snap.coins || []) {
    const unit = r.unitPrice || Math.round(r.total / r.qty), total = unit * r.qty, ex = fin.exchanges.slice().sort((a, b) => fin.exRial(b.id) - fin.exRial(a.id)).find(e => fin.exRial(e.id) >= total);
    if (ex) { const o = step("exchange", () => fin.exchangeOp({ kind: "coin", exchangeId: ex.id, date: iso(r.date), coinType: coinMap(r.type), qty: r.qty, unitPrice: unit })); if (o) { add("coins"); const del = r.qty - r.undelivered; if (del > 0) fin.exchangeReceive(o.id, del); } }
    else if (step("exchange", () => fin.post({ date: iso(r.date), desc: `خرید ${r.qty} سکهٔ ${r.type} (صرافی نامشخص)`, source: { kind: "import-coin", id: "" }, costCenter: "finance", lines: [{ moein: "010110", debit: total }, { moein: "010201", tafsili: "bank:bank-a", credit: total }] }))) { add("coins"); issue("exchange", "خرید سکه بدون صرافی مشخص یا بیش از ماندهٔ صرافی"); }
  }
  // ۵. هزینهٔ جاری کلینیک (بدون حقوق)
  const costRules = [[/اجاره/, "اجاره"], [/ناهار|شیرینی|میوه|خوراکی|پذیرایی|غذا/, "پذیرایی"], [/سفر|هتل|بلیط/, "سفر و اقامت"], [/عودت|برگشت وجه/, "برگشت وجه از خدمت"], [/بیمارستان/, "هزینهٔ بیمارستان"], [/اس ?ام ?اس|پیامک/, "هزینهٔ پیامک"], [/مالیات/, "مالیات"], [/تبلیغ|مارکتینگ|اینستا/, "مارکتینگ"], [/تعمیر/, "تعمیرات و نگهداری"], [/اینترنت|شبکه/, "اینترنت و شبکه"], [/تحریر|کاغذ/, "لوازم تحریر"], [/نظافت|بهداشتی/, "کالای بهداشتی و نظافتی"], [/شارژ ساختمان/, "شارژ ساختمان"], [/پیک|اسنپ|ایاب/, "ایاب و ذهاب و پیک"], [/خرید|وسیله|سطل/, "ملزومات مصرفی"]];
  const center = t => /زیبایی/.test(t) ? "beauty" : /بیمارستان|عمل/.test(t) ? "surgery" : /اس ?ام ?اس|تبلیغ|مارکتینگ/.test(t) ? "marketing" : "clinic";
  for (const r of snap.costs || []) {
    const date = iso(r.date), b = bankId(r.bank);
    if (/برداشت/.test(r.for)) { if (step("cost", () => fin.post({ date, desc: `برداشت شرکا · ${r.for}`, source: { kind: "import-draw", id: "" }, lines: [{ moein: "050102", debit: r.amount }, { moein: "010201", tafsili: `bank:${b}`, credit: r.amount }] }))) add("draws"); continue; }
    if (/واریز به حساب|انتقال به حساب|تسویه مانده/.test(r.for)) { if (step("cost", () => fin.post({ date, desc: `انتقال/تسویه · ${r.for}`, source: { kind: "import-transfer", id: "" }, lines: [{ moein: "010301", tafsili: "unmatched:انتقال بدون مقصد روشن", debit: r.amount }, { moein: "010201", tafsili: `bank:${b}`, credit: r.amount }] }))) { add("transfers"); issue("cost", "انتقال به حساب دیگر بدون مقصد روشن (هزینه نیست)"); } continue; }
    const rule = costRules.find(([re]) => re.test(r.for)), name = rule ? rule[1] : "متفرقه", acc = fin.accounts.find(a => a.name === name);
    if (!rule) issue("cost", "هزینه بدون دستهٔ روشن (متفرقه)");
    if (step("cost", () => fin.saveCost({ kind: "cost", date, costCenter: center(r.for), moein: acc.code, payments: [{ method: "card", bankId: b, ref: "شیت", amount: r.amount }], desc: r.for }))) { add("costs"); rep.totals.costs = (rep.totals.costs || 0) + r.amount; }
  }
  // ۶. خرج کرد چک: چک دریافتی به طرف حساب خرج شده
  for (const r of snap.chequeSpends || []) { let pt = fin.parties.find(q => q.name === r.party); if (!pt) { fin.parties.push(pt = { id: `pt-imp-${fin.parties.length}`, type: "person", name: r.party || "طرف حساب نامشخص" }); } const cv = step("chequeSpend", () => fin.post({ date: iso(r.date), desc: `خرج چک · ${r.for}`, source: { kind: "import-cheque-spend", id: "" }, lines: [{ moein: "010301", tafsili: `party:${pt.id}`, debit: r.amount }, { moein: "010401", tafsili: "cheque:خرج‌شده-شیت", credit: r.amount }] })); if (cv) { add("chequeSpends"); fin.data.receipts.push({ id: `rcp-imp-${fin.data.receipts.length + 1}`, direction: "out", date: iso(r.date), partyId: pt.id, payments: [{ method: "cheque", amount: r.amount }], total: r.amount, desc: `خرج چک · ${r.for} · از شیت`, installmentId: "", cheques: [], at: d.now(), voucherId: cv.id, imported: true }); } if (!r.party) issue("chequeSpend", "خرج چک بدون طرف حساب"); }
  // ۷. خریدهای بیمارستانی → فاکتور خرید اقلام اتاق عمل
  const item = t => /آبی|ابی/.test(t) ? "p-cart-blue" : /طلایی/.test(t) ? "p-cart-gold" : /لیگاشور/.test(t) ? "p-ligasure" : /ترای/.test(t) ? "p-tray" : /هندل/.test(t) ? "p-handle" : "";
  for (const r of snap.hospitalPurchases || []) { const pid = item(r.item); if (!pid) { issue("purchase", "قلم خرید بیمارستانی ناشناخته"); continue; } if (step("purchase", () => fin.saveFactor({ type: "purchase", date: iso(r.date), partyId: "supplier-1", costCenter: "surgery", lines: [{ productId: pid, qty: r.qty, price: r.unitPrice, warehouseId: "wh-or", tax: false, serials: [] }] }))) add("purchases"); }
  // ۸. درآمد زیبایی (همهٔ ماه‌ها): درآمد بخش زیبایی، دریافت، بدهی؛ در فروش زیبایی هم دیده می‌شود.
  for (const r of snap.beautySales || []) {
    const historical = beauty.data.sales.find(s => s.importedHistorical && s.id === "beauty-sale-" + snap.beautySales.indexOf(r));
    const p = historical ? d.people.find(p=>p.id===historical.personId) : personFor(r.name, r.phone), date = iso(r.date), paid = /رایگان|داخلی/.test(r.payStatus) ? 0 : Math.max(0, r.sell - r.debt);
    if (!r.phone) issue("beauty", "فروش زیبایی بدون شماره تماس");
    const lines = [{ moein: "010303", tafsili: `party:${p.id}`, debit: r.sell }, { moein: "070101", tafsili: "section:s-beauty", credit: r.sell }];
    if (paid) lines.push({ moein: "010101", tafsili: "box:box-cash", debit: paid, desc: "روش دریافت در شیت ثبت نشده" }, { moein: "010303", tafsili: `party:${p.id}`, credit: paid });
    if (!r.sell) { issue("beauty", "خدمت زیبایی با قیمت صفر"); continue; }
    if (!step("beauty", () => fin.post({ date, desc: `زیبایی · ${r.category} · ${r.desc}`, source: { kind: "import-beauty", id: p.id }, costCenter: "beauty", lines }))) continue;
    if (paid) issue("beauty", "دریافت زیبایی بدون روش پرداخت (نقد/کارت) در شیت");
    if(!historical) beauty.data.sales.push({ id: `bs-imp-${beauty.data.sales.length + 1}`, personId: p.id, date, seller: r.seller || "سایر", source: r.source || "در فایل تماس نیست", lines: [{ id: "", name: r.desc || r.category, category: r.category, performer: r.performer || "پزشک", qty: 1, price: r.sell }], total: r.sell, cost: r.buy, profit: r.sell - r.buy, payStatus: r.payStatus || (r.debt ? "بدهکار" : "پرداخت شده"), debt: r.debt, billId: "", note: "از شیت درآمد زیبایی", at: d.now(), imported: true });
    add("beautySales"); rep.totals.beauty = (rep.totals.beauty || 0) + r.sell;
    if (r.buy > r.sell) issue("beauty", "قیمت خرید بیشتر از فروش (زیان)");
  }
  return rep;
}
// تطبیق کل سیستم مالی بعد از ورود: تراز اسناد، مانده‌های منفی، ودیعه/طلب بیماران، صرافی، شرکت‌ها، انبار، کنترل عمل‌ها.
function reconcileFinance(x) {
  const { d, fin } = x, out = [];
  const push = (level, area, text, n) => out.push({ level, area, text, n });
  const unbalanced = fin.data.vouchers.filter(v => v.lines.reduce((s, l) => s + l.debit - l.credit, 0) !== 0).length; push(unbalanced ? "error" : "ok", "اسناد", `${unbalanced ? "سند تراز نیست" : "همهٔ اسناد تراز هستند"}`, unbalanced || fin.data.vouchers.length);
  const neg = fin.banks.map(b => [b.name, fin.balance("010201", `bank:${b.id}`)]).filter(([, v]) => v < 0); if (neg.length) push("warn", "بانک‌ها", "حساب با ماندهٔ منفی (موجودی اول دوره یا واریزهای ثبت‌نشده)", neg.length);
  const people = d.people.map(p => fin.balance("010303", `party:${p.id}`));
  const credit = people.filter(v => v < 0), debit = people.filter(v => v > 0);
  push("info", "بیماران", "بیمار با پیش‌دریافت (واریز بدون درآمد ثبت‌شده؛ قیمت توافق یا صورتحساب ثبت نشده)", credit.length);
  push(debit.length ? "warn" : "ok", "بیماران", "بیمار بدهکار", debit.length);
  const exNeg = fin.exchanges.filter(e => fin.exRial(e.id) < 0).length; if (exNeg) push("warn", "صرافی", "صرافی با ماندهٔ ریالی منفی (تبدیل بیش از واریز ثبت‌شده)", exNeg);
  const usdOpen = fin.data.exOps.filter(o => o.kind === "usd" && !o.received).length; if (usdOpen) push("warn", "صرافی", "دلار خریداری‌شده‌ای که دریافت نشده", usdOpen);
  const coinOpen = fin.data.exOps.filter(o => o.kind === "coin" && o.delivered < o.qty).length; if (coinOpen) push("warn", "صرافی", "سکهٔ تحویل‌نشده", coinOpen);
  const invOpen = fin.data.companyInvoices.filter(i => i.status !== "settled"); if (invOpen.length) push("warn", "شرکت‌ها", "فاکتور بیمارستانی وصول‌نشده یا ناقص", invOpen.length);
  const negStock = fin.negativeStock(); if (negStock.length) push("warn", "انبار", "کسری انبار (مصرف بیش از خرید ثبت‌شده)", negStock.length);
  const ctl = fin.surgeryControl(), bad = ctl.filter(c => c.issues.length); if (ctl.length) push(bad.length ? "warn" : "ok", "عمل‌ها", "عمل با ایراد در کنترل مالی", bad.length);
  const cheq = fin.data.cheques.filter(c => c.direction === "in" && ["received", "collecting"].includes(c.status) && c.dueDate < x.today()).length; if (cheq) push("warn", "چک‌ها", "چک سررسیدگذشته که وصول/برگشت ثبت نشده", cheq);
  const sync = fin.syncErrors().length; if (sync) push("error", "ثبت خودکار", "ثبت خودکار ناموفق", sync);
  return out;
}
// END FINANCE IMPORT MODEL

// ── اجرای واقعی: بارگذاری برای مدیر و مالی؛ صفحهٔ «تطبیق مالی» ─────────────
let financeImport = null;
// حسابداری CRM آبان: حساب‌های بانکی و کارتخوان (فهرست کشویی پذیرش و صندوق)، هزینه و درآمد، دریافت‌ها و فاکتورهای فروش.
// شمارهٔ کامل حساب در نام نگه داشته نمی‌شود (فقط ۴ رقم آخر). فاکتور فروش CRM چون درآمدش در پذیرش ثبت شده، سند تازه نمی‌زند.
function importCrmAccounting(x, crm) {
  const { d, fin } = x, rep = { banks: 0, costs: 0, incomes: 0, receipts: 0, factors: 0, skipped: 0, salaryRows: 0 };
  const F = r => r.fields || {}, num = v => Number(String(v || "").replace(/[۰-۹]/g, c => "۰۱۲۳۴۵۶۷۸۹".indexOf(c)).replace(/[^\d.-]/g, "")) || 0;
  const clean = t => { const raw = String(t || "").replace(/[۰-۹]/g, c => "۰۱۲۳۴۵۶۷۸۹".indexOf(c)), digits = raw.replace(/\D/g, ""); const name = raw.replace(/[\d-]{5,}/g, " ").replace(/[-\s]+$/, "").replace(/\s+/g, " ").trim(); return { name: name.replace(/\s*-\s*/g, " - ").trim(), last4: digits.length >= 8 ? digits.slice(-4) : "" }; };
  const bankFor = text => { if (!String(text || "").trim()) return null; const { name, last4 } = clean(text), title = last4 ? `${name} (${last4})` : name; let b = fin.banks.find(b => b.name === title); if (!b) { try { fin.saveBank({ name: title, bank: name.split(" ")[0], holder: /کارتخوان/.test(name) ? "clinic" : "office", hasCheque: false, last4 }); rep.banks++; } catch { return null; } b = fin.banks.find(b => b.name === title); }
    const list = /کارتخوان/.test(title) ? d.receptionCatalog.terminals : d.receptionCatalog.counterparties; if (b && !list.includes(title)) list.push(title); return b; };
  const center = t => /زیبایی/.test(t) ? "beauty" : /آزمایش|سونو|آندوسک/.test(t) ? "partners" : "clinic";
  const acc = name => fin.accounts.find(a => a.name === name);
  for (const r of crm["accounting-costs-payments"] || []) {
    const f = F(r), amount = num(f["مبلغ"]), kind = String(f["نوع هزینه و درآمد"] || ""), b = bankFor(f["نام بانک"]), date = r.date;
    if (!amount || !date || !b) { rep.skipped++; continue; }
    if (/حقوق|دستمزد|پاداش/.test(kind)) { rep.salaryRows++; continue; }
    const income = /درآمد/.test(kind), a = income ? acc(/پذیرش|پذيرش/.test(kind) ? "درآمد خدمات پذیرش" : "سایر درآمدها") : acc(/پذیرایی/.test(kind) ? "پذیرایی" : /کار ?مزد/.test(kind) ? "کارمزد بانک" : /قبوض/.test(kind) ? "قبوض" : "متفرقه") || acc("متفرقه");
    if (fin.data.costs.some(c => c.date === date && c.total === amount && c.crmRef === r.id)) continue;
    try { const c = fin.saveCost({ kind: income ? "income" : "cost", date, costCenter: center(f["مرکز هزینه"]), moein: a.code, payments: [{ method: "card", bankId: b.id, ref: `CRM ${f["شماره ثابت سند"] || ""}`.trim(), amount }], desc: `${kind} · CRM` }); if (c) c.crmRef = r.id; income ? rep.incomes++ : rep.costs++; } catch { rep.skipped++; }
  }
  let walkin = fin.parties.find(p => p.id === "crm-walkin"); if (!walkin) { walkin = { id: "crm-walkin", type: "person", name: "مشتری CRM (بدون پرونده)" }; fin.parties.push(walkin); }
  for (const r of crm["accounting-receipts"] || []) {
    const f = F(r), amount = num(f["مبلغ"]), b = bankFor(f["نام بانک"]), date = r.date; if (!amount || !date || !b) { rep.skipped++; continue; }
    fin.data.receipts.push({ id: `rcp-crm-${r.id}`, direction: "in", date, partyId: walkin.id, payments: [{ method: "bank", amount, account: b.name }], total: amount, desc: `دریافت CRM · سند ${f["شماره ثابت سند"] || "—"}`, imported: true, crm: true }); rep.receipts++;
  }
  const byName = new Map(d.people.map(p => [String(p.name || "").replace(/\s+/g, " ").trim(), p]));
  let generic = fin.parties.find(p => p.id === "crm-walkin"); if (!generic) { generic = { id: "crm-walkin", type: "person", name: "مشتری CRM (بدون پرونده)" }; fin.parties.push(generic); }
  let no = Math.max(0, ...fin.data.factors.map(f => Number(f.no) || 0));
  for (const r of crm.factors || []) {
    const f = F(r), total = num(f["مبلغ فاکتور"]), date = r.date; if (!date) { rep.skipped++; continue; }
    const p = byName.get(String(f["نام شخص"] || "").replace(/\s+/g, " ").trim()); if (p) fin.party(p.id);
    fin.data.factors.push({ id: `fac-crm-${r.id}`, no: ++no, crmNo: f["شماره فاکتور"], type: "sale", date, partyId: p ? p.id : generic.id, lines: [], total, discount: num(f["تخفیف"]), tax: 0, remaining: 0, voucherId: null, source: { kind: "crm" }, imported: true }); rep.factors++;
  }
  // اسناد CRM فقط برای مشاهده و تطبیق؛ چون پذیرش و نوبت عمل همین‌جا سند خودکار می‌زنند، دوباره در دفتر ثبت نمی‌شوند.
  fin.crmSanads = (crm.sanads || []).map(r => ({ id: r.id, date: r.date, fixed: F(r)["شماره ثابت"], ref: F(r)["شماره عطف"], kind: F(r)["ماهیت سند"], center: F(r)["مرکز هزینه"], debit: num(F(r)["بدهکار"]), credit: num(F(r)["بستانکار"]), desc: F(r)["توضیحات"] || "" }));
  rep.sanads = fin.crmSanads.length;
  for (const id of ["inv-terminal", "inv-counterparty"]) { const sel = typeof rf === "function" ? rf(id) : null; if (sel && typeof options === "function") options(sel, id === "inv-terminal" ? d.receptionCatalog.terminals : d.receptionCatalog.counterparties); }
  return rep;
}
async function loadFinanceSnapshot() {
  try { const r = await fetch(demo.state.importedAban ? "/api/finance-snapshot?period=1405-08" : "/api/finance-snapshot", { credentials: "same-origin" }); if (!r.ok) return null; const snap = await r.json(); financeImport = importFinanceSnapshot({ d: demo, fin, beauty, today: () => todayISO, parseDate: parseSheetDate }, snap); financeImport.period = snap.period; if (snap.deposits && demo.state.externalSources?.crm) financeImport.crm = importCrmAccounting({ d: demo, fin }, demo.state.externalSources.crm); fin.sync(); return financeImport; } catch { return null; }
}
function renderReconcile(root) {
  const items = reconcileFinance({ d: demo, fin, today: () => todayISO });
  if (financeImport) {
    root.append(el("h3", "ورود اطلاعات مالی شیت‌ها"));
    repCards(root, Object.entries({ deposits: "واریزی عمل", cheques: "چک بیمار", companyInvoices: "فاکتور شرکت", exchangeDeposits: "واریز صرافی", usd: "تبدیل دلار", coins: "سکه", costs: "هزینهٔ جاری", draws: "برداشت شرکا", transfers: "انتقال", chequeSpends: "خرج چک", purchases: "خرید اقلام", beautySales: "فروش زیبایی" }).map(([k, l]) => [l, financeImport.posted[k] || 0]));
    root.append(el("p", `ساخته‌شده: ${faDigits(financeImport.created.people)} پروندهٔ «فقط مالی» (بیمار در اطلاعات آبان نبود)، ${faDigits(financeImport.created.banks)} حساب واسط، ${faDigits(financeImport.created.exchanges)} صرافی، ${faDigits(financeImport.created.companies)} شرکت/بیمارستان. ردیف‌های حقوق و پاداش وارد نشده‌اند.`, "muted"));
    const kinds = { deposit: "واریزی عمل", cheque: "چک بیمار", companyInvoice: "فاکتور شرکت", exchange: "صرافی", cost: "هزینه", chequeSpend: "خرج چک", purchase: "خرید اقلام", beauty: "زیبایی" };
    finTable(root, ["بخش", "اشکال در دادهٔ شیت", "تعداد"], financeImport.issues.map(i => [kinds[i.kind] || i.kind, i.text, faDigits(i.n)]), "اشکالی در ورود نبود.");
  } else root.append(el("p", "اطلاعات مالی شیت‌ها فقط در اجرای واقعی و برای مدیر و مالی بارگذاری می‌شود.", "data-message"));
  root.append(el("h3", "تطبیق کل سیستم مالی"));
  finTable(root, ["سطح", "بخش", "نتیجه", "تعداد"], items.map(i => [el("span", { error: "خطا", warn: "نیاز به رسیدگی", info: "اطلاع", ok: "درست" }[i.level], `tag ${i.level === "ok" ? "success" : i.level === "info" ? "neutral" : "cc-tag-due"}`), i.area, i.text, faDigits(i.n)]), "");
}
finRenderers["fin-reconcile"] = renderReconcile; internalRenderers["fin-reconcile"] = rerenderFin;
