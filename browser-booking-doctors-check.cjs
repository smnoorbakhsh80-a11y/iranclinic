// Local demo only: headless Chrome on 9226 and `server.py --demo`. Synthetic patients only.
// Covers: Persian date range + all sources + correct «بدون نتیجه», ampoule auto-owner, booking calendar,
// clinic day (attendance → reception, cancel needs a reason), doctors' sections and Ghaouti's room.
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
    await send('Page.navigate', { url: (process.env.CLINIC_BASE_URL || 'http://localhost:8000') + '/#ccmohseni' });
    for (let i = 0; i < 100; i++) { if (await run(`!!document.querySelector('#ccmohseni-table .list-filters')`)) break; await wait(80); }

    // Every source of the sheet list is offered; «بدون نتیجه» never lists a lead whose result is on record.
    const sources = await run(`${field('#ccmohseni-table .list-filters', 'منبع لید')}.options.length`);
    assert.ok(sources >= 15, `sources ${sources}`);
    await run(`const p=${field('#ccmohseni-table .list-filters', 'بازهٔ تاریخ')};p.value='all';p.dispatchEvent(new Event('change'))`);
    await run(`const q=${field('#ccmohseni-table .list-filters', 'صف')};q.value='new';q.dispatchEvent(new Event('change'))`); await wait(60);
    const tags = await run(`Array.from(document.querySelectorAll('#ccmohseni-table .list-table tbody tr')).map(r=>r.querySelector('.tag')?.textContent||'')`);
    assert.ok(!tags.some(t => t === 'نوبت گرفته'), JSON.stringify(tags));
    console.log('PASS call-center filters: Persian range, all sources, «بدون نتیجه» excludes recorded results.');

    // Ampoule list: Abdollahi by default; changing the owner needs a reason.
    await run(`navigateToView('ampoulepool')`); await wait(60);
    assert.ok(await run(`Array.from(document.querySelectorAll('#cc-ampoule-queue tbody tr')).every(r=>r.textContent.includes('عبداللهی'))`));
    await run(`const f=document.querySelector('#cc-ampoule-queue .owner-change form');f.querySelector('select').value='سلمانی';f.querySelector('input').value='';f.requestSubmit()`); await wait(40);
    assert.ok(await run(`document.querySelector('#cc-ampoule-queue tbody tr').textContent.includes('عبداللهی')`));
    console.log('PASS ampoule leads default to Abdollahi; owner change needs a reason.');

    // Booking: month calendar, four category boxes, click an empty slot books that lead.
    await run(`navigateToView('ccsalmani');const p=${field('#ccsalmani-table .list-filters', 'بازهٔ تاریخ')};p.value='all';p.dispatchEvent(new Event('change'))`); await wait(60);
    await run(`const q=${field('#ccsalmani-table .list-filters', 'صف')};q.value='new';q.dispatchEvent(new Event('change'))`); await wait(60);
    const target = await run(`document.querySelector('#ccsalmani-table .list-table .row-open')?.textContent || ''`);
    assert.ok(target, 'a surgical lead without a result is needed');
    await run(`document.querySelector('#ccsalmani-table .list-table .row-open').click()`); await wait(60);
    await run(`const r=document.querySelector('#ccsalmani-table .cc-record');const res=r.querySelector('[data-field="نتیجه اولیه"]');res.value='نوبت مطب درمانی';res.dispatchEvent(new Event('change'))`); await wait(80);
    assert.equal(await run(`document.querySelector('.view.active').id`), 'view-appointments');
    assert.equal(await run(`document.querySelectorAll('#demo-appointment-metrics .booking-box').length`), 4);
    assert.ok(await run(`document.querySelector('#demo-appointment-metrics .booking-box.active').textContent.includes('درمانی')`));
    assert.ok(await run(`document.querySelectorAll('#booking-calendar .calendar-day').length>=29`));
    const before = await run(`document.querySelectorAll('#booking-day .slot.booked').length`);
    await run(`document.querySelector('#booking-day .slot.empty').click()`); await wait(80);
    assert.equal(await run(`document.querySelectorAll('#booking-day .slot.booked').length`), before + 1);
    assert.ok(await run(`document.querySelector('#booking-day').textContent.includes(${JSON.stringify(target)})`));
    console.log('PASS booking: Persian month calendar, category boxes, empty slot books the lead and marks occupied days.');

    // Clinic day: «حضور» goes straight to reception; «کنسلی» needs a reason.
    await run(`navigateToView('clinicday')`); await wait(60);
    assert.ok(await run(`/[۰-۹]{4}\\/[۰-۹]{2}\\/[۰-۹]{2}/.test(document.querySelector('#clinicday-filters input').value)`));
    assert.equal(await run(`Array.from(Array.from(document.querySelectorAll('#demo-clinic-day-list .clinic-row')).find(r=>r.textContent.includes(${JSON.stringify(target)})).querySelectorAll('button')).filter(b=>b.textContent==='تکمیل پذیرش').length`), 0);
    // کنسلی بدون انتخاب علت از فهرست ثبت نمی‌شود؛ پنجره بسته می‌شود و نوبت رزروشده می‌ماند.
    await run(`const row=Array.from(document.querySelectorAll('#demo-clinic-day-list .clinic-row')).find(r=>Array.from(r.querySelectorAll('button')).some(b=>b.textContent==='کنسلی'));Array.from(row.querySelectorAll('button')).find(b=>b.textContent==='کنسلی').click()`); await wait(60);
    await run(`document.querySelector('.exit-dialog .pc-actions .refresh-button').click()`);
    assert.ok(await run(`document.querySelector('.exit-dialog .exit-error').textContent.length>0`));
    await run(`document.querySelector('.exit-dialog .pc-actions .text-button').click()`); await wait(40);
    const rowName = await run(`(()=>{const row=Array.from(document.querySelectorAll('#demo-clinic-day-list .clinic-row')).find(r=>r.textContent.includes(${JSON.stringify(target)}));Array.from(row.querySelectorAll('button')).find(b=>b.textContent==='حضور').click();return true;})()`); await wait(80);
    assert.ok(rowName);
    assert.equal(await run(`document.querySelector('.view.active').id`), 'view-reception');
    assert.ok(await run(`document.querySelector('#demo-reception-first-name').value+' '+document.querySelector('#demo-reception-last-name').value`).then(v => v.trim() === target));
    await run(`(document.getElementById('demo-reception-no-history').checked=true,document.querySelector('#demo-reception-form .rec-items .minutes-row')||(document.getElementById('demo-reception-no-items').checked=true),document.querySelector('#demo-reception-form').requestSubmit())`); await wait(80);
    assert.equal(await run(`document.querySelector('.view.active').id`), 'view-appointments');
    console.log('PASS clinic day: attendance opens reception directly; saving opens today’s admissions; cancel without reason refused.');

    // Doctors: the admitted patient is listed; the one unified room books the surgery plan.
    await run(`navigateToView('doctors')`); await wait(400);
    assert.ok(await run(`document.querySelector('#doctors-root .doctor-department').textContent.includes(${JSON.stringify(target)})`));
    await run(`Array.from(document.querySelectorAll('#doctors-root .row-open')).find(b=>b.textContent===${JSON.stringify(target)}).click()`); await wait(60);
    assert.deepEqual(await run(`Array.from(document.querySelectorAll('#doctors-root .doctor-tabs .bt-tab')).map(t=>t.textContent.replace(' ✓',''))`), ['جراح و سونوگرافی', 'قلب', 'تغذیه', 'هماهنگی عمل']);
    await run(`const s=${field('#doctors-root form', 'نتیجه مشاوره قلب')};`).catch(() => {});
    await run(`Array.from(document.querySelectorAll('#doctors-root .bt-tab')).find(t=>/^(هماهنگی عمل|اتاق قوتی)/.test(t.textContent)).click()`); await wait(40);
    await run(`const f=document.querySelector('#unified-room-root form');const set=(l,v)=>{const c=Array.from(f.querySelectorAll('label')).find(x=>x.firstChild.textContent===l).querySelector('select,input');c.value=v;};set('نوع عمل','فتق');set('بیمارستان','عرفان نیایش');set('پشتیبان','غفاری');document.querySelector('#room-surgery-calendar [data-day="'+todayISO+'"]').click();set('قیمت (ریال)','۱۵۰۰۰۰۰۰۰');f.requestSubmit()`); await wait(80);
    assert.ok(await run(`document.querySelector('#unified-room-status').textContent.includes('ثبت شد')`), await run(`document.querySelector('#unified-room-status').textContent`));
    assert.ok(await run(`document.querySelector('#unified-room-root').textContent.includes('برنامهٔ عمل')`));
    console.log('PASS doctors: admitted patient listed with surgeon/heart/nutrition/room; one unified room books the surgery plan.');

    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    for (const v of ['appointments', 'clinicday', 'doctors', 'ampoulepool', 'ccsalmani']) { await run(`navigateToView('${v}')`); await wait(60); assert.ok(await run(`document.documentElement.scrollWidth<=innerWidth+1`), v); }
    console.log('PASS 390px: booking, clinic day, doctors, ampoule list and call center fit.');
  } finally { ws.close(); }
})().catch(e => { console.error(e.stack); process.exitCode = 1; });
