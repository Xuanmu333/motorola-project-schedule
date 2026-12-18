import type {sheets_v4} from "googleapis";
import {readSeGenerations,readSeTables,SE_MEMBER_FIELDS,type SeBenchmarkData,type SeProduct} from "./se-data.ts";
import {specEntry,specExample} from "./se-spec-entry.ts";

export type SeDraft=Pick<SeProduct,"brand"|"name"|"month"|"group"|"specs">&{generation:number};
export const generationLabel=(n:number)=>"Gen "+String(n).padStart(2,"0");
export function productDraft(p:SeProduct,data:SeBenchmarkData):SeDraft {
  return {brand:p.brand,name:p.name,month:p.month,group:p.group,specs:{...p.specs},generation:p.generation??data.generations.findIndex(g=>g.members[p.group]===p.id)+1};
}
export function unpackSe(ranges:string[][][]):SeBenchmarkData {
  const data=readSeTables(ranges);
  return {...data,generations:readSeGenerations(ranges[4]??[],data.products)};
}
export class SeInputError extends Error {
  status:number;
  constructor(message:string,status=400){super(message);this.status=status;}
}
function object(v:unknown):v is Record<string,unknown>{return !!v&&typeof v==="object"&&!Array.isArray(v);}
function parseDraft(input:unknown,data:SeBenchmarkData):SeDraft{
  if(!object(input))throw new SeInputError("Invalid product.");
  const {brand,name,month,group,generation,specs}=input;
  if(typeof brand!=="string"||!brand.trim()||brand.length>120||typeof name!=="string"||!name.trim()||name.length>160)throw new SeInputError("Enter a brand and model name.");
  if(typeof month!=="string"||(month!==""&&!/^20\d{2}-(0[1-9]|1[0-2])$/.test(month)))throw new SeInputError("Enter a valid launch month (YYYY-MM) or leave it blank.");
  if(typeof generation!=="number"||!Number.isInteger(generation)||generation<1||generation>Math.min(999,data.generations.length+1)||typeof group!=="string"||!/^[A-Z]{1,3}$/.test(group))throw new SeInputError("Select a generation and benchmark group.");
  if(!object(specs))throw new SeInputError("Invalid specifications.");
  const keys=new Set(data.metrics.map(m=>m.key)),clean:Record<string,string>={};
  for(const [key,v] of Object.entries(specs)){
    if(!keys.has(key)||typeof v!=="string"||v.length>4000)throw new SeInputError("Invalid specification.");
    if(v.trim())clean[key]=v;
  }
  return {brand:brand.trim(),name:name.trim(),month,group,generation,specs:clean};
}
const signature=(d:SeDraft)=>JSON.stringify([d.brand,d.name,d.month,d.group,d.generation,Object.entries(d.specs).sort(([a],[b])=>a.localeCompare(b))]);
type Tab={sheetId:number;columns:number};
type Tabs=Record<"se_products"|"se_product_specs"|"se_benchmark_members",Tab>;
export function planSeSave(ranges:string[][][],tabs:Tabs,input:unknown,create:boolean,newId:string){
  const data=unpackSe(ranges);
  if(!object(input))throw new SeInputError("Invalid product.");
  const d=parseDraft(input.product,data),old=create?undefined:data.products.find(p=>p.id===input.id);
  if(!create&&!old)throw new SeInputError("Product no longer exists. Reload the roadmap.",409);
  if(old&&signature(parseDraft(input.original,data))!==signature(productDraft(old,data)))throw new SeInputError("This product changed. Reload the roadmap before editing.",409);
  d.brand=data.products.find(p=>p.brand.toLowerCase()===d.brand.toLowerCase())?.brand??d.brand;
  for(const m of data.metrics){
    const v=d.specs[m.key];if(v===undefined||v===old?.specs[m.key])continue;
    const value=specEntry(m,v);
    if(value===null)throw new SeInputError(`${m.label}: enter a value${m.unit?" in "+m.unit:" without a unit"}, e.g. ${specExample(m)}.`);
    d.specs[m.key]=value;
  }
  const occupant=data.generations[d.generation-1]?.members[d.group];
  if(occupant&&occupant!==old?.id)throw new SeInputError("This generation and group already contain another product. Choose an empty slot.",409);
  if(data.products.some(p=>p.id!==old?.id&&p.brand.toLowerCase()===d.brand.toLowerCase()&&p.name.toLowerCase()===d.name.toLowerCase()&&productDraft(p,data).generation===d.generation))throw new SeInputError("This brand and model already exist in the selected generation.",409);
  const id=old?.id??newId,requests:sheets_v4.Schema$Request[]=[];
  const sheet=[tabs.se_products,null,tabs.se_product_specs,tabs.se_benchmark_members];
  const row=(values:string[])=>({values:values.map(stringValue=>({userEnteredValue:{stringValue}}))});
  const set=(t:number,i:number,values:string[],col=0)=>requests.push({updateCells:{start:{sheetId:sheet[t]!.sheetId,rowIndex:i,columnIndex:col},rows:[row(values)],fields:"userEnteredValue"}});
  const append=(t:number,values:string[][])=>{if(values.length)requests.push({appendCells:{sheetId:sheet[t]!.sheetId,rows:values.map(row),fields:"userEnteredValue"}});};
  const modern=ranges[3][0].length===SE_MEMBER_FIELDS.length;
  // Freeze imported source-block assignments before any identifying field can change.
  if(!modern){
    const tab=sheet[3]!;
    if(tab.columns<3)requests.push({appendDimension:{sheetId:tab.sheetId,dimension:"COLUMNS",length:3-tab.columns}});
    const numbers=new Map(data.generations.flatMap((g,i)=>Object.values(g.members).map(pid=>[pid,String(i+1)] as const)));
    requests.push({updateCells:{start:{sheetId:tab.sheetId,rowIndex:0,columnIndex:2},fields:"userEnteredValue",rows:ranges[3].map(([pid],i)=>row([i===0?"generation":numbers.get(pid)??""]))}});
  }
  const master=[id,d.brand,d.name,d.month],member=[id,d.group,String(d.generation)];
  if(old){
    set(0,ranges[0].findIndex(r=>r[0]===id),master);
    set(3,ranges[3].findIndex(r=>r[0]===id),member);
  }else{append(0,[master]);append(3,[member]);}
  const pending=new Map(Object.entries(d.specs));
  ranges[2].forEach(([pid,key,v],i)=>{
    if(pid!==id)return;
    const next=pending.get(key);
    if(next===undefined)set(2,i,["","",""]); // Keep other row addresses stable.
    else if(v!==next)set(2,i,[next],2);
    pending.delete(key);
  });
  append(2,[...pending].map(([k,v])=>[id,k,v]));
  const products=data.products.map(p=>({...p,generation:productDraft(p,data).generation}));
  const product={...d,id,year:d.month.slice(0,4)};
  if(old)products[products.findIndex(p=>p.id===id)]=product;else products.push(product);
  return {requests,id,data:{products,metrics:data.metrics,generations:readSeGenerations([],products)}};
}
