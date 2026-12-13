// Local demo only: headless Chrome on 9226 and `server.py --demo`. Synthetic data.
// Role desks for every unit, role menus, patient inbox (manual DM → patient + lead), every management report tab, mobile fit, no page errors.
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
  const as = who => run(`const s=document.querySelector('#internal-me');s.value='${who}';s.dispatchEvent(new Event('change'))`).then(() => wait(30));
  try {
    await send('Page.enable'); await send('Runtime.enable'); await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: (process.env.CLINIC_BASE_URL || 'http://localhost:8000') + '/#overview' });
    for (let i = 0; i < 100; i++) { if (await run(`typeof renderDesk==='function'&&typeof reports==='object'`)) break; await wait(80); }

    for (const who of ['manager', 'salmani', 'reception', 'ghouti', 'khoshsorour', 'nutrition', 'setayesh', 'finance', 'ghasemi']) {
      await as(who); await go('mydesk');
      assert.ok(await run(`document.querySelector('#mydesk-root').textContent.includes(staffName('${who}'))`), who);
    }
    console.log('PASS desk renders for every unit (manager, call center, reception, room, support, nutrition, marketing, finance, beauty).');

    await as('salmani'); await go('mydesk');
    const hidden = await run(`Array.from(document.querySelectorAll('.nav-list[data-space="patient"] .nav-group')).filter(g=>g.hidden).map(g=>g.querySelector('[data-toggle-group]').getAttribute('aria-controls'))`);
    // کال‌سنتر پیگیری مدارک قبل عمل را دارد (گروه اتاق قوتی فقط با همان صفحه)؛ روز عمل و طراحی پنهان.
    assert.ok(hidden.includes('nav-doctor-items') && !hidden.includes('nav-sales-items') && !hidden.includes('nav-room-items'), JSON.stringify(hidden));
    assert.ok(await run(`[...document.querySelectorAll('.nav-item[data-view="demowalkthrough"],.nav-item[data-view="scenarios"]')].every(b=>b.hidden||b.closest('[hidden]'))`), 'practice pages are manager-only');
    console.log('PASS role menu: call center sees only its own sections.');

    await as('setayesh'); await go('inbox');
    await run(`Array.from(document.querySelectorAll('#inbox-root button')).find(b=>b.textContent.startsWith('ثبت پیام دستی')).click()`); await wait(30);
    await run(`const f=document.querySelector('#inbox-root form');const i=f.querySelectorAll('input');i[0].value='کاربر آزمایشی اینستا';i[1].value='09120000999';i[2].value='سلام، برای اسلیو وقت می‌خواستم';f.requestSubmit()`); await wait(40);
    assert.ok((await run(`document.querySelector('#inbox-status').textContent`)).includes('ستایش'));
    await run(`Array.from(document.querySelectorAll('#inbox-root button')).find(b=>b.textContent==='ثبت بیمار و لید').click()`); await wait(40);
    assert.ok((await run(`document.querySelector('#inbox-status').textContent`)).includes('لید ثبت شد'), await run(`document.querySelector('#inbox-status').textContent`));
    assert.ok(await run(`demo.state.leads.some(l=>l.source==='دایرکت اینستا'&&demo.people.find(p=>p.id===l.personId)?.phone==='09120000999')`));
    console.log('PASS inbox: Instagram DM routed to Setayesh → patient + lead created with source «دایرکت اینستا».');

    // Access from the org chart: accountant sees only finance; a page outside the role goes back to the desk.
    await as('faraji'); await go('mydesk');
    const vis = await run(`Array.from(document.querySelectorAll('.nav-group')).filter(g=>!g.hidden).map(g=>g.querySelector('[data-toggle-group]').getAttribute('aria-controls'))`);
    assert.ok(vis.includes('nav-fin-items') && vis.includes('nav-reception-items') && !vis.includes('nav-sales-items') && !vis.includes('nav-beauty-items'), JSON.stringify(vis));
    await go('beautycalls'); await wait(80); assert.equal(await run(`location.hash`), '#mydesk');
    await go('account'); assert.ok(await run(`document.querySelector('#account-root').textContent.includes('حسابدار')`));
    await go('payroll'); assert.ok(await run(`document.querySelector('#payroll-root').textContent.includes('پرداختی')`));
    await as('manager'); await go('users'); assert.ok(await run(`document.querySelector('#users-root').textContent.includes('سرپرست فروش')`));
    console.log('PASS access by org chart: accountant limited to finance, blocked page returns to desk, account, payroll and users pages.');
    await as('manager'); await go('reportsmgmt');
    for (const t of ['sales', 'booking', 'surgery', 'support', 'ampoule', 'beauty', 'finance', 'engagement', 'internal']) { await run(`repState.tab='${t}';rerenderInternal()`); await wait(30); assert.ok(await run(`document.querySelectorAll('#reportsmgmt-root .demo-metric').length>0`), t); }
    console.log('PASS every management report tab renders with metrics.');

    await go('scenarios'); await run(`document.querySelector('#scenarios-root form input').value='40';document.querySelector('#scenarios-root form').requestSubmit()`); await wait(400);
    assert.ok((await run(`document.querySelector('#scenarios-status').textContent`)).includes('اجرا شد'), await run(`document.querySelector('#scenarios-status').textContent`));
    assert.ok(await run(`document.querySelector('#scenarios-root').textContent.includes('هیچ مرحله‌ای متوقف نشد')`), await run(`document.querySelector('#scenarios-root').textContent.slice(-400)`));
    for (const v of ['mydesk', 'reportsmgmt', 'billing', 'beautysales', 'club', 'surgerycontrol', 'patientfiles', 'inbox', 'fin-vouchers']) { await go(v); }
    await run(`repState.tab='finance';navigateToView('reportsmgmt')`); await wait(60); assert.ok(await run(`document.querySelector('#reportsmgmt-root .report-insights')!==null`));
    for (const t of ['sales','support','surgery']) { await run(`repState.preset='all';repState.tab='${t}';rerenderInternal()`); await wait(40); assert.ok(await run(`document.querySelectorAll('#reportsmgmt-root .bar-chart .bar-row').length>0`), 'chart '+t); }
    await go('sms'); await run(`Array.from(document.querySelectorAll('#sms-root .bt-tab')).find(b=>b.textContent==='اتوماسیون مسیر بیمار').click()`); await wait(40); assert.ok(await run(`document.querySelectorAll('#sms-root tbody tr').length>=18`));
    console.log('PASS scenarios: 40 synthetic patients through every path in the browser with no rule stop; pages and reports render on that volume.');
    const c = await run(`demo.state.cases.find(c=>demo.state.surgeries.some(s=>s.caseId===c.id&&s.status==='completed')).id`);
    await run(`openCase('${c}')`); await wait(60);
    for (const tab of ['پیام و تماس', 'مدارک', 'باشگاه و زیبایی', 'تمام سوابق مالی']) { await run(`Array.from(document.querySelectorAll('#view-patientfiles .bt-tab')).find(b=>b.textContent===${JSON.stringify(tab)}).click()`); await wait(40); }
    assert.ok(await run(`document.querySelector('#view-patientfiles').textContent.includes('ثبت‌های مالی پنل')`));
    console.log('PASS patient file: messages & calls, documents, club & beauty, and panel finance tabs.');
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    for (const v of ['mydesk', 'inbox', 'reportsmgmt']) { await go(v); assert.ok(await run(`document.documentElement.scrollWidth<=innerWidth+1`), v); }
    assert.deepEqual(errors, []);
    console.log('PASS desk, inbox and reports fit 390px; no page errors.');
  } finally { ws.close(); }
})().catch(e => { console.error(e.stack); process.exitCode = 1; });
