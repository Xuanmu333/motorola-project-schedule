"use client";
import {useState} from "react";
import ThermalRecordPages from "./ThermalRecordPages";
import WorkspaceEditActions from "./WorkspaceEditActions";
import AppleSelect from "./AppleSelect";
import {fieldKey,SURFACES,surfaceCodes,type ThermalField,type ThermalEntry,type ThermalScenario} from "@/lib/thermal-mdu30";
const input="min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-200";
export function ThermalSelect({label,value,options,onChange,placeholder,hideLabel=false}:{label:string;value:string;options:string[];onChange:(v:string)=>void;placeholder?:string;hideLabel?:boolean}){
  return <div className="grid min-w-[8rem] gap-1 text-xs text-slate-600">{!hideLabel&&<span>{label}</span>}<AppleSelect ariaLabel={label} value={value} options={[...(placeholder?[{value:"",label:placeholder}]:[]),...options.map(v=>({value:v,label:v}))]} onChange={onChange}/></div>;
}
export default function ThermalMdu30Editor({compact,projects,templates,onCancel,onSaved}:{compact:boolean;projects:string[];templates:ThermalScenario[];onCancel:()=>void;onSaved:(result:{headers:string[];rows:string[][]})=>void}){
 const [id]=useState(()=>crypto.randomUUID()),[project,setProject]=useState(""),[form,setForm]=useState(""),[version,setVersion]=useState(""),[posture,setPosture]=useState(""),[started,start]=useState(false);
 const [entries,change]=useState<Record<string,ThermalEntry>>({}),[error,fail]=useState(""),[busy,saving]=useState(false);
 const items=templates.filter(s=>s.version===version);
 const pending=Object.values(entries).filter(e=>Object.keys(e.values).length);
 const count=pending.reduce((n,e)=>n+Object.keys(e.values).length,0);
 function edit(item:typeof items[number],key:string,value:string){
   const k=posture+"/"+item.id;
   change(prev=>{const values={...prev[k]?.values};if(value.trim())values[key]=value;else delete values[key];return {...prev,[k]:{scenario:item.id,name:item.name,posture,values}}});
 }
 async function save(){
   if(!pending.length||busy)return;saving(true);fail("");
   try{const r=await fetch("/api/function-data/thermal",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id,form,version,project,entries:pending})});const data=await r.json();if(!r.ok)throw Error(data.error??"Save failed.");onSaved(data);}
   catch(e){fail(e instanceof Error?e.message:"Save failed.");saving(false);}
 }
 function cell(item:typeof items[number],f:ThermalField){
   const k=fieldKey(f), label=item.name+" · "+f.label+(!compact?" · "+f.slot:"");
   return <label key={k} className="flex items-center gap-1 whitespace-nowrap text-xs text-slate-500">
     {!compact&&<span>{f.decimal?"#"+f.slot:f.label+" #"+f.slot}</span>}
     <input aria-label={label} className={input+(f.decimal?" w-16 !rounded-md !px-2 !py-1 tabular-nums":" w-28")} inputMode={f.decimal?"decimal":"text"} maxLength={2000} placeholder="—" disabled={busy} value={entries[posture+"/"+item.id]?.values[k]??""} onChange={e=>edit(item,k,e.target.value)}/>
   </label>;
 }
 return <div className="min-h-0 flex-1 overflow-hidden p-4 lg:p-5">
  <section className="flex h-full min-h-0 flex-col overflow-hidden rounded-[18px] border border-black/[0.055] bg-[#FBFCFE] lg:flex-row">
   <aside aria-label="Test template" className="max-h-[35dvh] shrink-0 overflow-auto border-b border-slate-100 bg-white p-4 lg:max-h-none lg:w-[250px] lg:border-b-0 lg:border-r">
    <fieldset disabled={started||busy} className="grid min-w-0 gap-3">
     <ThermalSelect label="Choose project" placeholder="Choose project" options={projects} value={project} onChange={setProject}/>
     {!compact&&<ThermalSelect label="Form factor" placeholder="Choose form factor" options={["Bar","Foldable"]} value={form} onChange={v=>{setForm(v);setPosture("");}}/>}
     <ThermalSelect label="Template version" placeholder="Choose version" options={["V09","V10"].filter(v=>templates.some(t=>t.version===v))} value={version} onChange={setVersion}/>
     {form==="Foldable"&&!started&&<ThermalSelect label="Test position" placeholder="Choose position" options={["Close","Open"]} value={posture} onChange={setPosture}/>}
     <button className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40" disabled={started||!project||(!compact&&!form)||!version||!items.length||(form==="Foldable"&&!posture)} onClick={()=>start(true)}>Use template</button>
    </fieldset>
    {form==="Foldable"&&started&&<fieldset disabled={busy} className="mt-3"><ThermalSelect label="Test position" options={["Close","Open"]} value={posture} onChange={setPosture}/></fieldset>}
    {error&&<p role="alert" className="mt-4 text-sm text-red-700">{error}</p>}
   </aside>
   <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-[#f7f9fc] p-4 sm:p-5">
    <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[18px] border border-slate-200 bg-white">
     <header className="border-b border-slate-100 px-4 py-3"><h2 className="text-sm font-semibold">Measurements by test scenario</h2><p className="mt-1 text-xs text-slate-500">Enter measured temperatures (°C).</p></header>
     <ThermalRecordPages rows={started?items:[]} filterKey={JSON.stringify([project,version,posture])}>{pageRows=><>
      <table className="w-full min-w-[850px] text-left text-xs">
       <thead className="sticky top-0 z-10 bg-slate-50 text-slate-600"><tr>{["Project / template","Test scenario",...SURFACES,...(compact?[]:["Test details"])].map(h=><th key={h} scope="col" className="px-3 py-3 font-medium">{h}</th>)}</tr></thead>
       <tbody>{pageRows.map(item=><tr key={item.id} className="border-t border-slate-100">
        <th scope="row" className="px-3 py-3 font-semibold">{project}<span className="mt-1 block text-[10px] font-normal text-slate-500">{[version,posture||form].filter(Boolean).join(" · ")}</span></th>
        <td className="max-w-[210px] px-3 py-2">{item.name}<span className="block text-[10px] text-slate-500">{item.category}</span></td>
        {surfaceCodes.map(code=>{const fields=item.fields.filter(f=>f.decimal&&f.code===code);return <td key={code} className="px-3 py-2"><div className="grid gap-1">{fields.length?(compact?fields.slice(0,1):fields).map(f=>cell(item,f)):<span className="text-slate-400">—</span>}</div></td>;})}
        {!compact&&<td className="px-3 py-2"><div className="grid gap-1">{item.fields.filter(f=>!f.decimal).map(f=>cell(item,f))}</div></td>}
       </tr>)}</tbody>
      </table>
      {!started&&<p className="p-8 text-center text-sm text-slate-500">Choose a project and template version, then select Use template.</p>}
     </>}</ThermalRecordPages>
    </section>
   </div>
  </section>
   <WorkspaceEditActions editing showCancelWhenClean busy={busy} count={count}
     onDiscard={()=>{if(!count||window.confirm("Discard all pending changes?"))onCancel();}}
     onPrimary={()=>{
       if(!count){onCancel();return;}
       if(window.confirm(`Save ${count} pending changes?`))void save();
     }}/>
 </div>;
}
