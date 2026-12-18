import type { SeMetric, SeProduct } from "@/lib/se-data";
import { inspectionParts, partMetricKeys, drawingValue, readingMeaning } from "./phone-parts";
import ReadingSketch from "./ReadingSketch";

export default function PartComparison({ ids, inspect, remove, product, products, metrics, focused, readingKey, chooseModel }: {
  ids: string[]; inspect: (id: string,key?:string)=>void; remove: (id: string)=>void;
  focused:string; readingKey?:string; chooseModel:(id:string)=>void;
  product: SeProduct; products: SeProduct[]; metrics: SeMetric[];
}) {
  const columns=products;
  return <section className="se-comparison" aria-label="Part comparison">
    <header className="se-compare-head"><div><p className="se-code se-kicker">Component comparison</p><h3>{ids.length===1?inspectionParts.find(p=>p.id===ids[0])?.name:"Selected parts"}</h3></div><p className="se-subtitle" role="status">{columns.length} models</p></header>
    <div className="se-matrix-scroll" tabIndex={0} role="region" aria-label="Project comparison table"><table className="se-matrix">
      <thead><tr><th scope="col">Part / parameter</th>{columns.map(p=><th key={p.id} scope="col"><button type="button" aria-pressed={p.id===product.id} onClick={()=>chooseModel(p.id)}>{p.brand} {p.name}</button><small>{p.month||"—"} · Group {p.group}</small></th>)}</tr></thead>
      {ids.map(id=>{const part=inspectionParts.find(p=>p.id===id)!;
        const fields=(partMetricKeys[id]??[]).flatMap(key=>metrics.filter(m=>m.key===key));
        return <tbody key={id}><tr className="se-matrix-group"><th scope="rowgroup"><button type="button" onClick={()=>inspect(id)}>{part.name}</button>
          <button type="button" aria-label={"Remove part "+part.name} onClick={()=>remove(id)}>×</button></th><td colSpan={columns.length}>{part.module}</td></tr>
          {!fields.length&&<tr><th scope="row">Benchmark readings</th><td colSpan={columns.length}>No part-specific readings recorded.</td></tr>}
          {fields.map(m=><tr key={m.key} data-active={focused===id&&readingKey===m.key}><th scope="row"><button type="button" aria-pressed={focused===id&&readingKey===m.key} onClick={()=>inspect(id,m.key)}>{m.label}</button></th>{columns.map(p=><td key={p.id}>
            <div className="se-recorded-value">{(m.key==="deco_ratio"||(focused===id&&readingKey===m.key))&&p.specs[m.key]&&<ReadingSketch id={id} metric={m.key} raw={p.specs[m.key]}/>}<span>{drawingValue(p.specs[m.key],m.unit)}</span></div>
          </td>)}</tr>)}</tbody>;})}
    </table></div>{!ids.length&&<p className="se-matrix-empty">Click a part on the phone or choose a CAD reference part to start comparing.</p>}
    {readingKey&&<p className="se-drawing-note">{readingMeaning[readingKey]} {readingKey==="deco_ratio"?"Shading shows area share, not the actual outline or position.":readingKey.startsWith("tele2_")?"The drawing locates the telephoto subsystem; it does not model a second sensor.":"Drawings identify the feature; they are not model-specific CAD."}</p>}
  </section>;
}
