import { DATABASE_COLUMNS, decodeReport } from "../../src/lib/unified-database-model";
import { ROADMAP_COLUMNS } from "../../src/lib/roadmap-database-model";
import { classifyProject, classificationHeader } from "../../src/lib/project-classifications";
import { weeklyContent } from "../../src/lib/project-weekly-report";
import { heatmapScope } from "../../src/lib/heatmap-standards";
import { softwarePoints } from "./software.mjs";
export { renderPage, escapeXml } from "./page.mjs";

export const sources = {
  database: ["database_meta","projects","schedules","timelines","milestones","report_versions","risk_items","summary_blocks"],
  roadmap: ["Roadmap","Onepage"], settings: ["project_classifications","heatmap_standard_templates"]
};
const schema = {...DATABASE_COLUMNS, Roadmap:ROADMAP_COLUMNS.entries, Onepage:ROADMAP_COLUMNS.projects,
  project_classifications:classificationHeader, heatmap_standard_templates:["scope","heatmap","fields_json"]};

export function loadProjects(raw, selectedProjectId) {
  const tables = {};
  for (const [book, names] of Object.entries(sources)) for (const name of names) {
    const [fields,...rows] = raw[book][name];
    if (JSON.stringify(fields) !== JSON.stringify(schema[name])) throw Error("Unexpected columns in "+name);
    tables[name] = rows.filter(row=>row.some(v=>v!=="")).map(row=>Object.fromEntries(fields.map((key,i)=>[key,row[i]??""])));
  }
  if (tables.database_meta.length!==1 || tables.database_meta[0].schema_version!==1) throw Error("Unexpected PDC schema");
  const master = new Map(tables.projects.map(p=>[p.project_name,p]));
  const active = new Set(tables.Roadmap.map(p=>p.project_id));
  const projects = tables.Onepage.filter(p=>selectedProjectId ? p.project_id===selectedProjectId : active.has(p.project_id)&&master.get(p.project_name)?.lifecycle_status!=="complete")
    .sort((a,b)=>a.project_name.localeCompare(b.project_name));
  if (!projects.length || new Set(projects.map(p=>p.project_id)).size!==projects.length ||
    new Set(projects.map(p=>p.project_name)).size!==projects.length) throw Error("Empty or ambiguous Overview project list");
  const templates = tables.heatmap_standard_templates.map(r=>{
    const value=JSON.parse(r.fields_json);
    return {scope:r.scope,sheet:r.heatmap,...(Array.isArray(value)?{fields:value}:value)};
  });
  const catalog = tables.project_classifications.map(r=>({kind:r.kind,key:r.stable_key,name:r.name,category:r.product_category}));
  const latest = new Map();
  for (const row of tables.report_versions.filter(v=>v.origin==="weekly" && v.week_start)
    .sort((a,b)=>a.week_start.localeCompare(b.week_start)||a.revision-b.revision||a.saved_at.localeCompare(b.saved_at))) {
    latest.set([row.project_id,row.domain,row.section].join("/"),row);
  }
  return {projects, build(project) {
    const id=master.get(project.project_name)?.project_id;
    const classification=classifyProject(catalog,project.design_team,project.product_family);
    const schedule=tables.schedules.find(s=>s.record_type==="project"&&s.project_id===id);
    const lanes=tables.timelines.filter(l=>schedule && l.schedule_id===schedule.schedule_id && l.visible!==false).sort((a,b)=>a.sort_order-b.sort_order);
    const swPoints=softwarePoints(lanes,tables.milestones,classification.productCategory||JSON.parse(schedule?.settings_json||"{}").productCategory);
    const configs=lanes.filter(l=>l.domain==="Main").map(l=>{
      const label=JSON.parse(l.style_json||"{}").hwConfiguration;
      return {name:label||l.name,primary:l.is_main===true || l.name.trim().toLowerCase()==="main" || label===undefined,
      points:tables.milestones.filter(m=>m.schedule_id===l.schedule_id && m.timeline_id===l.timeline_id && !m.hidden && !m.excluded && (l.is_main || m.visible!==false))
        .sort((a,b)=>a.sort_order-b.sort_order).map(m=>({key:m.standard_field_id||m.name,label:m.name,por:m.por_date,cwv:m.cwv_date}))};
    });
    const versions={}, dates={};
    for (const [domain,section] of [["HW","summary"],["HW","heatmap"],["SW","heatmap"],["Camera","heatmap"]]) {
      const version=latest.get([id,domain,section].join("/"));
      if (!version) continue;
      const key=domain+(section==="heatmap"?" Heatmap":" Issues");
      versions[key]={latest:decodeReport(tables,version)}; dates[key]=version.week_start;
    }
    const content=weeklyContent({timelines:[]},versions,"latest",classification.productCategory?classification.familyKey:"",
      templates,heatmapScope(classification.familyKey,classification.productCategory));
    return {name:project.project_name,configs:configs.some(c=>c.points.length)?configs:[],swPoints,summary:content.summary,
      maps:content.maps.filter(m=>versions[m.name] && m.cells.length).map(m=>({name:m.name,groups:m.groups.filter(g=>g.cells.length)})),dates};
  }};
}
