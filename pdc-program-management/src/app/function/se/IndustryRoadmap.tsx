import Image from "next/image";
import { useMemo, useState } from "react";
import TablePagination from "@/components/TablePagination";
import WorkspaceEditActions from "@/components/WorkspaceEditActions";
import type { SeBenchmarkData } from "@/lib/se-data";
import IndustryProductPanel from "./IndustryProductPanel";
import { industryRoadmap } from "@/lib/se-industry-roadmap";

const brandLogos = new Set(["samsung","huawei","honor","xiaomi","oppo","vivo","apple"]);
const months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

function BrandMark({brand}:{brand:string}) {
  const slug=brand.trim().toLowerCase();
  if(brandLogos.has(slug))return <Image className="se-brand-mark" src={`/se/brands/${slug}.svg`} width={86} height={30} alt={brand} unoptimized/>;
  return <span className="se-brand-fallback" role="img" aria-label={brand}>{brand.slice(0,2).toUpperCase()}</span>;
}

export default function IndustryRoadmap({data,canEdit,onSaved}:{data:SeBenchmarkData;canEdit:boolean;onSaved:(data:SeBenchmarkData)=>void}) {
  const {products}=data;
  const [selection,setSelection]=useState<string|null>(null);
  const [editing,setEditing]=useState(false);
  const {brands,years,undated}=useMemo(()=>industryRoadmap(products),[products]);
  const [page,setPage]=useState(1),pages=Math.ceil(brands.size/50);
  const columns=years.flatMap(y=>y.months);
  if(undated)columns.push("");
  return <section className="se-launch-sheet" aria-label="Industry launch roadmap">
    {!products.length?<p className="p-5 text-sm">No products available.</p>:
    <div className="se-launch-scroll" role="region" aria-label="Product launches by brand and month" tabIndex={0}>
      <table className="se-launch-grid"><caption className="sr-only">Product launches by brand and launch month</caption>
        <thead>
          <tr><th scope="col" rowSpan={2} className="se-launch-corner">Brand</th>
            {years.map(y=><th scope="colgroup" colSpan={y.months.length} key={y.year} className="se-launch-year"><span>{y.year}</span></th>)}
            {!!undated&&<th scope="col" rowSpan={2}>Launch month not recorded</th>}
          </tr>
          <tr>{years.flatMap(y=>y.months.map(m=><th scope="col" key={m}><time dateTime={m} aria-label={m}>{months[Number(m.slice(5))-1]}</time></th>))}</tr>
        </thead>
        <tbody>{[...brands].slice((page-1)*50,page*50).map(([brand,launches])=><tr key={brand}>
          <th scope="row"><BrandMark brand={brand}/></th>
          {columns.map(m=><td key={m}>{launches.has(m)&&<ul>{launches.get(m)!.map(p=><li key={p.id}><button type="button" aria-haspopup="dialog" onClick={()=>setSelection(p.id)}>{p.name}</button></li>)}</ul>}</td>)}
        </tr>)}</tbody>
      </table>
    </div>}
    {pages>1&&<TablePagination compact label="Industry roadmap brand pages" page={page} pages={pages} canPrevious={page>1} canNext={page<pages} onPrevious={()=>setPage(page-1)} onNext={()=>setPage(page+1)}/>}
    {canEdit&&selection===null&&<WorkspaceEditActions editing={editing} busy={false} count={0} onPrimary={()=>setEditing(!editing)} onDiscard={()=>setEditing(false)} actions={[{label:"Add product",run:()=>setSelection("new")}]}/>}
    {selection!==null&&<IndustryProductPanel key={selection} product={products.find(p=>p.id===selection)} data={data} canEdit={canEdit} close={()=>setSelection(null)} saved={(next,id)=>{onSaved(next);setSelection(id);}}/>}
  </section>;
}
