import Image from "next/image";
import { useState } from "react";
import TablePagination from "@/components/TablePagination";
import type { SeGeneration, SeMetric, SeProduct } from "@/lib/se-data";
import { drawingValue, partMetricKeys, readingMeaning } from "./phone-parts";
import ReadingSketch from "./ReadingSketch";
import ComponentTrend from "./ComponentTrend";

// One reference per physical subject. The source's MIC count describes the
// complete device, while the picture identifies the microphone being counted.
const subjects = [
  ["display","Cover glass"], ["inlay","Rear inlay"], ["deco-frame","Camera decoration"],
  ["device","Whole phone"], ["board","Main board"], ["main-cam","Main camera"],
  ["wide","Wide camera"], ["tele","Telephoto camera"], ["front-cam","Front camera"],
  ["battery","Battery"], ["usb","Wired charging"], ["wlc","Wireless charging"],
  ["receiver","Upper speaker"], ["speaker","Lower speaker"], ["vibrator","Vibrator"],
  ["mic-top","Microphone"], ["vc","Vapor chamber"],
] as const;

export default function ComponentBenchmarks({metrics,products,generations,metric,pick}:{
  metrics:SeMetric[]; products:SeProduct[]; generations:SeGeneration[]; metric:SeMetric; pick:(key:string)=>void;
}){
  const [page,setPage]=useState(1);
  const library=subjects.map(([id,name])=>({id:String(id),name:String(name),fields:metrics.filter(m=>partMetricKeys[id].includes(m.key)&&(id!=="device"||m.key!=="mic"))})).filter(s=>s.fields.length);
  const unmapped=metrics.filter(m=>!library.some(s=>s.fields.includes(m)));
  if(unmapped.length)library.push({id:"",name:"Other specifications",fields:unmapped});
  const active=library.find(s=>s.fields.includes(metric))!;
  const byId=new Map(products.map(p=>[p.id,p]));
  const rows=generations.map((g,i)=>({...g,number:i+1})).filter(g=>Object.values(g.members).some(id=>byId.has(id)));
  const groups=[...new Set(products.map(p=>p.group))].sort((a,b)=>a.length-b.length||a.localeCompare(b));
  const brands=groups.map(g=>[...new Set(products.filter(p=>p.group===g).map(p=>p.brand))]);
  const pages=Math.max(1,Math.ceil(rows.length/50)),current=Math.min(page,pages);
  return <div className="se-catalog">
    <aside className="se-partshelf" aria-label="Benchmark components">
      <header><span className="se-code">Reference library</span><h2>Components <small>{library.length}</small></h2></header>
      <nav aria-label="Select a component">{library.map(s=><button key={s.id} type="button" aria-pressed={s===active} onClick={()=>pick(s.fields.includes(metric)?metric.key:s.fields[0].key)}>
        <span className="se-thumb">{s.id&&<Image src={"/se/components/"+s.id+".webp"} width={72} height={66} alt="" unoptimized/>}</span>
        <span><strong>{s.name}</strong><small>{s.fields.map(m=>m.label).join(" · ")}</small></span>
      </button>)}</nav>
    </aside>
    <section className="se-compare-sheet" aria-label="Component benchmark comparison">
      <header><div className="se-code">{active.name} / Benchmark sheet</div><h2>{metric.label}</h2>
        <p>{readingMeaning[metric.key]??metric.module}</p>
        {active.fields.length>1&&<div className="se-field-picker" role="group" aria-label="Component metrics">{active.fields.map(m=><button key={m.key} type="button" aria-pressed={m.key===metric.key} onClick={()=>pick(m.key)}>{m.label}</button>)}</div>}
      </header>
      {rows.length>0?<div className="se-comparison-content">
        <ComponentTrend key={metric.key} generations={generations} products={products} metric={metric}/>
        <div className="se-gen-scroll" role="region" tabIndex={0} aria-label="Products by source generation">
        <table className="se-gen-grid"><thead><tr><th scope="col">Generation</th>{groups.map((g,j)=><th key={g} scope="col">{brands[j].length===1?brands[j][0]:"Benchmark "+g}</th>)}</tr></thead>
        <tbody>{rows.slice((current-1)*50,current*50).map(row=><tr key={row.number}>
          <th scope="row"><span>Gen {String(row.number).padStart(2,"0")}</span></th>
          {groups.map((g,j)=>{const p=byId.get(row.members[g]);if(!p)return <td key={g} className="se-no-model" aria-label="No matching product">—</td>;
            const raw=p.specs[metric.key];return <td key={g}>
              {brands[j].length>1&&<small>{p.brand}</small>}<strong>{p.name}</strong>
              <div className="se-cell-reading">{active.id&&raw&&<ReadingSketch id={active.id} metric={metric.key} raw={raw}/>}<b>{drawingValue(raw,metric.unit)}</b></div>
            </td>;})}
        </tr>)}</tbody></table>
      </div>{pages>1&&<TablePagination compact label="Generation pages" page={current} pages={pages} canPrevious={current>1} canNext={current<pages} onPrevious={()=>setPage(current-1)} onNext={()=>setPage(current+1)}/>}
      <footer>Same column, same benchmark group. {metric.key==="deco_ratio"?"Shading shows the recorded area share, not the decoration outline.":"Component images are references, not model-specific CAD."}</footer></div>:<p className="se-empty-selection">No products match these filters.</p>}
    </section>
  </div>;
}
