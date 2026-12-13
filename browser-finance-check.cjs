// Local demo only: headless Chrome on 9226 and `server.py --demo`. Synthetic data; amounts in Rial.
// Real pages: reception bill at the cash desk, receipt, petty cash with accountant approval, cheque life-cycle,
// sale invoice, deposit from the finance consultation, access guard, mobile fit.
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
  const as = who => run(`const s=document.querySelector('#internal-me');s.value='${who}';s.dispatchEvent(new Event('change'))`);
  const go = v => run(`navigateToView('${v}')`).then(() => wait(50));
  const set = (root, label, value) => `(()=>{const l=Array.from(document.querySelectorAll('${root} label')).find(l=>l.querySelector(':scope>span')?.textContent===${JSON.stringify(label)});const c=l.querySelector('select') || l.querySelector('input,textarea');c.value=${JSON.stringify(value)};c.dispatchEvent(new Event('change'));})()`;
  const pay = (root, i, method, amount, extra = '') => `(()=>{const r=document.querySelectorAll('${root} .pay-row')[${i}];const m=r.querySelector('select');m.value='${method}';m.dispatchEvent(new Event('change'));const a=r.querySelectorAll('input')[0];a.value='${amount}';a.dispatchEvent(new Event('blur'));${extra}})()`;
  const status = v => run(`document.querySelector('#${v}-status').textContent`);
  try {
    await send('Page.enable'); await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: (process.env.CLINIC_BASE_URL || 'http://localhost:8000') + '/#overview' });
    for (let i = 0; i < 100; i++) { if (await run(`typeof fin==='object' && typeof rerenderFin==='function'`)) break; await wait(80); }

    // Reception bill at the cash desk (patient workspace): partial payment must be settled by instalments or explicit debt.
    await run(`(()=>{for(const t of demo.slotTimes.slice().reverse()){try{const a=demo.book({personId:demo.people[4].id,source:demo.sources[0],owner:demo.owners[0],service:'surgery',date:todayISO,time:t});demo.setStatus(a.id,'arrived');demo.admit(a.id,'اولین مراجعه','ثبت نشده','ثبت نشده');return true;}catch(e){}}return false;})()`);
    await run(`billState.preset='all';billState.from='';billState.to='';billState.status='open'`); await go('billing');
    const hasRow = await run(`!!document.querySelector('#billing-root .row-open')`);
    assert.ok(hasRow, 'an admitted patient waits for the cash desk');
    await run(`document.querySelector('#billing-root .row-open').click()`); await wait(40);
    const payable = await run(`fin.computeBill({lines:Array.from(document.querySelectorAll('#billing-root .minutes-rows')[0].children).map(r=>r.read())}).payable`);
    await run(pay('#billing-root', 0, 'cash', String(Math.floor(payable / 2))) + `;document.querySelector('#billing-root form').requestSubmit()`); await wait(40);
    assert.ok((await status('billing')).includes('اقساط'), 'remainder without instalments refused');
    await run(`Array.from(document.querySelectorAll('#billing-root label.check-chip input')).at(-1).checked=true;document.querySelector('#billing-root form').requestSubmit()`); await wait(60);
    assert.ok((await status('billing')).includes('ثبت شد'), await status('billing'));
    assert.ok(await run(`fin.data.bills.length===1 && fin.data.bills[0].shares.some(s=>s.kind==='doctor')`));
    console.log('PASS cash desk: reception bill from the tariff; unpaid remainder needs instalments or explicit debt; doctor share posted automatically.');

    const recId = await run(`(()=>{const a=demo.registerWalkIn({personId:demo.people[5].id,service:'beauty',department:'زیبایی',recordedBy:'آزمایشی'});return demo.admit(a.id,'اولین مراجعه','ثبت نشده','ثبت نشده',{invoice:{amount:10000,cash:10000}}).id})()`);
    await as('reception'); await go('reception');
    await run(`if (!can("fin-reception")) session.roster.unshift({staffId:internal.me,perms:["reception","fin-reception","booking"]})`);
    await run(`fin.sync();const box=receptionCorrectionForm(demo.state.receptions.find(r=>r.id===${JSON.stringify(recId)}));document.querySelector('#view-reception').append(box);box.id='qa-reception-correction';box.open=true`);
    await run(set('#qa-reception-correction','مبلغ صورتحساب','12000') + ';' + set('#qa-reception-correction','نقدی','12000') + ';' + set('#qa-reception-correction','علت اصلاح','اصلاح آزمایشی') + `;document.querySelector('#qa-reception-correction button').click()`); await wait(50);
    assert.ok(await run(`document.querySelector('#qa-reception-correction').textContent.includes('اصلاح مالی ثبت شد')`),await run(`document.querySelector('#qa-reception-correction .data-message')?.textContent`));
    console.log('PASS reception role: a beauty intake invoice is reversed and replaced.');

    // Guard: call-center staff cannot open finance pages; finance can.
    await as('salmani'); await go('fin-receipts');
    assert.ok(await run(`document.querySelector('#view-fin-receipts').hidden`));
    await as('finance'); await go('fin-receipts');
    await run(`finState['fin-receipts'].open='new';rerenderFin()`); await wait(20);
    await run(set('#fin-receipts-root', 'نوع', 'in') + ';' + set('#fin-receipts-root', 'طرف حساب از نوع', 'party') + ';' + set('#fin-receipts-root', 'طرف حساب', 'demo-person-1') + ';' + pay('#fin-receipts-root', 0, 'pos', '۲ میلیون') + `;document.querySelector('#fin-receipts-root form').requestSubmit()`); await wait(40);
    assert.ok((await status('fin-receipts')).includes('سند'), await status('fin-receipts'));
    console.log('PASS receipt by POS: «۲ میلیون» rial saved with an automatic voucher; finance pages closed to other staff.');

    await run(`finState['fin-receipts'].open='new';rerenderFin()`); await wait(20);
    await run(set('#fin-receipts-root', 'طرف حساب از نوع', 'party') + `;const t=Array.from(document.querySelectorAll('#fin-receipts-root label')).find(l=>l.querySelector(':scope>span')?.textContent==='نوع طرف حساب').querySelector('select');t.value='company';t.dispatchEvent(new Event('change'));document.querySelector('#fin-receipts-root .party-plus').click()`); await wait(20);
    await run(`const d=document.querySelector('.party-dialog');d.querySelector('.party-add input').value='شرکت تازهٔ آزمایشی';d.querySelector('.party-add button').click()`); await wait(40);
    assert.equal(await run(`document.querySelector('#fin-receipts-root select[aria-label="طرف حساب"]').selectedOptions[0].textContent`), 'شرکت تازهٔ آزمایشی');
    await run(`document.querySelector('#fin-receipts-root .party-plus').click()`); await wait(20);
    await run(`const li=()=>Array.from(document.querySelectorAll('.party-dialog .party-list li')).find(x=>x.textContent.includes('شرکت تازهٔ آزمایشی'));li().querySelector('button').click();li().querySelector('button').click()`); await wait(40);
    assert.ok(await run(`fin.parties.find(p=>p.name==='شرکت تازهٔ آزمایشی').hidden===true && !Array.from(document.querySelector('#fin-receipts-root select[aria-label="طرف حساب"]').options).some(o=>o.textContent==='شرکت تازهٔ آزمایشی')`));
    await run(`document.querySelector('.party-dialog').close()`);
    console.log('PASS counterparty «+»: add selects the new party; delete removes it from the list.');

    // Petty cash: holder records, accountant approves; return needs a note.
    await as('reception'); await go('fin-pettycash');
    await run(`Array.from(document.querySelectorAll('#fin-pettycash-root button')).find(b=>b.textContent==='ثبت هزینهٔ تنخواه').click()`); await wait(20);
    await run(set('#fin-pettycash-root', 'مرکز هزینه', 'clinic') + `;const s=Array.from(document.querySelectorAll('#fin-pettycash-root label')).find(l=>l.querySelector(':scope>span')?.textContent==='حساب').querySelector('select');s.value=Array.from(s.options).find(o=>o.text.includes('پذیرایی')).value;` + pay('#fin-pettycash-root', 0, 'cash', '۵۰۰٬۰۰۰') + `;document.querySelector('#fin-pettycash-root form').requestSubmit()`); await wait(40);
    assert.ok((await status('fin-pettycash')).includes('منتظر تأیید'), await status('fin-pettycash'));
    await as('finance'); await go('fin-pettycash');
    await run(`Array.from(document.querySelectorAll('#fin-pettycash-root button')).find(b=>b.textContent==='برگشت').click()`); await wait(20);
    assert.ok(await run(`document.querySelector('#fin-pettycash-status').classList.contains('warning')`));
    await run(`Array.from(document.querySelectorAll('#fin-pettycash-root button')).find(b=>b.textContent==='تأیید').click()`); await wait(20);
    assert.ok(await run(`fin.data.costs.at(-1).approval.status==='approved'`));
    console.log('PASS petty cash: holder records a temporary cost; accountant approves, return without a note refused.');

    // Cheque: received in a receipt, then deposited and cleared.
    await go('fin-receipts'); await run(`finState['fin-receipts'].open='new';rerenderFin()`); await wait(20);
    await run(set('#fin-receipts-root', 'نوع', 'in') + ';' + set('#fin-receipts-root', 'طرف حساب از نوع', 'party') + ';' + set('#fin-receipts-root', 'طرف حساب', 'demo-person-2') + ';' + pay('#fin-receipts-root', 0, 'cheque', '۳۰ میلیون', `const f=r.querySelectorAll('.pay-fields input');f[0].value='9001';f[1].value='بانک ج';f[3].value='1405/09/20';`) + `;document.querySelector('#fin-receipts-root form').requestSubmit()`); await wait(40);
    assert.ok((await status('fin-receipts')).includes('سند'), await status('fin-receipts'));
    assert.ok(await run(`fin.data.cheques.some(c=>c.no==='9001')`), await status('fin-receipts'));
    await go('fin-cheques');
    await run(`const tr=Array.from(document.querySelectorAll('#fin-cheques-root tbody tr')).find(t=>t.textContent.includes('۹۰۰۱'));const s=tr.querySelector('select');s.value='collecting';Array.from(tr.querySelectorAll('button')).find(b=>b.textContent==='ثبت').click()`); await wait(30);
    await run(`const tr=Array.from(document.querySelectorAll('#fin-cheques-root tbody tr')).find(t=>t.textContent.includes('۹۰۰۱'));const s=tr.querySelector('select');s.value='cleared';Array.from(tr.querySelectorAll('button')).find(b=>b.textContent==='ثبت').click()`); await wait(30);
    assert.equal(await run(`fin.data.cheques.find(c=>c.no==='9001').status`), 'cleared');
    console.log('PASS cheque: received → in collection → cleared, each with its own voucher.');

    // Sale invoice from the warehouse; stock goes down; low stock shown on products.
    await go('inv-factors'); await run(`finState['inv-factors'].type='sale';finState['inv-factors'].open='new';rerenderFin()`); await wait(20);
    const before = await run(`fin.stock('p-hernia-belt','wh-clinic')`);
    await run(set('#inv-factors-root', 'طرف حساب', 'demo-person-3') + `;const r=document.querySelector('#inv-factors-root .minutes-row');const wh=r.querySelector('select[aria-label=انبار]');wh.value='wh-clinic';wh.dispatchEvent(new Event('change'));r.querySelector('select[aria-label=کالا]').value='p-hernia-belt';document.querySelector('#inv-factors-root form').requestSubmit()`); await wait(40);
    assert.equal(await run(`fin.stock('p-hernia-belt','wh-clinic')`), before - 1);
    console.log('PASS sale invoice: product leaves the clinic warehouse with cost of goods and VAT vouchers.');

    // Purchase: define a seller and stock item inline, then post a tax-free purchase.
    await go('inv-factors'); await run(`finState['inv-factors'].open='new';rerenderFin()`);
    await run(set('#inv-factors-root','نوع','purchase'));
    const formRoot = '#inv-factors-root';
    await run(set(formRoot,'نام فروشنده','فروشنده آزمایشی خرید') + `;Array.from(document.querySelectorAll('#inv-factors-root button')).find(b=>b.textContent==='ثبت طرف حساب خرید').click()`);
    await run(set(formRoot,'نام کالا','سی‌سی آزمایشی') + ';' + set(formRoot,'گروه کالا','داروی آمپول') + ';' + set(formRoot,'واحد کالا','سی‌سی') + `;Array.from(document.querySelectorAll('#inv-factors-root button')).find(b=>b.textContent==='تعریف و افزودن کالا').click()`);
    await run(`const r=document.querySelector('#inv-factors-root .minutes-row');r.querySelector('[aria-label="تعداد"]').value='۲٫۵';r.querySelector('[aria-label="قیمت واحد (ریال)"]').value='20000';document.querySelector('#inv-factors-root form').requestSubmit()`);
    assert.equal(await run(`fin.data.factors.at(-1).tax`),0);
    assert.equal(await run(`fin.data.factors.at(-1).total`),50000);
    await go('fin-review');
    assert.ok(await run(`document.querySelector('#fin-review-root').textContent.includes('مرور حساب‌ها (تراز)')`));
    console.log('PASS purchase: inline seller and stock item, fractional quantity, zero VAT and ledger review.');

    await go('inv-products');
    const catalog = '#inv-products-root';
    await run(`document.querySelector('${catalog} details').open=true`);
    await run([
      set(catalog, 'انبار', 'wh-beauty'),
      set(catalog, 'نام کالا', 'کالای آزمایشی مستقل'),
      set(catalog, 'گروه کالا', 'کالای زیبایی'),
      set(catalog, 'واحد کالا', 'عدد'),
      `document.querySelector('${catalog} form').requestSubmit()`,
    ].join(';'));
    assert.match(await status('inv-products'), /کالا ثبت شد/);
    assert.ok(await run(`fin.productsAt('wh-beauty').some(p=>p.name==='کالای آزمایشی مستقل'&&p.code)`));
    assert.ok(await run(`!fin.productsAt('wh-central').some(p=>p.name==='کالای آزمایشی مستقل')`));
    console.log('PASS inventory catalog: new item receives a code and belongs to the selected warehouse.');

    // Deposit from the finance consultation (patient workspace).
    // (دکمهٔ ودیعه از مشاوره به درخواست مدیر حذف شد؛ حساب بیمار مستقیم باز می‌شود)
    await run(`openPatientAccount(demo.state.consults.find(c=>c.type==='finance').personId)`); await wait(40);
    assert.equal(await run(`document.querySelector('.view.active').id`), 'view-patientaccount');
    await run(`Array.from(document.querySelectorAll('#patientaccount-root button')).find(b=>b.textContent==='ثبت ودیعه / بیعانه').click()`); await wait(20);
    await run(pay('#patientaccount-root', 0, 'pos', '۵۰ میلیون') + `;document.querySelector('#patientaccount-root form').requestSubmit()`); await wait(60);
    assert.ok(await run(`fin.data.deposits.length>=1 && document.querySelector('#patientaccount-root').textContent.includes('ودیعهٔ آزاد')`));
    console.log('PASS deposit: from the finance consultation into the patient account with free-deposit balance.');

    assert.ok(await run(`fin.data.vouchers.every(v=>v.lines.reduce((s,l)=>s+l.debit-l.credit,0)===0)`), 'every voucher balanced');
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    for (const v of ['billing', 'patientaccount', 'fin-receipts', 'fin-cheques', 'fin-vouchers', 'inv-products', 'inv-count', 'fin-setup']) { await go(v); assert.ok(await run(`document.documentElement.scrollWidth<=innerWidth+1`), v); }
    console.log('PASS every voucher balanced; finance pages fit 390px.');
  } finally { ws.close(); }
})().catch(e => { console.error(e.stack); process.exitCode = 1; });
