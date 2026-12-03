// Private local source check. Only aggregate counts and pass/fail leave the browser.
const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto'),{connect}=require('./tools/cdp.cjs');
const path=__dirname+'/../../.local/aban-review.json',hash=()=>crypto.createHash('sha256').update(fs.readFileSync(path)).digest('hex');
(async()=>{const before=hash(),c=await connect(),run=c.evaluate;let stage='load';try{
 const base=process.env.CLINIC_ABAN_BASE_URL||process.env.CLINIC_BASE_URL||'http://localhost:8003';
 await c.send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
 await c.send('Page.navigate',{url:base+'/?aban=1405-08#supportvisits'});
 for(let i=0;i<150;i++){if(await run(`document.body.dataset.abanNative==='ready'`))break;await c.sleep(100);}
 assert.equal(await run(`document.body.dataset.abanNative`),'ready');
 // پنل خام CRM/میزیتو به درخواست مدیر حذف شد؛ کارت‌های پشتیبانی فقط در بورد ویزیت (قالب اصلی) می‌نشینند.
 await run(`navigateToView('supportvisits')`);await c.sleep(300);
 assert.equal(await run(`document.querySelectorAll('.aban-source-work').length`),0);
 assert.ok(await run(`demo.state.supportBoardRecords.length>0`));
 console.log('PASS CSV loading; Mizito cards live in the native visit board, no raw source panel.');
 stage='billing';await run(`navigateToView('billing')`);
 assert.equal(await run(`document.querySelectorAll('#billing-root tbody tr[data-person-id]').length`),411);
 await run(`document.querySelector('#billing-root tbody tr[data-person-id] .row-open').click()`);
 assert.ok(await run(`document.querySelector('#billing-root form').textContent.includes('جمع')`));
 console.log('PASS all 411 admissions have native cashier bills and open through the existing form.');
 stage='views';for(const view of ['appointments','clinicday','admitted','doctors','hospital','doctor','supportvisits','fin-receipts','fin-costs','fin-vouchers','inv-factors','sms','club']){
  await run(`navigateToView('${view}')`);assert.equal(await run(`document.querySelector('.view.active').id`),'view-'+view);
 }
 console.log('PASS operational and source financial/message sections open with the imported data.');
 stage='screenshots';const dir=__dirname+'/../../.local/csv-test';fs.mkdirSync(dir,{recursive:true,mode:0o700});
 for(const width of [1440,390]){
  await c.send('Emulation.setDeviceMetricsOverride',{width,height:1000,deviceScaleFactor:1,mobile:width<500});
  await run(`navigateToView('supportvisits');document.querySelectorAll('.view.active .row-open,.view.active .visit-card p,.view.active .aban-source-work summary strong').forEach(n=>n.textContent='مورد آزمایشی')`);await c.sleep(150);
  assert.equal(await run(`document.documentElement.scrollWidth>innerWidth+1`),false);
  const file=dir+'/support-'+width+'.png';await c.shot(file,{x:0,y:0,width,height:1600});fs.chmodSync(file,0o600);
 }
 assert.equal(hash(),before);assert.equal(c.logs.filter(s=>s.startsWith('EXC')).length,0);
 console.log('PASS masked desktop/mobile screenshots, no overflow or runtime exception, source snapshot unchanged.');
}catch(e){console.error('CSV import check failed at '+stage+' ('+e.name+')');process.exitCode=1;}finally{c.close();}})();
