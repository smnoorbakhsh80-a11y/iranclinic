// Local demo only: headless Chrome and `server.py --demo`. Synthetic data; amounts in Rial.
// اصلاحات حسابداری ۱۴۰۵/۰۹/۲۴: اصلاح و ابطال، پیام صدور سند، فهرست اسناد بر پایهٔ شماره، تاریخ عملیات چک، درخت حساب‌ها، کاردکس و گزارش انبار.
const assert = require('node:assert/strict');
(async () => {
  const pages = await (await fetch(`${process.env.CLINIC_DEBUG_URL || 'http://127.0.0.1:9226'}/json/list`)).json();
  const ws = new WebSocket(pages.find(p => p.type === 'page').webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let id = 0; const pending = new Map();
  ws.onmessage = e => { const m = JSON.parse(e.data); const p = pending.get(m.id); if (p) { pending.delete(m.id); m.error ? p.reject(new Error(m.error.message)) : p.resolve(m.result); } };
  const send = (method, params = {}) => new Promise((resolve, reject) => { const n = ++id; pending.set(n, { resolve, reject }); ws.send(JSON.stringify({ id: n, method, params })); });
  const run = async expr => { const r = await send('Runtime.evaluate', { expression: `(async()=>eval(${JSON.stringify(expr)}))()`, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const go = v => run(`navigateToView('${v}')`).then(() => wait(80));
  const ok = (cond, name) => { assert.ok(cond, name); console.log('PASS', name); };
  let stage = 'load'; const tag = `آزمون اصلاح ${Date.now()}`; // برچسب یکتا: دادهٔ مالی سرور آزمایشی بین اجراها می‌ماند
  try {
    await send('Page.enable'); await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: (process.env.CLINIC_BASE_URL || 'http://localhost:8000') + '/#overview' });
    for (let i = 0; i < 100; i++) { if (await run(`typeof fin==='object' && typeof rerenderFin==='function' && typeof voucherList==='function'`)) break; await wait(80); }
    await run(`window.__errs=[];addEventListener('error',e=>__errs.push(e.message));const s=document.querySelector('#internal-me');if(s){s.value='finance';s.dispatchEvent(new Event('change'))}`);

    stage = 'edit receipt';
    const pid = await run(`demo.people[1].id`);
    await run(`finUser();window.__r=fin.saveReceipt({direction:'in',date:todayISO,partyId:'${pid}',payments:[{method:'cheque',amount:5000000,chequeNo:'99001',chequeBank:'ملت',dueDate:addDays(todayISO,20)}],desc:'${tag}'});__r.id`);
    await go('fin-receipts');
    const row = `[...document.querySelectorAll('#fin-receipts-root tbody tr')].find(tr=>tr.textContent.includes('${tag}'))`;
    ok(await run(`!!${row}?.querySelector('.rec-actions button')`), 'receipt row has edit and void buttons');
    await run(`[...${row}.querySelectorAll('.rec-actions button')].find(b=>b.textContent==='اصلاح').click()`); await wait(80);
    ok(await run(`document.querySelectorAll('#fin-receipts-root .pay-row').length===1 && [...document.querySelectorAll('#fin-receipts-root .pay-row input')].some(i=>i.value==='99001')`), 'edit form is prefilled with the old cheque row');
    await run(`(()=>{const f=document.querySelector('#fin-receipts-root form');const why=[...f.querySelectorAll('label')].find(l=>l.querySelector('span')?.textContent==='علت اصلاح').querySelector('input');why.value='مبلغ اشتباه';const a=f.querySelector('.pay-row input');a.value='۶٬۰۰۰٬۰۰۰';a.dispatchEvent(new Event('input'));f.requestSubmit()})()`); await wait(120);
    ok(await run(`fin.data.receipts.find(x=>x.id===__r.id).status==='void' && fin.data.receipts.some(x=>x.replaces===__r.id && x.total===6000000)`), 'old receipt voided and replaced');
    ok(await run(`!!document.querySelector('.vc-prompt') && /صادر شد/.test(document.querySelector('.vc-prompt').textContent)`), 'voucher prompt appears after posting');
    await run(`[...document.querySelectorAll('.vc-prompt button')].find(b=>b.textContent==='رویت سند').click()`); await wait(60);
    ok(await run(`!!document.querySelector('#voucher-card-pop') && !document.querySelector('.vc-prompt')`), 'view opens the voucher card');
    await run(`closeVoucherCard()`);

    stage = 'void receipt';
    const row2 = `[...document.querySelectorAll('#fin-receipts-root tbody tr')].find(tr=>tr.textContent.includes('${tag}') && tr.textContent.includes('اصلاحی'))`;
    await run(`[...${row2}.querySelectorAll('.rec-actions button')].find(b=>b.textContent==='ابطال').click()`); await wait(60);
    await run(`(()=>{const d=document.querySelector('.reason-dialog');d.querySelector('input').value='ثبت تکراری';[...d.querySelectorAll('button')].find(b=>b.textContent==='ابطال سند').click()})()`); await wait(100);
    ok(await run(`fin.data.receipts.filter(x=>x.desc==='${tag}').every(x=>x.status==='void') && fin.data.cheques.filter(c=>c.no==='99001').every(c=>c.status==='void')`), 'void from the list voids the receipt and its cheque');
    const vr = await run(`JSON.stringify([...document.querySelectorAll('#fin-receipts-root tbody tr')].filter(tr=>tr.textContent.includes('${tag}')).map(tr=>[tr.className,tr.children[9]?.textContent]))`);
    ok(JSON.parse(vr).length===2 && JSON.parse(vr).every(([c,t])=>c.includes('task-done')&&/^باطل/.test(t)), 'void rows are marked ' + vr);

    stage = 'voucher list';
    await run(`if(!demo.state.surgeries.length)demo.state.surgeries.push({id:'surgery-acc-test',caseId:demo.state.cases[0].id,date:addDays(todayISO,-3),type:'عمل آزمایشی',location:'بیمارستان آزمایشی',status:'planned'})`);
    await run(`fin.post({date:addDays(todayISO,-3),desc:'آزمون عمل',source:{kind:'surgery-revenue',id:demo.state.surgeries[0].id},costCenter:'surgery',lines:[{moein:'010303',tafsili:'party:'+demo.state.cases.find(c=>c.id===demo.state.surgeries[0].caseId).personId,debit:1000},{moein:'070102',credit:1000}]})`);
    const lens = await run(`(()=>{const v=fin.data.vouchers.at(-1),x=vLens().get(v);return {day:x.day===isoDay(v.at),event:x.event===(demo.state.surgeries[0].actualDate||demo.state.surgeries[0].date),desc:/نوبت عمل/.test(x.desc)}})()`);
    ok(lens.day && lens.event && lens.desc, 'surgery voucher: issue day, surgery date apart, description with surgery turn');
    await go('fin-vouchers');
    ok(await run(`[...document.querySelectorAll('#fin-vouchers-root .voucher-list thead th')].map(t=>t.textContent).join('|').startsWith('شمارهٔ سند|عطف|روز صدور|تاریخ عمل')`), 'voucher list columns');
    const nos = await run(`[...document.querySelectorAll('#fin-vouchers-root .voucher-list tbody .row-open')].map(b=>Number(normalizeDigits(b.textContent)))`);
    ok(nos.length > 3 && nos.every((n, i) => i === 0 || nos[i - 1] <= n), 'sorted by voucher number in registration order (manager 1405/09/29)');
    await run(`document.querySelector('#fin-vouchers-root .voucher-list tbody .row-open').click()`); await wait(60);
    ok(await run(`!!document.querySelector('#fin-vouchers-root tr.voucher-lines .vc-final tr.vc-total')`), 'opening a number shows the final voucher table');
    await run(`finState['fin-vouchers'].q=String(fin.data.vouchers.at(-1).fixedNo);rerenderFin()`); await wait(60);
    ok(await run(`document.querySelectorAll('#fin-vouchers-root .voucher-list tbody .row-open').length>=1 && [...document.querySelectorAll('#fin-vouchers-root .voucher-list tbody .row-open')].every(b=>Number(normalizeDigits(b.textContent))===fin.data.vouchers.at(-1).fixedNo)`), 'search by voucher number is exact');
    await run(`finState['fin-vouchers'].q='';rerenderFin()`);
    ok(await run(`getComputedStyle(document.querySelector('#fin-vouchers-root .list-table'),'::after').content.includes('تعداد ردیف')`), 'row count under the table');

    stage = 'dates';
    await run(`finUser();fin.saveReceipt({direction:'in',date:todayISO,partyId:'${pid}',payments:[{method:'cheque',amount:700000,chequeNo:'99002',chequeBank:'ملت',dueDate:addDays(todayISO,9)}],desc:'آزمون تاریخ چک'})`);
    await run(`Object.assign(finS('fin-cheques',{}),{status:'open',dir:'all'})`); await go('fin-cheques');
    const crow = `[...document.querySelectorAll('#fin-cheques-root tbody tr')].find(tr=>tr.textContent.includes('۹۹۰۰۲'))`;
    ok(await run(`!!${crow}.querySelector('input[aria-label="تاریخ"]')`), 'cheque action has a date field');
    await run(`(()=>{const tr=${crow};const d=tr.querySelector('input[aria-label="تاریخ"]');d.value=jalaliText(addDays(todayISO,-2));const to=tr.querySelector('select');to.value='collecting';[...tr.querySelectorAll('button')].find(b=>b.textContent==='ثبت').click()})()`); await wait(80);
    ok(await run(`fin.data.vouchers.at(-1).source.kind==='cheque' && fin.data.vouchers.at(-1).date===addDays(todayISO,-2)`), 'cheque action voucher uses the chosen date');
    await run(`closeVoucherCard();document.querySelector('.vc-prompt')?.remove()`);
    await go('fin-transfers'); await run(`[...document.querySelectorAll('#fin-transfers-root button')].find(b=>b.textContent==='انتقال جدید').click()`); await wait(60);
    await run(`document.querySelector('#fin-transfers-root form input[inputmode="numeric"]').click()`); await wait(60);
    ok(await run(`document.querySelectorAll('.jalali-picker').length===1`), 'one Jalali calendar opens on a finance date field');
    await run(`document.body.dispatchEvent(new MouseEvent('mousedown',{bubbles:true}))`);

    stage = 'tree';
    await run(`Object.assign(finS('fin-review',{}),{tab:'trial',level:'3',flip:new Set(),trialQuery:''})`); await go('fin-review');
    const n1 = await run(`document.querySelectorAll('#fin-review-root .trial-table tbody tr.trial-row').length`);
    await run(`document.querySelector('#fin-review-root .trial-table tr.lvl-1 .tree-toggle').click()`); await wait(40);
    const n2 = await run(`document.querySelectorAll('#fin-review-root .trial-table tbody tr.trial-row').length`);
    ok(n2 < n1, 'collapsing a group hides its accounts');
    ok(await run(`document.querySelector('#fin-review-root .data-message').textContent.includes('تراز است')`), 'trial still balances');

    stage = 'stock';
    await run(`Object.assign(finS('fin-reports',{}),{kind:'stock',warehouse:'',group:'',stockState:''})`); await go('fin-reports');
    ok(await run(`document.querySelectorAll('#fin-reports-root tbody tr.fr-click').length>3`), 'comprehensive stock report lists items');
    await run(`document.querySelector('#fin-reports-root tbody tr.fr-click').click()`); await wait(60);
    ok(await run(`finS('fin-reports').kind==='kardex' && document.querySelectorAll('#fin-reports-root tbody tr').length>=2 && document.querySelector('#fin-reports-root').textContent.includes('موجودی اول بازه')`), 'row opens the kardex');

    stage = 'mobile';
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    for (const v of ['fin-receipts', 'fin-vouchers', 'fin-reports', 'fin-review', 'fin-costs']) { await go(v); await wait(80); ok(await run(`document.documentElement.scrollWidth<=innerWidth+1`), `${v} fits 390px`); }
    ok(await run(`__errs.length===0`), 'no page errors');
  } catch (e) { console.error('failed at', stage); console.error(e); process.exitCode = 1; }
  finally { ws.close(); }
})();
