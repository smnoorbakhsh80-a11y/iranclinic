const {registerFinanceFromRoom}=require('./tools/finance-fixture.cjs');
// Local synthetic data only; CLINIC_DEBUG_URL selects an owned headless browser.
const assert=require('node:assert/strict');
const {connect}=require('./tools/cdp.cjs');
(async()=>{const c=await connect(),run=c.evaluate;
try{
 await c.send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
 await c.send('Page.navigate',{url:(process.env.CLINIC_BASE_URL||'http://localhost:8000')+'/#clinicday'});
 for(let i=0;i<100;i++){if(await run(`document.readyState==='complete'&&typeof demo!=='undefined'&&demo.state.appointments.length===3`))break;await c.sleep(80);}
 assert.ok(await run(`(()=>{const a=[...document.querySelectorAll('#demo-clinic-day-list .clinic-time-card')].map(n=>n.getBoundingClientRect());return a.length>1&&Math.abs(a[0].left-a[1].left)<2&&a[1].top>a[0].top&&!!document.querySelector('#r6-cal .mcal-day.picked');})()`));
 console.log('PASS appointments and clinic day share one page: month calendar beside the day list.');
 await run(`navigateToView('patientfiles');document.querySelector('#demo-case-list .row-open').click()`);
 assert.deepEqual(await run(`[...document.querySelectorAll('#demo-case-detail .patient-overview >.bt-tab-row button')].map(t=>t.textContent.replace('+','').trim())`),['خط زمان','نقشهٔ راه و سوابق بیمار','تمام سوابق مالی', 'آمپول و تغذیه', 'پیام و تماس','مدارک','باشگاه و زیبایی','پشتیبانی']);
 assert.ok(await run(`[...document.querySelectorAll('#demo-case-detail .bt-identity-grid output')].every(o=>!['','—','ثبت نشده'].includes(o.textContent.trim()))`));
 console.log('PASS patient file shows the planned tabs, including Support, and omits unfilled identity fields.');
 await run(`navigateToView('reception');(document.getElementById('demo-reception-no-history').checked=true,document.querySelector('#demo-reception-form .rec-items .minutes-row')||(document.getElementById('demo-reception-no-items').checked=true),document.querySelector('#demo-reception-form').requestSubmit());navigateToView('admitted');document.querySelector('#admitted-root tr[data-person-id="demo-person-2"] button').click()`);
 assert.equal(await run(`document.querySelectorAll('#doctors-root .bastani-identity').length`),0);
 assert.ok(await run(`document.querySelector('#doctors-root .clinical-summary').textContent.includes('خلاصهٔ بالینی')`));
 await run(`Array.from(document.querySelectorAll('#doctors-root .doctor-tabs button')).find(b=>/قوتی|هماهنگی عمل/.test(b.textContent)).click()`);
 assert.ok(await run(`document.querySelector('#room-surgery-calendar [data-day="'+todayISO+'"]').classList.contains('operating-day')`));
 assert.ok(await run(`document.querySelector('#unified-room-root input[readonly]')!==null`));
 await run(`window.testExtraDay=addDays(todayISO,1);if(!document.querySelector('#room-surgery-calendar [data-day="'+testExtraDay+'"]'))Array.from(document.querySelectorAll('#room-surgery-calendar .calendar-head button')).find(b=>b.textContent==='ماه بعد').click()`);
 assert.ok(await run(`document.querySelector('#room-surgery-calendar [data-day="'+testExtraDay+'"]').disabled`));
 await run(`Array.from(document.querySelectorAll('#room-surgery-calendar > button')).find(b=>b.textContent==='تعیین روزهای عمل').click();document.querySelector('#room-surgery-calendar [data-day="'+testExtraDay+'"]').click();Array.from(document.querySelectorAll('#room-surgery-calendar > button')).find(b=>b.textContent==='پایان تعیین روزها').click();document.querySelector('#room-surgery-calendar [data-day="'+testExtraDay+'"]').click()`);
 assert.equal(await run(`demo.state.surgeries.length`),0);
 await run(`const f=document.querySelector('#unified-room-root form');for(const [title,value] of [['نوع عمل','اسلیو'],['بیمارستان','فرهیختگان'],['پشتیبان','غفاری']])Array.from(f.querySelectorAll('label')).find(l=>l.querySelector('span')?.textContent===title).querySelector('select').value=value;f.requestSubmit()`);
 assert.equal(await run(`demo.state.surgeries.at(-1).date`),await run(`testExtraDay`));
 await registerFinanceFromRoom(run);
 await run(`navigateToView('doctor');document.querySelector('#surgery-calendar [data-day="'+testExtraDay+'"]').click()`);
 assert.ok(await run(`document.querySelector('#demo-doctor-surgery').options.length>0`));
 assert.equal(await run(`demo.state.surgeries.find(s=>s.id===document.querySelector('#demo-doctor-surgery').value).date`),await run(`testExtraDay`));
 console.log('PASS configurable surgery days: select date, reserve in room, doctor selects same day and sees that patient.');
 // Confirm the synthetic operation on today's allowed date through model prerequisites; full doctor UI is checked by browser-seven-stage-check.
 await run(`const s=demo.state.surgeries.at(-1);demo.saveRoom(s.caseId,{'نوبت عمل':todayISO});const current=demo.state.surgeries.filter(x=>x.caseId===s.caseId&&x.status==='planned').at(-1);demo.saveSurgeryFinance(current.id,{equipmentPayments:[],roomPayments:[],noEquipmentPayments:true,noRoomPayments:true,hospitalDebt:'0',hospitalTax:'0',companyShare:'0',recordedBy:'تست'});demo.recordDoctor(current.id,{members:[demo.doctorCatalog.members[0]],items:[],noEquipment:true});demo.completeSurgery(current.id,todayISO);renderAll();navigateToView('supportvisits')`);
 await run(`localStorage.setItem('sv-layout','board');supportBoardState.open=null;supportBoardState.showEmpty=true;renderVisitBoard()`);assert.equal(await run(`document.querySelectorAll('.visit-column').length`),9);assert.equal(await run(`document.querySelectorAll('.visit-card').length`),1);
 assert.deepEqual(await run(`[...document.querySelectorAll('.visit-column h3')].map(h=>h.firstChild.textContent)`),await run(`Array.from(demo.visitBoardColumns.melika)`));
 await run(`const sel=document.querySelector('.visit-card select');sel.value='4';sel.dispatchEvent(new Event('change',{bubbles:true}))`);
 assert.equal(await run(`document.querySelector('.visit-card').parentNode.dataset.column`),'4');assert.ok(await run(`demo.state.followups.every(f=>f.status==='open')`));
 await c.shot('/tmp/clinic-support-visits-desktop.png');
 await run(`document.querySelector('#support-board-template').value='ima';document.querySelector('#support-board-template').dispatchEvent(new Event('change',{bubbles:true}))`);
 assert.equal(await run(`document.querySelectorAll('.visit-column').length`),7);
 await run(`Array.from(document.querySelectorAll('.nav-item[data-view="postop"]')).at(0).click();document.querySelector('#daily-contact-mode').value='free';document.querySelector('#daily-contact-mode').dispatchEvent(new Event('change',{bubbles:true}));document.querySelector('#demo-support-note').value='تماس ساختگی برای بررسی رابط';document.querySelector('#demo-support-form').requestSubmit()`);
 assert.equal(await run(`demo.state.supportLogs.length`),1);assert.ok(await run(`demo.state.followups.every(f=>f.status==='open')`));assert.ok(await run(`document.querySelector('#demo-support-logs').textContent.includes('تماس ساختگی برای بررسی رابط')`));
 await run(`navigateToView('supportvisits');Array.from(document.querySelectorAll('.visit-card button')).find(b=>b.textContent==='ثبت نتیجهٔ ویزیت').click()`);
 // «ثبت نتیجهٔ ویزیت» پروندهٔ همان بیمار را در «پیگیری ویزیت» باز می‌کند (نه تماس روزانه).
 assert.equal(await run(`document.querySelector('.view.active').id`),'view-supportvisits');assert.ok(await run(`!!document.querySelector('#view-supportvisits .sv-record')`));
 await run(`supportBoardState.open=null;localStorage.setItem('sv-layout','list');renderVisitBoard()`);assert.ok(await run(`document.querySelectorAll('#view-supportvisits .sv-boxes .booking-box').length>=10`));
 console.log('PASS exact stored Mizito column templates, manual column movement, separate daily contacts, and visit result opens the patient support record.');
 await c.send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 for(const view of ['supportvisits','hospital','doctors','clinicday']){await run(`navigateToView('${view}')`);assert.ok(await run(`document.documentElement.scrollWidth<=innerWidth+1`),view+' overflows');}
 await c.shot('/tmp/clinic-room-mobile.png');assert.deepEqual(c.logs.filter(l=>l.startsWith('EXC')),[]);console.log('PASS mobile containment and no JavaScript exceptions.');
}catch(error){console.error(await run(`({view:document.querySelector('.view.active')?.id,room:document.querySelector('#unified-room-status')?.textContent,support:document.querySelector('#demo-support-status')?.textContent})`));throw error;}
finally{await c.send('Browser.close');c.close();}
})().catch(e=>{console.error(e.stack);process.exitCode=1;});
