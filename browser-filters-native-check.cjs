// Private native snapshot: assert via DOM and count-only output. Never log patient values.
const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto'),{connect}=require('./tools/cdp.cjs');
const file=__dirname+'/../../.local/aban-review.json',hash=()=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
(async()=>{const c=await connect(),run=c.evaluate,before=hash();let stage='load';
 try{
  await c.send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
  await c.send('Page.navigate',{url:`${process.env.CLINIC_ABAN_BASE_URL||process.env.CLINIC_BASE_URL||'http://localhost:8002'}/?aban=1405-08#overview`});
  for(let i=0;i<300;i++){if(await run(`document.body.dataset.abanNative==='ready'`))break;await c.sleep(100);}
  assert.equal(await run(`document.body.dataset.abanNative`),'ready');
  const expected=JSON.parse(fs.readFileSync(file)).summary.overview,fmt=n=>n==null?'—':new Intl.NumberFormat('fa-IR').format(n);
  const counts=await run(`Array.from(document.querySelectorAll('#overview-cards .overview-card strong')).map(n=>n.textContent)`);
  assert.deepEqual(counts.slice(0,6),[expected.done.obesity,expected.done.therapeutic,Object.values(expected.done).reduce((a,b)=>a+b,0),expected.bookedObesity.current,expected.bookedObesity.next,expected.ampouleClinicVisits].map(fmt));
  console.log('PASS overview uses full coordinator sheet totals and no ampoule spreadsheet substitute.');

  stage='queue';const duration=await run(`(()=>{const start=performance.now();navigateToView('surgeryleads');return performance.now()-start;})()`);
  assert.ok(duration<3000,'shared queue interaction exceeded 3 seconds');
  if(!await run(`document.querySelector('#cc-surgery-queue tr[data-lead-id]')!==null`)){
   // A fully handled imported pool is valid. Never manufacture an unprocessed
   // real lead just to make a fixed older dataset's test assumptions hold.
   assert.ok(await run(`!!document.querySelector('#lead-queue-owner')`));assert.equal(hash(),before);assert.deepEqual(c.logs.filter(l=>l.startsWith('EXC')),[]);
   console.log('PASS imported shared pool has no pending lead; owner filter is present and no artificial lead was added.');return;
  }
  await run(`const row=document.querySelector('#cc-surgery-queue tr[data-lead-id]');window.filterTestLead=row.dataset.leadId;window.filterTestOwnerLabel=row.children[7].textContent;const select=document.querySelector('#lead-queue-owner');window.filterTestOwner=Array.from(select.options).find(o=>o.textContent===window.filterTestOwnerLabel||o.value===window.filterTestOwnerLabel).value;select.value=window.filterTestOwner;select.dispatchEvent(new Event('change'))`);
  await c.sleep(80);assert.ok(await run(`Array.from(document.querySelectorAll('#cc-surgery-queue tr[data-lead-id]')).every(r=>r.children[7].textContent===window.filterTestOwnerLabel)`));
  await run(`document.querySelector('#cc-surgery-queue tr[data-lead-id="'+window.filterTestLead+'"] button').click()`);
  stage='queue return';
  assert.ok(await run(`!!document.querySelector('.view.active .cc-back')`));
  await run(`document.querySelector('.view.active .cc-back').click()`);
  assert.equal(await run(`document.querySelector('.view.active').id`),'view-surgeryleads');assert.ok(await run(`document.querySelector('#lead-queue-owner').value===window.filterTestOwner`));
  console.log(`PASS owner filter and return to original shared list; render ${Math.round(duration)}ms.`);

  stage='patientfiles';await run(`navigateToView('patientfiles')`);await c.sleep(300);
  assert.ok(await run(`document.querySelectorAll('#view-patientfiles tbody tr').length>100`),'patient files list must not be empty on real data');
  console.log('PASS patient files list renders on the real snapshot.');
  stage='result';await run(`document.querySelector('#cc-surgery-queue tr[data-lead-id="'+window.filterTestLead+'"] button').click();const row=document.querySelector('.view.active .cc-record');const note=row.querySelector('[data-field="شرح مکالمه"]');note.value='پیگیری آزمایشی';note.dispatchEvent(new Event('input'));const result=row.querySelector('[data-field="نتیجه اولیه"]');result.value='نیازمند پیگیری مجدد';result.dispatchEvent(new Event('change'));const why=row.querySelector('.result-reason textarea');why.value='منتظر تصمیم خانواده';why.dispatchEvent(new Event('input'));for(const field of row.querySelectorAll('[data-field^="تاریخ پیگیری"]')){field.value='';field.dispatchEvent(new Event('input'));}Array.from(row.querySelectorAll('button')).find(b=>b.textContent==='ثبت').click()`);
  assert.ok(await run(`document.querySelector('.view.active [role="status"]').textContent.includes('ثبت')`));
  await run(`document.querySelector('.view.active .cc-back').click()`);
  // پیش‌فرض «بدون نتیجه»: لید نتیجه‌دار از صف تقسیم کنار می‌رود ولی با «همه» دیده می‌شود.
  assert.equal(await run(`document.querySelectorAll('#cc-surgery-queue tr[data-lead-id="'+window.filterTestLead+'"]').length`),0);
  await run(`leadQueueFilters.show='all';renderLeadQueues()`);
  assert.equal(await run(`document.querySelectorAll('#cc-surgery-queue tr[data-lead-id="'+window.filterTestLead+'"]').length`),1);
  await run(`leadQueueFilters.show='new';renderLeadQueues()`);
  await run(`navigateToView('saleswork')`);
  assert.equal(await run(`document.querySelectorAll('#view-saleswork .patient-context').length`),0);
  assert.equal(await run(`document.querySelector('#sales-work-date-filter select').value`),'today');
  assert.equal(await run(`document.querySelectorAll('#demo-sales-work tr[data-lead-id="'+window.filterTestLead+'"]').length`),0);
  await run(`const range=document.querySelector('#sales-work-date-filter select');range.value='all';range.dispatchEvent(new Event('change'))`);
  assert.equal(await run(`document.querySelectorAll('#demo-sales-work tr[data-lead-id="'+window.filterTestLead+'"]').length`),1);
  await run(`document.querySelector('#demo-sales-work tr[data-lead-id="'+window.filterTestLead+'"] button.row-open').click();document.querySelector('.view.active .cc-back').click()`);
  assert.equal(await run(`document.querySelector('.view.active').id`),'view-saleswork');
  console.log('PASS saved result removes shared lead; retained record opens from dated followups and returns there.');

  stage='intake';await run(`navigateToView('instagramleads')`);
  assert.equal(await run(`document.querySelector('#instagram-leads-form').hidden`),false);assert.equal(await run(`document.querySelector('#setayesh-list').hidden`),true);
  stage='resources';await run(`navigateToView('appointments');document.querySelector('#booking-department-filter').value='unknown';document.querySelector('#booking-department-filter').dispatchEvent(new Event('change'))`);
  assert.ok(await run(`!!document.querySelector('#booking-provider-filter') && document.querySelector('#demo-department').required`));
  await run(`document.querySelector('#booking-provider-filter').value='پزشک زیبایی';document.querySelector('#booking-provider-filter').dispatchEvent(new Event('change'))`);
  assert.equal(await run(`document.querySelectorAll('#booking-calendar .filled').length`),0);
  assert.equal(await run(`document.querySelectorAll('#booking-day .slot.booked').length`),0);
  console.log('PASS entry-only intake and combined department/physician booking filters.');

  stage='layout';await run(`navigateToView('saleswork');for(const n of document.querySelectorAll('#demo-sales-work td:first-child button'))n.textContent='بیمار آزمایشی';for(const n of document.querySelectorAll('#demo-sales-work td:nth-child(5) input'))n.value='';window.scrollTo(0,0)`);
  await c.shot('/tmp/clinic-followups-desktop.png');await c.send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  assert.ok(await run(`document.documentElement.scrollWidth<=innerWidth+1`));await c.shot('/tmp/clinic-followups-mobile.png');
  assert.equal(hash(),before);assert.deepEqual(c.logs.filter(l=>l.startsWith('EXC')),[]);
  console.log('PASS masked followup layout at 1440/390px, unchanged snapshot and no script exceptions.');
 }catch(error){console.error('Native filter check failed at '+stage+' ('+error.name+')');const technical=/^(?:TypeError|ReferenceError):[^\n]*/.exec(error.message);if(technical)console.error(technical[0]);process.exitCode=1;}finally{await c.send('Browser.close');c.close();}
})();
