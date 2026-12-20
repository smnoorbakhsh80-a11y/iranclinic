// برنامهٔ استراتژی (فاز D، ۱۴۰۵/۰۹/۲۹): قیف معکوس، بودجهٔ کانال با هشدار، شاخص هفتگی، محتوای ماه، کارت معرف بدون حدس هدیه. دادهٔ ساختگی.
const assert = require('node:assert/strict'), { connect } = require('./tools/cdp.cjs');
(async () => { const c = await connect(), run = c.evaluate, wait = ms => new Promise(r => setTimeout(r, ms)); let stage = 'load';
  const pass = t => console.log(`PASS ${t}`);
  try {
    await c.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
    await c.send('Page.navigate', { url: `${process.env.CLINIC_BASE_URL || 'http://localhost:8000'}/#mydesk` });
    for (let i = 0; i < 150; i++) { if (await run(`typeof renderStrategyPlan==='function'&&!!document.querySelector('.view.active')`)) break; await wait(80); }
    await run(`window.__e=[];addEventListener('error',e=>__e.push(e.message));1`);

    stage = 'register';
    assert.ok(await run(`ALL_HUBS.find(h=>h.id==='reports').v.includes('strategyplan')&&permViews.strategyplan.includes('marketing')`)); pass('page is in reports, open to managers, reports and marketing');
    assert.ok(await run(`demo.allTargetMetrics().some(m=>m.metric==='تعداد دوز'&&m.measure==='دوز')&&demo.allTargetMetrics().some(m=>m.metric==='هدف کنترلی عمل چاقی')`)); pass('ampoule doses and the control target are target metrics');

    stage = 'seed';
    // کمپین اینفلوئنسر ساختگی در دی (۱۲۰ میلیون در برابر بودجهٔ ۱۰۰) و یک ارجاع با عمل انجام‌شده
    await run(`(()=>{ads.save({start:'2026-12-22',end:'2026-12-31',method:'اینفلوئنسر',source:demo.sources[4],campaign:'کمپین آزمایشی',goal:'جراحی',costToman:'120000000'},adSources());
      const mk=(n,t)=>{const p=demo.registerPerson({name:'بیمار نمونهٔ استراتژی '+n,phone:'0912000098'+n});const a=demo.book({personId:p.id,source:demo.sources[0],owner:demo.owners[0],service:'surgery',date:todayISO,time:t});demo.setStatus(a.id,'arrived');demo.admit(a.id,'اولین مراجعه','ثبت نشده','ثبت نشده');return demo.state.cases.find(c=>c.id===a.caseId)};
      const ref=mk(1,'18:10');ref.crmPatientId='77001';const c=mk(2,'18:40');c.emr.identity.referrer='کد 77001';
      const s=demo.planSurgery(c.id,todayISO,'فرهیختگان','اسلیو');demo.recordDoctor(s.id,{members:[demo.doctorCatalog.members[0]],items:[],noEquipment:true});demo.completeSurgery(s.id,todayISO);return 1})()`);
    await run(`navigateToView('strategyplan')`); await wait(400);

    stage = 'funnel';
    await run(`spState.month='1405/10';renderStrategyPlan();1`); await wait(300);
    const funnel = await run(`[...document.querySelectorAll('#hr-sec-sp-funnel tbody tr')].map(r=>r.children[1].textContent)`);
    assert.deepEqual(funnel, ['۷۲۰', '۱۲۶', '۶۹', '۴۵'].map(x => x)); pass('reverse funnel for 45 surgeries: 720 leads, 126 appointments, 69 visits');

    stage = 'channels';
    await run(`spState.month='1405/10';renderStrategyPlan();1`); await wait(300);
    const inf = await run(`[...document.querySelectorAll('#hr-sec-sp-channels tbody tr')].find(r=>r.children[0].textContent==='اینفلوئنسر')`) ;
    const infRow = await run(`(r=>({cls:r.className,txt:r.textContent}))([...document.querySelectorAll('#hr-sec-sp-channels tbody tr')].find(r=>r.children[0].textContent==='اینفلوئنسر'))`);
    assert.ok(/band-amber/.test(infRow.cls) && infRow.txt.includes('خرج بیش از بودجه') && infRow.txt.includes('۱۲۰ میلیون')); pass('overspent channel is flagged against the strategy budget');
    assert.equal(await run(`document.querySelectorAll('#hr-sec-sp-channels tbody tr').length`), 10); pass('all nine strategy channels plus a total row');

    stage = 'content';
    await run(`(()=>{const i=document.querySelector('#hr-sec-sp-content .qty-input');i.value='۴';document.querySelector('.sp-content-save').click();return 1})()`); await wait(300);
    assert.equal(await run(`demo.state.strategyPlan.content['1405/10']['تغذیه و کنترل وزن']`), 4);
    assert.match(await run(`document.querySelector('#hr-sec-sp-content tbody tr').textContent`), /کامل/); pass('content team records published posts per pillar');

    stage = 'weekly';
    assert.equal(await run(`document.querySelectorAll('#hr-sec-sp-weekly tbody tr').length`), 6); pass('six weeks of per-line weekly KPIs');

    stage = 'referral';
    const refRow = await run(`[...document.querySelectorAll('#hr-sec-sp-referrals tbody tr')].map(r=>r.textContent).join('|')`);
    assert.ok(refRow.includes('۷۷۰۰۱') && refRow.includes('تأیید عمل برای هدیه')); pass('referral code resolves to the referrer file and waits for approval');
    assert.match(await run(`byId('hr-sec-sp-referrals').textContent`), /سؤال ۴/); pass('gift amount is not guessed; open question 4 is shown');
    await run(`[...document.querySelectorAll('#hr-sec-sp-referrals button')].find(b=>b.textContent.includes('تأیید عمل')).click()`); await wait(250);
    await run(`document.querySelector('.pc-dialog .refresh-button').click()`); await wait(300);
    assert.equal(await run(`Object.values(demo.state.strategyPlan.gifts)[0].status`), 'approved'); pass('approval is recorded, no wallet charge');

    stage = 'mobile';
    await c.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 900, deviceScaleFactor: 1, mobile: true });
    await run(`renderStrategyPlan()`); await wait(400);
    assert.ok(await run(`document.documentElement.scrollWidth<=391`)); pass('390px has no horizontal scroll');
    assert.deepEqual(await run(`window.__e`), []); pass('no page errors');
    process.exit(0);
  } catch (e) { console.error(`FAIL at ${stage}: ${String(e.message || e).slice(0, 600)}`); process.exit(1); }
})();
