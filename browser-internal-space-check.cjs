// Local demo only: headless Chrome on 9226 and `server.py --demo`. Synthetic staff and patients only.
// Covers: two workspaces with separate menus, chat linked to a patient file, letter sign flow, unit reports, content plan rules.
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
  const active = () => run(`document.querySelector('.view.active').id`);
  const as = who => run(`const s=document.querySelector('#internal-me');s.value='${who}';s.dispatchEvent(new Event('change'))`);
  const set = (root, label, value) => `(()=>{const c=Array.from(document.querySelectorAll('${root} label')).find(l=>l.querySelector(':scope>span')?.textContent===${JSON.stringify(label)}).querySelector('select,input,textarea');c.value=${JSON.stringify(value)};c.dispatchEvent(new Event('change'));})()`;
  const button = (root, text) => `Array.from(document.querySelectorAll('${root} button')).find(b=>b.textContent===${JSON.stringify(text)}).click()`;
  try {
    await send('Page.enable'); await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: (process.env.CLINIC_BASE_URL || 'http://localhost:8000') + '/#overview' });
    for (let i = 0; i < 100; i++) { if (await run(`typeof renderWorkdesk==='function'`)) break; await wait(80); }

    assert.equal(await run(`document.querySelector('.nav-list[data-space=internal]').hidden`), true);
    await run(`document.querySelector('.space-switch [data-space=internal]').click()`); await wait(60);
    assert.equal(await active(), 'view-workdesk');
    assert.equal(await run(`document.querySelector('.nav-list[data-space=patient]').hidden`), true);
    assert.ok(await run(`!document.querySelector('.nav-list[data-space=internal] [data-view=ccsalmani]')`));
    await run(`document.querySelector('.space-switch [data-space=patient]').click()`); await wait(60);
    assert.equal(await active(), 'view-overview');
    console.log('PASS two workspaces: switch on top, each with its own menu, returns to the last page of each.');

    await run(`navigateToView('chat')`); await wait(40);
    await run(`Array.from(document.querySelectorAll('#chat-root .row-open')).find(b=>b.textContent==='کال‌سنتر').click()`); await wait(40);
    const rect = await run(`(()=>{const r=document.querySelector('.chat-thread').getBoundingClientRect();return [r.left,r.right,innerWidth]})()`);
    assert.ok(rect[0] >= 0 && rect[1] <= rect[2], JSON.stringify(rect));
    await run(`const f=document.querySelector('.chat-compose');f.querySelector('textarea').value='پیام آزمایشی';f.requestSubmit()`); await wait(40);
    assert.ok(await run(`document.querySelector('.chat-messages li.mine:last-child').textContent.includes('پیام آزمایشی')`));
    assert.ok(await run(`!!document.querySelector('.chat-members')`), 'members listed');
    await run(`Array.from(document.querySelectorAll('.chat-messages li.mine:last-child button')).find(b=>b.textContent==='سنجاق').click()`); await wait(40);
    assert.ok(await run(`document.querySelector('.chat-pinned')?.textContent.includes('پیام آزمایشی')`), 'pinned');
    console.log('PASS chat: group thread with members, pinned message.');

    await run(`navigateToView('letters')`); await as('ghouti'); await wait(20);
    await run(button('#letters-root', 'نامهٔ جدید')); await wait(20);
    await run(set('#letters-root', 'نوع', 'decision') + ';' + set('#letters-root', 'موضوع', 'نامهٔ آزمایشی') + ';' + set('#letters-root', 'متن', 'متن') + `;document.querySelector('#letters-root .check-grid input[value=manager]').checked=true;document.querySelector('#letters-root form').requestSubmit()`); await wait(40);
    assert.ok(await run(`document.querySelector('#letters-status').textContent.includes('فرستاده شد')`), await run(`document.querySelector('#letters-status').textContent`));
    await as('manager'); await wait(20);
    await run(`Array.from(document.querySelectorAll('#letters-root .row-open')).find(b=>b.textContent==='نامهٔ آزمایشی').click()`); await wait(20);
    await run(button('#letters-root', 'رد')); await wait(20);
    assert.ok(await run(`document.querySelector('#letters-status').classList.contains('warning')`));
    await run(button('#letters-root', 'تأیید')); await wait(20);
    await run(`Array.from(document.querySelectorAll('#letters-root button')).find(b=>b.textContent==='بازگشت به کارتابل').click()`); await wait(20);
    await run(`const s=Array.from(document.querySelectorAll('#letters-root .list-filters label')).find(l=>l.firstChild.textContent==='صندوق').querySelector('select');s.value='decisions';s.dispatchEvent(new Event('change'))`); await wait(20);
    assert.ok(await run(`document.querySelector('#letters-root tbody').textContent.includes('نامهٔ آزمایشی')`));
    console.log('PASS letters: decision request to the manager, rejection needs a note, approval lands in the decision log.');

    await run(`navigateToView('admin')`); await wait(40);
    assert.ok(await run(`!document.querySelector('[data-view=projects]') && document.querySelectorAll('#admin-root tbody tr').length>=3`));
    await run(button('#admin-root', 'کار جدید')); await wait(20);
    await run(set('#admin-root', 'عنوان', 'کار آزمایشی') + ';' + set('#admin-root', 'دسته', 'تعمیرات و نگهداری') + `;document.querySelector('#admin-root form').requestSubmit()`); await wait(30);
    await run(`const a=document.querySelector('#admin-root .checklist-add');a.querySelector('input').value='تماس با تعمیرکار';Array.from(a.querySelectorAll('button')).find(b=>b.textContent==='افزودن').click()`); await wait(20);
    await run(set('#admin-root', 'وضعیت', 'done') + `;document.querySelector('#admin-root form').requestSubmit()`); await wait(20);
    assert.ok(await run(`document.querySelector('#admin-status').textContent.includes('چک‌لیست')`), 'cannot finish with open checklist');
    await run(`document.querySelector('#admin-root .checklist input').click()`); await wait(20);
    assert.ok(await run(`document.querySelector('#admin-root .checklist li.done small').textContent.includes('مدیر')`));
    await run(`navigateToView('benchmark')`); await wait(60);
    assert.ok(await run(`document.querySelector('#competitors-root').textContent.includes('کلینیک نمونه')`));
    console.log('PASS admin replaces projects: new item, checklist with who/when, cannot finish with open items; competitor analysis lives in benchmark.');

    await run(`navigateToView('chat')`); await wait(20);
    await run(`Array.from(document.querySelectorAll('#chat-root .row-open')).find(b=>b.textContent==='کال‌سنتر').click()`); await wait(20);
    await run(button('#chat-root', 'تبدیل به وظیفه')); await wait(40);
    assert.equal(await active(), 'view-admin');
    await run(`document.querySelector('#admin-root form').requestSubmit()`); await wait(40);
    await run(`navigateToView('chat')`); await wait(20);
    assert.ok(await run(`document.querySelector('#chat-root .chat-messages').textContent.includes('در امور اداری ثبت شد')`));
    await run(`const s=document.querySelector('#internal-me');s.value='salmani';s.dispatchEvent(new Event('change'))`); await wait(20);
    await run(`navigateToView('chat')`); await wait(20);
    console.log('PASS chat → task: message becomes an admin item, with a system note in the chat.');

    await run(`navigateToView('chat')`); await as('salmani'); await wait(20);
    await run(`chatState.open=null;renderChat();Array.from(document.querySelectorAll('#chat-root .row-open')).find(b=>b.textContent==='کانال اطلاع‌رسانی عمومی کلینیک').click()`); await wait(20);
    assert.ok(!(await run(`!!document.querySelector('#chat-root .chat-compose')`)));
    console.log('PASS channel: only the manager can post.');

    await run(`navigateToView('unitreports')`); await as('reception'); await wait(20);
    await run(button('#unitreports-root', 'گزارش جدید')); await wait(20);
    await run(`document.querySelector('#unitreports-root form').requestSubmit()`); await wait(20);
    assert.ok(await run(`document.querySelector('#unitreports-status').classList.contains('warning')`));
    await run(set('#unitreports-root', 'کارهای انجام‌شده و نکته‌های مهم امروز', 'پذیرش روز') + `;document.querySelector('#unitreports-root form').requestSubmit()`); await wait(20);
    assert.ok(await run(`Array.from(document.querySelectorAll('#unitreports-root .row-open')).some(b=>b.textContent==='پذیرش')`));
    await as('manager'); await wait(20);
    await run(`Array.from(document.querySelectorAll('#unitreports-root .row-open')).find(b=>b.textContent==='پذیرش').click()`); await wait(20);
    await run(button('#unitreports-root', 'برگشت برای اصلاح')); await wait(20);
    assert.ok(await run(`document.querySelector('#unitreports-status').classList.contains('warning')`));
    console.log('PASS unit reports: description required, listed for the day, return-for-revision needs a comment.');

    await run(`navigateToView('contentplan')`); await as('setayesh'); await wait(20);
    await run(button('#contentplan-root', 'محتوای جدید')); await wait(20);
    await run(set('#contentplan-root', 'عنوان', 'محتوای آزمایشی') + ';' + set('#contentplan-root', 'وضعیت', 'published') + `;document.querySelector('#contentplan-root form').requestSubmit()`); await wait(20);
    assert.ok(await run(`document.querySelector('#contentplan-status').textContent.includes('نشانی انتشار')`));
    console.log('PASS content plan: publishing needs the published link.');

    await as('manager'); await wait(20);
    await run(`document.dispatchEvent(new KeyboardEvent('keydown',{key:'k',metaKey:true}));const i=document.querySelector('dialog.command input');i.value='روز مطب';i.dispatchEvent(new Event('input'));i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter'}))`); await wait(60);
    assert.equal(await active(), 'view-appointments');
    assert.ok(await run(`document.querySelector('#page-crumbs').textContent.includes('ارتباط با بیمار')`));
    assert.equal(await run(`document.querySelector('#nav-booking-items').hidden`), false);
    console.log('PASS navigation: ⌘K jumps to any page, breadcrumb shows the workspace, the active menu group stays open.');

    // Patient work moved out of projects: consultations queue, pre-op checklist after Ghouti, group sessions.
    await run(`navigateToView('consults')`); await wait(40);
    assert.equal(await run(`document.body.dataset.space`), 'patient');
    await run(`Array.from(document.querySelectorAll('#consults-root tbody tr')).find(r=>r.textContent.includes('مشاورهٔ مالی')).querySelector('.row-open').click()`); await wait(20);
    await run(set('#consults-root', 'نتیجه', 'refer') + ';' + set('#consults-root', 'مقصد ارجاع', 'nutrition') + `;document.querySelector('#consults-root form').requestSubmit()`); await wait(20);
    assert.ok(await run(`document.querySelector('#consults-status').classList.contains('warning')`), 'referral needs a note');
    await run(set('#consults-root', 'توضیح', 'ارجاع آزمایشی') + `;document.querySelector('#consults-root form').requestSubmit()`); await wait(30);
    assert.ok(await run(`demo.state.nutritionVisits.filter(v=>v.status==='open').length>=1 && document.querySelector('#consults-status').textContent.includes('ویزیت آنلاین تغذیه')`));
    await run(`Array.from(document.querySelectorAll('#consults-root tbody tr')).find(r=>r.textContent.includes('ویزیت آنلاین با دکتر')).querySelector('.row-open').click()`); await wait(20);
    await run(set('#consults-root', 'نتیجه', 'booking') + `;document.querySelector('#consults-root form').requestSubmit()`); await wait(60);
    assert.equal(await active(), 'view-appointments');
    console.log('PASS consultations: queue in the patient workspace, referral needs a note and opens the next consult, «نوبت مطب» goes to the booking calendar.');
    await run(`navigateToView('preopcheck')`); await wait(40);
    assert.ok(await run(`!!document.querySelector('#preopcheck-root .list-table')`));
    await run(`navigateToView('groupsessions')`); await wait(40);
    assert.ok(await run(`!!document.querySelector('#groupsessions-root .list-table')`));
    console.log('PASS pre-op preparation and nutrition group sessions open as patient-workspace lists.');

    await run(`navigateToView('nutrition')`); await wait(40);
    // دور هشتم: تغذیه مثل لیدها فهرست با صف‌های کپسولی است (به‌جای ستون‌ها)
    assert.ok(await run(`document.querySelectorAll('#nutrition-root .lq-row .lq').length>=5`));
    await run(`document.querySelector('#nutrition-root tbody .row-open').click()`); await wait(20);
    await run(button('#nutrition-root', 'ویزیت انجام شد')); await wait(20);
    assert.ok(await run(`document.querySelector('#nutrition-status').classList.contains('warning')`), 'unpaid / unscheduled visit is refused');
    console.log('PASS nutrition list with queues; an unpaid or unscheduled visit cannot be recorded.');

    await run(`navigateToView('planner')`); await as('manager'); await wait(20);
    await run(`document.querySelector('#planner-root .row-open').click()`); await wait(20);
    assert.ok(await run(`document.querySelectorAll('#planner-root .plan-steps input:disabled').length>=1`), 'later steps locked');
    await run(`document.querySelector('#planner-root .plan-steps li.current input').click()`); await wait(20);
    assert.ok(await run(`document.querySelectorAll('#planner-root .plan-steps li.done').length===2`));
    await run(`const r=document.querySelector('#planner-root fieldset:nth-of-type(2) .checklist-add');r.querySelectorAll('input')[0].value='1405/01/01';r.querySelectorAll('input')[1].value='09:00';Array.from(r.querySelectorAll('button')).find(b=>b.textContent==='افزودن یادآوری').click()`); await wait(20);
    assert.ok(await run(`document.querySelector('#planner-status').textContent.includes('آینده')`));
    console.log('PASS planner: steps unlock in order; reminders must be in the future.');

    await run(`navigateToView('minutes')`); await wait(20);
    await run(`Array.from(document.querySelectorAll('#minutes-root .row-open')).find(b=>b.textContent==='جلسهٔ مالی ماهانه').click()`); await wait(20);
    await run(`Array.from(document.querySelectorAll('#minutes-root button')).find(b=>b.textContent==='+ اقدام').click()`); await wait(10);
    await run(`Array.from(document.querySelectorAll('#minutes-root .minutes-row')).at(-1).querySelector('input').value='بستن تنخواه آبان'`);
    await run(button('#minutes-root', 'نهایی و ابلاغ')); await wait(20);
    assert.ok(await run(`document.querySelector('#minutes-status').classList.contains('warning')`), 'action without owner/deadline refused');
    await run(`const r=Array.from(document.querySelectorAll('#minutes-root .minutes-row')).at(-1);r.querySelector('select').value='finance';r.querySelectorAll('input')[1].value='1405/12/10'`);
    const before = await run(`tasks.length`);
    await run(button('#minutes-root', 'نهایی و ابلاغ')); await wait(30);
    assert.equal(await run(`tasks.length`), before + 1);
    assert.ok(await run(`tasks.at(-1).source.type==='minutes' && internal.letters.at(-1).subject.includes('جلسهٔ مالی ماهانه')`));
    await as('finance'); await wait(20);
    await run(`minutesState.status='mine';renderMinutes();document.querySelector('#minutes-root .row-open').click()`); await wait(20);
    await run(button('#minutes-root', 'تأیید صورتجلسه')); await wait(20);
    assert.ok(await run(`internal.minutes.find(m=>m.title==='جلسهٔ مالی ماهانه').confirmations.finance`));
    console.log('PASS minutes: finalize turns actions into admin items and sends the attendees a letter; attendees confirm.');

    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    for (const v of ['workdesk', 'admin', 'chat', 'letters', 'unitreports', 'contentplan', 'consults', 'nutrition', 'preopcheck', 'groupsessions', 'planner', 'minutes']) { await run(`navigateToView('${v}')`); await wait(60); assert.ok(await run(`document.documentElement.scrollWidth<=innerWidth+1`), v); }
    console.log('PASS 390px: every internal page fits.');
  } finally { ws.close(); }
})().catch(e => { console.error(e.stack); process.exitCode = 1; });
