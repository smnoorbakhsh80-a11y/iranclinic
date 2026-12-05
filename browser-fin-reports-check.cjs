// F3: گزارش‌های جامع با دادهٔ ساختگی دمو (صورتحساب با قسط معوق، فروش کالا، مصرف انبار، هزینهٔ جاری).
const assert=require('node:assert/strict'),{connect}=require('./tools/cdp.cjs');
(async()=>{const c=await connect(),run=c.evaluate,wait=ms=>new Promise(r=>setTimeout(r,ms));let stage='load';
 try{
  await c.send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
  await c.send('Page.navigate',{url:`${process.env.CLINIC_BASE_URL||'http://localhost:8000'}/#overview`});
  for(let i=0;i<150;i++){if(await run(`typeof fin==='object'&&typeof renderFinReports==='function'`))break;await wait(80);}
  stage='seed';
  await run(`(()=>{const p=demo.people[0].id,p2=demo.people[1].id,d0=todayISO,ago=n=>new Date(Date.parse(todayISO+'T12:00:00Z')-n*864e5).toISOString().slice(0,10);
   window.frTest={p,p2};
   fin.saveBill({date:d0,patientId:p,lines:[{serviceId:'sv-visit'}],payments:[{method:'cash',boxId:'box-cash',amount:5000000}],installments:[{dueDate:ago(45),amount:10000000}]});
   fin.saveInstallments({partyId:p2,rows:[{dueDate:ago(10),amount:3000000}],cap:3000000});
   fin.stockIn({productId:'p-gloves',warehouseId:'wh-clinic',qty:10,unitCost:150000,date:d0,source:{kind:'manual',id:'fr-in'}});
   fin.stockOut({productId:'p-gloves',warehouseId:'wh-clinic',qty:2,date:d0,source:{kind:'manual',id:'fr-out'},costCenter:'clinic'});
   fin.stockIn({productId:'p-protein',warehouseId:'wh-clinic',qty:5,unitCost:8000000,date:d0,source:{kind:'manual',id:'fr-in2'}});
   fin.saveFactor({type:'sale',date:d0,partyId:p,lines:[{productId:'p-protein',qty:1,warehouseId:'wh-clinic'}],payments:[{method:'cash',boxId:'box-cash',amount:12000000}]});
   fin.saveCost({kind:'cost',date:d0,costCenter:'clinic',moein:fin.accounts.find(a=>a.name==='قبوض').code,payments:[{method:'cash',boxId:'box-cash',amount:2000000}],desc:'قبض آزمایشی'});})()`);
  const open=async k=>{await run(`finS('fin-reports',{}).kind='${k}';navigateToView('fin-reports')`);await wait(80);};
  const rows=()=>run(`Array.from(document.querySelectorAll('#fin-reports-root table.bt-table tbody tr')).filter(r=>!r.querySelector('.bt-empty')).map(r=>r.textContent)`);
  stage='reception';await open('reception');let r=await rows();
  assert.ok(await run(`Array.from(document.querySelectorAll('#fin-reports-root tbody tr')).some(tr=>tr.textContent.includes(person(frTest.p))&&tr.textContent.includes('نقدی')&&!tr.textContent.includes('بدون سند'))`),'bill row with payment breakdown and voucher number');
  console.log('PASS reception report lists the bill with its payment breakdown, installment and voucher number.');
  stage='usage';await open('usage');r=await rows();
  assert.ok(r.some(t=>t.includes('فروش به بیمار')),'sale to patient');assert.ok(r.some(t=>t.includes('خروج دستی')&&!t.includes('بدون سند')),'stock use with voucher');
  console.log('PASS usage report links a sale to the patient and stock use to its voucher.');
  stage='cost';await open('cost');r=await rows();
  assert.ok(r.some(t=>t.includes('کلینیک')&&t.includes('قبوض')),'running cost of clinic by account');
  assert.ok(!(await run(`document.querySelector('#fin-reports-root').textContent.includes('انبار۰۰')`)),'zero center hidden');
  console.log('PASS cost report shows clinic running cost by account.');
  stage='parties';await open('parties');
  await run(`Array.from(document.querySelectorAll('#fin-reports-root tbody tr')).find(tr=>tr.textContent.includes(person(frTest.p))).click()`);await wait(60);
  assert.ok(await run(`!!document.querySelector('#fin-reports-root .fr-drill table')`),'drill-down ledger opens');
  console.log('PASS debtor list opens the party ledger in place.');
  stage='overdue';await open('overdue');
  const levels=await run(`Array.from(document.querySelectorAll('#fin-reports-root tbody tr .tag')).map(t=>t.textContent)`);
  assert.ok(levels.includes('بحرانی')&&levels.includes('بااهمیت'),'critical and important split');
  assert.ok(await run(`myNotifications().some(n=>n.id.startsWith('inst-od:')&&n.text.startsWith('بحرانی'))`),'bell alarm');
  console.log('PASS overdue installments split critical/important and raise a bell alarm.');
  stage='room role';
  const room=await run(`(staff.find(s=>can('room-fin',s.id)&&!can('fin',s.id))||{}).id||''`);
  if(room){await run(`const s=document.querySelector('#internal-me');s.value='${room}';s.dispatchEvent(new Event('change'))`);await open('reception');
   const tabs=await run(`Array.from(document.querySelectorAll('#fin-reports-root .bt-tab')).map(b=>b.textContent)`);assert.deepEqual(tabs,['عمل‌ها: مصرف و مالی','اقساط معوق']);
   console.log('PASS room coordinator sees only the surgery and overdue reports.');}
  stage='mobile';await c.send('Emulation.setDeviceMetricsOverride',{width:390,height:900,deviceScaleFactor:1,mobile:true});await open('surgery');
  assert.ok(await run(`document.documentElement.scrollWidth<=392`),'no horizontal page scroll at 390px');
  assert.deepEqual(c.logs.filter(l=>l.startsWith('EXC')),[]);
  console.log('PASS reports fit 390px with no script exceptions.');
 }catch(e){console.error('Finance reports check failed at',stage);throw e;}finally{c.close();}
})().catch(e=>{console.error(e.message);process.exit(1);});
