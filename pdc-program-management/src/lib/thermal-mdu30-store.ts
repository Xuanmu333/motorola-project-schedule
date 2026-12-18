import {functionSpreadsheetId,getFunctionSheets,readFunctionTable,invalidateFunctionProjectNames} from "./function-data-sheets";
import {createReadCache} from "./read-cache";
import {applyDatabaseLimits,parseTemplates,runRows,BASE,EXTRA,type ThermalRun} from "./thermal-mdu30";
import type {sheets_v4} from "googleapis";
import {bbDatabaseEnabled} from "./bb-database";
import {createHash,randomUUID} from "node:crypto";
const id=()=>functionSpreadsheetId("bb");
export const thermalTemplates=createReadCache(60000,async()=>{
  const r=await getFunctionSheets().spreadsheets.values.batchGet({spreadsheetId:id(),ranges:["thermal_template_scenarios!A:I","thermal_template_fields!A:K","bb_thermal_mdu30_limits!A:C"]});
  const [s,f,limits]=r.data.valueRanges??[];
  return applyDatabaseLimits(parseTemplates(s?.values??[],f?.values??[]),limits?.values??[]);
});
export class InvalidThermalRun extends Error {}
export async function appendThermalRun(run:ThermalRun){
  if(process.env.BB_READ_ONLY==="1")throw new Error("BB database maintenance.");
  if(process.env.PDC_DATABASE_ID)await (await import("./project-rename-store")).assertProjectWritesAvailable();
  const [data,templates,meta]=await Promise.all([readFunctionTable("bb","thermal-mdu30",true),thermalTemplates.get(),getFunctionSheets().spreadsheets.get({spreadsheetId:id(),fields:"sheets(properties(sheetId,title,gridProperties/columnCount))"})]);
  const sheet=meta.data.sheets?.find(s=>s.properties?.title===data.sheet)?.properties;
  if(sheet?.sheetId==null||BASE.some(h=>!data.headers.includes(h))||new Set(data.headers).size!==data.headers.length)throw new Error("Thermal data headers changed; no data written.");
  const normalized=bbDatabaseEnabled(), missing=EXTRA.filter(h=>!data.headers.includes(h));
  const compact=normalized&&missing.length===EXTRA.length;
  if(normalized&&!compact)throw new Error("MDU30 fields are being updated. Reload before saving.");
  const added=normalized?[]:missing,headers=[...data.headers,...added];
  let rows;
  try{rows=runRows(run,templates,headers);}catch(e){throw new InvalidThermalRun(e instanceof Error?e.message:"Invalid thermal run");}
  const recordId=(index:number)=>createHash("sha256").update(run.id+":"+index).digest("hex").slice(0,32).replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/,"$1-$2-$3-$4-$5");
  if(compact&&!data.recordIds)throw new Error("Missing BB record IDs.");
  if(compact&&data.recordIds!.includes(recordId(rows.length)))throw new InvalidThermalRun("This test has already been saved with different values.");
  const previous=compact?rows.flatMap((_,i)=>{const at=data.recordIds!.indexOf(recordId(i));return at<0?[]:[data.rows[at]];}):data.rows.filter(r=>r[headers.indexOf("Test ID")]===run.id);
  if(previous.length){
    if(JSON.stringify(previous)!==JSON.stringify(rows.map(r=>r.map(String))))throw new InvalidThermalRun("This test ID has already been saved with different values.");
    return {headers,rows:previous};
  }
  const requests:sheets_v4.Schema$Request[]=[],sheetId=sheet.sheetId;
  const cells=(r:(number|string)[])=>({values:r.map(v=>v===""?{}:{userEnteredValue:typeof v==="number"?{numberValue:v}:{stringValue:v}})});
  if(headers.length>(sheet.gridProperties?.columnCount??26))requests.push({appendDimension:{sheetId,dimension:"COLUMNS",length:headers.length-(sheet.gridProperties?.columnCount??26)}});
  if(added.length)requests.push({updateCells:{start:{sheetId,rowIndex:0,columnIndex:data.headers.length},rows:[cells(added)],fields:"userEnteredValue"}});
  requests.push({appendCells:{sheetId,rows:rows.map((row,i)=>cells(normalized?[...row,compact?recordId(i):randomUUID()]:row)),fields:"userEnteredValue"}});
  await getFunctionSheets().spreadsheets.batchUpdate({spreadsheetId:id(),requestBody:{requests}},{retry:false});
  invalidateFunctionProjectNames();
  return {headers,rows:rows.map(r=>r.map(String))};
}
