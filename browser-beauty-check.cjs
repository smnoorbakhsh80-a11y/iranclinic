// Local demo only: headless Chrome on 9226 and `server.py --demo`. Synthetic data.
// Beauty: call → booking → in-person consult → sale at the beauty page → cash-desk bill, club points, booking done; mobile fit.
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
  const set = (root, label, value) => run(`(()=>{const l=Array.from(document.querySelectorAll('${root} label')).find(l=>l.querySelector(':scope>span')?.textContent===${JSON.stringify(label)});const c=l.querySelector('select,input,textarea');c.value=${JSON.stringify(value)};c.dispatchEvent(new Event('change'));c.dispatchEvent(new Event('blur'));})()`);
  const status = v => run(`document.querySelector('#${v}-status').textContent`);
  try {
    await send('Page.enable'); await send('Runtime.enable'); await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: (process.env.CLINIC_BASE_URL || 'http://localhost:8000') + '/#overview' });
    for (let i = 0; i < 100; i++) { if (await run(`typeof beauty==='object'`)) break; await wait(80); }
    const pid = await run(`demo.people[2].id`);

    await go('beautycalls'); await run(`Array.from(document.querySelectorAll('#beautycalls-root button')).find(b=>b.textContent==='ثبت تماس').click()`); await wait(30);
    await set('#beautycalls-root', 'بیمار', pid); await set('#beautycalls-root', 'منبع ورودی لید', 'اینستاگرام'); await set('#beautycalls-root', 'بازه پس از عمل', 'ماه ۶');
    await set('#beautycalls-root', 'نیاز بیمار', 'چروک و خطوط'); await set('#beautycalls-root', 'نتیجهٔ اولیه', 'نوبت رزرو شد'); await set('#beautycalls-root', 'خدمت رزرو شده', 'بوتاکس'); await set('#beautycalls-root', 'تاریخ رزرو خدمات', await run(`jalaliText(todayISO)`));
    await run(`document.querySelector('#beautycalls-root form').requestSubmit()`); await wait(40);
    assert.ok((await status('beautycalls')).includes('تماس ثبت شد'), await status('beautycalls'));
    console.log('PASS call: Instagram lead, stage from manual range, booking recorded.');

    await go('beautyconsult'); await run(`Array.from(document.querySelectorAll('#beautyconsult-root button')).find(b=>b.textContent==='ثبت مشاورهٔ حضوری').click()`); await wait(30);
    await set('#beautyconsult-root', 'بیمار', pid); await set('#beautyconsult-root', 'خدمت پیشنهادی', 'بوتاکس'); await set('#beautyconsult-root', 'نتیجه مشاوره', 'خرید همان روز'); await run(`document.querySelector('#beautyconsult-root form').requestSubmit()`); await wait(40);
    assert.ok(await run(`demo.state.appointments.some(a=>a.personId===${JSON.stringify(pid)}&&a.service==='beauty'&&a.requestedServices?.includes('بوتاکس'))`), 'same-day consultation sends the patient to reception');

    await go('beautysales'); await run(`Array.from(document.querySelectorAll('#beautysales-root button')).find(b=>b.textContent==='ثبت فروش زیبایی').click()`); await wait(30);
    await set('#beautysales-root', 'بیمار', pid);
    const botox = await run(`beauty.catalog.find(c=>c.name==='بوتاکس خط اخم و پیشانی کامل').id`);
    await run(`const r=document.querySelector('#beautysales-root .minutes-row');r.querySelector('select').value='${botox}'`);
    await run(`const r=document.querySelector('#beautysales-root .pay-row');const m=r.querySelector('select');m.value='pos';m.dispatchEvent(new Event('change'));const a=r.querySelectorAll('input')[0];a.value='۲۱ میلیون';a.dispatchEvent(new Event('blur'));document.querySelector('#beautysales-root form').requestSubmit()`); await wait(60);
    assert.ok((await status('beautysales')).includes('اینستاگرام'), await status('beautysales'));
    assert.equal(await run(`beauty.data.calls.find(c=>c.personId==='${pid}'&&c.bookedService).serviceStatus`), 'انجام شد');
    assert.ok(await run(`beauty.consultAuto(beauty.data.consults.at(-1)).bought`));
    assert.ok(await run(`fin.data.bills.some(b=>b.id===beauty.data.sales.at(-1).billId)`));
    console.log('PASS sale: source from call file, cash-desk bill posted, booking → done, consult converted.');

    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    for (const v of ['beautycalls', 'beautyconsult', 'beautysales']) { await go(v); assert.ok(await run(`document.documentElement.scrollWidth<=innerWidth+1`), v); }
    assert.deepEqual(errors, []);
    console.log('PASS beauty pages fit 390px; no page errors.');
  } finally { ws.close(); }
})().catch(e => { console.error(e.stack); process.exitCode = 1; });
