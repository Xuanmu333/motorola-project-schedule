export type ChartProject = { project: string; productFamily: string; launchDate: string };
export const normalizeHeader = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");

export function chartNumber(value: string | undefined, percent = false) {
  const raw = value?.trim().replaceAll(",", "") ?? "";
  const text = percent ? raw.replace(/%$/, "").trim() : raw;
  if (!/^[-+]?(?:\d+\.?\d*|\.\d+)$/.test(text)) return null;
  const number = Number(text);
  return Number.isFinite(number) && number >= 0 ? number : null;
}

// Keep a sum and a count per metric: a missing value does not dilute that metric's average.
export function familyAverages<T extends object>(rows: string[][], projectColumn: number, projects: ChartProject[],
  readings: (row: string[]) => (number | null)[], fields: (means: (number | null)[]) => T) {
  if (projectColumn < 0) return [];
  const values = new Map<string, { sum: number; count: number }[]>();
  for (const row of rows) {
    const project = row[projectColumn]?.trim();
    if (!project) continue;
    const numbers = readings(row);
    let totals = values.get(project);
    if (!totals) { totals = numbers.map(() => ({ sum: 0, count: 0 })); values.set(project, totals); }
    numbers.forEach((value, i) => { if (value !== null) { totals[i].sum += value; totals[i].count++; } });
  }
  const metadata = new Map(projects.map(p => [p.project, p]));
  const groups = new Map<string, ({ project: string; launchDate: string } & T)[]>();
  for (const [project, totals] of values) {
    const info = metadata.get(project), family = info?.productFamily || "Uncategorized";
    let points = groups.get(family);
    if (!points) { points = []; groups.set(family, points); }
    points.push({ project, launchDate: info?.launchDate ?? "", ...fields(totals.map(v => v.count ? v.sum / v.count : null)) });
  }
  return [...groups].sort(([a], [b]) => a.localeCompare(b)).map(([family, points]) => ({
    family, points: points.sort((a, b) => (a.launchDate || "9999").localeCompare(b.launchDate || "9999") || a.project.localeCompare(b.project)),
  }));
}
