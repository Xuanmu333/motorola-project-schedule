import {familySwHeatmap, HEATMAP_FIELDS, heatmapModules, matchingHeatmapModule, parseHeatmapComments, projectHeatmapGroup, type HeatmapConfig} from "./schedule-dashboard";
import {canonicalProductFamily,productCategory, swHeatmapProfile} from "./schedule-product-category";

export type MapName=keyof typeof HEATMAP_FIELDS;
export type StandardCard={id:string;label:string;group:string};
export type GroupLayout="horizontal"|"vertical";
export type HeatmapTemplate={scope:string;sheet:MapName;fields:StandardCard[];retired?:StandardCard[];groupLayout?:GroupLayout|null};
export const defaultGroupLayout=(scope:string,sheet:MapName):GroupLayout=>scope==="iot:Watch/Band"&&sheet==="SW Heatmap"?"horizontal":"vertical";
export const effectiveGroupLayout=(scope:string,sheet:MapName,grouped:boolean,layout?:GroupLayout|null):GroupLayout=>grouped?(layout??defaultGroupLayout(scope,sheet)):"horizontal";
export const heatmapScope=(family="",category=productCategory(family))=>category==="IoT"&&family?"iot:"+canonicalProductFamily(family):"phone";
const empty=():HeatmapConfig=>({hidden:[],custom:[],order:[]});
function baseMap(scope:string,sheet:MapName,record:Record<string,string>,saved:HeatmapConfig){
  const profile=sheet==="SW Heatmap"&&scope.startsWith("iot:")?swHeatmapProfile(scope.slice(4)):null;
  if(profile)return familySwHeatmap(profile,record,saved);
  return {modules:heatmapModules(sheet,record,saved),config:saved,defaults:new Map<string,string>()};
}
export function standardCards(scope:string,sheet:MapName):StandardCard[]{
  return baseMap(scope,sheet,{},empty()).modules.map(m=>({id:m.id,label:m.label,group:m.group||""}));
}
export function validStandardCards(value:unknown,original:StandardCard[]):value is StandardCard[]{
  if(!Array.isArray(value)||value.length>250||JSON.stringify(value).length>44000)return false;
  const seen:StandardCard[]=[];
  for(const field of value){
    if(!field||typeof field.id!=="string"||!(original.some(f=>f.id===field.id)||/^std:[a-f0-9-]{36}$/i.test(field.id))||
      typeof field.label!=="string"||!field.label.trim()||field.label.length>100||typeof field.group!=="string"||field.group.length>64||
      seen.some(f=>f.id===field.id)||matchingHeatmapModule(seen,field))return false;
    seen.push(field);
  }
  return true;
}
export function resolveHeatmap(templates:HeatmapTemplate[],scope:string,sheet:MapName,record:Record<string,string>,saved:HeatmapConfig){
  // A Roadmap reclassification must not leave previously rated standard cards nameless.
  if(saved.custom.some(c=>!c.label))saved={...saved,custom:saved.custom.map(c=>{
    if(c.label)return c;
    const id=c.standardId??c.id;
    const lookup=(t:HeatmapTemplate)=>t.fields.find(f=>f.id===id)??t.retired?.find(f=>f.id===id);
    const field=templates.filter(t=>t.sheet===sheet&&t.scope===scope).map(lookup).find(Boolean)
      ??templates.filter(t=>t.sheet===sheet).map(lookup).find(Boolean);
    return field?{...c,label:field.label,standardLabel:field.label}:c;
  })};
  const base=baseMap(scope,sheet,record,saved);
  const template=templates.find(t=>t.scope===scope&&t.sheet===sheet);
  function grouping(modules:{group?:string}[]){
    const groupNames=[...new Set(modules.map(m=>m.group||""))];
    return {groupNames,groupLayout:effectiveGroupLayout(scope,sheet,groupNames.some(Boolean),template?.groupLayout)};
  }
  if(!template)return {...base,...grouping(base.modules)};
  const custom=base.config.custom.map(c=>({...c})),defaults=new Map(base.defaults);
  const retired=new Map(template.retired?.map(f=>[f.id,f]));
  const comments=parseHeatmapComments(record["Comments Config"]??"");
  const bound=new Set<string>();
  const groups=new Set(template.fields.map(f=>f.group));
  const watch=sheet==="SW Heatmap"&&scope.startsWith("iot:")&&swHeatmapProfile(scope.slice(4))==="watch";
  // Keep the project card's ID: risks, notes, visibility and ordering are keyed by it.
  // Match legacy Watch labels by their original namespace, never by "Functions" alone.
  const legacyKey=(name:string)=>name.toLowerCase().trim().replace(/^watch-sw:/,"").replace(/^device\s*:\s*/,"").replace(/^algo\s*[:-]\s*/,"algo - ").replace(/\s*:\s*/g,":").replace(/\bfunctions?$/,"function");
  const standardIds=new Set(template.fields.map(f=>f.id));
  for(const c of custom)if(c.standardId)defaults.set(c.id,c.standardId);
  const modules=template.fields.map(field=>{
    const canonical=base.modules.find(m=>m.id===field.id);
    const stored=saved.custom.find(c=>c.id===field.id);
    const linked=custom.find(c=>c.standardId===field.id);
    const candidates=watch&&!linked&&canonical&&base.defaults.has(canonical.id)?saved.custom.filter(c=>
      projectHeatmapGroup(c.id)===undefined&&!c.standardId&&!standardIds.has(c.id)&&!retired.has(c.id)&&!bound.has(c.id)&&
      /^(device|algo|ca|ai)\s*:/i.test(c.label)&&legacyKey(c.label)===legacyKey(field.id)):[];
    const placeholder=!record[field.id]&&!comments[field.id]&&!stored?.risk&&
      (!stored?.label||stored.label===field.label||legacyKey(stored.label)===legacyKey(field.id))&&
      (!record[field.id+" Label"]||legacyKey(record[field.id+" Label"])===legacyKey(field.id));
    const alias=linked??(placeholder&&candidates.length===1?candidates[0]:undefined);
    const previous=(alias&&base.modules.find(m=>m.id===alias.id))
      ??base.modules.find(m=>!bound.has(m.id)&&(m.id===field.id||defaults.get(m.id)===field.id))
      ??base.modules.find(m=>!bound.has(m.id)&&!defaults.has(m.id)&&!standardIds.has(m.id)&&!retired.has(m.id)&&saved.custom.some(c=>c.id===m.id)&&
        (m.group||template.fields.filter(f=>matchingHeatmapModule([m],f)).length===1)&&matchingHeatmapModule([m],field));
    const id=previous?.id??field.id;
    if(alias&&id===alias.id)bound.add(field.id);
    bound.add(id);defaults.set(id,field.id);
    const item=custom.find(c=>c.id===id);
    let label=record[id+" Label"]?.trim()||field.label;
    if(item){
      const original=id.replace(/^(watch|earbuds)-sw:/,"");
      const inherited=watch&&legacyKey(item.label)===legacyKey(field.id);
      if(!inherited&&item.label&&item.label!== (item.standardLabel??original)&&item.label!==field.label)label=item.label;
      if(id!==field.id)item.standardId=field.id;
      item.label=label;item.standardLabel=field.label;
    } else if(!previous)custom.push({id,label,risk:null,standardLabel:field.label});
    return {id,label,group:field.group};
  });
  for(const item of base.modules)if(!bound.has(item.id)){
    const old=retired.get(defaults.get(item.id)??item.id);
    if(!old){modules.push({...item,group:projectHeatmapGroup(item.id)??(groups.has(item.group||"")?item.group||"":"")});continue;}
    const local=saved.custom.find(c=>c.id===item.id);
    const localLabel=record[item.id+" Label"]?.trim() || (local?.label && local.label!==(local.standardLabel??old.label) ? local.label : "");
    if(record[item.id]||local?.risk||comments[item.id]?.trim()||localLabel){
      modules.push({id:item.id,label:localLabel||old.label,group:groups.has(old.group)?old.group:""});
    }
  }
  return {modules,defaults,...grouping(modules),config:{...base.config,custom}};
}
// An empty stored label inherits the standard name. Explicit project renames stay local.
export function storedHeatmapConfig(config:HeatmapConfig):HeatmapConfig{
  return {...config,custom:config.custom.map(({standardLabel,...card})=>({...card,label:standardLabel&&card.label===standardLabel?"":card.label}))};
}
