export type Metric = "NPS" | "TCRR";
type Cell = string | number | boolean | null | undefined;
type Grid = Cell[][];
export const markets = ["US", "BR", "IN", "IT", "PL", "PRC"];
const text = (v: Cell) => String(v ?? "").trim();
function number(v: Cell) {
  const s = text(v);
  if (!s) return null;
  const n = Number(s.replace(/%$/, ""));
  return Number.isFinite(n) ? n : null;
}

export function difference(actual: number | null, goal: number | null) {
  return actual === null || goal === null ? null : actual - goal;
}

function columns(header: Cell[], names: string[]) {
  const fields = header.map(text);
  return names.map(name => {
    const i = fields.indexOf(name);
    if (i < 0) throw Error("Missing report column: " + name);
    return i;
  });
}

function saDate(value: Cell) {
  const ms = typeof value === "number" ? (value - 25569) * 86400000 : Date.parse(text(value) + " UTC");
  return Number.isFinite(ms) ? new Date(ms).toISOString().slice(0, 10) : "";
}

export function parseNps([header = [], ...rows]: Grid, cancelled: Set<string>) {
  const [date, name] = columns(header, ["SA Date", "Product"]);
  const fields = markets.map(market => {
    const [d30] = columns(header, [market + " D30"]);
    // Older sheets had neither PL D2 nor PRC Target.
    const d2 = market === "PL" ? header.map(text).indexOf("PL D2") : columns(header, [market + " D2"])[0];
    const target = market === "PRC" ? header.map(text).indexOf("PRC Target") : columns(header, [market + " Target"])[0];
    return { market, d2, d30, target };
  });
  return rows.flatMap((row, index) => {
    const product = text(row[name]);
    if (!product || cancelled.has(product.toLowerCase())) return [];
    const dateText = saDate(row[date]);
    return fields.flatMap(({ market, d2, d30, target }) => {
      const early = number(row[d2]), actual = number(row[d30]), goal = number(row[target]);
      if (early === null && actual === null && goal === null) return [];
      return [{ id: index + "-" + market, product, group: market, segment: dateText.slice(0,4),
        sourceRow: index, date: dateText, early, actual, goal, gap: difference(actual, goal) }];
    });
  });
}

export function parseTcrr([header = [], ...rows]: Grid, cancelled: Set<string>) {
  const [family, name, project, odm, total, goal, remorse, rg, warranty, wg, mom] = columns(header,
    ["product 层次结构 - product_family", "product 层次结构 - product", "project", "odm", "TCRR_w", "TCRRGoal_w",
      "Remorse_w", "RemorseGoal_w", "Warranty_w", "WarrantyGoal_w", "MoM%"]);
  return rows.flatMap((row, index) => {
    const code = text(row[project]), product = text(row[name]);
    if ((!product && !code) || cancelled.has(code.toLowerCase())) return [];
    const actual = number(row[total]), target = number(row[goal]), change = number(row[mom]);
    return [{ id: String(index), product, project: code, group: text(row[family]), segment: text(row[odm]),
      actual, goal: target, gap: difference(actual, target),
      remorse: number(row[remorse]), remorseGoal: number(row[rg]),
      warranty: number(row[warranty]), warrantyGoal: number(row[wg]),
      change: change === null ? null : change * (text(row[mom]).endsWith("%") ? 1 : 100) }];
  });
}

export type Report = { NPS: ReturnType<typeof parseNps>; TCRR: ReturnType<typeof parseTcrr> };
export type NpsRow = Report["NPS"][number];

// One comparison row per source record, even if project names repeat across SA dates.
export function npsProjects(rows: NpsRow[]) {
  const projects = new Map<number, { id: number; product: string; date: string; readings: Map<string, NpsRow> }>();
  for (const row of rows) {
    const project = projects.get(row.sourceRow) ?? { id: row.sourceRow, product: row.product, date: row.date, readings: new Map<string, NpsRow>() };
    project.readings.set(row.group, row);
    projects.set(row.sourceRow, project);
  }
  return [...projects.values()].sort((a, b) => b.date.localeCompare(a.date));
}

export function outcome(metric: Metric, gap: number | null) {
  if (gap === null) return "Unscored";
  return (metric === "NPS" ? gap >= 0 : gap <= 0) ? "On target" : "Off target";
}

export function score(metric: Metric, gaps: (number | null)[]) {
  const scored = gaps.filter(v => v !== null).length;
  const met = gaps.filter(v => outcome(metric, v) === "On target").length;
  return { scored, met, missed: scored - met, rate: scored ? met / scored : null };
}
