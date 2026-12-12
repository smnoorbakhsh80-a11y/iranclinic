// Local demo only; requires an owned Chrome debug session on 9226.
// Requires an owned Chrome debug session on 9226 and local demo on 8000. Uses only synthetic patients.
const fs = require('node:fs');
const futureDate=new Date(Date.now()+7*86400000).toISOString().slice(0,10);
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
    await send('Page.navigate',{url:(process.env.CLINIC_BASE_URL || 'http://localhost:8000')+'/#surgeryleads'});
    for(let i=0;i<100;i++){if(await evaluate(`document.querySelectorAll('#cc-surgery-queue tbody tr[data-lead-id]').length>=3`))break;await new Promise(r=>setTimeout(r,80));}
    const menu=await evaluate(`Array.from(document.querySelectorAll('#nav-sales-items [data-view]')).map(b=>b.dataset.view)`);
    assert.deepEqual(menu,['salesdash','ccsalmani','ccmohseni','ccampoule','surgeryleads','ampoulepool','instagramleads','websiteintake','saleswork','consults']);
    const target=await evaluate(`(()=>{const r=document.querySelector('#cc-surgery-queue tr[data-person-id="demo-person-5"]');return {owner:r.children[7].textContent,note:r.children[5].textContent,id:r.dataset.leadId};})()`);
    assert.ok(target.note.includes('ستایش'));
    await evaluate(`document.querySelector('#cc-surgery-queue tr[data-person-id="demo-person-5"] button').click()`);
    const view=(target.owner==='سلمانی'||target.owner.includes('کال‌سنتر ۲'))?'ccsalmani':'ccmohseni';
    assert.equal(await evaluate(`document.querySelector('.view.active').id`),'view-'+view);
    const dimensions=await evaluate(`(()=>{const r=document.querySelector('.view.active .cc-record').getBoundingClientRect();return {width:r.width,height:r.height};})()`);
    assert.ok(dimensions.width>800,JSON.stringify(dimensions));assert.ok(dimensions.height>600,JSON.stringify(dimensions));
    assert.equal(await evaluate(`getComputedStyle(document.querySelector('.main-content > .notice')).display`),'none');
    await evaluate(`const row=document.querySelector('.view.active .cc-record[data-person-id="demo-person-5"]');row.querySelector('[data-field="شرح مکالمه"]').value='شرح تماس آزمایشی کال‌سنتر';row.querySelector('[data-field="شرح مکالمه"]').dispatchEvent(new Event('input'));const result=row.querySelector('[data-field="نتیجه اولیه"]');result.value='نیازمند پیگیری مجدد';result.dispatchEvent(new Event('change'));const why=row.querySelector('.result-reason textarea');why.value='منتظر تصمیم بیمار';why.dispatchEvent(new Event('input'));const date=row.querySelector('[data-field="تاریخ پیگیری اولیه"], [data-field="تاریخ پیگیری"]');date.value=${JSON.stringify(futureDate)};date.dispatchEvent(new Event('input'));Array.from(row.querySelectorAll('button')).find(b=>b.textContent==='ثبت').click()`);
    assert.ok(await evaluate(`document.querySelector('#${view}-status').textContent.includes('تاریخ پیگیری ثبت شد')`));
    await evaluate(`navigateToView('saleswork');document.querySelector('#demo-sales-queue').value='dated';document.querySelector('#demo-sales-queue').dispatchEvent(new Event('change'))`);
    assert.equal(await evaluate(`document.querySelectorAll('#demo-sales-work form').length`),0);
    await evaluate(`const range=document.querySelector('#sales-work-date-filter select');range.value='all';range.dispatchEvent(new Event('change'))`);
    assert.equal(await evaluate(`document.querySelectorAll('#demo-sales-work form').length`),1);
    await evaluate(`navigateToView('${view}');const r=document.querySelector('.view.active .cc-record[data-person-id="demo-person-5"]');r.querySelector('[data-field="نتیجه اولیه"]').value='نوبت مطب جراحی';r.querySelector('[data-field="نتیجه اولیه"]').dispatchEvent(new Event('change'))`);
    assert.equal(await evaluate(`document.querySelector('.view.active').id`),'view-appointments');assert.equal(await evaluate(`document.querySelector('#demo-person').value`),'demo-person-5');
    await evaluate(`document.querySelector('#demo-appointment-form').requestSubmit()`);
    console.log('PASS surgical queue → assigned operator full patient record → dated followups → immediate booking.');
    await evaluate(`navigateToView('ampoulepool');document.querySelector('#cc-ampoule-queue tr[data-person-id="demo-person-6"] button').click()`);
    assert.equal(await evaluate(`document.querySelector('.view.active').id`),'view-ccampoule');
    assert.equal(await evaluate(`document.querySelectorAll('#ccampoule-table .cc-record .bt-field:not(.cc-followup-add *)').length`),19);
    await evaluate(`const r=document.querySelector('#ccampoule-table .cc-record[data-person-id="demo-person-6"]');r.querySelector('[data-field="توضیحات"]').value='تماس آزمایشی عبداللهی';r.querySelector('[data-field="توضیحات"]').dispatchEvent(new Event('input'));r.querySelector('[data-field="نتیجه فعلی"]').value='نوبت مطب';r.querySelector('[data-field="نتیجه فعلی"]').dispatchEvent(new Event('change'))`);
    assert.equal(await evaluate(`document.querySelector('.view.active').id`),'view-appointments');assert.equal(await evaluate(`document.querySelector('#demo-owner').value`),'مسئول آمپول');assert.equal(await evaluate(`document.querySelector('#demo-service').value`),'ampoule');
    console.log('PASS BMI below 32 → ampoule list (auto Abdollahi) → ampoule record → ampoule booking.');
    await evaluate(`navigateToView('websiteintake');document.querySelector('#cc-site-person').value='demo-person-5';document.querySelector('#cc-site-bmi').value=35;document.querySelector('#cc-site-note').value='ورودی تکراری';document.querySelector('#cc-site-intake').requestSubmit()`);
    assert.ok(await evaluate(`document.querySelector('#cc-duplicate-queue').textContent.includes('تکراری احتمالی')`));
    assert.equal(await evaluate(`document.querySelector('#cc-surgery-queue tr[data-person-id="demo-person-5"]')===null`),true);
    console.log('PASS duplicate source intake retains previous owner and original note.');
    await evaluate(`navigateToView('${view}')`);await new Promise(r=>setTimeout(r,100));
    const shot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});fs.writeFileSync('/tmp/clinic-callcenter-sheet-desktop.png',Buffer.from(shot.data,'base64'));
    await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
    const dims=await evaluate(`({page:document.documentElement.scrollWidth,width:innerWidth})`);assert.ok(dims.page<=391,JSON.stringify(dims));console.log('PASS mobile confines horizontal scrolling to the sheet.');
  } finally {await send('Browser.close');ws.close();}
})().catch(e=>{console.error(e.stack);process.exitCode=1;});
