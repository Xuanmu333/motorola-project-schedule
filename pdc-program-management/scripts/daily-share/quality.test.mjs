import assert from "node:assert/strict";
import test from "node:test";
import { FTY_COLUMNS, TITC_COLUMNS } from "../../src/lib/fty.ts";
import { qualityTabs } from "./quality.mjs";

const projects = [{ project_id: "p", project_name: "Renamed project" }, { project_id: "empty", project_name: "No saved weeks" }];
function exportWeeks(fty, titc = []) {
  const byRange = { "'fty_weekly'": [FTY_COLUMNS, ...fty], "'titc_weekly'": [TITC_COLUMNS, ...titc] };
  return qualityTabs((_, ranges) => ranges.map(r => byRange[r]), projects);
}

test("exports recorded active weeks, uses Roadmap names and preserves percentages and missing metrics", () => {
  const [fty, titc] = exportWeeks([
    ["p", "OK2Pilot", 2, "", 0, true],
    ["p", "DVT1", 1, 0.72, 0.81, true],
    ["p", "DVT1", 2, 0.9, 0.9, false],
  ], [["p", "EVT", 1, 0, 0, 0.25, "", true]]);
  assert.deepEqual(fty.rows, [
    ["Renamed project", "DVT1", 1, 0.72, 0.81, -0.09],
    ["Renamed project", "Pilot", 2, null, 0, null],
  ]);
  assert.deepEqual(titc.rows, [["Renamed project", "EVT", 1, 0, 0, 0, 0.25, null, null]]);
  assert.deepEqual(titc.header.slice(titc.percentFrom), ["TI Target", "TI CWV", "TI Gap", "TC Target", "TC CWV", "TC Gap"]);
});

test("rejects orphan records, duplicates including removed weeks, and malformed source data", () => {
  const row = ["p", "DVT1", 1, 0.8, 0.7, true];
  assert.throws(() => exportWeeks([["missing", ...row.slice(1)]]), /Missing Roadmap project/);
  assert.throws(() => exportWeeks([row, [...row.slice(0, 5), false]]), /Duplicate project/);
  assert.throws(() => exportWeeks([[...row.slice(0, 5), "FALSE"]]), /Invalid metric/);
  assert.throws(() => exportWeeks([["p", "EVT", 1, 0.8, 0.7, true]]), /Invalid metric/);
  assert.throws(() => exportWeeks([], [["p", "EVT", 1, 0.5, 0.9, 250, 0.8, true]]), /Invalid metric/);
  assert.throws(() => qualityTabs(() => [[["renamed_header"]]], projects), /Unexpected source columns/);
});
