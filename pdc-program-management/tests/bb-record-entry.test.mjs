import {test} from "node:test";
import assert from "node:assert/strict";
import {registerHooks} from "node:module";

test("BB template save only appends, preserves cell types, and retries a normalized draft once",async()=>{
  const headers=["Project","15min","30min","Note"],rows=[["QA","0%","35%","=literal"]];
  const history={sheet:"bb_phone_charging",hasHeaderRow:true,headers,recordIds:["previous"],rows:[["Old","12%","45%","original"]]};
  const writes=[];
  const mock=code=>"data:text/javascript,"+encodeURIComponent(code);
  globalThis.bbEntryFixture={history,api:{spreadsheets:{
    get:async()=>({data:{sheets:[{properties:{title:history.sheet,sheetId:3}}]}}),
    batchUpdate:async({requestBody:{requests}})=>{writes.push(requests);history.recordIds.push(requests[0].appendCells.rows[0].values.at(-1).userEnteredValue.stringValue);}
  }}};
  const hook=registerHooks({resolve(s,c,next){
    if(s==="googleapis")return next(mock("export const google={auth:{GoogleAuth:class{}},sheets:()=>globalThis.bbEntryFixture.api}"),c);
    if(s==="./bb-database-store")return next(mock("export const readBbTable=async()=>globalThis.bbEntryFixture.history,saveBbTable=()=>{throw Error('not an append')}"),c);
    if(s==="./bb-database"||s==="./thermal-mdu30")return next(s+".ts",c);
    if(s.startsWith("@/lib/"))return next("./"+s.slice(6)+".ts",c);
    return next(s,c);
  }});
  const previous=process.env.BB_STORAGE_MODE;
  try{
    process.env.BB_STORAGE_MODE="normalized-v1";
    const {appendBbRecords}=await import("../src/lib/function-data-sheets.ts");
    const id=crypto.randomUUID(),save=(h=headers,r=rows)=>appendBbRecords("phone-charging",id,h,r);
    await assert.rejects(save(["Project"]),/columns changed/);
    await save();await save();assert.equal(writes.length,1);
    assert.deepEqual(writes[0].map(r=>Object.keys(r)),[["appendCells"]]);
    const values=writes[0][0].appendCells.rows[0].values;
    assert.deepEqual(values.slice(0,4).map(c=>c.userEnteredValue),[{stringValue:"QA"},{numberValue:0},{numberValue:0.35},{stringValue:"=literal"}]);
    assert.equal(values[1].userEnteredFormat.numberFormat.type,"PERCENT");
    await assert.rejects(save(headers,[["QA","10%","",""]]),/already saved/);
    assert.equal(writes.length,1);
  }finally{hook.deregister();delete globalThis.bbEntryFixture;if(previous===undefined)delete process.env.BB_STORAGE_MODE;else process.env.BB_STORAGE_MODE=previous;}
});
