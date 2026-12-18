import {useLayoutEffect,useRef,useState,type ReactNode} from "react";
import TablePagination from "./TablePagination";

const PAGE_SIZE=50;

export default function ThermalRecordPages<T>({rows,filterKey,label="Thermal MDU30 record pages",children}:{rows:T[];filterKey:string;label?:string;children:(rows:T[],offset:number)=>ReactNode}){
  const [cursor,setCursor]=useState({filterKey,page:1});
  if(cursor.filterKey!==filterKey)setCursor({filterKey,page:1});
  const pages=Math.max(1,Math.ceil(rows.length/PAGE_SIZE));
  const page=cursor.filterKey===filterKey?Math.min(cursor.page,pages):1;
  const offset=(page-1)*PAGE_SIZE;
  const scroll=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{if(scroll.current)scroll.current.scrollTop=0;},[page,filterKey]);
  return <>
    <div ref={scroll} className="workspace-scroll-region">{children(rows.slice(offset,offset+PAGE_SIZE),offset)}</div>
    {pages>1&&<TablePagination compact label={label} page={page} pages={pages} canPrevious={page>1} canNext={page<pages} onPrevious={()=>setCursor({filterKey,page:page-1})} onNext={()=>setCursor({filterKey,page:page+1})}/>}
  </>;
}
