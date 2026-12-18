import { DATABASE_COLUMNS } from "../../src/lib/unified-database-model.ts";
import { ROADMAP_COLUMNS } from "../../src/lib/roadmap-database-model.ts";
import { classificationHeader, classifyProject, defaultClassifications, findClassification } from "../../src/lib/project-classifications.ts";
import { projectStandardFields } from "../../src/lib/project-schedule.ts";
import { projectOverviewPhase } from "../../src/lib/project-overview-phase.ts";
import { readPlan } from "../../src/lib/schedule-generator-model.ts";
import { STANDARD_CATEGORIES } from "../../src/lib/standard-milestone-library.ts";

// The dashboard reads only the first twelve milestone columns for its Overview.
function readTables(read, book, schema) {
  const names = Object.keys(schema);
  const ranges = names.map(name => "'" + name + "'!A:" + String.fromCharCode(64 + schema[name].length));
  const grids = read(book, ranges);
  return Object.fromEntries(names.map((name, i) => {
    const [header, ...rows] = grids[i] ?? [];
    if (JSON.stringify(header) !== JSON.stringify(schema[name])) throw Error("Unexpected source columns in " + name);
    return [name, rows.filter(row => row.some(value => value !== "")).map(row =>
      Object.fromEntries(header.map((column, j) => [column, row[j] ?? ""])))];
  }));
}

function classifications(read, book) {
  try {
    return readTables(read, book, {project_classifications: classificationHeader}).project_classifications.map(r => {
      if (!r.stable_key || !r.name || !(r.kind === "team" && r.product_category === "" ||
          r.kind === "family" && ["Phone", "IoT"].includes(r.product_category))) throw Error("Invalid project classification.");
      return {kind: r.kind, key: r.stable_key, name: r.name, category: r.product_category};
    });
  } catch (error) {
    // Matches the app's defaults only for a settings workbook without this table.
    if (/Unable to parse range:.*project_classifications/.test(String(error.message))) return defaultClassifications();
    throw error;
  }
}

function projectPhases(data) {
  const catalog = Object.fromEntries(STANDARD_CATEGORIES.map(category => [category, data.standard_fields.filter(f => f.category === category)
    .sort((a, b) => a.sort_order - b.sort_order)
    .map(f => ({id: f.field_id, name: f.name, aliases: JSON.parse(f.aliases_json), retired: f.retired,
      overviewPhase: f.overview_stage || null}))]));
  const lanes = new Map();
  for (const lane of data.timelines) {
    if (lane.is_main !== true && lane.name.toLowerCase().replace(/[\s_-]+/g, "") !== "main") continue;
    const first = lanes.get(lane.schedule_id);
    if (!first || Number(lane.sort_order) < Number(first.sort_order)) lanes.set(lane.schedule_id, lane);
  }
  const milestones = new Map();
  for (const node of data.milestones) {
    if (!node.cwv_date || node.excluded === true || lanes.get(node.schedule_id)?.timeline_id !== node.timeline_id) continue;
    if (!milestones.has(node.schedule_id)) milestones.set(node.schedule_id, []);
    milestones.get(node.schedule_id).push({id: node.milestone_id, name: node.name, cwvDate: node.cwv_date,
      standardFieldId: node.standard_field_id || undefined, standardHidden: node.hidden === true});
  }
  const phases = new Map();
  for (const schedule of data.schedules.filter(s => s.record_type === "project")) {
    const lane = lanes.get(schedule.schedule_id), points = milestones.get(schedule.schedule_id);
    if (!lane || !points) continue;
    const plan = readPlan({timelines: [{...JSON.parse(lane.style_json || "{}"), id: lane.timeline_id,
      name: lane.name, isMain: lane.is_main === true, scheduleDomain: lane.domain, milestones: points}]});
    phases.set(schedule.project_id, projectOverviewPhase(projectStandardFields(plan, catalog, null, false), catalog));
  }
  return phases;
}

export function overviewData(read, ids) {
  const data = readTables(read, ids.database, {
    database_meta: DATABASE_COLUMNS.database_meta, projects: DATABASE_COLUMNS.projects.slice(0, 5),
    schedules: DATABASE_COLUMNS.schedules.slice(0, 3), timelines: DATABASE_COLUMNS.timelines,
    milestones: DATABASE_COLUMNS.milestones.slice(0, 12), standard_fields: DATABASE_COLUMNS.standard_fields,
  });
  if (data.database_meta.length !== 1 || data.database_meta[0].schema_version !== 1) throw Error("Unsupported PDC schema.");
  const {Roadmap, Onepage} = readTables(read, ids.roadmap, {
    Roadmap: ROADMAP_COLUMNS.entries, Onepage: ROADMAP_COLUMNS.projects.slice(0, 4),
  });
  const options = classifications(read, ids.settings);
  const phases = projectPhases(data);
  const master = new Map(data.projects.map(p => [p.project_name, p]));
  const directory = new Map(Onepage.map(p => [p.project_id, p]));
  if (directory.size !== Onepage.length || new Set(Onepage.map(p => p.project_name)).size !== Onepage.length ||
      master.size !== data.projects.length) throw Error("Ambiguous project identity.");
  const active = new Set();
  for (const entry of Roadmap) {
    if (!directory.has(entry.project_id) || typeof entry.is_cancelled !== "boolean") throw Error("Invalid Roadmap placement.");
    if (!entry.is_cancelled) active.add(entry.project_id);
  }
  const rows = [];
  for (const p of Onepage.filter(p => active.has(p.project_id)).sort((a,b) => a.project_name.localeCompare(b.project_name))) {
    const hw = master.get(p.project_name);
    if (hw?.lifecycle_status === "complete") continue;
    const meta = classifyProject(options, p.design_team, p.product_family);
    const team = findClassification(options, "team", meta.designTeam)?.key;
    const model = team === "Inhouse" ? "In-house" : team === "ODM" ? "ODM" : "";
    const group = model && meta.productCategory ? model + " " + meta.productCategory : "";
    rows.push([p.project_name, group, meta.productFamily, meta.designTeam,
      phases.get(hw?.project_id) ?? "Evaluation", hw?.hw_owner ?? ""]);
  }
  return {tab: {name: "Project Overview", header: ["Project Name", "Project Classification", "Product Family",
    "Design Team", "Development Stage", "HW Owner"], rows}, roadmapRows: Onepage};
}
