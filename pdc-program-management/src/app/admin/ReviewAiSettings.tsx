"use client";
import {useEffect,useState} from "react";
const endpoint="/api/admin/review-assistant";
export default function ReviewAiSettings(){
  const [base,setBase]=useState(""),[model,setModel]=useState(""),[key,setKey]=useState(""),[configured,setConfigured]=useState(false);
  const [busy,setBusy]=useState(true),[ready,setReady]=useState(false),[notice,setNotice]=useState("");
  useEffect(()=>{let active=true;(async()=>{try{const res=await fetch(endpoint,{cache:"no-store"}),b=await res.json();if(!res.ok)throw Error(b.error);
    if(active){setBase(b.baseUrl);setModel(b.model);setConfigured(b.configured);setReady(true);}
  }catch{if(active)setNotice("Cannot load settings. Check service access to Secret Manager.");}finally{if(active)setBusy(false);}})();return()=>{active=false;};},[]);
  const field="mt-1.5 block h-10 w-full rounded-xl border border-black/[0.08] bg-[#f8f9fb] px-3 text-sm text-slate-900 focus:border-blue-300 focus:outline-none focus:ring-2 focus:ring-blue-100";
  return <form className="my-5 max-w-xl space-y-4 rounded-2xl border border-black/[0.07] bg-white p-5" onSubmit={async e=>{e.preventDefault();setBusy(true);setNotice("");try{
    const res=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({baseUrl:base,model,apiKey:key})});const b=await res.json();if(!res.ok)throw Error(b.error||"Could not save.");
    setKey("");setConfigured(true);setNotice("Configuration saved.");}catch(e){setNotice((e as Error).message);}finally{setBusy(false);}}}>
    <div><p className="text-xs uppercase tracking-widest text-slate-500">Review Assistant</p><h2 className="mt-1 text-xl font-semibold">Lenovo connection</h2><p className="mt-2 text-sm text-slate-600">All users with TPM Workspace access can use this department connection.</p></div>
    <label className="block text-sm">Base URL<input className={field} required type="url" value={base} placeholder="https://llmapi.lenovo.com/v1" onChange={e=>setBase(e.target.value)}/></label>
    <label className="block text-sm">Model<input className={field} required value={model} onChange={e=>setModel(e.target.value)}/></label>
    <label className="block text-sm">Department API key<input className={field} type="password" autoComplete="new-password" required={!configured} maxLength={4096} value={key} placeholder={configured?"Leave blank to keep the current key":"Enter the shared Lenovo key"} onChange={e=>setKey(e.target.value)}/></label>
    <p className="text-xs text-slate-500">Saving makes this key available to the browsers of all TPM members. Members can inspect or copy it. Use a dedicated department key; rotate it at Lenovo when access changes.</p>
    <button disabled={busy||!ready} className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">Save connection</button>
    <p role="status" className="text-sm text-slate-600">{notice}</p></form>;
}
