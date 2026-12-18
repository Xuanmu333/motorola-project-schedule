import {
  FTY_COLUMNS, FTY_SHEET, TITC_COLUMNS, gap, sortWeeks, stageLabel, stagesFor, validWeeks,
} from "../../src/lib/fty.ts";

const sources = [
  { kind: "fty", book: "1Ibviw_l4bBwpftONOHtHLr5HqCbeo_JwWbgMXgDlbz0", sheet: FTY_SHEET, columns: FTY_COLUMNS },
  { kind: "titc", book: "1g1LBoN6Z7mizaNifGUNow3if5UXKw24YiUbYMSsgUus", sheet: "titc_weekly", columns: TITC_COLUMNS },
];

function metricCells(target, cwv) {
  return [target, cwv, gap({ target, cwv })];
}

function weeklyTab(read, names, { kind, book, sheet, columns }) {
  const [table] = read(book, ["'" + sheet + "'"]);
  if (JSON.stringify(table?.[0]) !== JSON.stringify(columns)) throw Error("Unexpected source columns in " + sheet);
  const titc = kind === "titc";
  const weeksByProject = new Map();
  const keys = new Set();
  const stages = stagesFor(kind);
  for (let i = 1; i < table.length; i++) {
    const row = table[i];
    if (row.every(v => v === "" || v == null)) continue;
    const [id, stage, week] = row;
    const location = sheet + " row " + (i + 1);
    if (!names.has(id)) throw Error("Missing Roadmap project for " + location);
    const active = row[columns.indexOf("active")];
    const ratio = n => row[n] == null || row[n] === "" ? null : row[n];
    const item = { stage, week, target: ratio(3), cwv: ratio(4) };
    if (titc) Object.assign(item, { tcTarget: ratio(5), tcCwv: ratio(6) });
    if (typeof active !== "boolean" || !validWeeks([item], stages, kind)) throw Error("Invalid metric in " + location);
    const key = JSON.stringify([id, stage, week]);
    if (keys.has(key)) throw Error("Duplicate project/stage/week in " + location);
    keys.add(key);
    if (!active) continue;
    if (!weeksByProject.has(id)) weeksByProject.set(id, []);
    weeksByProject.get(id).push(item);
  }
  const rows = [];
  const ids = [...weeksByProject.keys()].sort((a, b) => names.get(a).localeCompare(names.get(b)) || a.localeCompare(b));
  for (const id of ids) {
    for (const item of sortWeeks(weeksByProject.get(id), kind)) {
      rows.push([names.get(id), stageLabel(item.stage), item.week, ...metricCells(item.target, item.cwv),
        ...(titc ? metricCells(item.tcTarget, item.tcCwv) : [])]);
    }
  }
  const metrics = titc ? ["TI Target", "TI CWV", "TI Gap", "TC Target", "TC CWV", "TC Gap"] : ["Target", "CWV", "Gap"];
  return { name: titc ? "TI TC" : "FTY", header: ["Project Name", "Stage", "Week", ...metrics], rows, percentFrom: 3 };
}

export function qualityTabs(read, roadmapRows) {
  const names = new Map();
  for (const { project_id: id, project_name: name } of roadmapRows) {
    if (typeof id !== "string" || !id.trim() || typeof name !== "string" || !name.trim() || names.has(id)) {
      throw Error("Invalid or duplicate project in Roadmap Onepage");
    }
    names.set(id, name);
  }
  return sources.map(source => weeklyTab(read, names, source));
}
