// Patient inbox routing/lead/overdue and report insights on the demo model. Synthetic data.
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const vm = require("node:vm");
const test = require("node:test");
const assert = require("node:assert/strict");
const slice = (file, a, b) => readFileSync(join(__dirname, "js", file), "utf8").split(a)[1].split(b)[0];
const ctx = vm.createContext({});
vm.runInContext([["10-demo-model.js", "CLINIC DEMO MODEL"], ["44-finance-model.js", "FINANCE MODEL"], ["51-inbox.js", "INBOX MODEL"], ["52-reports.js", "REPORTS MODEL"]].map(([f, m]) => `//${slice(f, `// BEGIN ${m}`, `// END ${m}`)}`).join("\n"), ctx);
const DAY = "2026-11-19";
const setup = () => { const d = ctx.createClinicDemo(() => new Date(`${DAY}T10:00:00Z`), () => 0); const staff = { "غفاری": "ghaffari", "سلمانی": "salmani", "محسنی‌پور": "mohseni" }; const sent = []; return { d, sent, i: ctx.createInbox(d, () => DAY, { staffByName: n => staff[n] || "", sendSms: (pid, t) => (sent.push([pid, t]), { status: "queued" }) }) }; };

test("Routing: unknown site form → Fatemeh, Instagram → Setayesh, operated patient → his support owner; same sender = same thread", () => {
  const { d, i } = setup();
  assert.equal(i.receive({ channel: "site", externalId: "f1", name: "x", text: "سلام" }).assignee, "fatemeh");
  assert.equal(i.receive({ channel: "instagram", externalId: "ig1", text: "قیمت؟" }).assignee, "setayesh");
  const p = d.registerPerson({ name: "بیمار عمل‌شده", phone: "09120000001" }), cs = { id: "c1", personId: p.id, service: "surgery", history: [] }; d.state.cases.push(cs); d.state.surgeries.push({ id: "s1", caseId: "c1", status: "completed", supportOwner: "غفاری", date: DAY });
  const t1 = i.receive({ channel: "bale", externalId: "777", phone: "+989120000001", text: "درد دارم" }), t2 = i.receive({ channel: "bale", externalId: "777", text: "لطفاً تماس بگیرید" });
  assert.equal(t1.id, t2.id); assert.equal(t1.assignee, "ghaffari"); assert.equal(t1.personId, p.id); assert.equal(t1.messages.length, 2);
});
test("Reply: SMS only to a registered patient; Bale goes to the outbox; unanswered over 2 hours is overdue; thread → patient + lead", () => {
  const { d, i, sent } = setup();
  const th = i.receive({ channel: "sms", externalId: "x", name: "ناشناس", phone: "09121112233", text: "سلام", at: "2026-11-19T06:00:00Z" });
  assert.equal(i.overdue(th), true);
  assert.throws(() => i.reply(th.id, "سلام", "سلمانی"), /ثبت/);
  const lead = i.toLead(th.id, { name: "مراجع پیامکی", service: "surgery", owner: "سلمانی" });
  assert.equal(lead.source, "پیامک"); i.reply(th.id, "در خدمتیم", "سلمانی"); assert.equal(sent.length, 1); assert.equal(i.overdue(th), false);
  const b = i.receive({ channel: "bale", externalId: "55", text: "سلام" }); i.reply(b.id, "سلام", "سلمانی"); assert.equal(i.data.outbox.at(-1).chatId, "55");
});
test("Reports: no-show insight and source conversion from panel data", () => {
  const { d } = setup(); const fin = ctx.createFinance(d, () => DAY), r = ctx.createReports({ d, fin }, () => DAY);
  for (let k = 0; k < 4; k++) { const p = d.registerPerson({ name: `ب${k}`, phone: `0912000010${k}` }), l = d.createLead(p.id, "فرم سایت", d.owners[0], "surgery"); l.receivedDate = DAY; const a = d.book({ personId: p.id, source: "فرم سایت", owner: d.owners[0], service: "surgery", date: DAY, time: d.slotTimes[k], leadId: l.id }); d.setStatus(a.id, k < 3 ? "no_show" : "arrived", k < 3 ? "بی‌پاسخ" : ""); }
  const b = r.booking({ from: DAY, to: DAY }); assert.equal(b.showRate, 25); assert.ok(b.insights.some(([lvl, t]) => lvl === "warn" && t.includes("عدم حضور")));
  const s = r.sales({ from: DAY, to: DAY }); assert.equal(s.bySource[0].key, "فرم سایت"); assert.equal(s.total.bookRate, 100);
});
