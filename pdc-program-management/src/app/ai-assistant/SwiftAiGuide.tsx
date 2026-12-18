"use client";

import { useEffect, useRef, useState } from "react";
import { X } from "@phosphor-icons/react";
import useSwiftAiHover from "@/components/useSwiftAiHover";
import styles from "./guide.module.css";

function EdgeDemo() {
  return <svg aria-hidden="true" viewBox="0 0 380 164" className="my-5 w-full overflow-hidden rounded-xl border border-[#dfe5ee] bg-[#f4f6fa]">
    <path fill="white" d="M0 0h380v25H0z"/>
    <g fill="#cbd3df">{[13,22,31].map(x=><circle key={x} cx={x} cy="12" r="2.5"/>)}</g>
    <rect x="157" y="9" width="66" height="6" rx="3" fill="#e7ebf2"/>
    <rect x="10" y="35" width="360" height="119" rx="8" fill="white"/>
    <g strokeLinecap="round" strokeWidth="5">
      <path stroke="#8192a9" d="M24 51h42M105 51h64"/>
      {[70,86,102,118,134].map(y=><path key={y} stroke="#e7ecf3" d={`M24 ${y}h46 M105 ${y}h248`}/>)}
      <path stroke="#9abafa" strokeWidth="9" d="M127 70h44M154 86h58M197 102h35M230 118h63M248 134h78"/>
    </g>
    <path d="M375 69v45" stroke="#06f" strokeWidth="4" strokeLinecap="round"/>
    <g className={styles.panel}>
      <rect x="90" y="25" width="290" height="139" fill="#20375a" opacity=".06"/>
      <rect x="95" y="25" width="285" height="139" fill="white"/>
      <path fill="#06f" d="M120 40q1 8 8 8-7 1-8 8-1-7-8-8 7 0 8-8"/>
      <text x="134" y="52" fontSize="12" fontWeight="600" fill="#13223b">Swift AI</text>
      <rect x="227" y="66" width="132" height="18" rx="9" fill="#e6efff"/>
      <path d="M240 75h103 M118 98h129 M118 108h85" stroke="#b5c4da" strokeWidth="4" strokeLinecap="round"/>
      <rect x="114" y="127" width="245" height="23" rx="11.5" fill="#f4f6fa"/>
      <circle cx="346" cy="138.5" r="8" fill="#336edc"/>
      <path d="M346 142v-7m-3 3 3-3 3 3" stroke="white" fill="none"/>
    </g>
    <g className={styles.pointer}>
      <circle r="13" fill="#06f" opacity=".13"/>
      <path d="M0 0l-21 8 9 3 4 9z" stroke="white" strokeWidth="1.6" strokeLinejoin="round" fill="#142036"/>
    </g>
  </svg>;
}

export default function SwiftAiGuide() {
  const { enabled, toggle } = useSwiftAiHover();
  const [failed, setFailed] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const ready = enabled !== null;

  useEffect(() => {
    const el = dialog.current;
    if (!el || !ready) return;
    el.showModal();
    const timer = window.setTimeout(() => el.close(), 5000);
    return () => {
      window.clearTimeout(timer);
      el.close();
    };
  }, [ready]);

  return <dialog ref={dialog} aria-labelledby="swift-guide-title" aria-describedby="swift-guide-help"
    className="m-auto w-[440px] max-w-[calc(100vw-32px)] rounded-[22px] bg-white p-6 text-[#0b1220] shadow-[0_24px_88px_-20px_#14214250] backdrop:bg-slate-900/20 backdrop:backdrop-blur-[3px]">
    <div className="flex items-center justify-between gap-2">
      <h1 id="swift-guide-title" tabIndex={-1} className="text-[19px] font-semibold tracking-tight outline-none">Quick access to Swift AI</h1>
      <button type="button" onClick={()=>dialog.current?.close()} aria-label="Close guide" data-tooltip="Close guide" data-tooltip-align="end"
        className="apple-tooltip-trigger grid size-8 shrink-0 cursor-pointer place-items-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200 focus-visible:outline-2 focus-visible:outline-[#7297ce]"><X size={15}/></button>
    </div>
    <p id="swift-guide-help" className="mt-2 text-[13px] leading-5 text-slate-600">Click the right edge of the page to open Swift AI, or enable hover below. Click outside the panel to close it.</p>
    <EdgeDemo/>
    <button type="button" role="switch" aria-checked={enabled === true} aria-labelledby="swift-hover-label"
      onClick={()=>setFailed(!toggle())} disabled={!ready}
      className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#7297ce]">
      <span>
        <span id="swift-hover-label" className="block text-sm font-medium">Open on hover</span>
        <span className="mt-1 block text-xs text-slate-500">Database and Function pages, except TPM home</span>
      </span>
      <span className={`flex h-6 w-11 shrink-0 items-center rounded-full p-[3px] motion-safe:transition-colors ${enabled ? "bg-[#0066ff]" : "bg-slate-300"}`}>
        <span className={`size-[18px] rounded-full bg-white shadow-sm motion-safe:transition-transform ${enabled ? "translate-x-5" : ""}`}/>
      </span>
    </button>
    {failed && <p role="alert" className="mt-2 text-xs text-red-700">This browser could not save your preference.</p>}
    <div aria-hidden="true" className={styles.timer}/>
  </dialog>;
}
