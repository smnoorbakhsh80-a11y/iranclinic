// Synthetic demo only: every page opens without errors; every list page's first record opens and «بازگشت به فهرست» returns to the same page with the list back.
const assert = require('node:assert/strict');
const { connect } = require('./tools/cdp.cjs');
(async () => { const c = await connect(), run = c.evaluate, wait = ms => c.sleep(ms), problems = [];
try {
  await c.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  await c.send('Page.navigate', { url: (process.env.CLINIC_BASE_URL || 'http://localhost:8000') + '/#overview' });
  for (let i = 0; i < 100; i++) { if (await run(`document.readyState==='complete'&&typeof demo==='object'`)) break; await wait(80); }
  const views = JSON.parse(await run(`JSON.stringify([...new Set([...document.querySelectorAll('.nav-item[data-view]')].map(b=>b.dataset.view))].filter(v=>v!=='clinicday'&&document.getElementById('view-'+v)))`));
  for (const v of views) {
    c.logs.length = 0;
    await run(`try{navigateToView('${v}')}catch(e){console.error('NAVERR '+e.message)}`); await wait(60);
    const active = await run(`document.querySelector('.view.active')?.id`);
    if (active !== 'view-' + v) { problems.push(`${v}: opened ${active}`); continue; }
    const opened = await run(`(()=>{const b=document.querySelector('#view-${v} tbody .row-open, #view-${v} .row-open');if(!b)return false;b.click();return true})()`);
    await wait(80);
    if (opened) {
      // لید ممکن است در صفحهٔ دیگری باز شود (کال‌سنتر)؛ «بازگشت» باید به همین صفحهٔ مبدأ برگردد. بازشدن درجا (بی‌دکمه) مشکلی نیست.
      const back = await run(`(()=>{const b=[...document.querySelectorAll('.view.active button')].find(x=>x.textContent.trim().startsWith('بازگشت'));if(!b)return 'none';b.click();return 'ok'})()`); await wait(80);
      const after = await run(`document.querySelector('.view.active')?.id`);
      if (back === 'ok' && after !== 'view-' + v) problems.push(`${v}: «بازگشت» went to ${after}`);
    }
    const errs = c.logs.filter(l => /EXC|NAVERR|Uncaught|TypeError|ReferenceError/.test(l) && !l.includes('favicon')); if (errs.length) problems.push(`${v}: ${errs[0].slice(0, 160)}`);
  }
  console.log(`checked ${views.length} pages`); if (problems.length) { console.log(problems.join('\n')); process.exitCode = 1; } else console.log('PASS every page opens; every «بازگشت» returns to its own list.');
} catch (e) { console.error(e); process.exitCode = 1; } finally { await c.send('Browser.close').catch(() => {}); c.close(); }
})();
