import type { ReactNode } from "react";
import "./ScheduleGenerator.css";
import StageWeekTrend from "./StageWeekTrend";
import GapBadge from "./GapBadge";
import { ALT_VERDICTS, altCaseRows, altRowLabel, altStageColumns, columnPassRate, resultKey, type AltData } from "@/lib/alt-dvt";
import { gap, stageLabel, type FtyWeek, type MetricKind } from "@/lib/fty";
import { FUNCTIONS, dartCwvTone, rateKey, type DartData } from "@/lib/edart";

export type ReportQuality = {alt:AltData; fty:{rows:FtyWeek[]}; titc:{rows:FtyWeek[]}; dart:DartData};
export const weeklyHeading = {fontSize:"14pt", lineHeight:1.25, letterSpacing:"-0.45px", fontWeight:700, margin:"18px 0 10px",color:"#152b40"};
const muted = {fontSize:"11pt",color:"#596980"};
const cell = {padding:"7px 8px",borderBottom:"1px solid #e1e7ec",verticalAlign:"top",textAlign:"left",fontVariantNumeric:"tabular-nums"} as const;
const pct = (v:number|null|undefined) => v==null?"—":Number((v*100).toFixed(8))+"%";
function Table({headers,rows,firstColumnWidth}:{headers:string[];rows:ReactNode[][];firstColumnWidth?:string}) {
  const valueCell={...cell,textAlign:"center"} as const;
  return <table style={{width:"100%",borderCollapse:"collapse",fontSize:"11pt",marginBottom:12}}><thead><tr>{headers.map((h,i)=><th key={i} style={{...(i===0?cell:valueCell),width:i===0?firstColumnWidth:undefined,backgroundColor:"#eaf0f4",color:"#29445a"}}><span data-report-ink="">{h}</span></th>)}</tr></thead>
    <tbody>{rows.map((row,i)=><tr key={i} style={{backgroundColor:i%2?"#f7f9fa":"#ffffff"}}>{row.map((v,j)=><td key={j} style={j===0?cell:valueCell}><span data-report-ink="">{v}</span></td>)}</tr>)}</tbody></table>;
}
function MetricSection({kind,rows}:{kind:MetricKind;rows:FtyWeek[]}) {
  const titc=kind==="titc",title=titc?"TITC":"FTY";
  const values=(target:number|null,cwv:number|null)=>{const g=gap({target,cwv});return [pct(target),pct(cwv),<GapBadge key="gap" tone={g===null||g===0?null:g<0?"green":"red"}>{g!==null&&g>0?"+":""}{pct(g)}</GapBadge>];};
  return <section><div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:12,margin:weeklyHeading.margin}}>
    <h3 data-report-build="write" style={{...weeklyHeading,margin:0}}>{title}</h3>
    {rows.length>0&&<span style={{fontSize:"9pt",textAlign:"right",color:"#526574"}}>{titc?"TI: blue · TC: green. ":""}Target: dashed line · CWV: solid line</span>}
  </div>{rows.length?<>
    <div className="[&_figure>div.flex]:text-[11pt]" data-weekly-chart={kind} aria-label={title+" stage / week trend"}><StageWeekTrend weekly kind={kind} rows={rows}/></div>
    <Table headers={["Stage / week",...(titc?["TI Target","TI CWV","TI Gap","TC Target","TC CWV","TC Gap"]:["Target","CWV","Gap"])]}
      rows={rows.map(r=>[stageLabel(r.stage)+(r.week?"+"+r.week+"W":""),...values(r.target,r.cwv),...(titc?values(r.tcTarget??null,r.tcCwv??null):[])])}/>
    </>:<p data-report-build="write" style={muted}>No stage weeks for this project.</p>}</section>;
}

function DartTable({dart}:{dart:DartData}) {
  const stages=dart.stages.filter(s=>dart.weeks[s]>0);
  const weeks=stages.flatMap(stage=>Array.from({length:dart.weeks[stage]},(_,i)=>({stage,week:i+1})));
  if(!weeks.length)return <p data-report-build="write" style={muted}>No stage weeks for this project.</p>;
  const dartCell={...cell,padding:"5px 1px",textAlign:"center",whiteSpace:"nowrap"} as const;
  const functionCell={...cell,width:"6em",whiteSpace:"nowrap"} as const;
  const rateCell={...cell,width:"4.5em",padding:"7px 5px",whiteSpace:"nowrap"} as const;
  return <div data-weekly-dart-table="" style={{maxWidth:"100%",overflowX:"auto"}}>
    <table aria-label="eDart/iDart by stage and week" style={{width:"100%",tableLayout:"auto",borderCollapse:"collapse",fontSize:"11pt"}}>
      <thead style={{backgroundColor:"#eff3f8"}}><tr>
        {["Function","Rate"].map(label=><th key={label} scope="col" rowSpan={2} style={{...(label==="Rate"?rateCell:functionCell),verticalAlign:"middle",backgroundColor:"#eff3f8"}}><span data-report-ink="">{label}</span></th>)}
        {stages.map(s=><th key={s} scope="colgroup" colSpan={dart.weeks[s]} style={{...dartCell,borderLeft:"1px solid #d7dfe8"}}><span data-report-ink="">{s}</span></th>)}
      </tr><tr>{weeks.map(({stage,week})=><th key={stage+":"+week} scope="col" style={dartCell}><span data-report-ink="">WK{week}</span></th>)}</tr></thead>
      <tbody>{FUNCTIONS.flatMap(f=>(["target","cwv"] as const).map(k=><tr key={f+k}>
        {k==="target"&&<th scope="rowgroup" rowSpan={2} style={functionCell}><span data-report-ink="">{f}</span></th>}
        <th scope="row" style={rateCell}><span data-report-ink="">{k==="target"?"Target":"CWV"}</span></th>
        {weeks.map(({stage,week})=>{
          const r=dart.rates[rateKey(stage,week,f)];
          const tone=k==="cwv"?dartCwvTone(r):null;
          return <td key={stage+":"+week} style={dartCell}><span data-report-ink="">{tone?<GapBadge tone={tone}>{pct(r.cwv)}</GapBadge>:pct(r?.[k])}</span></td>;
        })}
      </tr>))}</tbody>
    </table>
  </div>;
}

export function WeeklyQuality({quality:q}:{quality:Partial<ReportQuality>}) {
  const {alt,dart}=q;
  const items=alt?altCaseRows(alt).filter(t=>alt.selected.includes(t.id)):[];
  const cols=alt?altStageColumns(alt):[];
  return <>{alt&&<section><h3 data-report-build="write" style={weeklyHeading}>ALT/DVT Summary</h3>
    {!items.length?<p data-report-build="write" style={muted}>No tests selected for this project.</p>:
      <Table firstColumnWidth={cols.length>2?"32%":undefined} headers={["Testing item",...cols.map(c=>c.label)]} rows={[
        ...(cols.length?[["Pass rate",...cols.map(c=>{const {passed,total}=columnPassRate(items,alt.results,c.stage,c.rank);return total?(Number((100*passed/total).toFixed(1))+"% ("+passed+"/"+total+")"):"—";})]]:[]),
        ...items.map(t=>[altRowLabel(t),...cols.map(c=>{
          const value=alt.results[resultKey(t.id,c.stage,c.rank)]??"—";
          const verdict=String(value).trim().toLowerCase();
          if (!ALT_VERDICTS.some(v=>v.toLowerCase()===verdict)) return value;
          return <strong key={c.label} style={{fontWeight:700,color:verdict==="pass"?"#186542":verdict==="fail"?"#a22c35":undefined}}>{value}</strong>;
        })])]}/>}</section>}
    {q.fty&&<MetricSection kind="fty" rows={q.fty.rows}/>}{q.titc&&<MetricSection kind="titc" rows={q.titc.rows}/>}
    {dart&&<section><h3 data-report-build="write" style={weeklyHeading}>eDart/iDart</h3><DartTable dart={dart}/></section>}</>;
}
