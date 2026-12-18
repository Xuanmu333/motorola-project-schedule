"use client";

import { useEffect, useState } from "react";
import type { SeBenchmarkData } from "@/lib/se-data";
import ComponentBenchmarks from "./ComponentBenchmarks";
import IndustryRoadmap from "./IndustryRoadmap";
import "./studio.css";

const tabs=[{id:"components",label:"Components"},{id:"industry-roadmap",label:"Industry Roadmap"}] as const;

export default function SePage() {
  const [tab,setTab]=useState<(typeof tabs)[number]["id"]>("components");
  const [data,setData] = useState<SeBenchmarkData>(), [error,setError] = useState(""), [attempt,setAttempt] = useState(0);
  const [metricKey,setMetricKey] = useState("cg_type");
  const [canEdit,setCanEdit]=useState(false);
  const metric=data?.metrics.find(m=>m.key===metricKey) ?? data?.metrics[0];
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/se",{signal:controller.signal}).then(async res => {
      const body = await res.json();
      if (!res.ok) throw Error(body.error || "Could not load SE data.");
      if (!controller.signal.aborted){setData(body);setCanEdit(body.canEdit===true);}
    }).catch(e => { if (!controller.signal.aborted) setError(e.message); });
    return () => controller.abort();
  },[attempt]);
  return <div className="workspace-page-frame">
    <div className="workspace-content-surface se-studio overflow-hidden">
      <div role="tablist" aria-label="SE pages" className="flex shrink-0 border-b border-black/[0.06] px-4 pt-3 sm:px-6 lg:px-8">
        {tabs.map(({id,label},i)=><button key={id} type="button" id={`se-${id}-tab`} role="tab" aria-selected={tab===id} aria-controls="se-page-panel" tabIndex={tab===id?0:-1}
          className={`relative px-4 pb-4 pt-2 text-[13px] font-semibold ${tab===id?"text-[#0B1220]":"text-[#8794AA] hover:text-[#3D4A63]"}`}
          onClick={()=>setTab(id)} onKeyDown={e=>{
            if(!["ArrowLeft","ArrowRight","Home","End"].includes(e.key))return;
            e.preventDefault();
            const next=tabs[e.key==="Home"?0:e.key==="End"?tabs.length-1:(i+(e.key==="ArrowLeft"?-1:1)+tabs.length)%tabs.length].id;
            setTab(next);document.getElementById(`se-${next}-tab`)?.focus();
          }}>
          {label}{tab===id&&<span aria-hidden="true" className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-[#0066FF]" />}
        </button>)}
      </div>
      <div id="se-page-panel" role="tabpanel" aria-labelledby={`se-${tab}-tab`} className="se-scroll min-h-0 flex-1 overflow-y-auto">
        {!data ? <div role="status" className="p-8 text-sm text-slate-600">{error || "Loading SE product benchmarks…"} {error && <button className="ml-2 text-blue-700" onClick={()=>{setError("");setAttempt(attempt+1);}}>Retry</button>}</div>
          : tab==="industry-roadmap" ? <IndustryRoadmap data={data} canEdit={canEdit} onSaved={setData}/>
          : metric ? <ComponentBenchmarks metrics={data.metrics} products={data.products} generations={data.generations} metric={metric} pick={setMetricKey} /> : <p className="p-5 text-sm">No specifications available.</p>}
      </div>
    </div>
  </div>;
}
