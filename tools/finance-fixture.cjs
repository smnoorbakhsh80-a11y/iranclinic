// UI-only test helper: explicit zero-cost finance record, never source writes.
async function registerFinanceFromRoom(run){
 await run(`Array.from(document.querySelectorAll('#unified-room-root >button')).find(b=>b.textContent.includes('ثبت مالی')).click()`);
 await run(`const form=document.querySelector('.surgery-finance-form');for(const box of form.querySelectorAll('label.demo-check input'))box.checked=true;for(const [title,value] of [['بدهی به بیمارستان (ریال)','0'],['مالیات بیمارستان (ریال)','0'],['سهم شرکت (ریال)','0'],['ثبت‌کنندهٔ مالی','ثبت‌کننده آزمایشی']])Array.from(form.querySelectorAll('label')).find(l=>l.querySelector('span')?.textContent===title).querySelector('input').value=value;form.requestSubmit()`);
}
module.exports={registerFinanceFromRoom};
