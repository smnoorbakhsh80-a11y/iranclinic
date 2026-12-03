// تقسیم سود باید دقیقاً با تب «تقسیم سود شرکا» شیت مبنای مالی بخواند (مرداد ۱۴۰۵، اعداد خود شیت).
const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), vm = require("vm");
const src = fs.readFileSync(__dirname + "/js/76-fin-split-forecast.js", "utf8"), a = src.indexOf("const splitDefaults"), b = src.indexOf('finRenderers["fin-split"]');
test("profit split equals the sheet (Mordad)", () => {
  const ctx = { demo: { state: {} } }; vm.createContext(ctx);
  vm.runInContext(src.slice(a, b).replace(/async function finMonthSummary[^\n]*\n/, "") + `;this.X=splitCompute([{key:"درآمد کل کلینیک",profit:32306290008},{key:"آمپول",profit:5752249712},{key:"لاین زیبایی",profit:-2975131100}],splitRules())`, ctx);
  assert.deepEqual([Math.round(ctx.X.fin.K), Math.round(ctx.X.fin.H), Math.round(ctx.X.fin.J)], [29903645704, 2928013454, 2251749463]);
  assert.equal(ctx.X.ok, true);
});
