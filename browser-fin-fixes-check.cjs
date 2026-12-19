// اصلاحات مالی مدیر ۱۴۰۵/۰۹/۲۹ (دادهٔ ساختگی): تفصیلی هزینه، ویرایش طرف حساب، فاکتور خرید بی‌تخفیف، فرم مالی عمل،
// چک‌های عمل در «اسناد در جریان وصول»، کنترل اقلام، ماندن در روز جراحی، کاردکس، تعرفهٔ کادر عمل، تنظیمات، صندوق و اسناد.
const assert = require('node:assert/strict'), { connect } = require('./tools/cdp.cjs');
(async () => { const c = await connect(), run = c.evaluate, wait = ms => new Promise(r => setTimeout(r, ms)); let stage = 'load';
  const pass = t => console.log(`PASS ${t}`);
  try {
    await c.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
    await c.send('Page.navigate', { url: `${process.env.CLINIC_BASE_URL || 'http://localhost:8000'}/#overview` });
    for (let i = 0; i < 150; i++) { if (await run(`typeof fin==='object'&&typeof teamFeeSync==='function'&&!!document.querySelector('.view.active')`)) break; await wait(80); }
    await run(`window.__e=[];addEventListener('error',e=>__e.push(e.message));1`);
    const go = async v => { await run(`navigateToView(${JSON.stringify(v)})`); await wait(350); };
    const openNew = async (view, re) => { await go(view); await run(`[...document.querySelectorAll('#view-${view} button')].find(x=>${re}.test(x.textContent)).click()`); await wait(250); };

    stage = 'setup surgeries';
    // سه عمل ساختگی: یکی برای فرم و چک، یکی برای تعرفهٔ کادر، یکی برای تأیید پزشک.
    const made = await run(`(()=>{const ids=[];for(const k of [1,2,3]){const p=demo.registerPerson({name:'بیمار نمونهٔ مالی '+k,phone:'0912000097'+k});const a=demo.book({personId:p.id,source:demo.sources[0],owner:demo.owners[0],service:'surgery',date:todayISO,time:'1'+(5+k)+':30'});demo.setStatus(a.id,'arrived');demo.admit(a.id,'اولین مراجعه','ثبت نشده','ثبت نشده');ids.push(demo.planSurgery(a.caseId,todayISO,'فرهیختگان','اسلیو').id);}window.__sid=ids;renderAll();return ids.length})()`);
    assert.equal(made, 3);

    stage = '1 cost tafsili'; await openNew('fin-costs', '/جدید/');
    assert.ok(await run(`[...document.querySelectorAll('#view-fin-costs label > span')].some(s=>s.textContent.startsWith('شخص یا طرف حساب'))`)); pass('cost form has a counterparty (tafsili) picker');
    const tf = await run(`(()=>{const id=fin.parties.find(p=>p.type==='company').id;const v=fin.saveCost({kind:'cost',date:todayISO,costCenter:'clinic',moein:fin.selectableExpenses()[0].code,tafsili:'party:'+id,payments:[{method:'cash',boxId:'box-cash',amount:1000000}]});return fin.data.vouchers.find(x=>x.id===v.voucherId).lines[0].tafsili==='party:'+id})()`);
    assert.ok(tf); pass('cost voucher carries the chosen tafsili');

    stage = '1 party edit';
    const ed = await run(`(async()=>{partyDialog(()=>{});await new Promise(r=>setTimeout(r,150));const d=document.querySelector('.party-dialog');[...d.querySelectorAll('button')].find(x=>x.textContent==='ویرایش').click();const li=d.querySelector('.party-list li');li.querySelector('input').value='طرف حساب نمونهٔ اصلاح‌شده';[...li.querySelectorAll('button')].find(x=>x.textContent==='ذخیره').click();const ok=fin.parties.some(p=>p.name==='طرف حساب نمونهٔ اصلاح‌شده');d.close();return ok})()`);
    assert.ok(ed); pass('party dialog edits a counterparty name');

    stage = '2 purchase factor'; await openNew('inv-factors', '/فاکتور جدید/');
    const fx = await run(`(()=>{const v=document.querySelector('#view-inv-factors');return {row:v.querySelector('.minutes-row [aria-label="تخفیف ردیف"]').hidden,inv:[...v.querySelectorAll('label > span')].find(s=>s.textContent.startsWith('تخفیف فاکتور')).closest('.bt-field').hidden}})()`);
    assert.deepEqual(fx, { row: true, inv: true }); pass('purchase invoice rows are product, quantity and unit price only');

    stage = '3-4 surgery finance form';
    const sf = await run(`(async()=>{const s=demo.state.surgeries.find(x=>x.id===__sid[0]);openPatientFinance(s.id);await new Promise(r=>setTimeout(r,400));const f=document.querySelector('.surgery-finance-form');return {lab:f.querySelector('table.finance-editor td').dataset.label,hint:f.querySelectorAll('.mix-hint').length,fits:f.scrollWidth<=f.clientWidth+2}})()`);
    assert.equal(sf.lab, 'مبلغ (ریال)'); assert.equal(sf.hint, 2); assert.ok(sf.fits); pass('surgery finance rows wrap with labels and no horizontal scroll');
    const chq = await run(`(()=>{demo.saveSurgeryFinance(__sid[0],{equipmentPayments:[],noEquipmentPayments:true,roomPayments:[{amount:'30000000',payTo:'حساب',account:fin.receivingAccounts()[0].label,counterparty:'',settlement:'نقدی'},{amount:'70000000',payTo:'حساب',account:'',counterparty:'',settlement:'چک',check:true,checkNumber:'778899',checkBank:'ملت',checkDate:todayISO}],hospitalDebt:'0',hospitalTax:'0',companyShare:'0',recordedBy:'آزمون'});
      fin.sync();const q=fin.data.cheques.find(x=>x.no==='778899');const v=fin.data.vouchers.find(x=>x.source?.kind==='surgery-cheque'&&x.lines.some(l=>l.tafsili==='cheque:'+q?.id));return {status:q?.status,moein:v?.lines[0].moein,amount:v?.lines[0].debit}})()`);
    assert.deepEqual(chq, { status: 'collecting', moein: '010402', amount: 70000000 }); pass('row cheque is registered and posted to cheques in collection (010402)');

    stage = '5 surgery control'; await go('surgerycontrol');
    assert.ok(await run(`!!document.querySelector('.control-fix select')`)); pass('surgery control has a fix panel with patient picker');
    const fill = await run(`(()=>{const s=demo.state.surgeries.find(x=>x.id===__sid[2]);demo.fillDoctorRecord(s.id,{members:[demo.doctorCatalog.members[1]],items:[],noEquipment:true});return !!s.doctorRecord})()`);
    assert.equal(fill, true); pass('missing team and items can be recorded from the control page');

    stage = '8 team fee';
    const fee = await run(`(()=>{const F=fin.data;F.teamRoles.surgeon={id:'surgeon',name:'جراح',amount:50000000,since:new Date(Date.now()-1000).toISOString()};F.teamMembers[demo.doctorCatalog.members[0]]={id:demo.doctorCatalog.members[0],role:'surgeon',partyId:'doc-1'};
      const s=demo.state.surgeries.find(x=>x.id===__sid[1]);demo.recordDoctor(s.id,{members:[demo.doctorCatalog.members[0]],items:[{name:demo.doctorCatalog.items[0],quantity:1}],noEquipment:false});fin.sync();
      const v=F.vouchers.find(v=>v.source?.kind==='team-fee'&&v.source.id.startsWith(s.id));return v?{cr:v.lines[1].tafsili,amt:v.lines[1].credit,dr:v.lines[0].tafsili,item:F.vouchers.some(x=>x.source?.kind==='stock-use'&&x.desc.includes('کادر:'))}:'no voucher'})()`);
    assert.deepEqual(fee, { cr: 'party:doc-1', amt: 50000000, dr: 'party:or-team', item: true }); pass('team member credited at role tariff, items note the team');

    stage = '9 settings'; await go('fin-setup'); await run(`finS('fin-setup',{}).tab='coding';rerenderFin()`); await wait(200);
    const acc = await run(`(()=>{const box=document.querySelector('#view-fin-setup .setup-editor');const name=box.querySelector('input[aria-label="نام حساب تازه"]');name.value='هزینهٔ آزمون تنظیمات';[...box.querySelectorAll('button')].find(b=>b.textContent==='افزودن حساب').click();return fin.accounts.find(a=>a.name==='هزینهٔ آزمون تنظیمات')?.code||''})()`);
    assert.match(acc, /^06\d{4}$/); pass('settings add a new account with an automatic code');
    const tabs = await run(`[...document.querySelectorAll('#view-fin-setup .bt-tab')].map(b=>b.textContent)`);
    assert.ok(tabs.includes('کادر عمل و تعرفه') && tabs.includes('سند دستی')); pass('settings page has team tariff and manual voucher tabs');

    stage = '10 billing'; await go('billing');
    assert.deepEqual(await run(`[...document.querySelectorAll('#billing-root th')].map(t=>t.textContent)`), ['بیمار', 'تاریخ ثبت', 'خدمت', 'صورتحساب', 'مبلغ', 'مانده', 'سند']); pass('cash desk lists by registration date with voucher number');

    stage = '11 vouchers'; await go('fin-vouchers');
    const vs = await run(`(()=>{const n=[...document.querySelectorAll('#view-fin-vouchers .voucher-list tbody tr td:first-child')].map(t=>Number(normalizeDigits(t.textContent).replace(/\\D/g,''))).filter(Boolean);return {asc:n.every((x,i)=>!i||x>=n[i-1]),n:n.length,refresh:!!document.querySelector('.vouchers-refresh')}})()`);
    assert.ok(vs.asc && vs.n > 1 && vs.refresh); pass('vouchers in registration order with a refresh button');

    stage = '7 kardex'; await go('inv-products');
    await run(`[...document.querySelectorAll('#view-inv-products button')].find(x=>x.textContent==='کاردکس').click()`); await wait(400);
    assert.equal(await run(`location.hash+'|'+finS('fin-reports',{}).kind`), '#fin-reports|kardex'); pass('each product opens its kardex');

    stage = '6 doctor stays';
    const doc = await run(`(async()=>{navigateToView('doctor');await new Promise(r=>setTimeout(r,300));const s=demo.state.surgeries.find(x=>x.id===__sid[2]);byId('demo-doctor-day').value=s.date;renderDoctor();await new Promise(r=>setTimeout(r,200));const f=document.querySelector('#demo-doctor-records .demo-record[data-surgery-id="'+s.id+'"] form');if(!f)return 'noform';f.requestSubmit();await new Promise(r=>setTimeout(r,300));return location.hash+'|'+s.status})()`);
    assert.equal(doc, '#doctor|completed'); pass('confirming a surgery keeps the surgery-day page');

    assert.deepEqual(await run(`window.__e`), []); pass('no page errors');
    process.exit(0);
  } catch (e) { console.error(`FAIL at ${stage}: ${String(e.message || e).slice(0, 600)}`); process.exit(1); }
})();
