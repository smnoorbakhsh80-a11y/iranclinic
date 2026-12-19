"use strict";
// کنترل و حسابرسی مالی (فاز F4: موارد ۱۰، ۲۱، ۲۵) و برگه‌های خزانه و مصرف استاندارد (F5: موارد ۱۵ و ۱۹) در «گزارش‌های جامع».
// قاعده‌ها: هر کنترل «قبول/رد» با تعداد و ریز موارد؛ بحرانی = خطای ثبت یا ریسک از دست رفتن وجه، بااهمیت = نیازمند بررسی.
// فقط می‌خواند؛ هیچ سندی نمی‌سازد یا عوض نمی‌کند. «ثبت نشده» یعنی داده نیست، نه صفر.

const FC_DAY = 864e5, fcDays = (a, b) => Math.round((Date.parse(String(b).slice(0, 10)) - Date.parse(String(a).slice(0, 10))) / FC_DAY);
const fcVno = v => v ? faDigits(v.fixedNo) : "—";
const fcAcc = code => fin.accounts.find(a => a.code === code)?.name || code;
const fcActive = s => fin.data.vouchers.filter(v => v.status !== "void" && v.source?.kind !== "void" && (!s || (inRange(v.date, s) && vtypeOk(v, s))));
const fcWeekday = iso => new Date(`${iso}T12:00:00Z`).getUTCDay(); // ۵ = جمعه

// ── ۱۰. کنترل همهٔ اسناد ────────────────────────────────────────
// هر کنترل: { code, level, area, title, items: [{ date, v, text }] }؛ مورد خالی = قبول.
function fcControls(s) {
  const vs = fcActive(s), out = [], add = (code, level, area, title, items, hint = "") => out.push({ code, level, area, title, items, hint });
  const it = (v, text, date) => ({ date: date || v?.date || "", v, text });
  add("C01", "بحرانی", "اسناد", "سند نامتوازن", vs.filter(v => v.lines.reduce((t, l) => t + (l.debit || 0) - (l.credit || 0), 0) !== 0).map(v => it(v, v.desc)));
  add("C02", "بحرانی", "دریافت", "واریزی به حساب ناشناخته", vs.flatMap(v => v.lines.filter(l => String(l.tafsili).startsWith("unmatched:")).map(l => it(v, `${l.tafsili.slice(10) || "بی‌نام"} · ${frMoney(l.debit || l.credit)}`))), "عنوان حساب را در «تعاریف پایه / صندوق و بانک» تعریف کنید.");
  add("C03", "بحرانی", "ثبت خودکار", "ثبت خودکار ناموفق", fin.syncErrors().map(e => it(null, `${e.key} · ${e.error}`, "")));
  const neg = [...fin.boxes.map(b => [b, b.kind === "petty" ? "010102" : "010101", `box:${b.id}`]), ...fin.banks.map(b => [b, "010201", `bank:${b.id}`])].map(([b, m, t]) => [b, fin.balance(m, t)]).filter(([, n]) => n < 0);
  add("C04", "بحرانی", "صندوق و بانک", "ماندهٔ منفی صندوق، تنخواه یا بانک", neg.map(([b, n]) => it(null, `${fin.banks.includes(b) ? bankLabel(b) : b.name} · ${frMoney(n)}`, "")), "دریافت ثبت‌نشده یا پرداخت اضافه؛ با صورتحساب بانک یا شمارش صندوق تطبیق دهید.");
  // سند تکراری محتمل: همان روز، همان مبلغ، همان طرف حساب، دو منبع متفاوت (دستی، هزینه، دریافت).
  const key = v => `${v.date}|${v.total}|${v.lines.map(l => l.tafsili).filter(t => t.startsWith("party:") || t.startsWith("bank:") || t.startsWith("box:")).sort().join(",")}`, seen = new Map();
  for (const v of vs.filter(v => ["manual", "cost", "receipt", "transfer"].includes(v.source?.kind))) { const k = key(v); seen.set(k, [...(seen.get(k) || []), v]); }
  add("C05", "بحرانی", "اسناد", "سند تکراری محتمل (همان روز، مبلغ و طرف حساب)", [...seen.values()].filter(g => g.length > 1).map(g => it(g[0], `اسناد ${g.map(fcVno).join("، ")} · ${frMoney(g[0].total)}`)));
  // تفکیک وظایف: تأییدکنندهٔ تنخواه همان ثبت‌کننده نباشد.
  add("C06", "بحرانی", "تفکیک وظایف", "تنخواهی که ثبت‌کننده و تأییدکننده‌اش یکی است", fin.data.costs.filter(c => c.approval?.status === "approved" && c.approval.by && c.approval.by === c.by).map(c => it(fin.data.vouchers.find(v => v.id === c.voucherId), c.desc || "", c.date)));
  const cap = fin.settings.maxDiscountPercent ?? 10;
  add("C07", "بحرانی", "تخفیف", `تخفیف بیش از ${faDigits(cap)}٪ بدون تأیید مدیر`, fin.data.bills.filter(b => !b.importedHistorical && (s ? inRange(b.date, s) : true) && b.gross && ((b.center || 0) + (b.fromDoctor || 0)) > b.gross * cap / 100 && !b.discountApprovedBy).map(b => it(null, `${person(b.patientId)} · ${frMoney((b.center || 0) + (b.fromDoctor || 0))} از ${frMoney(b.gross)}`, b.date)));
  add("C08", "بااهمیت", "اسناد", "سند با تاریخ آینده", vs.filter(v => v.date > todayISO).map(v => it(v, v.desc)));
  add("C09", "بااهمیت", "اسناد", "ثبت با تأخیر بیش از ۷ روز", vs.filter(v => v.at && fcDays(v.date, v.at) > 7).map(v => it(v, `${faDigits(fcDays(v.date, v.at))} روز بعد · ${v.desc}`)), "سند عقب‌تاریخ؛ علت را بپرسید.");
  add("C10", "بااهمیت", "اسناد", "سند دستی", vs.filter(v => v.source?.kind === "manual").map(v => it(v, `${v.desc || "بدون شرح"} · ${v.createdBy || "ثبت‌کننده نامعلوم"}`)), "همهٔ اسناد دستی باید یک‌بار توسط مدیر مالی دیده شوند.");
  add("C11", "بااهمیت", "اسناد", "هزینه بدون مرکز هزینه", vs.filter(v => !v.costCenter && v.lines.some(l => l.moein.startsWith("06") && l.debit)).map(v => it(v, v.desc)));
  const misc = fin.accounts.find(a => a.name === "متفرقه")?.code;
  add("C12", "بااهمیت", "هزینه", "هزینهٔ «متفرقه» بیش از ۱۰ میلیون ریال", vs.flatMap(v => v.lines.filter(l => l.moein === misc && (l.debit || 0) > 10_000_000).map(l => it(v, `${frMoney(l.debit)} · ${v.desc}`))), "حساب درست را انتخاب کنید؛ متفرقه گزارش هزینه را کور می‌کند.");
  add("C13", "بااهمیت", "اسناد", "مبلغ گرد بزرگ در سند دستی یا هزینه (۱۰۰ میلیون ریال به بالا)", vs.filter(v => ["manual", "cost"].includes(v.source?.kind) && v.total >= 100_000_000 && v.total % 10_000_000 === 0).map(v => it(v, `${frMoney(v.total)} · ${v.desc}`)));
  add("C14", "بااهمیت", "اسناد", "ثبت در روز جمعه", vs.filter(v => fcWeekday(v.date) === 5 && ["manual", "cost", "receipt"].includes(v.source?.kind)).map(v => it(v, v.desc)));
  add("C15", "بااهمیت", "تنخواه", "تنخواه منتظر تأیید بیش از ۷ روز", fin.data.costs.filter(c => c.approval?.status === "pending" && fcDays(c.date, todayISO) > 7).map(c => it(null, `${c.desc || ""} · ${frMoney(c.total)}`, c.date)));
  add("C16", "بااهمیت", "چک", "چک سررسیدگذشته بدون وصول یا برگشت", fin.data.cheques.filter(c => ["received", "collecting", "issued"].includes(c.status) && c.dueDate && c.dueDate < todayISO).map(c => it(null, `چک ${faDigits(c.no)} · ${frMoney(c.amount)} · ${c.partyId ? partyName(c.partyId) : ""}`, c.dueDate)));
  add("C17", "بااهمیت", "انبار", "کسری انبار (مصرف بیش از خرید ثبت‌شده)", fin.negativeStock().map(x => it(null, `${x.product.name} · ${x.warehouse.name} · ${faDigits(x.qty)}`, "")));
  add("C18", "بااهمیت", "عمل", "عمل با ایراد مالی (بدون مالی، قیمت یا اقلام)", fin.surgeryControl().filter(c => c.issues.length && (!s || inRange(c.surgery.actualDate || c.surgery.date, s))).map(c => it(null, `${person(c.personId)} · ${c.issues.join("، ")}`, c.surgery.actualDate || c.surgery.date)));
  add("C19", "بااهمیت", "طرف حساب", "پیش‌پرداخت به تأمین‌کننده یا پزشک (طرف حساب بدهکار)", frPartyRows(s || {}).rows.filter(r => r.balance > 0 && ["company", "doctor", "personnel", "assistant"].includes(r.type)).map(r => it(null, `${r.name} · ${frMoney(r.balance)}`, r.last)));
  add("C20", "بااهمیت", "اقساط", "قسط معوق بیش از ۳۰ روز", frOverdueRows(todayISO).filter(r => r.level === "بحرانی").map(r => it(null, `${r.name} · ${frMoney(r.rest)} · ${faDigits(r.days)} روز`, r.dueDate)));
  return out;
}
// شناسهٔ اسنادی که حداقل یک کنترل بحرانی یا بااهمیت دارند (برای علامت در «اسناد و دفتر روزنامه»).
function fcVoucherFlags() { const m = new Map(); for (const c of fcControls(null)) for (const i of c.items) if (i.v) { const x = m.get(i.v.id) || []; x.push(`${c.level}: ${c.title}`); m.set(i.v.id, x); } return m; }
function renderFcControls(root, s, bar) {
  const all = fcControls(s), level = s.level || "";
  bar.append(selectFilter("سطح", [["", "همه"], ["بحرانی", "بحرانی"], ["بااهمیت", "بااهمیت"]], level, v => { s.level = v; s.open = null; rerenderFin(); }));
  const list = all.filter(c => !level || c.level === level), failed = list.filter(c => c.items.length);
  bar.append(action("خروجی اکسل", () => finDownload("کنترل-اسناد", [{ name: "کنترل‌ها", headers: ["کد", "سطح", "حوزه", "کنترل", "نتیجه", "تعداد"], rows: list.map(c => [c.code, c.level, c.area, c.title, c.items.length ? "رد" : "قبول", c.items.length]) }, { name: "موارد", headers: ["کد", "کنترل", "تاریخ", "سند", "شرح"], rows: list.flatMap(c => c.items.map(i => [c.code, c.title, i.date ? sheetDate(i.date) : "", i.v ? i.v.fixedNo : "", i.text])) }])));
  frCards(root, [["کنترل اجراشده", faDigits(list.length), `بر ${faDigits(fcActive(s).length)} سند فعال در بازه`], ["رد: بحرانی", faDigits(failed.filter(c => c.level === "بحرانی").length), `${faDigits(failed.filter(c => c.level === "بحرانی").reduce((n, c) => n + c.items.length, 0))} مورد`], ["رد: بااهمیت", faDigits(failed.filter(c => c.level === "بااهمیت").length), `${faDigits(failed.filter(c => c.level === "بااهمیت").reduce((n, c) => n + c.items.length, 0))} مورد`], ["قبول", faDigits(list.length - failed.length), "بدون مورد"]]);
  root.append(el("p", "اسناد CRM و پذیرش‌های تاریخی وارد دفتر پنل نشده‌اند و در این کنترل‌ها نیستند؛ تحلیلشان در برگهٔ «تحلیل اسناد و فرایندها» است. روی هر کنترل ردشده بزنید تا موارد باز شود.", "muted"));
  const rows = list.sort((a, b) => (b.items.length > 0) - (a.items.length > 0) || (a.level === "بحرانی" ? -1 : 1) - (b.level === "بحرانی" ? -1 : 1) || a.code.localeCompare(b.code));
  const body = frTable(root, "", ["کد", "سطح", "حوزه", "کنترل", "نتیجه", "تعداد", "راهنما"], rows.map(c => ({ c, cells: [c.code, tagOf([c.level, c.level === "بحرانی" ? "cc-tag-due" : "cc-tag-follow"]), c.area, c.title, tagOf(c.items.length ? ["رد", "map-missing"] : ["قبول", "success"]), faDigits(c.items.length), c.hint || "—"] })), "", row => { if (!row.c.items.length) return; s.open = s.open === row.c.code ? null : row.c.code; rerenderFin(); });
  const i = rows.findIndex(c => c.code === s.open); if (i >= 0) { const c = rows[i], tr = el("tr", undefined, "fr-drill"), td = el("td"); td.colSpan = 7; tr.append(td); body.children[i].after(tr); body.children[i].setAttribute("aria-expanded", "true");
    frTable(td, `${c.code} · ${c.title}`, ["تاریخ", "سند", "شرح"], c.items.slice(0, 300).map(x => ({ cells: [x.date ? jalaliText(x.date) : "—", x.v ? fcVno(x.v) : "—", x.text] })), ""); if (c.items.length > 300) td.append(el("p", `${faDigits(c.items.length - 300)} مورد دیگر در خروجی اکسل.`, "muted")); }
}

// ── ۲۱. تطبیق مکانیزه در پایان دوره: دفتر کل در برابر هر زیرسیستم ──────────
function fcReconRows(s) {
  const to = s.to || todayISO, upTo = j => j.voucher.status !== "void" && j.voucher.date <= to, J = fin.journal().filter(upTo);
  const gl = (pred, nature = "debit") => J.filter(j => pred(j)).reduce((n, j) => n + (nature === "debit" ? (j.debit || 0) - (j.credit || 0) : (j.credit || 0) - (j.debit || 0)), 0);
  const rows = [], add = (area, title, glv, sub, note = "") => rows.push({ area, title, gl: glv, sub, diff: glv === null || sub === null ? null : glv - sub, note });
  const chIn = fin.data.cheques.filter(c => c.direction === "in" && ["received", "collecting"].includes(c.status));
  add("چک", "چک‌های دریافتی نزد صندوق و در جریان وصول", gl(j => ["010401", "010402"].includes(j.moein)), chIn.reduce((n, c) => n + c.amount, 0), "دفتر: معین ۰۱۰۴۰۱ و ۰۱۰۴۰۲ · زیرسیستم: دفتر چک‌ها");
  add("چک", "چک‌های پرداختنی", gl(j => j.moein === "040101", "credit"), fin.data.cheques.filter(c => c.direction === "out" && c.status === "issued").reduce((n, c) => n + c.amount, 0), "دفتر: معین ۰۴۰۱۰۱");
  add("ودیعه", "ودیعهٔ آزاد بیماران", gl(j => j.moein === "040102", "credit"), fin.data.deposits.reduce((n, d) => n + fin.depositFree(d), 0), "دفتر: معین ۰۴۰۱۰۲ · زیرسیستم: ودیعه‌ها منهای مصرف و عودت");
  const stockValue = fin.data.moves.filter(m => m.date <= to).reduce((n, m) => n + (m.qty > 0 ? m.qty * m.unitCost : -(m.cost || 0)), 0);
  add("انبار", "موجودی کالا", gl(j => j.moein === "010501"), stockValue, "دفتر: معین ۰۱۰۵۰۱ · زیرسیستم: ارزش ورود منهای بهای خروج همهٔ انبارها");
  add("اقساط", "اقساط باز بیماران در برابر بدهی بیماران", gl(j => j.moein === "010303"), fin.data.installments.filter(i => i.status !== "paid").reduce((n, i) => n + i.amount - (i.paid || 0), 0), "قسط باز نباید از بدهی بیمار بیشتر باشد؛ تفاوت مثبت = بدهی بدون برنامهٔ قسط");
  add("حقوق", "حقوق پرداختنی", gl(j => j.moein === "040104", "credit"), (fin.data.payrollRuns || []).flatMap(r => r.rows).reduce((n, r) => n + r.net - r.paid, 0), "دفتر: معین ۰۴۰۱۰۴ · زیرسیستم: دوره‌های حقوق (خالص منهای پرداخت)");
  for (const e of fin.exchanges) add("صرافی", `ماندهٔ ریالی نزد ${e.name}`, gl(j => j.moein === "010103" && j.tafsili === `exchange:${e.id}`), fin.exRial(e.id), "دفتر: معین ۰۱۰۱۰۳ · زیرسیستم: عملیات صرافی");
  // واریزی شیت «ثبت واریزی» (F2) در برابر مالی عمل ثبت‌شده در پنل، برای بیمارانی که هر دو را دارند.
  const both = (demo.state.surgeryFinance || []).map(f => [f, demo.state.surgeries.find(x => x.caseId === f.caseId && x.finance)]).filter(([, x]) => x);
  add("عمل", `واریزی شیت در برابر مالی عمل پنل (${faDigits(both.length)} بیمار)`, both.length ? both.reduce((n, [, x]) => n + (x.finance.totals?.equipment || 0) + (x.finance.totals?.room || 0), 0) : null, both.length ? both.reduce((n, [f]) => n + f.payments.filter(p => p.kind !== "سایر").reduce((t, p) => t + (p.amount || 0), 0), 0) : null, "تجهیزات و اتاق عمل؛ ستون «سایر» شیت جدا است");
  for (const b of fin.banks) { const st = typeof finUp === "object" ? (finUp.bank || []).filter(u => u.meta?.bankId === b.id).at(-1) : null; if (!st) continue; const r = typeof bankReconcile === "function" ? bankReconcile(b.id, st.data) : null; if (r) add("بانک", `${bankLabel(b)} با آخرین صورتحساب بارگذاری‌شده`, r.ledgerBalance ?? null, r.lastBal ?? null, `ردیف: تطبیق‌شده ${faDigits(r.matched.length)} · فقط پنل ${faDigits(r.panelOnly.length)} · فقط بانک ${faDigits(r.bankOnly?.length || 0)}`); }
  return rows;
}
function renderFcRecon(root, s, bar) {
  const rows = fcReconRows(s), bad = rows.filter(r => r.diff !== null && r.diff !== 0), open = rows.filter(r => r.diff === null);
  bar.append(action("خروجی اکسل", () => finDownload("تطبیق-دوره", [{ name: "تطبیق", headers: ["حوزه", "تطبیق", "دفتر کل", "زیرسیستم", "اختلاف", "توضیح"], rows: rows.map(r => [r.area, r.title, r.gl, r.sub, r.diff, r.note]) }])));
  frCards(root, [["تطبیق اجراشده", faDigits(rows.length), `تا ${jalaliText(s.to || todayISO)}`], ["با اختلاف", faDigits(bad.length), bad.length ? "بررسی لازم است" : "همه برابر"], ["بدون داده", faDigits(open.length), "یک طرف تطبیق ثبت نشده"]]);
  root.append(el("p", "مانده‌ها تا پایان بازه است. تطبیق بانک از آخرین صورتحساب بارگذاری‌شده در «مغایرت‌گیری بانک» و کنترل‌های عمومی در «تطبیق مالی» است؛ این‌جا تکرار نمی‌شوند.", "muted"));
  frTable(root, "", ["حوزه", "تطبیق", "دفتر کل", "زیرسیستم", "اختلاف", "نتیجه", "توضیح"], rows.map(r => ({ cells: [r.area, r.title, frMoney(r.gl), frMoney(r.sub), frMoney(r.diff), tagOf(r.diff === null ? ["بدون داده", "neutral"] : r.diff === 0 ? ["قبول", "success"] : ["اختلاف", "map-missing"]), r.note] })), "");
}

// ── ۲۵. تحلیل سند به سند و نقشهٔ فرایندها ─────────────────────────
const FC_PROCESS = [
  ["پذیرش و صندوق", ["reception", "bill", "bill-payment"], "نوبت، بعد حضور، بعد فرم پذیرش یا صندوق، بعد سند پذیرش (خودکار)", "reception"],
  ["مالی عمل", ["surgery-finance", "surgery-revenue", "surgery-receipt", "surgery-cheque"], "هماهنگی اتاق قوتی، بعد ثبت مالی عمل، بعد تأیید انجام عمل، بعد سند درآمد و واریزی (خودکار)", "patientfinance"],
  ["دریافت و پرداخت", ["receipt"], "فرم دریافت و پرداخت، بعد سند (خودکار)", "fin-receipts"],
  ["هزینه و تنخواه", ["cost"], "ثبت هزینه یا تنخواه، بعد تأیید حسابدار (تنخواه)، بعد سند", "fin-costs"],
  ["ودیعه", ["deposit", "deposit-refund"], "ودیعه، بعد مصرف در صورتحساب یا عودت با تأیید", "fin-deposits"],
  ["چک", ["cheque", "cheque-action", "surgery-cheque"], "دریافت یا صدور، بعد در جریان وصول، بعد وصول یا برگشت", "fin-cheques"],
  ["انبار", ["stock-use", "issue", "factor", "count", "wh-transfer", "or-use", "ampoule-dose"], "فاکتور خرید، بعد حواله، بعد مصرف (عمل، تزریق، حوالهٔ مصرف)، بعد انبارگردانی", "inv-factors"],
  ["انتقال وجه", ["transfer"], "انتقال بین صندوق، بانک و صرافی", "fin-transfers"],
  ["شرکت‌ها و صرافی", ["company-invoice", "company-settle", "exchange"], "فاکتور بیمارستانی، بعد وصول؛ خرید ارز و طلا، بعد دریافت", "fin-treasury"],
  ["حقوق", ["payroll", "payroll-person", "payroll-pay"], "محاسبهٔ حقوق، بعد سند هر نفر، بعد پرداخت", "fin-payroll"],
  ["سند دستی و ابطال", ["manual", "void"], "فقط حسابدار؛ ابطال با علت و سند معکوس", "fin-vouchers"],
  ["افتتاحیه", ["opening"], "موجودی اول دوره", "fin-vouchers"],
];
function fcAnalysis(s) {
  const all = fin.data.vouchers.filter(v => inRange(v.date, s)), total = all.reduce((n, v) => n + v.total, 0), known = new Set(FC_PROCESS.flatMap(p => p[1]));
  const rows = FC_PROCESS.map(([name, kinds, steps, view]) => { const g = all.filter(v => kinds.includes(v.source?.kind)), lag = g.filter(v => v.at).map(v => Math.max(0, fcDays(v.date, v.at)));
    return { name, steps, view, n: g.length, amount: g.reduce((t, v) => t + v.total, 0), share: total ? Math.round(g.reduce((t, v) => t + v.total, 0) / total * 1000) / 10 : 0, auto: g.filter(v => !["manual", "cost", "receipt", "transfer"].includes(v.source?.kind)).length, voided: g.filter(v => v.status === "void").length, lag: lag.length ? Math.round(lag.reduce((a, b) => a + b, 0) / lag.length * 10) / 10 : null, users: new Set(g.map(v => v.createdBy).filter(Boolean)).size }; });
  const other = all.filter(v => !known.has(v.source?.kind)); if (other.length) rows.push({ name: "سایر منابع", steps: [...new Set(other.map(v => v.source?.kind || "نامعلوم"))].join("، "), view: "fin-vouchers", n: other.length, amount: other.reduce((t, v) => t + v.total, 0), share: 0, auto: 0, voided: 0, lag: null, users: 0 });
  // اسناد واقعی CRM (آبان): نوع و مرکز هزینه، برای نگاشت فرایندهای کلینیک به صفحه‌های پنل.
  const crm = (fin.crmSanads || []).filter(v => inRange(v.date, s)), byKind = new Map();
  for (const v of crm) { const k = `${v.kind || "بدون ماهیت"}|${v.center || "بدون مرکز"}`, g = byKind.get(k) || { kind: v.kind || "بدون ماهیت", center: v.center || "بدون مرکز", n: 0, debit: 0, examples: [] }; g.n++; g.debit += v.debit || 0; if (g.examples.length < 2 && v.desc) g.examples.push(v.desc.slice(0, 60)); byKind.set(k, g); }
  return { rows, crm: [...byKind.values()].sort((a, b) => b.n - a.n), crmCount: crm.length, total };
}
// معادل فرایند پنل برای هر ماهیت سند CRM (از شرح و مرکز هزینه)؛ اگر معادلی نیست «بدون معادل» تا شکاف دیده شود.
const fcCrmTarget = g => { const t = `${g.kind} ${g.center} ${g.examples.join(" ")}`; return /پذیرش|صورتحساب|ویزیت/.test(t) ? "پذیرش و صندوق" : /هزینه|تنخواه/.test(t) ? "هزینه و تنخواه" : /دریافت|واریز/.test(t) ? "دریافت و پرداخت" : /فاکتور|کالا|انبار|خرید|فروش/.test(t) ? "انبار" : /چک/.test(t) ? "چک" : /انتقال/.test(t) ? "انتقال وجه" : /ودیعه|بیعانه/.test(t) ? "ودیعه" : "بدون معادل روشن"; };
function renderFcAnalysis(root, s, bar) {
  const a = fcAnalysis(s);
  bar.append(action("خروجی اکسل", () => finDownload("تحلیل-اسناد", [{ name: "فرایندها", headers: ["فرایند", "مسیر", "سند", "مبلغ", "سهم٪", "خودکار", "باطل", "میانگین تأخیر ثبت (روز)", "ثبت‌کننده"], rows: a.rows.map(r => [r.name, r.steps, r.n, r.amount, r.share, r.auto, r.voided, r.lag, r.users]) }, { name: "اسناد CRM", headers: ["ماهیت", "مرکز هزینه", "تعداد", "بدهکار", "نمونهٔ شرح", "معادل در پنل"], rows: a.crm.map(g => [g.kind, g.center, g.n, g.debit, g.examples.join(" | "), fcCrmTarget(g)]) }])));
  frCards(root, [["سند پنل در بازه", faDigits(a.rows.reduce((n, r) => n + r.n, 0)), `${frMoney(a.total)} ریال`], ["خودکار", `${faDigits(a.rows.reduce((n, r) => n + r.n, 0) ? Math.round(a.rows.reduce((n, r) => n + r.auto, 0) / a.rows.reduce((n, r) => n + r.n, 0) * 100) : 0)}٪`, "سندی که فرم عملیاتی ساخته"], ["سند CRM در بازه", faDigits(a.crmCount), "فقط تحلیل؛ در دفتر پنل نیست"]]);
  frTable(root, "نقشهٔ فرایندها و اسناد پنل", ["فرایند", "مسیر در پنل", "سند", "مبلغ", "سهم", "خودکار", "باطل", "تأخیر ثبت (روز)"], a.rows.map(r => ({ r, cells: [r.name, r.steps, faDigits(r.n), frMoney(r.amount), `${faDigits(r.share)}٪`, faDigits(r.auto), faDigits(r.voided), r.lag === null ? "—" : faDigits(r.lag)] })), "", row => navigateToView(row.r.view));
  frTable(root, "تحلیل اسناد CRM به تفکیک ماهیت و مرکز هزینه", ["ماهیت سند", "مرکز هزینه", "تعداد", "جمع بدهکار", "نمونهٔ شرح", "معادل در پنل"], a.crm.map(g => ({ cells: [g.kind, g.center, faDigits(g.n), frMoney(g.debit), g.examples.join(" | ") || "—", fcCrmTarget(g)] })), "سند CRM در این بازه نیست.");
}

// ── ۱۵. گزارش خزانه: موجودی نقد، چک‌ها، صرافی و جریان ۳۰ روز آینده ─────────
function renderFcTreasury(root, s, bar) {
  const to = s.to || todayISO, add30 = new Date(Date.parse(`${todayISO}T12:00:00Z`) + 30 * FC_DAY).toISOString().slice(0, 10);
  const cash = [...fin.boxes.map(b => [b.kind === "petty" ? "تنخواه" : "صندوق", b.name, fin.balance(b.kind === "petty" ? "010102" : "010101", `box:${b.id}`)]), ...fin.banks.filter(b => b.active !== false).map(b => ["بانک", bankLabel(b), fin.balance("010201", `bank:${b.id}`)]), ...fin.exchanges.map(e => ["صرافی (ریالی)", e.name, fin.exRial(e.id)])];
  const fx = fin.balance("010202"), gold = fin.balance("010110");
  const inC = fin.data.cheques.filter(c => c.direction === "in" && ["received", "collecting"].includes(c.status)), outC = fin.data.cheques.filter(c => c.direction === "out" && c.status === "issued");
  const bucket = d => !d ? "بدون سررسید" : d < todayISO ? "سررسیدگذشته" : d <= add30 ? "۳۰ روز آینده" : "بعد از ۳۰ روز";
  const flows = [...inC.map(c => ["چک دریافتی", c.dueDate, c.amount, partyName(c.partyId)]), ...outC.map(c => ["چک پرداختی", c.dueDate, -c.amount, partyName(c.partyId)]), ...fin.data.installments.filter(i => i.status !== "paid").map(i => ["قسط بیمار", i.dueDate, i.amount - (i.paid || 0), partyName(i.partyId)]), ...(fin.data.payrollRuns || []).flatMap(r => r.rows.filter(x => x.net > x.paid).map(x => ["حقوق پرداختنی", `${r.date}`, -(x.net - x.paid), x.name]))].sort((a, b) => String(a[1]).localeCompare(String(b[1])));
  // معوق (تاریخ گذشته) جدا؛ «جریان ۳۰ روز آینده» فقط از امروز تا ۳۰ روز بعد است.
  const overdue = flows.filter(f => f[1] && f[1] < todayISO), future = flows.filter(f => !f[1] || (f[1] >= todayISO && f[1] <= add30));
  const cashTotal = cash.reduce((n, r) => n + r[2], 0), net30 = future.reduce((n, f) => n + f[2], 0), netOver = overdue.reduce((n, f) => n + f[2], 0);
  bar.append(action("خروجی اکسل", () => finDownload("گزارش-خزانه", [{ name: "موجودی", headers: ["نوع", "حساب", "مانده"], rows: cash }, { name: "معوق", headers: ["نوع", "تاریخ", "مبلغ", "طرف حساب"], rows: overdue.map(f => [f[0], sheetDate(f[1]), f[2], f[3]]) }, { name: "جریان ۳۰ روز", headers: ["نوع", "تاریخ", "مبلغ", "طرف حساب"], rows: future.map(f => [f[0], f[1] ? sheetDate(f[1]) : "", f[2], f[3]]) }, { name: "چک‌ها", headers: ["جهت", "شماره", "بانک", "طرف حساب", "مبلغ", "سررسید", "دوره", "تصویر"], rows: [...inC, ...outC].map(c => [c.direction === "in" ? "دریافتی" : "پرداختی", c.no, c.bank, partyName(c.partyId), c.amount, c.dueDate ? sheetDate(c.dueDate) : "", bucket(c.dueDate), (c.files || []).length]) }])));
  frCards(root, [["موجودی نقد و بانک", frMoney(cashTotal), "ریال؛ صندوق، تنخواه، بانک و ریال نزد صرافی"], ["ارز و طلا (معادل ریالی دفتری)", frMoney(fx + gold), `ارز ${frMoney(fx)} · طلا ${frMoney(gold)}`], ["چک دریافتی باز", faDigits(inC.length), `${frMoney(inC.reduce((n, c) => n + c.amount, 0))} ریال`], ["خالص جریان ۳۰ روز آینده", frMoney(net30), "از امروز؛ چک، قسط و حقوق پرداختنی"], ["معوق (تاریخ گذشته)", faDigits(overdue.length), `${frMoney(netOver)} ریال؛ جدا از جریان آینده`]]);
  root.append(el("p", `مانده‌ها تا امروز ${jalaliText(to)}؛ ارز و طلا به بهای دفتری‌اند، نه نرخ روز.`, "muted"));
  frTable(root, "موجودی هر حساب", ["نوع", "حساب", "مانده"], cash.map(r => ({ cells: [r[0], r[1], tagOrMoney(r[2])] })), "");
  frTable(root, "چک‌ها به تفکیک سررسید", ["دوره", "دریافتی", "پرداختی"], ["سررسیدگذشته", "۳۰ روز آینده", "بعد از ۳۰ روز", "بدون سررسید"].map(b => ({ cells: [b, frMoney(inC.filter(c => bucket(c.dueDate) === b).reduce((n, c) => n + c.amount, 0)), frMoney(outC.filter(c => bucket(c.dueDate) === b).reduce((n, c) => n + c.amount, 0))] })), "");
  frTable(root, "معوق: چک و قسط سررسیدگذشته", ["نوع", "تاریخ", "مبلغ", "طرف حساب"], overdue.map(f => ({ cells: [f[0], jalaliText(f[1]), frMoney(f[2]), f[3]] })), "موردی معوق نیست.");
  frTable(root, "جریان نقد ۳۰ روز آینده (از امروز)", ["نوع", "تاریخ", "مبلغ", "طرف حساب"], future.map(f => ({ cells: [f[0], f[1] ? jalaliText(f[1]) : "بدون تاریخ", frMoney(f[2]), f[3]] })), "دریافت یا پرداخت سررسیددار در ۳۰ روز آینده نیست.");
}
const tagOrMoney = n => n < 0 ? tagOf([frMoney(n), "map-missing"]) : frMoney(n);

// ── ۱۹. مصرف واقعی در برابر مصرف استاندارد هر نوع عمل ─────────────
function fcStandardRows(s) {
  const std = fin.settings.standardUse || {}, P = id => fin.products.find(p => p.id === id), out = [];
  const ops = demo.state.surgeries.filter(x => x.status === "completed" && x.doctorRecord?.items && inRange(x.actualDate || x.date, s));
  for (const [type, rows] of Object.entries(std)) { const g = ops.filter(x => (x.type || "").includes(type)); if (!g.length) continue;
    for (const r of rows) { const p = P(r.productId); if (!p) continue; const actual = g.reduce((n, x) => n + (x.doctorRecord.items.find(i => i.name === p.name)?.quantity || 0), 0), expected = r.qty * g.length, unit = fin.avgCost(p.id, "wh-or") || p.buyPrice;
      out.push({ type, product: p.name, ops: g.length, std: r.qty, expected, actual, diff: actual - expected, value: (actual - expected) * unit }); } }
  return out;
}
function renderFcStandard(root, s, bar) {
  const rows = fcStandardRows(s), defined = Object.keys(fin.settings.standardUse || {});
  bar.append(action("خروجی اکسل", () => finDownload("مصرف-استاندارد", [{ name: "انحراف", headers: ["نوع عمل", "کالا", "تعداد عمل", "استاندارد هر عمل", "مصرف استاندارد", "مصرف واقعی", "انحراف", "ارزش انحراف"], rows: rows.map(r => [r.type, r.product, r.ops, r.std, r.expected, r.actual, r.diff, r.value]) }])));
  if (!defined.length) { root.append(el("p", "مصرف استاندارد هیچ نوع عملی تعریف نشده است؛ در «کالا و پکیج / مصرف استاندارد عمل» تعیین کنید. تا آن موقع انحراف قابل محاسبه نیست.", "panel data-message warning")); return; }
  const over = rows.filter(r => r.diff > 0);
  frCards(root, [["نوع عمل تعریف‌شده", faDigits(defined.length), defined.join("، ")], ["قلم با مصرف بیش از استاندارد", faDigits(over.length), `${frMoney(over.reduce((n, r) => n + r.value, 0))} ریال`]]);
  root.append(el("p", "مصرف واقعی از ثبت اقلام اتاق عمل (روز عمل) است؛ ارزش انحراف با میانگین موزون انبار اتاق عمل، یا قیمت خرید وقتی موجودی نیست.", "muted"));
  frTable(root, "", ["نوع عمل", "کالا", "تعداد عمل", "استاندارد هر عمل", "مصرف استاندارد", "مصرف واقعی", "انحراف", "ارزش انحراف (ریال)"], rows.map(r => ({ cells: [r.type, r.product, faDigits(r.ops), faDigits(r.std), faDigits(r.expected), faDigits(r.actual), r.diff > 0 ? tagOf([`+${faDigits(r.diff)}`, "map-missing"]) : faDigits(r.diff), frMoney(r.value)] })), "در این بازه عمل انجام‌شده‌ای با نوع تعریف‌شده نیست.");
}

// ثبت برگه‌ها در «گزارش‌های جامع»؛ «تحلیل ماهانهٔ عمل» هم برگهٔ همین صفحه می‌شود (صفحهٔ قدیمی باقی است و به این‌جا می‌آید).
FR_KINDS.splice(2, 0, ["surgerymonth", "تحلیل ماهانهٔ عمل", "ops"]);
FR_KINDS.push(["standard", "مصرف در برابر استاندارد", "ops"], ["treasury", "خزانه و جریان نقد", "acc"], ["controls", "کنترل اسناد", "audit"], ["recon", "تطبیق دوره‌ای", "audit"], ["analysis", "تحلیل اسناد و فرایندها", "audit"]);
FR_ROOM_KINDS.push("surgerymonth");
Object.assign(FR_RENDER, { surgerymonth: (root, s, bar) => { bar.remove(); renderFinSurgeryMonth(root); }, standard: renderFcStandard, treasury: renderFcTreasury, controls: renderFcControls, recon: renderFcRecon, analysis: renderFcAnalysis });

// علامت کنترل روی هر ردیف «اسناد و دفتر روزنامه» (مورد ۱۰: کنترل روی همهٔ اسناد).
finRenderers["fin-vouchers"] = (orig => root => { orig(root); try { const flags = fcVoucherFlags(); if (!flags.size) return; const byNo = new Map(fin.data.vouchers.map(v => [voucherNo(v.id), v.id]));
  for (const tr of root.querySelectorAll("table.bt-table tbody tr")) { const td = tr.firstElementChild, vid = td && byNo.get(td.textContent.trim()), f = vid && flags.get(vid); if (!f || td.querySelector(".fc-flag")) continue; const t = tagOf([f.some(x => x.startsWith("بحرانی")) ? "بحرانی" : "بااهمیت", f.some(x => x.startsWith("بحرانی")) ? "cc-tag-due" : "cc-tag-follow"]); t.classList.add("fc-flag"); t.title = f.join("\n"); td.append(" ", t); } } catch {} })(finRenderers["fin-vouchers"]);
// صفحهٔ قدیمی «تحلیل ماهانهٔ عمل» به برگهٔ همین گزارش می‌رود تا یک نسخه بماند.
finRenderers["fin-surgerymonth"] = root => { finS("fin-reports", {}).kind = "surgerymonth"; root.append(el("p", "این گزارش به «گزارش‌های جامع / تحلیل ماهانهٔ عمل» منتقل شد.", "data-message")); navigateToView("fin-reports"); };
