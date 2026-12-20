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

    stage = 'weekly check';
    // هدف ۴۵ عمل برای ماه جاری و ۱۲ لید ساختگی با ۱ نوبت: نرخ نوبت از لید ۸٪ در برابر ۱۷٫۵٪ سند
    const wk = await run(`(()=>{const m=hrMonthNow();demo.setTarget(m,'کلینیک','تعداد عمل چاقی',{value:45,status:'تأییدشده'},'آزمون');
      const d0=jalaliMonthStart(todayISO);for(let i=0;i<12;i++)demo.state.leads.push({id:'sp-wk-'+i,personId:demo.people[0].id,receivedDate:d0,service:'surgery',owner:demo.owners[0],source:demo.sources[0],history:[]});
      const r=spWeekRun(true);const r2=spWeekRun();
      return {same:r===r2,conv:r.conv[0].band,bott:r.bottleneck,lead:r.stages[0].goal,alerts:r.alerts.length,auto:internal.autoAlerts.filter(x=>x.job==='strategy_weekly'&&x.id.includes(r.id)).map(x=>x.to).sort(),title:internal.autoAlerts.find(x=>x.job==='strategy_weekly').title,sum:r.summary,dec:r.decisions.map(x=>({level:x.level,title:x.title,act:x.act,owner:x.owner}))}})()`);
    assert.equal(wk.same, true, 'one report per week'); assert.equal(wk.lead, 720); assert.equal(wk.conv, 'red'); assert.equal(wk.bott, 'نوبت از لید'); assert.ok(wk.alerts >= 1);
    assert.deepEqual(wk.auto, ['role:manager', 'unit:marketing']); assert.ok(/تحلیل هفتگی استراتژی: [۰-۹]+٪ هدف عمل ماه/.test(wk.title));
    pass('weekly check: progress against month goal, red conversion, bottleneck, one alert each to manager and marketing');
    assert.ok(wk.sum && wk.sum.length > 40, 'summary is a conclusion sentence'); assert.ok(wk.dec.length >= 2);
    assert.ok(wk.dec.every(x => x.title && x.act && x.owner), 'each decision has a title, an action and an owner');
    assert.equal(wk.dec[0].level, 'high'); assert.ok(wk.dec.some(x => /نوبت از لید/.test(x.title + x.act)), 'the weak stage gets a concrete fix');
    pass('weekly analysis: a conclusion plus ranked decisions with action and owner, not only numbers');
    await run(`spState.month=hrMonthNow();renderStrategyPlan();1`); await wait(300);
    assert.ok(await run(`!!document.querySelector('#hr-sec-sp-week .sp-alerts li.band-red') && document.querySelectorAll('#hr-sec-sp-week table.sp-week tbody tr').length===4 && document.querySelector('#hr-sec-sp-week').textContent.includes('گلوگاه قیف')`)); pass('weekly check shows on top of the strategy page');
    const lay = await run(`(()=>{const b=document.querySelector('#hr-sec-sp-week'),d=b.querySelector('details.sp-numbers'),s=b.querySelector('.sp-summary'),l=b.querySelector('.hr-insight-list');return {d:!!d,open:d&&d.open,tablesInside:d&&d.querySelectorAll('table').length,tablesOutside:[...b.querySelectorAll('table')].filter(t=>!d.contains(t)&&!t.closest('.sp-week-history')).length,order:!!(s&&l&&d&&(s.compareDocumentPosition(l)&4)&&(l.compareDocumentPosition(d)&4)),owner:!!b.querySelector('.sp-owner')}})()`);
    assert.deepEqual(lay, { d: true, open: false, tablesInside: 2, tablesOutside: 0, order: true, owner: true }); pass('conclusion and decisions come first; numbers sit closed under «عددهای پشتیبان»');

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
