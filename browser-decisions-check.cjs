// Synthetic demo only: «تصمیم امروز» (Duet item 4) — manager cards count from panel data and a click lists the records behind them; other roles do not see them.
const assert = require('node:assert/strict');
const { connect } = require('./tools/cdp.cjs');
(async () => { const c = await connect(), run = c.evaluate, wait = ms => c.sleep(ms);
try {
  await c.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  await c.send('Page.navigate', { url: (process.env.CLINIC_BASE_URL || 'http://localhost:8000') + '/#overview' });
  for (let i = 0; i < 100; i++) { if (await run(`document.readyState==='complete'&&typeof demo==='object'`)) break; await wait(80); }
  // یک لید ۳ روزه بدون نتیجه، و هدف ماه عقب از آهنگ
  await run(`(()=>{const p=demo.registerPerson({name:'لید آزمایشی تصمیم',phone:'09120000999'});const l=demo.createLead(p.id,demo.sources[1],demo.owners[0],'surgery');l.receivedDate=addDays(todayISO,-3);demo.setTarget(sheetDate(todayISO).slice(0,7),'کال‌سنتر','تعداد لید',{value:5000,status:'تأییدشده'},'مدیر');})()`);
  await run(`navigateToView('targets')`); await wait(40); await run(`navigateToView('overview')`); await wait(200);
  assert.ok(await run(`!!document.getElementById('dec-today')`));
  const n = id => run(`[...document.querySelectorAll('.dec-card')].find(b=>b.querySelector('.dec-t').textContent.includes(${JSON.stringify(id)})).querySelector('.dec-n').textContent`);
  assert.notEqual(await n('بی‌پاسخ'), '۰');
  assert.equal(await n('عقب از هدف'), '۱');
  await run(`[...document.querySelectorAll('.dec-card')].find(b=>b.textContent.includes('بی‌پاسخ')).click()`); await wait(80);
  assert.ok(await run(`document.querySelector('#dec-list').textContent.includes('لید آزمایشی تصمیم')`));
  await run(`[...document.querySelectorAll('#dec-list .row-open')].find(b=>b.textContent==='لید آزمایشی تصمیم').click()`); await wait(120);
  assert.ok(await run(`!!document.querySelector('.view.active .cc-record')`), 'clicking a row opens the lead record');
  console.log('PASS manager decision cards count from panel data and open the records behind them.');
  await run(`const s=document.getElementById('internal-me');const cc=[...s.options].find(o=>staff.find(x=>x.id===o.value)?.unit==='callcenter');s.value=cc.value;s.dispatchEvent(new Event('change'));void renderOverviewV2()`); await wait(200);
  assert.ok(await run(`!document.getElementById('dec-today')`));
  console.log('PASS decision cards are manager-only.');
} catch (e) { console.error(e); process.exitCode = 1; } finally { await c.send('Browser.close').catch(() => {}); c.close(); }
})();
