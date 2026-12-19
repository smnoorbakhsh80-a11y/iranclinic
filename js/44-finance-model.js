"use strict";
// مالی و انبار (از CRM_FINANCE_WAREHOUSE_TO_PORTAL.md). هستهٔ بدون DOM بین BEGIN/END؛ آزمون: finance.test.cjs.
// تصمیم‌های مدیر ۲۸ آبان ۱۴۰۵: همهٔ مبلغ‌ها ریال (عدد صحیح)؛ مراکز هزینهٔ ICOS مبنا با نگاشت به مرکز سی‌آر‌ام؛
// انبار آمپول و انبار زیبایی جدا؛ حقوق و دستمزد فردی خارج از محدوده (حساب هست، فرم و انتخاب نه).
// قاعدهٔ طلایی: هر رکورد عملیاتی دقیقاً یک سند می‌سازد؛ ابطال = سند معکوس؛ حذف ممنوع.

// BEGIN FINANCE MODEL
function createFinance(d, today) {
  const st = d.state;
  if (st.finance) return st.finance.api;
  const F = st.finance = { seq: 0, vouchers: [], receipts: [], costs: [], transfers: [], cheques: [], chequebooks: [], deposits: [], installments: [], bills: [], factors: [], fixedAssets: [], moves: [], whTransfers: [], counts: [], companyInvoices: [], exOps: [], synced: {}, settings: { inventoryMethod: "average", allowNegative: false, doctorShareFrom: "net", referrerShareFrom: "net", taxPercent: 10, chequeAlertDays: 3, maxDiscountPercent: 10, standardUse: {} }, issues: [], payrollRuns: [], payrollConfig: {}, payrollInputs: {} };
  const now = () => d.now();
  const id = p => `${p}-${globalThis.clinicId ? globalThis.clinicId(() => ++F.seq) : ++F.seq}`;
  const fail = m => { throw new Error(m); };
  const int = (v, label) => { const n = Number(v); if (!Number.isSafeInteger(n) || n < 0) fail(`«${label}» باید عدد صحیح نامنفی (ریال) باشد.`); return n; };
  const pos = (v, label) => { const n = int(v, label); if (!n) fail(`«${label}» باید بیشتر از صفر باشد.`); return n; };
  const day = (v, label) => { if (!/^\d{4}-\d{2}-\d{2}$/.test(String(v || ""))) fail(`«${label}» معتبر نیست.`); return v; };
  const persianYear = iso => Number(new Intl.DateTimeFormat("en-u-ca-persian-nu-latn", { year: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`)).replace(/\D/g, ""));

  // ── کدینگ: گروه ← کل ← معین؛ ماهیت درست (بدهی، حقوق صاحبان سهام، درآمد، فروش، برگشت از خرید = بستانکار).
  const groups = [["01", "دارایی‌های جاری", "debit", "balance"], ["02", "دارایی‌های ثابت", "debit", "balance"], ["03", "بدهی‌های غیرجاری", "credit", "balance"], ["04", "بدهی‌ها", "credit", "balance"], ["05", "حقوق صاحبان سهام", "credit", "balance"], ["06", "هزینه‌ها", "debit", "pl"], ["07", "درآمدها", "credit", "pl"], ["08", "خرید", "debit", "pl"], ["09", "فروش", "credit", "pl"], ["10", "حساب‌های انتظامی", "debit", "balance"], ["11", "برگشت از خرید", "credit", "pl"], ["12", "برگشت از فروش", "debit", "pl"], ["13", "قیمت تمام‌شده", "debit", "pl"], ["16", "امانی", "credit", "balance"], ["17", "ضایعات", "debit", "pl"], ["18", "اسناد انتظامی", "credit", "balance"]];
  const moeins = [
    ["020101", "دارایی ثابت"], ["010101", "صندوق‌ها"], ["010102", "تنخواه‌گردان‌ها"], ["010201", "بانک‌های ریالی"], ["010301", "اشخاص"], ["010302", "پزشکان"], ["010303", "بیماران"], ["010304", "آزمایشگاه"], ["010305", "تکنسین"], ["010306", "معرف"], ["010307", "بیمه"],
    ["010401", "اسناد دریافتنی نزد صندوق"], ["010402", "اسناد در جریان وصول نزد بانک"], ["010501", "موجودی کالا"], ["010701", "پیش‌پرداخت"],
    ["040101", "اسناد پرداختنی"], ["040102", "پیش‌دریافت (ودیعهٔ) بیماران"], ["040103", "مالیات بر ارزش افزودهٔ فروش"], ["040104", "حقوق و دستمزد پرداختنی"],
    ["070101", "درآمد خدمات پذیرش"], ["070102", "درآمد عمل جراحی"], ["070103", "سایر درآمدها"], ["070104", "تخفیفات دریافتی"],
    ["090101", "فروش کالا"], ["120101", "برگشت از فروش کالا"], ["130101", "قیمت تمام‌شدهٔ کالای فروش‌رفته"], ["170101", "ضایعات و کسری انبار"], ["070105", "اضافی انبار"],
    // از شیت «اطلاعات مالی و اقلام جراحی» و «هزینهٔ کلینیک»: مانده نزد صرافی، دلار و سکه، برداشت شرکا.
    ["010103", "سرمایه‌گذاری کوتاه‌مدت (ماندهٔ ریالی نزد صرافی)"], ["010202", "دارایی ارزی (دلار نزد صرافی)"], ["010110", "سکه و طلا"], ["010308", "وام یا مساعدهٔ کارکنان"],
    ["050101", "سرمایه"], ["050102", "برداشت شرکا"],
  ];
  const expenseNames = ["قبوض", "حمل و نقل", "مطالبات مشکوک‌الوصول", "ضایعات کالا", "کمیسیون واسطه", "کارمزد بانک", "گرد کردن مبلغ فاکتور", "عوارض شهرداری", "مالیات ارزش افزوده", "بابت کد اقتصادی", "مالیات", "حقوق و دستمزد", "متفرقه", "ملزومات مصرفی", "تخفیفات و تعدیل حساب", "کارمزد وصول چک", "کارمزد برگشت چک", "برگشت وجه از خدمت", "حق‌الزحمهٔ پزشک از خدمت پذیرش", "حق‌الزحمهٔ معرف از خدمت پذیرش", "حق‌الزحمهٔ دستیار از خدمت پذیرش", "کنسلی پذیرش", "پرکیس پذیرش", "شارژ ساختمان", "پذیرایی", "ایاب و ذهاب و پیک", "تعمیرات و نگهداری", "اینترنت و شبکه", "شارژ تلفن", "لوازم تحریر", "تبلیغ و چاپ و آگهی", "توسعه و تجهیز واحد پایین (جاری)", "توسعه و تجهیز واحد پایین (سرمایه‌ای)", "لباس", "اجاره", "مارکتینگ", "کالای بهداشتی و نظافتی", "کالای پزشکی کلینیک", "هزینهٔ تجهیزات عمل", "هزینهٔ اتاق عمل", "هزینهٔ بیمارستان", "تخفیف به بیمار", "سایر", "سفر و اقامت", "هزینهٔ پیامک", "هزینهٔ باشگاه مشتریان (امتیاز)", "کارمزد شرکت (فاکتور بیمارستانی)"];
  expenseNames.forEach((n, i) => moeins.push([`06${String(i + 1).padStart(4, "0")}`, n]));
  const accounts = moeins.map(([code, name]) => { const g = groups.find(g => g[0] === code.slice(0, 2)); return { code, name, group: g[1], nature: g[2], kind: g[3] }; });
  const acc = code => accounts.find(a => a.code === code) || fail(`حساب معین ${code} تعریف نشده است.`);
  const expenseCode = name => accounts.find(a => a.code.startsWith("06") && a.name === name)?.code || fail(`حساب هزینهٔ «${name}» نیست.`);
  const SALARY = expenseCode("حقوق و دستمزد");
  const selectableExpenses = () => accounts.filter(a => a.code.startsWith("06") && a.code !== SALARY);

  const fiscalYears = [{ id: "fy-1405", year: 1405, name: "سال مالی ۱۴۰۵", isDefault: true, closed: false, lastRefNo: 0 }, { id: "fy-1404", year: 1404, name: "سال مالی ۱۴۰۴", isDefault: false, closed: true, lastRefNo: 0 }];
  // مراکز ICOS مبنا؛ crm = مرکز هم‌ارز در سی‌آر‌ام.
  const costCenters = [["surgery", "جراحی", "اتاق عمل"], ["ampoule", "آمپول", "کلینیک"], ["beauty", "زیبایی", "زیبایی"], ["clinic", "کلینیک", "کلینیک"], ["partners", "شرکا", "آزمایشگاه و سونوگرافی و آندوسکوپی (شرکای کلیدی)"], ["marketing", "مارکتینگ", "کلینیک"], ["callcenter", "کال‌سنتر", "کلینیک"], ["finance", "مالی", "کلینیک"], ["management", "مدیریت", "کلینیک"], ["warehouse", "انبار", "کلینیک"]].map(([id, name, crm]) => ({ id, name, crm, active: true }));
  // صندوق و تنخواه مثل سی‌آر‌ام: صندوق ریالی، صندوق ارزی و سه تنخواه.
  const boxes = [{ id: "box-cash", kind: "cash", name: "صندوق ریالی پذیرش" }, { id: "box-fx", kind: "cash", name: "صندوق ارزی (معادل ریالی)" }, { id: "petty-clinic", kind: "petty", name: "تنخواه کلینیک", holder: "reception" }, { id: "petty-beauty", kind: "petty", name: "تنخواه زیبایی", holder: "beauty" }, { id: "petty-manage", kind: "petty", name: "تنخواه مدیریت", holder: "manager" }];
  // حساب‌های بانکی به همان شکلی که در شیت‌های مالی کار می‌کنند: حساب مطب، حساب کلینیک و حساب‌های واسط به نام افراد.
  // نام صاحب حساب، شمارهٔ حساب، کارت و شبا در کد نمی‌آید؛ مدیر در «تعاریف پایه ← صندوق و بانک» عنوان واقعی را می‌گذارد. فقط ۴ رقم آخر نگه داشته می‌شود.
  const holderKinds = { clinic: "حساب کلینیک", office: "حساب مطب", intermediary: "حساب واسط (به نام فرد)" };
  const banks = [["bank-a", "سامان – حساب مطب", "سامان", "office", true], ["bank-b", "سامان – حساب کلینیک", "سامان", "clinic", false], ["bank-c", "سامان – حساب واسط ۱", "سامان", "intermediary", false], ["bank-d", "سامان – حساب واسط ۲", "سامان", "intermediary", false], ["bank-e", "ایران‌زمین – حساب واسط ۳", "ایران‌زمین", "intermediary", false], ["bank-f", "ایران‌زمین – حساب واسط ۴", "ایران‌زمین", "intermediary", false], ["bank-g", "بلوبانک – حساب واسط ۵", "بلوبانک", "intermediary", false], ["bank-refah-beauty", "رفاه – حساب کارتخوان زیبایی", "رفاه", "clinic", false]]
    .map(([id, name, bank, holder, hasCheque]) => ({ id, name, bank, kind: "rial", holder, hasCheque, last4: "", active: true }));
  const posList = [{ id: "pos-1", name: "کارتخوان پذیرش · سامان مطب", bankId: "bank-a" }, { id: "pos-2", name: "کارتخوان زیبایی · رفاه", bankId: "bank-refah-beauty" }];
  function saveBank(data, bid) {
    const name = String(data.name || "").trim(), last4 = String(data.last4 || "").replace(/[۰-۹]/g, x => "۰۱۲۳۴۵۶۷۸۹".indexOf(x)).trim();
    if (name.length < 3) fail("عنوان حساب را بنویسید.");
    if (banks.some(b => b.name === name && b.id !== bid)) fail("این عنوان حساب تکراری است.");
    // شمارهٔ کامل حساب (درخواست مدیر ۱۴۰۵/۰۹/۱۱ برای جلوگیری از اشتباه حساب)؛ شبا و شمارهٔ کارت نگه داشته نمی‌شود.
    const accountNo = String(data.accountNo ?? "").replace(/[۰-۹]/g, x => "۰۱۲۳۴۵۶۷۸۹".indexOf(x)).replace(/\s+/g, "").trim();
    if (accountNo && (/^IR/i.test(accountNo) || !/^[\d.\-/]{6,30}$/.test(accountNo))) fail("شمارهٔ حساب فقط رقم (و خط تیره یا نقطه) است؛ شبا و شمارهٔ کارت ثبت نمی‌شود.");
    if (accountNo && /^\d{16}$/.test(accountNo)) fail("این شبیه شمارهٔ کارت است؛ شمارهٔ حساب را بنویسید.");
    const last4v = accountNo ? accountNo.replace(/\D/g, "").slice(-4) : last4;
    if (last4v && !/^\d{4}$/.test(last4v)) fail("چهار رقم آخر حساب معتبر نیست.");
    if (!holderKinds[data.holder]) fail("نوع حساب را انتخاب کنید.");
    const patch = { name, bank: String(data.bank || "").trim(), kind: data.kind === "fx" ? "fx" : "rial", holder: data.holder, hasCheque: data.hasCheque === true, last4: last4v, accountNo: accountNo || (bid ? banks.find(x => x.id === bid)?.accountNo || "" : ""), active: data.active !== false };
    if (bid) { const b = banks.find(x => x.id === bid) || fail("حساب پیدا نشد."); Object.assign(b, patch); return b; }
    const b = { id: id("bank"), ...patch }; banks.push(b); return b;
  }
  // صرافی‌ها: مانده ریالی، تبدیل دلار و خرید سکه (شیت «ورودی مانده ریالی / تبدیل دلار / سکهٔ صرافی‌ها»).
  const exchanges = [{ id: "ex-1", name: "صرافی الف" }, { id: "ex-2", name: "صرافی ب" }, { id: "ex-rz", name: "صرافی حیدر رضوی" }, { id: "ex-bt", name: "حساب صرافی مهدی باطنی" }];
  const partyTypes = { patient: ["بیمار", "010303"], doctor: ["پزشک", "010302"], assistant: ["دستیار", "010305"], technician: ["تکنسین", "010305"], colleague: ["پزشک همکار", "010302"], referrer: ["معرف", "010306"], personnel: ["پرسنل", "010301"], company: ["شرکت", "010301"], person: ["اشخاص", "010301"], insurance: ["بیمه", "010307"] };
  const parties = [["supplier-1", "company", "شرکت تجهیزات پزشکی نمونه"], ["hospital-1", "company", "بیمارستان طرف قرارداد"], ["lab-1", "company", "آزمایشگاه شریک نمونه"], ["doc-1", "doctor", "دکتر ایرانمنش"], ["doc-2", "doctor", "پزشک زیبایی"], ["doc-3", "doctor", "متخصص تغذیه"], ["doc-4", "doctor", "متخصص قلب"], ["asst-1", "assistant", "دستیار نمونه ۱"], ["ref-1", "referrer", "معرف نمونه"], ["ins-1", "insurance", "بیمهٔ تکمیلی نمونه"], ["pharma-1", "company", "پخش دارویی نمونه"], ["supplier-2", "company", "شرکت تجهیزات ب (فاکتور بیمارستانی)"], ["or-team", "personnel", "کادر اتاق عمل (جمعی)"]].map(([id, type, name]) => ({ id, type, name }));
  // بیمارستان‌های محل عمل طرف حساب‌اند؛ درصد کسر بیمارستان و کارمزد شرکت برای «صدور فاکتور شرکت‌ها».
  (d.surgeryLocations || []).forEach((loc, i) => parties.push({ id: `hosp-${i + 1}`, type: "company", name: `بیمارستان ${loc}`, hospital: loc, deductPercent: 10 }));
  for (const p of parties) if (["supplier-1", "supplier-2"].includes(p.id)) p.feePercent = 6;
  const party = pid => {
    let p = parties.find(x => x.id === pid);
    if (!p) { const person = d.people.find(x => x.id === pid); if (person) { p = { id: pid, type: "patient", name: person.name }; parties.push(p); } }
    return p || fail("طرف حساب معتبر نیست.");
  };
  function saveParty({ name, type }) {
    name = String(name || "").trim();
    // «بیمارستان» یک شرکت است که در فهرست بیمارستان‌های محل عمل هم می‌آید.
    const hospital = type === "hospital"; if (hospital) type = "company";
    if (name.length < 2 || name.length > 100 || !partyTypes[type] || type === "patient") fail("نام و نوع طرف حساب را کامل کنید.");
    const old = parties.find(p => norm(p.name) === norm(name));
    if (old?.hidden) { delete old.hidden; return old; }
    if (banks.some(b => norm(b.name) === norm(name)) || old) fail("این نام قبلاً در تعاریف ثبت شده است.");
    const p = { id: id("supplier"), name, type, supplier: true, ...(hospital ? { hospital: name.replace(/^بیمارستان\s*/, ""), deductPercent: 10 } : {}) }; parties.push(p); return p;
  }
  // حذف از فهرست = پنهان‌کردن؛ سندهای قبلی و مانده‌ها به همین شناسه وصل‌اند و دست نمی‌خورند.
  function setPartyActive(pid, active) {
    const p = parties.find(x => x.id === pid) || fail("طرف حساب معتبر نیست.");
    if (active) { delete p.hidden; return p; }
    if (p.type === "patient") fail("بیمار از فهرست طرف حساب حذف نمی‌شود.");
    if (["or-team", "crm-walkin"].includes(pid)) fail("این طرف حساب را خود برنامه استفاده می‌کند و حذف نمی‌شود.");
    const bal = journal().filter(j => j.tafsili === `party:${pid}`).reduce((n, j) => n + j.debit - j.credit, 0);
    if (bal) fail(`«${p.name}» ماندهٔ ${Math.abs(bal).toLocaleString("fa-IR")} ریال دارد؛ اول تسویه کنید.`);
    p.hidden = true; return p;
  }
  // اصلاح طرف حساب (مدیر، ۱۴۰۵/۰۹/۲۹): نام همیشه اصلاح می‌شود؛ نوع فقط وقتی هنوز سندی به این طرف حساب نخورده است.
  function updateParty(pid, { name, type } = {}) {
    const p = parties.find(x => x.id === pid) || fail("طرف حساب معتبر نیست.");
    if (p.type === "patient") fail("نام بیمار از پرونده و پذیرش اصلاح می‌شود.");
    name = String(name ?? p.name).trim();
    if (name.length < 2 || name.length > 100) fail("نام طرف حساب را کامل کنید.");
    if (parties.some(x => x !== p && norm(x.name) === norm(name)) || banks.some(b => norm(b.name) === norm(name))) fail("این نام قبلاً در تعاریف ثبت شده است.");
    if (type === "hospital") type = "company";
    if (type && type !== p.type) {
      if (!partyTypes[type] || type === "patient") fail("نوع طرف حساب معتبر نیست.");
      if (journal().some(j => j.tafsili === `party:${pid}`)) fail("این طرف حساب سند دارد؛ فقط نامش اصلاح می‌شود، نوع آن نه.");
      p.type = type;
    }
    p.name = name; return p;
  }
  const partyAccount = pid => ({ moein: partyTypes[party(pid).type][1], tafsili: `party:${pid}` });
  const tafsiliName = t => { if (!t) return ""; const [k, v] = t.split(":"); return k === "party" ? (parties.find(p => p.id === v)?.name || d.people.find(p => p.id === v)?.name || v) : k === "box" ? boxes.find(b => b.id === v)?.name : k === "bank" ? banks.find(b => b.id === v)?.name : k === "exchange" ? exchanges.find(x => x.id === v)?.name : k === "section" ? (typeof sections !== "undefined" ? sections.find(x => x.id === v)?.name : v) : k === "product" ? products.find(p => p.id === v)?.name : k === "asset" ? F.fixedAssets.find(x=>x.id===v)?.name || v : k === "wh" ? warehouses.find(w => w.id === v)?.name : v; };

  // ── سند و دفتر روزنامه ─────────────────────────────────────────
  function post({ date, desc, source, costCenter = "", lines, type = "final" }) {
    day(date, "تاریخ سند");
    const fy = fiscalYears.find(y => y.year === persianYear(date)) || fail("سال مالی این تاریخ تعریف نشده است.");
    if (fy.closed) fail("سال مالی این تاریخ بسته است؛ سند ثبت نمی‌شود.");
    const clean = lines.filter(l => (l.debit || 0) || (l.credit || 0)).map(l => { acc(l.moein); const debit = int(l.debit || 0, "بدهکار"), credit = int(l.credit || 0, "بستانکار"); if (debit && credit) fail("هر ردیف سند فقط بدهکار یا بستانکار دارد."); return { moein: l.moein, tafsili: l.tafsili || "", desc: l.desc || "", debit, credit }; });
    if (clean.length < 2) fail("سند دست‌کم دو ردیف دارد.");
    const dr = clean.reduce((s, l) => s + l.debit, 0), cr = clean.reduce((s, l) => s + l.credit, 0);
    if (dr !== cr) fail(`سند تراز نیست: بدهکار ${dr} و بستانکار ${cr}.`);
    if (costCenter && !costCenters.some(c => c.id === costCenter)) fail("مرکز هزینه معتبر نیست.");
    const v = { id: id("v"), fixedNo: F.vouchers.length + 1, refNo: ++fy.lastRefNo, fiscalYear: fy.id, date, type, costCenter, desc, source: source || { kind: "manual", id: "" }, lines: clean, total: dr, createdBy: F.user || "", at: now(), status: "active" };
    F.vouchers.push(v); return v;
  }
  function voidVoucher(vid, reason, date = today()) {
    const v = F.vouchers.find(x => x.id === vid) || fail("سند پیدا نشد.");
    if (v.status !== "active") fail("این سند قبلاً ابطال شده است.");
    if (!String(reason || "").trim()) fail("علت ابطال را بنویسید.");
    const r = post({ date, desc: `ابطال سند ${v.fixedNo}: ${reason}`, source: { kind: "void", id: v.id }, costCenter: v.costCenter, lines: v.lines.map(l => ({ ...l, debit: l.credit, credit: l.debit })) });
    v.status = "void"; v.voidedBy = r.id; return r;
  }
  // سند دستی (درخواست مالی ۱۴۰۵/۰۹/۲۱): هر حساب ریزدار باید تفصیلی مشخص داشته باشد؛ موجودی کالا و چک فقط از سند انبار و دفتر چک.
  const TAFSILI_RULE = { "010101": "box", "010102": "box", "010201": "bank", "010103": "exchange", "010303": "patient", "010301": "party", "010302": "party", "010305": "party", "010306": "party", "010307": "party", "010308": "party", "040104": "party", "040102": "patient" };
  function checkManualLine(l, i) {
    const n = `ردیف ${i + 1}`;
    if (l.moein === "010501") fail(`${n}: موجودی کالا با سند دستی تغییر نمی‌کند؛ از فاکتور، حواله یا انبارگردانی ثبت کنید تا گردش انبار هم بماند.`);
    if (["010401", "010402", "040101"].includes(l.moein)) fail(`${n}: چک را از صفحهٔ «چک‌ها» ثبت کنید تا شماره، سررسید و وضعیتش بماند.`);
    const kind = TAFSILI_RULE[l.moein], [k, v] = String(l.tafsili || "").split(":"); if (!kind) return;
    const ok = kind === "box" ? k === "box" && boxes.some(b => b.id === v && (b.kind === "petty") === (l.moein === "010102")) : kind === "bank" ? k === "bank" && banks.some(b => b.id === v) : kind === "exchange" ? k === "exchange" && exchanges.some(e => e.id === v)
      : kind === "patient" ? k === "party" && d.people.some(p => p.id === v) : k === "party" && parties.some(p => p.id === v && p.type !== "patient");
    if (!ok) fail(`${n}: برای «${acc(l.moein).name}» ${({ box: "صندوق یا تنخواه", bank: "حساب بانکی", exchange: "صرافی", patient: "بیمار", party: "طرف حساب" })[kind]} را مشخص کنید.`);
  }
  const manualVoucher = data => { (data.lines || []).filter(l => (l.debit || 0) || (l.credit || 0)).forEach(checkManualLine); return post({ ...data, source: { kind: "manual", id: "" }, type: data.type === "temp" ? "temp" : "final" }); };
  function balance(moein, tafsili) { let n = 0; for (const v of F.vouchers) for (const l of v.lines) if (l.moein === moein && (tafsili === undefined || l.tafsili === tafsili)) n += l.debit - l.credit; return acc(moein).nature === "debit" || n === 0 ? n : -n; }
  const journal = () => F.vouchers.flatMap(v => v.lines.map((l, i) => ({ voucher: v, line: i + 1, ...l })));

  // ── روش‌های پرداخت: هر ردیف یک حساب (صندوق، تنخواه، بانک، کارتخوان، چک، اعتباری، تهاتر، ودیعه) ──
  const methods = { cash: "نقدی", pos: "کارتخوان", card: "کارت‌به‌کارت", bank: "فیش بانکی", online: "دریافت اینترنتی", cheque: "چک", credit: "اعتباری (مانده نزد طرف حساب)", existingCheque: "خرج چک دریافتی", party: "تهاتر با طرف حساب", deposit: "ودیعه", wallet: "کیف پول باشگاه" };
  function paymentLine(p, direction, ctx) {
    const amount = pos(p.amount, `مبلغ ${methods[p.method] || "ردیف"}`);
    if (p.method === "cash") { const b = boxes.find(x => x.id === p.boxId) || fail("صندوق یا تنخواه را انتخاب کنید."); return { moein: b.kind === "petty" ? "010102" : "010101", tafsili: `box:${b.id}`, amount, petty: b.kind === "petty" }; }
    if (p.method === "pos") { const t = posList.find(x => x.id === p.posId) || fail("کارتخوان را انتخاب کنید."); return { moein: "010201", tafsili: `bank:${t.bankId}`, amount }; }
    if (["card", "bank", "online"].includes(p.method)) { const b = banks.find(x => x.id === p.bankId) || fail("حساب بانکی را انتخاب کنید."); if (p.method !== "online" && !String(p.ref || "").trim()) fail(`شمارهٔ پیگیری ${methods[p.method]} را بنویسید.`); return { moein: "010201", tafsili: `bank:${b.id}`, amount }; }
    if (p.method === "existingCheque") {
      const c = F.cheques.find(x => x.id === p.chequeId);
      if (direction !== "out" || !c || c.direction !== "in" || c.status !== "received") fail("چک دریافتی آزاد را انتخاب کنید.");
      if (c.amount !== amount || balance("010401", `cheque:${c.id}`) !== amount) fail("مبلغ تسویه باید برابر مبلغ چک ثبت‌شده در صندوق باشد.");
      c.history.push({ from: c.status, to: "spent", at: now(), note: "تسویهٔ فاکتور" }); c.status = "spent"; c.spentTo = ctx.partyId;
      ctx.cheques?.push(c.id);
      return { moein: "010401", tafsili: `cheque:${c.id}`, amount };
    }
    if (p.method === "cheque") {
      if (direction === "in") { const c = registerCheque({ direction: "in", no: p.chequeNo, sayadi: p.sayadi, bank: p.chequeBank, amount, dueDate: p.dueDate, partyId: ctx.partyId, payTo: "کلینیک", origin: "receipt" }); ctx.cheques?.push(c.id); return { moein: "010401", tafsili: `cheque:${c.id}`, amount }; }
      const c = issueCheque({ bankId: p.bankId, no: p.chequeNo, amount, dueDate: p.dueDate, partyId: ctx.partyId }); ctx.cheques?.push(c.id); return { moein: "040101", tafsili: `cheque:${c.id}`, amount };
    }
    if (p.method === "credit" || p.method === "party") { const a = partyAccount(p.partyId || fail("طرف حساب را انتخاب کنید.")); return { ...a, amount }; }
    // کیف پول باشگاه: فقط در خدمات زیبایی و تا سقف کلاس هر خدمت؛ قاعده را باشگاه (47-club) بررسی می‌کند.
    if (p.method === "wallet") { if (!F.walletHook) fail("باشگاه مشتریان فعال نیست."); if (direction !== "in") fail("کیف پول فقط برای دریافت از بیمار است."); F.walletHook.check(ctx.partyId, amount, ctx); return { moein: expenseCode("هزینهٔ باشگاه مشتریان (امتیاز)"), amount, wallet: true }; }
    if (p.method === "deposit") { const dep = F.deposits.find(x => x.id === p.depositId) || fail("ودیعه را انتخاب کنید."); if (depositFree(dep) < amount) fail("ودیعهٔ آزاد کافی نیست."); return { moein: "040102", tafsili: `party:${dep.patientId}`, amount, deposit: dep }; }
    fail("روش پرداخت معتبر نیست.");
  }
  const sumRows = rows => rows.reduce((s, p) => s + Number(p.amount || 0), 0);

  // دریافت/پرداخت (FN-02)
  function saveReceipt({ direction, date, partyId, payments, desc = "", amount, installmentId = "", ref = "" }) {
    if (!["in", "out"].includes(direction)) fail("نوع (دریافت/پرداخت) را انتخاب کنید.");
    if (!payments?.length) fail("دست‌کم یک روش پرداخت لازم است.");
    if (amount !== undefined && amount !== "" && Number(amount) !== sumRows(payments)) fail("جمع ردیف‌های پرداخت با مبلغ سند برابر نیست.");
    const target = partyAccount(partyId), ctx = { partyId, cheques: [] };
    const rows = payments.map(p => paymentLine(p, direction, ctx));
    const total = rows.reduce((s, r) => s + r.amount, 0);
    let inst; if (installmentId) { inst = F.installments.find(x => x.id === installmentId) || fail("قسط پیدا نشد."); if (inst.partyId !== partyId) fail("قسط مال همین طرف حساب نیست."); if (total > inst.amount - inst.paid) fail("مبلغ بیشتر از ماندهٔ قسط است."); }
    const lines = direction === "in" ? [...rows.map(r => ({ moein: r.moein, tafsili: r.tafsili, debit: r.amount })), { ...target, credit: total }] : [{ ...target, debit: total }, ...rows.map(r => ({ moein: r.moein, tafsili: r.tafsili, credit: r.amount }))];
    const rec = { id: id("rcp"), direction, date, partyId, payments, total, desc, installmentId, cheques: ctx.cheques, ref: String(ref || "").trim().slice(0, 40), at: now() };
    rec.voucherId = post({ date, desc: `${direction === "in" ? "دریافت از" : "پرداخت به"} ${party(partyId).name}${desc ? ` · ${desc}` : ""}`, source: { kind: "receipt", id: rec.id }, lines }).id;
    if (inst) { inst.paid += total; inst.status = inst.paid >= inst.amount ? "paid" : "partial"; }
    for (const r of rows) if (r.deposit) r.deposit.used += r.amount;
    F.receipts.push(rec); return rec;
  }
  // هزینه/درآمد (FN-03، FN-15: هزینهٔ تنخواه تا تأیید حسابدار موقت)
  function saveCost({ kind, date, costCenter, moein, tafsili = "", payments, desc = "", ref = "" }) {
    if (!["cost", "income"].includes(kind)) fail("نوع (هزینه/درآمد) را انتخاب کنید.");
    if (!costCenter) fail("مرکز هزینه را انتخاب کنید.");
    if (!moein) fail(`حساب ${kind === "cost" ? "هزینه" : "درآمد"} را انتخاب کنید.`);
    if (moein === SALARY) fail("حقوق و دستمزد فردی در پرتال ثبت نمی‌شود.");
    if (!acc(moein).code.startsWith(kind === "cost" ? "06" : "07")) fail("حساب انتخاب‌شده با نوع هزینه/درآمد نمی‌خواند.");
    if (!payments?.length) fail("روش پرداخت را مشخص کنید.");
    const rows = payments.map(p => paymentLine(p, kind === "cost" ? "out" : "in", { cheques: [] })), total = rows.reduce((s, r) => s + r.amount, 0), petty = rows.some(r => r.petty);
    const lines = kind === "cost" ? [{ moein, tafsili, debit: total }, ...rows.map(r => ({ moein: r.moein, tafsili: r.tafsili, credit: r.amount }))] : [...rows.map(r => ({ moein: r.moein, tafsili: r.tafsili, debit: r.amount })), { moein, tafsili, credit: total }];
    const rec = { id: id("cost"), kind, date, costCenter, moein, tafsili, payments, total, desc, petty, ref: String(ref || "").trim().slice(0, 40), by: F.user || "", approval: petty ? { status: "pending" } : null, at: now() };
    rec.voucherId = post({ date, desc: `${acc(moein).name}${desc ? ` · ${desc}` : ""}`, source: { kind: "cost", id: rec.id }, costCenter, lines, type: petty ? "temp" : "final" }).id;
    F.costs.push(rec); return rec;
  }
  function reviewPetty(costId, approve, note = "") {
    const c = F.costs.find(x => x.id === costId) || fail("ثبت تنخواه پیدا نشد.");
    if (!c.petty || c.approval.status !== "pending") fail("این ثبت منتظر تأیید نیست.");
    if (!approve && !String(note).trim()) fail("برای برگشت، توضیح لازم است.");
    // تفکیک وظایف (کنترل C06): ثبت‌کنندهٔ تنخواه آن را تأیید نمی‌کند.
    if (approve && F.user && c.by && F.user === c.by) fail("تأییدکنندهٔ تنخواه نباید همان ثبت‌کننده باشد.");
    const v = F.vouchers.find(x => x.id === c.voucherId);
    if (approve) { v.type = "final"; c.approval = { status: "approved", at: now(), by: F.user || "" }; }
    else { voidVoucher(v.id, `برگشت حسابدار: ${note}`); c.approval = { status: "returned", note, at: now(), by: F.user || "" }; }
    return c;
  }
  // انتقال وجه (FN-04)
  function saveTransfer({ date, from, to, amount, tracking = "", desc = "" }) {
    if (!from || !to) fail("مبدأ و مقصد را انتخاب کنید."); if (from === to) fail("مبدأ و مقصد انتقال یکسان است.");
    const acct = key => { const [k, v] = key.split(":"); if (k === "box") { const b = boxes.find(x => x.id === v) || fail("صندوق معتبر نیست."); return { moein: b.kind === "petty" ? "010102" : "010101", tafsili: key }; } if (k === "bank") { banks.find(x => x.id === v) || fail("بانک معتبر نیست."); return { moein: "010201", tafsili: key }; } fail("مبدأ/مقصد معتبر نیست."); };
    const a = pos(amount, "مبلغ"), t = { id: id("trf"), date, from, to, amount: a, tracking, desc, at: now() };
    t.voucherId = post({ date, desc: `انتقال از ${tafsiliName(from)} به ${tafsiliName(to)}`, source: { kind: "transfer", id: t.id }, lines: [{ ...acct(to), debit: a }, { ...acct(from), credit: a }] }).id;
    F.transfers.push(t); return t;
  }
  // ابطال و جایگزین (تصمیم مدیر ۱۴۰۵/۰۹/۲۴): دریافت، پرداخت، هزینه و انتقال حذف نمی‌شوند؛ سند معکوس می‌خورد و اثر جانبی (چک، ودیعه، قسط) برمی‌گردد.
  const RECORDS = { receipt: () => F.receipts, cost: () => F.costs, transfer: () => F.transfers };
  function voidRecord(kind, rid, reason, date = today()) {
    const rec = RECORDS[kind]?.().find(x => x.id === rid) || fail("ثبت پیدا نشد.");
    const v = F.vouchers.find(x => x.id === rec.voucherId) || fail("این ثبت از فایل یا سی‌آر‌ام آمده و سند پنل ندارد؛ در پنل ابطال نمی‌شود.");
    if (rec.status === "void" || v.status !== "active") fail("این ثبت قبلاً ابطال شده است.");
    if (!String(reason || "").trim()) fail("علت ابطال را بنویسید.");
    const pays = rec.payments || [];
    if (pays.some(p => p.method === "wallet")) fail("ثبت دارای کیف پول باشگاه از اینجا ابطال نمی‌شود.");
    for (const cid of new Set(v.lines.map(l => String(l.tafsili || "")).filter(t => t.startsWith("cheque:")).map(t => t.slice(7)))) {
      const c = F.cheques.find(x => x.id === cid) || fail("چک این ثبت پیدا نشد."), spent = pays.some(p => p.method === "existingCheque" && p.chequeId === cid);
      const [need, to] = spent ? ["spent", "received"] : c.direction === "in" ? ["received", "void"] : ["issued", "blank"];
      if (c.status !== need) fail(`چک ${c.no} در وضعیت «${chequeStatus[c.status]}» است؛ اول همان را برگردانید.`);
      c.history.push({ from: c.status, to, at: now(), note: `ابطال سند ${v.fixedNo}` }); c.status = to;
      if (spent) delete c.spentTo;
      if (to === "blank") { c.amount = 0; delete c.dueDate; delete c.partyId; }
    }
    for (const p of pays) if (p.method === "deposit") { const dep = F.deposits.find(x => x.id === p.depositId); if (dep) dep.used -= Number(p.amount); }
    if (rec.installmentId) { const i = F.installments.find(x => x.id === rec.installmentId); if (i) { i.paid -= rec.total; i.status = i.paid > 0 ? "partial" : "open"; } }
    const reversal = voidVoucher(v.id, String(reason).trim(), date);
    if (rec.petty) rec.approval = { status: "returned", note: String(reason).trim(), at: now(), by: F.user || "" };
    Object.assign(rec, { status: "void", voidReason: String(reason).trim(), voidedAt: now(), voidedBy: F.user || "", reversalId: reversal.id });
    return rec;
  }
  function replaceRecord(kind, rid, reason, data) {
    const old = voidRecord(kind, rid, reason);
    const rec = { receipt: saveReceipt, cost: saveCost, transfer: saveTransfer }[kind]({ ...data, ...(old.installmentId ? { installmentId: old.installmentId } : {}) });
    rec.replaces = old.id; old.replacedBy = rec.id; return rec;
  }
  // ابطال از فهرست اسناد: سند دریافت، هزینه یا انتقال همراه خود ثبت باطل می‌شود تا چک، ودیعه و قسط جا نماند.
  function voidAny(vid, reason) {
    const v = F.vouchers.find(x => x.id === vid) || fail("سند پیدا نشد."), k = v.source?.kind;
    const rec = RECORDS[k]?.().find(x => x.id === v.source.id && x.voucherId === vid);
    if (rec) voidRecord(k, rec.id, reason); else voidVoucher(vid, reason);
    return v;
  }

  // ── چک: دسته‌چک، ثبت، ماشین وضعیت (FN-05) ─────────────────────
  const chequeStatus = { blank: "خام", received: "دریافت‌شده (نزد صندوق)", collecting: "در جریان وصول", cleared: "وصول‌شده", bounced: "برگشتی", returned: "عودت‌شده", spent: "خرج‌شده", issued: "پرداختی", void: "باطل" };
  const transitions = { in: { received: ["collecting", "cleared", "bounced", "returned", "spent"], collecting: ["cleared", "bounced"] }, out: { issued: ["cleared", "bounced", "returned"], blank: ["void"] } };
  function addChequebook({ bankId, startNo, endNo }) {
    const b = banks.find(x => x.id === bankId) || fail("بانک را انتخاب کنید."); if (!b.hasCheque) fail("این حساب دسته‌چک ندارد.");
    const s = int(startNo, "شمارهٔ شروع"), e = int(endNo, "شمارهٔ پایان"); if (e < s || e - s > 200) fail("بازهٔ برگه‌ها معتبر نیست.");
    if (F.cheques.some(c => c.direction === "out" && c.bankId === bankId && +c.no >= s && +c.no <= e)) fail("برگه‌های این بازه قبلاً تعریف شده‌اند.");
    const book = { id: id("book"), bankId, startNo: s, endNo: e }; F.chequebooks.push(book);
    for (let n = s; n <= e; n++) F.cheques.push({ id: id("chq"), direction: "out", bankId, bank: b.name, no: String(n), amount: 0, status: "blank", bookId: book.id, history: [] });
    return book;
  }
  function registerCheque({ direction, no, sayadi = "", bank, amount, dueDate, partyId, payTo = "", origin = "" }) {
    if (!String(no || "").trim() || !String(bank || "").trim()) fail("شماره و بانک چک لازم است."); day(dueDate, "سررسید چک");
    if (F.cheques.some(c => c.status !== "void" && c.direction === direction && c.bank === bank && c.no === String(no).trim())) fail("این شمارهٔ چک در همین بانک قبلاً ثبت شده است.");
    const c = { id: id("chq"), direction, no: String(no).trim(), sayadi, bank, amount: pos(amount, "مبلغ چک"), dueDate, partyId, payTo, origin, status: "received", history: [{ to: "received", at: now() }] };
    F.cheques.push(c); return c;
  }
  function issueCheque({ bankId, no, amount, dueDate, partyId }) {
    const c = F.cheques.find(x => x.direction === "out" && x.bankId === bankId && x.no === String(no || "").trim()) || fail("برگ چک در دسته‌چک این بانک نیست.");
    if (c.status !== "blank") fail("این برگ چک قبلاً صادر یا باطل شده است.");
    Object.assign(c, { amount: pos(amount, "مبلغ چک"), dueDate: day(dueDate, "سررسید چک"), partyId, status: "issued" }); c.history.push({ from: "blank", to: "issued", at: now() }); return c;
  }
  function chequeAction(cid, to, { date = today(), bankId = "", partyId = "", fee = 0, note = "" } = {}) {
    const c = F.cheques.find(x => x.id === cid) || fail("چک پیدا نشد.");
    if (!(transitions[c.direction][c.status] || []).includes(to)) fail(`تغییر «${chequeStatus[c.status]}» به «${chequeStatus[to]}» مجاز نیست.`);
    const amt = c.amount, holder = { in: { received: "010401", collecting: "010402" } }.in[c.status], lines = [];
    const bank = () => ({ moein: "010201", tafsili: `bank:${(banks.find(b => b.id === bankId) || fail("بانک را انتخاب کنید.")).id}` });
    if (c.direction === "in") {
      if (to === "collecting") { bank(); lines.push({ moein: "010402", tafsili: `cheque:${c.id}`, debit: amt }, { moein: "010401", tafsili: `cheque:${c.id}`, credit: amt }); c.bankId = bankId; }
      if (to === "cleared") lines.push({ ...(c.status === "collecting" && !bankId ? { moein: "010201", tafsili: `bank:${c.bankId}` } : bank()), debit: amt }, { moein: holder, tafsili: `cheque:${c.id}`, credit: amt });
      if (["bounced", "returned"].includes(to)) lines.push({ ...partyAccount(c.partyId), debit: amt }, { moein: holder, tafsili: `cheque:${c.id}`, credit: amt });
      if (to === "spent") { if (!partyId) fail("طرف حسابی که چک به او خرج می‌شود را انتخاب کنید."); lines.push({ ...partyAccount(partyId), debit: amt }, { moein: holder, tafsili: `cheque:${c.id}`, credit: amt }); c.spentTo = partyId; }
    } else {
      if (to === "cleared") lines.push({ moein: "040101", tafsili: `cheque:${c.id}`, debit: amt }, { moein: "010201", tafsili: `bank:${c.bankId}`, credit: amt });
      if (["bounced", "returned"].includes(to)) lines.push({ moein: "040101", tafsili: `cheque:${c.id}`, debit: amt }, { ...partyAccount(c.partyId), credit: amt });
    }
    let v = null; if (lines.length) v = post({ date, desc: `چک ${c.no}: ${chequeStatus[c.status]} به ${chequeStatus[to]}${note ? ` · ${note}` : ""}`, source: { kind: "cheque", id: c.id }, lines });
    if (to === "bounced" && Number(fee) > 0) post({ date, desc: `کارمزد برگشت چک ${c.no}`, source: { kind: "cheque-fee", id: c.id }, lines: [{ moein: expenseCode("کارمزد برگشت چک"), debit: pos(fee, "کارمزد") }, { moein: "010201", tafsili: `bank:${c.bankId || "bank-a"}`, credit: Number(fee) }] });
    c.history.push({ from: c.status, to, at: now(), voucherId: v?.id, note }); c.status = to; return c;
  }
  // چک باز: سررسیدگذشته (معوق) جدا از امروز و آینده؛ معوق در هشدار «چند روز آینده» و جریان نقد آینده شمرده نمی‌شود.
  const openCheque = c => ["received", "collecting", "issued"].includes(c.status) && c.dueDate;
  const dueCheques = (days = F.settings.chequeAlertDays) => F.cheques.filter(c => openCheque(c) && c.dueDate >= today() && c.dueDate <= addDaysIso(today(), days));
  const overdueCheques = () => F.cheques.filter(c => openCheque(c) && c.dueDate < today());
  const addDaysIso = (iso, n) => new Date(new Date(`${iso}T12:00:00Z`).getTime() + n * 86400000).toISOString().slice(0, 10);

  // ── ودیعه (FN-06) و اقساط ─────────────────────────────────────
  const depositFree = dep => dep.amount - dep.used - dep.refunds.filter(r => r.status !== "rejected").reduce((s, r) => s + r.amount, 0);
  function saveDeposit({ date, patientId, payments, desc = "" }) {
    party(patientId); if (!payments?.length) fail("روش دریافت ودیعه را مشخص کنید.");
    const ctx = { partyId: patientId, cheques: [] }, rows = payments.map(p => paymentLine(p, "in", ctx)), total = rows.reduce((s, r) => s + r.amount, 0);
    const dep = { id: id("dep"), date, patientId, payments, amount: total, used: 0, refunds: [], desc, at: now() };
    dep.voucherId = post({ date, desc: `ودیعهٔ ${party(patientId).name}${desc ? ` · ${desc}` : ""}`, source: { kind: "deposit", id: dep.id }, lines: [...rows.map(r => ({ moein: r.moein, tafsili: r.tafsili, debit: r.amount })), { moein: "040102", tafsili: `party:${patientId}`, credit: total }] }).id;
    F.deposits.push(dep); return dep;
  }
  function requestRefund(depId, amount, note = "") { const dep = F.deposits.find(x => x.id === depId) || fail("ودیعه پیدا نشد."); const a = pos(amount, "مبلغ عودت"); if (a > depositFree(dep)) fail("عودت بیشتر از ودیعهٔ آزاد است."); const r = { id: id("rfd"), amount: a, note, status: "pending", requestedAt: now() }; dep.refunds.push(r); return r; }
  function decideRefund(depId, refundId, approve, payment, date = today()) {
    const dep = F.deposits.find(x => x.id === depId), r = dep?.refunds.find(x => x.id === refundId) || fail("درخواست عودت پیدا نشد."); if (r.status !== "pending") fail("این درخواست تعیین وضعیت شده است.");
    if (!approve) { r.status = "rejected"; return r; }
    const row = paymentLine({ ...payment, amount: r.amount }, "out", { partyId: dep.patientId, cheques: [] });
    r.voucherId = post({ date, desc: `عودت ودیعهٔ ${party(dep.patientId).name}`, source: { kind: "deposit-refund", id: r.id }, lines: [{ moein: "040102", tafsili: `party:${dep.patientId}`, debit: r.amount }, { moein: row.moein, tafsili: row.tafsili, credit: r.amount }] }).id;
    r.status = "paid"; r.paidAt = now(); return r;
  }
  // پیش از هر ثبت بررسی می‌شود تا رکورد نیمه‌کاره نماند.
  function checkInstallments(rows, cap) { if (!rows.length) return; const total = rows.reduce((t, r, i) => { day(r.dueDate, `تاریخ قسط ${i + 1}`); return t + pos(r.amount, `مبلغ قسط ${i + 1}`); }, 0); if (total !== cap) fail(`جمع اقساط (${total}) باید برابر ماندهٔ بدهی (${cap}) باشد.`); }
  function saveInstallments({ partyId, source = { kind: "manual", id: "" }, rows, cap }) {
    party(partyId); if (!rows?.length) fail("دست‌کم یک قسط لازم است.");
    const list = rows.map((r, i) => ({ dueDate: day(r.dueDate, `تاریخ قسط ${i + 1}`), amount: pos(r.amount, `مبلغ قسط ${i + 1}`) })), total = list.reduce((s, r) => s + r.amount, 0);
    if (cap !== undefined && total !== cap) fail(`جمع اقساط (${total}) باید برابر ماندهٔ بدهی (${cap}) باشد.`);
    return list.map(r => { const x = { id: id("ins"), partyId, source, ...r, paid: 0, status: "open" }; F.installments.push(x); return x; });
  }

  // ── تعاریف پذیرش: بخش، خدمت (تعرفه به ریال)، پزشک و سهم، معرف، بیمه، جشنواره ─────
  // بخش‌ها و خدمت‌های پذیرش طبق تعرفهٔ کلینیک (۱۴۰۵/۰۹/۲۱؛ تومان×۱۰ = ریال). «قلب» و «زیبایی» بخش‌های جدای حسابداری‌اند.
  const sections = [["s-surgery", "۱۰۱", "جراحی قبل از عمل", "surgery"], ["s-therapy", "۱۰۷", "درمانی", "clinic"], ["s-ampoule", "۱۰۶", "تزریق آمپول", "ampoule"], ["s-nutrition", "۱۰۲", "تغذیه", "clinic"], ["s-surgery-post", "۱۰۸", "جراحی بعد از عمل", "surgery"], ["s-products", "۱۰۵", "محصولات", "clinic"], ["s-heart", "۱۰۳", "قلب", "partners"], ["s-beauty", "۱۰۴", "زیبایی", "beauty"]].map(([id, code, name, costCenter]) => ({ id, code, name, costCenter }));
  const T = toman => toman * 10, fa = x => String(x).replace(/\d/g, d => "۰۱۲۳۴۵۶۷۸۹"[d]);
  // اسپارتینا: یک کالا با واحد میلی‌گرم؛ هر خدمت به اندازهٔ دوز خودش از انبار کم می‌کند.
  const spartina = [[2.5, 2_950_000], [3.75, 3_950_000], [5, 4_950_000], [6.25, 5_950_000], [7.5, 6_950_000], [8.75, 7_950_000], [10, 8_950_000], [11.25, 9_950_000], [12.5, 10_950_000], [13.75, 11_950_000], [15, 12_950_000]]
    .map(([mg, toman]) => [`sv-spartina-${String(mg).replace(".", "")}`, "s-ampoule", `اسپارتینا ${fa(mg)} میلی‌گرم`, T(toman), "doc-3", "", "p-spartina-cc", mg]);
  const groupVisits = [["2w", "۲ هفته"], ["6w", "۱.۵ ماهه"], ["3m", "۳ ماهه"], ["12m", "۹ ماهه یا ۱ ساله"]].flatMap(([k, t]) => [[`sv-group-${k}-in`, "s-surgery-post", `ویزیت گروهی ${t} حضوری`, 0, "doc-1"], [`sv-group-${k}-online`, "s-surgery-post", `ویزیت گروهی ${t} آنلاین`, 0, "doc-1"]]);
  const services = [
    ["sv-visit", "s-surgery", "ویزیت جراحی", T(800_000), "doc-1"], ["sv-visit-body", "s-surgery", "ویزیت + بادی", T(1_500_000), "doc-1"], ["sv-body", "s-surgery", "بادی آنالیز", T(700_000), "doc-1"], ["sv-nut-pre", "s-surgery", "تغذیه", T(800_000), "doc-3"],
    ["sv-therapy", "s-therapy", "ویزیت درمانی", T(800_000), "doc-1"], ["sv-hernia", "s-therapy", "ویزیت فتق", T(800_000), "doc-1"], ["sv-gallbladder", "s-therapy", "ویزیت کیسه صفرا", T(800_000), "doc-1"],
    ...spartina,
    ["sv-nut-body", "s-nutrition", "ویزیت + بادی", T(1_500_000), "doc-3"], ["sv-nut", "s-nutrition", "ویزیت تغذیه", T(800_000), "doc-3"], ["sv-nut-online", "s-nutrition", "ویزیت آنلاین تغذیه", T(800_000), "doc-3"], ["sv-amp-online", "s-nutrition", "ویزیت آنلاین آمپول", T(1_500_000), "doc-3"], ["sv-pack-basic", "s-nutrition", "پکیج پایه", T(2_500_000), "doc-3"], ["sv-pack-vip", "s-nutrition", "پکیج VIP", T(6_500_000), "doc-3"],
    ["sv-post-2w", "s-surgery-post", "ویزیت ۲ هفته اختصاصی", T(800_000), "doc-1"], ["sv-post-6w", "s-surgery-post", "ویزیت ۱.۵ ماهه اختصاصی", T(800_000), "doc-1"], ["sv-post-3m", "s-surgery-post", "ویزیت ۳ ماهه اختصاصی", T(1_800_000), "doc-1"], ["sv-post-6m", "s-surgery-post", "ویزیت ۶ ماهه اختصاصی", T(800_000), "doc-1"], ["sv-post-12m", "s-surgery-post", "ویزیت ۹ ماهه یا ۱ ساله اختصاصی", T(1_800_000), "doc-1"], ...groupVisits,
    ["sv-hernia-belt", "s-products", "فتق‌بند", T(1_000_000), "", "", "p-hernia-belt"], ["sv-protein", "s-products", "پودر پروتئین", T(2_600_000), "", "", "p-protein"],
    ["sv-echo", "s-heart", "اکو قلب", 25_000_000, "doc-4"], ["sv-ecg", "s-heart", "نوار قلب", 4_000_000, "doc-4"],
    ["sv-botox", "s-beauty", "بوتاکس", 60_000_000, "doc-2", "pk-botox"], ["sv-prp", "s-beauty", "PRP", 35_000_000, "doc-2", "pk-prp"],
    // خدمات زیبایی باشگاه (قیمت سند باشگاه، تومان×۱۰): کلاس A تا ۱۰۰٪، B تا ۵۰٪، C تا ۳۰٪ با امتیاز.
    ["sv-laser-full", "s-beauty", "لیزر فول بادی بانوان", 13_500_000, "doc-2"], ["sv-rf", "s-beauty", "RF و کویتیشن", 8_000_000, "doc-2"], ["sv-cryo", "s-beauty", "کرایو شکم و پهلو", 40_000_000, "doc-2"], ["sv-slim5", "s-beauty", "پکیج ۵ جلسه‌ای لاغری", 65_000_000, "doc-2"], ["sv-hairpack", "s-beauty", "پکیج مو ویژهٔ ۳ ماههٔ اسلیو", 70_000_000, "doc-2"], ["sv-filler", "s-beauty", "فیلر لب", 62_000_000, "doc-2"],
  ].map(([id, sectionId, name, price, doctorId = "", packageId = "", productId = "", productQty = 1]) => ({ id, sectionId, name, priceFree: price, priceInsurance: price, doctorId, packageId, productId, productQty, active: true }));
  const clubClasses = { "sv-laser-full": "A", "sv-rf": "A", "sv-cryo": "B", "sv-slim5": "B", "sv-hairpack": "H", "sv-filler": "C", "sv-botox": "C", "sv-prp": "C" };
  for (const s of services) s.clubClass = clubClasses[s.id] || "";
  const doctorShares = { "doc-1": 40, "doc-2": 50, "doc-3": 30, "doc-4": 60 }, referrerShares = { "ref-1": 5 };
  const insurances = [{ id: "ins-1", name: "بیمهٔ تکمیلی نمونه", acceptedPercent: 0, kind: "supplementary" }];
  const festivals = [{ id: "fest-1", name: "جشنوارهٔ آبان (نمونه)", percent: 10, from: "2026-10-23", to: "2026-11-21", quota: 50, used: 0, serviceIds: ["sv-botox", "sv-prp"] }];

  // صورتحساب پذیرش. قاعدهٔ مانده پیشنهادی است و منتظر تأیید حسابدار (Q3):
  // مانده = Σ(قیمت − سهم بیمه) − تخفیف مرکز − تخفیف از سهم پزشک − تخفیف جشنواره − پرداخت‌ها − ودیعهٔ تخصیصی.
  function serviceMaterials(serviceId, warehouseId = "wh-central") {
    const sv = services.find(s => s.id === serviceId);
    if (!sv) return [];
    const items = packages.find(p => p.id === sv.packageId)?.items || (sv.productId ? [{ productId: sv.productId, qty: sv.productQty || 1 }] : []);
    return items.map(x => ({ ...x, name: product(x.productId).name, cost: avgCost(x.productId, sv.warehouseId || warehouseId) }));
  }
  function saveService(data) {
    const name = String(data.name || "").trim(), section = sections.find(x => x.id === data.sectionId);
    if (!name || name.length > 100 || !section) fail("نام و بخش خدمت را مشخص کنید.");
    if (services.some(x => x.sectionId === section.id && norm(x.name) === norm(name))) fail("این خدمت در همین بخش وجود دارد.");
    const price = pos(data.price, "تعرفه خدمت"), code = id("sv");
    if (data.productId && data.packageId) fail("یکی از کالا یا پکیج را انتخاب کنید.");
    if (data.productId) product(data.productId);
    if (data.packageId && !packages.some(p => p.id === data.packageId)) fail("پکیج معتبر نیست.");
    if (data.doctorId && party(data.doctorId).type !== "doctor") fail("پزشک را انتخاب کنید.");
    const value = { id:code, code:code.toUpperCase(), custom:true, name, sectionId:section.id, priceFree:price, priceInsurance:price, doctorId:data.doctorId || "", warehouseId:wh(data.warehouseId).id, productId:data.productId || "", packageId:data.packageId || "", active:true };
    services.push(value); return value;
  }
  function saveFixedAsset({ name, date, amount, partyId, invoiceNo, payments = [] }) {
    name = String(name || "").trim(); invoiceNo = String(invoiceNo || "").trim();
    if (!name || name.length > 120 || !invoiceNo) fail("نام دارایی و شمارهٔ فاکتور لازم است.");
    if (!["company","person"].includes(party(partyId).type)) fail("فروشنده را انتخاب کنید.");
    if (F.fixedAssets.some(x => x.partyId === partyId && x.invoiceNo === invoiceNo && x.name === name)) fail("این دارایی برای همین فروشنده و فاکتور قبلاً ثبت شده است.");
    amount = pos(amount,"بهای دارایی");
    if (sumRows(payments) > amount) fail("پرداخت بیشتر از بهای دارایی است.");
    const code = id("asset");
    const voucher = post({ date, desc:`خرید دارایی ثابت · ${name} · فاکتور ${invoiceNo}`, costCenter:"finance",source:{kind:"fixed-asset",id:code},
      lines:[{moein:"020101",tafsili:`asset:${code}`,debit:amount},{...partyAccount(partyId),credit:amount}] });
    const receipt = payments.length ? saveReceipt({ direction:"out",date,partyId,payments,desc:`تسویهٔ دارایی ${code}` }) : null;
    const row = {id:code,code:code.toUpperCase(),name,date,amount,partyId,invoiceNo,voucherId:voucher.id,receiptId:receipt?.id || null};
    F.fixedAssets.push(row); return row;
  }
  function computeBill({ lines, discounts = {}, payments = [], festivalId = "", approvedBy = "" }) {
    if (!lines?.length) fail("دست‌کم یک خدمت انتخاب کنید.");
    const rows = lines.map((l, i) => { const sv = services.find(s => s.id === l.serviceId) || fail(`خدمت ردیف ${i + 1} معتبر نیست.`); const qty = pos(l.qty || 1, "تعداد"), unitPrice = l.unitPrice == null ? sv.priceFree : pos(l.unitPrice, "تعرفه"), price = unitPrice * qty, insurance = int(l.insuranceShare || 0, "سهم بیمه"); if (unitPrice < sv.priceFree && !approvedBy) fail("کاهش تعرفه فقط با تأیید مدیر مجاز است."); if (insurance > price) fail(`سهم بیمه ردیف ${i + 1} بیشتر از قیمت است.`); return { ...l, qty, service: sv, price, insurance, doctorId: l.doctorId || sv.doctorId, net: price - insurance }; });
    const gross = rows.reduce((s, r) => s + r.net, 0);
    let festival = 0; if (festivalId) { const f = festivals.find(x => x.id === festivalId) || fail("جشنواره معتبر نیست."); const t = today(); if (t < f.from || t > f.to || f.used >= f.quota) fail("جشنواره فعال نیست یا ظرفیتش پر شده."); festival = Math.round(rows.filter(r => f.serviceIds.includes(r.serviceId)).reduce((s, r) => s + r.net, 0) * f.percent / 100); }
    const center = int(discounts.center || 0, "تخفیف مرکز"), fromDoctor = int(discounts.doctor || 0, "تخفیف از سهم پزشک");
    if (center + fromDoctor + festival > gross) fail("جمع تخفیف‌ها بیشتر از مبلغ قابل پرداخت است.");
    // سقف تخفیف بدون تأیید مدیر (تصمیم مدیر ۱۴۰۵/۰۹/۱۴: ۱۰٪)؛ تخفیف جشنواره قاعدهٔ خودش را دارد و جدا شمرده نمی‌شود.
    const cap = Math.floor(gross * (F.settings.maxDiscountPercent ?? 10) / 100);
    if (center + fromDoctor > cap && !String(approvedBy || "").trim()) fail(`تخفیف ${center + fromDoctor} ریال بیش از ${F.settings.maxDiscountPercent ?? 10}٪ مبلغ است؛ تأیید مدیر لازم است.`);
    const paid = sumRows(payments), payable = gross - center - fromDoctor - festival;
    if (paid > payable) fail("پرداخت‌ها بیشتر از مبلغ قابل پرداخت است.");
    return { rows, gross, center, fromDoctor, festival, payable, paid, remaining: payable - paid };
  }
  function saveBill({ date, patientId, appointmentId = "", lines, discounts, payments = [], festivalId = "", referrerId = "", installments = [], acceptDebt = false, warehouseId = "wh-clinic", approvedBy = "" }) {
    party(patientId);
    const b = computeBill({ lines, discounts, payments, festivalId, approvedBy });
    if (b.remaining > 0 && !installments.length && !acceptDebt) fail(`ماندهٔ ${b.remaining} ریال تسویه نشده؛ اقساط ثبت کنید یا «بدهی بماند» را بزنید.`);
    checkInstallments(installments, b.remaining);
    const consumption = b.rows.flatMap(r => {
      const pk = packages.find(p => p.id === r.service.packageId);
      return (pk?.items || (r.service.custom && r.service.productId ? [{productId:r.service.productId,qty:1}] : [])).map(it => ({ productId: it.productId, warehouseId: r.service.warehouseId || warehouseId, qty: it.qty * r.qty, costCenter: sections.find(s => s.id === r.service.sectionId).costCenter }));
    });
    const visit = appointmentId && st.receptions.find(r => r.appointmentId === appointmentId);
    const used = visit?.issueId ? F.issues.find(i => i.id === visit.issueId) : null;
    const previouslyIssued = new Map(); for (const x of used?.lines || []) previouslyIssued.set(x.productId, (previouslyIssued.get(x.productId) || 0) + x.qty);
    for (const row of consumption) {
      if (!used || warehouseKey(used.warehouseId) !== warehouseKey(row.warehouseId)) continue;
      const usedQty = Math.min(row.qty, previouslyIssued.get(row.productId) || 0);
      row.qty -= usedQty; previouslyIssued.set(row.productId, (previouslyIssued.get(row.productId) || 0) - usedQty);
    }
    const requested = new Map();
    for (const row of consumption.filter(x => x.qty > 0)) {
      const key = row.productId + "|" + row.warehouseId;
      requested.set(key, (requested.get(key) || 0) + row.qty);
      if (!F.settings.allowNegative && stock(row.productId, row.warehouseId) < requested.get(key)) fail(`موجودی «${product(row.productId).name}» در ${wh(row.warehouseId).name} کافی نیست.`);
    }
    const bill = { id: id("bill"), date, patientId, appointmentId, ...b, payments, referrerId, festivalId, at: now(), shares: [], ...(approvedBy ? { discountApprovedBy: approvedBy } : {}) };
    const ctx = { partyId: patientId, cheques: [], billRows: b.rows }, payRows = payments.map(p => paymentLine(p, "in", ctx));
    const pat = partyAccount(patientId), lines2 = [];
    // درآمد به تفکیک بخش (مرکز هزینه در شرح ردیف)
    const bySection = {}; for (const r of b.rows) bySection[r.service.sectionId] = (bySection[r.service.sectionId] || 0) + r.price;
    const totalPrice = b.rows.reduce((s, r) => s + r.price, 0), insurance = b.rows.reduce((s, r) => s + r.insurance, 0), discount = b.center + b.fromDoctor + b.festival;
    lines2.push({ ...pat, debit: totalPrice - insurance - discount });
    if (insurance) lines2.push({ moein: "010307", tafsili: "party:ins-1", debit: insurance });
    if (discount) lines2.push({ moein: expenseCode("تخفیف به بیمار"), debit: discount });
    for (const [sid, amt] of Object.entries(bySection)) lines2.push({ moein: "070101", tafsili: `section:${sid}`, credit: amt, desc: sections.find(s => s.id === sid).name });
    const main = post({ date, desc: `صورتحساب پذیرش ${party(patientId).name}`, source: { kind: "bill", id: bill.id }, costCenter: sections.find(s => s.id === b.rows[0].service.sectionId).costCenter, lines: lines2 });
    if (payRows.length) post({ date, desc: `دریافت صورتحساب ${party(patientId).name}`, source: { kind: "bill-payment", id: bill.id }, lines: [...payRows.map(r => ({ moein: r.moein, tafsili: r.tafsili, debit: r.amount })), { ...pat, credit: b.paid }] });
    for (const r of payRows) if (r.deposit) r.deposit.used += r.amount;
    // سهم‌ها خودکار (FN-08): پزشک از خالص یا کل؛ معرف از خالص یا پرداختی.
    for (const r of b.rows) if (r.doctorId && doctorShares[r.doctorId]) { const base = F.settings.doctorShareFrom === "net" ? r.net - Math.round(b.fromDoctor * r.net / Math.max(b.gross, 1)) : r.price; const amt = Math.round(base * doctorShares[r.doctorId] / 100); if (amt) bill.shares.push({ kind: "doctor", partyId: r.doctorId, amount: amt }); }
    if (referrerId) { const base = F.settings.referrerShareFrom === "net" ? b.payable : b.paid, amt = Math.round(base * (referrerShares[referrerId] || 0) / 100); if (amt) bill.shares.push({ kind: "referrer", partyId: referrerId, amount: amt }); }
    for (const sh of bill.shares) post({ date, desc: `سهم ${sh.kind === "doctor" ? "پزشک" : "معرف"} از صورتحساب ${party(patientId).name}`, source: { kind: "bill-share", id: bill.id }, lines: [{ moein: expenseCode(sh.kind === "doctor" ? "حق‌الزحمهٔ پزشک از خدمت پذیرش" : "حق‌الزحمهٔ معرف از خدمت پذیرش"), debit: sh.amount }, { ...partyAccount(sh.partyId), credit: sh.amount }] });
    if (installments.length) bill.installments = saveInstallments({ partyId: patientId, source: { kind: "bill", id: bill.id }, rows: installments, cap: b.remaining }).map(x => x.id);
    if (festivalId) festivals.find(f => f.id === festivalId).used++;
    // کالای مصرفی پکیج خدمت از انبار پیش‌فرض (FN-16)
    for (const row of consumption.filter(x => x.qty > 0)) stockOut({ ...row, date, source: { kind: "bill", id: bill.id } });
    bill.voucherId = main.id; F.bills.push(bill); return bill;
  }

  // ── انبار: کالا، پکیج، انبارها، حرکت با بهای تمام‌شده (میانگین/FIFO/LIFO) ──────
  const warehouseKey = id => ({ "wh-hospital": "wh-or", "wh-ampoule": "wh-central" })[id] || id;
  const warehouses = [["wh-clinic", "انبار مصرفی کلینیک"], ["wh-or", "انبار مصرفی اتاق عمل"], ["wh-central", "انبار مرکزی و آمپول"], ["wh-beauty", "انبار زیبایی"]].map(([id, name]) => ({ id, name }));
  const products = [
    ["p-prp-kit", "لوازم مصرفی", "کیت PRP", "عدد", 4_000_000, 0], ["p-tube", "لوازم مصرفی", "لولهٔ PRP", "عدد", 300_000, 0], ["p-needle-30", "لوازم مصرفی", "سوزن گیج ۳۰", "عدد", 50_000, 0], ["p-gloves", "لوازم مصرفی", "دستکش جراحی", "جفت", 150_000, 0],
    ["p-botox", "کالای زیبایی", "بوتاکس", "ویال", 20_000_000, 0, true], ["p-ligasure", "لوازم مصرفی بیمارستان", "لیگاشور", "عدد", 90_000_000, 0, true], ["p-stapler", "لوازم مصرفی بیمارستان", "استپلر", "عدد", 70_000_000, 0, true],
    // اقلام شیت «مصرف اقلام جراحی» (قیمت‌ها نمونه‌اند): میانگین هر عمل حدود ۴ کارتریج آبی، ۱ طلایی، ۱ لیگاشور.
    ["p-cart-blue", "لوازم مصرفی بیمارستان", "کارتریج آبی", "عدد", 25_000_000, 0], ["p-cart-gold", "لوازم مصرفی بیمارستان", "کارتریج طلایی", "عدد", 30_000_000, 0], ["p-tray", "لوازم مصرفی بیمارستان", "ترای", "عدد", 15_000_000, 0], ["p-handle", "لوازم مصرفی بیمارستان", "هندل برقی", "عدد", 120_000_000, 0, true],
    ["p-spartina-25", "داروی آمپول", "اسپارتینا ۲.۵ (قلم قدیمی)", "قلم", 30_000_000, 0], ["p-spartina-cc", "داروی آمپول", "اسپارتینا", "میلی‌گرم", 0, 0],
    // مونجارو: هر دوز یک قلم جدا (۱۴۰۵/۰۹/۲۱).
    ...[2.5, 5, 7.5, 10, 12.5, 15].map(mg => [`p-mounjaro-${String(mg).replace(".", "")}`, "داروی آمپول", `مونجارو ${fa(mg)} میلی‌گرم`, "قلم", 45_000_000, 0]),
    ["p-protein", "کالای فروش", "پودر پروتئین", "بسته", 8_000_000, 12_000_000], ["p-whey", "کالای فروش", "پودر وی", "بسته", 7_000_000, 11_000_000], ["p-multi", "کالای فروش", "مولتی‌ویتامین", "بسته", 2_000_000, 3_500_000], ["p-calcium", "کالای فروش", "کلسیم و ویتامین D", "بسته", 1_500_000, 2_800_000], ["p-other", "کالای فروش", "سایر مکمل", "بسته", 1_000_000, 2_000_000], ["p-hernia-belt", "کالای فروش", "فتق‌بند", "عدد", 3_000_000, 5_500_000],
  ].map(([id, group, name, unit, buyPrice, sellPrice, serial = false]) => ({ id, group, name, unit, buyPrice, sellPrice, serial, minStock: 2 }));
  const packages = [{ id: "pk-prp", name: "پکیج PRP", items: [{ productId: "p-prp-kit", qty: 1 }, { productId: "p-tube", qty: 2 }, { productId: "p-needle-30", qty: 2 }, { productId: "p-gloves", qty: 1 }] }, { id: "pk-botox", name: "پکیج بوتاکس", items: [{ productId: "p-botox", qty: 1 }, { productId: "p-needle-30", qty: 3 }, { productId: "p-gloves", qty: 1 }] }];
  const product = pid => products.find(p => p.id === pid) || fail("کالا معتبر نیست.");
  function inventoryQty(value, productId, allowZero = false) {
    const n = Number(value), unit = product(productId).unit, fraction = ["سی‌سی", "میلی‌گرم"].includes(unit);
    if (!Number.isFinite(n) || n < 0 || (!allowZero && !n) || (fraction ? n > 1e6 || Math.abs(n * 1000 - Math.round(n * 1000)) > 1e-7 : !Number.isSafeInteger(n))) fail(fraction ? `مقدار ${unit} را تا سه رقم اعشار وارد کنید.` : "تعداد کالا باید عدد صحیح معتبر باشد.");
    return n;
  }
  function saveProduct(data) {
    const name = String(data.name || "").trim(), unit = String(data.unit || "").trim(), group = String(data.group || "").trim();
    if (!name || name.length > 100 || !unit || !group) fail("نام، گروه و واحد کالا را وارد کنید.");
    if (products.some(p => norm(p.name) === norm(name))) fail("این کالا قبلاً ثبت شده است.");
    const pid = id("p-new"), warehouseId = wh(data.warehouseId).id;
    const p = { id: pid, code: pid.toUpperCase(), name, unit, group, warehouseId, buyPrice: 0, sellPrice: 0, minStock: 0 };
    products.push(p); return p;
  }
  function productsAt(wid) {
    const key = wh(wid).id, moved = new Set(F.moves.filter(m => warehouseKey(m.warehouseId) === key).map(m => m.productId));
    return products.filter(p => moved.has(p.id) || warehouseKey(p.warehouseId) === key ||
      (!p.warehouseId && (/داروی آمپول|کالای فروش/.test(p.group) ? key === "wh-central" : /بیمارستان/.test(p.group) ? key === "wh-or" : /زیبایی/.test(p.group) ? key === "wh-beauty" : key === "wh-clinic")));
  }
  function lastPurchasePrice(pid) {
    const last = F.factors.filter(f => f.type === "purchase" && f.lines.some(l => (l.productId || l.product?.id) === pid)).sort((a,b) => a.date.localeCompare(b.date)).at(-1);
    return last?.lines.find(l => (l.productId || l.product?.id) === pid)?.price ?? null;
  }
  const wh = wid => warehouses.find(w => w.id === warehouseKey(wid)) || fail("انبار معتبر نیست.");
  const stock = (pid, wid) => F.moves.filter(m => m.productId === pid && (!wid || warehouseKey(m.warehouseId) === warehouseKey(wid))).reduce((s, m) => s + m.qty, 0);
  // لایه‌ها برای FIFO/LIFO؛ میانگین موزون برای «average».
  function layers(pid, wid) { const ins = []; for (const m of F.moves.filter(m => m.productId === pid && warehouseKey(m.warehouseId) === warehouseKey(wid))) { if (m.qty > 0) ins.push({ qty: m.qty, cost: m.unitCost }); else { let q = -m.qty; for (const l of m.consumed || []) { let rem = l.qty;
      for (const layer of ins) if (rem && layer.qty && (globalThis.Number.isInteger(l.cost) ? layer.cost === l.cost : true)) { const t = Math.min(layer.qty, rem); layer.qty -= t; q -= t; rem -= t; }
      if (rem && F.settings.inventoryMethod === "average") for (const layer of ins) if (rem && layer.qty) { const t = Math.min(layer.qty, rem); layer.qty -= t; q -= t; rem -= t; } } } } return ins.filter(l => l.qty > 0); }
  function avgCost(pid, wid) {
    if (F.settings.inventoryMethod !== "average") { const ls = layers(pid, wid), q = ls.reduce((s, l) => s + l.qty, 0); return q ? Math.round(ls.reduce((s, l) => s + l.qty * l.cost, 0) / q) : product(pid).buyPrice; }
    const moves = F.moves.filter(m => m.productId === pid && warehouseKey(m.warehouseId) === warehouseKey(wid));
    const q = moves.reduce((n, m) => n + m.qty, 0), value = moves.reduce((n, m) => n + (m.qty > 0 ? (m.cost ?? m.qty * m.unitCost) : -(m.cost ?? -m.qty * m.unitCost)), 0);
    return q > 0 ? Math.max(0, Math.round(value / q)) : product(pid).buyPrice;
  }
  function stockIn({ productId, warehouseId, qty, unitCost, date, source, serials = [] }) { product(productId); warehouseId = wh(warehouseId).id; const m = { id: id("mv"), productId, warehouseId, qty: inventoryQty(qty, productId), unitCost: int(unitCost, "بهای واحد"), date, source, serials }; F.moves.push(m); return m; }
  function stockOut({ productId, warehouseId, qty, date, source, serials = [], costCenter = "warehouse", post: doPost = true, negativeOk = false, note = "" }) {
    const p = product(productId); warehouseId = wh(warehouseId).id; const q = inventoryQty(qty, productId);
    if (p.serial && source?.kind === "wh-transfer" && serials.length !== q) fail(`کالای سریال‌دار «${p.name}»: ${q} سریال لازم است.`);
    const have = stock(productId, warehouseId); if (have + 1e-9 < q && !F.settings.allowNegative && !negativeOk) fail(`موجودی «${p.name}» در ${wh(warehouseId).name} کافی نیست (موجود ${have}).`);
    const method = F.settings.inventoryMethod, ls = layers(productId, warehouseId); let rest = q, cost = 0; const consumed = [];
    if (method === "average") { const u = avgCost(productId, warehouseId); cost = u * q; consumed.push({ cost: u, qty: q }); }
    else { const order = method === "fifo" ? ls : ls.slice().reverse(); for (const l of order) { if (!rest) break; const t = Math.min(l.qty, rest); cost += t * l.cost; consumed.push({ cost: l.cost, qty: t }); rest -= t; } if (rest) { cost += rest * p.buyPrice; consumed.push({ cost: p.buyPrice, qty: rest }); } }
    cost = Math.round(cost);
    const m = { id: id("mv"), productId, warehouseId, qty: -q, unitCost: Math.round(cost / q), cost, consumed, date, source, serials }; F.moves.push(m);
    if (doPost && cost && !["wh-transfer", "factor-sale", "factor-preturn"].includes(source?.kind)) post({ date, desc: `مصرف ${p.name} از ${wh(warehouseId).name}${note ? ` · ${note}` : ""}`, source: { kind: "stock-use", id: m.id }, costCenter, lines: [{ moein: expenseCode(p.group.includes("بیمارستان") ? "هزینهٔ تجهیزات عمل" : "کالای پزشکی کلینیک"), debit: cost }, { moein: "010501", tafsili: `product:${productId}`, credit: cost }] });
    return m;
  }
  // فاکتور: پیش‌فاکتور (بی‌اثر)، فروش، خرید، برگشت از فروش، برگشت از خرید (FN-09).
  const factorTypes = { proforma: "پیش‌فاکتور", sale: "فاکتور فروش", purchase: "فاکتور خرید", saleReturn: "برگشت از فروش", purchaseReturn: "برگشت از خرید" };
  function saveFactor({ type, date, partyId, costCenter = "clinic", lines, payments = [], discount = 0, formal = false, desc = "", installments = [], source }) {
    if (!factorTypes[type]) fail("نوع فاکتور را انتخاب کنید."); if (["purchase", "purchaseReturn"].includes(type) && party(partyId).type === "patient") fail("برای خرید، فروشنده را به‌عنوان طرف حساب انتخاب کنید."); party(partyId); if (!lines?.length) fail("دست‌کم یک ردیف کالا لازم است.");
    const rows = lines.map((l, i) => { const p = product(l.productId); const qty = inventoryQty(l.qty, p.id), price = int(l.price ?? (["sale", "saleReturn", "proforma"].includes(type) ? p.sellPrice : p.buyPrice), `قیمت ردیف ${i + 1}`); if (!price) fail(`قیمت ردیف ${i + 1} (${p.name}) ثبت نشده است.`); const gross = Math.round(qty * price), disc = int(l.discount || 0, "تخفیف ردیف"); if (disc > gross) fail(`تخفیف ردیف ${i + 1} بیشتر از مبلغ است.`); const tax = l.tax === false || ["purchase", "purchaseReturn"].includes(type) ? 0 : Math.round((gross - disc) * F.settings.taxPercent / 100); return { ...l, product: p, qty, price, gross, discount: disc, tax, total: gross - disc + tax, warehouseId: wh(l.warehouseId || "wh-central").id }; });
    const sub = rows.reduce((s, r) => s + r.gross - r.discount, 0), tax = rows.reduce((s, r) => s + r.tax, 0), fdisc = int(discount, "تخفیف فاکتور"); if (fdisc > sub) fail("تخفیف فاکتور بیشتر از مبلغ است.");
    const total = sub - fdisc + tax, paid = sumRows(payments); if (paid > total) fail("پرداخت‌ها بیشتر از جمع فاکتور است.");
    if (installments.length) checkInstallments(installments, total - paid);
    const f = { id: id("fac"), no: F.factors.filter(x => x.type === type).length + 1, type, date, partyId, costCenter, lines: rows, payments, sub, discount: fdisc, tax, total, paid, remaining: total - paid, formal, desc, source: source || null, at: now() };
    if (type === "proforma") { F.factors.push(f); return f; }
    const pa = partyAccount(partyId);
    // اثر انبار (FN-09) و بهای تمام‌شده
    let cogs = 0, allocated = 0;
    const invLines = [];
    for (const [index, r] of rows.entries()) {
      const rowDiscount = index === rows.length - 1 ? fdisc - allocated : Math.min(fdisc - allocated, Math.floor(fdisc * (r.gross - r.discount) / Math.max(1, sub)));
      allocated += rowDiscount;
      if (type === "sale" || type === "purchaseReturn") {
        const m = stockOut({ productId: r.product.id, warehouseId: r.warehouseId, qty: r.qty, date, source: { kind: type === "sale" ? "factor-sale" : "factor-preturn", id: f.id }, post: false });
        cogs += m.cost; invLines.push({ moein: "010501", tafsili: `product:${r.product.id}`, credit: m.cost });
      } else {
        const value = r.gross - r.discount - rowDiscount, unitCost = type === "purchase" ? Math.round(value / r.qty) : avgCost(r.product.id, r.warehouseId);
        const m = stockIn({ productId: r.product.id, warehouseId: r.warehouseId, qty: r.qty, date, unitCost, source: { kind: type, id: f.id } });
        m.cost = type === "purchase" ? value : unitCost * r.qty;
        invLines.push({ moein: "010501", tafsili: `product:${r.product.id}`, debit: m.cost });
      }
    }
    const lines2 = [];
    if (type === "sale") { lines2.push({ ...pa, debit: total }, { moein: "090101", credit: sub - fdisc }, ...(tax ? [{ moein: "040103", credit: tax }] : [])); if (cogs) lines2.push({ moein: "130101", debit: cogs }, ...invLines); }
    if (type === "saleReturn") { const back = invLines.reduce((s, r) => s + r.debit, 0); lines2.push({ moein: "120101", debit: sub - fdisc }, ...(tax ? [{ moein: "040103", debit: tax }] : []), { ...pa, credit: total }, ...invLines, { moein: "130101", credit: back }); }
    if (type === "purchase") lines2.push(...invLines, ...(tax ? [{ moein: expenseCode("مالیات ارزش افزوده"), debit: tax }] : []), { ...pa, credit: total });
    if (type === "purchaseReturn") lines2.push({ ...pa, debit: total }, ...invLines, ...(sub - fdisc - cogs ? [{ moein: (sub - fdisc - cogs) > 0 ? "070103" : expenseCode("ضایعات کالا"), [(sub - fdisc - cogs) > 0 ? "credit" : "debit"]: Math.abs(sub - fdisc - cogs) }] : []), ...(tax ? [{ moein: expenseCode("مالیات ارزش افزوده"), credit: tax }] : []));
    f.voucherId = post({ date, desc: `${factorTypes[type]} ${f.no} · ${party(partyId).name}`, source: { kind: "factor", id: f.id }, costCenter, lines: lines2 }).id;
    if (payments.length) f.receiptId = saveReceipt({ direction: ["sale", "purchaseReturn"].includes(type) ? "in" : "out", date, partyId, payments, desc: `${factorTypes[type]} ${f.no}` }).id;
    if (installments.length) f.installments = saveInstallments({ partyId, source: { kind: "factor", id: f.id }, rows: installments, cap: f.remaining }).map(x => x.id);
    F.factors.push(f); return f;
  }
  // حوالهٔ انبار به انبار (FN-10)
  function saveWhTransfer({ date, from, to, lines, desc = "" }) {
    wh(from); wh(to); if (warehouseKey(from) === warehouseKey(to)) fail("انبار مبدأ و مقصد یکسان است."); if (!lines?.length) fail("دست‌کم یک کالا لازم است.");
    const t = { id: id("wht"), no: F.whTransfers.length + 1, date, from, to, lines, desc, at: now() };
    for (const l of lines) { const m = stockOut({ productId: l.productId, warehouseId: from, qty: l.qty, date, serials: l.serials || [], source: { kind: "wh-transfer", id: t.id } }); stockIn({ productId: l.productId, warehouseId: to, qty: l.qty, unitCost: m.unitCost, date, serials: l.serials || [], source: { kind: "wh-transfer", id: t.id } }).cost = m.cost; }
    F.whTransfers.push(t); return t;
  }
  // انبارگردانی (FN-11): اختلاف = شمارش − سیستمی؛ تعدیل با سند.
  function saveStockCount({ date, warehouseId, lines }) {
    wh(warehouseId); if (!lines?.length) fail("دست‌کم یک کالا را شمارش کنید.");
    const c = { id: id("cnt"), date, warehouseId, lines: lines.map(l => { const system = stock(l.productId, warehouseId), physical = inventoryQty(l.physical, l.productId, true); return { productId: l.productId, system, physical, diff: Math.round((physical - system) * 1000) / 1000 }; }), at: now() };
    const lines2 = [];
    for (const l of c.lines) {
      if (l.diff < 0) {
        const m = stockOut({ productId:l.productId, warehouseId, qty:-l.diff, date, source:{ kind:"count",id:c.id }, post:false });
        if (m.cost) lines2.push({ moein:"170101",debit:m.cost },{ moein:"010501",tafsili:`product:${l.productId}`,credit:m.cost });
      }
      if (l.diff > 0) {
        const u = avgCost(l.productId,warehouseId), m = stockIn({ productId:l.productId, warehouseId, qty:l.diff, unitCost:u, date, source:{kind:"count",id:c.id} });
        m.cost = Math.round(u*l.diff);
        if (m.cost) lines2.push({ moein:"010501",tafsili:`product:${l.productId}`,debit:m.cost },{ moein:"070105",credit:m.cost });
      }
    }
    if (lines2.length) c.voucherId = post({ date, desc: `انبارگردانی ${wh(warehouseId).name}`, source: { kind: "count", id: c.id }, costCenter: "warehouse", lines: lines2 }).id;
    F.counts.push(c); return c;
  }

  // حوالهٔ مصرف (F5، مورد ۱۷): خروج از انبار به یک مرکز هزینه با یک سند هزینه؛ بها به روش ارزش‌گذاری انبار (میانگین موزون).
  const usageExpense = p => expenseCode(p.group.includes("بیمارستان") ? "هزینهٔ تجهیزات عمل" : "کالای پزشکی کلینیک");
  function saveIssue({ date, warehouseId, costCenter, lines, desc = "", caseId = "" }) {
    day(date, "تاریخ حواله"); wh(warehouseId); if (!costCenters.some(c => c.id === costCenter)) fail("مرکز هزینه را انتخاب کنید."); if (!lines?.length) fail("دست‌کم یک کالا لازم است.");
    const t = { id: id("iss"), no: F.issues.length + 1, date, warehouseId, costCenter, caseId, desc, lines: [], at: now(), by: F.user || "" }, rows = [];
    for (const l of lines) { const p = product(l.productId), w = l.warehouseId ? wh(l.warehouseId).id : warehouseId, m = stockOut({ productId: p.id, warehouseId: w, qty: l.qty, date, source: { kind: "issue", id: t.id }, costCenter, post: false }); t.lines.push({ productId: p.id, qty: -m.qty, cost: m.cost, moveId: m.id, ...(w !== wh(warehouseId).id ? { warehouseId: w } : {}) }); if (m.cost) rows.push({ moein: usageExpense(p), debit: m.cost, desc: p.name }, { moein: "010501", tafsili: `product:${p.id}`, credit: m.cost }); }
    t.total = t.lines.reduce((s, l) => s + l.cost, 0);
    if (rows.length) t.voucherId = post({ date, desc: `حوالهٔ مصرف ${t.no} · ${wh(warehouseId).name} به ${costCenters.find(c => c.id === costCenter).name}${desc ? ` · ${desc}` : ""}`, source: { kind: "issue", id: t.id }, costCenter, lines: rows }).id;
    F.issues.push(t); return t;
  }
  // تصویر چک (F5، مورد ۱۵): فایل در «فایل‌های پنل» ذخیره می‌شود و این‌جا فقط شناسه‌اش.
  function attachChequeFile(cid, fileId, name = "") {
    const c = F.cheques.find(x => x.id === cid) || fail("چک پیدا نشد."); if (!/^[0-9a-f]{24}$/.test(String(fileId))) fail("فایل معتبر نیست.");
    c.files = [...(c.files || []), { id: fileId, name: String(name).slice(0, 80), at: now(), by: F.user || "" }]; return c;
  }
  // مصرف استاندارد هر نوع عمل (F5، مورد ۱۹): مبنای مقایسهٔ مصرف واقعی؛ پیش‌فرض خالی است و مدیر مالی تعیین می‌کند.
  function setStandardUse(type, rows) {
    const t = String(type || "").trim(); if (!t) fail("نوع عمل را بنویسید.");
    const clean = (rows || []).filter(r => r.productId && String(r.qty ?? "").trim() !== "").map(r => { const q = Math.round(Number(r.qty) * 100) / 100; if (!(q > 0 && q <= 1000)) fail(`تعداد استاندارد «${product(r.productId).name}» معتبر نیست.`); return { productId: product(r.productId).id, qty: q }; });
    F.settings.standardUse = { ...(F.settings.standardUse || {}), [t]: clean }; if (!clean.length) delete F.settings.standardUse[t]; return F.settings.standardUse;
  }
  // حقوق به تفکیک هر نفر (F6، مورد ۲۲): هزینهٔ حقوق در برابر «حقوق و دستمزد پرداختنی» با تفصیلی همان نفر؛
  // کسورات (قسط وام، بدهی خدمات، کسری) به «وام یا مساعدهٔ کارکنان» و علی‌الحساب به حساب همان نفر برده می‌شود.
  function staffParty(staffId, name) { const pid = `staff-${staffId}`; if (!parties.some(p => p.id === pid)) parties.push({ id: pid, type: "personnel", name: String(name || staffId) }); return pid; }
  function postPayroll({ month, date, rows }) {
    if (!/^\d{4}\/\d{2}$/.test(String(month || ""))) fail("ماه حقوق معتبر نیست (مثل ۱۴۰۵/۰۸)."); day(date, "تاریخ سند حقوق"); if (!rows?.length) fail("ردیف حقوقی نیست.");
    if (F.payrollRuns.some(r => r.month === month && r.status === "posted")) fail(`حقوق ${month} قبلاً سند خورده است؛ برای اصلاح، اول همان سندها را باطل کنید.`);
    if (F.vouchers.some(v => v.source?.kind === "payroll" && v.status !== "void" && String(v.desc || "").includes(month))) fail(`برای ${month} سند جمعی حقوق ثبت شده؛ سند تفکیکی دوباره‌شماری می‌شود.`);
    const run = { id: id("pay"), month, date, rows: [], at: now(), by: F.user || "", status: "posted" };
    for (const r of rows) {
      const gross = int(r.gross, `جمع حقوق ${r.name}`), ded = int(r.deductions || 0, `کسورات ${r.name}`), adv = int(r.advances || 0, `علی‌الحساب ${r.name}`); if (!gross) continue;
      if (ded + adv > gross) fail(`کسورات و علی‌الحساب ${r.name} از جمع حقوقش بیشتر است.`);
      const pid = staffParty(r.staffId, r.name), t = `party:${pid}`, lines = [{ moein: SALARY, tafsili: t, debit: gross, desc: `حقوق ${month}` }, { moein: "040104", tafsili: t, credit: gross }];
      if (ded) lines.push({ moein: "040104", tafsili: t, debit: ded, desc: "کسورات" }, { moein: "010308", tafsili: t, credit: ded, desc: "کسر وام و بدهی" });
      // علی‌الحساب با «دریافت و پرداخت» به حساب همان نفر (اشخاص) پرداخت شده؛ همان‌جا تسویه می‌شود.
      if (adv) lines.push({ moein: "040104", tafsili: t, debit: adv, desc: "علی‌الحساب" }, { ...partyAccount(pid), credit: adv, desc: "تسویهٔ علی‌الحساب" });
      const v = post({ date, desc: `حقوق ${month} · ${party(pid).name}`, source: { kind: "payroll-person", id: `${run.id}:${r.staffId}` }, costCenter: r.costCenter || "", lines });
      run.rows.push({ staffId: r.staffId, partyId: pid, name: party(pid).name, gross, deductions: ded, advances: adv, net: gross - ded - adv, voucherId: v.id, paid: 0, parts: r.parts || {} });
    }
    if (!run.rows.length) fail("جمع حقوق همهٔ ردیف‌ها صفر است.");
    F.payrollRuns.push(run); return run;
  }
  function payPayroll({ runId, staffId, date, payments }) {
    const run = F.payrollRuns.find(r => r.id === runId) || fail("دورهٔ حقوق پیدا نشد."), row = run.rows.find(r => r.staffId === staffId) || fail("این نفر در حقوق این ماه نیست.");
    const ctx = { partyId: row.partyId, cheques: [] }, pays = (payments || []).map(p => paymentLine(p, "out", ctx)), amount = pays.reduce((s, p) => s + p.amount, 0);
    if (!amount) fail("مبلغ پرداخت را بنویسید."); if (row.paid + amount > row.net) fail(`پرداخت بیش از خالص قابل پرداخت (${row.net - row.paid} ریال) است.`);
    const v = post({ date: day(date, "تاریخ پرداخت"), desc: `پرداخت حقوق ${run.month} · ${row.name}`, source: { kind: "payroll-pay", id: `${run.id}:${staffId}` }, lines: [{ moein: "040104", tafsili: `party:${row.partyId}`, debit: amount }, ...pays.map(p => ({ moein: p.moein, tafsili: p.tafsili, credit: p.amount }))] });
    row.paid += amount; return v;
  }

  // ── حساب‌های دریافت‌کننده (ستون «حساب ۱…۸» شیت ثبت واریزی): بانک‌ها، صرافی‌ها، شرکت تجهیزات، بیمارستان، کادر عمل ──
  const norm = t => String(t || "").replace(/[\s‌]+/g, " ").trim();
  const receivingAccounts = () => [
    ...banks.filter(b => b.active).map(b => ({ key: `bank:${b.id}`, label: b.name, moein: b.kind === "fx" ? "010202" : "010201", tafsili: `bank:${b.id}`, own: true })),
    ...exchanges.map(x => ({ key: `exchange:${x.id}`, label: x.name, moein: "010103", tafsili: `exchange:${x.id}`, own: true })),
    ...parties.filter(p => p.type === "company" || p.id === "or-team").map(p => ({ key: `party:${p.id}`, label: p.name, ...partyAccount(p.id), own: false })),
  ];
  function resolveAccount(text) { const t = norm(text); if (!t) return null; const all = receivingAccounts(); return all.find(a => a.key === t || norm(a.label) === t) || (t.length >= 3 ? ((hits) => hits.length === 1 ? hits[0] : null)(all.filter(a => norm(a.label).includes(t))) : null) || null; }

  // ── صدور فاکتور شرکت‌ها: مبلغ فاکتور − کسر بیمارستان − کارمزد شرکت = خالص قابل دریافت ──
  const invoiceStatus = { pending: "در انتظار", paid: "پرداخت شد", settled: "تسویه شد" };
  function companyCalc(amount, deductPercent, feePercent) { const deduct = Math.round(amount * deductPercent / 100), fee = Math.round((amount - deduct) * feePercent / 100); return { deduct, fee, net: amount - deduct - fee }; }
  function saveCompanyInvoice({ date, hospitalId, companyId, amount, deductPercent, feePercent, surgeryId = "", desc = "" }) {
    day(date, "تاریخ فاکتور"); const h = party(hospitalId), co = party(companyId); if (!h.hospital) fail("بیمارستان را انتخاب کنید."); if (co.type !== "company" || h.id === co.id) fail("شرکت صادرکننده را انتخاب کنید.");
    const a = pos(amount, "مبلغ فاکتور"), dp = Number(deductPercent ?? h.deductPercent), fp = Number(feePercent ?? co.feePercent ?? 0);
    if (!(dp >= 0 && dp <= 50) || !(fp >= 0 && fp <= 50)) fail("درصد کسر بیمارستان و کارمزد شرکت باید بین ۰ تا ۵۰ باشد.");
    const k = companyCalc(a, dp, fp), inv = { id: id("ci"), no: F.companyInvoices.length + 1, date, hospitalId, companyId, amount: a, deductPercent: dp, feePercent: fp, ...k, settled: 0, status: "pending", surgeryId, desc, at: now() };
    inv.voucherId = post({ date, desc: `فاکتور بیمارستانی ${inv.no} · ${h.name} · ${co.name}`, source: { kind: "company-invoice", id: inv.id }, costCenter: "surgery", lines: [{ ...partyAccount(companyId), debit: k.net }, ...(k.deduct ? [{ moein: expenseCode("هزینهٔ بیمارستان"), debit: k.deduct, desc: "کسر بیمارستان" }] : []), ...(k.fee ? [{ moein: expenseCode("کارمزد شرکت (فاکتور بیمارستانی)"), debit: k.fee }] : []), { moein: "070102", credit: a }] }).id;
    F.companyInvoices.push(inv); return inv;
  }
  function settleCompanyInvoice(iid, { date, bankId, amount }) {
    const inv = F.companyInvoices.find(x => x.id === iid) || fail("فاکتور پیدا نشد."); day(date, "تاریخ تسویه");
    const rest = inv.net - inv.settled, a = pos(amount, "مبلغ وصول"); if (a > rest) fail(`مبلغ بیشتر از ماندهٔ قابل دریافت (${rest}) است.`);
    const b = banks.find(x => x.id === bankId) || fail("حساب بانکی را انتخاب کنید.");
    post({ date, desc: `وصول فاکتور بیمارستانی ${inv.no}`, source: { kind: "company-settle", id: inv.id }, costCenter: "surgery", lines: [{ moein: "010201", tafsili: `bank:${b.id}`, debit: a }, { ...partyAccount(inv.companyId), credit: a }] });
    inv.settled += a; inv.status = inv.settled === inv.net ? "settled" : "paid"; inv.settledAt = date; return inv;
  }
  const companyBalance = cid => balance(partyAccount(cid).moein, `party:${cid}`); // مثبت = طلب از شرکت، منفی = بدهی به شرکت

  // ── صرافی: واریز ریالی، تبدیل دلار (دلار به سنت)، خرید سکه، دریافت ──
  const coinTypes = ["تمام", "نیم", "ربع", "گرمی"];
  const exchange = xid => exchanges.find(x => x.id === xid) || fail("صرافی را انتخاب کنید.");
  const exRial = xid => balance("010103", `exchange:${xid}`);
  function exchangeOp(op) {
    const x = exchange(op.exchangeId); day(op.date, "تاریخ"); const o = { id: id("ex"), ...op, at: now() };
    if (op.kind === "deposit") { const a = pos(op.amount, "مبلغ واریز"), b = banks.find(y => y.id === op.bankId) || fail("حساب مبدأ را انتخاب کنید."); o.voucherId = post({ date: op.date, desc: `واریز به ${x.name}${o.ref ? " · " + o.ref : ""}`, source: { kind: "exchange", id: o.id }, costCenter: "finance", lines: [{ moein: "010103", tafsili: `exchange:${x.id}`, debit: a }, { moein: "010201", tafsili: `bank:${b.id}`, credit: a }] }).id; }
    else if (op.kind === "usd") { const a = pos(op.amount, "مبلغ تبدیل"), rate = pos(op.rate, "نرخ دلار (ریال)"); if (a > exRial(x.id)) fail(`ماندهٔ ریالی ${x.name} کافی نیست.`); o.usdCents = Math.round(a * 100 / rate); if (!o.usdCents) fail("مبلغ تبدیل کمتر از یک سنت است."); o.received = false; o.voucherId = post({ date: op.date, desc: `تبدیل به دلار نزد ${x.name} · نرخ ${rate}`, source: { kind: "exchange", id: o.id }, costCenter: "finance", lines: [{ moein: "010202", tafsili: `exchange:${x.id}`, debit: a }, { moein: "010103", tafsili: `exchange:${x.id}`, credit: a }] }).id; }
    else if (op.kind === "coin") { if (!coinTypes.includes(op.coinType)) fail("نوع سکه را انتخاب کنید."); const q = pos(op.qty, "تعداد"), u = pos(op.unitPrice, "قیمت واحد"), a = q * u; if (a > exRial(x.id)) fail(`ماندهٔ ریالی ${x.name} کافی نیست.`); Object.assign(o, { qty: q, unitPrice: u, amount: a, delivered: 0 }); o.voucherId = post({ date: op.date, desc: `خرید ${q} سکهٔ ${op.coinType} از ${x.name}`, source: { kind: "exchange", id: o.id }, costCenter: "finance", lines: [{ moein: "010110", tafsili: `exchange:${x.id}`, debit: a }, { moein: "010103", tafsili: `exchange:${x.id}`, credit: a }] }).id; }
    else fail("نوع عملیات صرافی معتبر نیست.");
    F.exOps.push(o); return o;
  }
  function exchangeReceive(oid, qty, receivedDate = today()) {
    const o = F.exOps.find(x => x.id === oid) || fail("عملیات پیدا نشد.");
    day(receivedDate,"تاریخ دریافت"); if (receivedDate < o.date) fail("تاریخ دریافت نمی‌تواند پیش از خرید باشد.");
    const ex = `exchange:${o.exchangeId}`;
    if (o.kind === "usd") {
      if (o.received) fail("دلار قبلاً کامل دریافت شده است.");
      const prior = o.deliveredCents || 0, q = qty == null ? o.usdCents - prior : Math.round(Number(qty) * 100);
      if (!Number.isSafeInteger(q) || q <= 0 || q + prior > o.usdCents) fail("مقدار دریافت بیشتر از مانده یا نامعتبر است.");
      const allocated = to => Math.round(o.amount * to / o.usdCents), value = allocated(prior + q) - allocated(prior);
      o.deliveredCents = prior + q; o.received = o.deliveredCents === o.usdCents; o.receivedAt = receivedDate;
      o.receiveVoucherId = post({ date: receivedDate, desc: `دریافت دلار از صرافی به صندوق ارزی · ${(q / 100).toFixed(2)} دلار`, source: { kind: "exchange", id: `${o.id}:receive:${o.deliveredCents}` }, costCenter: "finance", lines: [{ moein: "010202", tafsili: "box:box-fx", debit: value }, { moein: "010202", tafsili: ex, credit: value }] }).id; return o;
    }
    if (o.kind === "coin") {
      const q = pos(qty ?? o.qty - o.delivered, "تعداد تحویل"); if (o.delivered + q > o.qty) fail("تعداد تحویل بیشتر از خرید است.");
      o.delivered += q; o.receivedAt = receivedDate;
      post({ date: receivedDate, desc: `تحویل ${q} سکهٔ ${o.coinType} از صرافی`, source: { kind: "exchange", id: `${o.id}:deliver:${o.delivered}` }, costCenter: "finance", lines: [{ moein: "010110", tafsili: "box:gold", debit: q * o.unitPrice }, { moein: "010110", tafsili: ex, credit: q * o.unitPrice }] }); return o;
    }
    fail("این عملیات دریافت ندارد.");
  }

  // ── کنترل اتصال مالی جراحی (همان نتیجه‌های شیت): مشخصات، مالی، اقلام، حساب ناشناخته ──
  function surgeryControl() {
    return st.surgeries.filter(s => s.status !== "cancelled" && (s.status === "completed" || s.date <= today())).map(s => {
      const c = st.cases.find(x => x.id === s.caseId), issues = [], sy = s.finance && F.synced[`surgery-finance:${s.id}:${s.finance.at}`];
      if (s.status === "planned") issues.push("انجام عمل در پنل تأیید نشده");
      if (!s.type || !s.location) issues.push("مشخصات جراحی ناقص");
      if (!s.finance) issues.push("در مالی ثبت نشده");
      if (!s.doctorRecord) issues.push("اقلام مصرفی ثبت نشده");
      if (sy?.unmatched?.length) issues.push(`واریزی به حساب ناشناخته: ${sy.unmatched.join("، ")}`);
      if (sy?.error) issues.push(`ثبت خودکار انجام نشد: ${sy.error}`);
      if (s.status === "completed") { const price = Number(String(c?.room?.["قیمت"] || "").replace(/\D/g, "")); if (!price) issues.push("قیمت توافق عمل ثبت نشده"); else if (c && balance("010303", `party:${c.personId}`) > 0) issues.push(`واریزی ناقص: مانده ${balance("010303", `party:${c.personId}`)} ریال`); }
      return { surgery: s, personId: c?.personId, issues, status: issues.length ? issues[0] : "کامل" };
    });
  }
  function itemUsage() {
    const done = st.surgeries.filter(s => s.doctorRecord), out = {};
    for (const s of done) for (const it of s.doctorRecord.items || []) { const u = out[it.name] ||= { name: it.name, total: 0, patients: 0, max: 0 }; u.total += it.quantity; u.patients++; u.max = Math.max(u.max, it.quantity); }
    const team = {}; for (const s of done) for (const m of s.doctorRecord.members || []) team[m] = (team[m] || 0) + 1;
    return { surgeries: done.length, items: Object.values(out), team };
  }

  function postReceptionInvoice(r, inv, c, date) {
    const pid = c.personId; if (!inv.payable) return null; party(pid);
      const desk = /تنخواه/.test(inv.cashDesk) ? (/زیبایی|قاسمی/.test(inv.cashDesk) ? "petty-beauty" : "petty-clinic") : /ارزی/.test(inv.cashDesk) ? "box-fx" : "box-cash";
      const acct = (text, fallback) => { const a = resolveAccount(text); return a ? { moein: a.moein, tafsili: a.tafsili } : fallback; };
      const lines = [], add = (l, amt) => { if (amt > 0) lines.push({ ...l, debit: amt }); };
      add({ moein: desk.startsWith("petty") ? "010102" : "010101", tafsili: `box:${desk}`, desc: `نقدی · ${inv.cashDesk}` }, inv.cash);
      const terminal = posList.find(x => x.name === inv.terminal || x.id === inv.terminal) || (/زیبایی/.test(inv.terminal) ? posList[1] : /پذیرش|عمومی/.test(inv.terminal) ? posList[0] : null);
      const terminalAccount = terminal ? { moein: "010201", tafsili: `bank:${terminal.bankId}` } : acct(inv.terminal, { moein: "010301", tafsili: `unmatched:${inv.terminal || "کارتخوان نامشخص"}` });
      add({ ...terminalAccount, desc: `کارتخوان ${inv.terminal}${inv.cardRef ? ` · ${inv.cardRef}` : ""}` }, inv.card);
      add({ ...acct(inv.cardToCardAccount, { moein: "010301", tafsili: `unmatched:${inv.cardToCardAccount || "بانک نامشخص"}` }), desc: `کارت به کارت · ${inv.cardToCardAccount}${inv.cardToCardRef ? ` · ${inv.cardToCardRef}` : ""}` }, inv.cardToCard || 0);
      const cp = Math.min(inv.counterpartyPayment || 0, inv.remaining); add({ ...acct(inv.counterparty, { moein: "010301", tafsili: `unmatched:${inv.counterparty}` }), desc: `واریز به طرف حساب · ${inv.counterparty}` }, cp);
      add({ moein: "040102", tafsili: `party:${pid}`, desc: "مصرف ودیعه" }, inv.deposit);
      add({ moein: "010303", tafsili: `party:${pid}`, desc: inv.installment ? "بدهی / اقساط" : "مانده" }, inv.remaining - cp);
      lines.push({ moein: "070101", tafsili: `section:${c.service}`, credit: inv.payable, desc: "درآمد پذیرش (پس از تخفیف)" });
      return post({ date, desc: `پذیرش · ${inv.note || c.service}`, source: { kind: "reception", id: r.id }, costCenter: c.service === "beauty" ? "beauty" : c.service === "ampoule" ? "ampoule" : "clinic", lines }).id;
  }
  function correctReceptionInvoice({ receptionId, invoice, reason, date = today(), actor, expectedVoucher }) {
    const r = st.receptions.find(x => x.id === receptionId);
    const c = r && st.cases.find(x => x.id === r.caseId);
    if (!c || !["surgery","beauty","ampoule"].includes(c.service) || r.importedHistorical || !r.invoice) fail("این صورتحساب پذیرش در پنل قابل اصلاح نیست.");
    if (F.bills.some(b => b.appointmentId === r.appointmentId)) fail("برای این نوبت سند صندوق جدا صادر شده است.");
    if (!String(reason || "").trim() || !String(actor || "").trim()) fail("علت اصلاح و ثبت‌کننده لازم است.");
    const active = F.vouchers.filter(v => v.source?.kind === "reception" && v.source.id === r.id && v.status === "active");
    if (active.length > 1 || (active[0]?.id || "") !== expectedVoucher) fail("سند تغییر کرده یا چند سند فعال دارد؛ صفحه را تازه کنید یا به حسابداری ارجاع دهید.");
    const next = d.computeInvoice(invoice);
    if (!next.payable) fail("برای لغو کامل صورتحساب از مسیر ابطال حسابداری استفاده کنید.");
    const previous = r.invoice;
    if (JSON.stringify(next) === JSON.stringify(previous)) fail("مبلغ یا مقصد پرداخت را تغییر دهید.");
    const previousId = active[0]?.id;
    const reversalId = previousId ? voidVoucher(previousId, String(reason).trim(), date).id : null;
    const voucherId = postReceptionInvoice(r, next, c, date);
    (r.invoiceHistory ||= []).push({ invoice: previous, voucherId: previousId, reversalId, reason: String(reason).trim(), at: now(), by: actor });
    r.invoice = next;
    F.synced[`reception-invoice:${r.id}`] = voucherId;
    return { voucherId, reversalId };
  }

  // ── همگام‌سازی با بقیهٔ پرتال (یک‌بار برای هر رکورد) ─────────────────
  function sync() {
    // صدور سند فقط در نشستی که همهٔ اسناد مالی را می‌بیند؛ نقشی که اسناد را نمی‌بیند (مثل اتاق قوتی) سند تکراری با شمارهٔ اشتباه می‌ساخت.
    if (typeof session === "object" && !session.demo && session.user && typeof can === "function" && !can("fin") && !can("finance-p") && !can("fin-reception")) return 0;
    let n = 0; const once = (key, fn) => { if (F.synced[key]) return; const auto = globalThis.clinicAuto || (k => f => f()); try { F.synced[key] = auto(key)(fn) || true; n++; } catch (e) { F.synced[key] = { error: e.message }; } };
    const cases = new Map(st.cases.map(c => [c.id, c]));
    const appts = new Map(st.appointments.map(a => [a.id, a]));
    const billed = new Set(F.bills.map(b => b.appointmentId).filter(Boolean));
    const priorKeys = new Set(Object.keys(F.synced).filter(k => k.startsWith("surgery-finance:") && F.synced[k]?.hasPosting));
    const posted = new Set(F.vouchers.filter(v => ["surgery-finance","surgery-receipt"].includes(v.source?.kind)).map(v => v.source.id));
    const alreadyIssued = new Set(Object.values(F.synced).filter(v => typeof v === "string"));
    for (const s of st.surgeries) if (s.finance) once(`surgery-finance:${s.id}:${s.finance.at}`, () => tx(() => {
      const currentKey = `surgery-finance:${s.id}:${s.finance.at}`;
      const oldVersions = s.financeHistory || [];
      const oldKeys = oldVersions.map(x => `surgery-finance:${s.id}:${x.at}`).filter(k => k !== currentKey);
      const c = cases.get(s.caseId), pid = c?.personId, fin = s.finance, lines = [], unmatched = [];
      if (!pid) fail("پروندهٔ بیمار برای صدور سند عمل پیدا نشد.");
      const postedChequeIds = new Set(F.vouchers.filter(v => v.source?.kind === "surgery-cheque").map(v => v.source.id));
      const priorCheque = oldVersions.some(x => (x.cheques || []).some(ch => F.cheques.some(q => q.partyId === pid && q.bank === ch.bank && q.no === ch.number && postedChequeIds.has(q.id))));
      if (posted.has(s.id) || priorCheque || oldKeys.some(k => priorKeys.has(k) || F.synced[k]?.voucher && F.synced[k].voucher !== "no-cost"))
        fail("مالی این عمل قبلاً سند دارد؛ این نسخه دوباره سند نمی‌خورد. اصلاح را با حسابداری پیگیری کنید.");
      const hosp = parties.find(p => p.hospital === s.location)?.id || "hospital-1";
      // هر ردیف دو اثر دارد (مثل شیت «ثبت واریزی»): هزینه نزد طرف حساب، و واریزی بیمار به «حساب دریافت‌کننده».
      // تجهیزات: هزینه فقط از مصرف انبار اتاق عمل (کارتریج، لیگاشور…) ثبت می‌شود تا دوبار شمرده نشود؛ ردیف تجهیزات فقط واریزی بیمار است.
      // اتاق عمل (اور): خدمت هر عمل است؛ هزینه نزد کادر/بیمارستان + واریزی بیمار.
      // چک‌های عمل (مدیر، ۱۴۰۵/۰۹/۲۹): هر ردیف اور یا تجهیزات می‌تواند چک باشد (بخشی نقدی یا طرف حساب، باقی چک).
      // هر چک در «چک‌های دریافتی» ثبت می‌شود و جمع چک‌ها یک‌جا به «اسناد در جریان وصول» (۰۱۰۴۰۲) می‌رود.
      const chequeRows = [];
      const row = (amount, accText, costName, cpText, fallback, label, withCost = true, chq = null) => {
        const cp = resolveAccount(cpText), cpAcc = cp?.key.startsWith("party:") ? cp : { ...partyAccount(fallback) };
        if (withCost) lines.push({ moein: expenseCode(costName), debit: amount, desc: label }, { moein: cpAcc.moein, tafsili: cpAcc.tafsili, credit: amount, desc: cpText || "" });
        if (norm(accText) === "چک") { if (chq?.number) chequeRows.push({ ...chq, amount, label }); return; }
        const r = accText ? resolveAccount(accText) : cpAcc;
        if (!r) unmatched.push(accText);
        // واریزی بیمار به حساب دریافت‌کننده، از بدهی بیمار کم می‌شود (درآمد = قیمت توافق، در تأیید انجام عمل).
        lines.push({ ...(r ? { moein: r.moein, tafsili: r.tafsili } : { moein: "010301", tafsili: `unmatched:${norm(accText)}` }), debit: amount, desc: `واریزی بیمار · ${label}` }, { ...partyAccount(pid), credit: amount });
      };
      const chqOf = r => r.check && String(r.checkNumber || "").trim() ? { number: r.checkNumber, bank: r.checkBank, dueDate: r.checkDate } : null;
      for (const r of fin.equipmentPayments || []) if (r.amount) row(r.amount, r.check ? "چک" : r.account || r.counterparty, "هزینهٔ تجهیزات عمل", r.counterparty, "supplier-1", "تجهیزات", false, chqOf(r));
      for (const r of fin.roomPayments || []) if (r.amount) row(r.amount, r.check ? "چک" : r.account || r.counterparty, "هزینهٔ اتاق عمل", r.counterparty, "or-team", "اتاق عمل (اور)", true, chqOf(r));
      if (fin.hospitalDebt) lines.push({ moein: expenseCode("هزینهٔ بیمارستان"), debit: fin.hospitalDebt }, { ...partyAccount(hosp), credit: fin.hospitalDebt });
      const v = lines.length ? post({ date: s.date, desc: `مالی عمل ${party(pid).name} · هزینه‌ها و واریزی`, source: { kind: "surgery-finance", id: s.id }, costCenter: "surgery", lines }) : null;
      const allCheques = [...chequeRows, ...(fin.cheques || []).filter(ch => ch.amount).map(ch => ({ ...ch, label: "بخش چک‌ها" }))];
      if (allCheques.length) {
        const regs = allCheques.map(ch => { const cq = registerCheque({ direction: "in", no: ch.number, bank: ch.bank, amount: ch.amount, dueDate: ch.dueDate, partyId: pid, origin: "surgery" }); cq.status = "collecting"; cq.section = ch.label; cq.history.push({ from: "received", to: "collecting", at: now(), note: `چک عمل · ${ch.label}` }); return cq; });
        const total = regs.reduce((n, c) => n + c.amount, 0);
        post({ date: s.date, desc: `چک‌های دریافتی عمل ${party(pid).name} · ${regs.length.toLocaleString("fa-IR")} چک`, source: { kind: "surgery-cheque", id: regs[0].id }, costCenter: "surgery",
          lines: [...regs.map(c => ({ moein: "010402", tafsili: `cheque:${c.id}`, debit: c.amount, desc: `چک ${c.no} · ${c.section}` })), { ...partyAccount(pid), credit: total, desc: "جمع چک‌های عمل" }] });
      }
      for (const r of fin.receipts || []) { const b = resolveAccount(r.bank); if (!b) unmatched.push(r.bank); post({ date: r.date || s.date, desc: `دریافت بانکی عمل ${party(pid).name}`, source: { kind: "surgery-receipt", id: s.id }, costCenter: "surgery", lines: [{ ...(b ? { moein: b.moein, tafsili: b.tafsili } : { moein: "010301", tafsili: `unmatched:${norm(r.bank)}` }), debit: r.amount }, { ...partyAccount(pid), credit: r.amount }] }); }
      return { voucher: v?.id || "no-cost", unmatched, hasPosting: !!(v || allCheques.length || fin.receipts?.length) };
    })());
    // درآمد عمل = قیمت توافق اتاق قوتی، یک بار در تأیید انجام عمل؛ بیمار به همین مبلغ بدهکار می‌شود.
    // صورتحساب فرم پذیرش (مثل بلوک مالی پذیرش CRM) بی‌واسطهٔ صندوق وارد دفتر می‌شود؛ پذیرش‌های تاریخی واردشده نه.
    for (const r of st.receptions.filter(r => r.invoice && !r.importedHistorical && !billed.has(r.appointmentId))) once(`reception-invoice:${r.id}`, () => {
      if (!cases.has(r.caseId)) return true;
      return postReceptionInvoice(r, r.invoice, cases.get(r.caseId), appts.get(r.appointmentId)?.date || String(r.at || now()).slice(0, 10));
    });
    for (const s of st.surgeries.filter(s => s.status === "completed" && !s.importedHistorical)) once(`surgery-revenue:${s.id}`, () => { const c = st.cases.find(x => x.id === s.caseId), price = Number(String(c?.room?.["قیمت"] || "").replace(/\D/g, "")); if (!price) return "no-price"; return post({ date: s.actualDate || s.date, desc: `درآمد عمل ${s.type || ""} · ${party(c.personId).name}`, source: { kind: "surgery-revenue", id: s.id }, costCenter: "surgery", lines: [{ ...partyAccount(c.personId), debit: price }, { moein: "070102", tafsili: `party:${c.personId}`, credit: price }] }).id; });
    for (const s of st.surgeries.filter(s => s.doctorRecord?.items && !s.importedHistorical)) for (const [i, it] of s.doctorRecord.items.entries()) once(`or-item:${s.id}:${i}`, () => { const p = products.find(p => p.name === it.name); if (!p) return "not-stocked"; return stockOut({ productId: p.id, warehouseId: "wh-or", qty: it.quantity || 1, date: s.actualDate || s.date, source: { kind: "or-use", id: s.id }, costCenter: "surgery", negativeOk: true, note: s.doctorRecord.team ? `کادر: ${s.doctorRecord.team}` : "" }).id; });
    // تزریق: اسپارتینا به میلی‌گرمِ همان دوز از کالای میلی‌گرمی؛ مونجارو یک قلم از کالای همان دوز.
    for (const c of st.cases) for (const dose of c.doses || []) once(`dose:${dose.id}`, () => {
      const mg = Number(dose.dose), sp = /اسپارتینا/.test(dose.medicine);
      const p = sp ? product("p-spartina-cc") : /مونجارو/.test(dose.medicine) ? products.find(x => x.id === `p-mounjaro-${String(mg).replace(".", "")}`) || fail(`مونجارو با دوز ${mg} در انبار تعریف نشده است.`) : null;
      if (!p) fail("داروی تزریق به کالای انبار وصل نشده است.");
      if (sp && !(mg > 0)) fail("دوز اسپارتینا (میلی‌گرم) ثبت نشده است.");
      const qty = sp ? mg : 1;
      const prior = F.issues.find(i => i.caseId === c.id && i.date === dose.date && i.costCenter === "ampoule" && i.lines.some(l => l.productId === p.id && l.qty === qty) && !alreadyIssued.has(i.id));
      if (prior) { alreadyIssued.add(prior.id); return prior.id; }
      return api.stockOut({ productId: p.id, warehouseId: "wh-central", qty, date: dose.date, source: { kind: "ampoule-dose", id: dose.id }, costCenter: "ampoule", negativeOk: true }).id; });
    for (const pp of st.productPurchases || []) once(`purchase:${pp.id}`, () => { const c = cases.get(pp.caseId), p = products.find(x => x.name === pp.product) || products.find(x => x.id === "p-other"); return api.saveFactor({ type: "sale", date: pp.date, partyId: c.personId, costCenter: "clinic", lines: [{ productId: p.id, qty: pp.quantity, warehouseId: "wh-clinic" }], desc: `فروش در پشتیبانی · ${pp.owner}`, source: { kind: "support-purchase", id: pp.id } }).id; });
    return n;
  }
  // کسری انبار: مصرفی که ثبت شده ولی خریدش ثبت نشده (فاکتور خرید یا حواله لازم است).
  const negativeStock = () => products.flatMap(p => warehouses.map(w => ({ product: p, warehouse: w, qty: stock(p.id, w.id) }))).filter(x => x.qty < 0);
  const syncErrors = () => Object.entries(F.synced).filter(([, v]) => v?.error).map(([k, v]) => ({ key: k, error: v.error }));

  // موجودی اول دوره (انبارگردانی اولیه) برای دمو
  (function opening() {
    const t = today(); const put = (pid, wid, q) => stockIn({ productId: pid, warehouseId: wid, qty: q, unitCost: product(pid).buyPrice, date: t, source: { kind: "opening", id: "" } });
    for (const [pid, wid, q] of [["p-prp-kit", "wh-beauty", 6], ["p-tube", "wh-beauty", 20], ["p-needle-30", "wh-beauty", 40], ["p-needle-30", "wh-clinic", 40], ["p-gloves", "wh-beauty", 30], ["p-gloves", "wh-clinic", 30], ["p-botox", "wh-beauty", 4], ["p-ligasure", "wh-or", 10], ["p-stapler", "wh-or", 3], ["p-cart-blue", "wh-or", 40], ["p-cart-gold", "wh-or", 10], ["p-tray", "wh-or", 4], ["p-spartina-25", "wh-ampoule", 10], ["p-mounjaro-5", "wh-ampoule", 8], ["p-protein", "wh-clinic", 12], ["p-whey", "wh-clinic", 8], ["p-multi", "wh-clinic", 15], ["p-calcium", "wh-clinic", 15], ["p-other", "wh-clinic", 10], ["p-hernia-belt", "wh-clinic", 4], ["p-protein", "wh-central", 20]]) put(pid, wid, q);
    const value = F.moves.reduce((s, m) => s + m.qty * m.unitCost, 0);
    post({ date: t, desc: "موجودی اول دوره (انبارگردانی اولیه)", source: { kind: "opening", id: "" }, costCenter: "warehouse", lines: [...F.moves.map(m=>({moein:"010501",tafsili:`product:${m.productId}`,debit:m.qty*m.unitCost})), { moein: "050101", credit: value, desc: "موجودی اول دوره (سرمایه)" }] });
  })();

  // هر ثبت «همه یا هیچ»: اگر جایی خطا داد، همهٔ تغییرهای همان ثبت برمی‌گردد (چک، سند، قسط، حرکت انبار).
  const KEYS = ["vouchers", "receipts", "costs", "transfers", "cheques", "chequebooks", "deposits", "installments", "bills", "factors", "fixedAssets", "moves", "whTransfers", "counts", "companyInvoices", "exOps", "issues", "payrollRuns"];
  const tx = fn => (...args) => {
    const snap = { seq: F.seq, years: fiscalYears.map(y => y.lastRefNo), fest: festivals.map(f => f.used), data: Object.fromEntries(KEYS.map(k => [k, JSON.parse(JSON.stringify(F[k]))])) };
    try { return fn(...args); } catch (e) { F.seq = snap.seq; fiscalYears.forEach((y, i) => { y.lastRefNo = snap.years[i]; }); festivals.forEach((f, i) => { f.used = snap.fest[i]; }); for (const k of KEYS) { const byId = new Map(F[k].map(o => [o.id, o])); F[k].length = 0; for (const saved of snap.data[k]) { const o = byId.get(saved.id); if (o) { for (const key of Object.keys(o)) delete o[key]; Object.assign(o, saved); F[k].push(o); } else F[k].push(saved); } } throw e; }
  };
  const api0 = { settings: F.settings, data: F, accounts, groups, selectableExpenses, fiscalYears, costCenters, boxes, banks, posList, holderKinds, saveBank, exchanges, coinTypes, exchangeOp, exchangeReceive, exRial, receivingAccounts, resolveAccount, invoiceStatus, companyCalc, saveCompanyInvoice, settleCompanyInvoice, companyBalance, surgeryControl, itemUsage, negativeStock, setWalletHook: h => { F.walletHook = h; }, parties, partyTypes, party, saveParty, updateParty, setPartyActive, tafsiliName, sections, services, insurances, festivals, doctorShares, referrerShares, warehouses, warehouseKey, products, productsAt, saveProduct, lastPurchasePrice, packages, methods, chequeStatus, transitions, factorTypes,
    post, voidVoucher, manualVoucher, balance, journal, saveReceipt, saveCost, reviewPetty, saveTransfer, voidRecord, replaceRecord, voidAny, addChequebook, registerCheque, chequeAction, dueCheques, overdueCheques, depositFree, saveDeposit, requestRefund, decideRefund, saveInstallments,
    saveService, saveFixedAsset, serviceMaterials, computeBill, saveBill, correctReceptionInvoice, stock, avgCost, stockIn, stockOut, saveFactor, saveWhTransfer, saveStockCount, saveIssue, attachChequeFile, setStandardUse, postPayroll, payPayroll, staffParty, sync, syncErrors };
  const writes = ["post", "voidVoucher", "manualVoucher", "saveReceipt", "saveCost", "reviewPetty", "saveTransfer", "voidRecord", "replaceRecord", "voidAny", "addChequebook", "registerCheque", "chequeAction", "saveDeposit", "requestRefund", "decideRefund", "saveInstallments", "saveBill", "correctReceptionInvoice", "saveFixedAsset", "stockIn", "stockOut", "saveFactor", "saveWhTransfer", "saveIssue", "attachChequeFile", "setStandardUse", "postPayroll", "payPayroll", "saveStockCount", "saveCompanyInvoice", "settleCompanyInvoice", "exchangeOp", "exchangeReceive"];
  const api = { ...api0, get data() { return F; }, withReceptionIssue: tx((input, admit) => {
    const issue = saveIssue(input);
    const reception = admit();
    issue.caseId = reception.caseId;
    reception.issueId = issue.id;
    return reception;
  }) };
  for (const k of writes) api[k] = tx(api0[k]);
  api.prepareReceptionCorrection = input => {
    const r = st.receptions.find(x => x.id === input.receptionId);
    if (!r) fail("پذیرش پیدا نشد.");
    const saved = {...r, invoiceHistory:r.invoiceHistory?.slice()}, key = `reception-invoice:${r.id}`, previous = F.synced[key];
    const stop = {}; let changes;
    try {
      tx(() => {
        const run = globalThis.clinicAuto || (_key => fn => fn());
        const {voucherId,reversalId} = run(`reception-correction:${input.receptionId}:${input.expectedVoucher || "first"}`)(() => correctReceptionInvoice(input));
        changes = [{c:"demo.state.receptions",id:r.id,d:JSON.parse(JSON.stringify(r))},{c:"fin.synced",id:key,d:voucherId},
          ...[input.expectedVoucher,reversalId,voucherId].filter(Boolean).map(id=>({c:"fin.vouchers",id,d:{...F.vouchers.find(v=>v.id===id)}}))];
        throw stop;
      })();
    } catch (e) { if (e !== stop) throw e; }
    finally {
      r.invoice=saved.invoice;
      if (saved.invoiceHistory) r.invoiceHistory=saved.invoiceHistory; else delete r.invoiceHistory;
      if (previous !== undefined) F.synced[key]=previous; else delete F.synced[key];
    }
    return changes;
  };
  F.api = api; return api;
}
// END FINANCE MODEL
