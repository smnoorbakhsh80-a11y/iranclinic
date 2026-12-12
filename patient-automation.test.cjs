// Real patient paths through the demo model + the patient automation core (js/42-patient-work.js). Synthetic patients only.
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const vm = require("node:vm");
const test = require("node:test");
const assert = require("node:assert/strict");
const slice = (file, a, b) => readFileSync(join(__dirname, "js", file), "utf8").split(a)[1].split(b)[0];
const ctx = vm.createContext({});
vm.runInContext(`// BEGIN CLINIC DEMO MODEL${slice("10-demo-model.js", "// BEGIN CLINIC DEMO MODEL", "// END CLINIC DEMO MODEL")}\n${slice("42-patient-work.js", "// BEGIN PATIENT AUTOMATION", "// END PATIENT AUTOMATION")}`, ctx);
const DAY = "2026-11-11";
const setup = (day = DAY) => { const d = ctx.createClinicDemo(() => new Date(`${day}T12:00:00Z`), () => 0); return { d, p: ctx.createPatientAutomation(d, () => day) }; };
const input = (d, change = {}) => ({ personId: d.people[0].id, source: d.sources[0], owner: d.owners[0], service: "surgery", date: DAY, time: "10:00", ...change });
const admitted = (d, change) => { const a = d.book(input(d, change)); d.setStatus(a.id, "arrived"); d.admit(a.id, "اولین مراجعه", "ثبت نشده", "ثبت نشده"); return d.state.appointments.find(x => x.id === a.id); };
const prepare = (d, caseId) => { for (const phase of ["consult", "preop"]) for (let i = 0; i < 2; i++) d.setWorkflowTask(caseId, phase, i, true); const s = d.state.surgeries.find(s => s.caseId === caseId && s.status === "planned"); d.recordDoctor(s.id, { members: [d.doctorCatalog.members[0]], items: [{ name: "لیگاشور", quantity: 1 }], noEquipment: false }); return s; };

test("obesity surgery: Ghouti's plan builds the 8-item checklist and a pre-op nutrition visit; paid visit ticks «تغذیه»; completion hands over to support and opens the post-op visit", () => {
  const { d, p } = setup(), a = admitted(d);
  const s = d.planSurgery(a.caseId, "2026-11-20", "فرهیختگان", "اسلیو", "غفاری");
  assert.equal(d.mizitoChecklist(a.caseId).filter(i => i.index !== undefined).length, 8);
  assert.ok(p.sync() >= 1);
  const pre = d.state.nutritionVisits.find(v => v.key === `preop:${s.id}`);
  assert.equal(pre.group, "preop"); assert.equal(pre.dueDate, "2026-11-17");
  assert.equal(p.sync(), 0, "sync twice must not duplicate");
  assert.throws(() => p.visitNutrition(pre.id, "برنامه"), /هماهنگ/);
  p.scheduleNutrition(pre.id, "2026-11-12");
  assert.throws(() => p.visitNutrition(pre.id, "برنامه"), /پرداخت/);
  p.setNutritionPayment(pre.id, "package");
  assert.throws(() => p.visitNutrition(pre.id, " "), /خلاصه/);
  p.visitNutrition(pre.id, "رژیم مایعات دو هفته قبل");
  assert.equal(d.mizitoChecklist(a.caseId).find(i => i.label === "تغذیه").done, true);
  prepare(d, a.caseId); d.completeSurgery(s.id, DAY); p.sync();
  assert.equal(d.state.followups.filter(f => f.surgeryId === s.id && f.owner === "غفاری").length, 8);
  const post = d.state.nutritionVisits.find(v => v.key === `postop:${s.id}`);
  assert.equal(post.group, "postop"); assert.equal(post.dueDate, "2026-11-25");
  assert.ok(p.groupSessions().some(g => g.days === 14 && g.members.some(m => m.caseId === a.caseId)));
  assert.equal(p.diagnose().filter(x => x.code === "NO-FOLLOWUP").length, 0);
});

test("cancelled surgery closes its pre-op nutrition visit; a new plan opens a fresh one", () => {
  const { d, p } = setup(), a = admitted(d);
  const s1 = d.planSurgery(a.caseId, "2026-11-20", "فرهیختگان", "اسلیو"); p.sync();
  d.cancelSurgery(s1.id); p.sync();
  assert.equal(d.state.nutritionVisits.find(v => v.key === `preop:${s1.id}`).status, "cancelled");
  const s2 = d.planSurgery(a.caseId, "2026-11-27", "فرهیختگان", "اسلیو"); p.sync();
  assert.equal(d.state.nutritionVisits.find(v => v.key === `preop:${s2.id}`).status, "open");
  assert.ok(d.state.automationLog.some(l => l.rule === "NUT-CANCEL"));
});

test("surgery done before the pre-op nutrition visit: visit auto-closed and flagged for diagnosis", () => {
  const { d, p } = setup(), a = admitted(d);
  const s = d.planSurgery(a.caseId, DAY, "فرهیختگان", "اسلیو"); p.sync();
  prepare(d, a.caseId); d.completeSurgery(s.id, DAY); p.sync();
  assert.equal(d.state.nutritionVisits.find(v => v.key === `preop:${s.id}`).status, "cancelled");
  assert.ok(p.diagnose().some(x => x.code === "NUT-MISSED"));
});

test("late pre-op checklist is diagnosed two days before surgery", () => {
  const { d } = setup(), a = admitted(d);
  d.planSurgery(a.caseId, "2026-11-12", "فرهیختگان", "اسلیو");
  const { p } = { p: ctx.createPatientAutomation(d, () => DAY) };
  assert.ok(p.diagnose().some(x => x.code === "PREOP-LATE"));
});

test("ampoule patient: reception creates one ampoule nutrition visit; «داخل بستهٔ عمل» is refused for non-surgery", () => {
  const { d, p } = setup(), a = admitted(d, { service: "ampoule", owner: "مسئول آمپول", personId: d.people[1].id });
  p.sync(); p.sync();
  const v = d.state.nutritionVisits.filter(v => v.key === `ampoule:${a.caseId}`);
  assert.equal(v.length, 1); assert.equal(v[0].group, "ampoule");
  assert.throws(() => p.setNutritionPayment(v[0].id, "package"), /بیمار جراحی/);
});

test("online consultation closes itself when the patient comes in person; booking outcome needs a call-center lead", () => {
  const { d, p } = setup();
  const c = p.openConsult(d.people[2].id, "", "surgeon", "کال‌سنتر · محسنی‌پور", "قبل از مراجعه");
  assert.throws(() => p.resolveConsult(c.id, "booking"), /لید/);
  assert.throws(() => p.resolveConsult(c.id, "refer", { target: "nutrition" }), /یادداشت/);
  const a = d.book(input(d, { personId: d.people[2].id })); d.setStatus(a.id, "arrived"); p.sync();
  assert.equal(c.status, "done"); assert.equal(c.outcome, "arrived");
});

test("call-center results: duplicate results do not duplicate work; nutrition goes to the group matching the patient's state", () => {
  const { d, p } = setup(), a = admitted(d); const s = d.planSurgery(a.caseId, "2026-11-20", "فرهیختگان", "اسلیو"); p.sync();
  const lead = { id: "lead-x", personId: d.people[0].id, owner: "سلمانی", service: "surgery" };
  const v = p.consultFromCallResult(lead, "مشاوره انلاین تغذیه", "");
  assert.equal(v.key, `preop:${s.id}`, "patient with a plan joins the existing pre-op visit");
  p.consultFromCallResult(lead, "مشاوره مالی", ""); p.consultFromCallResult(lead, "مشاوره مالی", "دوباره");
  assert.equal(d.state.consults.filter(c => c.type === "finance" && c.status === "open").length, 1);
  assert.equal(p.consultFromCallResult(lead, "بی پاسخ", ""), null);
});

test("Ghouti's finance and remote consultations never refer to each other; referral to another unit needs a note", () => {
  const { d, p } = setup(), c = p.openConsult(d.people[3].id, "", "finance", "کال‌سنتر");
  assert.throws(() => p.resolveConsult(c.id, "refer", { target: "remote", note: "بیمار شهرستان" }), /مقصد ارجاع/);
  assert.ok(!p.referTargetsFor("remote").includes("finance") && !p.referTargetsFor("finance").includes("remote"));
  const c2 = p.openConsult(d.people[3].id, "", "remote", "کال‌سنتر");
  p.resolveConsult(c2.id, "refer", { target: "support", note: "سؤال بعد عمل قبلی" });
  assert.ok(d.state.referrals.some(r => r.personId === d.people[3].id && r.to === "support"));
  assert.throws(() => p.resolveConsult(c2.id, "done"), /بسته/);
});

test("support keeps product purchases with validation", () => {
  const { d, p } = setup(), a = admitted(d);
  assert.throws(() => p.addPurchase(a.caseId, { product: "پودر پروتئین", quantity: "0", date: DAY, owner: "غفاری" }), /تعداد/);
  assert.throws(() => p.addPurchase(a.caseId, { product: "قرص", quantity: "1", date: DAY, owner: "غفاری" }), /محصول/);
  assert.throws(() => p.addPurchase(a.caseId, { product: "پودر وی", quantity: "1", date: "2026-11-30", owner: "غفاری" }), /تاریخ/);
  p.addPurchase(a.caseId, { product: "پودر وی", quantity: "۲", date: DAY, owner: "غفاری" });
  assert.equal(d.state.productPurchases[0].quantity, 2);
});

test("group session can be held only with a complete checklist", () => {
  const { d, p } = setup(), a = admitted(d); const s = d.planSurgery(a.caseId, DAY, "فرهیختگان", "اسلیو"); prepare(d, a.caseId); d.completeSurgery(s.id, DAY);
  const g = p.groupSessions()[0];
  assert.throws(() => p.holdSession(g.key), /چک‌لیست/);
  for (let i = 0; i < p.sessionChecklist.length; i++) p.toggleSession(g.key, i);
  p.holdSession(g.key); assert.throws(() => p.toggleSession(g.key, 0), /برگزار/);
});

test("therapeutic surgery (hernia) gets no obesity nutrition visits or group sessions", () => {
  const { d, p } = setup(), a = admitted(d, { category: "therapeutic" });
  const s = d.planSurgery(a.caseId, DAY, "فرهیختگان", "فتق"); p.sync();
  assert.equal(d.state.nutritionVisits.length, 0);
  prepare(d, a.caseId); d.completeSurgery(s.id, DAY); p.sync();
  assert.equal(d.state.nutritionVisits.length, 0); assert.equal(p.groupSessions().length, 0);
});

test("therapeutic surgery has no pre-op stage: no late-checklist diagnosis even right before surgery", () => {
  const { d } = setup(), a = admitted(d, { category: "therapeutic" });
  d.planSurgery(a.caseId, "2026-11-12", "فرهیختگان", "کیسه صفرا");
  const p = ctx.createPatientAutomation(d, () => DAY);
  assert.ok(!p.diagnose().some(x => x.code === "PREOP-LATE")); assert.equal(p.isObesity("کیسه صفرا"), false); assert.equal(p.isObesity("اسلیو/کیسه صفرا"), true);
});
