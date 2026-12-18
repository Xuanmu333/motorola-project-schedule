import {Fragment, useState} from "react";
import type {SeGeneration,SeMetric,SeProduct} from "@/lib/se-data";
import {isDisplayMetric,trendLanes,trendReading,trendTicks} from "@/lib/se-trends";
import {drawingValue} from "./phone-parts";

const series=["previous","latest"] as const;
const colors={previous:"#253246",latest:"#c43142"};
const format=(n:number)=>n.toLocaleString("en-US",{maximumSignificantDigits:7});
function Mark({x,y,color,glass}:{x:number;y:number;color:string;glass?:string}){
  if(glass==="2D")return <path d={`M ${x} ${y-4} l 4 4 -4 4 -4 -4 Z`} stroke={color} fill="white" strokeWidth="1.6"/>;
  if(glass&&!["2.5D","4C"].includes(glass))return <rect x={x-3} y={y-3} width="6" height="6" stroke={color} fill="white"/>;
  return <circle cx={x} cy={y} r="3.5" stroke={color} fill={glass==="2.5D"?"white":color} strokeWidth="1.5"/>;
}

export default function ComponentTrend({generations,products,metric}:{generations:SeGeneration[];products:SeProduct[];metric:SeMetric}){
  const [selection,setSelection]=useState("");
  const lanes=trendLanes(generations,products).map(l=>({...l,id:l.column+":"+l.brand,
    before:trendReading(l.previous,metric),after:trendReading(l.latest,metric)}));
  const display=isDisplayMetric(metric.key),categorical=!display&&metric.kind==="text",unit=display?"in":metric.unit;
  const readings=lanes.flatMap(l=>[l.before,l.after]).filter(r=>r!==null);
  const categories=[...new Set(readings.flatMap(r=>r.category===null?[]:[r.category]))].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
  const ticks=trendTicks(readings.flatMap(r=>r.low===null?[]:[r.low,r.high]));
  const bands:{label:string;start:number;end:number}[]=[];
  lanes.forEach((l,i)=>{
    const label=[l.brand,l.family].filter(Boolean).join(" "),last=bands.at(-1);
    if(last?.label===label)last.end=i;else bands.push({label,start:i,end:i});
  });
  const selected=lanes.find(l=>l.id===selection)??lanes.find(l=>l.before&&l.after)??lanes.find(l=>l.before||l.after);
  const left=Math.max(49,...categories.map(v=>Math.min(180,v.length*7+15))),top=22,step=29;
  const height=categorical?Math.max(95,18*(categories.length-1)):145;
  const bottom=top+height,width=left+lanes.length*step+12;
  const label=(l:typeof lanes[number])=>[...new Set([l.previous?.name,l.latest?.name].filter(Boolean))].join(" / ");
  const labelHeight=Math.max(60,...lanes.map(l=>label(l).length*5.35+12));
  const x=(i:number)=>left+(i+.5)*step;
  const y=(v:number)=>ticks.length<2?top+height/2:bottom-(v-ticks[0])/(ticks[ticks.length-1]-ticks[0])*height;
  const cy=(v:string)=>categories.length<2?top+height/2:top+categories.indexOf(v)*height/(categories.length-1);
  const hasPrevious=generations.length>1;
  const genLabel=(n:number)=>`Gen ${String(n).padStart(2,"0")}`;
  const describe=(p:SeProduct|undefined,r:ReturnType<typeof trendReading>)=>!p?"No model":p.name+" · "+(r?drawingValue(r.raw,unit):"Not recorded")+(display&&p.specs.cg_type?" · "+p.specs.cg_type+" CG":"");
  const {before,after}=selected??{};
  const delta=before?.low!=null&&after?.low!=null&&before.low===before.high&&after.low===after.high?after.low-before.low:null;
  const change=delta!==null?(delta>0?"+":"")+format(delta)+(unit==="%"?" pp":unit?" "+unit:""):
    before?.category&&after?.category?(before.category===after.category?"Unchanged":before.category+" → "+after.category):null;

  return <figure className="se-trend" aria-label="Brand and generation trends">
    <figcaption><div><span className="se-code">Generation comparison</span><h3>{display?"Display dimension":metric.label}{unit&&<small> ({unit})</small>}</h3></div>
      <div className={"se-trend-legend"+(categorical?" categories":"")}>{generations.length>0&&<span><i className="latest"/>{genLabel(generations.length)}</span>}
        {hasPrevious&&<span><i/>{genLabel(generations.length-1)}</span>}</div></figcaption>
    {display&&<p className="se-trend-key"><b>◇</b> 2D CG <b>○</b> 2.5D CG <b>●</b> 4C CG{lanes.some(l=>series.some(s=>l[s]?.specs.display_inch&&!["2D","2.5D","4C"].includes(l[s]?.specs.cg_type??"")))&&<> <b>□</b> Other / unrecorded CG</>}</p>}
    {!readings.length?<p className="se-trend-note">No recorded values to plot for {hasPrevious?"these generations":"this generation"}.</p>:<>
      <div className="se-trend-scroll" role="region" aria-label="Compare models across brands" tabIndex={0}>
        <svg className="se-trend-plot" viewBox={`0 0 ${width} ${bottom+labelHeight+30}`} style={{minWidth:width*.93,maxWidth:width*1.35}} aria-label={categorical?"Recorded categories by model pair":"Measured values by model pair"}>
          {bands.map((b,i)=><g key={b.start}>{i%2===1&&<rect x={left+b.start*step} y={top-10} width={(b.end-b.start+1)*step} height={bottom+labelHeight-top+32} fill="#f7f9fc"/>}
            <line x1={left+b.start*step} x2={left+b.start*step} y1={top-10} y2={bottom+labelHeight+18} stroke="#dce2ea" strokeDasharray="2 4"/>
            <text x={left+(b.start+b.end+1)*step/2} y={bottom+labelHeight+14} textAnchor="middle" className="se-trend-brand">{b.label}</text></g>)}
          {selected&&<rect x={left+lanes.indexOf(selected)*step} y={top-10} width={step} height={height+20} fill="#1767be" opacity=".065"/>}
          {(categorical?categories.map(v=>({v,h:cy(v)})):ticks.map(n=>({v:format(n),h:y(n)}))).map(({v,h})=><g key={v}><line x1={left} x2={width-7} y1={h} y2={h} stroke="#dde3eb"/><text x={left-8} y={h+3} textAnchor="end">{v}</text></g>)}
          {series.map(s=>{
            const latest=s==="latest",offset=latest?2.5:-2.5,color=colors[s];
            const points=lanes.map(l=>latest?l.after:l.before);
            return <g key={s}>{!categorical&&bands.map(b=>{
              let path="",join=false;
              for(let i=b.start;i<=b.end;i++){const r=points[i];if(r?.low==null||r.low!==r.high){join=false;continue;}
                path+=(join?" L":" M")+(x(i)+offset)+" "+y(r.low);join=true;}
              return <path key={b.start} d={path} fill="none" stroke={color} strokeWidth="2" strokeDasharray={latest?"2 4":undefined} strokeLinecap="round"/>;
            })}{points.map((r,i)=>{
              if(!r)return null;
              const px=x(i)+offset;
              if(r.low!==null&&r.high!==r.low)return <path key={i} d={`M${px-3} ${y(r.high)}h6m-3 0V${y(r.low)}m-3 0h6`} fill="none" stroke={color} strokeWidth="2"/>;
              return <Mark key={i} x={px} y={r.category!==null?cy(r.category):y(r.low)} color={color} glass={display?(lanes[i][s]?.specs.cg_type||"unknown"):undefined}/>;
            })}</g>;
          })}
          {lanes.map((l,i)=><Fragment key={l.id}><text transform={`translate(${x(i)+3} ${bottom+13}) rotate(-90)`} textAnchor="end">{label(l)}</text>
            <rect className="se-trend-target" x={left+i*step} y={top-10} width={step} height={height+labelHeight+12} fill="transparent" role="button"
              aria-label={l.brand+" · "+label(l)} aria-pressed={l===selected} tabIndex={l===selected?0:-1}
              onClick={()=>setSelection(l.id)} onFocus={()=>setSelection(l.id)} onKeyDown={e=>{
                if(e.key==="Enter"||e.key===" "){e.preventDefault();setSelection(l.id);return;}
                const next=e.key==="ArrowLeft"?i-1:e.key==="ArrowRight"?i+1:e.key==="Home"?0:e.key==="End"?lanes.length-1:-1;
                if(next<0||next>=lanes.length)return;e.preventDefault();e.currentTarget.ownerSVGElement?.querySelectorAll<SVGRectElement>(".se-trend-target")[next]?.focus();
              }}/></Fragment>)}
        </svg>
      </div>
      {selected&&<div className="se-trend-detail" aria-live="polite"><strong>{selected.brand}</strong>
        {hasPrevious&&<span>{genLabel(generations.length-1)} <b>{describe(selected.previous,selected.before)}</b></span>}
        <span>{genLabel(generations.length)} <b>{describe(selected.latest,selected.after)}</b></span>{hasPrevious&&change&&<span>Change <b>{change}</b></span>}</div>}
      <p className="se-trend-note">Select a model pair to inspect its values. {categorical?"Each row is a category, not a numeric rank.":"Gaps indicate missing readings."}</p>
    </>}
  </figure>;
}
