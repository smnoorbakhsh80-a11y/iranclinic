const assert=require('node:assert/strict'),{connect}=require('./tools/cdp.cjs');
(async()=>{const c=await connect(),run=c.evaluate;let phase='load';try{
 await c.send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});await c.send('Page.navigate',{url:(process.env.CLINIC_BASE_URL||'http://localhost:8000')+'/#appointments'});
 for(let n=0;n<100;n++){if(await run(`!!document.querySelector('#view-appointments >.data-tools')`))break;await c.sleep(80);}
 phase='direct booking';await run(`document.querySelector('#demo-new-booking').click();document.querySelector('#direct-patient-name').value='بیمار تست مسیر جدید';document.querySelector('#direct-patient-phone').value='09120000000';document.querySelector('#direct-patient-national').value='0000000000';document.querySelector('#booking-registrar').value='پذیرش تست';Array.from(document.querySelectorAll('#booking-day .slot.empty')).at(-1).click();window.newPatientTestId=document.querySelector('#demo-person').value`);
 assert.ok(await run(`document.querySelector('#demo-appointment-status').textContent.includes('ثبت شد')`));
 await run(`navigateToView('clinicday')`);assert.equal(await run(`document.querySelectorAll('#demo-clinic-day-list [data-person-id="'+window.newPatientTestId+'"]').length`),1);
 phase='search';for(let n=0;n<60;n++){if(await run(`!!document.querySelector('#view-clinicday .data-field-search')`))break;await c.sleep(50);}await run(`const view=document.querySelector('#view-clinicday'),select=view.querySelector('.data-field-search');select.value='شماره تماس';select.dispatchEvent(new Event('change'));const input=view.querySelector('.data-query');input.value='۰۹۱۲۰۰۰۰۰۰۰';input.dispatchEvent(new Event('input'))`);
 assert.equal(await run(`Array.from(document.querySelectorAll('#demo-clinic-day-list article.clinic-time-card')).filter(n=>!n.hidden).length`),1);
 await run(`Array.from(document.querySelectorAll('#demo-clinic-day-list [data-person-id="'+window.newPatientTestId+'"] button')).find(b=>b.textContent==='حضور').click()`);
 assert.equal(await run(`document.querySelector('.view.active').id`),'view-reception');assert.equal(await run(`document.querySelector('#demo-reception-national').value`),'0000000000');assert.equal(await run(`document.querySelector('#demo-reception-session')`),null);
 await run(`(document.getElementById('demo-reception-no-history').checked=true,document.querySelector('#demo-reception-form .rec-items .minutes-row')||(document.getElementById('demo-reception-no-items').checked=true),document.querySelector('#demo-reception-form').requestSubmit())`);assert.equal(await run(`document.querySelector('.view.active').id`),'view-clinicday');
 phase='doctor';await run(`navigateToView('admitted');document.querySelector('#admitted-root tr[data-person-id="'+window.newPatientTestId+'"] .row-open').click()`);
 assert.equal(await run(`document.querySelectorAll('#doctors-root .clinical-summary').length`),1);assert.equal(await run(`document.querySelectorAll('#doctors-root .bastani-identity').length`),0);
 await run(`document.querySelector('#doctors-root textarea').value='نظر پزشک برای تست نقشه راه';document.querySelector('#doctors-root form').requestSubmit()`);assert.equal(await run(`document.querySelector('.view.active').id`),'view-admitted');
 assert.equal(await run(`document.querySelectorAll('.patient-context,.record-steps').length`),0);
 console.log('PASS direct new-patient booking, phone-field search, identity transfer, no session program and correct reception/physician returns.');
 phase='coordinator';await run(`const row=document.querySelector('#admitted-root tr[data-person-id="'+window.newPatientTestId+'"]');row.querySelector('select').value='room';row.querySelector('.row-open').click();const form=document.querySelector('#unified-room-root form');for(const [label,value]of [['نوع عمل','اسلیو'],['بیمارستان','فرهیختگان'],['پشتیبان','غفاری']])Array.from(form.querySelectorAll('label')).find(l=>l.querySelector('span')?.textContent===label).querySelector('select').value=value;document.querySelector('#room-surgery-calendar .operating-day').click();form.requestSubmit()`);
 assert.ok(await run(`document.querySelector('#room-save-status').textContent.includes('رزرو عمل')`));assert.equal(await run(`document.querySelectorAll('#unified-room-root [data-section]').length`),0);
 await c.shot('/tmp/clinic-new-room-desktop.png');
 phase='finance';
 await run(`Array.from(document.querySelectorAll('#unified-room-root >button')).find(b=>b.textContent.includes('ثبت مالی')).click()`);
 await run(`(()=>{
  const form=document.querySelector('.surgery-finance-form');
  const setFor=prefix=>Array.from(form.querySelectorAll('fieldset')).find(x=>x.querySelector('legend').textContent.startsWith(prefix));
  const fill=(scope,values)=>{for(const [k,v] of Object.entries(values)){const input=scope.querySelector('[data-key="'+k+'"]');input.value=v;input.dispatchEvent(new Event('change'));}};
  const equipment=setFor('پرداخت هزینهٔ تجهیزات');
  fill(equipment,{amount:'1000',account:fin.banks[0].name,note:'توضیح تجهیزات تست',share:'h10c6'});
  const room=setFor('پرداخت هزینهٔ اتاق عمل');
  fill(room,{amount:'2000',settlement:'واریز بانکی',payTo:'طرف حساب',counterparty:fin.party('or-team').name,note:'توضیح هزینه تست'});
  const cheque=setFor('چک‌های دریافتی');
  cheque.querySelector('button').click();
  fill(cheque,{amount:'4000',number:'test-cheque-1',bank:'سامان',dueDate:'۱۴۰۵/۰۹/۰۱'});
  Array.from(form.querySelectorAll('label')).find(l=>l.querySelector('span')?.textContent==='ثبت‌کنندهٔ مالی').querySelector('input').value='ثبت‌کننده آزمایشی';
 })()`);
 assert.equal(await run(`Array.from(document.querySelectorAll('.surgery-finance-form legend')).some(l=>l.textContent==='دریافت‌های بانکی')`),false);
 await c.sleep(100);await c.shot('/tmp/clinic-finance-editor-desktop.png');
 await c.send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});assert.ok(await run(`document.documentElement.scrollWidth<=innerWidth+1`));
 await c.shot('/tmp/clinic-finance-editor-mobile.png');await c.send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
 await run(`document.querySelector('.surgery-finance-form').requestSubmit()`);
 assert.ok(await run(`document.querySelector('#patient-finance-status').textContent.includes('مالی ثبت شد')`));
 const count=await run(`fin.sync();fin.data.vouchers.filter(v=>v.source?.kind==='surgery-finance'&&v.source.id===demo.state.surgeries.find(s=>s.caseId===demo.state.cases.find(c=>c.personId===window.newPatientTestId).id).id).length`);
 assert.equal(count,1);

 await run(`navigateToView('doctor');document.querySelector('#surgery-calendar .filled').click();document.querySelector('#demo-doctor-members input').checked=true;document.querySelector('#demo-doctor-no-items').checked=true;document.querySelector('#demo-doctor-no-items').dispatchEvent(new Event('change'));document.querySelector('#demo-doctor-form').requestSubmit();document.querySelector('#demo-doctor-records form').requestSubmit()`);
 assert.equal(await run(`document.querySelector('.view.active').id`),'view-postop');assert.equal(await run(`document.querySelector('#demo-support-filter').value`),'غفاری');
 console.log('PASS explicit coordinator reservation → separate finance record → operation day → doctor confirmation → assigned support.');
 phase='file';await run(`navigateToView('patientfiles');document.querySelector('#demo-case-list tr[data-person-id="'+window.newPatientTestId+'"] .row-open').click()`);
 await run(`Array.from(document.querySelectorAll('#demo-case-detail .bt-tab')).find(b=>b.textContent.includes('نقشهٔ راه')).click()`);
 assert.ok(await run(`document.querySelector('#demo-case-detail .patient-roadmap').textContent.includes('نظر پزشک برای تست نقشه راه')`));assert.equal(await run(`document.querySelectorAll('#demo-case-detail .postop-milestone').length`),8);assert.equal(await run(`document.querySelectorAll('#demo-case-detail form').length`),0);
 await c.sleep(120);await c.shot('/tmp/clinic-new-patient-file-desktop.png');
 await run(`Array.from(document.querySelectorAll('#demo-case-detail .bt-tab')).find(b=>b.textContent.includes('مالی')).click()`);assert.ok(await run(`document.querySelector('#demo-case-detail .patient-finance-history').textContent.includes('ثبت‌کننده آزمایشی')&&document.querySelector('#demo-case-detail .patient-finance-history').textContent.includes('test-cheque-1')&&document.querySelector('#demo-case-detail .patient-finance-history').textContent.includes('توضیح تجهیزات تست')`));
 console.log('PASS read-only patient roadmap includes medical opinion, operation details, all eight postoperative milestones and a separate complete finance tab.');
 phase='export';await c.sleep(80);await run(`window.xlsxTestBlob=null;window.xlsxTestFilename='';window.originalCreateObjectURL=URL.createObjectURL;URL.createObjectURL=function(blob){window.xlsxTestBlob=blob;return window.originalCreateObjectURL(blob)};HTMLAnchorElement.prototype.click=function(){window.xlsxTestFilename=this.download};document.querySelector('#view-patientfiles .data-export').click()`);
 assert.ok(await run(`window.xlsxTestFilename.endsWith('.xlsx')`));assert.ok(await run(`window.xlsxTestBlob.size>1000`));
 const signature=await run(`(async()=>Array.from(new Uint8Array(await window.xlsxTestBlob.arrayBuffer()).slice(0,4)))()`);assert.deepEqual(signature,[80,75,3,4]);
 await c.send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});for(const v of ['appointments','clinicday','admitted','patientfinance','hospital','doctor','patientfiles']){await run(`navigateToView('${v}')`);await c.sleep(50);assert.ok(await run(`document.documentElement.scrollWidth<=innerWidth+1`),v);}
 await run(`navigateToView('patientfiles')`);await c.shot('/tmp/clinic-new-patient-file-mobile.png');assert.deepEqual(c.logs.filter(l=>l.startsWith('EXC')),[]);
 console.log('PASS real .xlsx download from displayed results, responsive operational pages, and no JavaScript exceptions.');
 }catch(error){console.error('Patient workflow phase: '+phase);console.error(await run(`({booking:document.querySelector('#demo-appointment-status')?.textContent,finance:document.querySelector('.surgery-finance-form [role=status]')?.textContent,doctor:document.querySelector('#demo-doctor-status')?.textContent,exceptions:document.querySelectorAll('.view.active .warning').length})`));throw error;}finally{await c.send('Browser.close');c.close();}
})().catch(e=>{console.error(e.stack);process.exitCode=1;});
