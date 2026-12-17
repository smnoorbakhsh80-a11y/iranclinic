// Local demo only: headless Chrome on 9226 and `server.py --demo`. Synthetic patients only.
// One real obesity patient through the real pages: call center → booking → attendance → reception → Ghouti's room,
// then the automation: pre-op checklist + pre-op nutrition visit; surgery completion → support (no surgical checklist,
// purchases and referrals), post-op nutrition visit and group sessions. Prints the process diagnosis of the demo.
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
  const field = (root, label) => `Array.from(document.querySelectorAll('${root} label')).find(l=>l.firstChild.textContent===${JSON.stringify(label)}).querySelector('select,input')`;
  try {
    await send('Page.enable'); await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: (process.env.CLINIC_BASE_URL || 'http://localhost:8000') + '/#ccsalmani' });
    for (let i = 0; i < 100; i++) { if (await run(`typeof pa==='object' && !!document.querySelector('#ccsalmani-table .list-filters')`)) break; await wait(80); }

    // Call center → «نوبت مطب جراحی» → booking calendar → empty slot.
    await run(`const p=${field('#ccsalmani-table .list-filters', 'بازهٔ تاریخ')};p.value='all';p.dispatchEvent(new Event('change'))`); await wait(40);
    await run(`const q=${field('#ccsalmani-table .list-filters', 'صف')};q.value='new';q.dispatchEvent(new Event('change'))`); await wait(40);
    const target = await run(`document.querySelector('#ccsalmani-table .list-table .row-open').textContent`);
    await run(`document.querySelector('#ccsalmani-table .list-table .row-open').click()`); await wait(40);
    await run(`const r=document.querySelector('#ccsalmani-table .cc-record');const res=r.querySelector('[data-field="نتیجه اولیه"]');res.value='نوبت مطب جراحی';res.dispatchEvent(new Event('change'))`); await wait(80);
    await run(`document.querySelector('#booking-day .slot.empty').click()`); await wait(80);
    // Clinic day «حضور» → reception → save.
    await run(`navigateToView('clinicday')`); await wait(40);
    await run(`Array.from(Array.from(document.querySelectorAll('#demo-clinic-day-list .clinic-row')).find(r=>r.textContent.includes(${JSON.stringify(target)})).querySelectorAll('button')).find(b=>b.textContent==='حضور').click()`); await wait(80);
    await run(`(document.getElementById('demo-reception-no-history').checked=true,document.querySelector('#demo-reception-form .rec-items .minutes-row')||(document.getElementById('demo-reception-no-items').checked=true),document.querySelector('#demo-reception-form').requestSubmit())`); await wait(80);
    const caseId = await run(`demo.state.cases.filter(c=>person(c.personId)===${JSON.stringify(target)}).at(-1).id`);
    // Ghouti's room books the surgery (real form).
    await run(`openUnifiedRoom(${JSON.stringify(caseId)})`); await wait(60);
    const day = await run(`addDays(todayISO, 6)`);
    await run(`const f=document.querySelector('#unified-room-root form');const set=(l,v)=>{const c=Array.from(f.querySelectorAll('label')).find(x=>x.firstChild.textContent===l).querySelector('select,input');c.value=v;};set('نوع عمل','اسلیو');set('بیمارستان','عرفان نیایش');set('پشتیبان','غفاری');const cal=document.querySelector('#room-surgery-calendar');const d=Array.from(cal.querySelectorAll('[data-day]')).find(x=>x.dataset.day>todayISO&&!x.disabled)||cal.querySelector('[data-day="'+todayISO+'"]');d.click();set('قیمت (ریال)','۱۵۰۰۰۰۰۰۰');f.requestSubmit()`); await wait(100);
    const s = await run(`JSON.stringify(demo.state.surgeries.filter(s=>s.caseId===${JSON.stringify(caseId)}&&s.status==='planned').at(-1)||null)`);
    assert.ok(JSON.parse(s), 'Ghouti room must plan the surgery: ' + await run(`document.querySelector('#unified-room-status')?.textContent`));
    const sid = JSON.parse(s).id;
    await run(`navigateToView('preopcheck')`); await wait(40);
    assert.ok(await run(`document.querySelector('#preopcheck-root tbody').textContent.includes(${JSON.stringify(target)})`), 'pre-op list shows the patient');
    assert.ok(await run(`demo.state.nutritionVisits.some(v=>v.key==='preop:${sid}'&&v.status==='open')`), 'pre-op nutrition visit created');
    console.log('PASS real path: call center → booking → attendance → reception → Ghouti room; pre-op checklist and pre-op nutrition visit created automatically.');

    // Pre-op nutrition visit through the nutrition page ticks «تغذیه».
    await run(`nutritionState.open=demo.state.nutritionVisits.find(v=>v.key==='preop:${sid}').id;navigateToView('nutrition')`); await wait(40);
    await run(`const f=document.querySelector('#nutrition-root form');const set=(l,v)=>{const c=Array.from(f.querySelectorAll('label')).find(x=>x.querySelector(':scope>span')?.textContent===l).querySelector('select,input,textarea');c.value=v;};set('زمان ویزیت',jalaliText(todayISO));set('پرداخت','package');set('خلاصهٔ ویزیت و برنامهٔ غذایی','رژیم مایعات');Array.from(f.querySelectorAll('button')).find(b=>b.textContent==='ویزیت انجام شد').click()`); await wait(40);
    assert.ok(await run(`demo.mizitoChecklist(${JSON.stringify(caseId)}).find(i=>i.label==='تغذیه').done`), await run(`document.querySelector('#nutrition-status').textContent`));
    console.log('PASS pre-op nutrition visit recorded with «داخل بستهٔ عمل» and ticked «تغذیه» on the checklist.');

    // Finance form through the real page: all problems listed at once; «۲ میلیون» and an empty tax field are accepted.
    await run(`openPatientFinance('${sid}')`); await wait(60);
    await run(`document.querySelector('.surgery-finance-form').requestSubmit()`); await wait(30);
    const issues = await run(`document.querySelectorAll('.surgery-finance-form .finance-issues span').length`);
    // دو مورد: تجهیزات و اتاق عمل. ثبت‌کنندهٔ مالی از ۱۴۰۵/۰۹/۲۴ خودکار نام کاربر واردشده است (درخواست مالی، مورد ۱۵).
    const issueText = await run(`document.querySelector('.surgery-finance-form .finance-issues').textContent`);
    assert.ok(issues >= 2 && /تجهیزات/.test(issueText) && /اتاق عمل/.test(issueText), 'empty form lists every missing item at once: ' + issues);
    assert.ok(await run(`[...document.querySelectorAll('.surgery-finance-form label')].find(l=>/ثبت‌کنندهٔ مالی/.test(l.textContent))?.querySelector('input,select')?.value.trim().length>0`), 'registrar defaults to the signed-in user');
    await run(`const f=document.querySelector('.surgery-finance-form');const row=f.querySelector('.finance-editor tbody tr');const k=x=>row.querySelector('[data-key="'+x+'"]');k('amount').value='۲ میلیون';k('account').selectedIndex=1;k('counterparty').selectedIndex=1;
      const room=f.querySelectorAll('fieldset')[1];room.querySelector('tbody tr').remove();room.querySelector('.demo-check input').checked=true;
      const lab=t=>Array.from(f.querySelectorAll('label')).find(l=>l.querySelector('span')?.textContent.startsWith(t)).querySelector('input');lab('ثبت‌کنندهٔ مالی').value='مسئول مالی';f.requestSubmit()`); await wait(60);
    assert.ok(await run(`demo.state.surgeries.find(s=>s.id==='${sid}').finance?.totals.equipment===2000000`), await run(`document.querySelector('.surgery-finance-form .data-message:last-of-type')?.textContent||document.querySelector('#patient-finance-status').textContent`));
    console.log('PASS surgery finance form: every problem listed at once; «۲ میلیون» saved as 2,000,000 Toman; empty tax amount no longer blocks.');

    // Operating room + completion (model calls), then support.
    await run(`const s=demo.state.surgeries.find(s=>s.id==='${sid}');s.date=todayISO;demo.recordDoctor(s.id,{members:[demo.doctorCatalog.members[0]],items:[{name:'لیگاشور',quantity:1}],noEquipment:false});demo.completeSurgery(s.id,todayISO);renderAll();pa.sync()`);
    assert.ok(await run(`demo.state.nutritionVisits.some(v=>v.key==='postop:${sid}')`), 'post-op nutrition visit');
    assert.equal(await run(`demo.state.followups.filter(f=>f.surgeryId==='${sid}'&&f.owner==='غفاری').length`), 8);
    await run(`openSupportCase(${JSON.stringify(caseId)})`); await wait(60);
    assert.ok(await run(`!document.querySelector('#demo-support-context .mizito-checklist')`), 'no surgical checklist in support');
    assert.ok(await run(`/خرید محصولات/.test(document.querySelector('#demo-support-context').textContent) && /ارجاع‌ها/.test(document.querySelector('#demo-support-context').textContent)`));
    await run(`const x=document.querySelector('#demo-support-context .support-extras');Array.from(x.querySelectorAll('button')).find(b=>b.textContent==='ثبت خرید').click()`); await wait(40);
    assert.equal(await run(`demo.state.productPurchases.filter(p=>p.caseId===${JSON.stringify(caseId)}).length`), 1);
    await run(`const x=document.querySelector('#demo-support-context .support-extras');x.querySelector('input[aria-label="یادداشت ارجاع"]').value='درخواست مشاورهٔ پوست';Array.from(x.querySelectorAll('button')).find(b=>b.textContent==='ارجاع به زیبایی').click()`); await wait(40);
    assert.ok(await run(`demo.state.referrals.some(r=>r.to==='beauty'&&person(r.personId)===${JSON.stringify(target)})`));
    assert.ok(await run(`pa.groupSessions().some(g=>g.members.some(m=>m.caseId===${JSON.stringify(caseId)}))`));
    await run(`fin.sync()`);
    assert.ok(await run(`fin.data.vouchers.some(v=>v.source.kind==='surgery-finance'&&v.source.id==='${sid}')`), 'surgery finance posted to accounting');
    assert.ok(await run(`fin.data.moves.some(m=>m.source?.kind==='or-use'&&m.source.id==='${sid}'&&m.warehouseId==='wh-or')`), 'operating-room items taken from the OR warehouse');
    assert.ok(await run(`fin.data.factors.some(f=>f.source?.kind==='support-purchase')`), 'support purchase became a sale invoice');
    assert.equal(await run(`fin.syncErrors().length`), 0, await run(`JSON.stringify(fin.syncErrors())`));
    console.log('PASS completion → support with visits only (no surgical checklist), powder purchase and beauty referral; post-op nutrition visit and group sessions created.');

    const diag = await run(`JSON.stringify(pa.diagnose().reduce((o,x)=>(o[x.code]=(o[x.code]||0)+1,o),{}))`);
    console.log('DIAGNOSIS demo state: ' + diag);
    if (process.env.DIAG_OUT) require('node:fs').writeFileSync(process.env.DIAG_OUT, diag + '\n' + await run(`JSON.stringify(pa.diagnose().slice(0,40).map(x=>x.code+': '+x.text))`) + '\n' + await run(`JSON.stringify(demo.state.automationLog.map(l=>l.rule+': '+l.text))`));
  } finally { ws.close(); }
})().catch(e => { console.error(e.stack); process.exitCode = 1; });
