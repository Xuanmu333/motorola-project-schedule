"use client";
import {useEffect,useRef,useState} from "react";
import {Key} from "@phosphor-icons/react";
import AppleSelect from "@/components/AppleSelect";
import {Modal} from "@/components/automation/ui";
import {defaultReviewConnection,personalProviders,type PersonalReviewApi} from "@/lib/review-assistant";

type Provider=PersonalReviewApi["provider"];
const options=[{value:"default",label:"Department default (Lenovo)"},...Object.entries(personalProviders).map(([value,p])=>({value,label:p.name+" · Personal key"}))];
export async function account(body:object,signal?:AbortSignal){
  const response=await fetch("/api/review-assistant/personal",{method:"POST",mode:"same-origin",credentials:"same-origin",redirect:"error",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),signal});
  if(!response.ok)throw Error("Could not access saved keys. Try again or use a key for this visit.");
  return response.json();
}
export default function ReviewApiPicker({active,disabled,state,onApply}:{active:PersonalReviewApi|null;disabled:boolean;state:"loading"|"ready"|"error";onApply:(value:PersonalReviewApi|null)=>void}){
  const [open,setOpen]=useState(false),[choice,setChoice]=useState<Provider|"default">("default"),[busy,setBusy]=useState(false);
  const [error,setError]=useState(""),[temporary,setTemporary]=useState<Partial<Record<Provider,PersonalReviewApi>>>({});
  const close=()=>setOpen(false);
  async function useDefault(){
    setBusy(true);setError("");
    try{await account({action:"select",provider:"default"});onApply(null);close();}
    catch{setError("Your connection choice could not be saved. Please try again.");}
    finally{setBusy(false);}
  }
  return <><button className="review-api-trigger review-button" disabled={disabled||state==="loading"} aria-haspopup="dialog" onClick={()=>{setError("");setChoice(active?.provider??"default");setOpen(true);}}><Key size={16}/>API · {state==="loading"?"Loading…":state==="error"?"Choose connection":active?personalProviders[active.provider].name+" (personal)":"Default"}</button>
    {open&&<Modal title="API connection" className="review-dialog review-api-dialog" busy={busy} onClose={close}><h2>API connection</h2>
      <label>Connection</label><AppleSelect ariaLabel="API connection choice" value={choice} options={options} disabled={busy} onChange={v=>setChoice(v as typeof choice)}/>
      {choice==="default"?<><p>Use the department connection by default. Your saved personal keys will stay available.</p>{error&&<p role="alert">{error}</p>}<div className="review-actions"><button disabled={busy} onClick={close}>Cancel</button><button disabled={busy} className="primary" onClick={useDefault}>{busy?"Applying…":"Use default"}</button></div></>:
      <PersonalForm key={choice} provider={choice} active={active?.provider===choice?active:temporary[choice]??null} busy={busy} setBusy={setBusy} cancel={close} apply={(v,remember)=>{setTemporary(prev=>({...prev,[choice]:remember?undefined:v}));onApply(v);close();}}/>}</Modal>}</>;
}
function PersonalForm({provider,active,busy,setBusy,cancel,apply}:{provider:Provider;active:PersonalReviewApi|null;busy:boolean;setBusy:(b:boolean)=>void;cancel:()=>void;apply:(v:PersonalReviewApi,remember:boolean)=>void}){
  const [model,setModel]=useState(active?.model??(provider==="lenovo"?defaultReviewConnection.model:"")),[key,setKey]=useState("");
  const [saved,setSaved]=useState(""),[remember,setRemember]=useState(true),[approved,setApproved]=useState(false),[error,setError]=useState("");
  const edited=useRef(false);
  useEffect(()=>{const c=new AbortController();account({action:"status",provider},c.signal).then(r=>{if(!c.signal.aborted&&typeof r.model==="string"){setSaved(r.model);if(!active&&!edited.current)setModel(r.model);}}).catch(()=>{if(!c.signal.aborted)setError("Could not check saved keys. Reopen the connection settings to retry.");});return()=>c.abort();},[provider,active]);
  async function submit(){
    setBusy(true);setError("");
    try{
      const credential=key.trim()||active?.key||(await account({action:"load",provider})).key;
      if(typeof credential!=="string"||!credential)throw Error("No saved key is available.");
      const api={provider,model:model.trim()||saved,key:credential};
      if(remember){
        if(key.trim()||active||saved!==api.model)await account({action:"save",...api});
        await account({action:"select",provider});
      }
      apply(api,remember);
    }catch{setError("Could not use the saved connection. Enter a key for this visit or retry saving.");}
    finally{setBusy(false);}
  }
  return <form onSubmit={e=>{e.preventDefault();void submit();}}>
    <p>OpenAI-compatible endpoint<br/><code>{personalProviders[provider].baseUrl}</code></p>
    <label>Model ID<input required maxLength={120} value={model} onChange={e=>{edited.current=true;setModel(e.target.value);}} placeholder="Model available to your account"/></label>
    <label>Personal API key<input type="password" autoComplete="off" spellCheck={false} maxLength={4096} value={key} onChange={e=>setKey(e.target.value)} placeholder={active||saved?"Leave blank to reuse your key":"Enter your personal key"}/></label>
    {saved&&<p>A key is saved for this connection. Leave it blank to keep using it.</p>}
    <label className="review-check"><input type="checkbox" checked={remember} onChange={e=>setRemember(e.target.checked)}/>Remember this personal connection for next time</label>
    {provider!=="lenovo"&&<label className="review-check"><input type="checkbox" checked={approved} onChange={e=>setApproved(e.target.checked)}/>I am authorized to send this meeting’s notes and review history to {personalProviders[provider].name}.</label>}
    {error&&<p role="alert">{error}</p>}
    <div className="review-actions"><button type="button" disabled={busy} onClick={cancel}>Cancel</button><button className="primary" disabled={busy||(!key.trim()&&!active&&!saved)||!/^[-\w./:]{1,120}$/.test(model.trim())||(provider!=="lenovo"&&!approved)}>{busy?"Applying…":"Use personal API"}</button></div></form>;
}
