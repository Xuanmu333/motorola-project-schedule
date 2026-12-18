import {randomUUID} from "node:crypto";
import { requireViewer,requireEditor } from "@/lib/auth-guard";
import { getFunctionSheets } from "@/lib/function-data-sheets";
import { SE_BOOK, SE_TABLES } from "@/lib/se-data";
import {planSeSave,SeInputError,unpackSe} from "@/lib/se-roadmap-edit";
import { createReadCache } from "@/lib/read-cache";

export const dynamic = "force-dynamic";
async function readRanges(){
  const { data } = await getFunctionSheets().spreadsheets.values.batchGet({
    spreadsheetId: SE_BOOK, ranges: [...Object.keys(SE_TABLES), "'Sheet1'"], valueRenderOption: "FORMATTED_VALUE",
  }, { timeout: 15000 });
  return (data.valueRanges ?? []).map(range => range.values ?? []);
}
const cache=createReadCache(60_000,async()=>unpackSe(await readRanges()));

export async function GET() {
  const viewer = await requireViewer("function-se");
  if (!viewer.ok) return viewer.response;
  try {
    return Response.json({...await cache.get(),canEdit:viewer.session.canEdit}, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ error: "SE data could not be loaded. Check the SE tables and their read access." }, { status: 502 });
  }
}

async function save(request:Request,create:boolean){
  const editor=await requireEditor("function-se");
  if(!editor.ok)return editor.response;
  let input:unknown;
  try{input=await request.json();}catch{return Response.json({error:"Invalid product."},{status:400});}
  const sheets=getFunctionSheets().spreadsheets, options={timeout:15000,retry:false} as const;
  try{
    const {data:meta}=await sheets.get({spreadsheetId:SE_BOOK,fields:"sheets(properties(sheetId,title,gridProperties(columnCount))),namedRanges(namedRangeId,name)"},options);
    const tab=(name:string)=>{
      const t=meta.sheets?.find(s=>s.properties?.title===name)?.properties;
      if(t?.sheetId==null||!t.gridProperties?.columnCount)throw Error("Missing SE data table");
      return {sheetId:t.sheetId,columns:t.gridProperties.columnCount};
    };
    const tabs={se_products:tab("se_products"),se_product_specs:tab("se_product_specs"),se_benchmark_members:tab("se_benchmark_members")};
    const result=planSeSave(await readRanges(),tabs,input,create,"se_"+randomUUID());
    // Rotate a uniquely named range in the same atomic batch. A concurrent writer using the
    // old id cannot delete it a second time (or create a second range with the same name).
    const name="PDC_SE_EDIT_REVISION",previous=meta.namedRanges?.find(r=>r.name===name)?.namedRangeId;
    const guard=[...(previous?[{deleteNamedRange:{namedRangeId:previous}}]:[]),
      {addNamedRange:{namedRange:{name,namedRangeId:randomUUID(),range:{sheetId:tabs.se_products.sheetId,startRowIndex:0,endRowIndex:1,startColumnIndex:0,endColumnIndex:1}}}}];
    await sheets.batchUpdate({spreadsheetId:SE_BOOK,requestBody:{requests:[...guard,...result.requests]}},options);
    cache.invalidate();
    return Response.json({id:result.id,data:result.data},{status:create?201:200});
  }catch(error){
    if(error instanceof SeInputError)return Response.json({error:error.message},{status:error.status});
    if(error instanceof Error&&/named.?range/i.test(error.message)){cache.invalidate();return Response.json({error:"The roadmap changed during this save. Reload and retry."},{status:409});}
    return Response.json({error:"Could not confirm the save. Reload the roadmap before retrying and check the SE workbook’s edit access."},{status:502});
  }
}
export function POST(request:Request){return save(request,true);}
export function PATCH(request:Request){return save(request,false);}
