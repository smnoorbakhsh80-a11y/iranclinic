// خواسته‌های پشتیبانی ۱۴۰۵/۰۹/۱۷ با دادهٔ ساختگی دمو.
const assert=require('node:assert/strict'),{connect}=require('./tools/cdp.cjs');
(async()=>{const c=await connect(),run=c.evaluate,wait=ms=>new Promise(r=>setTimeout(r,ms));let stage='load';
 try{
  await c.send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
  await c.send('Page.navigate',{url:`${process.env.CLINIC_BASE_URL||'http://localhost:8000'}/#overview`});
  for(let i=0;i<150;i++){if(await run(`typeof stageDocsBox==='function'&&typeof storeApply==='function'`))break;await wait(80);}
  stage='store';
  assert.ok(await run(`['deptReferrals','plannedSessions','postopContacts','financeRequests','discountRequests','caseReports','stageDocPlans'].every(k=>storeApply({c:'demo.state.'+k,id:'t1',d:{id:'t1',members:[],status:'x'}}))&&storeApply({c:'internal.mentions',id:'t1',d:{id:'t1',to:'zz'}})`),'saved records have a collection to land in');
  await run(`for(const k of ['deptReferrals','plannedSessions','postopContacts','financeRequests','discountRequests','caseReports','stageDocPlans'])demo.state[k].length=0;internal.mentions.length=0`);
  console.log('PASS lazily created collections exist before the server data arrives.');
  stage='reports';
  await run(`window.t=demo.state.cases.find(x=>x.service==='surgery')||demo.state.cases[0];selectedCaseId=t.id;patientOverviewTab='support';navigateToView('patientfiles');renderCases()`);await wait(80);
  const mate=await run(`staff.find(s=>s.id!==internal.me).name`);
  for(const text of ['گزارش اول @'+mate,'گزارش دوم']){await run(`(()=>{const box=document.querySelector('#view-patientfiles .sa-box');box.querySelector('textarea').value=${JSON.stringify(text)};Array.from(box.querySelectorAll('button')).find(b=>b.textContent==='ثبت گزارش').click()})()`);await wait(40);}
  assert.equal(await run(`document.querySelectorAll('#view-patientfiles .sa-reports li').length`),2);
  assert.ok(await run(`internal.mentions.some(m=>m.text.includes('گزارش اول'))`),'mention notification');
  console.log('PASS several reports per patient; @mention notifies the colleague.');
  stage='happy';
  const hc=async score=>run(`(()=>{const box=document.querySelectorAll('#view-patientfiles .sa-box')[1],s=box.querySelectorAll('select'),i=box.querySelector('input[inputmode="numeric"]');s[0].value='نارضایتی دارد';i.value='${score}';s[1].value='beauty';Array.from(box.querySelectorAll('button')).find(b=>b.textContent==='ثبت هپی‌کال').click();return box.querySelector('[role="status"]').textContent})()`);
  assert.match(await hc('15'),/۰ تا ۱۰/);const sms=await run(`club.data.sms.length`);
  assert.equal(await hc('۴'),'هپی‌کال ثبت شد.');
  assert.ok(await run(`demo.state.postopContacts.some(x=>x.kind==='happy'&&x.score===4&&x.referral==='beauty')&&club.data.nps.some(x=>x.score===4&&x.via==='happycall')&&club.data.sms.length===${sms}`),'score stored for NPS without sending SMS');
  await run(`(()=>{const box=document.querySelectorAll('#view-patientfiles .sa-box')[1],i=box.querySelector('input[aria-label="نتیجهٔ ارجاع"]');i.value='نوبت گرفت';Array.from(box.querySelectorAll('button')).find(b=>b.textContent==='ثبت نتیجه').click()})()`);
  assert.ok(await run(`demo.state.postopContacts.some(x=>x.referralResult==='نوبت گرفت')`));
  assert.ok(await run(`deskQueues().some(q=>q.title.startsWith('هپی‌کال'))`),'low score queue');
  console.log('PASS happy call: result, 0-10 score into NPS (no SMS), referral and its outcome.');
  stage='docs';
  assert.equal(await run(`document.querySelectorAll('#view-patientfiles .sa-stage').length`),8);
  assert.ok(await run(`document.querySelector('.sa-stage[data-stage="ویزیت سه ماه"] summary').textContent.includes('مانده: آزمایش خون')`));
  await run(`const d=document.querySelector('.sa-stage[data-stage="ویزیت دو هفته"]');d.open=true;const i=d.querySelector('input[value="sono"]');i.click()`);await wait(40);
  assert.ok(await run(`saPlan(t.id,'ویزیت دو هفته').includes('sono')&&document.querySelector('.sa-stage[data-stage="ویزیت دو هفته"] summary').textContent.includes('مانده: سونوگرافی')`));
  await run(`intake.data.docs.push({id:'x',caseId:t.id,personId:t.personId,stage:'ویزیت دو هفته',docType:'sono',status:'approved',fileName:'s.pdf'})`);
  assert.equal(await run(`saMissing(t.id,'ویزیت دو هفته').length`),0);
  console.log('PASS expected documents per stage: default labs, editable list, missing vs received.');
  stage='support record';
  const ok=await run(`(()=>{const x=demo.state.cases.find(k=>demo.state.surgeries.some(s=>s.caseId===k.id));if(!x)return 'none';const rec=svRecord(x);return !!(rec.querySelector('.sa-reports')&&rec.querySelector('.sa-stage')&&rec.querySelector('.sa-happy'))})()`);
  assert.ok(ok===true||ok==='none','support record has the new sections');
  console.log('PASS support record carries reports, stage documents and happy-call fields.');
  stage='mobile';await c.send('Emulation.setDeviceMetricsOverride',{width:390,height:900,deviceScaleFactor:1,mobile:true});await run(`renderCases()`);await wait(60);
  assert.ok(await run(`document.documentElement.scrollWidth<=392`),'no horizontal scroll');
  assert.deepEqual(c.logs.filter(l=>l.startsWith('EXC')),[]);
  console.log('PASS fits 390px with no script exceptions.');
 }catch(e){console.error('Support asks check failed at',stage);throw e;}finally{c.close();}
})().catch(e=>{console.error(e.message);process.exit(1);});
