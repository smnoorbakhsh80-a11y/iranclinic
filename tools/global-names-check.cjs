// Which names from a JSON list ([kind,name]) already exist on window (would clash as global function declarations).
const { connect } = require('./cdp.cjs');
(async () => { const names = JSON.parse(require('fs').readFileSync(process.argv[2], 'utf8')); const c = await connect();
  await c.send('Page.navigate', { url: 'about:blank' }); await c.sleep(300);
  console.log(JSON.stringify(await c.evaluate(`${JSON.stringify(names)}.filter(([k,n])=>n in window).map(([k,n])=>k+':'+n)`))); c.close(); })();
