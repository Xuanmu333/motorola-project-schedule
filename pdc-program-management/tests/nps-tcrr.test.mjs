import { test } from "node:test";
import assert from "node:assert/strict";
import { npsProjects, parseNps, parseTcrr, score } from "../src/lib/nps-tcrr.ts";
import { availablePermissions, pageIdFromPath } from "../src/lib/access-pages.ts";
import { resolveNav } from "../src/lib/nav.ts";
import { chartOffsets, chartWindow } from "../src/app/nps-tcrr/chart-window.ts";

test("chart window covers mixed market widths without losing scroll distance", () => {
  const widths = Array.from({length:1000}, (_,i) => i%3 === 0 ? 112 : 166);
  const offsets = chartOffsets(widths);
  const total = offsets.at(-1);
  for (const width of [264, 1016, 1326]) {
    for (const left of [0, 112, 9876.5, total-width, 0]) {
      const {start,end,before,after} = chartWindow(offsets,left,width);
      assert.ok(before <= left && total-after >= left+width);
      assert.ok(end-start <= Math.ceil(width/112)+7);
      assert.equal(before+widths.slice(start,end).reduce((a,b)=>a+b,0)+after,total);
    }
  }
});

test("chart window keeps both ends accessible after resize or filtering", () => {
  const offsets = chartOffsets(Array(75).fill(1021/3));
  assert.equal(chartWindow(offsets,0,1021).start,0);
  assert.equal(chartWindow(offsets,offsets.at(-1)-1021,1021).end,75);
  assert.deepEqual(chartWindow([0,340,680],0,1021),{start:0,end:2,before:0,after:0});
  assert.deepEqual(chartWindow([0],0,1021),{start:0,end:0,before:0,after:0});
});

test("Database uses a separate read-only permission for both reports", () => {
  assert.equal(resolveNav("/nps-tcrr").groupKey,"database");
  assert.equal(pageIdFromPath("/nps-tcrr"),"nps-tcrr");
  assert.deepEqual(availablePermissions("nps-tcrr"),["view"]);
});

test("NPS compares raw D30, including zero targets, without rounding or inventing missing markets", () => {
  const header = "SA Date|Product|US D2|US D30|US Target|BR D2|BR D30|BR Target|IN D2|IN D30|IN Target|IT D2|IT D30|IT Target|PL D30|PL Target|PRC D2|PRC D30|US DIFF".split("|");
  const row = ["Jan 1, 2026","Example",1,4.99,5,"","","",0,0,0,"","","",30,29,12,18,0];
  const result = parseNps([header,row],new Set());
  assert.deepEqual(result.map(r=>r.group),["US","IN","PL","PRC"]);
  assert.equal(result[0].date,"2026-01-01");
  assert.ok(result.every(r=>!("change" in r)));
  assert.equal(result[1].gap,0);
  assert.equal(result[2].early,null);
  assert.equal(result[2].gap,1);
  assert.equal(result[3].gap,null);
  assert.deepEqual(score("NPS",result.map(r=>r.gap)),{met:2,missed:1,scored:3,rate:2/3});
  assert.equal(score("NPS",[null]).rate,null);
  assert.deepEqual(parseNps([header,row],new Set(["example"])),[]);
});

test("NPS reads PL D2 and PRC D30/Target in the 26-column layout, ignoring rounded DIFF", () => {
  const header = ["SA Date", "Product", ...["US","BR","IN","IT","PL","PRC"].flatMap(m =>
    ["D2","D30","Target","DIFF"].map(field => m + " " + field))];
  const row = ["Jan 1, 2026", "Example", ...Array(16).fill(""), 0, 50, 48, 2, 60, 67.5, 70, -3];
  const readings = parseNps([header, row], new Set());
  assert.deepEqual(readings.map(r => [r.group, r.early, r.actual, r.goal, r.gap]), [
    ["PL", 0, 50, 48, 2], ["PRC", 60, 67.5, 70, -2.5],
  ]);
});

test("NPS compares markets by project and SA date without merging variants or using rounded DIFF", () => {
  const header = "SA Date|Product|US D2|US D30|US Target|BR D2|BR D30|BR Target|IN D2|IN D30|IN Target|IT D2|IT D30|IT Target|PL D30|PL Target|PRC D2|PRC D30|US DIFF".split("|");
  const rows = parseNps([header, ["Jan 1, 2025","Model",1,20,25,4,-5,0], ["Feb 2, 2026","Model",0,10,10], ["Feb 3, 2026","Other","","","",8,12,9]],new Set());
  const projects = npsProjects(rows);
  assert.deepEqual(projects.map(p=>p.date),["2026-02-03","2026-02-02","2025-01-01"]);
  assert.equal(projects[0].readings.has("US"),false);
  assert.equal(projects[1].readings.get("US").gap,0);
  assert.equal(projects[2].readings.get("US").gap,-5);
  assert.equal(projects[2].readings.get("BR").gap,-5);
});

test("TCRR preserves repeat projects and separates missing MoM from zero", () => {
  const header = "Brand|product 层次结构 - product_family|product 层次结构 - product|project|odm|TCRR_w|TCRRGoal_w|Remorse_w|RemorseGoal_w|Warranty_w|WarrantyGoal_w|MoM%".split("|");
  const row = ["Brand","Series","A","One","Team",2,2,0,1,2,1,0.25];
  const rows = parseTcrr([header,row,["Brand","Series","B","One","Team",3,2]],new Set());
  assert.deepEqual(rows.map(r=>r.change),[25,null]);
  assert.equal(score("TCRR",rows.map(r=>r.gap)).rate,0.5);
  assert.deepEqual(parseTcrr([header,row],new Set(["one"])),[]);
  assert.throws(()=>parseTcrr([header.slice(1,6),row],new Set()),/Missing report column/);
});
