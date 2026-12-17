// Synthetic UI only: separate staff entry, visible room validation, no manager login.
const assert=require('node:assert/strict');
const {connect}=require('./tools/cdp.cjs');
(async()=>{const c=await connect(),run=c.evaluate;
try{
 await c.send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
 await c.send('Page.navigate',{url:(process.env.CLINIC_BASE_URL||'http://localhost:8000')+'/#hospital'});
 await c.sleep(300);
 for(let i=0;i<100;i++){if(await run(`document.readyState==='complete'&&document.querySelector('#unified-room-root')`))break;await c.sleep(80);}
 assert.equal(await run(`document.querySelector('.view.active').id`),'view-hospital');
 assert.equal(await run(`document.querySelector('#manager-login').hidden`),false);
 // بیمار حاضرشده برای جراحی هم در اتاق قوتی دیده می‌شود؛ فهرست خالی یا جدول، هر دو درست است.
 assert.ok(await run(`/پروندهٔ پذیرش‌شده‌ای وجود ندارد/.test(document.querySelector('#unified-room-root').textContent)||!!document.querySelector('#unified-room-root table')`));
 await run(`navigateToView('reception');(document.getElementById('demo-reception-no-history').checked=true,document.querySelector('#demo-reception-form .rec-items .minutes-row')||(document.getElementById('demo-reception-no-items').checked=true),document.querySelector('#demo-reception-form').requestSubmit());navigateToView('admitted');document.querySelector('#admitted-root tr button').click()`);
 for(const label of ['جراح و سونوگرافی','قلب','تغذیه']){
  await run(`Array.from(document.querySelectorAll('#doctors-root .doctor-tabs button')).find(b=>b.firstChild.textContent===${JSON.stringify(label)}).click();document.querySelector('#doctors-root form').requestSubmit()`);
  assert.equal(await run(`document.querySelector('.view.active').id`),'view-admitted');await run(`document.querySelector('#admitted-root tr button').click()`);
  assert.ok(await run(`!!document.querySelector('#doctors-root form')`));
 }
 await run(`document.querySelector('#doctors-root .cc-back').click();document.querySelector('#doctors-root .row-open').click()`);
 assert.equal(await run(`document.querySelector('.view.active').id`),'view-doctors');
 assert.notEqual(await run(`document.querySelector('#doctors-root .doctor-tabs [aria-selected=true]').firstChild.textContent`),'هماهنگی عمل');
 console.log('PASS physician saves and reopening stay in physician work; coordinator entry is explicit.');
 await run(`Array.from(document.querySelectorAll('#doctors-root .doctor-tabs button')).find(b=>/قوتی|هماهنگی عمل/.test(b.textContent)).click();document.querySelector('#room-surgery-calendar .operating-day').click();document.querySelector('#unified-room-root form button[type=submit]').click()`);
 assert.ok(await run(`document.querySelector('#room-save-status').textContent.includes('رزرو ثبت نشد')`));
 assert.equal(await run(`document.querySelectorAll('#unified-room-root [aria-invalid=true]').length`),3);
 assert.equal(await run(`document.querySelector('#unified-room-root form select[aria-invalid=true]')===document.activeElement`),true);
 assert.equal(await run(`document.querySelector('#unified-room-root form .bt-actions .muted')===null`),true);
 await c.shot('/tmp/clinic-room-validation-desktop.png');
 for(const [label,value] of [['نوع عمل','اسلیو'],['بیمارستان','فرهیختگان'],['پشتیبان','غفاری']])await run(`Array.from(document.querySelectorAll('#unified-room-root form label')).find(l=>l.querySelector('span')?.textContent===${JSON.stringify(label)}).querySelector('select').value=${JSON.stringify(value)}`);
 await run(`document.querySelector('#unified-room-root form button[type=submit]').click()`);
 assert.ok(await run(`document.querySelector('#room-save-status').textContent.includes('رزرو عمل')&&document.querySelector('#room-save-status').textContent.includes('ثبت شد')`));
 assert.ok(await run(`document.querySelector('#unified-room-root form .bt-actions .muted').textContent.includes('برنامهٔ عمل')`));
 assert.equal(await run(`document.querySelector('.view.active').id`),'view-hospital');
 console.log('PASS room is accessible without manager; date-only save explains missing fields; complete reservation is confirmed inline.');
 await c.send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await run(`document.querySelector('#room-save-status').scrollIntoView({block:'center'})`);await c.sleep(300);assert.ok(await run(`document.querySelector('#room-save-status').getBoundingClientRect().bottom<=document.querySelector('#p-bar').getBoundingClientRect().top`));await c.shot('/tmp/clinic-room-save-mobile.png');
 assert.ok(await run(`document.documentElement.scrollWidth<=innerWidth+1`));assert.deepEqual(c.logs.filter(l=>l.startsWith('EXC')),[]);
 console.log('PASS mobile room save feedback, no overflow and no JavaScript exceptions.');
}finally{await c.send('Browser.close');c.close();}
})().catch(e=>{console.error(e.stack);process.exitCode=1;});
