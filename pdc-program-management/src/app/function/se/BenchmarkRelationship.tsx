import {useState} from "react";
import AppleSelect from "@/components/AppleSelect";
import type {SeBenchmarkData,SeProduct} from "@/lib/se-data";
import {generationLabel,type SeDraft} from "@/lib/se-roadmap-edit";

type Point={gen:number;name:string;brand:string;id:string};
function Line({points,draftId,choose,limit=999}:{points:Point[];draftId?:string;choose?:(generation:number)=>void;limit?:number}){
  const next=(points.at(-1)?.gen??0)+1;
  return <ol className="se-line" aria-label="Generation timeline">{points.map((p,i)=>{
    const canFollow=choose&&p.gen<limit;
    const contents=<><i aria-hidden="true"/><small>{generationLabel(p.gen)}{p.id===draftId?" · Draft":""}</small><b>{p.name}</b><span>{p.brand}</span></>;
    return <li key={p.id} className={(p.id===draftId?"draft ":"")+(i&&points[i-1].gen+1!==p.gen?"gap":"")}>
      {canFollow?<button type="button" aria-label={"Add after "+p.brand+" "+p.name+" as "+generationLabel(p.gen+1)} onClick={()=>choose(p.gen+1)}>{contents}</button>:<div>{contents}</div>}</li>;
  })}{choose&&next<=limit&&<li className="se-line-add"><button type="button" aria-label={"Add "+generationLabel(next)} onClick={()=>choose(next)}><em aria-hidden="true">＋</em><small>Next gen</small></button></li>}</ol>;
}

export default function BenchmarkRelationship({data,product,current,editing,onChange}:{data:SeBenchmarkData;product?:SeProduct;current:SeDraft;editing:boolean;onChange:(group:string,generation:number)=>void}){
  const [browse,setBrowse]=useState(!current.group),[query,setQuery]=useState(""),[custom,setCustom]=useState(false);
  const byId=new Map(data.products.map(p=>[p.id,p])),groups=new Map<string,Point[]>();
  data.generations.forEach((g,i)=>Object.entries(g.members).forEach(([group,id])=>{
    const p=byId.get(id);if(!p)return;
    if(!groups.has(group))groups.set(group,[]);
    groups.get(group)!.push({gen:i+1,name:p.name,brand:p.brand,id});
  }));
  const q=query.trim().toLowerCase(),brand=current.brand.trim().toLowerCase(),limit=Math.min(999,data.generations.length+1);
  const visible=[...groups].filter(([code,ps])=>q?("group "+code).toLowerCase()===q||code.toLowerCase()===q||ps.some(p=>(p.brand+" "+p.name).toLowerCase().includes(q)):
    !brand||ps.some(p=>p.brand.toLowerCase()===brand)).sort(([a],[b])=>a.length-b.length||a.localeCompare(b));
  const peers=(groups.get(current.group)??[]).filter(p=>p.id!==product?.id);
  const conflict=peers.find(p=>p.gen===current.generation);
  const moved=!product||data.generations[current.generation-1]?.members[current.group]!==product.id;
  const points=[...peers,...(conflict?[]:[{gen:current.generation,name:current.name.trim()||"New model",brand:current.brand,id:"current"}])].sort((a,b)=>a.gen-b.gen);
  function choose(group:string,gen:number){onChange(group,gen);setBrowse(false);setCustom(false);setQuery("");}
  return <section className="se-relationship"><h3>Benchmark relationship</h3>
    {current.group&&<div className="se-line-card"><div className="se-line-heading"><strong>Group {current.group}</strong>{editing&&<button type="button" onClick={()=>{setBrowse(!browse);setCustom(false);}}>{browse?"Hide groups":"Change group"}</button>}</div>
      <Line points={points} draftId={editing&&moved?"current":undefined}/>
    </div>}
    {editing&&browse&&<div className="se-group-browser">
      <p>Select a model or use <b>＋</b> to add its next generation.</p>
      <input aria-label="Find benchmark models" placeholder="Search all brands, models or groups" value={query} onChange={e=>setQuery(e.target.value)}/>
      <div className="se-group-results" role="region" aria-label="Benchmark groups">{visible.map(([code,ps])=><div className="se-line-card" role="group" aria-label={"Group "+code} key={code}><div className="se-line-heading"><strong>Group {code}</strong></div>
        <Line points={ps.filter(p=>p.id!==product?.id)} limit={limit} choose={g=>choose(code,g)}/></div>)}
        {!visible.length&&<p>No matching group. Search another model or start a new group.</p>}</div>
      <button className="se-group-link" type="button" onClick={()=>setCustom(!custom)}>Start a new group</button>
      {custom&&<NewGroup existing={groups} choose={v=>choose(v,1)}/>}
    </div>}
    {editing&&current.group&&<details className="se-slot-override"><summary>Choose a specific generation</summary>
      <AppleSelect ariaLabel="Generation" value={String(current.generation)} options={Array.from({length:limit},(_,i)=>({value:String(i+1),label:generationLabel(i+1)}))} onChange={v=>onChange(current.group,Number(v))}/></details>}
    {editing&&conflict&&<p role="alert">This slot is occupied by {conflict.brand} {conflict.name}. Choose another generation.</p>}
  </section>;
}

function NewGroup({existing,choose}:{existing:Map<string,Point[]>;choose:(group:string)=>void}){
  const [code,setCode]=useState("");
  return <div className="se-new-group"><input aria-label="New group code" placeholder="Group code, e.g. AL" maxLength={3} value={code} onChange={e=>setCode(e.target.value.toUpperCase())}/>
    <button type="button" disabled={!/^[A-Z]{1,3}$/.test(code)||existing.has(code)} onClick={()=>choose(code)}>Start Gen 01</button>{existing.has(code)&&<small>Group already exists</small>}</div>;
}
