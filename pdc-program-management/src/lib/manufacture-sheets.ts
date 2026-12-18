import "server-only";
import { loadCancelledProjects } from './roadmap-project-options';
import { google } from "googleapis";
import { createReadCache } from "@/lib/read-cache";
import { MANUFACTURE_SOURCE_ID, manufactureColumns, parseManufactureData, reportWeek } from "@/lib/manufacture-issues";

const api = google.sheets({ version: "v4", auth: new google.auth.GoogleAuth({ scopes: ["https://www.googleapis.com/auth/spreadsheets.readonly"] }) });
const cache = createReadCache(30_000, async () => {
  const response = await api.spreadsheets.values.batchGet({
    spreadsheetId: MANUFACTURE_SOURCE_ID,
    ranges: ["'Weekly Report'", "'Top issues'"],
    valueRenderOption: "FORMATTED_VALUE",
  }, { timeout: 15_000, retry: false });
  const hidden=await loadCancelledProjects();
  const result=parseManufactureData(response.data.valueRanges?.[0]?.values ?? [], response.data.valueRanges?.[1]?.values ?? []);
  return {...result,reports:result.reports.filter(r=>!hidden.has(r.values.Project.trim().toLowerCase()))};
}, 5_000);

export function readManufactureData(refresh = false) {
  if (refresh) cache.invalidate();
  return cache.get();
}
const weekly="'Weekly Report'!",issues="'Top issues'!";
async function values(ranges:string[]){
  const result:string[][][]=[];
  // batchGet accepts read-only credentials and returns ranges in request order.
  // Bound the URL length when the selected week's rows are scattered.
  for(let i=0;i<ranges.length;i+=50){
    const batch=ranges.slice(i,i+50);
    const {data}=await api.spreadsheets.values.batchGet({spreadsheetId:MANUFACTURE_SOURCE_ID,ranges:batch,valueRenderOption:"FORMATTED_VALUE"},{timeout:15_000,retry:false});
    if(data.valueRanges?.length!==batch.length)throw new Error("Missing requested range");
    result.push(...data.valueRanges.map(block=>block.values??[]));
  }
  return result;
}
const index=createReadCache(30_000,async()=>{
  const [reports,top]=await values([weekly+"1:1",issues+"1:1"]);
  const columns=manufactureColumns(reports[0],"Weekly Report");
  const linkColumn=manufactureColumns(top[0],"Top issues").get("Report_ID")!;
  const range=(sheet:string,i:number)=>{
    let c="";
    for(let n=i+1;n>0;n=Math.floor((n-1)/26))c=String.fromCharCode(65+(n-1)%26)+c;
    return sheet+c+"2:"+c;
  };
  const keys=["ID","Week","WeekNumber","Project"].filter(key=>columns.get(key)!>=0);
  const [links,...fields]=await values([range(issues,linkColumn),...keys.map(k=>range(weekly,columns.get(k)!))]);
  const {ID:ids,Week:weeks=[],WeekNumber:numbers=[],Project:names}=Object.fromEntries(keys.map((key,i)=>[key,fields[i]]));
  const text=(v:unknown)=>String(v??"").trim();
  const hidden=await loadCancelledProjects();
  const all=Array.from({length:Math.max(ids.length,weeks.length,numbers.length,names.length)},(_,i)=>({
    row:i+2,id:text(ids[i]?.[0]),name:text(names[i]?.[0]),week:reportWeek({Week:text(weeks[i]?.[0]),WeekNumber:text(numbers[i]?.[0])}),
  })).filter(r=>!hidden.has(r.name.toLowerCase()) && (r.id||r.name||r.week!=="Week not specified"));
  const seen=new Set<string>(),duplicates=new Set<string>();
  for(const {id} of all){if(id&&seen.has(id))duplicates.add(id);seen.add(id);}
  const byWeek=new Map<string,typeof all>(),byReport=new Map<string,number[]>();
  for(const r of all){if(!byWeek.has(r.week))byWeek.set(r.week,[]);byWeek.get(r.week)!.push(r);}
  links.forEach(([value],i)=>{const id=text(value);if(id){if(!byReport.has(id))byReport.set(id,[]);byReport.get(id)!.push(i+2);}});
  const valid=/^20\d{2} WK(?:0[1-9]|[1-4]\d|5[0-3])$/;
  const ordered=[...byWeek.keys()].sort((a,b)=>Number(valid.test(b))-Number(valid.test(a))||b.localeCompare(a,undefined,{numeric:true}));
  return {reports:reports[0],top:top[0],linkColumn,weeks:ordered,projectNames:[...new Set(all.map(r=>r.name))],duplicates,byWeek,byReport};
},5_000);
function runs(rows:number[],sheet:string){
  const spans:{start:number;end:number}[]=[];
  for(const n of rows){const prev=spans.at(-1);if(prev&&prev.end===n-1)prev.end=n;else spans.push({start:n,end:n});}
  return spans.map(({start,end})=>sheet+start+":"+end);
}
async function fetchWeek(catalog:Awaited<ReturnType<typeof index.get>>,week:string){
  const reports=catalog.byWeek.get(week)??[],ids=new Set(reports.map(r=>r.id));
  const issueRows=[...ids].flatMap(id=>catalog.byReport.get(id)??[]).sort((a,b)=>a-b);
  const reportRows=reports.map(r=>r.row),r=runs(reportRows,weekly),q=runs(issueRows,issues);
  const chunks=await values([...r,...q]);
  const reportValues=chunks.slice(0,r.length).flat(),issueValues=chunks.slice(r.length).flat();
  const result=parseManufactureData([catalog.reports,...reportValues],[catalog.top,...issueValues],{reports:reportRows,issues:issueRows,duplicates:catalog.duplicates});
  if(result.reports.length!==reports.length||result.reports.some((v,i)=>v.week!==week||v.id!==reports[i].id)||issueValues.length!==issueRows.length||issueValues.some(row=>!ids.has(String(row[catalog.linkColumn]??"").trim()))){
    index.invalidate();throw new Error("Source rows changed");
  }
  return {...result,loadedWeek:week,weeks:catalog.weeks,projectNames:catalog.projectNames};
}
// Cache results by the catalog snapshot: a refreshed index never reuses stale physical row positions.
const pages=new WeakMap<Awaited<ReturnType<typeof index.get>>,Map<string,ReturnType<typeof fetchWeek>>>();
export async function readManufactureWeek(requested:string,refresh:boolean){
  if(refresh)index.invalidate();
  const catalog=await index.get(),week=catalog.byWeek.has(requested)?requested:catalog.weeks[0]??"";
  if(!pages.has(catalog))pages.set(catalog,new Map());
  const group=pages.get(catalog)!;
  if(!group.has(week))group.set(week,fetchWeek(catalog,week).catch(err=>{group.delete(week);throw err;}));
  return group.get(week)!;
}
export function invalidateManufactureProjectNames() { cache.invalidate();index.invalidate(); }
