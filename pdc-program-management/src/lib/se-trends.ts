import {seNumber, type SeGeneration, type SeMetric, type SeProduct} from "./se-data.ts";

export type TrendLane = {column:string; brand:string; family:string; previous?:SeProduct; latest?:SeProduct};

// Model pairings come from the workbook column, never from the model name or launch year.
export function trendLanes(generations:SeGeneration[], products:SeProduct[]) {
  const [latest,previous]=generations.slice(-2).reverse();
  const byId=new Map(products.map(p=>[p.id,p]));
  const columns=[...new Set([...Object.keys(previous?.members??{}),...Object.keys(latest?.members??{})])].sort((a,b)=>a.length-b.length||a.localeCompare(b));
  const lanes:TrendLane[]=[];
  for(const column of columns){
    const old=byId.get(previous?.members[column]),now=byId.get(latest?.members[column]);
    for(const brand of new Set([old?.brand,now?.brand])){
      if(!brand)continue;
      const a=old?.brand===brand?old:undefined,b=now?.brand===brand?now:undefined;
      const family=/^(Pura|Mate|Magic|Find|Reno|X(?=\d)|S(?=\d))/i.exec((b??a)!.name)?.[1]??"";
      lanes.push({column,brand,family:["Huawei","Honor","OPPO","Vivo"].includes(brand)?family:"",previous:a,latest:b});
    }
  }
  return lanes;
}

export const isDisplayMetric=(key:string)=>key==="cg_type"||key==="display_inch";
export function trendReading(product:SeProduct|undefined,metric:SeMetric) {
  const display=isDisplayMetric(metric.key);
  const raw=product?.specs[display?"display_inch":metric.key]?.trim()??"";
  const unit=display?"in":metric.unit;
  if(!raw||/^(?:#.*|N\/?A|null|[-—/])$/i.test(raw))return null;
  if(!display&&metric.kind==="text")return {raw,category:raw,low:null,high:null} as const;
  const value=seNumber(raw,unit);
  if(value!==null&&Number.isFinite(value))return {raw,low:value,high:value,category:null} as const;
  // Both limits of a reported range are observations; its midpoint is not.
  const range=/^(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?\s*[^\d]*)$/.exec(raw);
  const low=range?Number(range[1]):null,high=range?seNumber(range[2],unit):null;
  return low!==null&&high!==null&&Number.isFinite(high)&&low<=high?{raw,low,high,category:null} as const:null;
}

export function trendTicks(values:number[]) {
  if(!values.length)return [];
  const lo=Math.min(...values),hi=Math.max(...values);
  if(lo===hi)return [lo];
  const rough=(hi-lo)/5,base=10**Math.floor(Math.log10(rough));
  const step=([1,2,2.5,5,10].find(n=>n>=rough/base)??10)*base;
  const start=Math.floor(lo/step+1e-9),end=Math.ceil(hi/step-1e-9);
  return Array.from({length:end-start+1},(_,i)=>Number(((start+i)*step).toPrecision(12)));
}
