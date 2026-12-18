// Add-only migration. Default is read-only; --stage never switches traffic or removes source tabs.
import './lib/pdc-maintenance-env.mjs';
import assert from 'node:assert/strict';
import {randomInt,randomUUID,createHash} from 'node:crypto';
import {mkdtemp,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {google} from 'googleapis';
import env from '@next/env';
import {BB_FUNCTION_SHEETS} from '../src/lib/function-data.ts';
import {BB_BOOK,BB_TABLES,BB_FIELDS,BB_FIELD_HEADERS,bbFieldKey,bbTableView} from '../src/lib/bb-database.ts';
import {parseTemplates} from '../src/lib/thermal-mdu30.ts';
env.loadEnvConfig(process.cwd(),false,{info(){},error(){}});
const book=process.env.BB_SPREADSHEET_ID||BB_BOOK;
assert.equal(book,BB_BOOK,'Unexpected BB workbook');
const stage=process.argv[2]==='--stage';
assert.ok(process.argv.length===2||stage&&process.argv.length===3,'Use no argument to verify, or --stage');
const scopes=['https://www.googleapis.com/auth/spreadsheets'+(stage?'':'.readonly')];
const api=google.sheets({version:'v4',auth:new google.auth.GoogleAuth({scopes})}).spreadsheets;
const get=async()=> (await api.get({spreadsheetId:book,includeGridData:true},{retry:false,timeout:60000})).data;
const text=c=>c?.formattedValue??'';
const grid=s=>{const r=[...(s?.data?.[0]?.rowData??[])];while(r.length&&!r.at(-1)?.values?.some(c=>c.userEnteredValue))r.pop();return r.map(row=>row.values??[]);};
const values=row=>({values:row.map(stringValue=>({userEnteredValue:{stringValue}}))});
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const check=(ok,msg)=>{if(!ok)throw new Error(msg);}; // Do not print private rows on assertion failure.
async function main(){
  const before=await get(), tabs=new Map(before.sheets.map(s=>[s.properties.title,s]));
  const byTitle=(t)=>{check(tabs.has(t),'Missing '+t);return tabs.get(t);};
  const scenarios=grid(byTitle('thermal_template_scenarios')).map(r=>r.map(text)),fields=grid(byTitle('thermal_template_fields')).map(r=>r.map(text));
  const ids=rows=>rows.slice(1).map(r=>r[0]);
  for(const list of [ids(scenarios),ids(fields)])check(list.every(Boolean)&&new Set(list).size===list.length,'Invalid template primary key');
  const parents=new Set(ids(scenarios));check(fields.slice(1).every(r=>parents.has(r[fields[0].indexOf('scenario_id')])),'Invalid template reference');
  parseTemplates(scenarios,fields);
  const targetNames=[...Object.values(BB_TABLES),BB_FIELDS],exist=targetNames.filter(t=>tabs.has(t));
  check(!exist.length||exist.length===targetNames.length,'Partial installation; no changes made');
  const used=new Set(before.sheets.map(s=>s.properties.sheetId));
  const nextId=()=>{let n;do{n=randomInt(100000,2000000000);}while(used.has(n));used.add(n);return n;};
  const requests=[],dictionary=[BB_FIELD_HEADERS],summary={};
  const projections=BB_FUNCTION_SHEETS.map(({id,title})=>{
    const source=byTitle(title),table=BB_TABLES[id],data=grid(source);
    const labels=data[0].map(text);while(labels.length&&!labels.at(-1))labels.pop();
    const all=labels,keys=all.map(bbFieldKey);
    check(keys.length===new Set(keys).size,'Duplicate source field');
    const count=data.length-1;
    check(data.slice(1).every(r=>r.some(c=>c.userEnteredValue)&&!r.slice(labels.length).some(c=>c.userEnteredValue)),'Missing row or unexpected column');
    summary[table]=count;
    for(const row of data.slice(1))for(const c of row)if(c.userEnteredValue?.formulaValue){
      check(!/[!\[\]]|\b(?:INDIRECT|IMPORTRANGE)\s*\(/i.test(c.userEnteredValue.formulaValue),'Cross-table formula requires review before migration');
    }
    keys.forEach((k,i)=>dictionary.push([table,k,all[i]]));
    const sheetId=nextId(),width=keys.length+1;
    requests.push({duplicateSheet:{sourceSheetId:source.properties.sheetId,newSheetId:sheetId,newSheetName:table}});
    if(width>source.properties.gridProperties.columnCount)requests.push({appendDimension:{sheetId,dimension:'COLUMNS',length:width-source.properties.gridProperties.columnCount}});
    requests.push({updateCells:{start:{sheetId,rowIndex:0,columnIndex:0},rows:[values([...keys,'record_id'])],fields:'userEnteredValue'}});
    if(count)requests.push({updateCells:{start:{sheetId,rowIndex:1,columnIndex:keys.length},rows:data.slice(1).map(()=>values([randomUUID()])),fields:'userEnteredValue'}});
    return {table,title,labels,all,data,count};
  });
  const sheetId=nextId();
  requests.push({addSheet:{properties:{sheetId,title:BB_FIELDS,gridProperties:{frozenRowCount:1}}}},{updateCells:{start:{sheetId,rowIndex:0,columnIndex:0},rows:dictionary.map(values),fields:'userEnteredValue'}});
  let backup;
  if(!exist.length&&stage){
    backup=await mkdtemp(join(tmpdir(),'pdc-bb-before-stage-'));
    await writeFile(join(backup,'workbook.json'),JSON.stringify(before),{mode:0o600,flag:'wx'});
    await api.batchUpdate({spreadsheetId:book,requestBody:{requests}},{retry:false,timeout:60000});
  }
  if(!exist.length&&!stage){console.log(JSON.stringify({readyToStage:true,records:summary}));return;}
  const after=await get(),installed=new Map(after.sheets.map(s=>[s.properties.title,s]));
  const definitions=grid(installed.get(BB_FIELDS)).map(r=>r.slice(0,3).map(text));
  check(hash(definitions)===hash(dictionary),'Field dictionary differs from source');
  const projectCell=c=>[c?.userEnteredValue??null,c?.effectiveValue??null,text(c)];
  for(const {table,title,labels,all,data,count} of projections){
    const target=grid(installed.get(table)),source=grid(installed.get(title));
    check(target.length===count+1&&source.length===count+1,'Row count changed: '+title);
    const projected=target.map(r=>Array.from({length:all.length+1},(_,i)=>text(r[i])));
    const view=bbTableView(table,projected,definitions);
    check(hash(view.headers)===hash(all),'Header mismatch: '+title);
    const cells=rows=>rows.slice(1).map(row=>Array.from({length:labels.length},(_,i)=>projectCell(row[i])));
    check(hash(cells(data))===hash(cells(source))&&hash(cells(source))===hash(cells(target)),'Source/target mismatch: '+title);
    check(view.rows.every(r=>r.slice(labels.length).every(v=>v==='')),'Unexpected extension data: '+table);
  }
  console.log(JSON.stringify({verified:true,records:summary,templateScenarios:parents.size,templateFields:fields.length-1,backup,sourceTabsRemoved:0}));
}
main().catch(e=>{console.error('BB migration stopped:',e.response?.status??(e instanceof assert.AssertionError?'validation failed':e.message));process.exitCode=1;});
