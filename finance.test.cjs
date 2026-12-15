// Finance & warehouse rules FN-01..FN-19 (CRM_FINANCE_WAREHOUSE_TO_PORTAL.md) on the demo model. Synthetic data, amounts in Rial.
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const vm = require("node:vm");
const test = require("node:test");
const assert = require("node:assert/strict");
const slice = (file, a, b) => readFileSync(join(__dirname, "js", file), "utf8").split(a)[1].split(b)[0];
const ctx = vm.createContext({});
vm.runInContext(`// BEGIN CLINIC DEMO MODEL${slice("10-demo-model.js", "// BEGIN CLINIC DEMO MODEL", "// END CLINIC DEMO MODEL")}\n${slice("42-patient-work.js", "// BEGIN PATIENT AUTOMATION", "// END PATIENT AUTOMATION")}\n${slice("44-finance-model.js", "// BEGIN FINANCE MODEL", "// END FINANCE MODEL")}`, ctx);
const DAY = "2026-11-18";
const setup = () => { const d = ctx.createClinicDemo(() => new Date(`${DAY}T12:00:00Z`), () => 0); return { d, f: ctx.createFinance(d, () => DAY) }; };
const plain = x => JSON.parse(JSON.stringify(x));
const balanced = f => f.data.vouchers.every(v => v.lines.reduce((s, l) => s + l.debit - l.credit, 0) === 0);
const P = d => d.people[0].id;

test("FN-01/13/19: unbalanced voucher refused; void = reverse voucher; account balance from movements", () => {
  const { f } = setup();
  assert.throws(() => f.manualVoucher({ date: DAY, desc: "x", lines: [{ moein: "010101", tafsili: "box:box-cash", debit: 100 }, { moein: "070103", credit: 90 }] }), /تراز/);
  const v = f.manualVoucher({ date: DAY, desc: "آورده", lines: [{ moein: "010101", tafsili: "box:box-cash", debit: 1000 }, { moein: "070103", credit: 1000 }] });
  assert.equal(f.balance("010101", "box:box-cash"), 1000);
  assert.throws(() => f.voidVoucher(v.id, ""), /علت/);
  const r = f.voidVoucher(v.id, "اشتباه"); assert.equal(f.balance("010101", "box:box-cash"), 0); assert.equal(r.source.kind, "void");
  assert.throws(() => f.voidVoucher(v.id, "دوباره"), /ابطال/);
  assert.ok(balanced(f));
});

test("FN-14: closed fiscal year refuses vouchers", () => {
  const { f } = setup();
  assert.throws(() => f.manualVoucher({ date: "2025-11-18", desc: "۱۴۰۴", lines: [{ moein: "010101", tafsili: "box:box-cash", debit: 10 }, { moein: "070103", credit: 10 }] }), /بسته/);
});

test("FN-02: receipt rows must equal the stated amount; POS goes to the POS bank; patient credited", () => {
  const { d, f } = setup();
  assert.throws(() => f.saveReceipt({ direction: "in", date: DAY, partyId: P(d), amount: 500, payments: [{ method: "cash", boxId: "box-cash", amount: 400 }] }), /برابر/);
  f.saveReceipt({ direction: "in", date: DAY, partyId: P(d), payments: [{ method: "cash", boxId: "box-cash", amount: 300 }, { method: "pos", posId: "pos-1", amount: 700 }] });
  assert.equal(f.balance("010201", "bank:bank-a"), 700); assert.equal(f.balance("010303", `party:${P(d)}`), -1000);
  assert.throws(() => f.saveReceipt({ direction: "in", date: DAY, partyId: P(d), payments: [{ method: "card", bankId: "bank-a", amount: 10 }] }), /پیگیری/);
});

test("FN-03/15: cost needs cost centre and account; salary refused; petty-cash cost stays temporary until the accountant approves; return needs a note", () => {
  const { f } = setup();
  const acc = f.selectableExpenses().find(a => a.name === "پذیرایی").code;
  assert.throws(() => f.saveCost({ kind: "cost", date: DAY, moein: acc, payments: [{ method: "cash", boxId: "petty-clinic", amount: 100 }] }), /مرکز هزینه/);
  assert.throws(() => f.saveCost({ kind: "cost", date: DAY, costCenter: "clinic", moein: f.accounts.find(a => a.name === "حقوق و دستمزد").code, payments: [{ method: "cash", boxId: "box-cash", amount: 1 }] }), /حقوق/);
  assert.ok(!f.selectableExpenses().some(a => a.name === "حقوق و دستمزد"));
  f.saveTransfer({ date: DAY, from: "box:box-cash", to: "box:petty-clinic", amount: 0 + 1 }).voucherId; // shape check below
  const c = f.saveCost({ kind: "cost", date: DAY, costCenter: "clinic", moein: acc, payments: [{ method: "cash", boxId: "petty-clinic", amount: 100 }] });
  assert.equal(f.data.vouchers.find(v => v.id === c.voucherId).type, "temp");
  assert.throws(() => f.reviewPetty(c.id, false, ""), /توضیح/);
  f.reviewPetty(c.id, true); assert.equal(f.data.vouchers.find(v => v.id === c.voucherId).type, "final");
  const c2 = f.saveCost({ kind: "cost", date: DAY, costCenter: "clinic", moein: acc, payments: [{ method: "cash", boxId: "petty-clinic", amount: 50 }] });
  f.reviewPetty(c2.id, false, "فاکتور ندارد"); assert.equal(f.data.vouchers.find(v => v.id === c2.voucherId).status, "void");
});

test("FN-04: transfer with same source and destination refused; transfer moves money", () => {
  const { f } = setup();
  assert.throws(() => f.saveTransfer({ date: DAY, from: "bank:bank-a", to: "bank:bank-a", amount: 10 }), /یکسان/);
  f.saveTransfer({ date: DAY, from: "box:box-cash", to: "bank:bank-b", amount: 250 });
  assert.equal(f.balance("010201", "bank:bank-b"), 250); assert.equal(f.balance("010101", "box:box-cash"), -250);
});

test("FN-05: cheque state machine; duplicate number refused; a blank leaf is issued only once", () => {
  const { d, f } = setup();
  const r = f.saveReceipt({ direction: "in", date: DAY, partyId: P(d), payments: [{ method: "cheque", chequeNo: "1001", chequeBank: "بانک ج", amount: 900, dueDate: "2026-12-01" }] });
  const c = f.data.cheques.find(x => x.id === r.cheques[0]);
  assert.equal(c.status, "received");
  assert.throws(() => f.saveReceipt({ direction: "in", date: DAY, partyId: P(d), payments: [{ method: "cheque", chequeNo: "1001", chequeBank: "بانک ج", amount: 5, dueDate: "2026-12-01" }] }), /قبلاً/);
  assert.throws(() => f.chequeAction(c.id, "issued"), /مجاز نیست/);
  f.chequeAction(c.id, "collecting", { bankId: "bank-a" }); f.chequeAction(c.id, "cleared");
  assert.equal(f.balance("010201", "bank:bank-a"), 900); assert.equal(f.balance("010402"), 0);
  assert.throws(() => f.chequeAction(c.id, "bounced"), /مجاز نیست/);
  f.addChequebook({ bankId: "bank-a", startNo: 5000, endNo: 5004 });
  f.saveReceipt({ direction: "out", date: DAY, partyId: "supplier-1", payments: [{ method: "cheque", bankId: "bank-a", chequeNo: "5000", amount: 300, dueDate: "2026-12-10" }] });
  assert.throws(() => f.saveReceipt({ direction: "out", date: DAY, partyId: "supplier-1", payments: [{ method: "cheque", bankId: "bank-a", chequeNo: "5000", amount: 300, dueDate: "2026-12-10" }] }), /قبلاً صادر/);
  const out = f.data.cheques.find(x => x.no === "5000"); f.chequeAction(out.id, "cleared"); assert.equal(f.balance("040101"), 0);
  assert.ok(balanced(f));
});

test("FN-06: deposit — allocation plus refund never exceeds the paid amount; refund needs approval", () => {
  const { d, f } = setup();
  const dep = f.saveDeposit({ date: DAY, patientId: P(d), payments: [{ method: "pos", posId: "pos-1", amount: 1000 }] });
  f.saveBill({ date: DAY, patientId: P(d), lines: [{ serviceId: "sv-visit" }], payments: [{ method: "deposit", depositId: dep.id, amount: 600 }], acceptDebt: true });
  assert.equal(f.depositFree(dep), 400);
  assert.throws(() => f.requestRefund(dep.id, 500), /آزاد/);
  const rf = f.requestRefund(dep.id, 400); assert.equal(f.depositFree(dep), 0);
  f.decideRefund(dep.id, rf.id, true, { method: "cash", boxId: "box-cash" });
  assert.equal(f.balance("040102", `party:${P(d)}`), 0);
});

test("FN-07/08: bill remainder needs instalments (sum = remainder) or explicit debt; doctor and referrer shares posted automatically", () => {
  const { d, f } = setup();
  assert.throws(() => f.saveBill({ date: DAY, patientId: P(d), lines: [{ serviceId: "sv-echo" }], payments: [{ method: "cash", boxId: "box-cash", amount: 5_000_000 }] }), /اقساط/);
  assert.throws(() => f.saveBill({ date: DAY, patientId: P(d), lines: [{ serviceId: "sv-echo" }], payments: [{ method: "cash", boxId: "box-cash", amount: 5_000_000 }], installments: [{ dueDate: "2026-12-18", amount: 1 }] }), /برابر/);
  const b = f.saveBill({ date: DAY, patientId: P(d), referrerId: "ref-1", lines: [{ serviceId: "sv-echo" }], payments: [{ method: "cash", boxId: "box-cash", amount: 5_000_000 }], installments: [{ dueDate: "2026-12-18", amount: 10_000_000 }, { dueDate: "2027-01-18", amount: 10_000_000 }] });
  assert.equal(b.remaining, 20_000_000);
  assert.deepEqual(plain(b.shares.map(s => [s.kind, s.amount])), [["doctor", 15_000_000], ["referrer", 1_250_000]]);
  assert.equal(f.balance("010303", `party:${P(d)}`), 20_000_000);
  const ins = f.data.installments[0]; f.saveReceipt({ direction: "in", date: DAY, partyId: P(d), installmentId: ins.id, payments: [{ method: "cash", boxId: "box-cash", amount: 10_000_000 }] });
  assert.equal(ins.status, "paid"); assert.ok(balanced(f));
});

test("FN-09/12: sale needs stock unless negative allowed; average vs FIFO cost of goods", () => {
  const { d, f } = setup();
  assert.throws(() => f.saveFactor({ type: "sale", date: DAY, partyId: P(d), lines: [{ productId: "p-hernia-belt", qty: 9, warehouseId: "wh-clinic" }] }), /کافی نیست/);
  f.saveFactor({ type: "purchase", date: DAY, partyId: "supplier-1", lines: [{ productId: "p-hernia-belt", qty: 4, price: 5_000_000, warehouseId: "wh-clinic" }] });
  // 4 @ 3,000,000 opening + 4 @ 5,000,000 purchase → average 4,000,000
  assert.equal(f.avgCost("p-hernia-belt", "wh-clinic"), 4_000_000);
  const s1 = f.saveFactor({ type: "sale", date: DAY, partyId: P(d), lines: [{ productId: "p-hernia-belt", qty: 2, warehouseId: "wh-clinic" }], payments: [{ method: "cash", boxId: "box-cash", amount: 12_100_000 }] });
  assert.equal(s1.total, 12_100_000); assert.equal(f.data.moves.at(-1).cost, 8_000_000);
  f.settings.inventoryMethod = "fifo";
  f.saveFactor({ type: "sale", date: DAY, partyId: P(d), lines: [{ productId: "p-hernia-belt", qty: 1, warehouseId: "wh-clinic" }] });
  assert.ok(f.data.moves.at(-1).cost > 0);
  f.settings.allowNegative = true; f.saveFactor({ type: "sale", date: DAY, partyId: P(d), lines: [{ productId: "p-multi", qty: 40, warehouseId: "wh-clinic" }] });
  assert.ok(f.stock("p-multi", "wh-clinic") < 0); assert.ok(balanced(f));
});

test("FN-10: merged warehouses share stock; serial transfer to a separate warehouse still requires serials", () => {
  const { f } = setup();
  assert.throws(() => f.saveWhTransfer({ date: DAY, from: "wh-or", to: "wh-hospital", lines: [{ productId: "p-ligasure", qty: 1 }] }), /یکسان/);
  assert.throws(() => f.saveWhTransfer({ date: DAY, from: "wh-or", to: "wh-central", lines: [{ productId: "p-ligasure", qty: 1 }] }), /سریال/);
  f.saveWhTransfer({ date: DAY, from: "wh-or", to: "wh-central", lines: [{ productId: "p-ligasure", qty: 1, serials: ["SN-1"] }] });
  assert.equal(f.stock("p-ligasure", "wh-central"), 1);
  assert.equal(f.stock("p-ligasure", "wh-hospital"), 9);
  assert.equal(f.stock("p-ligasure", "wh-or"), 9);
});

test("FN-11: stock count difference = physical − system; adjustment voucher", () => {
  const { f } = setup();
  const c = f.saveStockCount({ date: DAY, warehouseId: "wh-clinic", lines: [{ productId: "p-protein", physical: 10 }, { productId: "p-whey", physical: 9 }] });
  assert.deepEqual(plain(c.lines.map(l => l.diff)), [-2, 1]);
  assert.equal(f.stock("p-protein", "wh-clinic"), 10); assert.ok(c.voucherId); assert.ok(balanced(f));
});

test("FN-16: package service in a bill takes its items out of the warehouse", () => {
  const { d, f } = setup();
  f.saveBill({ date: DAY, patientId: P(d), lines: [{ serviceId: "sv-prp" }], payments: [{ method: "pos", posId: "pos-2", amount: 35_000_000 }], warehouseId: "wh-beauty" });
  assert.equal(f.stock("p-prp-kit", "wh-beauty"), 5); assert.equal(f.stock("p-tube", "wh-beauty"), 18);
});

test("FN-17/18 + surgery finance: ampoule dose takes one pen out of the ampoule warehouse; support purchase becomes a sale invoice; surgery finance posts once", () => {
  const { d, f } = setup(), p = ctx.createPatientAutomation(d, () => DAY);
  const a = d.book({ personId: d.people[1].id, source: d.sources[0], owner: "مسئول آمپول", service: "ampoule", date: DAY, time: "10:00" }); d.setStatus(a.id, "arrived"); d.admit(a.id, "اولین مراجعه", "ثبت نشده", "ثبت نشده");
  const caseId = d.state.appointments.find(x => x.id === a.id).caseId;
  d.saveAmpouleDose(caseId, { date: DAY, medicine: "مونجارو", dose: 5, unit: "میلی‌گرم", provider: "پرستار" });
  p.addPurchase(caseId, { product: "پودر پروتئین", quantity: 2, date: DAY, owner: "غفاری" });
  f.sync(); f.sync();
  assert.equal(f.stock("p-mounjaro-5", "wh-ampoule"), 7);
  const sale = f.data.factors.find(x => x.source?.kind === "support-purchase"); assert.ok(sale); assert.equal(f.stock("p-protein", "wh-clinic"), 10);
  assert.deepEqual(plain(f.syncErrors()), []); assert.ok(balanced(f));
});

test("all-or-nothing: a failed entry leaves no cheque, voucher or instalment behind", () => {
  const { d, f } = setup(), before = JSON.stringify([f.data.vouchers.length, f.data.cheques.length, f.data.installments.length]);
  assert.throws(() => f.saveReceipt({ direction: "in", date: "2025-11-18", partyId: P(d), payments: [{ method: "cheque", chequeNo: "77", chequeBank: "بانک ج", amount: 10, dueDate: "2026-12-01" }] }), /بسته/);
  assert.throws(() => f.saveBill({ date: DAY, patientId: P(d), lines: [{ serviceId: "sv-echo" }], payments: [{ method: "cheque", chequeNo: "78", chequeBank: "بانک ج", amount: 1, dueDate: "2026-12-01" }], installments: [{ dueDate: "2026-12-18", amount: 5 }] }), /برابر/);
  assert.equal(JSON.stringify([f.data.vouchers.length, f.data.cheques.length, f.data.installments.length]), before);
});

test("first ampoule admission links inventory to the case and dose entry does not consume stock twice", () => {
  const { d, f } = setup();
  const a = d.book({ personId: d.people[1].id, source: d.sources[0], owner: "مسئول آمپول", service: "ampoule", date: DAY, time: "10:00" });
  d.setStatus(a.id, "arrived");
  const stock = f.stock("p-mounjaro-5", "wh-central");
  const reception = f.withReceptionIssue({
    date: DAY, warehouseId: "wh-central", costCenter: "ampoule",
    lines: [{ productId: "p-mounjaro-5", qty: 1 }],
  }, () => d.admit(a.id, "اولین مراجعه", "ثبت نشده", "ثبت نشده"));
  assert.equal(f.data.issues.find(i => i.id === reception.issueId).caseId, reception.caseId);
  d.saveAmpouleDose(reception.caseId, { date: DAY, medicine: "مونجارو", dose: 5, unit: "میلی‌گرم", provider: "پرستار" });
  f.sync();
  assert.equal(f.stock("p-mounjaro-5", "wh-central"), stock - 1);
});

test("Sheets: banks keep the full account number (never card or Sheba); receiving accounts resolve; surgery finance posts deposit and cost per receiving account", () => {
  const { d, f } = setup();
  // از ۱۴۰۵/۰۹/۱۱ به درخواست مدیر شمارهٔ کامل حساب ثبت می‌شود؛ کارت و شبا نه.
  assert.throws(() => f.saveBank({ name: "ملت – حساب تست", bank: "ملت", holder: "clinic", accountNo: "6037991234567890" }), /کارت/);
  assert.throws(() => f.saveBank({ name: "ملت – حساب تست", bank: "ملت", holder: "clinic", accountNo: "IR120570000000000000000001" }), /شبا/);
  assert.throws(() => f.saveBank({ name: "ملت – حساب تست", bank: "ملت", holder: "clinic", last4: "6037991234567890" }), /رقم آخر/);
  const full = f.saveBank({ name: "ملت – حساب کامل", bank: "ملت", holder: "clinic", accountNo: "۱۲۳-۴۵۶-۷۸۹۰" }); assert.equal(full.accountNo, "123-456-7890"); assert.equal(full.last4, "7890");
  const b = f.saveBank({ name: "ملت – حساب تست", bank: "ملت", holder: "intermediary", last4: "۱۲۳۴" }); assert.equal(b.last4, "1234");
  assert.equal(f.resolveAccount("صرافی الف").key, "exchange:ex-1"); assert.equal(f.resolveAccount("حساب واسط ۳").key, "bank:bank-e"); assert.equal(f.resolveAccount("ناشناس"), null);
  const c = { id: "c-test", personId: d.people[1].id, service: "surgery", history: [] }; d.state.cases.push(c);
  const s = { id: "s-test", caseId: c.id, date: DAY, location: d.surgeryLocations[0], type: "اسلیو", status: "completed", finance: { at: "t1", equipmentPayments: [{ amount: 1000, account: "صرافی الف", counterparty: "شرکت تجهیزات" }], roomPayments: [{ amount: 400, counterparty: "کادر اتاق عمل" }, { amount: 50, counterparty: "حساب ناشناس" }], cheques: [], receipts: [] } };
  d.state.surgeries.push(s); f.sync();
  assert.equal(f.balance("010103", "exchange:ex-1"), 1000, "patient deposit landed at the exchange office");
  assert.equal(f.balance("010301", "party:or-team"), -50, "OR team paid directly nets to zero; only the row paid into an unknown account stays owed");
  const ctl = f.surgeryControl().find(x => x.surgery.id === "s-test"); assert.ok(ctl.issues.some(i => i.includes("ناشناخته")) && ctl.issues.includes("اقلام مصرفی ثبت نشده"));
  assert.ok(balanced(f));
});

test("Sheets: company invoice = amount − hospital deduction − company fee; settlement moves it to the bank", () => {
  const { f } = setup();
  const inv = f.saveCompanyInvoice({ date: DAY, hospitalId: "hosp-1", companyId: "supplier-1", amount: 517_000_000, deductPercent: 10, feePercent: 6 });
  assert.equal(inv.deduct, 51_700_000); assert.equal(inv.fee, 27_918_000); assert.equal(inv.net, 437_382_000);
  assert.equal(f.companyBalance("supplier-1"), 437_382_000);
  assert.throws(() => f.settleCompanyInvoice(inv.id, { date: DAY, bankId: "bank-b", amount: 500_000_000 }), /بیشتر/);
  f.settleCompanyInvoice(inv.id, { date: DAY, bankId: "bank-b", amount: 400_000_000 }); assert.equal(inv.status, "paid");
  f.settleCompanyInvoice(inv.id, { date: DAY, bankId: "bank-b", amount: 37_382_000 }); assert.equal(inv.status, "settled");
  assert.ok(balanced(f));
});

test("Sheets: exchange office rial balance, dollar conversion and coin purchase", () => {
  const { f } = setup();
  assert.throws(() => f.exchangeOp({ kind: "usd", exchangeId: "ex-1", date: DAY, amount: 10, rate: 1 }), /کافی/);
  f.exchangeOp({ kind: "deposit", exchangeId: "ex-1", bankId: "bank-a", date: DAY, amount: 2_000_000_000 });
  const u = f.exchangeOp({ kind: "usd", exchangeId: "ex-1", date: DAY, amount: 1_000_000_000, rate: 1_000_000 }); assert.equal(u.usdCents, 100_000);
  const k = f.exchangeOp({ kind: "coin", exchangeId: "ex-1", date: DAY, coinType: "ربع", qty: 2, unitPrice: 300_000_000 });
  assert.equal(f.exRial("ex-1"), 400_000_000); f.exchangeReceive(k.id, 1); assert.equal(k.delivered, 1); assert.throws(() => f.exchangeReceive(k.id, 5), /بیشتر/);
  assert.ok(balanced(f));
});

test("Reception-form invoice posts once: cash, card, counterparty, receivable vs. net reception revenue; history and billed visits skipped", () => {
  const { d, f } = setup(); const pid = P(d);
  d.state.cases.push({ id: "rc1", personId: pid, service: "surgery", history: [] });
  const inv = { amount: 10_000_000, centerDiscount: 1_000_000, doctorDiscount: 0, festivalDiscount: 0, cash: 3_000_000, card: 2_000_000, deposit: 0, installment: 0, counterpartyPayment: 1_000_000, referrerPoints: 0, note: "", cardRef: "", cashDesk: "صندوق", terminal: "۱", counterparty: "نامشخص", payable: 9_000_000, paid: 5_000_000, remaining: 4_000_000 };
  d.state.receptions.push({ id: "rr1", caseId: "rc1", appointmentId: "", at: `${DAY}T09:00:00Z`, invoice: inv }, { id: "rr2", caseId: "rc1", appointmentId: "", at: `${DAY}T09:00:00Z`, invoice: inv, importedHistorical: true });
  f.sync(); f.sync();
  const v = f.data.vouchers.filter(x => x.source?.kind === "reception");
  assert.equal(v.length, 1, "posted once, imported history skipped");
  assert.ok(balanced(f));
  assert.equal(v[0].lines.find(l => l.moein === "070101").credit, 9_000_000);
  assert.equal(v[0].lines.filter(l => l.moein === "010303").reduce((s, l) => s + l.debit, 0), 3_000_000, "receivable = remaining − counterparty payment");
});
test("F5 issue to a cost center lowers stock and posts one balanced expense voucher", () => {
  const { f } = setup(); const before = f.stock("p-gloves", "wh-clinic");
  const t = f.saveIssue({ date: DAY, warehouseId: "wh-clinic", costCenter: "clinic", lines: [{ productId: "p-gloves", qty: 3 }], desc: "مصرف اتاق معاینه" });
  assert.equal(f.stock("p-gloves", "wh-clinic"), before - 3); const v = f.data.vouchers.find(x => x.id === t.voucherId);
  assert.equal(v.source.kind, "issue"); assert.equal(v.costCenter, "clinic"); assert.equal(v.total, t.total); assert.ok(t.total > 0); assert.ok(balanced(f));
  assert.throws(() => f.saveIssue({ date: DAY, warehouseId: "wh-clinic", costCenter: "", lines: [{ productId: "p-gloves", qty: 1 }] }), /مرکز هزینه/);
});
test("issue line may take stock from another warehouse (reception reads the warehouse that holds the item)", () => {
  const { f } = setup(); f.stockIn({ productId: "p-gloves", warehouseId: "wh-central", qty: 10, unitCost: 1000, date: DAY, source: { kind: "test" } });
  const c0 = f.stock("p-gloves", "wh-central"), k0 = f.stock("p-gloves", "wh-clinic");
  const t = f.saveIssue({ date: DAY, warehouseId: "wh-clinic", costCenter: "clinic", lines: [{ productId: "p-gloves", qty: 4, warehouseId: "wh-central" }] });
  assert.equal(f.stock("p-gloves", "wh-central"), c0 - 4); assert.equal(f.stock("p-gloves", "wh-clinic"), k0); assert.equal(t.lines[0].warehouseId, "wh-central"); assert.ok(balanced(f));
});
test("receipt and cost keep the manual reference number (شماره عطف)", () => {
  const { d, f } = setup(); const r = f.saveReceipt({ direction: "in", date: DAY, partyId: P(d), payments: [{ method: "cash", amount: 1000, boxId: "box-cash" }], ref: " ۱۲۳ " });
  assert.equal(r.ref, "۱۲۳");
  const c = f.saveCost({ kind: "cost", date: DAY, costCenter: "clinic", moein: f.selectableExpenses()[0].code, payments: [{ method: "cash", amount: 500, boxId: "box-cash" }], ref: "R-9" });
  assert.equal(c.ref, "R-9"); assert.ok(balanced(f));
});
test("discount above 10% needs a manager approval; within the cap it does not", () => {
  const { d, f } = setup(), p = P(d), base = { date: DAY, patientId: p, lines: [{ serviceId: "sv-visit" }], acceptDebt: true };
  // ویزیت جراحی ۸۰۰ هزار تومان = ۸ میلیون ریال؛ سقف ۱۰٪ = ۸۰۰ هزار ریال.
  assert.throws(() => f.saveBill({ ...base, discounts: { center: 1_000_000 } }), /تأیید مدیر/);
  assert.ok(f.saveBill({ ...base, discounts: { center: 800_000 } }));
  const b = f.saveBill({ ...base, discounts: { center: 3_000_000 }, approvedBy: "مدیر" }); assert.equal(b.discountApprovedBy, "مدیر");
});
test("cheque image, standard use and per-person payroll with payment", () => {
  const { f } = setup(); const c = f.registerCheque({ direction: "in", no: "123", bank: "ملت", amount: 1_000_000, dueDate: DAY, partyId: "doc-1" });
  f.attachChequeFile(c.id, "a".repeat(24), "روی چک"); assert.equal(f.data.cheques.find(x => x.id === c.id).files.length, 1); assert.throws(() => f.attachChequeFile(c.id, "bad"), /فایل/);
  f.setStandardUse("اسلیو", [{ productId: "p-cart-blue", qty: 4 }, { productId: "p-ligasure", qty: 1 }]); assert.equal(f.settings.standardUse["اسلیو"].length, 2);
  const run = f.postPayroll({ month: "1405/08", date: DAY, rows: [{ staffId: "s1", name: "کارمند آزمایشی", gross: 100_000_000, deductions: 10_000_000, advances: 20_000_000 }] });
  const row = run.rows[0]; assert.equal(row.net, 70_000_000); assert.equal(f.balance("040104", `party:${row.partyId}`), 70_000_000); assert.ok(balanced(f));
  assert.throws(() => f.postPayroll({ month: "1405/08", date: DAY, rows: [{ staffId: "s1", name: "x", gross: 1 }] }), /قبلاً/);
  f.payPayroll({ runId: run.id, staffId: "s1", date: DAY, payments: [{ method: "bank", bankId: "bank-a", ref: "77", amount: 70_000_000 }] });
  assert.equal(f.balance("040104", `party:${row.partyId}`), 0); assert.throws(() => f.payPayroll({ runId: run.id, staffId: "s1", date: DAY, payments: [{ method: "bank", bankId: "bank-a", ref: "78", amount: 1 }] }), /بیش از/);
});
test("F5 exchange: received dollars and delivered coins move from the exchange to the clinic's own holdings", () => {
  const { f } = setup(), x = f.exchanges[0];
  f.exchangeOp({ kind: "deposit", exchangeId: x.id, date: DAY, amount: 100_000_000, bankId: "bank-a" });
  const usd = f.exchangeOp({ kind: "usd", exchangeId: x.id, date: DAY, amount: 50_000_000, rate: 1_000_000 });
  f.exchangeReceive(usd.id); assert.equal(f.balance("010202", `exchange:${x.id}`), 0); assert.equal(f.balance("010202", "box:box-fx"), 50_000_000);
  const coin = f.exchangeOp({ kind: "coin", exchangeId: x.id, date: DAY, coinType: f.coinTypes[0], qty: 2, unitPrice: 20_000_000 });
  f.exchangeReceive(coin.id, 1); assert.equal(f.balance("010110", "box:gold"), 20_000_000); assert.equal(f.balance("010110", `exchange:${x.id}`), 20_000_000); assert.ok(balanced(f));
});

test("purchase creates a supplier, fractional ampoule item and perpetual net inventory entry without purchase VAT", () => {
  const {d,f}=setup(), supplier=f.saveParty({name:"فروشنده آزمایشی فاکتور",type:"company"});
  const item=f.saveProduct({name:"داروی سی سی آزمایشی",unit:"سی‌سی",group:"داروی آمپول",warehouseId:"wh-central"});
  const lines=[{productId:item.id,qty:2.5,price:20000,warehouseId:"wh-ampoule"}];
  assert.throws(()=>f.saveFactor({type:"purchase",date:DAY,partyId:P(d),lines}), /فروشنده/);
  assert.ok(f.productsAt("wh-central").some(q=>q.id===item.id));
  const b=f.saveFactor({type:"purchase",date:DAY,partyId:supplier.id,discount:10000,lines});
  assert.equal(b.tax,0); assert.equal(b.total,40000);
  assert.equal(f.lastPurchasePrice(item.id),20000);
  assert.equal(f.stock(item.id,"wh-central"),2.5);
  assert.equal(f.balance("010501",`product:${item.id}`),40000);
  const issue=f.saveIssue({date:DAY,warehouseId:"wh-central",costCenter:"ampoule",lines:[{productId:item.id,qty:0.5}]});
  assert.equal(issue.total,8000); assert.equal(f.balance("010501",`product:${item.id}`),32000);
});

test("supplier invoice spends a posted patient cheque at its face value just once", () => {
  const {d,f}=setup();
  const r=f.saveReceipt({direction:"in",date:DAY,partyId:P(d),payments:[{method:"cheque",chequeNo:"10099",chequeBank:"سامان",amount:100000,dueDate:DAY}]});
  const ch=f.data.cheques.find(x=>x.id===r.cheques[0]);
  const input={type:"purchase",date:DAY,partyId:"supplier-1",lines:[{productId:"p-protein",qty:1,price:100000,warehouseId:"wh-central"}],payments:[{method:"existingCheque",chequeId:ch.id,amount:100000}]};
  const f1=f.saveFactor(input);
  assert.equal(ch.status,"spent"); assert.equal(f1.remaining,0); assert.equal(f.balance("010401",`cheque:${ch.id}`),0);
  const before=f.stock("p-protein","wh-central");
  assert.throws(()=>f.saveFactor(input),/چک دریافتی آزاد/);
  assert.equal(f.stock("p-protein","wh-central"),before); assert.ok(balanced(f));
});

test("Surgery automation never reposts a saved surgery revision or leaves vouchers after a failed cheque", () => {
  const {d,f}=setup(), c={id:"case-qa-sync",personId:P(d),service:"surgery",history:[]};
  const cheque={amount:500,number:"SYNC-QA",bank:"سامان",dueDate:DAY};
  const record={at:"qa-original",equipmentPayments:[{amount:1000,account:"bank:bank-a"}],roomPayments:[],cheques:[cheque],receipts:[]};
  const s={id:"surgery-qa-sync",caseId:c.id,date:DAY,location:d.surgeryLocations[0],status:"planned",finance:record};
  d.state.cases.push(c);d.state.surgeries.push(s);f.sync();
  const after=f.data.vouchers.length, cheques=f.data.cheques.length;
  assert.equal(f.balance("010201","bank:bank-a"),1000);
  f.sync();
  assert.equal(f.data.vouchers.length,after);
  s.financeHistory=[record];s.finance={...record,at:"qa-edit"};
  f.sync();
  assert.equal(f.data.vouchers.length,after);assert.equal(f.data.cheques.length,cheques);
  assert.match(f.syncErrors().find(x=>x.key.endsWith(":qa-edit")).error,/قبلاً سند/);
  d.state.surgeries.push({...s,id:"surgery-qa-invalid",financeHistory:[],finance:{...record,at:"qa-conflicting-cheque"}});
  f.sync();
  assert.equal(f.data.vouchers.length,after);assert.equal(f.data.cheques.length,cheques);
  assert.ok(f.syncErrors().find(x=>x.key.includes("surgery-qa-invalid")));
});

test("reception can reverse and replace an invoice without duplicate cash, and rejects stale edits",()=>{
  const {d,f}=setup();
  const a=d.book({personId:P(d),source:d.sources[0],owner:d.owners[0],service:"surgery",date:DAY,time:"10:00"});
  d.setStatus(a.id,"arrived");
  const r=d.admit(a.id,"اولین مراجعه","ثبت نشده","ثبت نشده",{invoice:{amount:1000,cash:1000}});
  f.sync();
  const old=f.data.vouchers.find(x=>x.source.id===r.id), before=f.balance("010101","box:box-cash");
  const edit={receptionId:r.id,invoice:{amount:1200,cash:1200},reason:"آزمایش",actor:"پذیرش",expectedVoucher:old.id};
  const batch=f.prepareReceptionCorrection(edit);
  assert.equal(batch.length,5);
  assert.equal(r.invoice.paid,1000);
  assert.equal(old.status,"active");
  assert.equal(f.balance("010101","box:box-cash"),before);
  const out=f.correctReceptionInvoice(edit);
  assert.ok(out.reversalId);assert.equal(r.invoice.paid,1200);assert.equal(f.balance("010101","box:box-cash"),before+200);
  assert.throws(()=>f.correctReceptionInvoice(edit),/تغییر کرده/);
  f.sync();assert.equal(f.data.vouchers.filter(x=>x.source.id===r.id&&x.status==="active").length,1);
  assert.ok(balanced(f));
});

test("asset invoice has a fixed asset code and does not alter consumable stock",()=>{
  const {f}=setup(), n=f.data.moves.length;
  const input={name:"تجهیز آزمایشی",partyId:"supplier-1",date:DAY,amount:50000,invoiceNo:"QA-001"};
  const asset=f.saveFixedAsset(input);
  assert.ok(asset.code.startsWith("ASSET-"));assert.equal(f.data.moves.length,n);
  assert.equal(f.balance("020101",`asset:${asset.id}`),50000);
  assert.throws(()=>f.saveFixedAsset(input),/قبلاً ثبت/);
});

test("custom service gets a code and links one warehouse item only once",()=>{
  const {d,f}=setup();
  const input={name:"خدمت آزمایشی",sectionId:"s-beauty",price:10000,warehouseId:"wh-beauty",productId:"p-tube"};
  const service=f.saveService(input);
  assert.ok(service.code);assert.throws(()=>f.saveService(input),/وجود دارد/);
  const stock=f.stock("p-tube","wh-beauty");
  f.saveBill({date:DAY,patientId:P(d),lines:[{serviceId:service.id}],acceptDebt:true});
  assert.equal(f.stock("p-tube","wh-beauty"),stock-1);
});
test("manual voucher requires the specific box, bank, patient or party and refuses stock and cheque accounts", () => {
  const { d, f } = setup(), line = (moein, tafsili, debit, credit) => ({ moein, tafsili, debit, credit });
  assert.throws(() => f.manualVoucher({ date: DAY, desc: "x", lines: [line("010201", "", 1000, 0), line("050101", "", 0, 1000)] }), /حساب بانکی/);
  assert.throws(() => f.manualVoucher({ date: DAY, desc: "x", lines: [line("010303", "", 1000, 0), line("050101", "", 0, 1000)] }), /بیمار/);
  assert.throws(() => f.manualVoucher({ date: DAY, desc: "x", lines: [line("010501", "", 1000, 0), line("050101", "", 0, 1000)] }), /انبارگردانی/);
  assert.ok(f.manualVoucher({ date: DAY, desc: "x", lines: [line("010201", "bank:bank-a", 1000, 0), line("010303", `party:${P(d)}`, 0, 1000)] }));
});
test("reception catalog: spartina deducts its dose in mg, mounjaro one pen of its own dose, prices in rial", () => {
  const { d, f } = setup(), c = { id: "c-amp", personId: d.people[1].id, service: "ampoule", history: [] }; d.state.cases.push(c);
  assert.equal(f.services.find(s => s.id === "sv-spartina-375").priceFree, 39_500_000);
  assert.equal(JSON.stringify(f.serviceMaterials("sv-spartina-375").map(x => [x.productId, x.qty])), JSON.stringify([["p-spartina-cc", 3.75]]));
  assert.equal(f.products.find(p => p.id === "p-spartina-cc").unit, "میلی‌گرم");
  const before = f.stock("p-spartina-cc", "wh-central"), m75 = f.stock("p-mounjaro-75", "wh-central");
  c.doses = [{ id: "dz-a", date: DAY, medicine: "اسپارتینا", dose: 5 }, { id: "dz-b", date: DAY, medicine: "مونجارو", dose: 7.5 }];
  f.sync();
  assert.equal(f.stock("p-spartina-cc", "wh-central"), before - 5);
  assert.equal(f.stock("p-mounjaro-75", "wh-central"), m75 - 1);
});

test("counterparty can be added with any type, removed from lists and restored; balances block removal", () => {
  const { f } = setup();
  const h = f.saveParty({ name: "بیمارستان آزمایشی تازه", type: "hospital" });
  assert.equal(h.type, "company"); assert.ok(h.hospital);
  f.setPartyActive(h.id, false); assert.equal(f.party(h.id).hidden, true);
  assert.equal(f.saveParty({ name: "بیمارستان آزمایشی تازه", type: "company" }).id, h.id); assert.ok(!f.party(h.id).hidden);
  assert.throws(() => f.saveParty({ name: "کسی", type: "patient" }));
  assert.throws(() => f.setPartyActive("or-team", false));
  const p = f.saveParty({ name: "طرف حساب دارای مانده", type: "person" });
  f.saveReceipt({ direction: "out", date: DAY, partyId: p.id, payments: [{ method: "cash", amount: 1000, boxId: "box-cash" }] });
  assert.throws(() => f.setPartyActive(p.id, false), /مانده/);
});

test("void and replace: reverses the voucher and unwinds cheque, deposit and installment; a failed replacement changes nothing", () => {
  const { d, f } = setup(), pid = P(d), cheque = { method: "cheque", amount: 5000, chequeNo: "77", chequeBank: "ملت", dueDate: "2026-12-30" };
  const r = f.saveReceipt({ direction: "in", date: DAY, partyId: pid, payments: [cheque] });
  assert.equal(f.data.cheques.at(-1).origin, "receipt");
  assert.throws(() => f.voidRecord("receipt", r.id, ""), /علت/);
  const before = JSON.stringify(f.data.vouchers);
  assert.throws(() => f.replaceRecord("receipt", r.id, "مبلغ", { direction: "in", date: DAY, partyId: pid, payments: [] }));
  assert.equal(JSON.stringify(f.data.vouchers), before); assert.notEqual(f.data.receipts.at(-1).status, "void");
  const n = f.replaceRecord("receipt", r.id, "مبلغ اشتباه", { direction: "in", date: DAY, partyId: pid, payments: [{ ...cheque, amount: 6000 }] });
  assert.equal(f.data.receipts.find(x => x.id === r.id).status, "void"); assert.equal(n.replaces, r.id);
  assert.equal(f.balance("010401"), 6000); assert.ok(balanced(f));
  assert.throws(() => f.voidRecord("receipt", r.id, "دوباره"), /ابطال/);
  const c = f.data.cheques.find(x => x.status === "received" && x.no === "77"); f.chequeAction(c.id, "cleared", { bankId: "bank-a" });
  assert.throws(() => f.voidRecord("receipt", n.id, "دیر"), /وضعیت/);
  const dep = f.saveDeposit({ date: DAY, patientId: pid, payments: [{ method: "cash", amount: 900, boxId: "box-cash" }] });
  const [ins] = f.saveInstallments({ partyId: pid, rows: [{ dueDate: DAY, amount: 400 }] });
  const q = f.saveReceipt({ direction: "in", date: DAY, partyId: pid, installmentId: ins.id, payments: [{ method: "deposit", amount: 400, depositId: dep.id }] });
  f.voidAny(q.voucherId, "اشتباه");
  assert.equal(f.depositFree(f.data.deposits.find(x => x.id === dep.id)), 900);
  assert.equal(f.data.installments.find(x => x.id === ins.id).status, "open"); assert.equal(f.data.receipts.find(x => x.id === q.id).status, "void");
});
