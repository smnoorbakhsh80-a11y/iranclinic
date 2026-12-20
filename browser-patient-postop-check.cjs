// پنل کارکنان → پنل بیمار (فاز C): بازهٔ دقیق ویزیت‌های بعد از عمل در نمای همگام‌شده. فقط دادهٔ دمو.
const assert = require('node:assert/strict'), { connect } = require('./tools/cdp.cjs');
(async () => {
  const c = await connect(), run = c.evaluate; let phase = 'load';
  try {
    await c.send('Page.navigate', { url: (process.env.CLINIC_BASE_URL || 'http://localhost:8000') + '/#overview' });
    for (let n = 0; n < 120; n++) { if (await run(`typeof ppWindow==='function' && typeof demo==='object' && demo.state && demo.people?.length>0`)) break; await c.sleep(80); }
    phase = 'window';
    // ۱۴۰۵/۱۰/۰۵ = 2025-12-26 (نیمهٔ اول دی) و ۱۴۰۵/۱۰/۲۰ = 2026-01-10 (نیمهٔ دوم، دی ۳۰ روز)
    const w = await run(`[ppWindow(parseSheetDate('1405/10/05')), ppWindow(parseSheetDate('1405/10/20')), ppWindow(parseSheetDate('1405/12/29'))].map(x=>x.map(sheetDate).map(normalizeDigits))`);
    assert.deepEqual(w[0], ['1405/10/01', '1405/10/14']);
    assert.deepEqual(w[1], ['1405/10/15', '1405/10/30']);
    assert.equal(w[2][0], '1405/12/15'); assert.ok(['1405/12/29', '1405/12/30'].includes(w[2][1]), 'Esfand ends on its real last day');
    console.log('PASS visit window is the exact first or second half of the Jalali month.');
    phase = 'directory';
    const r = await run(`(()=>{
      const p=demo.people[0], c=demo.state.cases.find(x=>x.personId===p.id) || (demo.state.cases.push({id:'t-case',personId:p.id,service:'surgery'}), demo.state.cases.at(-1));
      demo.state.surgeries.push({id:'t-surg',caseId:c.id,status:'completed',actualDate:'2026-11-01'});
      demo.state.followups.push({id:'t-f2',caseId:c.id,surgeryId:'t-surg',label:'ویزیت دو هفته',periodUnit:'weeks',dueDate:'2026-11-15',status:'done'},
        {id:'t-f1',caseId:c.id,surgeryId:'t-surg',label:'تماس ۷۲ ساعته',periodUnit:'hours',dueDate:'2026-11-04',status:'open'},
        {id:'t-f3',caseId:c.id,surgeryId:'t-surg',label:'ویزیت سه ماه',periodUnit:'months',dueDate:'2027-02-01',status:'open'});
      p.phone=p.phone||'09120000003'; p.nationalCode=p.nationalCode||'0012345679';
      const e=ppDirectory().find(x=>x.id===p.id); return e && e.view.postop;
    })()`);
    assert.ok(r, 'post-op block present');
    assert.equal(r.since, '2026-11-01');
    assert.deepEqual(r.steps.map(x => x.label), ['ویزیت دو هفته', 'ویزیت سه ماه'], 'hour-based calls are left out');
    assert.equal(r.steps[0].done, true);
    assert.ok(r.steps.every(x => x.from <= x.to), 'each step has a window');
    assert.equal(Object.keys(r).sort().join(','), 'since,steps', 'no surgery type or medical detail');
    console.log('PASS directory sends post-op steps with windows, no hour calls, no medical detail.');
    phase = 'ampoule & beauty';
    const v = await run(`(()=>{
      const p=demo.people[0];demo.state.cases.push({id:'t-amp',personId:p.id,service:'ampoule',history:[],ampouleStabilization:{dose:1,unit:'mg',medicine:'داروی آزمون',intervalDays:7,from:'2026-11-01'},doses:[{date:'2026-11-01',dose:0.5,unit:'mg',medicine:'داروی آزمون',provider:'x'},{date:'2026-11-08',dose:1,unit:'mg',medicine:'داروی آزمون',provider:'x'}]});
      (demo.state.beauty.sales ||= []).push({id:'t-bs',personId:p.id,date:'2026-11-10',lines:[{name:'پوست · جوانساز',price:5000000,qty:1}],total:5000000,payStatus:'بدهکار'});
      const e=ppDirectory().find(x=>x.id===p.id);return {a:e.view.ampoule,b:e.view.beauty,json:JSON.stringify(e.view)};})()`);
    assert.equal(v.a.next, '2026-11-15'); assert.equal(v.a.every, 7); assert.deepEqual(v.a.doses.map(d => d.dose), [0.5, 1]);
    assert.deepEqual(v.b.done, [{ date: '2026-11-10', items: ['پوست · جوانساز'] }]);
    assert.ok(!/price|total|payStatus|amount|بدهکار|5000000/.test(v.json), 'no money in patient view');
    console.log('PASS ampoule schedule and beauty services reach the patient view without any price or payment field.');
  } catch (e) { console.error('Post-op phase:', phase); console.error(e); process.exitCode = 1; }
  finally { c.close?.(); }
})();
