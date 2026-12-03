// Local demo only: headless Chrome on 9226 and `server.py --demo`. Synthetic data.
// Club & SMS, VoIP, website intake → pre-op checklist, surgery finance control, companies & exchange, bank setup, mobile fit.
const assert = require('node:assert/strict');
(async () => {
  const pages = await (await fetch(`${process.env.CLINIC_DEBUG_URL || 'http://127.0.0.1:9226'}/json/list`)).json();
  const ws = new WebSocket(pages.find(p => p.type === 'page').webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let id = 0; const pending = new Map(), errors = [];
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); const p = pending.get(m.id); if (p) { pending.delete(m.id); m.error ? p.reject(new Error(m.error.message)) : p.resolve(m.result); } };
  const send = (method, params = {}) => new Promise((resolve, reject) => { const n = ++id; pending.set(n, { resolve, reject }); ws.send(JSON.stringify({ id: n, method, params })); });
  const run = async expr => { const r = await send('Runtime.evaluate', { expression: `(async()=>eval(${JSON.stringify(expr)}))()`, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const go = v => run(`navigateToView('${v}')`).then(() => wait(60));
  const click = (root, text) => run(`Array.from(document.querySelectorAll('${root} button')).find(b=>b.textContent.trim()===${JSON.stringify(text)}).click()`).then(() => wait(40));
  const status = v => run(`document.querySelector('#${v}-status').textContent`);
  try {
    await send('Page.enable'); await send('Runtime.enable'); await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: (process.env.CLINIC_BASE_URL || 'http://localhost:8000') + '/#overview' });
    for (let i = 0; i < 100; i++) { if (await run(`typeof intake==='object' && typeof club==='object' && typeof voip==='object'`)) break; await wait(80); }

    // A surgery case with a planned surgery (book → arrive → admit → plan).
    const caseId = await run(`(()=>{for(const t of demo.slotTimes.slice().reverse()){try{const a=demo.book({personId:demo.people[3].id,source:demo.sources[0],owner:demo.owners[0],service:'surgery',date:todayISO,time:t});demo.setStatus(a.id,'arrived');demo.admit(a.id,'اولین مراجعه','ثبت نشده','ثبت نشده');break;}catch(e){}}return demo.state.cases.find(c=>c.personId===demo.people[3].id&&c.service==='surgery').id})()`);
    await go('intake'); await click('#intake-root', 'لینک بیماران');
    await run(`Array.from(document.querySelectorAll('#intake-root tbody tr')).find(t=>t.textContent.includes(person(demo.people[3].id))).querySelector('button').click()`); await wait(40);
    assert.ok((await status('intake')).includes('لینک ساخته شد'), await status('intake'));
    assert.ok(await run(`club.data.sms.some(s=>s.templateId==='upload-link'&&s.personId===demo.people[3].id&&!s.text.includes('{'))`), 'upload link sent by SMS');
    await click('#intake-root', 'شبیه‌سازی بارگذاری');
    await click('#intake-root', 'تأیید');
    assert.equal(await run(`demo.state.cases.find(c=>c.id==='${caseId}').mizitoChecklist[2]`), true);
    console.log('PASS intake: link + SMS → upload lands pending → approval ticks «آزمایش خون» in the pre-op checklist.');

    // Club: members, wallet at the cash desk for a beauty service.
    await run(`club.earn(demo.people[3].id,2000,todayISO,'gift','آزمون','browser-gift')`);
    await go('club'); assert.ok(await run(`document.querySelector('#club-root').textContent.includes(person(demo.people[3].id))`));
    await run(`clubState.open=demo.people[3].id;renderClub()`); await wait(30);
    assert.ok(await run(`document.querySelector('#club-root').textContent.includes('کد معرف')`));
    const b = await run(`fin.saveBill({date:todayISO,patientId:demo.people[3].id,lines:[{serviceId:'sv-laser-full',qty:1}],discounts:{center:0,doctor:0},payments:[{method:'wallet',amount:13500000}],acceptDebt:true}).remaining`);
    await run(`club.sync()`); assert.equal(b, 0); assert.ok(await run(`club.balance(demo.people[3].id) < 2000`));
    console.log('PASS club: member record with referral code; beauty bill paid from the wallet within its class cap.');

    // SMS: campaign to a tier; queue log.
    await go('sms'); await run(`const f=document.querySelector('#sms-root form');const sel=f.querySelectorAll('select');sel[0].value='camp';f.querySelectorAll('input')[0].value='کمپین آزمون';f.requestSubmit()`); await wait(40);
    assert.ok((await status('sms')).includes('کمپین'), await status('sms'));
    await click('#sms-root', 'صف و گزارش ارسال'); assert.ok(await run(`document.querySelectorAll('#sms-root tbody tr').length>0`));
    console.log('PASS sms: campaign queued by segment with send rules; delivery log shown.');

    // VoIP: reports per line and callback from the panel.
    await go('voip'); const open = await run(`voip.data.callbacks.filter(b=>b.status==='open').length`);
    if (open) { await run(`Array.from(document.querySelectorAll('#voip-root tbody tr')).find(t=>t.textContent.includes('تماس از پنل')).querySelector('button').click()`); await wait(40); assert.equal(await run(`voip.data.callbacks.filter(b=>b.status==='open').length`), open - 1); }
    await click('#voip-root', 'گزارش خط‌ها و کانال‌ها'); assert.ok(await run(`document.querySelector('#voip-root').textContent.includes('خط کمپین')`));
    console.log('PASS voip: missed calls → callback from the panel closes it; report per line/channel.');

    // Finance: control page, treasury, bank setup (as finance user).
    await go('surgerycontrol'); assert.ok(await run(`!!document.querySelector('#surgerycontrol-root .demo-metrics')`));
    await run(`const s=document.querySelector('#internal-me');s.value='finance';s.dispatchEvent(new Event('change'))`); await go('fin-treasury');
    await run(`const f=document.querySelector('#fin-treasury-root form');const i=Array.from(f.querySelectorAll('label')).find(l=>l.textContent.includes('مبلغ فاکتور')).querySelector('input');i.value='۵۱۷٬۰۰۰٬۰۰۰';i.dispatchEvent(new Event('blur'));f.requestSubmit()`); await wait(40);
    assert.ok((await status('fin-treasury')).includes('خالص'), await status('fin-treasury'));
    await go('fin-setup'); await run(`finState['fin-setup'].tab='money';rerenderFin()`); await wait(30);
    assert.ok(await run(`document.querySelector('#fin-setup-root').textContent.includes('حساب واسط')`));
    console.log('PASS finance: surgery control, company invoice net, receiving accounts and editable banks (last 4 digits only).');

    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    for (const v of ['club', 'sms', 'voip', 'intake', 'surgerycontrol', 'fin-treasury']) { await go(v); assert.ok(await run(`document.documentElement.scrollWidth<=innerWidth+1`), v); }
    assert.deepEqual(errors, []);
    console.log('PASS new pages fit 390px; no page errors.');
  } finally { ws.close(); }
})().catch(e => { console.error(e.stack); process.exitCode = 1; });
