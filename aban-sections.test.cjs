const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),test=require('node:test');
const source=fs.readFileSync(__dirname+'/js/90-polish.js','utf8').split('// BEGIN ABAN SECTION MODEL')[1].split('// END ABAN SECTION MODEL')[0];
const create=vm.runInNewContext(source+'\ncreateAbanSectionModel;');
const row=(id,stage,file,tab,fields=[],extra={})=>({id,stage,file,tab,fields,caseKey:'P1',linkStatus:'phone_key',matchedDates:{},...extra});
const cc='فایل_کال_سنتر_نهایی مهر.xlsx';
test('sections use original owner and source, and archived distribution stays outside the active queue',()=>{
 const m=create([row('1','sales',cc,'سلمانی'),row('2','sales',cc,'محسنی پور'),row('3','ampoule','آمپول_کلینیک.xlsx','عبداللهی'),row('4','lead',cc,'بایگانی تقسیم لید'),row('5','lead',cc,'تقسیم لید'),row('6','doctor','اقلام.xlsx','مصرف اقلام جراحی')]);
 assert.deepEqual(Array.from(m.rowsFor('ccsalmani'),r=>r.id),['1']);assert.deepEqual(Array.from(m.rowsFor('ccmohseni'),r=>r.id),['2']);assert.deepEqual(Array.from(m.rowsFor('ccampoule'),r=>r.id),['3']);assert.deepEqual(Array.from(m.rowsFor('surgeryleads'),r=>r.id),['5']);assert.deepEqual(Array.from(m.rowsFor('doctor'),r=>r.id),['6']);
});
test('contacts and spreadsheet presence never manufacture Mizito visits or CRM admissions',()=>{
 const m=create([row('1','support','پشتیبانی.xlsx','خوش سرور'),row('2','sales',cc,'سلمانی',[{header:'حضور در مطب',value:'بله'}])]);assert.equal(m.rowsFor('postop').length,1);assert.equal(m.rowsFor('reception').length,1);for(const v of ['admitted','doctors','supportvisits'])assert.equal(m.rowsFor(v).length,0);
});
test('record navigation groups only existing case keys and never matches by name',()=>{
 const m=create([row('1','sales',cc,'سلمانی',[],{name:'ساختگی'}),row('2','support','پشتیبانی.xlsx','خوش سرور'),row('3','consult','جراحی.xlsx','Room',[],{caseKey:'R3',name:'ساختگی',linkStatus:'manual_review_no_key'})]);assert.equal(m.linked(m.records()[0]).length,2);assert.equal(m.rowsFor('patientfiles').length,2);
});
test('section edits are local and atomic, protect imported keys, and reject invalid dates',()=>{
 const records=[row('1','sales',cc,'سلمانی',[{column:1,header:'نتیجه اولیه',classification:'F',value:'پیگیری'},{column:2,header:'تاریخ نوبت',classification:'F',value:'1405/08/25'},{column:3,header:'شماره تماس',classification:'K',value:'fake'}],{matchedDates:{'تاریخ نوبت':14050825}})];const m=create(records);
 m.save('1',{1:'نوبت مطب'});assert.equal(m.value(m.records()[0],'نتیجه اولیه'),'نوبت مطب');assert.equal(records[0].fields[0].value,'پیگیری');
 assert.throws(()=>m.save('1',{3:'changed'}));assert.throws(()=>m.save('1',{1:'bad',2:'1405/08/31'}));assert.equal(m.value(m.records()[0],'نتیجه اولیه'),'نوبت مطب');
 m.save('1',{2:'۱۴۰۵/۰۸/۲۹'});assert.equal(m.appointmentDates(m.records()[0])[0],14050829);
});
