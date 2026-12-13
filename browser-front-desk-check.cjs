// درخواست ۱۴۰۵/۰۹/۱۴: شماره در نوبت‌دهی و لید دایرکت، قفل روش آشنایی، شمارهٔ دوم، صندوق پذیرش، گزارش هفته، برچسب انبار.
const assert=require('node:assert/strict'),{connect}=require('./tools/cdp.cjs');
(async()=>{const c=await connect(),run=c.evaluate,wait=ms=>new Promise(r=>setTimeout(r,ms));let stage='load';
 try{
  await c.send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
  await c.send('Page.navigate',{url:`${process.env.CLINIC_BASE_URL||'http://localhost:8000'}/#appointments`});
  for(let i=0;i<150;i++){if(await run(`typeof fdFind==='function'&&!!document.querySelector('.fd-phone input')`))break;await wait(80);}
  stage='booking';
  await run(`demo.people[2].phone='09121234567';const i=document.querySelector('#view-appointments .fd-phone input');i.value='۰۹۱۲۱۲۳۴۵۶۷';i.dispatchEvent(new Event('input'))`);
  assert.equal(await run(`byId('booking-person-mode').value+'|'+(byId('demo-person').value===demo.people[2].id)`),'existing|true');
  assert.ok(await run(`document.querySelector('#view-appointments .fd-phone-hint').textContent.includes('پرونده دارد')`));
  await run(`const i=document.querySelector('#view-appointments .fd-phone input');i.value='09359998877';i.dispatchEvent(new Event('input'))`);
  assert.equal(await run(`byId('booking-person-mode').value+'|'+byId('direct-patient-phone').value`),'new|09359998877');
  console.log('PASS booking phone: known number selects the file; unknown opens a new patient with that number.');
  stage='instagram';await run(`navigateToView('instagramleads');byId('setayesh-new')?.click()`);await wait(80);
  const n0=await run(`demo.people.length`);
  await run(`const f=byId('instagram-leads-form');const i=f.querySelector('.fd-phone input');i.value='09351112233';i.dispatchEvent(new Event('input'));f.querySelectorAll('.bt-field input')[1].value='لید آزمایشی دایرکت';byId('demo-sheet-instagram-transfer').click()`);await wait(80);
  assert.equal(await run(`demo.people.length`),n0+1,'new person from phone and name');assert.ok(await run(`demo.state.leads.some(l=>demo.people.find(p=>p.id===l.personId)?.phone==='09351112233')`),'lead for the new number');
  console.log('PASS Instagram lead takes phone and name; unknown number creates the patient.');
  stage='lock';assert.equal(await run(`ccSourceLock({source:'دایرکت اینستا',sheetData:{}})`),'دایرکت اینستا');assert.equal(await run(`ccSourceLock({source:'تماس مستقیم'})`),'');
  console.log('PASS acquaintance method from site/Instagram is locked.');
  stage='reception';await run(`navigateToView('reception')`);await wait(80);
  await run(`demo.receptionCatalog.services[byId('demo-reception-department').value]=[{code:'1',name:'خدمت آزمایشی',price:15000000}];syncReceptionServices('خدمت آزمایشی');const s=byId('demo-reception-service');s.value='خدمت آزمایشی';s.dispatchEvent(new Event('change',{bubbles:true}))`);await wait(40);
  assert.equal(await run(`parseRial(byId('demo-reception-inv-amount').value)`),'15000000','service price fills the amount');
  await run(`byId('demo-reception-inv-card2card').value='۲٬۰۰۰٬۰۰۰'`);assert.ok(await run(`(()=>{try{demo.computeInvoice(collectInvoice());return false}catch(e){return /حساب مقصد/.test(e.message)}})()`),'card-to-card needs an account');
  await run(`const a=byId('demo-reception-inv-card2card-account');a.selectedIndex=1`);assert.equal(await run(`demo.computeInvoice(collectInvoice()).paid`),2000000);
  await run(`document.querySelector('#demo-reception-form .rec-steps li:nth-child(3) button')?.click()`);
  assert.ok(await run(`!!byId('demo-reception-inv-counterparty').offsetParent&&!!byId('demo-reception-mobile2')`),'counterparty visible; second phone field');
  console.log('PASS reception: price fills the bill, card-to-card with account, counterparty visible, second phone field.');
  stage='file phone2';await run(`selectedCaseId=demo.state.cases[0].id;navigateToView('patientfiles');renderCases()`);await wait(60);
  await run(`const r=document.querySelector('#view-patientfiles .fd-phone2');r.querySelector('input').value='09187776655';Array.from(r.querySelectorAll('button')).find(b=>b.textContent==='ثبت').click()`);
  assert.equal(await run(`demo.people.find(p=>p.id===demo.state.cases[0].personId).phone2`),'09187776655');
  console.log('PASS second phone is editable in the patient file.');
  stage='week';await run(`navigateToView('unitreports')`);await wait(60);await run(`Array.from(document.querySelectorAll('#unitreports-root button')).find(b=>b.textContent==='جمع‌بندی هفته').click()`);await wait(40);
  assert.ok(await run(`document.querySelectorAll('#unitreports-root .week-summary').length>0`));
  console.log('PASS weekly summary of daily unit reports.');
  assert.ok(await run(`letterLabels.includes('انبار')`));console.log('PASS letter label «انبار».');
  assert.deepEqual(c.logs.filter(l=>l.startsWith('EXC')),[]);
 }catch(e){console.error('Front desk check failed at',stage);throw e;}finally{c.close();}
})().catch(e=>{console.error(e.message);process.exit(1);});
