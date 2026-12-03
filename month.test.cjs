// «داده ماه»: فرمول‌های شیت مبنای مالی و کنترل‌های MD روی دادهٔ ساختگی.
const { readFileSync } = require("node:fs"); const { join } = require("node:path"); const vm = require("node:vm"); const test = require("node:test"); const assert = require("node:assert/strict");
const src = readFileSync(join(__dirname, "js", "63-finance-month.js"), "utf8").split("// BEGIN MONTH MODEL")[1].split("// END MONTH MODEL")[0];
const ctx = vm.createContext({}); vm.runInContext(src + "\nthis.createMonthModel = createMonthModel;", ctx); const m = ctx.createMonthModel();

test("Month formulas: net = gross − cancel (or given net); margin = net − variable; profit = margin − overhead", () => {
  const r = m.row({ "خدمت": "جراحی", "مرکز سود": "درآمد کل کلینیک", "درآمد کل ناخالص": "1,000", "کنسلی عمل": "100", "سهم پزشک مستقیم": "200", "لوازم مصرفی عمل": "50", "حقوق و دستمزد ثابت": "100", "هزینه‌های جاری": "50" });
  assert.equal(r.net, 900); assert.equal(r.variable, 250); assert.equal(r.margin, 650); assert.equal(r.overhead, 150); assert.equal(r.profit, 500);
  const s = m.summarize([{ "مرکز سود": "آمپول", "درآمد کل ناخالص": "10", "درآمد کل خالص": "8" }, { "مرکز سود": "آمپول", "درآمد کل ناخالص": "5" }]);
  assert.equal(s.centers.length, 1); assert.equal(s.total.net, 13);
});

test("MD controls: identity break and count mismatch are reported; missing data is 'null', never a pass", () => {
  const pkg = { summary: { crm_doc_share: { service_amount: 100, doctor_share: 20 }, surgery: { deposit_patients: 2, crm_surgery_appointments_confirmed: 2 }, petty_cash: { clinic_rial: 30 } },
    docShare: [{ service_amount: 100, center_discount: 10, consumables: 10, doctor_share: 20, center_share_after_discount: 50 }], "or-consumption": [{}, {}, {}], "petty-cash": [{ "تنخواه": "تنخواه کلینیک", "مبلغ (ریال)": "30" }] };
  const c = Object.fromEntries(m.controls(pkg, { surgeriesDone: 2, reception: { bill: 100, discount: 10, paid: 50, counterparty: 30, debt: 10 } }).map(x => [x[0], x[2]]));
  assert.equal(c["MD-01"], false); assert.equal(c["MD-02"], true); assert.equal(c["MD-03"], true); assert.equal(c["MD-05"], false); assert.equal(c["MD-07"], true); assert.equal(c["MD-06"], null); assert.equal(c["MD-08"], null);
  const rec = m.reconcile(pkg, { deposits: 0, cheques: 0, beauty: 0, sheetCosts: 0, crmCosts: 0, crmIncome: 0, petty: 30 });
  assert.equal(rec.find(r => /تنخواه/.test(r[0]))[3], "برابر");
});
