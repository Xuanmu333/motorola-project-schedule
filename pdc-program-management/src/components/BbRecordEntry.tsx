"use client";

import {useState} from "react";
import AppleMultiSelect from "./AppleMultiSelect";
import {ThermalSelect} from "./ThermalMdu30Editor";
import WorkspaceEditActions from "./WorkspaceEditActions";

type Props = {
  category: string; label: string; headers: string[]; projects: string[]; projectColumn: number;
  onClose: () => void; onApply: (rows: string[][],id:string) => Promise<void>;
};

const chargingModes=["Wired","Wireless"];

export default function BbRecordEntry({category,label,headers,projects,projectColumn,onClose,onApply}:Props) {
  const [project,setProject]=useState(""), [started,setStarted]=useState(false);
  const [id]=useState(()=>crypto.randomUUID()), [busy,setBusy]=useState(false), [error,setError]=useState("");
  const mode=category==="phone-charging", earbuds=category==="earbuds-charging";
  const [selectedModes,setSelectedModes]=useState<string[]>(["Wired"]);
  const groupColumn=headers.findIndex(h=>(mode||earbuds)&&h.trim().toLowerCase()===(mode?"wired or wireless":"items"));
  const groups=mode?chargingModes.filter(m=>selectedModes.includes(m)):groupColumn<0?[""]:["Earbuds (mAh)","Case (mAh)"];
  const [values,setValues]=useState<string[][]>([]);
  const filled=values.flatMap((row,i)=>row.some(v=>v.trim())?[row.map((v,c)=>c===projectColumn?project:c===groupColumn?groups[i]:v.trim())]:[]);
  const count=values.reduce((n,row)=>n+row.filter(v=>v.trim()).length,0);
  async function save() {
    if(!count){onClose();return;}
    if(busy||!window.confirm(`Save ${filled.length} new record(s) for ${project}?`))return;
    setBusy(true);setError("");
    try{await onApply(filled,id);}catch(e){setError(e instanceof Error?e.message:"Unable to save.");setBusy(false);}
  }
  return <div className="min-h-0 flex-1 overflow-hidden p-4 lg:p-5">
    <section className="flex h-full min-h-0 flex-col overflow-hidden rounded-[18px] border border-black/[0.055] bg-[#FBFCFE] lg:flex-row">
      <aside className="shrink-0 border-b border-slate-100 bg-white p-4 lg:w-[250px] lg:border-r lg:border-b-0">
        <fieldset disabled={started} className="grid gap-3">
          <ThermalSelect label="Choose project" placeholder="Choose project" options={projects} value={project} onChange={setProject}/>
          {mode&&<div className="grid gap-1 text-xs text-slate-600"><span>Charging mode</span>
            <AppleMultiSelect ariaLabel="Charging mode" values={selectedModes} options={chargingModes.map(value=>({value,label:value}))} emptyLabel="None" onChange={setSelectedModes}/>
          </div>}
          <button type="button" className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40" disabled={!project||projectColumn<0||started||(mode&&(groupColumn<0||!groups.length))} onClick={()=>{setValues(groups.map(()=>headers.map(()=>"")));setStarted(true);}}>Use template</button>
        </fieldset>
      </aside>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-[#f7f9fc] p-4 sm:p-5">
        <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[18px] border border-slate-200 bg-white">
          <header className="border-b border-slate-100 px-4 py-3"><h2 className="text-sm font-semibold">{label} · New records</h2><p className="mt-1 text-xs text-slate-500">Only filled rows are saved. Existing records stay unchanged.</p></header>
          {error&&<p role="alert" className="px-4 py-2 text-sm text-red-700">{error}</p>}
          <div className="workspace-scroll-region"><table className="w-full text-left text-xs"><thead className="sticky top-0 z-10 bg-slate-50 text-slate-600"><tr>{headers.map(h=><th key={h} scope="col" className="px-3 py-3 font-medium">{h}</th>)}</tr></thead>
            <tbody>{started&&values.map((row,i)=><tr key={i} className="border-t border-slate-100">{row.map((v,c)=><td key={c} className="px-3 py-2">{c===projectColumn?project:c===groupColumn?groups[i]:<input
              aria-label={[groups[i],headers[c]].filter(Boolean).join(" · ")} value={v} disabled={busy} maxLength={2000} placeholder="—"
              className="w-24 rounded-md border border-slate-200 px-2 py-1.5 outline-none focus:ring-2 focus:ring-blue-200"
              onChange={e=>setValues(old=>old.map((r,rn)=>rn===i?r.map((s,cn)=>cn===c?e.target.value:s):r))}/>}</td>)}</tr>)}</tbody>
          </table>{!started&&<p className="p-8 text-center text-sm text-slate-500">Choose a project, then select Use template.</p>}</div>
        </section>
      </div>
    </section>
    <WorkspaceEditActions editing showCancelWhenClean busy={busy} count={count} onPrimary={save} onDiscard={()=>{if(!count||window.confirm("Discard all pending changes?"))onClose();}}/>
  </div>;
}
