// F2: واریزی بیماران عمل‌شده (شیت «ثبت واریزی») در «تمام سوابق مالی» و «تحلیل ماهانهٔ عمل». فقط شمارش چاپ می‌شود؛ هیچ مقدار بیمار نه.
const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto'),{connect}=require('./tools/cdp.cjs');
const file=__dirname+'/../../.local/aban-review.json',hash=()=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
(async()=>{const c=await connect(),run=c.evaluate,before=hash();let stage='load';
 try{
  const rows=JSON.parse(fs.readFileSync(file)).records.filter(r=>r.stage==='surgeryfinance').length;
  if(!rows){console.log('PASS snapshot has no deposit rows yet; nothing to show.');return;}
  await c.send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
  await c.send('Page.navigate',{url:`${process.env.CLINIC_ABAN_BASE_URL||process.env.CLINIC_BASE_URL||'http://localhost:8002'}/?aban=1405-08#overview`});
  for(let i=0;i<300;i++){if(await run(`document.body.dataset.abanNative==='ready'`))break;await c.sleep(100);}
  assert.equal(await run(`document.body.dataset.abanNative`),'ready');
  stage='import';
  const n=await run(`demo.state.surgeryFinance.length`);assert.equal(n,rows,'every deposit row reaches the panel');
  assert.equal(await run(`demo.state.surgeryFinance.filter(f=>f.control==='مغایرت').length`),0,'source totals equal the sum of payments');
  assert.ok(await run(`demo.state.surgeryFinance.every(f=>demo.state.cases.some(c=>c.id===f.caseId))`),'every deposit belongs to a case');
  console.log(`PASS ${n} deposit rows imported; totals reconcile; each linked to a case.`);
  stage='patient finance';
  const tables=await run(`(()=>{const f=demo.state.surgeryFinance[0],c=demo.state.cases.find(c=>c.id===f.caseId),root=buildPatientFinance(c);const h=Array.from(root.querySelectorAll('h3')).filter(x=>x.textContent.startsWith('واریزی‌های عمل'));return h.length?h[0].nextElementSibling.nextElementSibling.querySelectorAll('tbody tr').length:0;})()`);
  assert.equal(tables,await run(`demo.state.surgeryFinance[0].payments.length+1`),'payments plus a total row');
  console.log('PASS patient finance tab lists each deposit with a total row.');
  stage='surgery month';
  const month=await run(`(()=>{const d=demo.state.surgeryFinance.flatMap(f=>f.payments.map(p=>p.date)).filter(Boolean).sort()[0];return sheetDate(d).slice(0,7);})()`);
  await run(`finS('fin-surgerymonth',{}).month=${JSON.stringify(month)};navigateToView('fin-surgerymonth')`);await c.sleep(150);
  const fromSheet=await run(`Array.from(document.querySelectorAll('.view.active table tbody tr')).filter(r=>r.textContent.includes('شیت ثبت واریزی')).length`);
  assert.ok(fromSheet>0,'oldest deposit month shows sheet-sourced rows');
  assert.ok(await run(`!document.querySelector('.view.active').textContent.includes('بدهی بیمارستان')`),'hospital debt column removed');
  console.log(`PASS surgery month view shows ${fromSheet} sheet-sourced rows in the oldest deposit month.`);
  assert.equal(hash(),before);assert.deepEqual(c.logs.filter(l=>l.startsWith('EXC')),[]);
  console.log('PASS snapshot unchanged and no script exceptions.');
 }catch(e){console.error('Surgery deposits check failed at',stage);throw e;}finally{await c.close?.();}
})().catch(e=>{console.error(e);process.exit(1);});
