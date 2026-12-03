// Screenshot one portal view. Usage: node tools/shot.cjs <view> [width=1440] [out=/tmp/<view>-<width>.png] [js-before-shot]
// Needs Chrome on :9226 (run-checks.sh --shot starts it). Synthetic demo data only. Prints overflow + console errors.
const { connect } = require('./cdp.cjs');
(async () => {
  const [view = 'overview', width = '1440', out = `/tmp/${view}-${width}.png`, before = ''] = process.argv.slice(2);
  const w = Number(width), c = await connect();
  await c.send('Emulation.setDeviceMetricsOverride', { width: w, height: 1000, deviceScaleFactor: 1, mobile: w < 500 });
  await c.send('Page.navigate', { url: `${process.env.CLINIC_BASE_URL || 'http://localhost:8000'}/#${view}` });
  for (let n = 0; n < 80; n++) { if (await c.evaluate(`document.readyState==='complete' && !!document.querySelector('#view-${view}')`)) break; await c.sleep(80); }
  await c.evaluate(`navigateToView('${view}')`); if (before) await c.evaluate(before); await c.sleep(400);
  const h = await c.evaluate('document.documentElement.scrollHeight');
  // SHOT_VIEWPORT=1: فقط همان صفحهٔ دیده‌شده (منوی ثابت راست‌به‌چپ در عکس تمام‌صفحه جابه‌جا می‌افتد).
  if (process.env.SHOT_VIEWPORT) await c.shot(out); else await c.shot(out, { x: 0, y: 0, width: w, height: Math.min(h, 2400) });
  console.log(JSON.stringify({ out, overflow: await c.evaluate('document.documentElement.scrollWidth>innerWidth+1'), errors: c.logs.filter(l => !l.includes('favicon')) }));
  c.close();
})().catch(e => { console.error(e.message); process.exitCode = 1; });
