// پنل بیمار، نوبت مستقیم (فاز C): ورود، انتخاب خدمت و روز و ساعت، ثبت همان لحظه، لغو تا ۲۴ ساعت پیش.
// پیش‌نیاز: سرور واقعی با دادهٔ ساختگی که tools/seed-patient-booking.py ساخته است (فقط دادهٔ آزمون).
const assert = require('node:assert/strict'), { connect } = require('./tools/cdp.cjs');
(async () => {
  const c = await connect(), run = c.evaluate; let phase = 'load';
  const base = process.env.CLINIC_BASE_URL || 'http://localhost:8042';
  const wait = async (expr, n = 80) => { for (let i = 0; i < n; i++) { if (await run(expr)) return true; await c.sleep(80); } return false; };
  try {
    await c.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 860, deviceScaleFactor: 1, mobile: true });
    await c.send('Page.navigate', { url: base + '/patient' });
    assert.ok(await wait(`!!document.querySelector('#pp-login-form')`));
    phase = 'login';
    await run(`document.querySelector('#pp-phone').value='09120000001';document.querySelector('#pp-nid').value=${JSON.stringify(process.env.PP_NID || '')};document.querySelector('#pp-login-form [type=submit],#pp-login-form button:not([type=button])').click()`);
    assert.ok(await wait(`!document.querySelector('#pp-app').hidden`), 'patient app opens');
    console.log('PASS patient login with synthetic record.');
    phase = 'pick';
    await run(`location.hash='#book'`);
    assert.ok(await wait(`[...document.querySelectorAll('#pp-svc-chips .pp-chip')].length>0`));
    await run(`[...document.querySelectorAll('#pp-svc-chips .pp-chip')].find(b=>b.textContent.includes('زمان خالی دارد')).click()`);
    assert.ok(await wait(`!document.querySelector('#pp-day-step').hidden`));
    assert.ok(await run(`document.querySelector('#pp-noslot').hidden`), 'call box hidden when slots exist');
    await run(`document.querySelector('#pp-day-chips .pp-chip').click()`);
    assert.ok(await wait(`!document.querySelector('#pp-time-step').hidden`));
    const times = await run(`document.querySelectorAll('#pp-time-chips .pp-chip').length`);
    await run(`document.querySelector('#pp-time-chips .pp-chip').click()`);
    assert.ok(await wait(`!document.querySelector('#pp-confirm-step').hidden`));
    assert.equal(await run(`!!document.querySelector('#pp-slot-note, #pp-book')`), false, 'free-text request form removed');
    phase = 'book';
    await run(`document.querySelector('#pp-slot-go').click()`);
    assert.ok(await wait(`document.querySelector('#pp-slot-msg').textContent.includes('ثبت شد')`), 'booking confirmed at once');
    assert.ok(await wait(`document.querySelectorAll('#pp-time-chips .pp-chip').length===${times - 1} || document.querySelector('#pp-time-step').hidden`), 'booked time leaves the list');
    await run(`location.hash='#home'`);
    assert.ok(await wait(`!!document.querySelector('#pp-appts .pp-booking .pp-cancel')`), 'home lists the booking with cancel');
    console.log('PASS direct booking from published slot, slot leaves list, booking shows on home.');
    phase = 'cancel';
    await run(`window.confirm=()=>true;document.querySelector('#pp-appts .pp-booking .pp-cancel').click()`);
    assert.ok(await wait(`location.hash==='#book' && !document.querySelector('#pp-appts .pp-booking')`), 'cancel removes booking and goes to booking page');
    console.log('PASS cancel more than 24h ahead reopens booking page.');
    phase = 'noslot';
    const other = await run(`(()=>{const b=[...document.querySelectorAll('#pp-svc-chips .pp-chip')].find(b=>b.textContent.includes('تماس با پذیرش'));if(!b)return false;b.click();return true})()`);
    if (other) {
      assert.ok(await wait(`!document.querySelector('#pp-noslot').hidden && document.querySelector('#pp-day-step').hidden`));
      assert.equal(await run(`document.querySelector('#pp-call').getAttribute('href')`), 'tel:02100000000');
      console.log('PASS service without slots shows clinic phone, no request form.');
    }
    phase = 'postop';
    await run(`location.hash='#home'`);
    assert.ok(await wait(`!document.querySelector('#pp-postop').hidden`), 'post-op timeline shows');
    assert.equal(await run(`document.querySelector('#pp-postop-day').textContent`), 'روز ۴۰ بعد از عمل');
    assert.deepEqual(await run(`[...document.querySelectorAll('#pp-postop-steps li')].map(li=>li.className)`), ['pp-step-done', 'pp-step-now', 'pp-step-later']);
    assert.ok(await run(`document.querySelector('.pp-step-now .pp-tag').textContent.includes('۱۰ روز تا پایان بازه') && document.querySelector('.pp-step-later .pp-tag').textContent.includes('۴۰ روز تا شروع')`));
    assert.equal(await run(`document.querySelector('#pp-support-call').getAttribute('href')`), 'tel:02100000000', 'support falls back to clinic phone');
    await run(`document.querySelector('.pp-step-now .pp-step-go').click()`);
    assert.ok(await wait(`location.hash==='#book' && !document.querySelector('#pp-day-step').hidden`));
    assert.equal(await run(`document.querySelectorAll('#pp-day-chips .pp-chip').length`), 1, 'only days inside the open window');
    await run(`document.querySelector('#pp-day-chips .pp-chip').click()`); await wait(`!document.querySelector('#pp-time-step').hidden`);
    await run(`document.querySelector('#pp-time-chips .pp-chip').click()`); await wait(`!document.querySelector('#pp-confirm-step').hidden`);
    await run(`document.querySelector('#pp-slot-go').click()`);
    assert.ok(await wait(`document.querySelector('#pp-slot-msg').textContent.includes('ثبت شد')`), 'post-op visit booked inside window');
    console.log('PASS post-op timeline: day count, done/now/later states, countdown, support call, booking only inside the open window.');
    phase = 'care';
    await run(`location.hash='#home'`); await c.sleep(200);
    assert.ok(await run(`!document.querySelector('#pp-ampoule').hidden && document.querySelector('#pp-ampoule-next').textContent.includes('۳ روز دیگر') && document.querySelectorAll('#pp-ampoule-doses li').length===2`), 'ampoule schedule');
    assert.ok(await run(`document.querySelector('#pp-ampoule-plan').textContent.includes('هر ۷ روز')`));
    assert.ok(await run(`!document.querySelector('#pp-beauty').hidden && document.querySelector('#pp-beauty-done').textContent.includes('جوانساز') && document.querySelector('#pp-beauty-offer').hidden`), 'beauty history, no offer before month 9');
    assert.deepEqual(await run(`[...document.querySelectorAll('#pp-survey-links a')].map(a=>a.getAttribute('href').split('/').pop())`), ['test-postop90', 'test-ampoule', 'test-beauty', 'test-general']);
    assert.ok(await run(`[...document.querySelectorAll('#pp-survey-links a')].every(a=>a.target==='_blank'&&a.rel.includes('noopener'))`));
    assert.equal(await run(`/تومان|ریال|قسط|اقساط|مبلغ|بدهی|بدهکار|صورت‌حساب|پرداخت/.test(document.querySelector('#pp-app').textContent)`), false, 'patient sees nothing financial');
    console.log('PASS ampoule schedule, beauty history, stage-based Porsline surveys, nothing financial.');
    phase = 'journey';
    await run(`location.hash='#journey'`);
    assert.ok(await wait(`!document.querySelector('[data-page=journey]').hidden && document.querySelectorAll('#pp-habits .pp-habit').length===5`));
    await run(`document.querySelector('#pp-weight').value='abc';document.querySelector('#pp-weight-form button').click()`);
    assert.ok(await wait(`document.querySelector('#pp-weight-msg').classList.contains('pp-bad')`), 'bad weight rejected');
    await run(`document.querySelector('#pp-weight').value='۹۸٫۵';document.querySelector('#pp-weight-form button').click()`);
    assert.ok(await wait(`document.querySelector('#pp-weight-sum').textContent.includes('۹۸٫۵')`), 'weight saved and summarised');
    for (let i = 0; i < 3; i++) { await run(`document.querySelectorAll('#pp-habits .pp-habit')[${i}].click()`); assert.ok(await wait(`document.querySelectorAll('#pp-habits .pp-habit[aria-pressed=true]').length===${i + 1}`)); }
    assert.equal(await run(`document.querySelector('#pp-streak').textContent`), '۱ روز پیاپی');
    assert.deepEqual(await run(`[...document.querySelectorAll('#pp-badges .pp-badge-on')].map(x=>x.textContent)`), ['اولین ثبت']);
    assert.equal(await run(`document.querySelector('#pp-diet').hidden`), false);
    assert.ok(await run(`document.querySelector('.pp-diet-now').textContent.includes('مرحلهٔ نرم')`), 'day 40 is the soft stage');
    assert.equal(await run(`document.querySelector('#pp-urgent').getAttribute('href')`), 'tel:02100000000');
    await run(`document.querySelector('#pp-msg-topic').value='food';document.querySelector('#pp-msg-text').value='سؤال آزمون دربارهٔ رژیم';document.querySelector('#pp-msg-form button').click()`);
    assert.ok(await wait(`document.querySelector('#pp-msg-msg').textContent.includes('رسید')`));
    await run(`location.hash='#home'`);
    assert.ok(await wait(`document.querySelector('#pp-reqs').textContent.includes('پیام · تغذیه') && document.querySelector('#pp-reqs').textContent.includes('در انتظار پاسخ')`));
    console.log('PASS my journey: weight log, habit checklist, streak, badge, diet stage, urgent call, message to support.');
    await run(`location.hash='#journey'`); await c.sleep(200);
    assert.equal(await run(`document.documentElement.scrollWidth<=innerWidth`), true, 'no horizontal scroll at 390 (journey)');
    await run(`location.hash='#home'`); await c.sleep(200);
    assert.equal(await run(`document.documentElement.scrollWidth<=innerWidth`), true, 'no horizontal scroll at 390');
    console.log('PASS no horizontal scroll at 390px.');
  } catch (e) { console.error('Patient booking phase:', phase); console.error(e); process.exitCode = 1; }
  finally { await c.close?.(); }
})();
