import './lib/pdc-maintenance-env.mjs';
import {google} from 'googleapis';
import {mkdtemp,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {BB_BOOK,BB_FIELDS,BB_TABLES,bbFieldKey,bbTableView} from '../src/lib/bb-database.ts';
import {BASE,EXTRA} from '../src/lib/thermal-mdu30.ts';

const apply=process.argv[2]==='--apply',table=BB_TABLES['thermal-mdu30'];
const api=google.sheets({version:'v4',auth:new google.auth.GoogleAuth({scopes:['https://www.googleapis.com/auth/spreadsheets'+(apply?'':'.readonly')]})}).spreadsheets;
const check=(v,msg)=>{if(!v)throw Error(msg);},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
async function read(){
  const r=await api.get({spreadsheetId:BB_BOOK,ranges:[table,BB_FIELDS],fields:'sheets(properties(sheetId,title),data(rowData(values(userEnteredValue))))'});
  return Object.fromEntries(r.data.sheets.map(s=>{
    const rows=(s.data[0].rowData??[]).map(r=>{const a=(r.values??[]).map(c=>c.userEnteredValue??null);while(a.length&&!a.at(-1))a.pop();return a;});
    while(rows.length&&!rows.at(-1).length)rows.pop();
    return [s.properties.title,{id:s.properties.sheetId,rows}];
  }));
}
const strings=rows=>rows.map(row=>row.map(v=>v?String(Object.values(v)[0]):''));
async function main(){
  const before=await read(),data=before[table],dict=before[BB_FIELDS],v=strings(data.rows),d=strings(dict.rows);
  const base=BASE.map(bbFieldKey),extra=EXTRA.map(bbFieldKey);
  bbTableView(table,v,d);
  if(same(v[0],[...base,'record_id'])){console.log('Already compact; verified '+(v.length-1)+' records.');return;}
  check(same(v[0],[...base,...extra,'record_id']),'Unexpected headers; stopped.');
  check(data.rows.slice(1).every(row=>row.slice(10,19).every(c=>c===null)),'Some target cells contain data; stopped.');
  const indices=d.flatMap((row,i)=>row[0]===table&&extra.includes(row[1])?[i]:[]);
  check(indices.length===9,'Dictionary mismatch.');
  const expected=data.rows.map(row=>[...row.slice(0,10),...row.slice(19)]),other=dict.rows.filter((_,i)=>!indices.includes(i));
  console.log('Verified '+(v.length-1)+' records, nine empty columns and nine dictionary entries.');
  if(!apply)return;
  const dir=await mkdtemp(join(tmpdir(),'pdc-mdu30-backup-'));
  await writeFile(join(dir,'before.json'),JSON.stringify(before),{mode:0o600});
  console.log('Backup: '+dir);
  check(same(before,await read()),'Concurrent edit; stopped before deletion.');
  const remove=(sheetId,dimension,startIndex,endIndex)=>({deleteDimension:{range:{sheetId,dimension,startIndex,endIndex}}});
  await api.batchUpdate({spreadsheetId:BB_BOOK,requestBody:{requests:[remove(data.id,'COLUMNS',10,19),...indices.reverse().map(i=>remove(dict.id,'ROWS',i,i+1))]}},{retry:false});
  const after=await read();
  check(same(after[table].rows,expected)&&same(after[BB_FIELDS].rows,other),'Review post-migration data against backup.');
  bbTableView(table,strings(after[table].rows),strings(after[BB_FIELDS].rows));
  console.log('Verified every retained cell and record ID; record_id is now K.');
}
main().catch(e=>{console.error('MDU30 cleanup:',e.response?.status??e.message);process.exitCode=1;});
