import assert from 'node:assert/strict';
import {test} from 'node:test';
import {registerHooks} from 'node:module';
import {BB_FIELD_HEADERS,bbTableView} from '../src/lib/bb-database.ts';
const hook=registerHooks({resolve(s,c,next){return next(['./bb-database','./thermal-mdu30'].includes(s)?s+'.ts':s,c);}});
const {readBbTable,saveBbTable}=await import('../src/lib/bb-database-store.ts');
hook.deregister();
const category='phone-charging',table='bb_phone_charging';
const dict=[BB_FIELD_HEADERS,[table,'project_name','Project'],[table,'charge_at_30min','30min']];
const data=[['project_name','charge_at_30min','record_id'],['QA','50%','one']];
function fixture(){
  const writes=[];
  const api={spreadsheets:{values:{batchGet:async()=>({data:{valueRanges:[{values:data},{values:dict}]}})},get:async()=>({data:{sheets:[{properties:{title:table,sheetId:1,gridProperties:{rowCount:100}}},{properties:{title:'bb_fields',sheetId:2}}]}}),batchUpdate:async({requestBody})=>writes.push(...requestBody.requests)}};
  return {writes,api};
}
test('standard fields round-trip to existing UI labels without exposing the key column as a reading',()=>{
  const view=bbTableView(table,data,dict);
  assert.deepEqual(view.headers,['Project','30min']);assert.deepEqual(view.rows,[['QA','50%']]);assert.deepEqual(view.recordIds,['one']);
  assert.throws(()=>bbTableView(table,[...data,data[1]],dict),/identifiers/);
  assert.throws(()=>bbTableView(table,data,[BB_FIELD_HEADERS]),/schema/);
});
test('stale edits and non-contiguous inserts are rejected; valid inserts and ids are committed together',async()=>{
  const {api,writes}=fixture(),v=await readBbTable(api,'book',category);
  const save=(cells,revision=v.revision)=>saveBbTable(api,'book',category,{expectedRevision:revision,cells});
  await assert.rejects(save([{row:0,column:1,value:'22%'}],'stale'),/Reload/);
  await assert.rejects(save([{row:5,column:0,value:'New'}]),/contiguous/);assert.equal(writes.length,0);
  await save([{row:1,column:0,value:'New'},{row:1,column:1,value:'0%'}]);
  const changes=writes.flatMap(r=>r.updateCells?[r.updateCells]:[]);
  assert.deepEqual(changes.map(c=>c.start.columnIndex),[0,1,2]);
  assert.deepEqual(changes[1].rows[0].values[0].userEnteredValue,{numberValue:0});
  assert.match(changes[2].rows[0].values[0].userEnteredValue.stringValue,/^[a-f0-9-]{36}$/);
});
test('renaming a field changes its label without changing its physical key',async()=>{
  const {api,writes}=fixture(),v=await readBbTable(api,'book',category);
  await saveBbTable(api,'book',category,{expectedRevision:v.revision,cells:[],columnLayout:[{source:0,header:'Project'},{source:1,header:'New label'}]});
  assert.equal(writes.length,1);assert.deepEqual(writes[0].updateCells.start,{sheetId:2,rowIndex:2,columnIndex:2});
});
