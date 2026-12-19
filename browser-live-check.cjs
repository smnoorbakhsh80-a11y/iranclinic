// لایهٔ «پنل زنده» (۱۴۰۵/۰۹/۲۹): نبض پنل، تصمیم‌های امروز با سه باند و «برو سراغش»، بدون اسکرول افقی در موبایل.
const assert = require('node:assert/strict'), { connect } = require('./tools/cdp.cjs');
(async () => { const c = await connect(), run = c.evaluate, wait = ms => new Promise(r => setTimeout(r, ms)); let stage = 'load';
  const pass = t => console.log(`PASS ${t}`);
  try {
    await c.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
    await c.send('Page.navigate', { url: `${process.env.CLINIC_BASE_URL || 'http://localhost:8000'}/#mydesk` });
    for (let i = 0; i < 150; i++) { if (await run(`typeof liveDecisions==='function'&&!!document.querySelector('.view.active')`)) break; await wait(80); }
    await run(`window.__e=[];addEventListener('error',e=>__e.push(e.message));1`);

    stage = 'pulse';
    assert.ok(await run(`(()=>{const b=byId('live-pulse');return !!b&&['ok','auto','off'].includes(b.dataset.state)&&/ذخیرهٔ محلی|همگام/.test(b.textContent)})()`)); pass('topbar shows the live pulse with a sync state');

    stage = 'decisions';
    // یک لید تازهٔ ساختگی بی‌پاسخ و یک عمل انجام‌شده بدون مالی، تا تصمیم‌ها عدد داشته باشند.
    await run(`(()=>{const p=demo.registerPerson({name:'بیمار نمونهٔ زنده',phone:'09120000961'});const a=demo.book({personId:p.id,source:demo.sources[0],owner:demo.owners[0],service:'surgery',date:todayISO,time:'19:30'});demo.setStatus(a.id,'arrived');demo.admit(a.id,'اولین مراجعه','ثبت نشده','ثبت نشده');const s=demo.planSurgery(a.caseId,todayISO,'فرهیختگان','اسلیو');demo.recordDoctor(s.id,{members:[demo.doctorCatalog.members[0]],items:[],noEquipment:true});demo.completeSurgery(s.id,todayISO);navigateToView('overview');navigateToView('mydesk');return 1})()`); await wait(400);
    const rows = await run(`[...document.querySelectorAll('#mydesk-root .live-brief .live-row')].map(r=>({key:r.dataset.key,band:r.className.match(/band-(\\w+)/)[1],flag:r.querySelector('.live-flag').textContent,go:r.querySelector('.live-go').textContent}))`);
    assert.ok(rows.length >= 1 && rows.length <= 5);
    assert.ok(rows.every(r => ['red', 'amber'].includes(r.band) && ({ red: 'فوری', amber: 'زیر نظر' })[r.band] === r.flag && r.go === 'برو سراغش')); pass('decisions show band by shape and words, each with «برو سراغش»');
    assert.ok(rows.some(r => r.key === 'surgeryFinance')); pass('completed surgery without finance appears as a decision');
    assert.ok(await run(`[...document.querySelectorAll('#mydesk-root .live-brief .live-row')].every((r,i,a)=>!i||({red:0,amber:1})[a[i-1].className.match(/band-(\\w+)/)[1]]<=({red:0,amber:1})[r.className.match(/band-(\\w+)/)[1]])`)); pass('red decisions come before amber ones');
    assert.ok(await run(`!document.querySelector('#mydesk-root .live-brief')?.textContent.includes('09120000961')`)); pass('no phone numbers in the decision list');

    stage = 'go';
    await run(`document.querySelector('#mydesk-root .live-row[data-key="surgeryFinance"] .live-go').click()`); await wait(400);
    assert.equal(await run(`location.hash`), '#surgerycontrol'); pass('«برو سراغش» opens the matching page');

    stage = 'spread';
    await run(`navigateToView('doctors')`); await wait(400);
    assert.ok(await run(`!!document.querySelector('#view-doctors > .live-strip .live-row[data-key="docs"], #view-doctors > .live-strip .live-calm')`)); pass('section pages show their own decision strip');
    assert.match(await run(`byId('live-page-stamp')?.textContent||''`), /ساعت/); pass('page title carries a last-update stamp');
    assert.ok(await run(`![...document.querySelectorAll('.sidebar, .topbar, .view.active')].some(r=>/اتاق قوتی/.test(r.textContent))`)); pass('process name «هماهنگی عمل» replaces the person-named page label');
    await run(`navigateToView('leads')`); await wait(400);
    const more = await run(`(()=>{const r=document.querySelector('#view-leads .lq-row');if(!r)return 'none';const t=r.querySelector('.live-more-toggle');const vis=[...r.children].filter(x=>x!==t&&getComputedStyle(x).display!=='none').length;if(!t)return {vis,t:false};t.click();const all=[...r.children].filter(x=>x!==t&&getComputedStyle(x).display!=='none').length;t.click();return {vis,t:true,all}})()`);
    if (more !== 'none') { assert.ok(!more.t || (more.vis <= 6 && more.all > more.vis)); pass('long filter rows keep at most six visible, the rest behind «بیشتر»'); }

    stage = 'mobile';
    await c.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 900, deviceScaleFactor: 1, mobile: true });
    await run(`navigateToView('mydesk')`); await wait(500);
    assert.ok(await run(`document.documentElement.scrollWidth<=391`)); pass('390px desk has no horizontal scroll');

    assert.deepEqual(await run(`window.__e`), []); pass('no page errors');
    process.exit(0);
  } catch (e) { console.error(`FAIL at ${stage}: ${String(e.message || e).slice(0, 600)}`); process.exit(1); }
})();
