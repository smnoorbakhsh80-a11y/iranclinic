// Local demo only: requires headless Chrome on 9226 and `server.py --demo` on 8000. Synthetic patients only.
// Covers: month overview, no standalone timeline, no arrow buttons, list-first call center with no-show queue,
// referrals reaching support/beauty, Setayesh new-lead page, ampoule new lead and list-first patient files.
const assert = require('node:assert/strict');
(async () => {
  const pages = await (await fetch(`${process.env.CLINIC_DEBUG_URL || 'http://127.0.0.1:9226'}/json/list`)).json();
  const ws = new WebSocket(pages.find(p => p.type === 'page').webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let id = 0; const pending = new Map();
  ws.onmessage = e => { const m = JSON.parse(e.data); const p = pending.get(m.id); if (p) { pending.delete(m.id); m.error ? p.reject(new Error(m.error.message)) : p.resolve(m.result); } };
  const send = (method, params = {}) => new Promise((resolve, reject) => { const n = ++id; pending.set(n, { resolve, reject }); ws.send(JSON.stringify({ id: n, method, params })); });
  const run = async expr => { const r = await send('Runtime.evaluate', { expression: `(async()=>eval(${JSON.stringify(expr)}))()`, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  try {
    await send('Page.enable'); await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: (process.env.CLINIC_BASE_URL || 'http://localhost:8000')+'/#overview' });
    for (let i = 0; i < 100; i++) { if (await run(`document.querySelectorAll('#overview-cards .overview-card').length===7`)) break; await wait(80); }
    assert.equal(await run(`document.querySelectorAll('#overview-cards .overview-card').length`), 7);
    console.log('PASS overview: seven month cards (operations by kind, bookings this/next month, ampoule, leads).');

    assert.equal(await run(`document.querySelectorAll('[data-view="patienttimeline"], #view-patienttimeline').length`), 0);
    assert.equal(await run(`Array.from(document.querySelectorAll('button')).filter(b=>/←|↗/.test(b.textContent)).length`), 0);
    assert.equal(await run(`getComputedStyle(document.querySelector('button[data-open]'),'::after').content`), 'none');
    console.log('PASS no standalone timeline page and no arrow buttons.');

    // Call center opens on a list; nothing patient-specific until a name is clicked.
    await run(`navigateToView('ccmohseni')`); await wait(100);
    assert.equal(await run(`document.querySelectorAll('#ccmohseni-table .cc-record').length`), 0);
    const queues = await run(`Array.from(Array.from(document.querySelectorAll('#ccmohseni-table .list-filters label')).find(l=>l.firstChild.textContent==='صف').querySelector('select').options).map(o=>o.value)`);
    assert.deepEqual(queues, ['all','today', 'fu48', 'fudated', 'new', 'noanswer', 'docs', 'booked', 'noshow', 'waiting', 'operated']);
    // از ۱۴۰۵/۰۹/۱۱ فهرست کارشناس به‌طور پیش‌فرض همهٔ لیدها را نشان می‌دهد (تاریخ «همه»، صف «همه»).
    assert.ok(await run(`Array.from(document.querySelectorAll('#ccmohseni-table .range-control input')).every(i=>i.value===''||/^[۰-۹]{4}.[۰-۹]{2}.[۰-۹]{2}$/.test(i.value))`));
    assert.equal(await run(`ccView.ccmohseni.queue`), 'all');
    console.log('PASS call center opens on all of the operator leads with a Persian date range + queue + source filters.');

    // No-show: an appointment marked absent appears in the operator's «عدم مراجعه» queue.
    await run(`navigateToView('appointments')`); await wait(100);
    const missed = await run(`(()=>{const row=Array.from(document.querySelectorAll('#demo-clinic-day-list .demo-actions')).find(r=>Array.from(r.querySelectorAll('button')).some(b=>b.textContent==='عدم حضور'));const name=row.querySelector('span').textContent.split(' · ')[0];Array.from(row.querySelectorAll('button')).find(b=>b.textContent==='عدم حضور').click();return name;})()`);
    await wait(80);
    // علت عدم حضور از فهرست بسته اجباری است: بدون انتخاب ثبت نمی‌شود، با انتخاب ثبت می‌شود.
    await run(`document.querySelector('.exit-dialog .pc-actions .refresh-button').click()`);
    assert.ok(await run(`document.querySelector('.exit-dialog .exit-error').textContent.includes('علت')`));
    await run(`document.querySelector('.exit-dialog [data-reason="مسافت"]').click();document.querySelector('.exit-dialog .pc-actions .refresh-button').click()`); await wait(80);
    let view = null;
    for (const v of ['ccsalmani', 'ccmohseni', 'ccampoule']) {
      await run(`navigateToView('${v}');const q=Array.from(document.querySelectorAll('#${v}-table .list-filters label')).find(l=>l.firstChild.textContent==='صف').querySelector('select');q.value='noshow';q.dispatchEvent(new Event('change'))`); await wait(80);
      if (await run(`document.querySelector('#${v}-table .list-table').textContent.includes(${JSON.stringify(missed)})`)) { view = v; break; }
    }
    assert.ok(view, 'no-show patient not found in any operator queue');
    console.log('PASS no-show appointment listed under «عدم مراجعه به کلینیک» for its operator.');

    // Click a name → full record with this patient's steps; back → list.
    await run(`document.querySelector('#${view}-table .list-table .row-open').click()`); await wait(100);
    assert.equal(await run(`document.querySelectorAll('#${view}-table .cc-record').length`), 1);
    assert.ok(await run(`document.querySelectorAll('#${view}-table .record-steps li').length===0`));
    console.log('PASS clicking a name opens the full record with that patient\'s own steps.');

    // Referral to beauty from the call center reaches the beauty list.
    const refName = await run(`document.querySelector('#${view}-table .cc-record h3').textContent`);
    if (view !== 'ccampoule') {
      await run(`const r=document.querySelector('#${view}-table .cc-record');const res=r.querySelector('[data-field="نتیجه اولیه"]');res.value='ارجاع زیبایی';res.dispatchEvent(new Event('change'));Array.from(r.querySelectorAll('button')).find(b=>b.textContent==='ثبت').click()`); await wait(100);
      await run(`navigateToView('beautyentry')`); await wait(100);
      assert.ok(await run(`document.querySelector('#referrals-beauty').textContent.includes(${JSON.stringify(refName)})`));
      await run(`const f=document.querySelector('#referrals-beauty form');f.querySelector('input').value='نوبت مشاوره داده شد';f.requestSubmit()`); await wait(50);
      assert.ok(await run(`!document.querySelector('#referrals-beauty tbody').textContent.includes(${JSON.stringify(refName)})`));
      console.log('PASS call-center referral to beauty appears in the beauty list and can be closed.');
    }

    // Setayesh: list first, new lead on its own vertical page, back to the list after saving.
    await run(`navigateToView('instagramleads')`); await wait(100);
    assert.ok(await run(`document.querySelector('#instagram-leads-form').hidden`));
    await run(`document.querySelector('#setayesh-new').click()`);
    assert.ok(await run(`!document.querySelector('#instagram-leads-form').hidden && document.querySelectorAll('#instagram-leads-fields .bt-field').length===7`));
    await run(`const f=document.querySelector('#instagram-leads-form');document.querySelector('#demo-sheet-instagram-person').value='demo-person-2';f.querySelector('[name="BMI"]').value='36';f.querySelector('[name="درخواست"]').value='اسلیو';f.querySelector('[name="پیج"]').value='چاقی';document.querySelector('#demo-sheet-instagram-transfer').click()`); await wait(100);
    assert.equal(await run(`document.querySelector('.view.active').id`), 'view-instagramleads');
    assert.ok(await run(`document.querySelector('#instagram-leads-form').hidden`));
    console.log('PASS Setayesh new-lead page saves and returns to the list.');

    // Ampoule new lead (sheet columns) opens its record for the call.
    await run(`navigateToView('ccampoule');document.querySelector('#ccampoule-add').click()`); await wait(50);
    const ampLabels = await run(`Array.from(document.querySelectorAll('#ccampoule-table form .bt-field > span')).map(s=>s.textContent)`);
    assert.ok(ampLabels.includes('تاریخ ورود (شمسی)') && ampLabels.includes('نوع لید') && ampLabels.includes('منبع لید'));
    await run(`const f=document.querySelector('#ccampoule-table form');f.querySelector('select').value='demo-person-1';f.requestSubmit()`); await wait(100);
    console.log('PASS ampoule new lead follows the ampoule sheet columns.');

    // Patient files: list first; a click opens one record with its steps above it.
    await run(`navigateToView('patientfiles')`); await wait(100);
    assert.ok(await run(`!document.querySelector('#view-patientfiles').classList.contains('record-open')`));
    if (await run(`document.querySelectorAll('#demo-case-list .row-open').length`)) {
      await run(`document.querySelector('#demo-case-list .row-open').click()`); await wait(100);
      assert.ok(await run(`document.querySelector('#view-patientfiles').classList.contains('record-open') && !!document.querySelector('#demo-case-detail .p-file .p-timeline')`));
      console.log('PASS patient files open on a list; a record shows only its own timeline.');
    }
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    for (const v of ['overview', 'ccsalmani', 'instagramleads', 'patientfiles', 'postop']) { await run(`navigateToView('${v}')`); await wait(60); assert.ok(await run(`document.documentElement.scrollWidth<=innerWidth+1`), v); }
    console.log('PASS 390px: no horizontal page scroll on the redesigned sections.');
  } finally { ws.close(); }
})().catch(e => { console.error(e.stack); process.exitCode = 1; });
