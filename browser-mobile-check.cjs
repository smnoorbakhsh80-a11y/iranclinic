// لایهٔ گوشی (js/97m-mobile.js): سربرگ، زبانه‌ها، نوار پایین، خانهٔ یک‌نگاهی، فیلتر جمع‌شونده، فهرست بلند؛ و دست‌نخوردن دسکتاپ.
const assert = require('node:assert/strict');
const { connect } = require('./tools/cdp.cjs');
const pass = t => console.log(`PASS ${t}`);
(async () => {
  const c = await connect(), wait = ms => c.sleep(ms), run = x => c.evaluate(x); let stage = 'load';
  const size = (width, height, mobile) => c.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
  const go = async v => { await run(`navigateToView('${v}')`); await wait(250); };
  const shown = s => run(`(()=>{const e=document.querySelector(${JSON.stringify(s)});return !!e&&e.getClientRects().length>0})()`);
  try {
    await size(390, 844, true);
    await c.send('Page.navigate', { url: `${process.env.CLINIC_BASE_URL || 'http://localhost:8000'}/#mydesk` });
    for (let i = 0; i < 100; i++) { if (await run(`document.readyState==='complete'&&!!document.querySelector('.m-home .m-day')`)) break; await wait(80); }
    await run(`window.__e=[];addEventListener('error',e=>__e.push(e.message))`);

    stage = 'home';
    assert.ok(await run(`(()=>{const b=document.querySelector('#p-bar').getBoundingClientRect().top;return ['.m-day','.m-quick','.m-status'].every(s=>document.querySelector(s).getBoundingClientRect().bottom<=b)})()`)); pass('calendar, quick actions and today status fit one phone screen without scrolling');
    assert.equal(await run(`document.querySelector('.m-status-head strong').textContent`), await run(`faDigits(demo.state.appointments.filter(a=>a.date===todayISO&&a.status!=='cancelled').length)`)); pass('today count matches the model');
    assert.equal(await run(`document.querySelectorAll('.m-week .m-wd').length`), 7);
    assert.equal(await run(`document.querySelectorAll('#p-bar .p-hub').length`), 5); pass('seven week days and a five-item bottom bar');

    stage = 'navigation';
    await run(`document.querySelector('#p-bar [data-hub="reception"]').click()`); await wait(300);
    assert.ok(await shown('#m-tabs .m-tab[aria-current]')); assert.equal(await run(`document.body.classList.contains('p-sheet-open')`), false);
    await run(`document.querySelector('#m-tabs a[href="#patientfiles"]').click()`); await wait(300);
    assert.equal(await run(`mView()`), 'patientfiles'); assert.equal(await run(`document.querySelector('#m-title b').textContent`), await run(`mTabName('patientfiles')`)); pass('bottom bar opens the section, tabs switch pages, header follows');

    stage = 'filters'; await go('fin-receipts');
    assert.equal(await shown('#view-fin-receipts .range-control'), false); await run(`document.querySelector('#view-fin-receipts .m-filter-btn').click()`);
    assert.equal(await shown('#view-fin-receipts .range-control'), true); pass('filters fold behind one button and open on tap');
    await run(`(()=>{const s=document.querySelector('#view-fin-receipts .range-control select');s.selectedIndex=1;s.dispatchEvent(new Event('change',{bubbles:true}))})()`); await wait(250);
    const label = await run(`document.querySelector('#view-fin-receipts .range-control select').selectedOptions[0].textContent.trim()`);
    assert.ok((await run(`document.querySelector('#view-fin-receipts .m-filter-btn').textContent`)).includes(label)); pass('an active filter is named on the button');

    stage = 'long lists'; await go('inv-products');
    const vis = () => run(`(()=>{const t=[...document.querySelectorAll('#view-inv-products table.m-cards')].find(t=>t.nextElementSibling?.matches('.m-more'));return t?[...t.tBodies[0].rows].filter(r=>r.getClientRects().length).length:-1})()`);
    const before = await vis(); assert.equal(before, 12); await run(`document.querySelector('#view-inv-products .m-more').click()`); await wait(100);
    assert.ok(await run(`[...document.querySelectorAll('#view-inv-products table.m-cards')].some(t=>Number(t.dataset.mShown)===42&&[...t.tBodies[0].rows].filter(r=>r.getClientRects().length).length>12)`)); pass('long lists start with 12 rows and «نمایش بیشتر» shows more');
    await run(`(()=>{const i=document.querySelector('#view-inv-products .data-tools input');i.value='a';i.dispatchEvent(new Event('input',{bubbles:true}))})()`); await wait(200);
    assert.equal(await run(`document.querySelectorAll('#view-inv-products tr.m-cut').length`), 0); pass('searching reaches every row, not only the visible ones');

    stage = 'all pages';
    const views = await run(`[...document.querySelectorAll('.view')].map(v=>v.id.slice(5)).filter(v=>hubOf(v)&&viewOk(v))`);
    for (const w of [360, 430]) { await size(w, 800, true); for (const v of views) { await run(`navigateToView('${v}')`); await wait(60); assert.ok(await run(`document.documentElement.scrollWidth<=innerWidth+1`), `${v} overflows at ${w}`); } }
    pass(`${views.length} pages fit 360px and 430px`);

    stage = 'desktop'; await size(1440, 1000, false); await wait(400); await go('mydesk'); await wait(200);
    assert.equal(await run(`document.body.classList.contains('m-phone')`), false);
    for (const s of ['.m-home', '#m-title', '#m-tabs', '.m-filter-btn', '#m-cal-btn']) assert.equal(await shown(s), false, s);
    assert.ok(await shown('#mydesk-root .desk-hello')); await go('fin-receipts'); assert.ok(await shown('#view-fin-receipts .range-control')); await go('appointments'); assert.ok(await shown('#r6-cal')); pass('desktop layout is untouched after resizing');
    assert.deepEqual(await run(`window.__e`), []); pass('no page errors'); process.exit(0);
  } catch (e) { console.error(`FAIL at ${stage}: ${String(e.stack || e).slice(0, 600)}`); process.exit(1); }
})();
