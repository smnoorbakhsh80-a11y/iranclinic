// کارتابل پرسنل (۱۴۰۵/۰۹/۲۹): فهرست اول، پروندهٔ عمودی ده‌بخشی، شاخص بر پایهٔ شرح وظایف، سهم عملکرد در حقوق، فقط مدیر. دادهٔ ساختگی.
const assert = require('node:assert/strict'), { connect } = require('./tools/cdp.cjs');
(async () => { const c = await connect(), run = c.evaluate, wait = ms => new Promise(r => setTimeout(r, ms)); let stage = 'load';
  const pass = t => console.log(`PASS ${t}`);
  // فیلدها با برچسبشان پیدا می‌شوند (ابزار عمومی کنار فهرست‌های بلند جست‌وجو اضافه می‌کند)
  const submit = async (sec, values) => run(`(()=>{hrState.tab=hrTabOf('${sec}');if('${sec}'==='resume')hrState.edit=true;renderHrdesk();const f=byId('hr-sec-${sec}').querySelector('form');const v=${JSON.stringify(values)};for(const [l,x] of Object.entries(v)){const lab=[...f.querySelectorAll('.bt-field')].find(b=>b.querySelector('span')?.textContent.startsWith(l));const i=lab.querySelector('input:not([type=search]),select,textarea');i.value=x;}f.requestSubmit();return 1})()`);
  try {
    await c.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
    await c.send('Page.navigate', { url: `${process.env.CLINIC_BASE_URL || 'http://localhost:8000'}/#mydesk` });
    for (let i = 0; i < 150; i++) { if (await run(`typeof renderHrdesk==='function'&&!!document.querySelector('.view.active')`)) break; await wait(80); }
    await run(`window.__e=[];addEventListener('error',e=>__e.push(e.message));1`);

    stage = 'register';
    assert.ok(await run(`ALL_HUBS.some(h=>h.id==='hr'&&h.v.includes('hrdesk'))&&permViews.hrdesk==='*'`)); pass('«منابع انسانی» hub with a manager-only cartable');
    assert.ok(await run(`storeRoots().some(([n])=>n==='hr.profiles')&&storeRoots().some(([n])=>n==='hr.events')`)); pass('HR records are saved through the store under hr.*');

    stage = 'list';
    await run(`hrState.open='';navigateToView('hrdesk')`); await wait(400);
    const names = await run(`[...document.querySelectorAll('#hrdesk-root .hr-list tbody tr')].map(r=>r.querySelector('.hr-open')?.textContent)`);
    assert.ok(names.length >= 10 && !names.includes('مدیر کلینیک')); pass('page opens on the staff list, not on one person');

    stage = 'file';
    const id = await run(`staff.find(s=>s.unit==='support').id`);
    await run(`[...document.querySelectorAll('#hrdesk-root .hr-open')].find(b=>b.textContent===staffName(${JSON.stringify(id)})).click()`); await wait(300);
    assert.deepEqual(await run(`[...document.querySelectorAll('#hrdesk-root .hr-tab')].map(b=>b.textContent)`), ['کارنامه', 'جایگاه و سابقه', 'دریافتی', 'نظم و ارزیابی']);
    const secs = []; for (const t of ['perf', 'role', 'pay', 'conduct']) { await run(`hrState.tab='${t}';renderHrdesk()`); await wait(100); secs.push(...await run(`[...document.querySelectorAll('#hrdesk-root .hr-tabpanel .hr-sec')].map(s=>s.id.slice(7))`)); }
    assert.deepEqual(secs, ['trend', 'kpi', 'activity', 'resume', 'history', 'variable', 'pay', 'attendance', 'discipline', 'review']); pass('profile card plus four tabs holding all sections');
    assert.ok(await run(`!!document.querySelector('#hrdesk-root .hr-profile .hr-avatar') && document.querySelectorAll('#hrdesk-root .hr-stats > div').length===6 && !!document.querySelector('#hrdesk-root .hr-insight')`)); pass('profile header with six-item scorecard and an analysis box');
    assert.ok(await run(`getComputedStyle(document.querySelector('#view-hrdesk > .data-tools')||document.body).display==='none'||!document.querySelector('#view-hrdesk > .data-tools')`)); pass('list search bar is hidden on a person file');
    assert.ok(await run(`!!document.querySelector('#hrdesk-root .cc-back')`)); pass('«بازگشت به فهرست» is there');

    stage = 'resume';
    await submit('resume', { 'جایگاه': 'کارشناس پشتیبانی', 'تاریخ شروع': '۱۴۰۴/۰۳/۱۵', 'شرح وظایف': 'تماس پیگیری بعد عمل\nثبت ویزیت پشتیبانی' });
    await wait(300);
    const prof = await run(`hr.data.profiles[${JSON.stringify(id)}]`);
    assert.equal(prof.title, 'کارشناس پشتیبانی'); assert.equal(prof.hireDate, '1404/03/15');
    assert.ok(await run(`Object.values(hr.data.events).some(e=>e.staffId===${JSON.stringify(id)}&&e.kind==='استخدام'&&e.date==='1404/03/15')`)); pass('resume saves and the hire date opens the history');
    await submit('resume', { 'تاریخ شروع': '۱۴۰۴/۱۳/۰۱' }); await wait(200);
    assert.match(await run(`byId('hrdesk-status').textContent`), /تاریخ شروع/); pass('invalid Persian date is rejected');

    stage = 'resume view';
    await run(`hrState.tab='role';hrState.edit=false;renderHrdesk()`); await wait(150);
    assert.ok(await run(`byId('hr-sec-resume').textContent.includes('کارشناس پشتیبانی') && !byId('hr-sec-resume').querySelector('form') && !!byId('hr-sec-resume').querySelector('.hr-edit')`)); pass('resume shows as a read view with an edit button');

    stage = 'kpi';
    await run(`hrState.tab='perf';renderHrdesk()`); await wait(150);
    await run(`document.querySelector('#hr-sec-kpi .hr-actions .text-button').click()`); await wait(250);
    await run(`document.querySelector('.pc-dialog .refresh-button').click()`); await wait(300);
    const kpis = await run(`hr.data.kpis[${JSON.stringify(id)}].map(k=>[k.title,k.source,k.duty])`);
    assert.equal(kpis.length, 5); assert.ok(kpis.every(k => k[2] === 'تماس پیگیری بعد عمل')); pass('support KPI template is added and tied to the first duty line');

    stage = 'score';
    // شاخص‌ها را با یک شاخص دستی جایگزین می‌کنیم تا امتیاز قطعی باشد
    await run(`hr.data.kpis[${JSON.stringify(id)}]=[{id:'t1',title:'شاخص آزمایشی',source:'manual',target:10,weight:100,dir:'up',duty:''}];hrState.tab='perf';renderHrdesk();1`); await wait(200);
    await run(`(()=>{const i=document.querySelector('#hr-sec-kpi .hr-kpi-val');i.value='۹';[...document.querySelectorAll('#hr-sec-kpi .hr-actions button')].find(b=>b.textContent.startsWith('ثبت مقدار')).click();return 1})()`); await wait(300);
    assert.equal(await run(`hrScore(${JSON.stringify(id)},hrMonthNow()).score`), 90); pass('manual monthly value gives a weighted score');

    stage = 'variable';
    await submit('variable', { 'سقف ماهانه': '۱۰۰۰۰۰۰۰۰', 'حداقل امتیاز': '۷۰', 'سقف ضریب': '۱۲۰' }); await wait(300);
    const v = await run(`hrVariable(${JSON.stringify(id)},hrMonthNow())`);
    assert.equal(v.amount, 90000000); pass('performance share = ceiling × score factor');
    await run(`fin.data.payrollConfig=fin.data.payrollConfig||{};fin.data.payrollConfig[${JSON.stringify(id)}]={name:staffName(${JSON.stringify(id)}),active:true,base:50000000};hrState.tab='pay';renderHrdesk();document.querySelector('#hr-sec-variable .hr-to-pay').click();1`); await wait(250);
    await run(`document.querySelector('.pc-dialog .refresh-button').click()`); await wait(300);
    assert.equal(await run(`pyRow(pyPeople().find(p=>p.id===${JSON.stringify(id)}),hrMonthNow()).parts.kpi`), 90000000); pass('share lands in the month\'s payroll as «سهم عملکرد»');
    assert.ok(await run(`[...document.querySelectorAll('#hr-sec-pay tbody tr')].length===1`)); pass('pay table shows only months with payroll, not invented history');
    await run(`hr.data.kpiValues[${JSON.stringify(id)}+'|'+hrMonthNow()].t1=5;1`);
    assert.equal(await run(`hrVariable(${JSON.stringify(id)},hrMonthNow()).amount`), 0); pass('below the minimum score the share is zero');

    stage = 'attendance';
    await submit('attendance', { 'روز کاری': '۲۲', 'دفعات تأخیر': '۳', 'روز غیبت': '۱' }); await wait(300);
    assert.deepEqual(await run(`(a=>[a.workDays,a.lateCount,a.absences])(hr.data.attendance[${JSON.stringify(id)}+'|'+hrMonthNow()])`), [22, 3, 1]); pass('monthly attendance is saved');

    stage = 'discipline';
    await submit('discipline', { 'نوع': 'تذکر شفاهی', 'شرح': 'تأخیر مکرر در هفتهٔ آزمایشی' }); await wait(300);
    assert.ok(await run(`!!document.querySelector('#hr-sec-discipline .hr-timeline li.is-minus')`)); pass('disciplinary note appears in the timeline');
    await submit('review', { 'امتیاز کلی': '4', 'خلاصه': 'جمع‌بندی آزمایشی ماه' }); await wait(300);
    assert.equal(await run(`hr.data.reviews[${JSON.stringify(id)}+'|'+hrMonthNow()].rating`), 4); pass('monthly qualitative review is saved');

    stage = 'insight';
    await run(`hr.data.kpiValues[${JSON.stringify(id)}+'|'+hrMonthNow()].t1=5;renderHrdesk();1`); await wait(150);
    const ins = await run(`hrInsights(${JSON.stringify(id)},hrMonthNow()).map(x=>[x.level,x.title])`);
    assert.ok(ins.some(([l, t]) => l === 'high' && t.includes('امتیاز کارنامه')), 'low score is a decision'); assert.ok(ins.some(([, t]) => t.includes('تأخیر')), 'lateness is a decision');
    assert.ok(await run(`!/ریال|تومان|حقوق|دستمزد/.test(hrInsights(${JSON.stringify(id)},hrMonthNow()).map(x=>x.title+x.why).join(' '))`)); pass('analysis turns numbers into decisions and never uses pay as evidence');
    await run(`hrState.open='';renderHrdesk()`); await wait(200);
    assert.ok(await run(`[...document.querySelectorAll('#hrdesk-root .hr-list thead th')].map(t=>t.textContent).includes('نیاز به تصمیم') && document.querySelector('#hrdesk-root .hr-list tbody tr .hr-open').textContent===staffName(${JSON.stringify(id)})`)); pass('people scorecard lives in the HR list; people needing a decision come first');

    stage = 'mobile';
    await c.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 900, deviceScaleFactor: 1, mobile: true });
    await run(`renderHrdesk()`); await wait(400);
    assert.ok(await run(`document.documentElement.scrollWidth<=391`)); pass('390px has no horizontal scroll');

    assert.deepEqual(await run(`window.__e`), []); pass('no page errors');
    process.exit(0);
  } catch (e) { console.error(`FAIL at ${stage}: ${String(e.message || e).slice(0, 600)}`); process.exit(1); }
})();
