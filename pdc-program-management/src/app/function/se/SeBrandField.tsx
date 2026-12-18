import {useId,useRef,useState} from "react";
import ApplePopover from "@/components/ApplePopover";

export default function SeBrandField({brands,value,onChange}:{brands:string[];value:string;onChange:(v:string)=>void}){
  const input=useRef<HTMLInputElement>(null),id=useId();
  const [open,setOpen]=useState(false),[index,setIndex]=useState(0);
  const choices=brands.filter(b=>b.toLowerCase().includes(value.trim().toLowerCase())),active=Math.min(index,choices.length-1);
  function choose(b:string){onChange(b);setOpen(false);}
  return <div><label htmlFor={id}>Brand</label><input id={id} ref={input} role="combobox" aria-controls={id+"-menu"} aria-expanded={open} aria-autocomplete="list" aria-activedescendant={open&&active>=0?id+"-"+active:undefined}
    autoComplete="off" required maxLength={120} placeholder="Search or enter a brand" value={value}
    onFocus={()=>{setIndex(0);setOpen(true);}} onClick={()=>setOpen(true)} onBlur={()=>setOpen(false)}
    onChange={e=>{onChange(e.target.value);setIndex(0);setOpen(true);}} onKeyDown={e=>{
      if(e.nativeEvent.isComposing)return;
      if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();setOpen(true);setIndex(Math.max(0,Math.min(choices.length-1,open?active+(e.key==="ArrowDown"?1:-1):0)));}
      if(e.key==="Enter"&&open){e.preventDefault();choose(choices[active]??value.trim());}
    }}/>
    <small>e.g. Samsung</small>
    <ApplePopover open={open} anchorRef={input} onClose={()=>setOpen(false)} id={id+"-menu"} role="listbox" ariaLabel="Matching brands" className="apple-select-options">
      {choices.map((b,i)=><button type="button" role="option" id={id+"-"+i} key={b} aria-selected={active===i} className={"apple-option"+(active===i?" is-highlighted":"")} onPointerDown={e=>e.preventDefault()} onClick={()=>choose(b)}>{b}</button>)}
      {!choices.length&&<p className="apple-picker-status">New brand: {value.trim()||"Enter a name"}</p>}
    </ApplePopover></div>;
}
