import { HEATMAP_FIELDS, heatmapRisk, parseHeatmapConfig, parseHeatmapComments } from "./schedule-dashboard";
import { orderHeatmapFields } from "./heatmap-order";
import { swHeatmapProfile } from "./schedule-product-category";
import {heatmapScope,resolveHeatmap,type HeatmapTemplate} from "./heatmap-standards";
import { issueBlocks, parseIssueBlocksConfig } from "./issue-blocks";
import { issueBlockRisk, readIssueDocument } from "./issue-rich-text";
import { isPrimaryHw, timelineDomain } from "./project-schedule";
import { milestoneGap, type Plan, type Milestone } from "./schedule-generator-model";

export const heatmaps = HEATMAP_FIELDS;
type Heatmap = keyof typeof heatmaps;
export type WeeklyVersions = Partial<Record<Heatmap | "HW Issues", Record<string, Record<string, string>>>>;

const reportedMilestone = (p: Milestone) => !p.standardHidden && !p.scheduleExcluded && !/^pvt[\s_-]*exit$/i.test(p.name.trim());
const weeklyHwColumn = (p: Milestone) => !/^(kick[\s_-]*off|dvt[\s_-]*exit)$/i.test(p.name.trim());
const reportNames = new Map([["OK2Pilot","OK2P"],["OK2Ramp","OK2R"],["OK2Ship","OK2S"]]);

export function weeklyHardwareMilestones(plan: Pick<Plan, "timelines">) {
  return plan.timelines.filter(isPrimaryHw).flatMap(lane => lane.milestones.filter(reportedMilestone));
}

function scheduleColumns(points: Milestone[]) {
  return points.map(p => ({
      name: reportNames.get(p.name.trim()) ?? p.name, POR: p.date?.slice(5).replace("-", "/") || "—",
      CWV: p.cwvDate?.slice(5).replace("-", "/") || "—", gap: milestoneGap(p),
    }));
}
function weeklySoftwarePoints(points: Milestone[], iot: boolean) {
  const pattern = iot ? /\bMR[\s_-]*(\d+)\b/i : /\bwave[\s_-]*(\d+)/i;
  const limit = iot ? 0 : 1;
  const stages = points.map(p => Number(p.name.match(pattern)?.[1] ?? -1));
  const last = stages.lastIndexOf(limit);
  const end = last >= 0 ? last + 1 : stages.findIndex(n => n > limit);
  return end < 0 ? points : points.slice(0,end).filter((_,i) => stages[i] <= limit);
}

export function weeklyContent(plan: Pick<Plan,"timelines"> & Partial<Pick<Plan,"settings">>, versions: WeeklyVersions, week: string, productFamily="",templates:HeatmapTemplate[]=[],scope=heatmapScope(productFamily)) {
  const mainPoints = weeklyHardwareMilestones(plan).filter(weeklyHwColumn);
  const fieldKey = (p:Milestone) => String(p.standardFieldId ?? p.name);
  const columnKeys = mainPoints.map(fieldKey);
  const fields = new Set(columnKeys);
  const schedule = scheduleColumns(mainPoints);
  const configurations = plan.timelines.filter(l=>timelineDomain(l)==="Main"&&!isPrimaryHw(l)).map(lane=>{
    const dates = new Map<string,string>();
    for(const point of lane.milestones.filter(reportedMilestone)){
      if(!weeklyHwColumn(point))continue;
      const key=fieldKey(point);
      if(!fields.has(key)){
        fields.add(key);
        columnKeys.push(key);
        schedule.push({name:reportNames.get(point.name.trim())??point.name,POR:"—",CWV:"—",gap:null});
      }
      dates.set(key,point.date?.slice(5).replace("-","/")||"—");
    }
    return {label:String(lane.hwConfiguration??lane.name),dates};
  });
  const schedulePlans=configurations.map(({label,dates})=>({label,values:columnKeys.map(key=>dates.get(key)??"—")}));
  const integratedPlan = plan.timelines.filter(lane => lane.visible !== false && timelineDomain(lane) !== "Main")
    .map(lane => {
      const points = timelineDomain(lane) === "SW" ? weeklySoftwarePoints(lane.milestones,
        plan.settings?.productCategory === "IoT" || /^SW\s+IoT\b/i.test(lane.name)) : lane.milestones;
      return { id:lane.id, name:lane.name, columns:scheduleColumns(points.filter(p=>p.visible!==false && reportedMilestone(p))) };
    });
  const issues = versions["HW Issues"]?.[week] ?? {};
  const summary = issueBlocks("HW Issues", issues, parseIssueBlocksConfig(issues["Blocks Config"] ?? "", "HW Issues"))
    .filter(block => block.field === "Schedule" || block.field === "Key Issue and Risk")
    .flatMap(block => {
      const risk = issueBlockRisk(block.format);
      return block.body.trim() || risk ? [{ title: block.title, risk, doc: readIssueDocument(block.body, block.format) }] : [];
    });
  const maps = (Object.keys(heatmaps) as Heatmap[]).filter(name=>name!=="SW Heatmap"||productFamily.trim()).map(name => {
    const record = versions[name]?.[week] ?? {};
    const saved = parseHeatmapConfig(record["Options Config"] ?? ""), comments = parseHeatmapComments(record["Comments Config"] ?? "");
    const profile=name==="SW Heatmap"?swHeatmapProfile(productFamily):null;
    const configured=templates.some(t=>t.scope===scope&&t.sheet===name);
    const resolved=resolveHeatmap(templates,scope,name,record,saved),config=resolved.config;
    const fields = orderHeatmapFields(resolved.modules.map(m=>m.id).filter(id => !config.hidden.includes(id)), config.order);
    const cell = (id:string) => {
      const custom = config.custom.find(item => item.id === id);
      const risk = heatmapRisk(custom ? custom.risk : record[id]);
      const note = comments[id]?.trim() || "";
      const group = name === "Camera Heatmap" && id.includes(" · ") ? id.split(" · ")[0] + " · " : "";
      const label = (configured&&resolved.modules.find(m=>m.id===id)?.label)||custom?.label || (record[id + " Label"]?.trim() ? group + record[id + " Label"].trim() : id);
      return { label, risk, note };
    };
    const groups=configured||profile?resolved.groupNames.map(title=>({title,cells:fields.filter(id=>(resolved.modules.find(m=>m.id===id)?.group||"")===title).map(cell)})):[{title:"",cells:fields.map(cell)}];
    return { name, cells:groups.flatMap(g=>g.cells),groups };
  });
  return { schedule, schedulePlans, integratedPlan, summary, maps };
}
