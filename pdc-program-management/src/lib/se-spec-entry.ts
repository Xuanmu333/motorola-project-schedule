import {seNumber,type SeMetric} from "./se-data.ts";

// Examples are entry formats, not product defaults. Optical formats and part codes are text.
const examples:Record<string,string>={
  cg_type:"2.5D",inlay_type:"glass",deco_ratio:"4.18",display_inch:"6.7",phone_z:"7.6",weight:"187",
  slp:"Y",main_mega:"50",wide_mega:"12",tele1_mega:"10",tele2_mega:"50",selfie_mega:"12",
  main_inch:"1/1.56",wide_inch:"1/2.55",tele1_inch:"1/3.94",tele2_inch:"1/2.52",selfie_inch:"1/3.2",
  tele1_zoom:"3.2–4.3",tele2_zoom:"5",capacity:"5000",capa_vol:"50.71",si_percent:"10",ed:"722",
  charging:"45",wlc_charging:"15",top_spk:"1016V",bot_spk:"1014C",vibrator:"SLA0620",mic:"3",
  vc_area:"5300",ipxx:"IP68",ipx8_height:"1.5",
};
export function specExample(m:SeMetric,existing?:string){return examples[m.key]??(m.kind==="number"?"12":existing?.trim()||"Text");}
// Store the numeric reading without its display unit. Accept equivalent pasted suffixes.
export function specEntry(m:SeMetric,input:string):string|null {
  const v=input.trim();
  if(!v||m.kind!=="number")return v;
  if(/^N\/?A$/i.test(v))return "N/A";
  const range=m.unit==="×"?/^(\d+(?:\.\d+)?(?:\s*[x×])?)\s*[-–]\s*(\d+(?:\.\d+)?(?:\s*[x×])?)$/i.exec(v):null;
  if(range){const a=seNumber(range[1],m.unit),b=seNumber(range[2],m.unit);return a!==null&&b!==null&&a<=b?`${a}-${b}`:null;}
  const n=seNumber(v,m.unit);
  return n!==null&&Number.isFinite(n)?String(n):null;
}
