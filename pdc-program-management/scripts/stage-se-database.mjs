// No writes unless --apply is passed. Recent source years must be explicit, never inferred from launch dates.
import {execFileSync} from 'node:child_process';
import {randomInt} from 'node:crypto';
import {google} from 'googleapis';
import {normalizeSe,newCohortRows} from './lib/se-matrix.mjs';
import {SE_BOOK,SE_TABLES,SE_MEMBER_FIELDS,readSeTables} from '../src/lib/se-data.ts';
const dict='18N1sRSltRP7jJv4GmfDKg2D32SP1yLJkA0ELWvWQddo',names=Object.keys(SE_TABLES);
const apply=process.argv.includes('--apply'),years=(process.argv.find(x=>x.startsWith('--years='))?.slice(8)??'2024,2025').split(',');
const descriptions=[
 ['产品主表','一款品牌型号的记录','product_id','se_product_specs.product_id 引用本表','年份取自 launch_month 的前四位；不单独存储年份。'],
 ['规格指标字典','一个可比较的产品规格标签','metric_key','se_product_specs.metric_key 引用本表','模块用于界面分组；无明确单位则留空。'],
 ['产品规格明细','一款产品的一项非空规格','(product_id, metric_key)','分别关联产品和指标主表','保留源显示值；空白不建行。数值比较排除不可解析的文本，不将其视为零。'],
 ['跨年度产品对标关系','一款产品在源表中所属的纵列对标组','product_id','product_id 引用 se_products；同组同上市年份可有多款','按源表列绑定，不按品牌或名称推断；占位列不产生虚构成员。']
];
const docs={
 product_id:['产品标识','TEXT','稳定产品键；关联规格明细'],brand:['品牌','TEXT','对应源表品牌合并列标题'],model_name:['产品型号','TEXT','保留数字型号及原始拼写'],launch_month:['上市月份','CHAR(7)','YYYY-MM；年份取前四位，空白时年份未知'],
 metric_key:['指标标识','TEXT','稳定指标键；对应源表 A 列标签'],module:['模块','TEXT','SE 页面规格分组'],display_name:['指标名称','TEXT','原始分类标签'],value_kind:['比较类型','TEXT','number：可比较的单一数值；text：按原值分布'],unit:['单位','TEXT','数值比较使用的单位；未明确则留空'],
 source_value:['规格原值','TEXT','保留源单元格显示内容，包括复合规格、N/A 和错误标记；不存储公式'],
 benchmark_group:['对标组','TEXT','源表列标，例如 C；不同产品年度的同列产品属于同一对标组。'],
 generation:['对标代次','INTEGER','从 1 起的对标代次，不等于上市年份；代次与对标组共同确定一个产品位置。']
};
const check=(v,msg)=>{if(!v)throw Error(msg);};
const auth=new google.auth.OAuth2();
auth.setCredentials({access_token:execFileSync('gcloud',['auth','print-access-token','--impersonate-service-account=pdc-sheets-maint@pdc-digital-system.iam.gserviceaccount.com','--scopes=https://www.googleapis.com/auth/spreadsheets'+(apply?'':'.readonly')],{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim()});
const api=google.sheets({version:'v4',auth}).spreadsheets,options={retry:false,timeout:60000};
const meta=async id=>(await api.get({spreadsheetId:id,fields:'properties(title),sheets(properties(sheetId,title,gridProperties),basicFilter)'},options)).data;
const read=async(id,ranges,render='FORMATTED_VALUE')=>(await api.values.batchGet({spreadsheetId:id,ranges,valueRenderOption:render},options)).data.valueRanges.map(x=>x.values??[]);
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const compact=rows=>rows.map(row=>{const r=row.slice();while(r.length&&r.at(-1)==='')r.pop();return r;});
const link='=HYPERLINK("https://docs.google.com/spreadsheets/d/'+SE_BOOK+'/edit","打开工作簿")';
const write=(sheetId,rowIndex,rows,links=false)=>({updateCells:{start:{sheetId,rowIndex,columnIndex:0},fields:'userEnteredValue',rows:rows.map(r=>({values:r.map((v,c)=>({userEnteredValue:links&&c===1&&v===link?{formulaValue:v}:typeof v==='number'?{numberValue:v}:{stringValue:v}}))}))}});
async function main(){
 const source=await meta(SE_BOOK), book=source.properties.title, raw=source.sheets.find(s=>s.properties.sheetId===0)?.properties.title;
 check(raw,'Missing source gid=0');const sourceRange="'"+raw.replaceAll("'","''")+"'";
 const [rows]=await read(SE_BOOK,[sourceRange]);
 const membersExist=source.sheets.some(s=>s.properties.title==='se_benchmark_members');
 const modern=membersExist&&(await read(SE_BOOK,["'se_benchmark_members'!A1:C1"]))[0][0]?.[2]==='generation';
 const db=normalizeSe(rows,years,modern);readSeTables(db);
 const tables=names.map((name,i)=>[book,link,name,...descriptions[i]]);
 const fields=names.flatMap((name,i)=>(modern&&i===3?SE_MEMBER_FIELDS:SE_TABLES[name]).map(k=>{
   const [label,type,meaning]=docs[k];const nullable=['launch_month','unit'].includes(k);
   const relation=i===3&&k==='product_id'?'主键；外键 se_products.product_id':i===2&&k!=='source_value'?'联合主键；外键 '+(k==='product_id'?'se_products.product_id':'se_metrics.metric_key'):k===descriptions[i][2]?'主键':'—';
   return [book,link,name,k,label,type==='INTEGER'?'整数':'文本',type,meaning,relation,nullable?'允许空白':'不可空','SE 数据库维护'];
 }));
 const dictionary=await meta(dict), ranges=['表说明','字段说明'],[ts,fs]=await read(dict,ranges,'FORMULA');
 const insert=ts.findIndex(r=>r[0]==='使用约定');check(ts[2]?.[0]==='Workbook 名称'&&fs[0]?.[3]==='字段名'&&insert>2,'Unknown Fields explain layout');
 const subset=rs=>rs.filter(r=>names.includes(r[2]));
 const documented=subset(ts).map(r=>r[2]);
 const fieldExists=r=>subset(fs).some(f=>f[2]===r[2]&&f[3]===r[3]);
 check(eq(subset(ts),tables.filter(r=>documented.includes(r[2])))&&eq(subset(fs),fields.filter(r=>documented.includes(r[2])&&(r[3]!=='generation'||fieldExists(r)))),'Conflicting existing SE dictionary entries');
 const newTables=tables.filter(r=>!documented.includes(r[2])),newFields=fields.filter(r=>!fieldExists(r));
 const exist=names.filter(n=>source.sheets.some(s=>s.properties.title===n));
 let expected=db;
 const verify=async()=>check(eq((await read(SE_BOOK,names,'UNFORMATTED_VALUE')).map(compact),expected.map(compact)),'Normalized values differ; refusing to overwrite');
 let additions;
 if(exist.length){
   const current=await read(SE_BOOK,exist,'UNFORMATTED_VALUE');
   if(!eq(current.map(compact),exist.map(n=>compact(db[names.indexOf(n)])))){
     check(exist.length===names.length,'Existing normalized data differs; complete schema migration separately');
     check(process.argv.includes('--append-new-years'),'Existing normalized data differs; no overwrite allowed');
     additions=newCohortRows(current,db);
     if(modern)expected=current.map((rs,i)=>[...rs,...additions[i]]);
   }
 }
 console.log('Verified source:',db.map((x,i)=>names[i]+'='+String(x.length-1)).join(', '),'dictionary fields:',fields.length);
 if(!apply)return;
 if(exist.length<names.length){
   check(eq((await read(SE_BOOK,[sourceRange]))[0],rows),'Source changed; retry');
   const used=new Set(source.sheets.map(s=>s.properties.sheetId)),req=[];
   names.forEach((title,i)=>{if(exist.includes(title))return;let id;do{id=randomInt(100000,2000000000);}while(used.has(id));used.add(id);
     req.push({addSheet:{properties:{sheetId:id,title,gridProperties:{frozenRowCount:1,rowCount:Math.max(1000,db[i].length+100),columnCount:SE_TABLES[title].length}}}},write(id,0,db[i]));
   });await api.batchUpdate({spreadsheetId:SE_BOOK,requestBody:{requests:req}},options);
 } else if(additions){
   check(eq((await read(SE_BOOK,[sourceRange]))[0],rows),'Source changed; retry');
   const latest=await read(SE_BOOK,names,'UNFORMATTED_VALUE');
   check(eq(newCohortRows(latest,db),additions),'Database changed; retry');
   const req=names.flatMap((name,i)=>{
     const id=source.sheets.find(s=>s.properties.title===name).properties.sheetId;
     return additions[i].length?[{appendCells:{sheetId:id,rows:write(id,0,additions[i]).updateCells.rows,fields:'userEnteredValue'}}]:[];
   });
   if(req.length)await api.batchUpdate({spreadsheetId:SE_BOOK,requestBody:{requests:req}},options);
 }
 await verify();
 if(newTables.length||newFields.length){
   check(eq(await read(dict,ranges,'FORMULA'),[ts,fs]),'Dictionary changed; retry');
   const [a,b]=ranges.map(n=>dictionary.sheets.find(s=>s.properties.title===n).properties);
   const req=newTables.length?[{insertDimension:{range:{sheetId:a.sheetId,dimension:'ROWS',startIndex:insert,endIndex:insert+newTables.length},inheritFromBefore:true}}]:[];
   if(fs.length+newFields.length>b.gridProperties.rowCount)req.push({appendDimension:{sheetId:b.sheetId,dimension:'ROWS',length:fs.length+newFields.length-b.gridProperties.rowCount}});
   if(newTables.length)req.push(write(a.sheetId,insert,newTables,true));
   if(newFields.length)req.push(write(b.sheetId,fs.length,newFields,true));
   for(const [tab,start,end,cols] of [[a,insert,insert+newTables.length,8],[b,fs.length,fs.length+newFields.length,11]]){
     if(end===start)continue;
     req.push({copyPaste:{source:{sheetId:tab.sheetId,startRowIndex:start-1,endRowIndex:start,startColumnIndex:0,endColumnIndex:cols},destination:{sheetId:tab.sheetId,startRowIndex:start,endRowIndex:end,startColumnIndex:0,endColumnIndex:cols},pasteType:'PASTE_FORMAT'}});
     const filter=dictionary.sheets.find(s=>s.properties.sheetId===tab.sheetId).basicFilter;
     if(filter)req.push({setBasicFilter:{filter:{...filter,range:{...filter.range,endRowIndex:Math.max(end,filter.range.endRowIndex??end)}}}});
   }
   if(String(ts[1]?.[0]).startsWith('核对日期：'))req.push(write(a.sheetId,1,[[`核对日期：${new Date().toISOString().slice(0,10)}｜${new Set([...ts.slice(3,insert).map(r=>r[0]),book]).size} 个工作簿｜${insert-3+newTables.length} 张数据表｜${fs.length-1+newFields.length} 个字段（按所属表计数）`]]));
   await api.batchUpdate({spreadsheetId:dict,requestBody:{requests:req}},options);
 }
 const [ct,cf]=await read(dict,ranges,'FORMULA');check(eq(subset(ct),tables)&&eq(subset(cf),fields),'Dictionary readback failed');check(eq((await read(SE_BOOK,[sourceRange]))[0],rows),'Source changed during verification');
 console.log('Verified database, dictionary and unchanged source.');
}
main().catch(e=>{console.error(e.response?.data?.error?.message??e.message);process.exitCode=1;});
