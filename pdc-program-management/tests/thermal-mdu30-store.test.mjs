import {test} from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {BASE,EXTRA} from '../src/lib/thermal-mdu30.ts';

test('saving appends typed readings and extends the actual header once, without touching legacy rows or templates',async()=>{
 const history={sheet:'Thermal MDU30 ',headers:[...BASE],rows:[['Previous','V09','General Test','Video','41']]};
 const scenario=[['scenario_id','scenario_name','version_code','scenario_order','ambient_c','duration_min','category'],['s','Video','V10','1','35','10','General Test']];
 const fields=[['scenario_id','field_code','field_label','field_order','value_type','slot_start','limit_kind','limit_c'],['s','front','Front','1','decimal','1','specified','48']];
 let writes=0,invalidations=0;
 const limits=[['scenario_id','surface_code','limit_c'],['s','front','48'],['s','backlight','50']];
 const sheets={spreadsheets:{get:async()=>({data:{sheets:[{properties:{title:history.sheet,sheetId:71,gridProperties:{columnCount:26}}}]}}),values:{batchGet:async({ranges})=>{assert.ok(ranges.includes("bb_thermal_mdu30_limits!A:C"));return {data:{valueRanges:[{values:scenario},{values:fields},{values:limits}]}};}},batchUpdate:async({requestBody:{requests}})=>{
   writes++;assert.deepEqual(requests.map(r=>Object.keys(r)[0]),['updateCells','appendCells']);const [header,data]=requests;
   assert.deepEqual(header.updateCells.start,{sheetId:71,rowIndex:0,columnIndex:10});assert.equal(data.appendCells.sheetId,71);
   history.headers.push(...header.updateCells.rows[0].values.map(c=>c.userEnteredValue.stringValue));assert.deepEqual(history.headers,[...BASE,...EXTRA]);
   for(const row of data.appendCells.rows){assert.deepEqual(row.values[4].userEnteredValue,{numberValue:43.5});history.rows.push(row.values.map(c=>String(c.userEnteredValue?.numberValue??c.userEnteredValue?.stringValue??'')));}
 }}};
 globalThis.thermalSheetFixture={sheets,history,invalidate:()=>invalidations++};
 const mock='data:text/javascript,'+encodeURIComponent('export const functionSpreadsheetId=()=>"test",getFunctionSheets=()=>globalThis.thermalSheetFixture.sheets,readFunctionTable=async()=>globalThis.thermalSheetFixture.history,invalidateFunctionProjectNames=()=>globalThis.thermalSheetFixture.invalidate();');
 const hook=registerHooks({resolve(s,c,next){if(s==='./function-data-sheets')return next(mock,c);if(['./thermal-mdu30','./read-cache','./bb-database'].includes(s))return next(s+'.ts',c);return next(s,c);}});
 try{
  const {appendThermalRun}=await import('../src/lib/thermal-mdu30-store.ts');
  const run={id:crypto.randomUUID(),form:'Foldable',version:'V10',project:'QA',entries:['Close','Open'].map(posture=>({scenario:'s',posture,values:{'front:1':'43.5'}}))};
  const first=await appendThermalRun(run);assert.equal(first.rows.length,2);const retry=await appendThermalRun(run);assert.deepEqual(first,retry);assert.equal(writes,1);assert.equal(invalidations,1);
  assert.equal(history.rows[0].length,5);assert.deepEqual(history.rows.slice(1).map(r=>r[11]),['Close','Open']);
  await assert.rejects(appendThermalRun({...run,form:'Bar'}));assert.equal(writes,1);
  // In normalized storage the same entry carries a database record ID after all display fields.
  const originalMode=process.env.BB_STORAGE_MODE;
  try{
    process.env.BB_STORAGE_MODE='normalized-v1';
    history.sheet='bb_thermal_mdu30';
    sheets.spreadsheets.batchUpdate=async({requestBody:{requests}})=>{
      writes++;assert.equal(requests.length,1);
      for(const row of requests[0].appendCells.rows){
        assert.equal(row.values.length,history.headers.length+1);
        assert.match(row.values.at(-1).userEnteredValue.stringValue,/^[a-f0-9-]{36}$/);
        history.rows.push(row.values.slice(0,-1).map(c=>String(c.userEnteredValue?.numberValue??c.userEnteredValue?.stringValue??'')));
      }
    };
    await assert.rejects(appendThermalRun(run),/fields are being updated/);
    history.headers=[...BASE];history.rows=[];history.recordIds=[];
    await assert.rejects(appendThermalRun(run),/Reload before saving/);
    const standard={...run,id:crypto.randomUUID(),form:'',entries:[{scenario:'s',posture:'',values:{'front:1':'43.5'}}]};
    const append=sheets.spreadsheets.batchUpdate;
    sheets.spreadsheets.batchUpdate=async(params)=>{
      await append(params);
      history.recordIds.push(...params.requestBody.requests[0].appendCells.rows.map(r=>r.values.at(-1).userEnteredValue.stringValue));
    };
    assert.deepEqual(await appendThermalRun(standard),await appendThermalRun(standard));assert.equal(writes,2);
    await assert.rejects(appendThermalRun({...standard,entries:[{...standard.entries[0],values:{'front:1':'44'}}]}),/different values/);
    assert.equal(writes,2);
  }finally{if(originalMode===undefined)delete process.env.BB_STORAGE_MODE;else process.env.BB_STORAGE_MODE=originalMode;}
 }finally{hook.deregister();delete globalThis.thermalSheetFixture;}
});
