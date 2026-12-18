import { Fragment, useMemo, useRef, useState } from "react";
import ChartStrip from "./ChartStrip";
import TablePagination from "@/components/TablePagination";
import { type npsProjects, score, type NpsRow } from "@/lib/nps-tcrr";

export const fmt = (n: number | null, signed = false) => {
  if (n === null) return "—";
  if (n !== 0 && Math.abs(n) < 0.005) return n < 0 ? "−<0.01" : "+<0.01";
  return (signed && n > 0 ? "+" : "") + n.toFixed(2);
};

export function targetColor(met: boolean) {
  return met ? "bg-[#e8f6ef] text-[#216747]" : "bg-[#fceeed] text-[#aa4438]";
}

export function NpsComparison({ projects, columns }: { projects: ReturnType<typeof npsProjects>; columns: string[] }) {
  const [page, setPage] = useState(1);
  const tableSection = useRef<HTMLElement>(null);
  const pages = Math.ceil(projects.length / 50);
  const rows = useMemo(() => projects.flatMap(project => columns.flatMap(name => project.readings.get(name) ?? [])), [projects, columns]);
  const {scored, met} = score("NPS", rows.map(r=>r.gap));
  function changePage(next: number) {
    setPage(next);
    tableSection.current?.scrollIntoView({block:"start"});
  }
  return <div className="workspace-scroll-region overscroll-contain [scrollbar-width:thin]">
    <section aria-label="Market comparison" className="sticky left-0 space-y-3 p-4 lg:p-5">
      <header className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <h2 className="text-[13px] font-semibold">Market comparison</h2>
        <div className="flex items-center gap-3 text-[11px] text-slate-600">
          {series.map(s=><span key={s.key} className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{background:s.color}}/>{s.label}</span>)}
        </div>
        <span className="text-[11px] text-slate-500">{scored ? `Gap = D30 − Target · ${met} of ${scored} on target` : "No comparable targets"}</span>
      </header>
      <MarketChart rows={rows}/>
    </section>
    <section ref={tableSection} className="w-max min-w-full px-4 pb-4 lg:px-5">
      <h2 className="sticky left-4 mb-3 w-fit text-[13px] font-semibold lg:left-5">Project comparison <span className="ml-2 text-xs font-normal text-slate-500">{projects.length} projects</span></h2>
      <div className="rounded-xl border border-slate-200/80">
        <table aria-label="Project comparison" className="w-full border-separate border-spacing-0 text-center text-[11px] tabular-nums text-[#34445e]">
          <thead className="sticky top-0 z-10 bg-[#f5f7fa]">
            <tr>
              <th rowSpan={2} className="sticky left-0 z-10 min-w-36 bg-[#f5f7fa] px-3 text-left font-semibold">Project <span className="block font-normal text-slate-500">SA date</span></th>
              {columns.map(name=><th key={name} colSpan={series.length} scope="colgroup" className="border-l border-slate-200 bg-[#eef3fa] py-2 font-semibold">{name}</th>)}
            </tr>
            <tr>{columns.map(name=>series.map(f=><th key={name+f.key} scope="col" className={`min-w-[52px] bg-[#f5f7fa] px-1 py-2 font-medium ${f===series[0]?"border-l border-slate-200":""}`}>{f.label}</th>))}</tr>
          </thead>
          <tbody>{projects.slice((page-1)*50,page*50).map(({id,product,date,readings})=>
            <tr key={id} className="group hover:bg-slate-50">
              <th scope="row" className="sticky left-0 border-t border-slate-100 bg-white px-3 py-1.5 text-left font-medium group-hover:bg-slate-50">{product}<span className="block text-[10px] font-normal text-slate-500">{date || "—"}</span></th>
              {columns.map(name=><Fragment key={name}>{series.map((f,i)=>{
                const reading = readings.get(name);
                const value = reading?.[f.key] ?? null;
                const target = reading?.goal ?? null;
                return <td key={f.key} className={`border-t border-slate-100 px-0.5 ${i===0?"border-l border-l-slate-200":""}`}>
                  {value === null ? <span className="text-slate-300">—</span> : f.key === "actual" && target !== null ?
                    <span className={`relative rounded-md px-1 py-1 font-medium ${targetColor(value >= target)}`}>
                      {fmt(value)}<span className="sr-only">{value >= target ? " On target" : " Off target"}</span>
                    </span> : fmt(value)}
                </td>;
              })}</Fragment>)}
            </tr>)}</tbody>
        </table>
      </div>
    </section>
    {pages>1 && <div className="sticky bottom-0 left-0 z-20">
      <TablePagination compact label="Comparison pages" pages={pages} page={page} canPrevious={page>1} canNext={page<pages} onPrevious={()=>changePage(page-1)} onNext={()=>changePage(page+1)}/>
    </div>}
  </div>;
}

const series = [
  {key:"early", label:"D2", color:"#a7c8f5"},
  {key:"actual", label:"D30", color:"#376bb9"},
  {key:"goal", label:"Target", color:"#626e83"},
] as const;

const barStep = 54;
const width = series.length * barStep;
const marketWidth = () => width + 4;

function MarketChart({rows}: {rows:NpsRow[]}) {
  const values = rows.flatMap(r=>series.map(s=>r[s.key] ?? 0));
  const min = Math.floor(Math.min(0,...values)/20)*20;
  const max = Math.ceil(Math.max(20,...values)/20)*20;
  const step = 20 * Math.ceil((max - min) / 120);
  const firstTick = Math.ceil(min / step) * step;
  const ticks = Array.from({length:Math.floor((max-firstTick)/step)+1},(_,i)=>firstTick+i*step);
  const y = (value:number) => 52 + 146*(max-value)/(max-min);
  const zero = y(0);
  return <div className="flex rounded-xl border border-slate-200/80 p-3 text-[10px] tabular-nums text-slate-500">
    <div className="relative w-10 shrink-0">{ticks.map(t=><span key={t} className="absolute right-1 -translate-y-1/2" style={{top:y(t)}}>{t}</span>)}</div>
    <ChartStrip rows={rows} groupWidth={marketWidth}>
      {(row,index,minWidth)=>{
        const startProject = index > 0 && row.sourceRow !== rows[index-1].sourceRow;
        const color = (row.gap ?? 0) >= 0 ? "#216747" : "#aa4438";
        const d30 = y(Math.max(0,row.actual ?? 0));
        const target = y(Math.max(0,row.goal ?? 0));
        const top = Math.min(d30,target)-33;
        return <div key={row.id} className={`min-h-[268px] flex-1 text-center ${startProject ? "border-l border-slate-100" : ""}`} style={{minWidth}}>
          <div className="relative flex justify-center">
            {ticks.map(t=><div key={t} className={`absolute inset-x-0 border-t ${t===0?"border-slate-300":"border-slate-100"}`} style={{top:y(t)}} />)}
            <svg width={width} height={220} className="relative" role="img"
              aria-label={row.product+", "+row.group+", "+series.map(f=>f.label+": "+fmt(row[f.key])).join(", ")+(row.gap===null ? "" : ", Gap: "+fmt(row.gap,true))}>
              {series.map((s,i)=>{
                const value = row[s.key];
                const x = (i+0.5)*barStep;
                const end = y(value ?? 0);
                return <g key={s.key}>
                  {value !== null && <rect x={x-15} y={Math.min(zero,end)} width={30} height={Math.abs(zero-end)} rx={3} fill={s.color}/>}
                  <text x={x} y={end+(value!==null && value<0 ? 13 : -5)} fill="currentColor" textAnchor="middle">{fmt(value)}</text>
                </g>;
              })}
              {row.gap !== null && row.actual !== null && row.goal !== null && <g transform={`translate(${width-barStep} 0)`}>
                <path d={`M${-barStep/2} ${d30-(row.actual<0?2:18)} V${top} H${barStep/2} V${target-(row.goal<0?2:18)}`} stroke={color} strokeOpacity={0.65} fill="none" strokeLinejoin="round"/>
                <rect x={-23} y={top-10} width={46} height={20} rx={6} fill={row.gap>=0?"#e8f6ef":"#fceeed"}/>
                <text y={top} textAnchor="middle" dy="0.35em" fill={color} fontWeight="600">{fmt(row.gap,true)}</text>
              </g>}
            </svg>
          </div>
          <div className="px-1 text-[11px] font-medium text-slate-700">{row.product}</div>
          <div><span className="font-semibold">{row.group}</span>{row.date && " · "+row.date}</div>
        </div>;
      }}
    </ChartStrip>
  </div>;
}
