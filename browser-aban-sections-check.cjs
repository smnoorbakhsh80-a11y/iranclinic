const {registerFinanceFromRoom}=require('./tools/finance-fixture.cjs');
// Native actions with the private local import. Never log patient values; mask before screenshots.
const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto'),{connect}=require('./tools/cdp.cjs');
const file=__dirname+'/../../.local/aban-review.json',hash=()=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'),before=hash();
(async()=>{const c=await connect(),run=c.evaluate;let stage='load';
try{
 await c.send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});await c.send('Page.navigate',{url:`${process.env.CLINIC_ABAN_BASE_URL||process.env.CLINIC_BASE_URL||'http://localhost:8002'}/?aban=1405-08#ccsalmani`});for(let i=0;i<300;i++){await c.sleep(100);if(await run(`document.body.dataset.abanNative==='ready'`))break;}
 assert.equal(await run(`document.body.dataset.abanNative`),'ready');assert.equal(await run(`document.querySelectorAll('.aban-section-root').length`),0);
 stage='support';await run(`navigateToView('postop')`);
 const count=()=>run(`document.querySelectorAll('#demo-support-logs [data-support-log]').length`);
 const expected=owner=>run(`demo.state.supportLogs.filter(x=>x.date>='2026-10-23'&&x.date<='2026-11-21'&&(!${JSON.stringify(owner)}||x.owner===${JSON.stringify(owner)})).length`);
 const all=await expected('');assert.ok(all>0);assert.equal(await count(),all);
 await run(`document.querySelector('#demo-support-filter').value='غفاری';document.querySelector('#demo-support-filter').dispatchEvent(new Event('change'))`);
 const ownerRows=await expected('غفاری');assert.ok(ownerRows>0&&ownerRows<all);assert.equal(await count(),ownerRows);
 await run(`document.querySelector('#demo-support-logs [data-support-log] >button').click();document.querySelector('#demo-support-note').value='تماس آزمایشی اتصال آبان';document.querySelector('#demo-support-form').requestSubmit()`);
 assert.ok(await run(`document.querySelector('#demo-support-status').textContent.includes('اضافه شد')`));
 console.log('PASS both support owners, historical contacts, and a new contact through the original support form.');
 // The enriched snapshot contains completed real operations. The first sales
 // row is no longer a safe fixture for making a fresh operation appointment.
 // CSV native forms are covered by browser-csv-import-check; new-patient E2E
 // remains covered by browser-patient-workflow-check with a synthetic patient.
 if(JSON.parse(fs.readFileSync(file)).externalImport){assert.equal(hash(),before);assert.deepEqual(c.logs.filter(l=>l.startsWith('EXC')),[]);console.log('PASS legacy sheet contacts remain actionable alongside the enriched CSV import.');return;}
 stage='callcenter';await run(`navigateToView('ccsalmani');const preset=document.querySelector('#ccsalmani-table .range-control select');preset.value='all';preset.dispatchEvent(new Event('change'));const queue=document.querySelector('#ccsalmani-table .list-filters > label select');queue.value='all';queue.dispatchEvent(new Event('change'));Array.from(document.querySelectorAll('#ccsalmani-table tr[data-lead-id]')).find(r=>r.children[1].textContent==='مشاوره جراحی').querySelector('button').click()`);
 await run(`window.nativeTestPersonId=document.querySelector('#ccsalmani-table .cc-record').dataset.personId;document.querySelector('#ccsalmani-table [data-field="شرح مکالمه"]').value='تماس آزمایشی اتصال آبان';document.querySelector('#ccsalmani-table [data-field="شرح مکالمه"]').dispatchEvent(new Event('input'));const result=document.querySelector('#ccsalmani-table [data-field="نتیجه اولیه"]');result.value='نوبت مطب جراحی';result.dispatchEvent(new Event('change'))`);
 assert.equal(await run(`document.querySelector('.view.active').id`),'view-appointments');
 stage='book';await run(`document.querySelector('#demo-provider').value='دکتر ایرانمنش';document.querySelector('#demo-department').value='جراحی';document.querySelector('#booking-calendar [data-day="2026-11-17"]').click();Array.from(document.querySelectorAll('#booking-day .slot.empty')).at(-1).click()`);
 assert.ok(await run(`document.querySelector('#demo-appointment-status').textContent.includes('ثبت شد')`));
 stage='presence';await run(`navigateToView('clinicday');document.querySelector('#clinicday-filters input').value='۱۴۰۵/۰۸/۲۶';document.querySelector('#clinicday-filters input').dispatchEvent(new Event('change'));const card=Array.from(document.querySelectorAll('#demo-clinic-day-list .clinic-time-card')).find(n=>n.dataset.personId===window.nativeTestPersonId&&Array.from(n.querySelectorAll('button')).some(b=>b.textContent==='حضور'));Array.from(card.querySelectorAll('button')).find(b=>b.textContent==='حضور').click()`);
 assert.equal(await run(`document.querySelector('.view.active').id`),'view-reception');await run(`document.querySelector('#demo-reception-form').requestSubmit()`);assert.equal(await run(`document.querySelector('.view.active').id`),'view-clinicday');await run(`navigateToView('admitted')`);
 stage='doctor';await run(`document.querySelector('#admitted-root tr[data-person-id="'+window.nativeTestPersonId+'"] .row-open').click();document.querySelector('#doctors-root form').requestSubmit()`);assert.equal(await run(`document.querySelector('.view.active').id`),'view-admitted');await run(`document.querySelector('#admitted-root tr[data-person-id="'+window.nativeTestPersonId+'"] .row-open').click()`);
 await run(`Array.from(document.querySelectorAll('#doctors-root .doctor-tabs button')).find(b=>/قوتی|هماهنگی عمل/.test(b.textContent)).click()`);
 assert.equal(await run(`document.querySelector('.view.active').id`),'view-hospital');
 stage='room';await run(`const f=document.querySelector('#unified-room-root form');for(const [title,value] of [['نوع عمل','اسلیو'],['بیمارستان','فرهیختگان'],['پشتیبان','غفاری']])Array.from(f.querySelectorAll('label')).find(l=>l.querySelector('span')?.textContent===title).querySelector('select').value=value;const edit=document.querySelector('#room-surgery-calendar >button');edit.click();document.querySelector('#room-surgery-calendar [data-day="2026-11-17"]').click();document.querySelector('#room-surgery-calendar >button').click();document.querySelector('#room-surgery-calendar [data-day="2026-11-17"]').click();f.requestSubmit()`);
 assert.ok(await run(`document.querySelector('#room-save-status').textContent.includes('رزرو عمل')`));
 console.log('PASS original call-center options → booking → attendance → reception → doctor → coordinator reservation.');
 stage='operation-handoff';
 await registerFinanceFromRoom(run);
 await run(`navigateToView('doctor');document.querySelector('#demo-doctor-members input').checked=true;document.querySelector('#demo-doctor-items input').value=1;document.querySelector('#demo-doctor-form').requestSubmit();document.querySelector('#demo-doctor-records form').requestSubmit()`);
 assert.equal(await run(`document.querySelector('.view.active').id`),'view-postop');assert.equal(await run(`document.querySelector('#demo-support-filter').value`),'غفاری');assert.equal(await run(`document.querySelector('#demo-support-task').options.length`),1);
 console.log('PASS native pre-operation checks → operating staff/items → explicit confirmation → assigned 72-hour support.');
 await run(`navigateToView('hospital')`);

 stage='screenshots';await run(`for(const n of document.querySelectorAll('#view-hospital h3,#view-hospital .patient-context strong,#view-hospital input,#view-hospital textarea')){if(n.matches('input,textarea'))n.value='داده پوشیده';else n.textContent='داده پوشیده';}for(const n of document.querySelectorAll('#view-hospital output,#view-hospital dd,#view-hospital .patient-context p,#view-hospital .imported-source,#view-hospital label >select,#view-hospital .patient-context details'))n.textContent='داده پوشیده';window.scrollTo(0,0)`);
 await c.shot('/tmp/clinic-native-aban-desktop.png');await c.send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});assert.ok(await run(`document.documentElement.scrollWidth<=innerWidth+1`));await c.shot('/tmp/clinic-native-aban-mobile.png');assert.equal(hash(),before);assert.deepEqual(c.logs.filter(l=>l.startsWith('EXC')),[]);console.log('PASS masked desktop/mobile, unchanged private snapshot and no JavaScript exceptions.');
}catch(e){console.error(stage+': '+e.name);console.error({overflow:await run('document.documentElement.scrollWidth>innerWidth+1'),exceptions:c.logs.filter(l=>l.startsWith('EXC')).length,exceptionFrames:c.logs.filter(l=>l.startsWith('EXC')).map(l=>l.split('\n').slice(1,4)),sourceChanged:hash()!==before});console.error(await run(`(()=>{const text=document.querySelector('#ccsalmani-status')?.textContent||'';return {view:document.querySelector('.view.active')?.id,date:text.includes('تاریخ'),measure:text.includes('قد')||text.includes('وزن'),long:text.includes('۳۰۰'),service:text.includes('خدمت'),insurance:text.includes('بیمه'),msgLength:text.length};})()`));throw new Error('Native Aban check failed at '+stage);}finally{await c.send('Browser.close');c.close();}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
