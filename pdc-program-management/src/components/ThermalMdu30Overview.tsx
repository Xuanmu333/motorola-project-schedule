"use client";
import {useMemo,useState} from "react";
import {SURFACES,thermalReadingRow,thermalReadingText,type ThermalScenario} from "@/lib/thermal-mdu30";
import ThermalRecordPages from "./ThermalRecordPages";
import {ThermalSelect} from "./ThermalMdu30Editor";

export default function ThermalMdu30Overview({headers,rows,templates,projectFilterKey}:{projectFilterKey:string;headers:string[];rows:string[][];templates:ThermalScenario[]}){
 const [version,setVersion]=useState("");
 const [scenario,setScenario]=useState("");
 const snapshot=useMemo(()=>rows.map(r=>thermalReadingRow(headers,r,templates)),[rows,headers,templates]);
 const scenarios=useMemo(()=>Array.from(new Set(snapshot.map(r=>r.name).filter(Boolean))).sort((a,b)=>a.localeCompare(b)),[snapshot]);
 const shown=snapshot.filter(r=>(!version||r.v===version)&&(!scenario||r.name===scenario));
 return <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-[#f7f9fc] p-4 sm:p-5">
   <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[18px] border border-slate-200 bg-white">
   <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
     <div className="min-w-52 flex-1"><h2 className="text-sm font-semibold">Measurements by test scenario</h2><p className="mt-1 text-xs text-slate-500">Measured / limit (°C). ↑ indicates above limit. Readings without a limit are not rated.</p></div>
     <div role="group" aria-label="Measurement filters" className="ml-auto flex max-w-full flex-wrap items-center justify-end gap-2">
       <ThermalSelect hideLabel label="Version" value={version} placeholder="All versions" options={["V09","V10"]} onChange={setVersion}/>
       <div className="w-64 max-w-full"><ThermalSelect hideLabel label="Test scenario" value={scenario} placeholder="All scenarios" options={scenario&&!scenarios.includes(scenario)?[scenario,...scenarios]:scenarios} onChange={setScenario}/></div>
     </div>
   </header>
   <ThermalRecordPages rows={shown} filterKey={JSON.stringify([projectFilterKey,version,scenario])}>{pageRows=><><table className="w-full min-w-[850px] text-left text-xs"><thead className="sticky top-0 z-10 bg-slate-50 text-slate-600"><tr>{["Project / template","Test scenario",...SURFACES].map(h=><th key={h} className="px-3 py-3 font-medium">{h}</th>)}</tr></thead><tbody>
   {pageRows.map((r,i)=><tr key={i} className="border-t border-slate-100"><th scope="row" className="px-3 py-3 font-semibold">{r.project}<span className="mt-1 block text-[10px] font-normal text-slate-500">{r.v}</span></th><td className="max-w-[210px] px-3 py-2">{r.name}<span className="block text-[10px] text-slate-500">{r.category}{r.slot?" · Slot "+r.slot:""}</span></td>
     {r.cells.map((c,j)=><td key={j} className="px-3 py-2 tabular-nums"><span className={"inline-block whitespace-nowrap rounded-md px-2 py-1 "+(!c.value?"text-slate-400":c.status==="over"?"bg-red-50 text-red-800":c.status==="within"?"bg-emerald-50 text-emerald-900":"bg-slate-100 text-slate-700")}>{thermalReadingText(c)}{c.status==="over"?" ↑":""}</span></td>)}</tr>)}
   </tbody></table>{!shown.length&&<p className="p-8 text-center text-sm text-slate-500">No measurements match these filters.</p>}</>}</ThermalRecordPages></section>
 </div>;
}
