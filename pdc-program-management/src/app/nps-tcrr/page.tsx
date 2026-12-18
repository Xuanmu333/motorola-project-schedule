"use client";

import { useEffect, useRef, useState, type ComponentProps } from "react";
import ProjectFilterSidebar from "@/components/ProjectFilterSidebar";
import { NpsComparison, fmt, targetColor } from "./NpsComparison";
import ChartStrip from "./ChartStrip";
import TablePagination from "@/components/TablePagination";
import { markets, npsProjects, type Metric, type Report } from "@/lib/nps-tcrr";

const unique = (items: string[]) => [...new Set(items.filter(Boolean))].sort();

const measures = [
  {label:"TCRR", actual:"actual", goal:"goal"},
  {label:"Remorse", actual:"remorse", goal:"remorseGoal"},
  {label:"Warranty", actual:"warranty", goal:"warrantyGoal"},
] as const;

function productWidth(_row: Report["TCRR"][number], viewport: number) {
  return viewport / Math.min(5, Math.max(1, Math.floor(viewport / 260)));
}

function TcrrChart({ rows }: { rows: Report["TCRR"] }) {
  const values = rows.flatMap(r => measures.flatMap(m => [r[m.actual] ?? 0, r[m.goal] ?? 0]));
  const max = Math.max(1,...values);
  const step = Math.ceil(max/5);
  const ticks = Array.from({length:Math.ceil(max/step)+1}, (_,i)=>i*step);
  const height = (value: number) => value * 144 / ticks[ticks.length-1];
  return <section aria-label="Actual vs goal" className="sticky left-0 p-4 lg:p-5">
    <header className="mb-3 flex flex-wrap items-center gap-4 text-[11px] text-slate-600">
      <h2 className="text-[13px] font-semibold text-[#0B1220]">Product comparison</h2>
      <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-[#376bb9]"/>Actual</span>
      <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-[#b6cbea]"/>Goal</span>
    </header>
    <div className="flex rounded-xl border border-slate-200/80 p-3 text-[10px] tabular-nums text-slate-500">
      <div className="relative mt-5 h-36 w-6 shrink-0">
        {ticks.map(t=><span key={t} className="absolute right-2 translate-y-1/2" style={{bottom:height(t)}}>{t}</span>)}
      </div>
      <ChartStrip rows={rows} groupWidth={productWidth}>
        {(r,_,minWidth)=><div key={r.id} style={{minWidth}} className="flex-1 snap-start text-center not-first:border-l not-first:border-slate-100">
          <div className="relative mt-5 flex justify-around">
            {ticks.map(t=><div key={t} className={`absolute inset-x-0 border-t ${t===0?"border-slate-300":"border-slate-100"}`} style={{bottom:height(t)+22}}/>)}
            {measures.map(m=><div key={m.label}>
              <div className="flex h-36 items-end justify-center">
                {[m.actual,m.goal].map((field,i)=>{
                  const value = r[field];
                  return <div key={field} className="relative w-10">
                    <span className="absolute inset-x-0 bottom-full mb-0.5"><span className="sr-only">{i===0?"Actual":"Goal"}: </span>{fmt(value)}</span>
                    {value !== null && <div className={`mx-auto w-6 rounded-t-[3px] ${i===0?"bg-[#376bb9]":"bg-[#b6cbea]"}`} style={{height:height(value)}}/>}
                  </div>;
                })}
              </div>
              <div className="h-[22px] pt-1.5">{m.label}</div>
            </div>)}
          </div>
          <div className="mt-2 px-2 text-[11px] font-semibold text-slate-700">{r.project || "—"}</div>
          <div className="mx-auto min-h-[2lh] max-w-72 px-3">{r.product}</div>
        </div>}
      </ChartStrip>
    </div>
  </section>;
}

function tcrrPair(value: number | null, goal: number | null) {
  if (value === null || goal === null || value === goal) return [fmt(value), fmt(goal)];
  let actualText = fmt(value), goalText = fmt(goal);
  for (let digits = 3; actualText === goalText && digits <= 8; digits++) {
    actualText = value.toFixed(digits);
    goalText = goal.toFixed(digits);
  }
  return [
    <span key="actual" className={`rounded-md px-1 py-1 font-medium ${targetColor(value < goal)}`}>{actualText}</span>,
    goalText,
  ];
}

function TcrrDetails({ rows }: { rows: Report["TCRR"] }) {
  const [page, setPage] = useState(1);
  const pages = Math.ceil(rows.length / 50);
  const table = useRef<HTMLTableElement>(null);
  function changePage(next: number) {
    setPage(next);
    table.current?.scrollIntoView({block:"start", inline:"nearest"});
  }
  const columns = ["Project", "Product", "Family", "ODM", ...measures.flatMap(m => [m.label, m.label+" Goal"]), "MoM"];
  return <>
    <div className="mb-4 w-min min-w-full px-4 lg:px-5">
      <table ref={table} aria-label="Project by project" className="w-full rounded-xl border border-slate-200/80 border-separate border-spacing-0 whitespace-nowrap text-left text-[12px] tabular-nums text-[#34445e]">
        <thead className="sticky top-0 z-10 bg-[#f5f7fa] text-[11px] text-slate-600"><tr>
          {columns.map((col,i) => <th key={col} className={`px-2 py-3 font-semibold first:sticky first:left-0 first:rounded-tl-xl first:bg-[#f5f7fa] last:rounded-tr-xl ${i>=4?"text-center":""}`}>{col}</th>)}
        </tr></thead>
        <tbody>{rows.slice((page-1)*50,page*50).map(r => {
          const cells = [r.project,r.product,r.group,r.segment,
            ...measures.flatMap(m => tcrrPair(r[m.actual],r[m.goal])),
            r.change === null ? "—" : fmt(r.change,true)+"%"];
          return <tr key={r.id} className="group hover:bg-[#f8faff]">
            {cells.map((cell,i) => <td key={columns[i]} className={`border-t border-slate-100 px-2 py-2.5 first:sticky first:left-0 first:bg-white first:font-medium first:group-hover:bg-[#f8faff] ${i>=4?"text-center":""} ${columns[i]==="Product" ? "min-w-36 max-w-72 whitespace-normal" : ""}`}>{cell || "—"}</td>)}
          </tr>;
        })}</tbody>
      </table>
    </div>
    {pages > 1 && <div className="sticky bottom-0 left-0 z-20">
      <TablePagination compact label="Report pages" pages={pages} page={page} canPrevious={page>1} canNext={page<pages} onPrevious={()=>changePage(page-1)} onNext={()=>changePage(page+1)} />
    </div>}
  </>;
}

function useProjectSelection() {
  const [excluded, setExcluded] = useState(new Set<string>());
  function select(ids: string[], selected: boolean) {
    const next = new Set(excluded);
    for (const id of ids) {
      if (selected) next.delete(id);
      else next.add(id);
    }
    setExcluded(next);
  }
  return {excluded, select};
}

type ComparisonFilters = Pick<ComponentProps<typeof ProjectFilterSidebar>, "facets" | "count"> &
  ReturnType<typeof useProjectSelection> & {
    candidates: {id:string; project:string; subtitle:string; searchText?:string}[];
  };

// Search narrows the picker and its batch actions, never the comparison.
function ComparisonSidebar({candidates, excluded, select, facets, count}: ComparisonFilters) {
  const [query, setQuery] = useState("");
  const normalize = (s: string) => s.toLowerCase().replace(/[\s_-]+/g, "");
  const needle = normalize(query);
  const visible = candidates.filter(p => normalize(p.searchText ?? p.project).includes(needle));
  const allSelected = visible.length > 0 && visible.every(p => !excluded.has(p.id));
  return <ProjectFilterSidebar query={query} setQuery={setQuery} facets={facets}
    candidates={visible} count={count} allVisibleSelected={allSelected}
    toggleFiltered={()=>select(visible.map(p=>p.id), !allSelected)}
    isSelected={id=>!excluded.has(id)}
    toggle={id=>select([id], excluded.has(id))}/>;
}

function NpsResults({ data }: { data: Report["NPS"] }) {
  const [selectedMarkets, setMarkets] = useState<string[]>([]);
  const [years, setYears] = useState<string[]>([]);
  const {excluded, select} = useProjectSelection();
  const columns = markets.filter(m => !selectedMarkets.length || selectedMarkets.includes(m));
  const candidates = npsProjects(data).filter(p =>
    (!years.length || years.includes(p.date.slice(0,4))) &&
    columns.some(m => p.readings.has(m)));
  const projects = candidates.filter(p => !excluded.has(String(p.id)));
  const options = (values: string[]) => values.map(value => ({value,label:value}));
  return <div className="flex min-h-0 flex-1 flex-col overflow-hidden sm:flex-row">
    <ComparisonSidebar excluded={excluded} select={select}
      facets={[
        {label:"Market", values:selectedMarkets, change:setMarkets, options:options(markets)},
        {label:"SA Year", values:years, change:setYears, options:options(unique(data.map(r=>r.segment)).reverse())},
      ]}
      candidates={candidates.map(p => ({id:String(p.id), project:p.product,
        subtitle:[p.date, ...p.readings.keys()].filter(Boolean).join(" · ")}))}
      count={projects.length}/>
    {projects.length ? <NpsComparison key={JSON.stringify([columns, projects.map(p=>p.id)])} projects={projects} columns={columns}/> :
      <p className="m-auto p-6 text-center text-xs text-slate-500">{candidates.length ? "Select projects to compare." : "No projects match these filters."}</p>}
  </div>;
}

function TcrrResults({ data }: { data: Report["TCRR"] }) {
  const [families, setFamilies] = useState<string[]>([]);
  const [odms, setOdms] = useState<string[]>([]);
  const {excluded, select} = useProjectSelection();
  const filtered = data.filter(r =>
    (!families.length || families.includes(r.group)) && (!odms.length || odms.includes(r.segment)))
    .sort((a,b) => a.gap === null ? Number(b.gap !== null) : b.gap === null ? -1 : b.gap-a.gap);
  const projectId = (r: Report["TCRR"][number]) => r.project || "product:"+r.id;
  const byProject = new Map<string, Report["TCRR"]>();
  for (const row of filtered) {
    const id = projectId(row);
    const records = byProject.get(id);
    if (records) records.push(row);
    else byProject.set(id,[row]);
  }
  const candidates = Array.from(byProject, ([id, records]) => ({
    id, project:records[0].project || records[0].product,
    searchText: records.map(r => r.project+" "+r.product).join("\n"),
    subtitle: records.length > 1 ? records.length+" products" : [records[0].group, records[0].segment].filter(Boolean).join(" · "),
  }));
  const rows = filtered.filter(r => !excluded.has(projectId(r)));
  const count = candidates.filter(p => !excluded.has(p.id)).length;
  const options = (values:string[]) => unique(values).map(value=>({value,label:value}));
  return <div className="flex min-h-0 flex-1 flex-col overflow-hidden sm:flex-row">
    <ComparisonSidebar excluded={excluded} select={select}
      facets={[
        {label:"Product Family", values:families, change:setFamilies, options:options(data.map(r=>r.group))},
        {label:"ODM", values:odms, change:setOdms, options:options(data.map(r=>r.segment))},
      ]}
      candidates={candidates} count={count}/>
    {rows.length ? <div key={rows.map(r=>r.id).join(",")} className="workspace-scroll-region overscroll-contain [scrollbar-width:thin]">
      <TcrrChart rows={rows} />
      <h2 className="sticky left-4 mb-3 w-fit text-[13px] font-semibold lg:left-5">Project by project <span className="ml-2 text-xs font-normal text-slate-500">{count} {count === 1 ? "project" : "projects"} · {rows.length} {rows.length === 1 ? "record" : "records"}</span></h2>
      <TcrrDetails rows={rows} />
    </div> : <p className="m-auto p-6 text-center text-xs text-slate-500">{candidates.length ? "Select projects to compare." : "No projects match these filters."}</p>}
  </div>;
}

export default function NpsTcrrPage() {
  const [metric, setMetric] = useState<Metric>("NPS");
  const [data, setData] = useState<Report>();
  const [error, setError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/nps-tcrr", { signal:controller.signal, cache:"no-store" })
      .then(res => { if (!res.ok) throw Error(); return res.json(); })
      .then(setData).catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, []);
  return <div className="workspace-page-frame">
    <section className="workspace-content-surface overflow-hidden">
      <header className="workspace-fixed-header flex gap-1 border-b border-black/[0.06] px-4 pt-3 sm:px-6 lg:px-8">
        {(["NPS","TCRR"] as const).map(name => <button type="button" key={name} aria-pressed={metric===name} onClick={()=>setMetric(name)}
          className={`relative cursor-pointer px-4 pb-4 pt-2 text-[13px] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-blue-100 ${metric===name?"text-[#0B1220]":"text-[#8794AA] hover:text-[#3D4A63]"}`}>
          {name}{metric===name && <span className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-[#0066FF]"/>}
        </button>)}
      </header>
      {data ? metric === "NPS" ? <NpsResults data={data.NPS} /> : <TcrrResults data={data.TCRR} /> :
        <div role="status" className="m-auto p-6 text-sm text-slate-500">{error ? <>Unable to load report. <button className="cursor-pointer text-blue-600" onClick={()=>window.location.reload()}>Retry</button></> : "Loading report…"}</div>}
    </section>
  </div>;
}
