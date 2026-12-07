// Synthetic demo only: the ten December requests (referral boxes, lead board, extra follow-ups, month booking,
// grouped clinical info, merged surgeon tab, eating type in pre-op, checkup list in call center, post-op stages, ampoule package).
const assert = require('node:assert/strict');
const { connect } = require('./tools/cdp.cjs');
(async () => { const c = await connect(), run = c.evaluate, wait = ms => c.sleep(ms);
try {
  await c.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  await c.send('Page.navigate', { url: (process.env.CLINIC_BASE_URL || 'http://localhost:8000') + '/#referrals' });
  for (let i = 0; i < 100; i++) { if (await run(`document.readyState==='complete'&&typeof demo==='object'&&!!document.querySelector('#referrals-root')`)) break; await wait(80); }

  // ۱. ارجاع: کادر هر بخش
  await run(`addDeptReferral({from:'reception',to:'nutrition',personId:demo.people[0].id,reason:'تغذیه',note:'آزمایشی'});navigateToView('referrals');renderReferralsPage()`); await wait(30);
  assert.ok(await run(`[...document.querySelectorAll('#referrals-root .ref-units .booking-box span')].some(s=>s.textContent==='تغذیه')`));
  await run(`[...document.querySelectorAll('#referrals-root .ref-units .booking-box')].find(b=>b.querySelector('span').textContent==='تغذیه').click()`); await wait(20);
  assert.equal(await run(`refState.to`), 'nutrition');
  assert.ok(await run(`[...document.querySelectorAll('#referrals-root tbody tr')].every(tr=>tr.children[2]?.textContent==='تغذیه'||tr.querySelector('.bt-empty'))`));
  console.log('PASS referrals: each department has its own box and list.');

  // ۲ و ۳. لیدها ستونی و پیگیری بیشتر از سه
  await run(`navigateToView('ccsalmani');localStorage.setItem('cc-layout','board');renderOperatorSheets()`); await wait(30);
  assert.ok(await run(`document.querySelectorAll('#ccsalmani-table .cc-board .cc-col').length>=8`), 'board columns');
  assert.equal(await run(`[...document.querySelectorAll('#ccsalmani-table .cc-col h4')].slice(0,3).map(h=>h.textContent).join('|')`), 'بدون نتیجه|بی پاسخ|پیگیری ۴۸ ساعته');
  await run(`localStorage.setItem('cc-layout','table');renderOperatorSheets()`); await wait(20);
  assert.ok(await run(`!!document.querySelector('#ccsalmani-table table.bt-table')`));
  const lead = await run(`(()=>{const l=demo.state.leads.find(l=>l.owner==='سلمانی');return l.id})()`);
  await run(`openOperatorLead(demo.state.leads.find(l=>l.id===${JSON.stringify(lead)}))`); await wait(30);
  const before = await run(`demo.state.salesFollowups.filter(f=>f.leadId===${JSON.stringify(lead)}).length`);
  for (let k = 0; k < 4; k++) { await run(`[...document.querySelectorAll('#ccsalmani-table button')].find(b=>b.textContent==='افزودن پیگیری').click()`); await wait(20); }
  assert.equal(await run(`demo.state.salesFollowups.filter(f=>f.leadId===${JSON.stringify(lead)}).length`), before + 4);
  assert.ok(await run(`document.querySelectorAll('#ccsalmani-table .cc-followup').length>=4`));
  console.log('PASS call center: board by stage; any number of manual follow-ups.');

  // ۴. نوبت‌دهی: کل ماه
  await run(`navigateToView('appointments');renderBooking()`); await wait(30);
  await run(`[...document.querySelectorAll('#booking-calendar button')].find(b=>b.textContent==='نمای کل ماه').click()`); await wait(60);
  assert.ok(await run(`!!document.querySelector('#booking-day .booking-month')`), 'month grid');
  console.log('PASS booking: whole month in a compact grid.');

  // ۶. تب جراح و سونوگرافی یکی
  assert.deepEqual(await run(`doctorTabs.map(t=>t[0])`), ['surgeon', 'heart', 'nutrition', 'room']);
  assert.ok(await run(`doctorForms.surgeon.groups.some(g=>g[0]==='اطلاعات سونوگرافی')`));
  console.log('PASS doctors: surgeon and sonography share one tab.');

  // ۹. ویزیت‌های بعد عمل + ۵. خلاصهٔ بالینی گروه‌بندی‌شده
  const cid = await run(`(()=>{const p=demo.registerPerson({name:'بیمار آزمایشی بعد عمل',phone:'09120000991'});const c={...structuredClone(demo.state.cases[0]),id:'case-qa-postop',personId:p.id,service:'surgery',history:[],appointmentIds:[],doctor:{},medical:{'داروهای مصرفی':'متفورمین ۵۰۰ روزانه دو بار و آتورواستاتین شبانه برای چربی خون'},emr:{...structuredClone(demo.state.cases[0].emr||{identity:{}}),'قد':'170','وزن':'110'}};demo.state.cases.push(c);demo.state.surgeries.push({id:'sg-qa-postop',caseId:c.id,status:'completed',date:'2026-11-10',actualDate:'2026-11-10',type:'اسلیو',location:'فرهیختگان',supportOwner:'غفاری'});demo.state.followups.push({id:'fu-qa-2w',caseId:c.id,label:'ویزیت دو هفته',dueDate:'2026-11-24',status:'open',owner:'غفاری'});return c.id})()`);
  await run(`patientOverviewTab='roadmap';openCase(${JSON.stringify(cid)})`); await wait(40);
  assert.ok(await run(`!!document.querySelector('#view-patientfiles .pf-group')`), 'clinical groups');
  assert.ok(await run(`!!document.querySelector('#view-patientfiles .pf-item.pf-long')`), 'long text full row');
  assert.ok(await run(`!!document.querySelector('#view-patientfiles .postop-stages table')`), 'read-only post-op summary in roadmap');
  await run(`supportBoardState.open=${JSON.stringify(cid)};navigateToView('supportvisits');document.querySelector('#support-board-owner').value='all';renderVisitBoard()`); await wait(40);
  const box = `document.querySelector('#view-supportvisits .postop-stages')`;
  assert.ok(await run(`!!${box}`), 'post-op stages in support file');
  assert.equal(await run(`${box}.querySelectorAll('.postop-tabs .bt-tab').length`), 6);
  assert.equal(await run(`${box}.querySelectorAll('.rx-table tbody tr').length`), 5);
  await run(`const b=${box};const hb=b.querySelector('.lab-sheet input');hb.value='11.2';hb.dispatchEvent(new Event('input'));b.querySelector('.rx-table tbody input:nth-child(1)');const row=b.querySelectorAll('.rx-table tbody tr')[1];const ins=row.querySelectorAll('input');ins[1].value='هفته‌ای یک';ins[1].dispatchEvent(new Event('input'));ins[2].value='۸';ins[2].dispatchEvent(new Event('input'));b.querySelector('textarea[maxlength="1000"]:not([aria-label])')`);
  await run(`const b=${box};const ta=[...b.querySelectorAll('textarea')].find(t=>!t.getAttribute('aria-label'));ta.value='روند کاهش وزن خوب است';b.querySelector('input[aria-label="نتیجهٔ CRP"]').value='Positive(1+)';b.querySelector('textarea[aria-label="مدارک مورد انتظار این مرحله"]').value='برگهٔ آزمایش';b.querySelector('form').requestSubmit()`); await wait(30);
  const st = await run(`JSON.stringify(demo.state.cases.find(c=>c.id===${JSON.stringify(cid)}).postopStages['2w'])`);
  const s2 = JSON.parse(st); assert.equal(s2.labs.length, 2); assert.equal(s2.labResults.CRP, 'Positive(1+)'); assert.equal(s2.expectedDocuments, 'برگهٔ آزمایش'); assert.equal(s2.labResults['هموگلوبین (Hb)'], '11.2'); assert.equal(s2.rx[1].dose, 'هفته‌ای یک'); assert.equal(s2.opinion, 'روند کاهش وزن خوب است');
  assert.ok(await run(`demo.state.cases.find(c=>c.id===${JSON.stringify(cid)}).surgeonNotes.some(n=>n.stage==='۲ هفته بعد عمل')`));
  await run(`const b=${box};b.querySelector('.postop-mention select').value='nutrition';b.querySelector('.postop-mention input').value='جواب آزمایش آمد';[...b.querySelectorAll('.postop-mention button')].at(-1).click()`); await wait(30);
  assert.ok(await run(`deptReferrals().some(r=>r.to==='nutrition'&&r.note==='جواب آزمایش آمد'&&r.reason.includes('۲ هفته'))`));
  console.log('PASS post-op: six stages, labs, prescription form, doctor opinion and department mention.');

  // ۷. نوع خوردن در آماده‌سازی قبل عمل
  await run(`(()=>{const c=demo.state.cases.find(c=>c.id===${JSON.stringify(cid)});demo.state.surgeries.push({id:'sg-qa-pre',caseId:c.id,status:'planned',date:'2026-12-20',type:'اسلیو',location:'فرهیختگان',supportOwner:'غفاری'});preopState.open='sg-qa-pre';navigateToView('preopcheck');renderPreop()})()`); await wait(30);
  assert.ok(await run(`!!document.querySelector('#preopcheck-root .preop-eating select')`));
  await run(`const s=document.querySelector('#preopcheck-root .preop-eating select');s.value='ریزه‌خواری';s.dispatchEvent(new Event('change'))`);
  assert.equal(await run(`demo.state.cases.find(c=>c.id===${JSON.stringify(cid)}).doctor.nutrition['نوع خوردن']`), 'ریزه‌خواری');
  console.log('PASS pre-op: eating type sits next to the nutrition item and saves to the nutrition form.');

  // ۸. چک‌لیست چکاپ در پروندهٔ کال‌سنتر
  await run(`(()=>{const c=demo.state.cases.find(c=>c.id===${JSON.stringify(cid)});const l=demo.ingest(c.personId,'فرم سایت','سلمانی','surgery').lead;openOperatorLead(l)})()`); await wait(40);
  assert.ok(await run(`!!document.querySelector('.view.active .cc-checkup .checkup-list li')`));
  console.log('PASS call center: pre-op checkup list visible in the lead record.');

  // ۱۰. بستهٔ آمپول در پروندهٔ بیمار
  const aid = await run(`(()=>{const p=demo.registerPerson({name:'بیمار آزمایشی آمپول',phone:'09120000992'});const c={...structuredClone(demo.state.cases[0]),id:'case-qa-amp',personId:p.id,service:'ampoule',history:[],appointmentIds:[],doses:[],doctor:{}};demo.state.cases.push(c);return c.id})()`);
  await run(`patientOverviewTab='ampoule';openCase(${JSON.stringify(aid)})`); await wait(40);
  assert.ok(await run(`[...document.querySelectorAll('#view-patientfiles .bt-tab')].some(t=>t.textContent==='آمپول و تغذیه')`));
  await run(`const b=document.querySelector('#view-patientfiles .amp-package');[...b.querySelectorAll('.booking-box')].find(x=>x.textContent.includes('VIP')).click()`);
  await run(`const b=document.querySelector('#view-patientfiles .amp-package');b.querySelector('textarea').value='سابقهٔ رژیم ناموفق';[...b.querySelectorAll('button')].find(x=>x.textContent==='ثبت بسته و شرح حال').click()`); await wait(20);
  assert.deepEqual(JSON.parse(await run(`JSON.stringify((({type,price,history})=>({type,price,history}))(demo.state.cases.find(c=>c.id===${JSON.stringify(aid)}).ampoulePackage))`)), { type: 'vip', price: 6500000, history: 'سابقهٔ رژیم ناموفق' });
  console.log('PASS ampoule: file inside the patient record; VIP package and history saved.');

  // دور دوم: ستون‌ها = صف‌های فهرست؛ تقویم ماه نوبت با نام؛ رفتن به بخش ۷؛ خلاصهٔ پزشک؛ آمپول در تغذیه
  await run(`navigateToView('ccsalmani');ccView.ccsalmani.open=null;ccView.ccsalmani.preset='all';ccView.ccsalmani.from='';ccView.ccsalmani.to='';localStorage.setItem('cc-layout','board');renderOperatorSheets()`); await wait(30);
  const counts = await run(`(()=>{const st=ccView.ccsalmani,rows=demo.state.leads.filter(l=>l.owner==='سلمانی').map(l=>({l,s:ccState(l)}));return JSON.stringify(['new','noanswer','booked'].map(k=>[rows.filter(r=>ccMatches(r.s,k,st)).length,Number(normalizeDigits(document.querySelector('#ccsalmani-table .cc-col-'+k+' .cc-col-count').textContent))]))})()`);
  for (const [a2, b2] of JSON.parse(counts)) assert.equal(b2, a2, 'board column = list queue');
  await run(`localStorage.setItem('cc-layout','table')`);
  await run(`navigateToView('appointments');renderBooking()`); await wait(30);
  assert.ok(await run(`!!document.querySelector('.booking-layout-month') && document.querySelectorAll('#booking-calendar .calendar-day').length>=29`));
  assert.ok(await run(`document.querySelectorAll('#booking-calendar .bk-cal-item').length>0`), 'names in month calendar');
  await run(`patientOverviewTab='roadmap';openCase(${JSON.stringify(cid)})`); await wait(40);
  await run(`[...document.querySelectorAll('#view-patientfiles .roadmap-block')].find(b=>b.querySelector('h3').textContent.startsWith('۷.')).querySelector('.roadmap-go').click()`); await wait(40);
  assert.equal(await run(`document.querySelector('.view.active').id`), 'view-supportvisits');
  assert.ok(await run(`!!document.querySelector('#view-supportvisits .postop-stages[data-case-id=${JSON.stringify(cid)}]')`));
  await run(`openDoctorCase(${JSON.stringify(cid)},'surgeon')`); await wait(40);
  assert.ok(await run(`[...document.querySelectorAll('.view.active .pf-group h4')].some(h=>h.textContent==='اندازه‌ها و هدف')`));
  await run(`openDoctorCase(${JSON.stringify(cid)},'nutrition')`); await wait(40);
  assert.ok(await run(`!!document.querySelector('.view.active .amp-in-nutrition')`), 'ampoule section in nutrition tab');
  console.log('PASS round 2: board mirrors list queues; month calendar names; roadmap goes to post-op; doctor summary; ampoule in nutrition.');

  await c.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 900, deviceScaleFactor: 1, mobile: true }); await wait(50);
  for (const v of ['referrals', 'ccsalmani', 'patientfiles']) { await run(`navigateToView('${v}')`); await wait(40); assert.equal(await run(`document.documentElement.scrollWidth<=innerWidth+1`), true, `${v} fits 390px`); }
  console.log('PASS 390px: new pages fit.');
} catch (e) { console.error(e); process.exitCode = 1; } finally { await c.send('Browser.close').catch(() => {}); c.close(); }
})();
