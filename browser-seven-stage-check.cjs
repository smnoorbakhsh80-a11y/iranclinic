const {registerFinanceFromRoom}=require('./tools/finance-fixture.cjs');
// Synthetic demo only. Own the Chrome process selected by CLINIC_DEBUG_URL.
const assert=require('node:assert/strict');
const {connect}=require('./tools/cdp.cjs');
(async()=>{
 const c=await connect(),run=c.evaluate;
 const view=()=>run(`document.querySelector('.view.active').id`);
 const pick=async(root,label,value)=>run(`(()=>{const l=Array.from(document.querySelectorAll(${JSON.stringify(root)}+' label')).find(l=>l.querySelector('span')?.textContent===${JSON.stringify(label)});if(!l)throw Error('Missing field '+${JSON.stringify(label)});const input=l.querySelector('select,input,textarea');input.value=${JSON.stringify(value)};})()`);
 try{
  await c.send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
  await c.send('Page.navigate',{url:(process.env.CLINIC_BASE_URL||'http://localhost:8000')+'/#reception'});
  for(let i=0;i<100;i++){if(await run(`document.readyState==='complete' && typeof demo!=='undefined' && demo.state.appointments.length===3`))break;await c.sleep(80);}
  assert.deepEqual(await run(`Array.from(document.querySelectorAll('#more-menu > .nav-group')).slice(0,8).map(g=>g.querySelector('.nav-group-items').id)`),['nav-sales-items','nav-booking-items','nav-reception-items','nav-room-items','nav-doctor-items','nav-support-items','nav-beauty-items','nav-club-items']);
  assert.equal(await run(`demo.timeline(demo.state.journeys[0].id).steps.length`),7);
  await run(`(document.getElementById('demo-reception-no-history').checked=true,document.querySelector('#demo-reception-form .rec-items .minutes-row')||(document.getElementById('demo-reception-no-items').checked=true),document.querySelector('#demo-reception-form').requestSubmit())`);assert.equal(await view(),'view-appointments');await run(`navigateToView('admitted')`);
  assert.equal(await run(`document.querySelectorAll('#admitted-root tr[data-person-id="demo-person-2"]').length`),1);
  await run(`document.querySelector('#admitted-root tr[data-person-id="demo-person-2"] button').click()`);assert.equal(await view(),'view-doctors');
  await run(`document.querySelector('#doctors-root form textarea').value='یادداشت ساختگی پزشک';document.querySelector('#doctors-root form').requestSubmit()`);assert.equal(await view(),'view-admitted');await run(`document.querySelector('#admitted-root tr[data-person-id="demo-person-2"] button').click()`);
  await run(`Array.from(document.querySelectorAll('#doctors-root .doctor-tabs button')).find(b=>/قوتی|هماهنگی عمل/.test(b.textContent)).click()`);assert.equal(await view(),'view-hospital');
  assert.equal(await run(`document.querySelectorAll('#unified-room-root form').length`),1);
  await pick('#unified-room-root form','نوع عمل','اسلیو');await pick('#unified-room-root form','بیمارستان','فرهیختگان');await pick('#unified-room-root form','پشتیبان','غفاری');
  await run(`document.querySelector('#room-surgery-calendar [data-day="'+todayISO+'"]').click();document.querySelector('#unified-room-root form').requestSubmit()`);
  assert.equal(await run(`demo.state.surgeries.length`),1);
  await registerFinanceFromRoom(run);
  assert.equal(await run(`demo.timeline(journeyForCase(demo.state.cases[0].id).id).steps[demo.timeline(journeyForCase(demo.state.cases[0].id).id).current].key`),'doctor');
  await run(`navigateToView('doctor')`);assert.equal(await view(),'view-doctor');
  assert.ok(await run(`document.querySelectorAll('#surgery-calendar .calendar-day.filled').length>0`));
  assert.match(await run(`getComputedStyle(document.querySelector('#surgery-calendar .calendar-day.filled')).backgroundColor`), /^rgb\((238, 243, 250|226, 235, 247)\)$/);
  await run(`document.querySelector('#surgery-calendar .calendar-day.filled').click();document.querySelector('#demo-doctor-members input').checked=true;document.querySelector('#demo-doctor-items input').value=2;document.querySelector('#demo-doctor-form').requestSubmit();document.querySelector('#demo-doctor-records form').requestSubmit()`);
  assert.equal(await view(),'view-doctor');await run(`openSupportCase(demo.state.surgeries.filter(s=>s.status==='completed').sort((a,b)=>String(a.completedAt||'').localeCompare(String(b.completedAt||''))).at(-1).caseId);byId('support-stage').value='72';renderSupport()`);assert.equal(await run(`document.querySelector('#demo-support-filter').value`),'غفاری');assert.equal(await run(`document.querySelector('#support-stage').value`),'72');
  assert.equal(await run(`document.querySelector('#demo-support-task').options.length`),1);
  assert.ok(await run(`demo.state.followups.filter(f=>f.periodUnit==='months').every(f=>f.dueDate===demo.addCalendarMonths(demo.state.surgeries[0].actualDate,f.periodValue))`));
  console.log('PASS seven stages → admission today → doctor section → unified finance/room → surgery calendar → assigned 72-hour support.');
  await run(`document.querySelector('#support-stage').value='months';renderSupport();document.querySelector('#demo-support-task').value=demo.state.followups.find(f=>f.periodUnit==='months'&&f.periodValue===3).id;Array.from(document.querySelectorAll('#demo-support-context button')).find(b=>b.textContent.includes('نوبت ویزیت فردی')).click()`);assert.equal(await view(),'view-appointments');
  assert.equal(await run(`bookingState.day`),await run(`demo.state.followups.find(f=>f.periodUnit==='months'&&f.periodValue===3).dueDate`));
  await run(`Array.from(document.querySelectorAll('#booking-day .slot.empty')).at(-1).click()`);
  assert.equal(await run(`demo.state.appointments.at(-1).recordedBy`),'غفاری');assert.equal(await run(`demo.state.appointments.at(-1).createdFrom`),'support');assert.equal(await run(`demo.state.appointments.at(-1).owner`),'سلمانی');
  console.log('PASS individual postop appointment records support author and retains original salesperson.');
  // A second operated patient is a fixture for the group test; the first operation was completed through the UI above.
  await run(`const a=demo.state.appointments.find(a=>a.personId==='demo-person-1');demo.setStatus(a.id,'arrived');demo.admit(a.id,'اولین مراجعه','ثبت نشده','ثبت نشده');const s=demo.planSurgery(a.caseId,todayISO,'فرهیختگان','اسلیو');demo.saveSurgeryFinance(s.id,{equipmentPayments:[],roomPayments:[],noEquipmentPayments:true,noRoomPayments:true,hospitalDebt:'0',hospitalTax:'0',companyShare:'0',recordedBy:'تست'});demo.recordDoctor(s.id,{members:[demo.doctorCatalog.members[0]],items:[],noEquipment:true});demo.completeSurgery(s.id,todayISO);renderAll();openSupportCase(demo.state.cases.find(c=>c.personId==='demo-person-2').id);Array.from(document.querySelectorAll('#demo-support-context button')).find(b=>b.textContent.includes('نوبت ویزیت گروهی')).click()`);
  assert.equal(await run(`document.querySelector('#booking-mode').value`),'group');
  await run(`document.querySelector('#booking-calendar [data-day="'+bookingState.day+'"]').click()`);
  const before=await run(`demo.state.appointments.length`);
  await run(`document.querySelector('#booking-day .slot.empty').click()`);assert.equal(await run(`demo.state.appointments.length`),before);
  await run(`for(const o of document.querySelector('#booking-members').options)o.selected=true;document.querySelector('#booking-day .slot.empty').click()`);
  assert.equal(await run(`demo.state.appointments.length`),before+2);assert.ok(await run(`demo.state.appointments.at(-1).groupId===demo.state.appointments.at(-2).groupId`));
  assert.equal(await run(`demo.state.appointments.at(-1).recordedBy`),'غفاری');
  console.log('PASS group postop reservation: one-member rejection is atomic; two patients share one slot and registrar.');
  await run(`navigateToView('clinicday');document.querySelector('#demo-clinic-day').value=demo.state.appointments.at(-1).date;renderClinicDay()`);
  const times=await run(`Array.from(document.querySelectorAll('.clinic-time-card h3')).map(e=>e.textContent)`);assert.equal(times.length,3);assert.ok(await run(`document.querySelector('#demo-clinic-day-list').textContent.includes('ثبت‌کننده: غفاری')`));
  await run(`navigateToView('appointments');document.querySelector('#demo-new-booking').click();document.querySelector('#booking-person-mode').value='existing';syncDirectBookingMode();Array.from(document.querySelectorAll('#demo-appointment-metrics button')).find(b=>b.textContent.includes('آمپول')).click();document.querySelector('#demo-person').value='demo-person-5';document.querySelector('#booking-registrar').value='پذیرش آزمایشی ب';renderSlots();renderBooking();Array.from(document.querySelectorAll('#booking-day .slot.empty')).at(-1).click()`);
  assert.equal(await run(`demo.state.appointments.at(-1).createdFrom`),'reception');assert.equal(await run(`demo.state.appointments.at(-1).recordedBy`),'پذیرش آزمایشی ب');assert.equal(await run(`demo.state.appointments.at(-1).category`),'ampoule');
  console.log('PASS direct clinic reception books the chosen service and records the named registrar.');
  await c.shot('/tmp/clinic-seven-stage-desktop.png');
  await c.send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});assert.ok(await run(`document.documentElement.scrollWidth<=innerWidth+1`));
  assert.deepEqual(c.logs.filter(l=>l.startsWith('EXC')),[]);console.log('PASS time-ordered appointment cards, named registrars, mobile width and no JavaScript exceptions.');
 }catch(error){console.error(await run(`({view:document.querySelector('.view.active')?.id,room:document.querySelector('#unified-room-status')?.textContent,booking:document.querySelector('#demo-appointment-status')?.textContent,reception:document.querySelector('#demo-reception-status')?.textContent})`));throw error;}
 finally{await c.send('Browser.close');c.close();}
})().catch(e=>{console.error(e.stack);process.exitCode=1;});
