// Visual regression helper: screenshots a fixed set of views at 1440 and 390 into a folder and prints a hash per image.
// Usage: node tools/visual-snapshot.cjs <outDir>   (Chrome on :9226, portal at CLINIC_BASE_URL)
const { connect } = require('./cdp.cjs');
const crypto = require('node:crypto'), fs = require('node:fs');
const views = [['overview'], ['ccsalmani'], ['ccsalmani', "document.querySelector('#ccsalmani-table .row-open')?.click()"], ['instagramleads'],
  ['reception'], ['patientfiles'], ['patientfiles', "document.querySelector('#demo-case-list .row-open')?.click()"], ['postop'], ['beautyentry'],
  ['integrationmap'], ['appointments'], ['hospital']];
(async () => {
  const dir = process.argv[2]; fs.mkdirSync(dir, { recursive: true }); const c = await connect(); const base = process.env.CLINIC_BASE_URL || 'http://localhost:8000';
  for (const w of [1440, 390]) for (const [i, [view, js]] of views.entries()) {
    await c.send('Emulation.setDeviceMetricsOverride', { width: w, height: 1000, deviceScaleFactor: 1, mobile: w < 500 });
    await c.send('Page.navigate', { url: `${base}/#${view}` });
    for (let n = 0; n < 80; n++) { if (await c.evaluate(`document.readyState==='complete' && !!document.querySelector('#view-${view}')`)) break; await c.sleep(60); }
    await c.evaluate(`navigateToView('${view}')`); if (js) await c.evaluate(js); await c.sleep(350);
    // freeze clock-dependent text so two runs are comparable
    await c.evaluate(`for(const e of document.querySelectorAll('#demo-reception-date, #demo-sales-clock')){if('value' in e && e.tagName==='INPUT')e.value='—';else e.textContent='—';}`);
    const h = Math.min(await c.evaluate('document.documentElement.scrollHeight'), 3000), file = `${dir}/${String(i).padStart(2, '0')}-${view}-${w}.png`;
    await c.shot(file, { x: 0, y: 0, width: w, height: h });
    console.log(crypto.createHash('sha1').update(fs.readFileSync(file)).digest('hex').slice(0, 10), file.split('/').pop());
  }
  c.close();
})();
