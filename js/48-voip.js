"use strict";
// تلفن و وویپ: دریافت گزارش تماس (CDR) از مرکز تلفن (ایزابل/استریسک یا ابری)، تطبیق با بیمار، تماس بی‌پاسخ ← صف تماس برگشتی،
// تماس از پنل، و گزارش به تفکیک خط/کانال، کارشناس، ساعت و روز. هستهٔ بدون DOM بین BEGIN/END؛ آزمون: voip.test.cjs.
// اتصال واقعی: سرور پرتال گزارش را از CLINIC_VOIP_CDR_URL می‌کشد (integrations.py)؛ در دمو گزارش ساختگی است.

// BEGIN VOIP MODEL
function createVoip(d, today, opts = {}) {
  const st = d.state;
  if (st.voip) return st.voip.api;
  const V = st.voip = { calls: [], callbacks: [], seq: 0, lastSync: "" };
  const fail = m => { throw new Error(m); };
  // خط‌ها = کانال ورودی (همان منبع‌های کال‌سنتر). شمارهٔ DID را مدیر در تنظیمات می‌گذارد؛ در دمو برچسب ساختگی.
  const lines = [["l-0920", "خط مستقیم ۰۹۲۰", "تماس مستقیم ۰۹۲۰", "demo-0920"], ["l-0921", "خط مستقیم ۰۹۲۱", "تماس مستقیم ۰۹۲۱", "demo-0921"], ["l-site", "خط سایت", "تماس مستقیم سایت", "demo-site"], ["l-campaign", "خط کمپین", "کمپین", "demo-campaign"], ["l-office", "خط مطب", "ورودی مطب", "demo-office"], ["l-support", "خط پشتیبانی بیماران", "پشتیبانی", "demo-support"]]
    .map(([id, name, channel, did]) => ({ id, name, channel, did }));
  const queues = { callcenter: "کال‌سنتر", support: "پشتیبانی", reception: "پذیرش", beauty: "زیبایی" };
  const extensions = [["101", "salmani", "callcenter"], ["102", "mohseni", "callcenter"], ["103", "abdollahi", "callcenter"], ["201", "reception", "reception"], ["301", "ghaffari", "support"], ["302", "melika", "support"], ["303", "ima", "support"], ["304", "khoshsorour", "support"], ["401", "beauty", "beauty"]].map(([ext, staff, queue]) => ({ ext, staff, queue }));
  const statusNames = { answered: "پاسخ‌داده", missed: "بی‌پاسخ", busy: "اشغال", failed: "ناموفق" };
  const phone = x => { let p = String(x || "").replace(/[۰-۹]/g, c => "۰۱۲۳۴۵۶۷۸۹".indexOf(c)).replace(/\D/g, ""); if (p.startsWith("0098")) p = "0" + p.slice(4); else if (p.startsWith("98") && p.length === 12) p = "0" + p.slice(2); else if (p.length === 10 && p.startsWith("9")) p = "0" + p; return p; };
  const isExt = x => extensions.some(e => e.ext === String(x));
  const extOf = ch => (String(ch || "").match(/(?:SIP|PJSIP|IAX2|Local)\/(\d{2,5})/i) || [])[1] || "";
  const toIso = v => { const t = String(v || "").trim(); const m = t.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}(?::\d{2})?)$/); if (m) return new Date(Date.parse(`${m[1]}T${m[2].length === 5 ? m[2] + ":00" : m[2]}+03:30`)).toISOString(); const n = Date.parse(t); if (!Number.isFinite(n)) fail("زمان تماس معتبر نیست."); return new Date(n).toISOString(); };
  const tehranDay = iso => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
  const tehranHour = iso => Number(new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Tehran", hour: "2-digit", hourCycle: "h23" }).format(new Date(iso)));
  const personByPhone = p => p ? d.people.find(x => phone(x.phone) === p) : null;
  // CDR استاندارد استریسک: calldate, src, dst, did, disposition, duration, billsec, uniqueid, channel, dstchannel, recordingfile
  function normalize(r) {
    const id = String(r.uniqueid || r.linkedid || ""); if (!id) fail("شناسهٔ تماس (uniqueid) نیست.");
    const src = String(r.src || ""), dst = String(r.dst || ""), srcExt = isExt(src) ? src : extOf(r.channel), dstExt = isExt(dst) ? dst : extOf(r.dstchannel);
    const line = lines.find(l => l.did && (l.did === String(r.did || "") || l.did === dst));
    const direction = r.direction || (srcExt && !isExt(dst) && !line ? "outbound" : srcExt && dstExt ? "internal" : "inbound");
    const disp = String(r.disposition || "").toUpperCase(), status = disp === "ANSWERED" ? "answered" : disp === "BUSY" ? "busy" : disp === "FAILED" ? "failed" : "missed";
    const duration = Math.max(0, Math.round(Number(r.duration) || 0)), talk = status === "answered" ? Math.max(0, Math.round(Number(r.billsec) || 0)) : 0;
    const other = phone(direction === "outbound" ? dst : src);
    return { id, at: toIso(r.calldate || r.start), direction, lineId: line?.id || (direction === "inbound" ? "l-unknown" : ""), ext: direction === "outbound" ? srcExt : dstExt, phone: other, status, wait: Math.max(0, duration - talk), talk, recording: String(r.recordingfile || "").slice(0, 200) };
  }
  function ingest(rows) {
    const added = [];
    for (const raw of rows || []) {
      let c; try { c = normalize(raw); } catch { continue; }
      if (V.calls.some(x => x.id === c.id)) continue;
      const p = personByPhone(c.phone); c.personId = p?.id || ""; c.firstEver = !V.calls.some(x => x.phone === c.phone && x.at < c.at);
      V.calls.push(c); added.push(c);
    }
    V.calls.sort((a, b) => a.at.localeCompare(b.at));
    for (const c of added) {
      if (c.direction === "inbound" && c.status !== "answered" && c.phone && !V.callbacks.some(b => b.status === "open" && b.phone === c.phone)) V.callbacks.push({ id: `cb-${globalThis.clinicId ? globalThis.clinicId(() => ++V.seq) : ++V.seq}`, phone: c.phone, personId: c.personId, lineId: c.lineId, at: c.at, status: "open", attempts: 0 });
      if (c.status === "answered" && c.phone) for (const b of V.callbacks.filter(b => b.status === "open" && b.phone === c.phone && b.at < c.at)) Object.assign(b, { status: "done", doneAt: c.at, by: c.ext, minutes: Math.round((Date.parse(c.at) - Date.parse(b.at)) / 60000) });
      if (c.direction === "outbound" && c.phone) for (const b of V.callbacks.filter(b => b.status === "open" && b.phone === c.phone)) b.attempts++;
    }
    return added;
  }
  // تماس از پنل: در دمو یک تماس خروجی پاسخ‌داده می‌سازد؛ با مرکز تلفن واقعی opts.originate.
  function originate(ext, number) {
    if (!isExt(ext)) fail("داخلی کارشناس معتبر نیست."); const p = phone(number); if (!/^0\d{10}$/.test(p)) fail("شمارهٔ مقصد معتبر نیست.");
    if (opts.originate) return opts.originate(ext, p);
    return ingest([{ uniqueid: `demo-out-${globalThis.clinicId ? globalThis.clinicId(() => ++V.seq) : ++V.seq}`, calldate: d.now(), src: ext, dst: p, disposition: "ANSWERED", duration: 75, billsec: 60, channel: `PJSIP/${ext}-x` }])[0];
  }
  function report({ from = "", to = "", lineId = "" } = {}) {
    const calls = V.calls.filter(c => (!from || tehranDay(c.at) >= from) && (!to || tehranDay(c.at) <= to));
    const inb = calls.filter(c => c.direction === "inbound" && (!lineId || c.lineId === lineId)), avg = (a, k) => a.length ? Math.round(a.reduce((s, c) => s + c[k], 0) / a.length) : 0;
    const byLine = [...lines, { id: "l-unknown", name: "خط نامشخص", channel: "—" }].map(l => { const a = inb.filter(c => c.lineId === l.id), ans = a.filter(c => c.status === "answered"); const callers = new Set(a.map(c => c.phone)); return { line: l, total: a.length, answered: ans.length, missed: a.length - ans.length, rate: a.length ? Math.round(ans.length * 100 / a.length) : 0, wait: avg(ans, "wait"), talk: avg(ans, "talk"), callers: callers.size, newCallers: new Set(a.filter(c => c.firstEver && !c.personId).map(c => c.phone)).size, known: new Set(a.filter(c => c.personId).map(c => c.phone)).size }; }).filter(r => r.total);
    const byAgent = extensions.map(e => { const a = calls.filter(c => c.ext === e.ext && c.status === "answered"); return { ext: e, inbound: a.filter(c => c.direction === "inbound").length, outbound: calls.filter(c => c.ext === e.ext && c.direction === "outbound").length, talk: a.reduce((s, c) => s + c.talk, 0), avg: avg(a, "talk") }; }).filter(r => r.inbound || r.outbound);
    const byHour = Array.from({ length: 15 }, (_, i) => i + 8).map(h => { const a = inb.filter(c => tehranHour(c.at) === h); return { hour: h, total: a.length, missed: a.filter(c => c.status !== "answered").length }; });
    const days = [...new Set(inb.map(c => tehranDay(c.at)))].sort().map(day => { const a = inb.filter(c => tehranDay(c.at) === day); return { day, total: a.length, missed: a.filter(c => c.status !== "answered").length }; });
    const cbs = V.callbacks.filter(b => (!from || tehranDay(b.at) >= from) && (!to || tehranDay(b.at) <= to));
    const done = cbs.filter(b => b.status === "done");
    return { total: inb.length, answered: inb.filter(c => c.status === "answered").length, outbound: calls.filter(c => c.direction === "outbound").length, byLine, byAgent, byHour, days, callbacksOpen: cbs.filter(b => b.status === "open").length, callbacksDone: done.length, callbackMinutes: done.length ? Math.round(done.reduce((s, b) => s + b.minutes, 0) / done.length) : 0 };
  }
  // دادهٔ نمایشی قطعی: ۳۰ روز تماس با الگوی ساعت شلوغ و نرخ پاسخ متفاوت در خط‌ها.
  function seedDemo(days = 30) {
    let x = 7; const rnd = () => (x = (x * 48271) % 2147483647) / 2147483647, rows = [], base = Date.parse(`${today()}T12:00:00Z`);
    for (let dd = days; dd >= 1; dd--) for (let i = 0; i < 14; i++) {
      const line = lines[Math.floor(rnd() * lines.length)], h = 9 + Math.floor(rnd() * 11), m = Math.floor(rnd() * 60), dayIso = new Date(base - dd * 864e5).toISOString().slice(0, 10);
      const ans = rnd() < (line.id === "l-campaign" ? 0.62 : 0.82), ext = extensions[Math.floor(rnd() * 4)].ext, num = `0912000${String(1000 + Math.floor(rnd() * 400)).slice(1)}0`, wait = 5 + Math.floor(rnd() * 40);
      rows.push({ uniqueid: `demo-${dd}-${i}`, calldate: `${dayIso} ${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00`, src: num, dst: line.did, did: line.did, disposition: ans ? "ANSWERED" : "NO ANSWER", duration: wait + (ans ? 60 + Math.floor(rnd() * 240) : 0), billsec: ans ? 60 + Math.floor(rnd() * 240) : 0, dstchannel: ans ? `PJSIP/${ext}-1` : "" });
      if (!ans && rnd() < 0.7) rows.push({ uniqueid: `demo-${dd}-${i}-cb`, calldate: `${dayIso} ${String(Math.min(h + 1, 21)).padStart(2, "0")}:${String(m).padStart(2, "0")}:30`, src: ext, dst: num, disposition: "ANSWERED", duration: 90, billsec: 80, channel: `PJSIP/${ext}-2` });
    }
    return ingest(rows).length;
  }
  const api = { lines, queues, extensions, statusNames, data: V, phone, normalize, ingest, originate, report, seedDemo, tehranDay };
  V.api = api; return api;
}
// END VOIP MODEL

// ── صفحهٔ «تلفن و وویپ» (فضای ارتباط با بیمار ← کال‌سنتر) ─────────────
const voip = createVoip(demo, () => todayISO);
if (!voip.data.calls.length) voip.seedDemo();
const voipState = { tab: "live", preset: "month", from: jalaliMonthStart(todayISO), to: todayISO, lineId: "" };
const secs = s => `${faDigits(Math.floor(s / 60))}:${faDigits(String(s % 60).padStart(2, "0"))}`;
const maskPhone = p => p ? `${faDigits(p.slice(0, 4))}•••${faDigits(p.slice(-2))}` : "—";
const callerName = c => c.personId ? person(c.personId) : `ناشناس ${maskPhone(c.phone)}`;
function renderVoip() {
  const root = byId("voip-root"); if (!root) return; root.replaceChildren();
  clubTabs(root, { live: "امروز و تماس برگشتی", reports: "گزارش خط‌ها و کانال‌ها", agents: "کارشناس‌ها و ساعت‌ها", setup: "اتصال مرکز تلفن" }, voipState.tab, k => { voipState.tab = k; renderVoip(); });
  const t = voipState.tab;
  if (t === "live") {
    const open = voip.data.callbacks.filter(b => b.status === "open").sort((a, b) => a.at.localeCompare(b.at));
    root.append(el("h3", `تماس‌های بی‌پاسخ منتظر تماس برگشتی (${faDigits(open.length)})`));
    const ext = finSel(voip.extensions.map(e => [e.ext, `${e.ext} · ${staffName(e.staff)}`]), "101"); ext.setAttribute("aria-label", "داخلی من");
    const bar = el("div", undefined, "panel list-filters"); bar.append(el("span", "داخلی من:"), ext); root.append(bar);
    finTable(root, ["تماس‌گیرنده", "زمان", "خط", "تلاش", ""], open.slice(0, 60).map(b => [b.personId ? person(b.personId) : `ناشناس ${maskPhone(b.phone)}`, `${jalaliText(voip.tehranDay(b.at))} ${new Date(b.at).toLocaleTimeString("fa-IR", { timeZone: "Asia/Tehran", hour: "2-digit", minute: "2-digit" })}`, voip.lines.find(l => l.id === b.lineId)?.name || "نامشخص", faDigits(b.attempts), action("تماس از پنل", () => guarded("voip-status", () => { voip.originate(ext.value, b.phone); renderVoip(); message("voip-status", "تماس برقرار و تماس برگشتی بسته شد."); }), "text-button")]), "تماس بی‌پاسخ بازی نیست.");
    root.append(el("h3", "آخرین تماس‌ها"));
    finTable(root, ["تماس‌گیرنده", "جهت", "خط", "داخلی", "وضعیت", "انتظار", "مکالمه"], voip.data.calls.slice(-40).reverse().map(c => [callerName(c), { inbound: "ورودی", outbound: "خروجی", internal: "داخلی" }[c.direction], voip.lines.find(l => l.id === c.lineId)?.name || "—", c.ext ? `${c.ext} · ${staffName(voip.extensions.find(e => e.ext === c.ext)?.staff || "")}` : "—", voip.statusNames[c.status], secs(c.wait), secs(c.talk)]), "");
  }
  if (t === "reports" || t === "agents") {
    const bar = el("div", undefined, "panel list-filters"); bar.append(dateRangeControl(voipState, renderVoip, "تاریخ"), selectFilter("خط", [["", "همهٔ خط‌ها"], ...voip.lines.map(l => [l.id, l.name])], voipState.lineId, v => { voipState.lineId = v; renderVoip(); })); root.append(bar);
    const r = voip.report({ from: voipState.preset === "all" ? "" : voipState.from, to: voipState.preset === "all" ? "" : voipState.to, lineId: voipState.lineId });
    const cards = el("div", undefined, "demo-metrics"); for (const [l, v, f] of [["تماس ورودی", faDigits(r.total), `${faDigits(r.answered)} پاسخ‌داده`], ["نرخ پاسخ", `${faDigits(r.total ? Math.round(r.answered * 100 / r.total) : 0)}٪`, ""], ["تماس خروجی", faDigits(r.outbound), ""], ["تماس برگشتی", faDigits(r.callbacksDone), `میانگین ${faDigits(r.callbackMinutes)} دقیقه · ${faDigits(r.callbacksOpen)} باز`]]) { const x = el("article", undefined, "panel demo-metric"); x.append(el("span", l), el("strong", v), el("small", f, "muted")); cards.append(x); } root.append(cards);
    if (t === "reports") {
      finTable(root, ["خط", "کانال (منبع)", "ورودی", "پاسخ", "بی‌پاسخ", "نرخ پاسخ", "انتظار", "مکالمه", "تماس‌گیرندهٔ جدید", "بیمار شناخته"], r.byLine.map(x => [x.line.name, x.line.channel, faDigits(x.total), faDigits(x.answered), faDigits(x.missed), `${faDigits(x.rate)}٪`, secs(x.wait), secs(x.talk), faDigits(x.newCallers), faDigits(x.known)]), "تماسی در این بازه نیست.");
      finTable(root, ["روز", "ورودی", "بی‌پاسخ"], r.days.slice(-31).reverse().map(x => [jalaliText(x.day), faDigits(x.total), faDigits(x.missed)]), "");
    } else {
      finTable(root, ["کارشناس", "صف", "پاسخ ورودی", "خروجی", "کل مکالمه", "میانگین"], r.byAgent.map(x => [`${x.ext.ext} · ${staffName(x.ext.staff)}`, voip.queues[x.ext.queue], faDigits(x.inbound), faDigits(x.outbound), secs(x.talk), secs(x.avg)]), "");
      finTable(root, ["ساعت", "ورودی", "بی‌پاسخ"], r.byHour.map(x => [`${faDigits(x.hour)}:۰۰`, faDigits(x.total), faDigits(x.missed)]), "");
    }
  }
  if (t === "setup") {
    root.append(el("p", "روش اتصال: سرور پرتال هر چند دقیقه گزارش تماس (CDR) را از مرکز تلفن می‌خواند. در ایزابل/استریسک یک نشانی گزارش (JSON یا CSV استاندارد Master.csv) بسازید و نشانی و کلید را فقط در متغیرهای محیطی CLINIC_VOIP_CDR_URL و CLINIC_VOIP_TOKEN رایانهٔ پرتال بگذارید. شمارهٔ هر خط (DID) را این‌جا به کانال وصل کنید تا گزارش به تفکیک کانال درست شود.", "data-message"));
    for (const l of voip.lines) { const f = el("form", undefined, "panel bt-form checklist-add"), did = textInput(l.did, 20); did.setAttribute("aria-label", `شمارهٔ DID ${l.name}`); f.append(el("strong", `${l.name} ← ${l.channel}`), did, submitButton("ذخیره")); f.addEventListener("submit", e => { e.preventDefault(); l.did = did.value.trim(); message("voip-status", "شمارهٔ خط ذخیره شد."); }); root.append(f); }
    finTable(root, ["داخلی", "کارشناس", "صف"], voip.extensions.map(e => [e.ext, staffName(e.staff), voip.queues[e.queue]]), "");
    root.append(action("دریافت گزارش تازه از مرکز تلفن", async () => { try { const r = await fetch("/api/integrations/voip/cdr?since=" + encodeURIComponent(voip.data.calls.at(-1)?.at || ""), { credentials: "same-origin" }); const j = await r.json(); if (!r.ok) throw new Error(j.error || "اتصال برقرار نشد."); const added = voip.ingest(j); for (const c of added.filter(c => c.direction === "inbound").slice(-3)) toast?.(`تماس ${voip.statusNames[c.status]} از ${callerName(c)}`); renderVoip(); message("voip-status", `${faDigits(added.length)} تماس تازه دریافت شد.`); } catch (e) { message("voip-status", e.message.includes("دمو") ? "در اجرای دمو گزارش ساختگی است؛ اتصال واقعی با سرور مدیریتی فعال می‌شود." : e.message, true); } }));
  }
}
document.addEventListener("clinic:view", e => { if (e.detail === "voip") renderVoip(); });
if (location.hash === "#voip") renderVoip();
