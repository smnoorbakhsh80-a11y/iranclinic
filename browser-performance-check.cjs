// کارنامهٔ عملکرد (۱۴۰۵/۰۹/۲۹): کارنامهٔ بخش‌ها و افراد از دادهٔ پنل، هدف‌های سند فقط پیشنهادی و با تأیید مدیر، بدون دادهٔ حقوق.
const assert = require('node:assert/strict'), { connect } = require('./tools/cdp.cjs');
(async () => { const c = await connect(), run = c.evaluate, wait = ms => new Promise(r => setTimeout(r, ms)); let stage = 'load';
  const pass = t => console.log(`PASS ${t}`);
  try {
    await c.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
    await c.send('Page.navigate', { url: `${process.env.CLINIC_BASE_URL || 'http://localhost:8000'}/#mydesk` });
    for (let i = 0; i < 150; i++) { if (await run(`typeof renderPerformance==='function'&&!!document.querySelector('.view.active')`)) break; await wait(80); }
    await run(`window.__e=[];addEventListener('error',e=>__e.push(e.message));1`);

    stage = 'register';
    assert.ok(await run(`ALL_HUBS.find(h=>h.id==='reports').v.includes('performance')&&permViews.performance==='*'&&TAB_LABEL.performance==='کارنامهٔ بخش‌ها'`)); pass('page sits in the reports hub and is manager-only');

    stage = 'units';
    // شش لید ساختگی بی‌نتیجه برای یک کارشناس این ماه
    await run(`(()=>{for(let k=0;k<6;k++){const p=demo.registerPerson({name:'لید نمونهٔ کارنامه '+k,phone:'0912000097'+k});demo.createLead(p.id,demo.sources[0],demo.owners[0],'surgery').receivedDate=todayISO;}return 1})()`);
    await run(`navigateToView('performance')`); await wait(500);
    const units = await run(`[...document.querySelectorAll('#perf-units tbody tr')].map(r=>({key:r.dataset.key,cls:r.className,txt:r.textContent}))`);
    assert.ok(units.length >= 10 && units.some(u => u.key === 'کلینیک|تعداد عمل چاقی') && units.some(u => u.key === 'پشتیبانی|درصد تماس‌های به‌موقع')); pass('unit scorecard lists the countable metrics');
    assert.ok(units.every(u => /هدف ثبت نشده/.test(u.txt) && !/band-/.test(u.cls))); pass('without a target no band is invented');

    stage = 'band';
    const month = await run(`targetsMonthNow()`);
    await run(`demo.setTarget(${JSON.stringify(month)},'کال‌سنتر','درصد تماس دارای نتیجه',{value:90},'آزمون');renderPerformance();1`);
    assert.match(await run(`document.querySelector('#perf-units tr[data-key="کال‌سنتر|درصد تماس دارای نتیجه"]').className`), /band-red/); pass('rate far below target shows «فوری»');
    const br = await run(`(()=>{const b=byId('perf-brief'),d=document.querySelector('#perf-units details.sp-numbers'),items=[...b.querySelectorAll('.hr-insight-list li')];return {sum:b.querySelector('.sp-summary').textContent,first:items[0]&&items[0].textContent,firstCls:items[0]&&items[0].className,noTarget:items.some(li=>/شاخص هدف ندارد/.test(li.textContent)),owner:!!b.querySelector('.sp-owner'),closed:d&&!d.open,before:!!(b.compareDocumentPosition(d)&4)}})()`);
    assert.match(br.sum, /۱ فوری/); assert.match(br.sum, /درصد تماس دارای نتیجه/); assert.match(br.first, /نتیجهٔ تماس‌ها ثبت نمی‌شود/); assert.match(br.firstCls, /lvl-high/);
    assert.deepEqual([br.noTarget, br.owner, br.closed, br.before], [true, true, true, true]);
    pass('unit scorecard opens with a conclusion and ranked decisions; the number table sits closed below');

    stage = 'people';
    await run(`hrState.open='';navigateToView('hrdesk')`); await wait(300);
    const ppl = await run(`[...document.querySelectorAll('#hrdesk-root .hr-list tbody tr')].map(r=>({cls:r.className,txt:r.textContent}))`);
    await run(`navigateToView('performance')`); await wait(200);
    assert.ok(/band-red/.test(ppl[0].cls) && ppl[0].txt.includes('لید')); pass('person with many result-less leads is listed first as «فوری»');
    assert.ok(ppl.some(p => /داده ندارد/.test(p.txt))); pass('people without panel data say so instead of being judged');

    stage = 'strategy';
    await run(`perfState.month='1405/10';renderPerformance();1`); await wait(200);
    assert.ok(await run(`!!byId('perf-strategy')&&/۴۵/.test(byId('perf-strategy').textContent)`)); pass('strategy targets for Dey are offered');
    assert.equal(await run(`(demo.state.targets||[]).filter(t=>t.month==='1405/10').length`), 0); pass('nothing is written before the manager confirms');
    await run(`demo.setTarget('1405/10','کلینیک','تعداد عمل چاقی',{value:47,status:'تأییدشده'},'آزمون');renderPerformance();document.querySelector('.perf-import').click();1`); await wait(300);
    await run(`document.querySelector('.pc-dialog .refresh-button').click();1`); await wait(400);
    const t = await run(`(demo.state.targets||[]).filter(t=>t.month==='1405/10').map(t=>[t.unit+'|'+t.metric,t.value,t.status])`);
    assert.equal(t.length, 11);
    assert.deepEqual(t.find(x => x[0] === 'کلینیک|تعداد عمل چاقی'), ['کلینیک|تعداد عمل چاقی', 47, 'تأییدشده']); pass('existing target is not overwritten');
    assert.ok(t.filter(x => x[0] !== 'کلینیک|تعداد عمل چاقی').every(x => x[2] === 'پیشنهادی')); pass('imported targets are only «پیشنهادی»');
    assert.equal(t.find(x => x[0] === 'زیبایی|درآمد')[1], 6e9); pass('money targets are stored in rial');

    stage = 'privacy';
    assert.ok(await run(`!/حقوق|دستمزد|پاداش/.test(byId('performance-root').textContent.replace('این صفحه هیچ دادهٔ حقوق، دستمزد یا پاداشی ندارد.',''))`)); pass('no pay or bonus wording on the page');
    assert.ok(await run(`!byId('performance-root').textContent.includes('0912000097')`)); pass('no phone numbers on the page');

    stage = 'people moved';
    await run(`navigateToView('performance')`); await wait(300);
    assert.ok(await run(`!byId('perf-people').querySelector('table') && !!byId('perf-people').querySelector('.perf-to-hr')`)); pass('people scorecard moved to HR; link from the units page');
    await run(`byId('perf-people').querySelector('.perf-to-hr').click()`); await wait(300);
    assert.ok(await run(`document.querySelector('.view.active').id==='view-hrdesk'`)); pass('link opens the HR scorecard');

    stage = 'mobile';
    await c.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 900, deviceScaleFactor: 1, mobile: true });
    await run(`navigateToView('mydesk');navigateToView('performance')`); await wait(500);
    assert.ok(await run(`document.documentElement.scrollWidth<=391`)); pass('390px has no horizontal scroll');

    assert.deepEqual(await run(`window.__e`), []); pass('no page errors');
    process.exit(0);
  } catch (e) { console.error(`FAIL at ${stage}: ${String(e.message || e).slice(0, 600)}`); process.exit(1); }
})();
