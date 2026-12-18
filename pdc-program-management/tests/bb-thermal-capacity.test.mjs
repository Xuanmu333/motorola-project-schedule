import assert from "node:assert/strict";
import { test } from "node:test";
import { functionSheetFromCategory } from "../src/lib/function-data.ts";
import { sortDissipationRows } from "../src/lib/thermal-dissipation-sort.ts";

test("sorts full records numerically before pagination, keeps blanks last and leaves saved order intact", () => {
  const rows = [["P10","10"],["P2",""],["P1","2.9"],["P3","-1"],["P4","2.10"],["P5","2.10"]];
  const sort = (column, direction) => sortDissipationRows(rows,{column,direction}).map(row=>row[0]);
  assert.deepEqual(sort(1,"ascending"),["P3","P4","P5","P1","P10","P2"]);
  assert.deepEqual(sort(1,"descending"),["P10","P1","P4","P5","P3","P2"]);
  assert.deepEqual(sort(0,"ascending"),["P1","P2","P3","P4","P5","P10"]);
  assert.equal(rows[0][0],"P10");
});

test("BB thermal capacity uses the English workbook tab, not its translated display label", () => {
  assert.equal(functionSheetFromCategory("bb", "thermal-capacity")?.title, "Thermal Dissipation");
});
