// بازبینی ۱۴۰۵/۰۹/۱۷: کارت جزئیات، کاربرگ طرف حساب و صرافی، مسیر پول، تیک چند خدمت، راهنمای پیامک و NPS (دادهٔ ساختگی).
const assert=require('node:assert/strict'),{connect}=require('./tools/cdp.cjs');
(async()=>{const c=await connect(),run=c.evaluate,wait=ms=>new Promise(r=>setTimeout(r,ms));let stage='load';
 try{
  await c.send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
  await c.send('Page.navigate',{url:`${process.env.CLINIC_BASE_URL||'http://localhost:8000'}/#overview`});
  for(let i=0;i<150;i++){if(await run(`typeof patientDetailCard==='function'&&typeof fin==='object'`))break;await wait(80);}
  stage='seed';
  await run(`window.T={p:demo.people[0].id};fin.saveBill({date:todayISO,patientId:T.p,lines:[{serviceId:'sv-visit'}],payments:[{method:'cash',boxId:'box-cash',amount:5000000}],acceptDebt:true});
   const x=fin.exchanges.find(e=>e.id==='ex-bt');fin.exchangeOp({kind:'deposit',exchangeId:x.id,date:todayISO,amount:100000000,bankId:'bank-a'});fin.exchangeOp({kind:'usd',exchangeId:x.id,date:todayISO,amount:50000000,rate:1000000});T.ex=x.id;`);
  stage='card';
  const s=await run(`(()=>{const s=demo.state.surgeries.find(x=>x.status!=='cancelled');if(!s)return null;const i=byId('demo-doctor-day');i.value=s.date;navigateToView('doctor');renderSurgeryCalendar();return s.caseId})()`);
  if(s){await wait(60);await run(`document.querySelector('.surg-day-list tr[data-case-id] td').click()`);await wait(30);
   assert.ok(await run(`!!document.querySelector('.surg-day-list .pd-card-row .pd-card dl')`),'detail card opens');
   await run(`document.querySelector('.surg-day-list tr[data-case-id] td').click()`);assert.ok(await run(`!document.querySelector('.surg-day-list .pd-card-row')`),'second click closes');
   console.log('PASS clicking a patient row opens and closes a detail card.');} else console.log('PASS no surgery in demo; card skipped.');
  stage='party ledger';
  await run(`const s=finS('fin-reports',{});Object.assign(s,{kind:'partyledger',ptype2:'patient',party:T.p,q:'',preset:'all',from:'',to:''});navigateToView('fin-reports')`);await wait(60);
  const n=await run(`document.querySelectorAll('#fin-reports-root table.bt-table tbody tr').length`);assert.ok(n>=3,'opening row plus bill lines: '+n);
  await run(`finS('fin-reports',{}).q='هیچ‌چیزِ ناموجود';rerenderFin()`);await wait(30);assert.equal(await run(`document.querySelectorAll('#fin-reports-root table.bt-table tbody tr').length`),1,'description filter');
  console.log('PASS party ledger with opening balance and description filter.');
  stage='exchange ledger';await run(`Object.assign(finS('fin-reports',{}),{kind:'exledger',q:''});rerenderFin()`);await wait(40);
  const sum=await run(`[...document.querySelectorAll('#fin-reports-root table.bt-table')][0].querySelector('tbody tr').textContent`);
  assert.ok(sum.includes('مهدی باطنی')&&sum.includes('۵۰'),'summary row with bought dollars: '+sum.slice(0,80));
  console.log('PASS exchange ledger follows the exchange sheet summary.');
  stage='money trail';
  assert.ok(await run(`(()=>{const k=demo.state.cases.find(x=>x.personId===T.p)||{id:'x',personId:T.p,service:'surgery',room:{}};const r=buildPatientFinance(k);return r.querySelector('.money-trail').textContent.includes('صندوق')})()`),'trail shows the cash box');
  console.log('PASS money trail shows where each payment went.');
  stage='checks';await run(`navigateToView('reception')`);await wait(60);
  const ok=await run(`(()=>{const s=byId('demo-reception-services');if(!s)return 'no select';const box=s.nextElementSibling;if(!box?.classList.contains('multi-checks'))return 'no checks';const i=box.querySelector('input');if(!i)return 'empty';i.click();return s.hidden&&[...s.options].some(o=>o.selected)})()`);
  assert.equal(ok,true,'reception services as checkboxes: '+ok);console.log('PASS extra services are chosen with checkboxes.');
  stage='sms';await run(`navigateToView('sms')`);await wait(60);assert.ok(await run(`!!document.querySelector('#sms-root .sms-guide li')`));
  assert.ok(await run(`typeof NPS_HELP==='string'&&NPS_HELP.includes('منتقد')`));console.log('PASS SMS guide and NPS explanation.');
  stage='mobile';await c.send('Emulation.setDeviceMetricsOverride',{width:390,height:900,deviceScaleFactor:1,mobile:true});await run(`Object.assign(finS('fin-reports',{}),{kind:'partyledger',q:''});navigateToView('fin-reports')`);await wait(60);
  assert.ok(await run(`document.documentElement.scrollWidth<=392`));assert.deepEqual(c.logs.filter(l=>l.startsWith('EXC')),[]);
  console.log('PASS fits 390px with no script exceptions.');
 }catch(e){console.error('Review fixes check failed at',stage);throw e;}finally{c.close();}
})().catch(e=>{console.error(e.message);process.exit(1);});
