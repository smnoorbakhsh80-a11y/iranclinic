// VoIP CDR and website document intake on the demo model. Synthetic data only.
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const vm = require("node:vm");
const test = require("node:test");
const assert = require("node:assert/strict");
const slice = (file, a, b) => readFileSync(join(__dirname, "js", file), "utf8").split(a)[1].split(b)[0];
const ctx = vm.createContext({});
vm.runInContext(`// BEGIN${slice("10-demo-model.js", "// BEGIN CLINIC DEMO MODEL", "// END CLINIC DEMO MODEL")}\n//${slice("48-voip.js", "// BEGIN VOIP MODEL", "// END VOIP MODEL")}\n//${slice("49-intake.js", "// BEGIN INTAKE MODEL", "// END INTAKE MODEL")}`, ctx);
const DAY = "2026-11-18";
const setup = () => { const d = ctx.createClinicDemo(() => new Date(`${DAY}T08:00:00Z`), () => 0); return { d, v: ctx.createVoip(d, () => DAY), i: ctx.createIntake(d, () => DAY) }; };

test("CDR (Asterisk fields): line → channel, Tehran time, missed call opens callback, later answered call closes it", () => {
  const { v } = setup();
  const added = v.ingest([
    { uniqueid: "u1", calldate: "2026-11-18 10:05:00", src: "+989121234567", dst: "demo-0920", did: "demo-0920", disposition: "NO ANSWER", duration: 30, billsec: 0 },
    { uniqueid: "u1", calldate: "2026-11-18 10:05:00", src: "+989121234567", dst: "demo-0920", disposition: "NO ANSWER", duration: 30 },
    { uniqueid: "u2", calldate: "2026-11-18 10:40:00", src: "101", dst: "09121234567", disposition: "ANSWERED", duration: 70, billsec: 60, channel: "PJSIP/101-0001" },
  ]);
  assert.equal(added.length, 2, "duplicate uniqueid ignored");
  const c = v.data.calls[0]; assert.equal(c.lineId, "l-0920"); assert.equal(c.phone, "09121234567"); assert.equal(c.direction, "inbound"); assert.equal(c.at, "2026-11-18T06:35:00.000Z");
  const cb = v.data.callbacks[0]; assert.equal(cb.status, "done"); assert.equal(cb.minutes, 35); assert.equal(cb.by, "101");
});

test("Report by line/channel, agent and hour from demo CDR", () => {
  const { v } = setup(); v.seedDemo(10);
  const r = v.report({});
  assert.ok(r.total > 50 && r.byLine.length >= 5);
  assert.equal(r.byLine.reduce((s, x) => s + x.total, 0), r.total);
  const camp = r.byLine.find(x => x.line.id === "l-campaign"), direct = r.byLine.find(x => x.line.id === "l-0920");
  assert.ok(camp.rate < direct.rate, "campaign line answers less in the seeded pattern");
  assert.ok(r.byAgent.some(a => a.outbound > 0)); assert.ok(r.callbacksDone > 0);
  assert.throws(() => v.originate("999", "09120000000"), /داخلی/);
});

test("Intake: link per surgery case, upload lands pending, approve ticks pre-op checklist, reject needs reason; bad token/file refused", () => {
  const { d, i } = setup();
  const c = { id: "c1", personId: d.people[0].id, service: "surgery", history: [] }; d.state.cases.push(c);
  assert.throws(() => i.createLink("c1", "short"), /توکن/);
  const l = i.createLink("c1", "a".repeat(32));
  assert.throws(() => i.receive({ token: "b".repeat(32), docType: "blood", mime: "application/pdf", size: 10 }), /شناخته/);
  assert.throws(() => i.receive({ token: l.token, docType: "blood", mime: "application/x-msdownload", size: 10 }), /PDF/);
  const doc = i.receive({ id: "r1", token: l.token, docType: "blood", fileName: "x.pdf", mime: "application/pdf", size: 1000 });
  assert.equal(i.receive({ id: "r1", token: l.token, docType: "blood", mime: "application/pdf", size: 1000 }), null, "same remote file once");
  assert.equal(doc.status, "pending");
  i.review(doc.id, { decision: "approve", by: "پذیرش" });
  assert.equal(c.mizitoChecklist[2], true, "blood test ticked");
  const d2 = i.receive({ token: l.token, docType: "sono", mime: "image/jpeg", size: 1000 });
  assert.throws(() => i.review(d2.id, { decision: "reject", by: "پذیرش" }), /علت/);
  i.review(d2.id, { decision: "reject", note: "ناخوانا", by: "پذیرش" }); assert.ok(!c.mizitoChecklist[1]);
  i.createLink("c1", "c".repeat(32)); assert.throws(() => i.receive({ token: l.token, docType: "echo", mime: "image/png", size: 5 }), /غیرفعال/);
});

test("site document without link attaches by mobile + national code; mismatch or unknown stays unmatched until linked by hand", () => {
  const { d, i } = setup();
  const p = d.people[0]; p.phone = "09121234567"; p.nationalCode = "0012345678";
  const c = d.state.cases.find(x => x.personId === p.id) || (d.state.cases.push({ id: "ci1", personId: p.id, service: "surgery", history: [] }), d.state.cases.at(-1));
  const ok = i.receive({ id: "r1", phone: "+98 912 123 4567", nationalCode: "۰۰۱۲۳۴۵۶۷۸", docType: "blood", mime: "application/pdf", size: 1000 });
  assert.equal(ok.status, "pending"); assert.equal(ok.personId, p.id);
  const bad = i.receive({ id: "r2", phone: "09121234567", nationalCode: "9999999999", docType: "blood", mime: "application/pdf", size: 1000 });
  assert.equal(bad.status, "unmatched"); assert.equal(bad.caseId, null);
  i.linkDoc(bad.id, c.id); assert.equal(bad.status, "pending");
});
