import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

const hook = registerHooks({resolve(s, c, next) {
  return next(s.startsWith(".") && c.parentURL?.includes("/src/lib/") && !/\.(ts|js)$/.test(s) ? s + ".ts" : s, c);
}});
const { overviewData } = await import("./overview.mjs");
const { DATABASE_COLUMNS } = await import("../../src/lib/unified-database-model.ts");
const { ROADMAP_COLUMNS } = await import("../../src/lib/roadmap-database-model.ts");
const { classificationHeader } = await import("../../src/lib/project-classifications.ts");
hook.deregister();

test("daily overview selects the same placements, primary lane, library mappings and HW owner as the dashboard", () => {
  const tables = {
    database_meta: [DATABASE_COLUMNS.database_meta, [1, 2, 3]],
    projects: [DATABASE_COLUMNS.projects, ["hw1", "Model A", "", "active", "HW Lead", "SW Lead"],
      ["hw2", "Model B", "", "complete"]],
    schedules: [DATABASE_COLUMNS.schedules, ["plan", "hw1", "project"]],
    timelines: [DATABASE_COLUMNS.timelines, ["plan", "variant", "string", 1, "Main", "Main"],
      ["plan", "primary", "string", 0, "Main", "Main", "", "", true]],
    milestones: [DATABASE_COLUMNS.milestones,
      ["plan", "m1", "string", "primary", 1, "", "Earlier Alias", "", "2030-01-04"],
      ["plan", "m2", "string", "variant", 2, "later", "Later", "", "2030-01-05"],
      ["plan", "m3", "string", "primary", 3, "later", "Later", "2030-01-06"],
      ["plan", "m4", "string", "primary", 4, "later", "Later", "", "2030-01-07", true, true]],
    standard_fields: [DATABASE_COLUMNS.standard_fields,
      ["later", "Main", 2, "Later", false, "PVT", "[]"],
      ["earlier", "Main", 1, "Renamed", false, "Validation", '["Earlier Alias"]']],
    Roadmap: [ROADMAP_COLUMNS.entries, ...[["a", true], ["a", false], ["a", false], ["b", false],
      ["c", true], ["d", false], ["e", false]].map(([id, cancelled], i) => [i, id, 10, "2030-01", cancelled, i])],
    Onepage: [ROADMAP_COLUMNS.projects, ["a", "Model A", "Supplier", "Device"],
      ["b", "Model B"], ["c", "Model C"], ["d", "Model D", "Internal", "Mobile"],
      ["e", "Model E", "Unmapped", "Unmapped"], ["f", "Model F"]],
    project_classifications: [classificationHeader, ["team", "ODM", "Supplier"],
      ["team", "Inhouse", "Internal"], ["family", "F1", "Mobile", "Phone"], ["family", "F2", "Device", "IoT"]],
  };
  const read = (_, ranges) => ranges.map(range => {
    const [,name,end] = range.match(/^'([^']+)'!A:([A-Z])$/);
    return tables[name].map(row => row.slice(0,end.charCodeAt(0)-64));
  });
  const {tab, roadmapRows} = overviewData(read, {database:"db", roadmap:"rm", settings:"st"});
  assert.deepEqual(tab.rows, [
    ["Model A", "ODM IoT", "Device", "Supplier", "Validation", "HW Lead"],
    ["Model D", "In-house Phone", "Mobile", "Internal", "Evaluation", ""],
    ["Model E", "", "Unmapped", "Unmapped", "Evaluation", ""],
  ]);
  assert.equal(roadmapRows.length, 6);
  tables.milestones[0] = [];
  assert.throws(() => overviewData(read, {}), /Unexpected source columns in milestones/);
});
