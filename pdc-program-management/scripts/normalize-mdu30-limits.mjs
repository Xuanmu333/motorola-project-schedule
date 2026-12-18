// One-time import. Existing destinations are verified, never overwritten.
import "./lib/pdc-maintenance-env.mjs";
import assert from "node:assert/strict";
import {randomInt} from "node:crypto";
import {google} from "googleapis";
import {BB_BOOK} from "../src/lib/bb-database.ts";
import {applyDatabaseLimits,applySheet13Limits,limitHeaders,parseTemplates,SURFACES,surfaceCodes} from "../src/lib/thermal-mdu30.ts";
const dest="bb_thermal_mdu30_limits", install=process.argv[2]==="--install";
assert.ok(install?process.argv.length===3:process.argv.length===2);
const api=google.sheets({version:"v4",auth:new google.auth.GoogleAuth({scopes:["https://www.googleapis.com/auth/spreadsheets"+(install?"":".readonly")]})}).spreadsheets;
const get=async ranges=>(await api.values.batchGet({spreadsheetId:BB_BOOK,ranges,valueRenderOption:"UNFORMATTED_VALUE"})).data.valueRanges.map(v=>v.values??[]);
async function main(){
 const tabs=(await api.get({spreadsheetId:BB_BOOK,fields:"sheets(properties(sheetId,title))"})).data.sheets.map(x=>x.properties);
 assert.ok(tabs.some(t=>t.title==="Sheet13"&&t.sheetId===1432302568));
 const source=["Sheet13","thermal_template_scenarios!A:I","thermal_template_fields!A:K"];
 const [wide,sc,fd]=await get(source),templates=parseTemplates(sc,fd),expected=applySheet13Limits(templates,wide);
 assert.equal(wide.slice(1).filter(r=>r.some(Boolean)).length,templates.length);
 assert.equal(new Set(templates.map(t=>t.id)).size,templates.length);
 const rows=expected.flatMap(t=>{
   assert.equal(Object.keys(t.surfaceLimits).length,SURFACES.length);
   return SURFACES.map((s,i)=>[t.id,surfaceCodes[i],t.surfaceLimits[s]]);
 });
 assert.equal(new Set(rows.map(r=>r.slice(0,2).join(":"))).size,rows.length);
 const exists=tabs.some(t=>t.title===dest);
 if(!exists&&install){
   const sheetId=randomInt(100000,2000000000);
   await api.batchUpdate({spreadsheetId:BB_BOOK,requestBody:{requests:[
     {addSheet:{properties:{title:dest,sheetId,gridProperties:{frozenRowCount:1,columnCount:3}}}},
     {updateCells:{start:{sheetId,rowIndex:0,columnIndex:0},fields:"userEnteredValue",rows:[limitHeaders,...rows].map(row=>({values:row.map(v=>v===null?{}:{userEnteredValue:typeof v==="number"?{numberValue:v}:{stringValue:v}})}))}}
   ]}},{retry:false});
 }
 if(exists||install){
   const [actual,sourceAgain]=await get([dest,"Sheet13"]);
   assert.ok(JSON.stringify(sourceAgain)===JSON.stringify(wide),"Source changed during verification");
   assert.equal(actual.length,rows.length+1);
   assert.ok(actual.slice(1).every(r=>r[2]==null||typeof r[2]==="number"),"Non-numeric stored limit");
   const restored=applyDatabaseLimits(templates,actual);
   assert.ok(expected.every((t,i)=>SURFACES.every(s=>t.surfaceLimits[s]===restored[i].surfaceLimits[s])),"Limits differ");
 }
 console.log(JSON.stringify({verified:exists||install,scenarios:expected.length,rows:rows.length,numeric:rows.filter(r=>r[2]!==null).length,blank:rows.filter(r=>r[2]===null).length}));
}
main().catch(e=>{console.error("MDU30 import stopped:",e.response?.status??e.message);process.exitCode=1;});
