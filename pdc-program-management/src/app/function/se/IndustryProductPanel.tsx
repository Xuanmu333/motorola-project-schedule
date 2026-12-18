import {useEffect,useRef,useState,type FormEvent} from "react";
import AppleDatePicker from "@/components/AppleDatePicker";
import SeBrandField from "./SeBrandField";
import BenchmarkRelationship from "./BenchmarkRelationship";
import type {SeBenchmarkData,SeProduct} from "@/lib/se-data";
import {productDraft,type SeDraft} from "@/lib/se-roadmap-edit";
import {specEntry,specExample} from "@/lib/se-spec-entry";

export default function IndustryProductPanel({product,data,canEdit,close,saved}:{product?:SeProduct;data:SeBenchmarkData;canEdit:boolean;close:()=>void;saved:(data:SeBenchmarkData,id:string)=>void}){
  const dialog=useRef<HTMLDialogElement>(null),busy=useRef(false);
  const source=product?productDraft(product,data):undefined;
  const [editing,setEditing]=useState(!product),[saving,setSaving]=useState(false),[error,setError]=useState("");
  const [draft,setDraft]=useState<SeDraft>(()=>source??{brand:"",name:"",month:"",group:"",generation:Math.max(1,data.generations.length),specs:{}});
  useEffect(()=>{const el=dialog.current!;el.showModal();return ()=>el.close();},[]);
  const current=editing?draft:source!;
  const occupant=data.generations[current.generation-1]?.members[current.group],conflict=!!occupant&&occupant!==product?.id;
  const invalid=data.metrics.some(m=>draft.specs[m.key]!==source?.specs[m.key]&&specEntry(m,draft.specs[m.key]??"")===null);
  function cancel(){
    if(busy.current)return;
    if(editing&&product){setEditing(false);setError("");}else close();
  }
  async function submit(e:FormEvent){
    e.preventDefault();if(!canEdit||busy.current||conflict||invalid)return;
    busy.current=true;setSaving(true);setError("");
    try{
      const res=await fetch("/api/se",{method:product?"PATCH":"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:product?.id,original:source,product:draft})});
      const body=await res.json();if(!res.ok)throw Error(body.error||"Could not save product.");
      saved(body.data,body.id);setEditing(false);
    }catch(e){setError(e instanceof Error?e.message:"Could not save product.");}
    finally{busy.current=false;setSaving(false);}
  }
  function field(label:string,key:"name"|"brand"){
    if(editing&&key==="brand")return <SeBrandField brands={[...new Set(data.products.map(p=>p.brand))].sort()} value={draft.brand} onChange={brand=>setDraft({...draft,brand})}/>;
    return <label>{label}{editing?<><input required aria-label={label} maxLength={160} value={draft[key]} onChange={e=>setDraft({...draft,[key]:e.target.value})}/><small>e.g. S25 Ultra</small></>:<strong>{current[key]}</strong>}</label>;
  }
  return <dialog ref={dialog} className="se-product-panel" aria-modal="true" aria-labelledby="se-product-heading"
    onCancel={e=>{e.preventDefault();if(!dialog.current?.querySelector('[role="listbox"],.apple-popover'))cancel();}}
    onClick={e=>{if(e.target===dialog.current&&e.clientX<dialog.current.getBoundingClientRect().left&&!editing)close();}}>
    <header><div><small>Industry Roadmap / Product details</small><h2 id="se-product-heading">{product?product.brand+" "+product.name:"Add product"}</h2></div>
      <button type="button" aria-label="Close product details" disabled={saving} onClick={cancel}>×</button></header>
    <form onSubmit={submit}>
      <fieldset disabled={saving} className="se-product-body">
        <section><h3>Product overview</h3><div className="se-product-fields">{field("Brand","brand")}{field("Model name","name")}
          <div><span>Launch month</span>{editing?<><AppleDatePicker ariaLabel="Launch month" value={draft.month?draft.month+"-01":""} displayValue={draft.month||"Choose month"} clearable min="2000-01-01" max="2099-12-31" onChange={v=>setDraft({...draft,month:v.slice(0,7)})}/><small>e.g. 2026-08 · Month only</small></>:<strong>{current.month||"Not recorded"}</strong>}</div>
        </div></section>
        <BenchmarkRelationship key={editing?"edit":"view"} data={data} product={product} current={current} editing={editing} onChange={(group,generation)=>setDraft({...draft,group,generation})}/>
        {[...new Set(data.metrics.map(m=>m.module))].map(module=><section key={module}><h3>{module}</h3><div className="se-product-fields">{data.metrics.filter(m=>m.module===module).map(m=>{
          const raw=draft.specs[m.key]??"",unchanged=raw===source?.specs[m.key],normalized=specEntry(m,raw);
          const bad=!unchanged&&normalized===null,example=specExample(m,data.products.find(p=>p.specs[m.key])?.specs[m.key]);
          return <label key={m.key}>{m.label}{!editing&&m.unit?" ("+m.unit+")":""}{editing?<><span className="se-unit-field">
            <input aria-label={m.label} aria-describedby={"se-hint-"+m.key} aria-invalid={bad} maxLength={4000} value={unchanged?(normalized??raw):raw} onChange={e=>setDraft({...draft,specs:{...draft.specs,[m.key]:e.target.value}})}/>{m.unit&&<span>{m.unit}</span>}</span>
            <small id={"se-hint-"+m.key}>{bad?"Check the unit or format. ":""}e.g. {example}</small></>:<strong>{current.specs[m.key]||"—"}</strong>}</label>;
        })}</div></section>)}
      </fieldset>
      <footer>{error&&<p role="alert">{error}</p>}{editing?<div><button className="se-primary" type="submit" disabled={saving||conflict||invalid||!draft.group||!draft.name.trim()||!draft.brand.trim()}>{saving?"Saving…":"Save"}</button>
        <button type="button" disabled={saving} onClick={cancel}>Cancel</button></div>:canEdit?<button type="button" onClick={()=>{setDraft(productDraft(product!,data));setEditing(true);}}>Edit</button>:<span>View only</span>}</footer>
    </form>
  </dialog>;
}
