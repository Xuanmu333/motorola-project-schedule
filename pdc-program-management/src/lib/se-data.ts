export const SE_BOOK = "1p_GvCpUXypNf5XBMB7CJrPtHfNKwy7zelSEU-W-Nto4";
export const SE_TABLES = {
  se_products: ["product_id","brand","model_name","launch_month"],
  se_metrics: ["metric_key","module","display_name","value_kind","unit"],
  se_product_specs: ["product_id","metric_key","source_value"],
  se_benchmark_members: ["product_id","benchmark_group"],
};
export const SE_MEMBER_FIELDS=[...SE_TABLES.se_benchmark_members,"generation"];
export type SeProduct = {id:string; year:string; brand:string; name:string; month:string; group:string; generation?:number; specs:Record<string,string>};
export type SeMetric = {key:string; module:string; label:string; kind:string; unit:string};
export type SeData = {products:SeProduct[]; metrics:SeMetric[]};
export type SeGeneration = {firstRow:number|null; lastRow:number|null; members:Record<string,string>};
export type SeBenchmarkData = SeData & {generations:SeGeneration[]};

// Only the original header rows define generations. Launch dates can be blank or
// cross the block's nominal year, and empty source columns must not shift peers.
export function readSeGenerations(rows:string[][], products:SeProduct[]):SeGeneration[] {
  if(products.length&&products.every(p=>p.generation)){
    const blocks=Array.from({length:Math.max(...products.map(p=>p.generation!))},():SeGeneration=>({firstRow:null,lastRow:null,members:{}}));
    for(const p of products){
      const members=blocks[p.generation!-1].members;
      if(members[p.group])throw Error("Duplicate SE generation/group");
      members[p.group]=p.id;
    }
    return blocks;
  }
  const identity=(group:string,brand:string,name:string,month:string)=>JSON.stringify([group,brand,name,month]);
  const pending=new Map<string,string[]>();
  for(const p of products){
    const k=identity(p.group,p.brand,p.name,p.month);
    if(!pending.has(k))pending.set(k,[]);
    pending.get(k)!.push(p.id);
  }
  const starts=rows.flatMap((r,i)=>String(r[0]??"").trim()==="Launch Date"?[i]:[]);
  const generations:SeGeneration[]=[];
  for(const [i,start] of starts.entries()){
    if(start<2)throw Error("Missing SE source block headers");
    const names=rows[start-1],brands=rows[start-2],members:Record<string,string>={};
    let brand="",end=(starts[i+1]??(rows.length+2))-2;
    while(end>start+1&&!rows[end-1].some(v=>String(v??"").trim()))end--;
    for(let c=1;c<names.length;c++){
      brand=String(brands[c]??"").trim()||brand;
      const name=String(names[c]??"").trim();if(!name||name==="/")continue;
      let group="",n=c+1;while(n){n--;group=String.fromCharCode(65+n%26)+group;n=Math.floor(n/26);}
      const date=/^(?:20)?(\d{2})[/\-](0?[1-9]|1[0-2])$/.exec(String(rows[start][c]??"").trim());
      const month=date?"20"+date[1]+"-"+date[2].padStart(2,"0"):"";
      const id=pending.get(identity(group,brand,name,month))?.shift();
      if(id)members[group]=id; // A newly appended block is visible after its products are imported.
    }
    if(Object.keys(members).length)generations.push({firstRow:start-1,lastRow:end,members});
  }
  if([...pending.values()].some(ids=>ids.length))throw Error("SE source and benchmark membership differ");
  return generations;
}
export function readSeTables(tables: string[][][]): SeData {
  const explicit=JSON.stringify(tables[3]?.[0])===JSON.stringify(SE_MEMBER_FIELDS);
  const lists = Object.values(SE_TABLES).map((base,i) => {
    const h=explicit&&i===3?SE_MEMBER_FIELDS:base;
    if(JSON.stringify(tables[i]?.[0]) !== JSON.stringify(h)) throw Error("Unexpected SE database header");
    return tables[i].slice(1).filter(r=>r.some(v=>String(v).trim())).map(r=>h.map((_,c)=>String(r[c]??"")));
  });
  const products:SeProduct[]=lists[0].map(([id,brand,name,month])=>({id,year:month.slice(0,4),brand,name,month,group:"",specs:Object.create(null)}));
  const metrics=lists[1].map(([key,module,label,kind,unit])=>({key,module,label,kind,unit}));
  const ids=new Map(products.map(p=>[p.id,p])), keys=new Set(metrics.map(m=>m.key));
  if(ids.size!==products.length || keys.size!==metrics.length || products.some(p=>!p.id||!p.name||!p.brand||(p.month&&!/^\d{4}-(0[1-9]|1[0-2])$/.test(p.month))) || metrics.some(m=>!m.key||!m.module||!m.label||!["number","text"].includes(m.kind))) throw Error("Invalid SE master record");
  for(const [id,k,v] of lists[2]){
    const p=ids.get(id);
    if(!p || !keys.has(k) || Object.hasOwn(p.specs,k) || !v.trim())throw Error("Invalid SE specification");
    p.specs[k]=v;
  }
  for(const [id,group,generation] of lists[3]){
    const p=ids.get(id);
    if(!p || p.group || !/^[A-Z]+$/.test(group))throw Error("Invalid SE benchmark membership");
    p.group=group;
    if(explicit){
      if(!/^[1-9]\d{0,2}$/.test(generation))throw Error("Invalid benchmark generation");
      p.generation=Number(generation);
    }
  }
  if(products.some(p=>!p.group))throw Error("Missing SE benchmark membership");
  return {products,metrics};
}
export function seNumber(raw:string|undefined,unit:string):number|null {
  if(!raw)return null;
  const match=/^([+-]?(?:\d+(?:\.\d+)?|\.\d+))\s*([a-z%×"]*)$/i.exec(raw.trim());
  if(!match)return null;
  const suffix=match[2].toLowerCase();
  if(suffix && suffix!==unit.toLowerCase() && !(unit==="MP"&&suffix==="m") && !(unit==="×"&&suffix==="x") && !(unit==="in"&&suffix==='"'))return null;
  return Number(match[1]);
}
