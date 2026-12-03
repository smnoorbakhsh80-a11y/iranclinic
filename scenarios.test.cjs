// Broad synthetic scenarios through every module (55-scenarios.js) — no rule may stop the path unexpectedly; all vouchers balanced.
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const vm = require("node:vm");
const test = require("node:test");
const assert = require("node:assert/strict");
const slice = (file, a, b) => readFileSync(join(__dirname, "js", file), "utf8").split(a)[1].split(b)[0];
const ctx = vm.createContext({});
const parts = [["10-demo-model.js", "CLINIC DEMO MODEL"], ["42-patient-work.js", "PATIENT AUTOMATION"], ["44-finance-model.js", "FINANCE MODEL"], ["47-club.js", "CLUB MODEL"], ["49-intake.js", "INTAKE MODEL"], ["50-beauty.js", "BEAUTY MODEL"], ["51-inbox.js", "INBOX MODEL"], ["52-reports.js", "REPORTS MODEL"], ["55-scenarios.js", "SCENARIO MODEL"]];
vm.runInContext(parts.map(([f, m]) => `//${slice(f, `// BEGIN ${m}`, `// END ${m}`)}`).join("\n"), ctx);
const DAY = "2026-11-19";
function world() {
  const d = ctx.createClinicDemo(() => new Date(`${DAY}T08:00:00Z`), () => 0), today = () => DAY;
  const fin = ctx.createFinance(d, today), club = ctx.createClub(d, fin, today), beauty = ctx.createBeauty(d, fin, club, today), pa = ctx.createPatientAutomation(d, today), intake = ctx.createIntake(d, today), inbox = ctx.createInbox(d, today), reports = ctx.createReports({ d, fin, club, beauty, pa, inbox }, today);
  return { d, fin, club, beauty, pa, intake, inbox, reports, today };
}
test("60 synthetic patients pass every path; unexpected rule stops are listed; vouchers balanced; reports compute", () => {
  const w = world(), out = ctx.runScenarios(w, { n: 60 });
  const allowed = new Set(["لغو عمل"]); // اختیاری
  const unexpected = Object.entries(out.errors).filter(([k]) => !allowed.has(k));
  console.log(JSON.stringify({ ...out, errors: Object.fromEntries(Object.entries(out.errors).map(([k, v]) => [k, [v.length, [...new Set(v)].slice(0, 3)]])) }, null, 1));
  assert.ok(out.completed > 5 && out.bills > 15 && out.doses > 10, "enough volume");
  assert.ok(w.fin.data.vouchers.every(v => v.lines.reduce((s, l) => s + l.debit - l.credit, 0) === 0));
  for (const k of ["sales", "booking", "surgery", "support", "ampoule", "beauty", "finance", "engagement"]) assert.ok(w.reports[k]({ from: "", to: "" }), k);
  assert.deepEqual(unexpected.map(([k]) => k), []);
});
