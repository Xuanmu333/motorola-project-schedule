import { DATABASE_COLUMNS, decodeSchedule, decodeReport } from "../../src/lib/unified-database-model";
import { ROADMAP_COLUMNS } from "../../src/lib/roadmap-database-model";
import { classifyProject, classificationHeader } from "../../src/lib/project-classifications";
import { importLegacySchedules, timelineDomain } from "../../src/lib/project-schedule";
import { STANDARD_CATEGORIES } from "../../src/lib/standard-milestone-library";
import { canonicalProductFamily, productCategory } from "../../src/lib/schedule-product-category";
import { weeklyContent, weeklyHardwareMilestones } from "../../src/lib/project-weekly-report";
import { milestoneGap } from "../../src/lib/schedule-generator-model";
import { parseCalendarDate } from "../../src/lib/apple-calendar";
import { heatmapScope } from "../../src/lib/heatmap-standards";
import { heatmapRiskStyle } from "../../src/lib/schedule-dashboard";
import { summaryTab } from "./summary.mjs";
import { ALT_BOOK, ALT_TABLES, ALT_STAGES, ALT_ROW_TABLE, ALT_PRODUCT_TABLE, altCaseRows, altRowLabel, altStageColumns, resultKey, columnPassRate } from "../../src/lib/alt-dvt";
import { makeWeeks, stageFromName, stageLabel, gap, FTY_COLUMNS, TITC_COLUMNS } from "../../src/lib/fty";
import { EDART_BOOK, EDART_TABLES, FUNCTIONS, rateKey } from "../../src/lib/edart";
import { currentStatusWeek, statusWeekLabel } from "../../src/lib/status-week";

const qualityTables = [...ALT_TABLES, ALT_PRODUCT_TABLE, ALT_ROW_TABLE];
const metricBooks = {
  fty: {id:"1Ibviw_l4bBwpftONOHtHLr5HqCbeo_JwWbgMXgDlbz0", tab:"fty_weekly", columns:FTY_COLUMNS},
  titc: {id:"1g1LBoN6Z7mizaNifGUNow3if5UXKw24YiUbYMSsgUus", tab:"titc_weekly", columns:TITC_COLUMNS}
};

// Fail the read before changing any workbook if a required table is missing or has moved.
function readTables(read, id, schema, optionalTable) {
  const names = Object.keys(schema);
  let ranges;
  try {
    ranges = read(id, names);
  } catch (error) {
    if (!optionalTable || !String(error.message).includes("Unable to parse range:") || !String(error.message).includes(optionalTable)) throw error;
    const required = names.filter(name => name !== optionalTable);
    const existing = read(id, required);
    ranges = names.map(name => name === optionalTable ? [schema[name]] : existing[required.indexOf(name)]);
  }
  return Object.fromEntries(names.map((name, i) => {
    const [header, ...rows] = ranges[i] ?? [];
    if (JSON.stringify(header) !== JSON.stringify(schema[name])) throw Error("Unexpected source columns in " + name);
    return [name, rows.filter(row => row.some(value => value !== "")).map(row =>
      Object.fromEntries(header.map((field, index) => [field, row[index] ?? ""])))];
  }));
}

function sheetDate(date) {
  const millis = date ? parseCalendarDate(date) : null;
  return millis === null ? "—" : (millis - Date.UTC(1899, 11, 30)) / 86400000;
}

export function scheduleTab(plan) {
  const points = weeklyHardwareMilestones(plan);
  return {
    name: "Schedule",
    header: ["Milestone", ...points.map(p => p.name)],
    rows: [
      ["POR", ...points.map(p => sheetDate(p.date))],
      ["CWV", ...points.map(p => sheetDate(p.cwvDate))],
      ["Gap", ...points.map(p => milestoneGap(p) ?? "—")]
    ],
    formats: { layout: "schedule-matrix-v1" }
  };
}

export function loadReportSource(read, ids, week = currentStatusWeek()) {
  const data = readTables(read, ids.database, DATABASE_COLUMNS);
  if (data.database_meta.length !== 1 || data.database_meta[0].schema_version !== 1) throw Error("Unsupported PDC schema.");
  const roadmap = readTables(read, ids.roadmap, {Roadmap:ROADMAP_COLUMNS.entries, Onepage:ROADMAP_COLUMNS.projects});
  const settings = readTables(read, ids.settings, {project_classifications:classificationHeader, heatmap_standard_templates:["scope","heatmap","fields_json"]});
  const alt = readTables(read, ALT_BOOK, Object.fromEntries(qualityTables.map(t => [t.name,t.columns])), ALT_ROW_TABLE.name);
  const dart = readTables(read, EDART_BOOK, Object.fromEntries(EDART_TABLES.map(t => [t.name,t.columns])));
  const metrics = Object.fromEntries(Object.entries(metricBooks).map(([kind,b]) => [kind,readTables(read,b.id,{[b.tab]:b.columns})[b.tab]]));
  const classifications = settings.project_classifications.map(r => ({kind:r.kind,key:r.stable_key,name:r.name,category:r.product_category}));
  const templates = settings.heatmap_standard_templates.map(({scope,heatmap,fields_json}) => {
    const saved = JSON.parse(fields_json);
    return {scope,sheet:heatmap,...(Array.isArray(saved)?{fields:saved}:saved)};
  });
  const catalog = Object.fromEntries(STANDARD_CATEGORIES.map(category => [category,data.standard_fields
    .filter(f => f.category === category).sort((a,b) => a.sort_order - b.sort_order)
    .map(f => ({id:f.field_id,name:f.name,aliases:JSON.parse(f.aliases_json),retired:!!f.retired,overviewPhase:f.overview_stage || null}))]));
  const names = new Map(data.projects.map(p => [p.project_name,p]));
  const active = new Set(roadmap.Roadmap.map(row => row.project_id));
  const projects = roadmap.Onepage.filter(p => active.has(p.project_id) && names.get(p.project_name)?.lifecycle_status !== "complete")
    .sort((a,b) => a.project_name.localeCompare(b.project_name));
  if (new Set(projects.map(p=>p.project_id)).size !== projects.length || new Set(projects.map(p=>p.project_name)).size !== projects.length)
    throw Error("Ambiguous project identity.");
  const weekly = data.report_versions.filter(v => v.origin === "weekly" && v.week_start === week).sort((a,b)=>a.revision-b.revision);
  return {projects, build(project) {
    const name = project.project_name, id = project.project_id, master = names.get(name);
    const meta = classifyProject(classifications,project.design_team,project.product_family);
    const category = meta.productCategory ?? productCategory(canonicalProductFamily(meta.productFamily));
    const schedule = data.schedules.find(s => s.record_type === "project" && s.project_id === master?.project_id);
    const {plan} = importLegacySchedules(name, schedule ? decodeSchedule(data,schedule) : null, {hw:{},sw:{},camera:{}}, catalog, category);
    const versions = {};
    for (const v of weekly.filter(v => v.project_id === master?.project_id)) {
      const section = v.domain + (v.section === "heatmap" ? " Heatmap" : " Issues");
      versions[section] = {[week]:decodeReport(data,v)};
    }
    const content = weeklyContent(plan,versions,week,meta.productCategory ? meta.familyKey : "",templates,heatmapScope(meta.familyKey,meta.productCategory));
    const forProject = rows => rows.filter(r => r.project_id === id);
    const main = plan.timelines.filter(lane => timelineDomain(lane) === "Main").flatMap(lane=>lane.milestones)
      .filter(m=>!m.standardHidden && !m.scheduleExcluded).map(m=>catalog.Main.find(f=>!f.retired && f.id===m.standardFieldId)).filter(Boolean);
    const stages = kind => [...new Set(main.map(f=>[f.name,...f.aliases].map(n=>stageFromName(n,kind)).find(Boolean)).filter(Boolean))];
    const weekLabel = statusWeekLabel(week);
    const tab = (name,header,rows,empty,formats={}) => ({name,header,rows:rows.length?rows:[[empty]],formats});
    const tabs = [
      summaryTab(content.summary),
      scheduleTab(plan),
      tab("Integrated Plan",["Timeline","Milestone","POR","CWV","Gap (days)"],content.integratedPlan.flatMap(l=>l.columns.length?l.columns.map(m=>[l.name,m.name,m.POR,m.CWV,m.gap]):[[l.name,"No milestones recorded."]]),"No additional visible timelines.")
    ];
    for (const sheet of ["HW Heatmap","SW Heatmap","Camera Heatmap"]) {
      const map = content.maps.find(m=>m.name===sheet);
      const rows = versions[sheet]?.[week] ? map?.groups.flatMap(g=>g.cells.map(c=>[weekLabel,g.title,c.label,heatmapRiskStyle(c.risk).label,c.note])) ?? [] : [];
      tabs.push(tab(sheet,["Week","Group","Module","Risk","Comment"],rows,map ? "No reported items for " + weekLabel : "No applicable heatmap."));
    }
    const tests = alt.alt_tests.filter(r=>!r.owner_project_id || r.owner_project_id===id).map(r=>({id:r.test_id,name:r.testing_item}));
    const caseRows = forProject(alt.alt_project_case_rows).map(r=>({id:r.row_id,caseId:r.base_test_id,note:r.note}));
    const selected = new Set(forProject(alt.alt_project_tests).filter(r=>r.selected===true).map(r=>r.test_id));
    const items = altCaseRows({tests,caseRows}).filter(t=>selected.has(t.id));
    const suppliers = Object.fromEntries(forProject(alt.alt_stage_suppliers).map(r=>[r.stage,r.supplier_count]));
    const results = Object.fromEntries(forProject(alt.alt_results).map(r=>[resultKey(r.test_id,r.stage,r.supplier_rank),r.result]));
    const altStages = main.map(f=>[f.name,...f.aliases].map(n=>n.toUpperCase().replace(/\s/g,"")).find(n=>ALT_STAGES.includes(n)));
    const cols = altStageColumns({stages:altStages,suppliers});
    const altRows = items.map(t=>[altRowLabel(t),...cols.map(c=>results[resultKey(t.id,c.stage,c.rank)]??"")]);
    if (items.length && cols.length) altRows.unshift(["Pass rate",...cols.map(c=>{
      const {passed,total}=columnPassRate(items,results,c.stage,c.rank);
      return total ? Number((100*passed/total).toFixed(1))+"% ("+passed+"/"+total+")" : "";
    })]);
    tabs.push(tab("ALT/DVT Summary",["Testing item",...cols.map(c=>c.label)],altRows,"No tests selected."));
    for (const kind of ["fty","titc"]) {
      const titc=kind==="titc";
      const numberOrNull = x => x==="" || x==null ? null : x;
      const stored=forProject(metrics[kind]).map(r=>({stage:r.stage,week:r.week_offset,active:r.active,
        target:numberOrNull(titc?r.ti_target:r.target),cwv:numberOrNull(titc?r.ti_cwv:r.cwv),
        tcTarget:numberOrNull(r.tc_target),tcCwv:numberOrNull(r.tc_cwv)}));
      const rows=makeWeeks(stages(kind),stored,kind).map(r=>[stageLabel(r.stage),r.week,r.target,r.cwv,gap(r),
        ...(titc?[r.tcTarget,r.tcCwv,gap({target:r.tcTarget,cwv:r.tcCwv})]:[])]);
      tabs.push(tab(titc?"TITC":"FTY/FPY",["Stage","Week",...(titc?["TI Target","TI CWV","TI Gap","TC Target","TC CWV","TC Gap"]:["Target","CWV","Gap"])],rows,"No stage weeks.",{percentFrom:2}));
    }
    const weeks = Object.fromEntries(forProject(dart.dart_stage_weeks).map(r=>[r.stage,r.week_count]));
    const rates = Object.fromEntries(forProject(dart.dart_weekly_rates).map(r=>[rateKey(r.stage,r.week_offset,r.function),r]));
    const dartRows = stages("titc").flatMap(stage=>Array.from({length:weeks[stage]??4},(_,i)=>FUNCTIONS.map(fn=>{
      const value=rates[rateKey(stage,i+1,fn)];
      return [stage,i+1,fn,value?.target,value?.cwv];
    })).flat());
    tabs.push(tab("eDart/iDart",["Stage","Week","Function","Target","CWV"],dartRows,"No stage weeks.",{percentFrom:3}));
    return tabs;
  }};
}
