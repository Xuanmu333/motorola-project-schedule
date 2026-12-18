import {createHash,randomUUID} from "node:crypto";
import type {sheets_v4} from "googleapis";
import {BB_FIELDS,BB_TABLES,bbTableView} from "./bb-database";
import type {FunctionTableSave} from "./function-data-sheets";
import {SURFACES} from "./thermal-mdu30";

type Api=sheets_v4.Sheets;
const options={timeout:15000,retry:false} as const;
async function snapshot(api:Api,book:string,category:string){
  const table=BB_TABLES[category];
  if(!table)throw new Error("Unknown BB category.");
  const result=await api.spreadsheets.values.batchGet({spreadsheetId:book,ranges:[table,BB_FIELDS],valueRenderOption:"FORMATTED_VALUE"},options);
  const [values,dict]=(result.data.valueRanges??[]).map(v=>(v.values??[]).map(row=>row.map(String)));
  const view=bbTableView(table,values,dict);
  const revision=createHash("sha256").update(JSON.stringify([values,view.headers])).digest("hex");
  return {view:{...view,revision},keys:values[0].slice(0,-1),dict,table};
}
export async function readBbTable(api:Api,book:string,category:string){
  return (await snapshot(api,book,category)).view;
}

export async function saveBbTable(api:Api,book:string,category:string,input:FunctionTableSave){
  const {view,keys,dict,table}=await snapshot(api,book,category);
  if(category==="thermal-mdu30"&&keys.includes("test_id"))throw new Error("MDU30 fields are being updated. Reload before saving.");
  if(!input.expectedRevision||input.expectedRevision!==view.revision)throw new Error("BB data changed. Reload before saving.");
  const metadata=await api.spreadsheets.get({spreadsheetId:book,fields:"sheets.properties(sheetId,title,gridProperties(columnCount,rowCount))"},options);
  const prop=(name:string)=>metadata.data.sheets?.find(s=>s.properties?.title===name)?.properties;
  const sheet=prop(table),sheetId=sheet?.sheetId,fieldId=prop(BB_FIELDS)?.sheetId;
  if(!sheet||sheetId==null||fieldId==null)throw new Error("Missing BB database tables.");
  type Req=sheets_v4.Schema$Request;
  const requests:Req[]=[];
  const set=(id:number,row:number,col:number,value:sheets_v4.Schema$ExtendedValue|null)=>({updateCells:{start:{sheetId:id,rowIndex:row,columnIndex:col},rows:[{values:[value?{userEnteredValue:value}:{}]}],fields:"userEnteredValue"}});
  const str=(s:string)=>({stringValue:s});
  const layout=input.columnLayout??keys.map((_,source)=>({source,header:view.headers[source]}));
  const labels=layout.map(c=>c.header.trim()),sources=layout.flatMap(c=>c.source===null?[]:[c.source]);
  if(!labels.length||labels.some(h=>!h)||new Set(labels).size!==labels.length||new Set(sources).size!==sources.length||sources.some(i=>!Number.isInteger(i)||i<0||i>=keys.length))throw new Error("Invalid BB column layout.");
  if(input.columnLayout){
    if(!sources.includes(keys.indexOf("project_name")))throw new Error("The BB project field cannot be removed.");
    const currentOrder=keys.map((_,i)=>i);
    sources.forEach((source,i)=>{const from=currentOrder.indexOf(source);if(from===i)return;
      requests.push({moveDimension:{source:{sheetId,dimension:"COLUMNS",startIndex:from,endIndex:from+1},destinationIndex:i}});
      currentOrder.splice(i,0,...currentOrder.splice(from,1));
    });
    if(sources.length<keys.length)requests.push({deleteDimension:{range:{sheetId,dimension:"COLUMNS",startIndex:sources.length,endIndex:keys.length}}});
    const deleteRows:number[]=[];
    keys.forEach((key,i)=>{if(!sources.includes(i))deleteRows.push(dict.findIndex(r=>r[0]===table&&r[1]===key));});
    layout.forEach(({source},i)=>{
      if(source===null){
        const key="field_"+randomUUID().replaceAll("-","");
        requests.push({insertDimension:{range:{sheetId,dimension:"COLUMNS",startIndex:i,endIndex:i+1},inheritFromBefore:i>0}},set(sheetId,0,i,str(key)),
          {appendCells:{sheetId:fieldId,rows:[{values:[table,key,labels[i]].map(v=>({userEnteredValue:str(v)}))}],fields:"userEnteredValue"}});
      }else if(labels[i]!==view.headers[source]){
        requests.push(set(fieldId,dict.findIndex(r=>r[0]===table&&r[1]===keys[source]),2,str(labels[i])));
      }
    });
    for(const i of deleteRows)requests.push({updateCells:{range:{sheetId:fieldId,startRowIndex:i,endRowIndex:i+1,startColumnIndex:0,endColumnIndex:3},fields:"userEnteredValue"}});
  }
  const appended=new Set<number>();
  const maxRow=input.cells.reduce((max,c)=>Math.max(max,c.row+1),view.rows.length);
  if(maxRow+1>(sheet.gridProperties?.rowCount??0))requests.push({appendDimension:{sheetId,dimension:"ROWS",length:maxRow+1-(sheet.gridProperties?.rowCount??0)}});
  for(const c of input.cells){
    if(!Number.isSafeInteger(c.row)||c.row<0||!Number.isSafeInteger(c.column)||c.column<0||c.column>=labels.length)throw new Error("Invalid BB cell.");
    if(c.row>=view.rows.length)appended.add(c.row);
    const raw=c.value.trim(),thermal=category==="thermal-mdu30",numeric=/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)%?$/.test(raw);
    const percentage=!thermal&&numeric&&raw.endsWith("%");
    const value=!c.value?null:!thermal&&raw.startsWith("=")?{formulaValue:raw}:
      numeric&&(thermal?SURFACES.includes(labels[c.column]):labels[c.column]!=="Project")?
        {numberValue:percentage?Number(raw.slice(0,-1))/100:Number(raw)}:str(c.value);
    requests.push(set(sheetId,c.row+1,c.column,value));
    if(percentage)requests.push({repeatCell:{range:{sheetId,startRowIndex:c.row+1,endRowIndex:c.row+2,startColumnIndex:c.column,endColumnIndex:c.column+1},cell:{userEnteredFormat:{numberFormat:{type:"PERCENT",pattern:"0.##%"}}},fields:"userEnteredFormat.numberFormat"}});
  }
  if(maxRow-view.rows.length!==appended.size)throw new Error("BB rows must be contiguous.");
  for(const row of appended)requests.push(set(sheetId,row+1,labels.length,str(randomUUID())));
  if(requests.length)await api.spreadsheets.batchUpdate({spreadsheetId:book,requestBody:{requests}},options);
}
