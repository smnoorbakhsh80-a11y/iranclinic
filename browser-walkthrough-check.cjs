const {registerFinanceFromRoom}=require('./tools/finance-fixture.cjs');
// Requires an owned Chrome debug session on 9226 and local demo on 8000. Uses only synthetic patients.
const fs = require('node:fs');
const assert = require('node:assert/strict');
(async () => {
  const pages = await (await fetch(`${process.env.CLINIC_DEBUG_URL || 'http://127.0.0.1:9226'}/json/list`)).json();
  const target = pages.find(p => p.type === 'page');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let id = 0; const pending = new Map();
  ws.onmessage = event => { const m = JSON.parse(event.data); const p = pending.get(m.id); if (p) { pending.delete(m.id); m.error ? p.reject(new Error(m.error.message)) : p.resolve(m.result); } };
  const send = (method, params = {}) => new Promise((resolve, reject) => { const n = ++id; pending.set(n, {resolve, reject}); ws.send(JSON.stringify({id:n, method, params})); });
  const evaluate = async expression => {
    const r = await send('Runtime.evaluate', { expression: `(async()=>eval(${JSON.stringify(expression)}))()`, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  try {
    await send('Page.enable');await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
    await send('Page.navigate',{url:(process.env.CLINIC_BASE_URL || 'http://localhost:8000')+'/#demowalkthrough'});
    for(let n=0;n<100;n++){if(await evaluate(`document.querySelectorAll('.walkthrough-case').length===3`))break;await new Promise(r=>setTimeout(r,80));}
    assert.equal(await evaluate(`document.querySelectorAll('.walkthrough-case').length`),3);
    await evaluate(`document.querySelector('.walkthrough-case[data-person-id="demo-person-4"] button').click();const row=document.querySelector('.view.active .cc-record[data-person-id="demo-person-4"]');const note=row.querySelector('[data-field="شرح مکالمه"]');note.value="تماس آزمایشی برای بررسی مسیر";note.dispatchEvent(new Event("input"));const result=row.querySelector('[data-field="نتیجه اولیه"]');result.value="نوبت مطب جراحی";result.dispatchEvent(new Event("change"));document.querySelector("#demo-appointment-form").requestSubmit()`);
    await evaluate(`navigateToView('demowalkthrough');document.querySelector('.walkthrough-case[data-person-id="demo-person-4"] button').click()`);
    assert.equal(await evaluate(`document.querySelector('.view.active').id`),'view-appointments');
    await evaluate(`const row=Array.from(document.querySelectorAll('#demo-clinic-day-list .demo-actions')).find(r=>r.querySelector('span')?.textContent.includes('مراجع نمایشی 4'));Array.from(row.querySelectorAll('button')).find(b=>b.textContent==='حضور').click();navigateToView('demowalkthrough');document.querySelector('.walkthrough-case[data-person-id="demo-person-4"] button').click()`);
    assert.equal(await evaluate(`document.querySelector('.view.active').id`),'view-reception');
    await evaluate(`(document.getElementById('demo-reception-no-history').checked=true,document.querySelector('#demo-reception-form .rec-items .minutes-row')||(document.getElementById('demo-reception-no-items').checked=true),document.querySelector('#demo-reception-form').requestSubmit());navigateToView('demowalkthrough');document.querySelector('.walkthrough-case[data-person-id="demo-person-4"] button').click()`);
    assert.equal(await evaluate(`document.querySelector('.view.active').id`),'view-hospital');
    await evaluate(`const f=document.querySelector('#unified-room-root form');for(const [label,value] of [['نوع عمل','اسلیو'],['بیمارستان','فرهیختگان'],['پشتیبان','غفاری']])Array.from(f.querySelectorAll('label')).find(l=>l.querySelector('span')?.textContent===label).querySelector('select').value=value;document.querySelector('#room-surgery-calendar .operating-day').click();f.requestSubmit()`);
    await registerFinanceFromRoom(evaluate);
    await evaluate(`navigateToView('doctor');document.querySelectorAll('#demo-doctor-members input')[0].checked=true;document.querySelectorAll('#demo-doctor-members input')[1].checked=true;document.querySelectorAll('#demo-doctor-items input')[0].value=2;document.querySelectorAll('#demo-doctor-items input')[2].value=1;document.querySelector('#demo-doctor-form').requestSubmit()`);
    assert.ok(await evaluate(`document.querySelector('#demo-doctor-records').textContent.includes('کارتریج آبی: 2')`));
    await evaluate(`document.querySelector('#demo-doctor-records form').requestSubmit();navigateToView('demowalkthrough');document.querySelector('.walkthrough-case[data-person-id="demo-person-4"] button').click()`);
    assert.equal(await evaluate(`document.querySelector('.view.active').id`),'view-postop');
    await evaluate(`document.querySelector('#demo-support-note').value='پیگیری ساختگی مسیر بیمار';document.querySelector('#demo-support-next').value='تماس بعدی';document.querySelector('#demo-support-complete').checked=true;document.querySelector('#demo-support-form').requestSubmit()`);
    assert.equal(await evaluate(`document.querySelectorAll('#demo-support-logs article').length`),1);
    console.log('PASS surgery: sales → booking → attendance → reception → Ghaouti → preop → doctor/items → support.');
    await evaluate(`navigateToView('demowalkthrough');document.querySelector('.walkthrough-case[data-person-id="demo-person-1"] button').click();const row=Array.from(document.querySelectorAll('#demo-clinic-day-list .demo-actions')).find(r=>r.querySelector('span')?.textContent.includes('مراجع نمایشی 1'));Array.from(row.querySelectorAll('button')).find(b=>b.textContent==='عدم حضور').click()`);await new Promise(r=>setTimeout(r,80));await evaluate(`document.querySelector('.exit-dialog [data-reason="بی‌پاسخ"]').click();document.querySelector('.exit-dialog .pc-actions .refresh-button').click()`);await new Promise(r=>setTimeout(r,80));await evaluate(`navigateToView('demowalkthrough');document.querySelector('.walkthrough-case[data-person-id="demo-person-1"] button').click()`);
    assert.equal(await evaluate(`document.querySelector('.view.active').id`),'view-saleswork');
    assert.equal(await evaluate(`document.querySelector('#demo-sales-queue').value`),'no_show');
    await evaluate(`document.querySelector('#demo-sales-work button').click();document.querySelector('#demo-appointment-form').requestSubmit()`);
    assert.ok(await evaluate(`!document.querySelector('#demo-sales-work').textContent.includes('مراجع نمایشی 1')`));
    console.log('PASS no-show: separate owner queue → reschedule → no-show queue cleared.');
    await evaluate(`navigateToView('demowalkthrough');document.querySelector('.walkthrough-case[data-person-id="demo-person-3"] button').click();const row=Array.from(document.querySelectorAll('#demo-clinic-day-list .demo-actions')).find(r=>r.querySelector('span')?.textContent.includes('مراجع نمایشی 3'));Array.from(row.querySelectorAll('button')).find(b=>b.textContent==='حضور').click();navigateToView('demowalkthrough');document.querySelector('.walkthrough-case[data-person-id="demo-person-3"] button').click();(document.getElementById('demo-reception-no-history').checked=true,document.getElementById('demo-reception-no-items').click(),document.querySelector('#demo-reception-form').requestSubmit());navigateToView('demowalkthrough');document.querySelector('.walkthrough-case[data-person-id="demo-person-3"] button').click()`);
    assert.equal(await evaluate(`document.querySelector('.view.active').id`),'view-postop');
    assert.equal(await evaluate(`document.querySelectorAll('#view-postop .patient-context .patient-step').length`),0);
    assert.ok(await evaluate(`document.querySelector('#demo-support-context').textContent.includes('پس از تأیید انجام عمل')`));
    console.log('PASS ampoule: reception → service-specific incomplete path, no surgery handoff.');
    await evaluate(`navigateToView('demowalkthrough')`);
    const shot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});fs.writeFileSync('/tmp/clinic-patient-walkthrough-desktop.png',Buffer.from(shot.data,'base64'));
    await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
    const dims=await evaluate(`({width:innerWidth,page:document.documentElement.scrollWidth})`);assert.ok(dims.page<=391,JSON.stringify(dims));
    console.log('PASS mobile walkthrough fits 390px.');
  } finally {await send('Browser.close');ws.close();}
})().catch(e=>{console.error(e.stack);process.exitCode=1;});
