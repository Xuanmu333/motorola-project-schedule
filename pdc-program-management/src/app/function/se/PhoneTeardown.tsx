"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowsOutCardinal, ArrowCounterClockwise, Stack, Cube, BoundingBox, ArrowsClockwise } from "@phosphor-icons/react";

import AppleSelect from "@/components/AppleSelect";
import { inspectionParts } from "./phone-parts";

const modes=[["Exploded",Stack],["Assembled",Cube],["Isolated",BoundingBox]] as const;
type Mode=typeof modes[number][0];
type Stage=ReturnType<typeof import("./phone-stage").startStage>;
export default function PhoneTeardown({active,choose,capacity,index,selectedId,mode,setMode,reading,model}:{
  active:string; choose:(id:string,append?:boolean)=>void; selectedId:string; capacity:string; index:string; mode: Mode; setMode:(m:Mode)=>void;
  reading?:{key:string;label:string;value:string}; model:string;
}) {
  const [reset,setReset]=useState(false), [multi,setMulti]=useState(false);
  const [turn,setTurn]=useState(()=>typeof window!=="undefined" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const part=inspectionParts.find(p=>p.id===selectedId);
  const field=reading?.key;
  const [status,setStatus]=useState<"loading"|"ready"|"unavailable">("loading");
  const canvas=useRef<HTMLCanvasElement>(null),marker=useRef<HTMLSpanElement>(null),stage=useRef<Stage|null>(null);
  const cellCapacity=useRef(capacity);
  useEffect(()=>{cellCapacity.current=capacity;stage.current?.setCapacity(capacity);},[capacity]);
  const current=useRef({mode,active,selectedId,reset,turn,choose,multi,setMode,field});
  useEffect(()=>{current.current={mode,active,selectedId,reset,turn,choose,multi,setMode,field};stage.current?.update(mode,active,selectedId,reset,turn,field);},[mode,active,selectedId,reset,turn,choose,multi,setMode,field]);
  useEffect(()=>{
    let cancelled=false;const el=canvas.current!;
    const lost=()=>{if(!cancelled)setStatus("unavailable");};
    el.addEventListener("webglcontextlost",lost);
    import("./phone-stage").then(({startStage})=>{
      if(cancelled)return;
      const s=startStage(el,marker.current!,cellCapacity.current,(_m:string,id:string)=>{current.current.choose(id,current.current.multi);if(!current.current.multi)current.current.setMode("Isolated");});
      stage.current=s;s.update(current.current.mode,current.current.active,current.current.selectedId,current.current.reset,current.current.turn,current.current.field);setStatus("ready");
    }).catch(lost);
    return ()=>{cancelled=true;el.removeEventListener("webglcontextlost",lost);stage.current?.dispose();stage.current=null;};
  },[]);
  const showFace=(view:string)=>{setTurn(false);stage.current?.face(view);};
  return <figure className="se-figure">
    <div className="se-plate"><span className="se-code"><i/> EDGE 2026 / REFERENCE ASSEMBLY</span><span className="se-code se-faint">INTERNALS ILLUSTRATIVE · NOT TO SCALE</span></div>
    <div className="se-viewport" data-status={status}>
      <canvas onPointerDown={()=>setTurn(false)} onKeyDown={()=>setTurn(false)} ref={canvas} tabIndex={status==="ready"?0:-1} aria-label="3D phone assembly. Drag or use arrow keys to rotate. Home resets the view."/>
      <div className="se-leaders" aria-hidden="true">{["Display stack","Mid-frame","Main PCB"].map(l=><span key={l} hidden>{l}</span>)}</div>
      <span ref={marker} className="se-pin" hidden aria-hidden="true">{part?.name??index}</span>
      <svg className="se-drawing-line" aria-hidden="true"><path/><circle r="3"/><line/></svg>
      {part&&<div className="se-callout"><small>{model}</small><strong>{reading?.label??part.name}</strong><span>{reading?.value??"No source reading"}</span></div>}
      {status==="unavailable" && <div className="se-nogpu">Reference view · 3D unavailable on this device</div>}
    </div>
    <figcaption className="se-figure-foot"><span><ArrowsOutCardinal size={14}/> {status==="ready"?"Drag to orbit · Click a part to inspect and compare":"Reference assembly"}</span>
      <span>{mode==="Assembled"&&status==="ready"&&<>
        <button type="button" onClick={()=>showFace("Front")}>Front</button>
        <button type="button" onClick={()=>showFace("Side")}>Side</button>
        <button type="button" onClick={()=>showFace("Back")}>Back</button>
      </>}<button type="button" disabled={status!=="ready"} aria-pressed={turn} onClick={()=>setTurn(!turn)}><ArrowsClockwise size={14}/>{turn?"Pause turntable":"Turntable"}</button>
      <button type="button" disabled={status!=="ready"} onClick={()=>{setTurn(false);setReset(!reset);}}><ArrowCounterClockwise size={14}/> Reset view</button></span></figcaption>
    <div className="se-cad-part"><div><span className="se-code">CAD REFERENCE PART</span><p>{part?.material|| (part?"Material not specified in drawing":"Select a callout to inspect its geometry")}</p></div>
      <AppleSelect ariaLabel="CAD reference part" value={selectedId} className="h-8 w-full" options={[{value:"",label:"Whole module"},...inspectionParts.map(p=>({value:p.id,label:p.name}))]}
        onChange={id=>{setTurn(false);choose(id,multi);setMode(id==="device"?"Assembled":id&&!multi?"Isolated":"Exploded");}}/>
    </div>
    <div className="se-modes"><button type="button" aria-pressed={multi} onClick={()=>{setMulti(!multi);if(!multi)setMode("Exploded");}}>Multi-select</button><div>{modes.map(([m,Icon])=><button type="button" key={m} aria-pressed={mode===m} disabled={status!=="ready"||(selectedId==="device"&&m==="Isolated")} onClick={()=>setMode(m)}><Icon size={15}/>{m}</button>)}</div></div>
  </figure>;
}
