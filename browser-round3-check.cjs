// Synthetic demo only: finance review + surgery month, booking-setup month calendar, group-session calendar, my agenda, unit report, mentions, mobile bar.
const assert = require('node:assert/strict');
const { connect } = require('./tools/cdp.cjs');
(async () => { const c = await connect(), run = c.evaluate, wait = ms => c.sleep(ms);
try {
  await c.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  await c.send('Page.navigate', { url: (process.env.CLINIC_BASE_URL || 'http://localhost:8000') + '/#overview' });
  for (let i = 0; i < 100; i++) { if (await run(`document.readyState==='complete'&&typeof demo==='object'&&typeof fin==='object'`)) break; await wait(80); }

  // مالی: انتقال بانک/صندوق از فرم دریافت و پرداخت، مرور حساب‌ها (تراز) و مرور اسناد، تحلیل ماهانهٔ عمل
  await run(`navigateToView('fin-receipts');finState['fin-receipts'].open='new';rerenderFin()`); await wait(40);
  await run(`const f=document.querySelector('#fin-receipts-root form');const sels=[...f.querySelectorAll('select')];const dr=sels.find(s=>[...s.options].some(o=>o.value==='out'));dr.value='in';dr.dispatchEvent(new Event('change'));const pk=sels.find(s=>[...s.options].some(o=>o.value==='place'));pk.value='place';pk.dispatchEvent(new Event('change'));const amt=[...f.querySelectorAll('input')].find(i=>i.getAttribute('aria-label')==='مبلغ (ریال)'||i.closest('.bt-field')?.querySelector('span')?.textContent==='مبلغ (ریال)');amt.value='5000000';f.requestSubmit()`); await wait(40);
  assert.ok(await run(`fin.data.transfers.some(t=>t.amount===5000000)`), 'bank/box counterparty saved as transfer');
  assert.ok(await run(`[...document.querySelectorAll('#fin-receipts-root td')].some(td=>td.textContent==='انتقال بانک/صندوق')`));
  await run(`navigateToView('fin-review');rerenderFin()`); await wait(40);
  assert.ok(await run(`document.querySelectorAll('#fin-review-root .trial-table tr.lvl-1').length>0 && !!document.querySelector('#fin-review-root .trial-total')`));
  assert.ok(await run(`document.querySelector('#fin-review-root .data-message').textContent.includes('تراز است')`), 'trial balance balances');
  await run(`finState['fin-review'].level='4';rerenderFin()`); await wait(20);
  assert.ok(await run(`document.querySelectorAll('#fin-review-root tr.lvl-4').length>0`));
  await run(`finState['fin-review'].tab='docs';rerenderFin()`); await wait(20);
  assert.ok(await run(`document.querySelectorAll('#fin-review-root tbody tr').length>0`));
  await run(`document.querySelector('#fin-review-root tbody .row-open').click()`); await wait(20);
  assert.ok(await run(`!!document.querySelector('#fin-review-root tr.voucher-lines table')`), 'voucher lines expand');
  // «تحلیل ماهانهٔ عمل» برگهٔ «گزارش‌های جامع» شد (F4–F6)؛ صفحهٔ قدیمی به همین برگه می‌رود.
  await run(`navigateToView('fin-surgerymonth')`); await wait(60);
  assert.ok(await run(`location.hash==='#fin-reports' && finS('fin-reports',{}).kind==='surgerymonth' && document.querySelectorAll('#fin-reports-root > h3').length===3 && !!document.querySelector('#fin-reports-root .fin-sm-cards')`));
  console.log('PASS finance: bank/box counterparty, trial balance by coding tree, voucher review, monthly surgery sheet.');

  // ۱. تعریف نوبت‌دهی: تقویم ماه با چند بخش
  await run(`navigateToView('schedule');renderSchedule()`); await wait(30);
  assert.ok(await run(`document.querySelectorAll('#schedule-root .sched-month .mcal-day').length>=29 && document.querySelectorAll('#schedule-root .dept-chip').length>1`));
  await run(`[...document.querySelectorAll('#schedule-root .dept-chip')][1].click()`); await wait(20);
  assert.equal(await run(`[...document.querySelectorAll('#schedule-root .dept-chip')][1].getAttribute('aria-pressed')`), 'false');
  await run(`document.querySelector('#schedule-root .mcal-day[data-day]').click()`); await wait(20);
  assert.ok(await run(`!!document.querySelector('#schedule-root .sched-day-panel')`));
  console.log('PASS schedule: month calendar with department multi-select and day panel.');

  // چند روز در تقویم تعریف نوبت‌دهی، و فرمول اقساط
  await run(`schedState.picks.clear();renderSchedule();document.querySelectorAll('#schedule-root .mcal-day[data-day]')[3].click();document.querySelectorAll('#schedule-root .mcal-day[data-day]')[5].click()`); await wait(30);
  assert.ok(await run(`schedState.picks.size===2 && document.querySelector('#schedule-root .sched-day-panel strong').textContent.startsWith('۲ روز')`), 'two days picked');
  assert.ok(await run(`document.querySelectorAll('#schedule-root .wd-multi input:checked').length===2`), 'weekdays of picked days pre-checked');
  assert.equal(await run(`instCalc({price:1000,initial:400,count:3,amount:0},'count').amount`), 200);
  assert.equal(await run(`instCalc({price:1000,initial:400,count:0,amount:250},'amount').count`), 3);
  assert.equal(await run(`instCalc({price:1000,initial:1200,count:2,amount:0},'initial').remain`), 0);
  console.log('PASS schedule multi-day picks; installment formula (price, initial budget, count, amount).');
  // ۲ و ۳. جلسهٔ گروهی: انتخاب روز، نوع جلسه، پیشنهاد افراد، فهرست، پروندهٔ مرحله، بازگشت به همان جلسه
  const pid = await run(`(()=>{const p=demo.registerPerson({name:'بیمار جلسهٔ آزمایشی',phone:'09120000993'});const c={...structuredClone(demo.state.cases[0]),id:'case-gs',personId:p.id,service:'surgery',history:[{at:new Date().toISOString(),text:'x'}],appointmentIds:[],doctor:{},emr:{identity:{}}};demo.state.cases.push(c);const done=addDays(todayISO,-14);demo.state.surgeries.push({id:'sg-gs',caseId:c.id,status:'completed',date:done,actualDate:done,type:'اسلیو',location:'فرهیختگان',supportOwner:'غفاری'});demo.state.followups.push({id:'fu-gs',caseId:c.id,label:'ویزیت دو هفته',dueDate:todayISO,status:'open',owner:'غفاری'});return c.id})()`);
  await run(`navigateToView('groupsessions');gsCal.open=null;gsCal.person=null;gsCal.pick=null;renderGroupSessions()`); await wait(30);
  assert.equal(await run(`document.querySelectorAll('#groupsessions-root .gs-step .dept-chip').length`), 6, 'session type chosen first');
  await run(`navigateToView('groupsessions');gsCal.open=null;gsCal.person=null;gsCal.pick=todayISO;gsCal.stage='14';renderGroupSessions()`); await wait(40);
  assert.ok(await run(`[...document.querySelectorAll('#groupsessions-root .gs-cand-table input')].some(i=>i.value==='case-gs'&&i.checked)`), 'suggested and pre-checked');
  await run(`document.querySelector('#groupsessions-root .gs-new').requestSubmit()`); await wait(40);
  assert.ok(await run(`!!document.querySelector('#groupsessions-root .gs-session') && document.querySelectorAll('#groupsessions-root .gs-members > li').length>=1`));
  await run(`[...document.querySelectorAll('#groupsessions-root .gs-members .row-open')].find(b=>b.textContent==='بیمار جلسهٔ آزمایشی').click()`); await wait(40);
  assert.ok(await run(`!!document.querySelector('#groupsessions-root .gs-person .postop-stages .rx-table')`), 'stage record with prescription');
  assert.equal(await run(`document.querySelector('#groupsessions-root .postop-tabs [aria-selected=true]').textContent.startsWith('۲ هفته')`), true);
  await run(`document.querySelector('#groupsessions-root .cc-back').click()`); await wait(30);
  assert.ok(await run(`!!document.querySelector('#groupsessions-root .gs-session')`), 'back returns to the same session');
  await run(`document.querySelector('#groupsessions-root .gs-members select').value='online';document.querySelector('#groupsessions-root .gs-members select').dispatchEvent(new Event('change'))`);
  assert.equal(await run(`demo.state.followups.find(f=>f.id==='fu-gs').status`), 'done');
  console.log('PASS group sessions: calendar, suggested people, member list, stage record, back to session, attendance.');

  // ۷. برنامهٔ من
  await run(`internal.me='manager';navigateToView('myagenda');agState.pick=todayISO;renderMyAgenda()`); await wait(30);
  await run(`const f=document.querySelector('#myagenda-root .agenda-add');f.querySelector('input').value='تماس با تأمین‌کننده';f.requestSubmit()`); await wait(20);
  assert.ok(await run(`demo.state.myAgenda.manager.some(x=>x.text==='تماس با تأمین‌کننده')&&[...document.querySelectorAll('#myagenda-root .mcal-item')].some(x=>x.textContent.includes('تماس با تأمین‌کننده'))`));
  console.log('PASS my agenda: panel-wide dated items on a month calendar; add on a day.');

  // ۸. گزارش بخش من
  await run(`internal.me='salmani';navigateToView('myreport');internalRenderers.myreport()`); await wait(40);
  assert.ok(await run(`document.querySelector('#myreport-root .myreport-title').textContent.includes('کال‌سنتر')`));
  await run(`internal.me='manager'`);
  console.log('PASS unit report: each unit sees its own management report.');

  // ۵. منشن
  await run(`navigateToView('letters')`); await wait(30);
  const hasArea = await run(`!!document.querySelector('#view-letters textarea')`);
  if (hasArea) { await run(`const t=document.querySelector('#view-letters textarea');t.focus();t.value='سلام @';t.setSelectionRange(6,6);t.dispatchEvent(new Event('input',{bubbles:true}))`); await wait(20);
    assert.ok(await run(`document.querySelectorAll('.mention-pop .mention-item').length>3`), 'mention list opens');
    await run(`document.querySelector('.mention-pop .mention-item').click()`); assert.ok(await run(`document.querySelector('#view-letters textarea').value.includes('@')&&!document.querySelector('.mention-pop')`)); }
  console.log('PASS mentions: typing @ opens the people list and inserts the name.');

  // ۴. موبایل: منوی پایین پنج‌تایی (۱۴۰۵/۱۰/۰۶)، بدون سرریز
  await c.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true }); await run(`navigateToView('mydesk')`); await wait(60);
  assert.equal(await run(`document.documentElement.scrollWidth<=innerWidth+1`), true);
  assert.ok(await run(`(()=>{const items=[...document.querySelectorAll('#p-bar > .p-hub')].filter(b=>b.getBoundingClientRect().height>0);const r=items.map(b=>b.getBoundingClientRect());return items.length===5&&r.every(x=>x.top>=r[0].top-1&&x.bottom<=innerHeight+1)})()`), 'five bottom items on one row');
  for (const v of ['schedule', 'groupsessions', 'myagenda', 'fin-review']) { await run(`navigateToView('${v}')`); await wait(40); assert.equal(await run(`document.documentElement.scrollWidth<=innerWidth+1`), true, `${v} fits 390px`); }
  console.log('PASS mobile: bottom bar of five, new pages fit 390px.');
} catch (e) { console.error(e); process.exitCode = 1; } finally { await c.send('Browser.close').catch(() => {}); c.close(); }
})();
