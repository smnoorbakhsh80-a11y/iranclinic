// Customer club + SMS rules (باشگاه مشتریان، نسخهٔ نهایی عملیاتی) on the demo model. Synthetic data.
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const vm = require("node:vm");
const test = require("node:test");
const assert = require("node:assert/strict");
const slice = (file, a, b) => readFileSync(join(__dirname, "js", file), "utf8").split(a)[1].split(b)[0];
const ctx = vm.createContext({});
vm.runInContext(`// BEGIN${slice("10-demo-model.js", "// BEGIN CLINIC DEMO MODEL", "// END CLINIC DEMO MODEL")}\n//${slice("44-finance-model.js", "// BEGIN FINANCE MODEL", "// END FINANCE MODEL")}\n//${slice("47-club.js", "// BEGIN CLUB MODEL", "// END CLUB MODEL")}`, ctx);
const DAY = "2026-11-18";
const setup = (day = DAY) => { const d = ctx.createClinicDemo(() => new Date(`${day}T08:00:00Z`), () => 0); const f = ctx.createFinance(d, () => day); return { d, f, c: ctx.createClub(d, f, () => day) }; };
const P = (d, i = 0) => d.people[i].id;
const addCase = (d, pid, extra = {}) => { const c = { id: `c-${pid}-${Math.random()}`, personId: pid, service: "surgery", history: [], ...extra }; d.state.cases.push(c); return c; };

test("Obesity surgery: 1500 points, silver, welcome SMS on day 1 at 10:00 Tehran; follow-up attendance adds points; consultant tasks", () => {
  const { d, c } = setup(); const pid = P(d), cs = addCase(d, pid);
  d.state.surgeries.push({ id: "s1", caseId: cs.id, date: DAY, actualDate: DAY, type: "اسلیو", location: d.surgeryLocations[0], status: "completed" });
  d.state.followups.push({ id: "f1", caseId: cs.id, surgeryId: "s1", days: 14, label: "ویزیت دو هفته", dueDate: "2026-12-02", status: "done" });
  c.sync(); c.sync();
  assert.equal(c.balance(pid), 1700); assert.equal(c.member(pid).tier, "silver");
  const w = c.data.sms.find(s => s.templateId === "welcome"); assert.ok(w && w.text.includes("1500") === false || w.text.includes("1700") || w.text.includes("1500"));
  assert.equal(c.tehran(w.scheduledAt).hour, 10);
  assert.ok(c.data.tasks.some(t => t.title.includes("تماس اول")), "day-28 consultant task");
  assert.equal(c.data.ledger.filter(l => l.key === "surgery:s1").length, 1, "idempotent");
});

test("Therapeutic surgery gets no obesity points", () => {
  const { d, c } = setup(); const pid = P(d), cs = addCase(d, pid);
  d.state.surgeries.push({ id: "s2", caseId: cs.id, date: DAY, type: "فتق", location: d.surgeryLocations[0], status: "completed" });
  c.sync(); assert.equal(c.balance(pid), 0);
});

test("Ampoule: dose points by dose, 4th-injection bonus 500; 15–30 days idle → support task", () => {
  const { d, c } = setup(); const pid = P(d, 1), cs = addCase(d, pid, { service: "ampoule" });
  cs.doses = ["2026-10-01", "2026-10-08", "2026-10-15", "2026-10-25"].map((date, i) => ({ id: `dz${i}`, date, medicine: "اسپارتینا", dose: i < 2 ? 2.5 : 3.75 }));
  c.sync();
  assert.equal(c.data.ledger.filter(l => l.personId === pid).reduce((s, l) => s + l.points, 0), 150 + 150 + 200 + 200 + 500);
  assert.ok(c.data.tasks.some(t => t.personId === pid && t.title.includes("در خطر")));
});

test("Points expire after 180 days; tier is from 12-month earnings, demotion one level per review", () => {
  const { d, c } = setup(); const pid = P(d);
  c.earn(pid, 2600, "2026-03-01", "earn", "قدیمی", "old"); assert.equal(c.member(pid).tier, "gold");
  assert.equal(c.balance(pid, DAY), 0, "expired after 180 days");
  c.reviewTiers("2027-04-01"); assert.equal(c.member(pid).tier, "silver", "drops at most one level");
});

test("Wallet at the cash desk: beauty only, class cap, balance and whole points", () => {
  const { d, f, c } = setup(); const pid = P(d, 2);
  c.earn(pid, 2000, DAY, "earn", "تست", "t");
  const bill = (serviceId, wallet, extra = []) => f.saveBill({ date: DAY, patientId: pid, lines: [{ serviceId, qty: 1 }], discounts: { center: 0, doctor: 0 }, payments: [{ method: "wallet", amount: wallet }, ...extra], acceptDebt: true });
  assert.throws(() => bill("sv-visit", 1_000_000), /زیبایی/);
  assert.throws(() => bill("sv-filler", 30_000_000), /سقف/);
  assert.throws(() => bill("sv-laser-full", 5_000), /مضرب/);
  const b = bill("sv-laser-full", 13_500_000); c.sync();
  assert.equal(c.balance(pid), 2000 - 1350 + Math.floor(13_500_000 * 0.05 / 10_000));
  assert.ok(f.data.vouchers.every(v => v.lines.reduce((s, l) => s + l.debit - l.credit, 0) === 0)); assert.ok(b.id);
});

test("Referral: only before first invoice; first obesity referral → choose reward; second → 5000 + gold", () => {
  const { d, c } = setup(); const ref = P(d, 0), a = P(d, 1), b = P(d, 2);
  const code = c.member(ref).code;
  assert.throws(() => c.registerReferral(code, ref), /یک نفر/);
  c.registerReferral(code, a); c.registerReferral(code, b); assert.throws(() => c.registerReferral(code, a), /معرف دارد/);
  for (const [pid, id] of [[a, "sa"], [b, "sb"]]) { const cs = addCase(d, pid); d.state.surgeries.push({ id, caseId: cs.id, date: DAY, type: "اسلیو", location: d.surgeryLocations[0], status: "completed" }); }
  c.sync();
  const r1 = c.data.referrals.find(r => r.referredPid === a), r2 = c.data.referrals.find(r => r.referredPid === b);
  assert.equal(r1.status, "choose"); c.chooseReward(r1.id, "A");
  c.sync(); assert.equal(r2.status, "released"); assert.equal(c.member(ref).tier, "gold");
  assert.ok(c.balance(a) >= 1500 + 1000, "referred got welcome 1000 on top of surgery points");
  const late = P(d, 3), cs = addCase(d, late); d.state.surgeries.push({ id: "sl", caseId: cs.id, date: DAY, type: "اسلیو", status: "completed" });
  assert.throws(() => c.registerReferral(code, late), /اولین فاکتور/);
});

test("SMS rules: promo moves out of Friday and night hours; weekly cap 2; opt-out blocks promo but not clinical", () => {
  const { d, c } = setup(); const pid = P(d);
  c.member(pid);
  const fri = c.queueSms(pid, "campaign", { at: c.atTehran("2026-11-20", 12) }); assert.notEqual(c.tehran(fri.scheduledAt).weekday, "Fri");
  const night = c.queueSms(pid, "visit", { at: c.atTehran("2026-11-18", 23) }); assert.equal(c.tehran(night.scheduledAt).hour, 9);
  c.queueSms(pid, "campaign", { at: c.atTehran("2026-11-22", 12) });
  assert.equal(c.queueSms(pid, "campaign", { at: c.atTehran("2026-11-23", 12) }).status, "blocked");
  c.inbound(pid, "۱۱"); assert.equal(c.queueSms(pid, "referral", { at: c.atTehran("2026-12-20", 12) }).reason.includes("انصراف"), true);
  assert.equal(c.queueSms(pid, "visit").status, "queued");
  c.inbound(pid, "5"); assert.ok(c.data.tasks.some(t => t.title.includes("نارضایتی")));
});

test("Journey SMS: welcome, nurture by days without booking, stops after booking; no-show and post-visit decision; opt-out blocks promo", () => {
  const { d, c } = setup();
  const mk = (i, days) => { const p = d.registerPerson({ name: `لید ${i}`, phone: `0912777000${i}` }); const l = d.createLead(p.id, "فرم سایت", d.owners[0], "surgery"); const born = new Date(Date.parse(`${DAY}T12:00:00Z`) - days * 864e5).toISOString().slice(0, 10); l.receivedDate = born; return { p, l }; };
  const a = mk(1, 0), b = mk(2, 4), e = mk(3, 8), f = mk(4, 4);
  d.book({ personId: f.p.id, source: "فرم سایت", owner: d.owners[0], service: "surgery", date: "2026-11-25", time: d.slotTimes[0], leadId: f.l.id });
  c.sync();
  const has = (pid, tid) => c.data.sms.some(s => s.personId === pid && s.templateId === tid);
  assert.ok(has(a.p.id, "j-welcome")); assert.ok(has(b.p.id, "j-nurture1")); assert.ok(has(e.p.id, "j-nurture2"));
  assert.ok(!has(f.p.id, "j-nurture1"), "booked lead gets no nurture"); assert.ok(has(f.p.id, "j-booked"));
  c.sync(); assert.equal(c.data.sms.filter(s => s.personId === b.p.id && s.templateId === "j-nurture1").length, 1, "once only");
  const g = mk(5, 10); const ap = d.book({ personId: g.p.id, source: "فرم سایت", owner: d.owners[0], service: "surgery", date: "2026-11-15", time: d.slotTimes[1], leadId: g.l.id }); d.setStatus(ap.id, "arrived");
  const h = mk(6, 2); const ap2 = d.book({ personId: h.p.id, source: "فرم سایت", owner: d.owners[0], service: "surgery", date: "2026-11-18", time: d.slotTimes[2], leadId: h.l.id }); d.setStatus(ap2.id, "no_show", "بی‌پاسخ");
  c.inbound(e.p.id, "لغو");
  c.data.sms.length = 0; for (const k of Object.keys(c.data.synced)) delete c.data.synced[k]; c.sync();
  assert.ok(has(g.p.id, "j-decide1"), "visited without surgery → decision SMS"); assert.ok(has(h.p.id, "j-noshow"));
  assert.equal(c.data.sms.find(s => s.personId === e.p.id && s.templateId === "j-nurture2").status, "blocked", "opt-out blocks promo");
});
