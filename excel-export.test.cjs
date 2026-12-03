const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),os=require('node:os'),path=require('node:path'),{execFileSync}=require('node:child_process');
const source=fs.readFileSync(path.join(__dirname,'js/20-demo-core.js'),'utf8').split('function makeExcelWorkbook(sheets){')[1].split('const dataToolState=')[0];
const make=vm.runInNewContext('function makeExcelWorkbook(sheets){'+source+';makeExcelWorkbook;',{Blob,TextEncoder});
test('Excel is a valid RTL Open XML workbook and preserves Persian, phone zeros and formula-like text',async()=>{
 const blob=make([{name:'پرونده/بیمار',headers:['نام','تلفن','یادداشت','مبلغ (تومان)'],rows:[['تست فارسی','09120000000','=HYPERLINK("invalid")','۱٬۰۰۰']]},{name:'پرونده/بیمار',headers:['فیلد'],rows:[['مقدار تست']]}]);
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'clinic-xlsx-')),file=path.join(dir,'test.xlsx');
 try{fs.writeFileSync(file,Buffer.from(await blob.arrayBuffer()));const result=execFileSync('python3',['-c',`import sys,zipfile,json,xml.etree.ElementTree as E
with zipfile.ZipFile(sys.argv[1]) as z:
 assert z.testzip() is None
 n={'s':'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
 wb=E.fromstring(z.read('xl/workbook.xml'));names=[s.get('name') for s in wb.find('s:sheets',n)]
 root=E.fromstring(z.read('xl/worksheets/sheet1.xml'));rows=[[(c.find('s:is/s:t',n).text if c.get('t')=='inlineStr' else c.find('s:v',n).text) for c in r] for r in root.find('s:sheetData',n)]
 print(json.dumps({'rows':rows,'uniqueNames':len(names)==len(set(names)),'rtl':root.find('s:sheetViews/s:sheetView',n).get('rightToLeft'),'formulas':len(root.findall('.//s:f',n))}))`,file],{encoding:'utf8'});const data=JSON.parse(result);assert.equal(data.uniqueNames,true);assert.equal(data.rtl,'1');assert.equal(data.formulas,0);assert.equal(data.rows[1][0],'تست فارسی');assert.equal(data.rows[1][1],'09120000000');assert.match(data.rows[1][2],/^=HYPERLINK/);assert.equal(data.rows[1][3],'1000');}finally{fs.rmSync(dir,{recursive:true,force:true});}
});
