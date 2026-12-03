// Beauty calls (قاسمی/درسا) + in-person consults + income, linked to surgery, support, finance and club. Synthetic data.
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const vm = require("node:vm");
const test = require("node:test");
const assert = require("node:assert/strict");
const slice = (file, a, b) => readFileSync(join(__dirname, "js", file), "utf8").split(a)[1].split(b)[0];
const ctx = vm.createContext({});
vm.runInContext(`// BEGIN${slice("10-demo-model.js", "// BEGIN CLINIC DEMO MODEL", "// END CLINIC DEMO MODEL")}\n//${slice("44-finance-model.js", "// BEGIN FINANCE MODEL", "// END FINANCE MODEL")}\n//${slice("47-club.js", "// BEGIN CLUB MODEL", "// END CLUB MODEL")}\n//${slice("50-beauty.js", "// BEGIN BEAUTY MODEL", "// END BEAUTY MODEL")}`, ctx);
const DAY = "2026-11-18";
const setup = () => { const d = ctx.createClinicDemo(() => new Date(`${DAY}T08:00:00Z`), () => 0); const f = ctx.createFinance(d, () => DAY); const c = ctx.createClub(d, f, () => DAY); return { d, f, c, b: ctx.createBeauty(d, f, c, () => DAY) }; };
const operated = (d, i, date, type = "اسلیو") => { const pid = d.people[i].id, cs = { id: `c${i}`, personId: pid, service: "surgery", history: [] }; d.state.cases.push(cs); d.state.surgeries.push({ id: `s${i}`, caseId: cs.id, date, actualDate: date, type, status: "completed", supportOwner: "ملیکا" }); return pid; };

test("Script stage from surgery date; attempts per stage; next date required unless booked/no need; manual range only without surgery date", () => {
  const { d, b } = setup(); const pid = operated(d, 0, "2026-08-10");
  assert.equal(b.stageFor(pid, DAY), "ماه ۳");
  assert.throws(() => b.saveCall({ personId: pid, seller: "قاسمی", callStatus: "پاسخ نداد" }), /پیگیری بعدی/);
  assert.throws(() => b.saveCall({ personId: pid, seller: "قاسمی", callStatus: "پاسخ داد", result: "در حال تصمیم‌گیری", nextDate: "2026-11-25", range: "ماه ۶" }), /دستی/);
  const c1 = b.saveCall({ personId: pid, seller: "قاسمی", callStatus: "پاسخ نداد", nextDate: "2026-11-20" });
  const c2 = b.saveCall({ personId: pid, seller: "قاسمی", callStatus: "پاسخ داد", need: "ریزش یا کم‌شدن حجم مو", offered: "پکیج مو ۳ ماهه (PRP و مزو)", result: "نوبت رزرو شد", bookedService: "پکیج مو ۳ ماهه (PRP و مزو)", bookedDate: "2026-11-19" });
  assert.equal(c1.source, "عمل شده"); assert.equal(c2.attempts, 2); assert.equal(c2.serviceStatus, "رزرو شد"); assert.equal(c1.nextDate, "", "older follow-up closed");
  const other = d.people[1].id; assert.throws(() => b.saveCall({ personId: other, seller: "درسا", source: "اینستاگرام", callStatus: "پاسخ داد", result: "سایر", nextDate: "2026-11-20", range: "دیروز" }), /بازه/);
  assert.equal(b.saveCall({ personId: other, seller: "درسا", source: "اینستاگرام", callStatus: "پاسخ داد", result: "سایر", nextDate: "2026-11-20", range: "ماه ۶" }).stage, "ماه ۶");
});

test("Automatic leads: Dorsa 7 days after an obesity surgery (not therapeutic); support referral to beauty → Ghasemi", () => {
  const { d, b } = setup(); operated(d, 0, "2026-11-05"); operated(d, 1, "2026-11-05", "فتق"); operated(d, 2, "2026-11-15");
  d.refer(d.people[3].id, "beauty", "پشتیبانی", "علاقه به لیزر");
  b.sync(); b.sync();
  const auto = b.data.calls.filter(c => c.auto);
  assert.equal(JSON.stringify(auto.map(c => [c.personId, c.seller]).sort()), JSON.stringify([[d.people[0].id, "درسا"], [d.people[3].id, "قاسمی"]].sort()));
});

test("Sale → cash-desk bill (voucher, beauty warehouse package), source from call file, booking marked done, consult converted, club points", () => {
  const { d, f, c, b } = setup(); const pid = operated(d, 0, "2026-08-10");
  b.saveCall({ personId: pid, seller: "قاسمی", callStatus: "پاسخ داد", result: "نوبت رزرو شد", bookedService: "PRP / PRF", bookedDate: DAY });
  const x = b.saveConsult({ personId: pid, consultant: "پزشک", arrival: "رزرو از تماس تلفنی", result: "رزرو انجام خدمت" });
  const prp = b.catalog.find(s => s.name === "PRP هر ناحیه");
  const before = f.stock("p-prp-kit", "wh-beauty");
  const s = b.saveSale({ personId: pid, seller: "قاسمی", payStatus: "پرداخت شده", lines: [{ serviceId: prp.id, qty: 1 }], payments: [{ method: "pos", posId: "pos-2", amount: 55_000_000 }] });
  assert.equal(s.source, "عمل شده"); assert.equal(s.total, 55_000_000); assert.equal(s.payStatus, "پرداخت شده"); assert.ok(s.cost > 0 && s.profit < s.total);
  assert.equal(f.stock("p-prp-kit", "wh-beauty"), before - 1);
  assert.equal(b.data.calls.find(k => k.bookedService).serviceStatus, "انجام شد");
  const a = b.consultAuto(x); assert.equal(a.bought, true); assert.equal(a.daysToBuy, 0); assert.equal(a.previousCaller, "قاسمی");
  c.sync(); assert.ok(c.data.ledger.some(l => l.key === `bill:${s.billId}` && l.points === Math.floor(55_000_000 * 0.05 / 10_000)));
  assert.ok(f.data.vouchers.every(v => v.lines.reduce((t, l) => t + l.debit - l.credit, 0) === 0));
});

test("Payment status: partial payment → debtor; internal free → zero; deduction from salary refuses payments; sale outside call file", () => {
  const { d, b } = setup(); const pid = d.people[4].id, laser = b.catalog.find(s => s.name === "فول بادی" && s.group.includes("بانوان"));
  const s1 = b.saveSale({ personId: pid, seller: "پذیرش", payStatus: "پرداخت شده", lines: [{ serviceId: laser.id }], payments: [{ method: "cash", boxId: "box-cash", amount: 5_000_000 }] });
  assert.equal(s1.payStatus, "بدهکار"); assert.equal(s1.debt, 8_500_000); assert.equal(s1.source, "در فایل تماس نیست");
  assert.equal(b.saveSale({ personId: pid, seller: "سایر", payStatus: "رایگان/داخلی", lines: [{ serviceId: laser.id }] }).total, 0);
  assert.throws(() => b.saveSale({ personId: pid, seller: "سایر", payStatus: "کسر از حقوق", lines: [{ serviceId: laser.id }], payments: [{ method: "cash", boxId: "box-cash", amount: 10 }] }), /کسر از حقوق/);
  const m = b.monthly(iso => iso.slice(0, 7)); assert.equal(m[0].people, 1); assert.equal(m[0].debt, 8_500_000);
});

test("Advisor call closes the club's due beauty task and records the need tag; overdue booking diagnosed", () => {
  const { d, c, b } = setup(); const pid = operated(d, 0, "2026-10-15");
  c.sync(); const task = c.data.tasks.find(t => t.personId === pid && t.owner === "beauty" && t.due <= "2026-11-15"); assert.ok(task);
  b.saveCall({ personId: pid, seller: "درسا", callStatus: "پاسخ داد", need: "ریزش یا کم‌شدن حجم مو", result: "نوبت رزرو شد", bookedService: "مزو مو", bookedDate: "2026-11-10" });
  assert.equal(task.status, "done"); assert.ok(c.member(pid).needs.includes("مو"));
  assert.ok(b.diagnose().some(i => i.code === "BOOKED-NO-OUTCOME"));
});
