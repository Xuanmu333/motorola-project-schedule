import {useLayoutEffect, useRef, useState, type RefObject} from "react";
import {cloneWeeklyReport} from "./WeeklyReportBuild";

type Props={source:RefObject<HTMLDivElement|null>;draft:RefObject<HTMLDivElement|null>};
const colors=["#263746","#ffffff","#64748b","#bb2255","#e85d04","#fde047","#198754","#147aca","#5145cd","#fff099","#fbcfe8","#bfdbfe"];
const control="inline-flex h-8 items-center justify-center rounded border border-slate-200 bg-white px-2 text-xs leading-none hover:bg-slate-50";
function ColorMenu({label,initial,apply}:{label:string;initial:string;apply:(color:string)=>void}){
  const menu=useRef<HTMLDetailsElement>(null);
  const [value,setValue]=useState(initial);
  function choose(color:string){apply(color);setValue(color);if(menu.current)menu.current.open=false;}
  return <details ref={menu} name="weekly-palette" className="relative">
    <summary aria-label={label} title={label} className={control+" cursor-pointer list-none gap-1"}>{label}<i className="h-3 w-3 rounded-sm border border-black/15" style={{backgroundColor:value}}/></summary>
    <div className="absolute right-0 top-full z-10 mt-1 w-44 rounded-lg border border-slate-200 bg-white p-2 shadow-lg">
      <div className="grid grid-cols-6 gap-1">{colors.map(c=><button type="button" key={c} aria-label={label+" "+c} title={c} style={{backgroundColor:c}} className="h-5 rounded border border-black/15" onClick={()=>choose(c)}/>)}</div>
      <form className="mt-2 flex gap-1" onSubmit={e=>{e.preventDefault();const v=String(new FormData(e.currentTarget).get("hex")).trim();if(/^#?[0-9a-f]{6}$/i.test(v))choose("#"+v.replace("#",""));}}>
        <input aria-label={label+" hex"} name="hex" placeholder="#RRGGBB" required pattern="#?[0-9A-Fa-f]{6}" className="min-w-0 flex-1 rounded border px-1"/><button className={control}>Apply</button>
      </form>
    </div>
  </details>;
}
export default function WeeklyDownloadEditor({source,draft}:Props){
  const selection=useRef<Range|null>(null);
  const toolbar=useRef<HTMLDivElement>(null);
  const [position,setPosition]=useState<{left:number;top:number}|null>(null);
  useLayoutEffect(()=>{
    const host=draft.current;
    if(!host||!source.current)return;
    const copy=cloneWeeklyReport(source.current);
    copy.querySelectorAll("svg,img,button").forEach(el=>el.setAttribute("contenteditable","false"));
    host.replaceChildren(...Array.from(copy.childNodes));
    const continueBullet=(event:InputEvent)=>{
      if(event.inputType!=="insertParagraph"||event.isComposing||!event.cancelable)return;
      const s=window.getSelection();
      if(!s?.rangeCount||!s.isCollapsed)return;
      const caret=s.getRangeAt(0),node=caret.startContainer;
      const el=node instanceof HTMLElement?node:node.parentElement;
      const paragraph=el?.closest("p"),item=paragraph?.parentElement;
      if(!paragraph||!item?.matches("[data-weekly-summary] ul > li")||!host.contains(item)||!paragraph.textContent?.trim())return;
      const tail=caret.cloneRange();tail.setEnd(paragraph,paragraph.childNodes.length);
      if(tail.toString()||tail.cloneContents().querySelector("br"))return;
      event.preventDefault();
      const next=document.createElement("li"),line=document.createElement("p");
      line.append(document.createElement("br"));next.append(line);item.after(next);
      s.collapse(line,0);
    };
    host.addEventListener("beforeinput",continueBullet);
    const remember=()=>{
      const s=window.getSelection();
      if(s?.rangeCount&&!s.isCollapsed&&s.toString().trim()&&host.contains(s.anchorNode)&&host.contains(s.focusNode)){
        const r=s.getRangeAt(0);selection.current=r.cloneRange();
        const rect=r.getBoundingClientRect();
        setPosition({left:Math.max(8,Math.min(rect.left,window.innerWidth-368)),top:rect.top>=52?rect.top-48:rect.bottom+6});
      }else if(!toolbar.current?.contains(document.activeElement)){selection.current=null;setPosition(null);}
    };
    const dismiss=(e:PointerEvent)=>{if(!toolbar.current?.contains(e.target as Node)){selection.current=null;setPosition(null);}};
    document.addEventListener("selectionchange",remember);
    document.addEventListener("pointerdown",dismiss);
    window.addEventListener("scroll",remember,true);
    return ()=>{host.removeEventListener("beforeinput",continueBullet);document.removeEventListener("selectionchange",remember);document.removeEventListener("pointerdown",dismiss);window.removeEventListener("scroll",remember,true);selection.current=null;host.replaceChildren();};
  },[source,draft]);
  function command(name:string,value?:string){
    const r=selection.current;if(!r||!draft.current?.contains(r.commonAncestorContainer))return;
    draft.current.focus({preventScroll:true});
    const s=window.getSelection();s?.removeAllRanges();s?.addRange(r);
    document.execCommand(name,false,value);
    if(s?.rangeCount)selection.current=s.getRangeAt(0).cloneRange();
  }
  function apply(property:"fontFamily"|"fontSize",value:string){
    const r=selection.current,host=draft.current;
    if(!host||!r||r.collapsed||!host.contains(r.commonAncestorContainer))return;
    const walker=document.createTreeWalker(host,NodeFilter.SHOW_TEXT),parts:Range[]=[];
    while(walker.nextNode()){
      const node=walker.currentNode as Text;
      if(node.parentElement?.closest('[contenteditable="false"]')||!r.intersectsNode(node))continue;
      const part=document.createRange();part.selectNodeContents(node);
      if(node===r.startContainer)part.setStart(node,r.startOffset);
      if(node===r.endContainer)part.setEnd(node,r.endOffset);
      if(!part.collapsed)parts.push(part);
    }
    const spans=parts.map(part=>{const span=document.createElement("span");span.style[property]=value;part.surroundContents(span);return span;});
    if(!spans.length)return;
    const next=document.createRange();next.setStartBefore(spans[0]);next.setEndAfter(spans[spans.length-1]);selection.current=next;
    const s=window.getSelection();s?.removeAllRanges();s?.addRange(next);
  }
  return <>
    {position&&<div ref={toolbar} role="toolbar" aria-label="Temporary report formatting" style={position} className="fixed z-50 flex max-w-[calc(100vw-16px)] flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-700 shadow-md">
      <select aria-label="Font" className={control+" w-24"} defaultValue="" onChange={e=>{apply("fontFamily",e.target.value);e.target.value="";}}><option value="" disabled>Font</option>{["Montserrat","Arial","Segoe UI","Calibri","Georgia","Times New Roman","Verdana","Microsoft YaHei"].map(v=><option key={v}>{v}</option>)}</select>
      <select aria-label="Size" className={control} defaultValue="" onChange={e=>{apply("fontSize",e.target.value+"pt");e.target.value="";}}><option value="" disabled>Size</option>{[8,9,10,11,12,14,16,18,20,24,28,32,36,48].map(v=><option key={v}>{v}</option>)}</select>
      {(["bold","italic","underline"] as const).map((name,i)=><button key={name} type="button" className={control+" w-8 "+["font-bold","italic","underline"][i]} aria-label={name} onMouseDown={e=>e.preventDefault()} onClick={()=>command(name)}>{["B","I","U"][i]}</button>)}
      <ColorMenu label="Text" initial="#263746" apply={c=>command("foreColor",c)}/>
      <ColorMenu label="Highlight" initial="#fff099" apply={c=>command("hiliteColor",c)}/>
    </div>}
    <div ref={draft} contentEditable suppressContentEditableWarning aria-label="Editable weekly report" style={{outline:"none"}} className="[&_table]:table-fixed" onPaste={e=>{e.preventDefault();document.execCommand("insertText",false,e.clipboardData.getData("text/plain"));}} onDrop={e=>e.preventDefault()}/>
  </>;
}
