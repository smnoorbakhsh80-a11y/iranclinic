// Synthetic demo only: monthly targets page (Duet item 2) — manager sets, validates, approves; overview reads the same target; a call-center user only sees its own metrics, read-only.
const assert = require('node:assert/strict');
const { connect } = require('./tools/cdp.cjs');
(async () => { const c = await connect(), run = c.evaluate, wait = ms => c.sleep(ms);
try {
  await c.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  await c.send('Page.navigate', { url: (process.env.CLINIC_BASE_URL || 'http://localhost:8000') + '/#overview' });
  for (let i = 0; i < 100; i++) { if (await run(`document.readyState==='complete'&&typeof demo==='object'`)) break; await wait(80); }
  await run(`navigateToView('targets')`); await wait(80);
  assert.equal(await run(`document.querySelector('.view.active').id`), 'view-targets');
  await run(`document.querySelector('#p-nav [data-hub="reports"]').click()`);
  assert.ok(await run(`!!document.querySelector('#p-nav [href="#targets"][aria-current="page"]')`));
  await run(`document.querySelector('#p-nav button[aria-label="بازگشت به بخش‌ها"]').click()`);
  const row = name => `[...document.querySelectorAll('.tg-table tbody tr')].find(r=>r.children[1]?.textContent===${JSON.stringify(name)})`;
  assert.equal(await run(`${row('جمع عمل')}.querySelector('.tag').textContent`), 'ثبت نشده');
  // ثبت با عدد نامعتبر رد می‌شود و خطا کنار فرم می‌آید
  await run(`[...${row('جمع عمل')}.querySelectorAll('button')].find(b=>b.textContent==='ثبت هدف').click()`); await wait(60);
  await run(`const f=document.querySelector('.tg-form');f.querySelector('input').value='۴٫۵';f.requestSubmit()`); await wait(60);
  assert.ok(await run(`document.querySelector('.tg-form .exit-error').textContent.includes('صحیح')`));
  await run(`const f=document.querySelector('.tg-form');f.querySelector('input').value='۴۰';f.requestSubmit()`); await wait(80);
  assert.equal(await run(`${row('جمع عمل')}.querySelector('.tag').textContent`), 'پیشنهادی');
  await run(`[...${row('جمع عمل')}.querySelectorAll('button')].find(b=>b.textContent==='تأیید').click()`); await wait(80);
  assert.equal(await run(`${row('جمع عمل')}.querySelector('.tag').textContent`), 'تأییدشده');
  assert.ok(await run(`document.querySelector('.tg-history').textContent.includes('ثبت ۴۰')`));
  // نمای کلی همان هدف را می‌خواند؛ دکمهٔ «هدف» به همین صفحه می‌رود
  await run(`navigateToView('overview')`); await wait(150);
  assert.ok(await run(`document.querySelector('.ov-surgery .ov-goal').textContent.includes('از هدف')&&!!document.querySelector('.ov-surgery .ov-pace')`));
  await run(`document.querySelector('.ov-surgery .ov-edit').click()`); await wait(60);
  assert.equal(await run(`document.querySelector('.view.active').id`), 'view-targets');
  console.log('PASS manager sets, validates and approves a target; history kept; overview card reads it with pace.');
  // کارشناس کال‌سنتر: فقط شاخص‌های کال‌سنتر، بدون ویرایش
  await run(`const s=document.getElementById('internal-me');const cc=[...s.options].find(o=>staff.find(x=>x.id===o.value)?.unit==='callcenter');s.value=cc.value;s.dispatchEvent(new Event('change'));navigateToView('targets')`); await wait(120);
  assert.equal(await run(`new Set([...document.querySelectorAll('.tg-table tbody tr')].map(r=>r.children[0].textContent)).size`), 1);
  assert.equal(await run(`[...document.querySelectorAll('.tg-table tbody tr')][0].children[0].textContent`), 'کال‌سنتر');
  assert.equal(await run(`document.querySelectorAll('.tg-table button, .tg-head .p-btn').length`), 0);
  console.log('PASS call-center user sees only call-center targets, read-only.');
} catch (e) { console.error(e); process.exitCode = 1; } finally { await c.send('Browser.close').catch(() => {}); c.close(); }
})();
