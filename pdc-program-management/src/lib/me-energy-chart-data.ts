import { chartNumber, familyAverages, normalizeHeader, type ChartProject as Project } from "./me-chart-series.ts";

export function meEnergyColumns(headers: string[]) {
  return {
    project: headers.findIndex((header) => normalizeHeader(header) === "project"),
    energy: headers.findIndex((header) => normalizeHeader(header).startsWith("energytovolume")),
  };
}

export function meEnergyGroups(headers: string[], rows: string[][], projects: Project[]) {
  const {project, energy} = meEnergyColumns(headers);
  return familyAverages(rows, project, projects, row => [chartNumber(row[energy], true)], ([value]) => ({value}));
}

export function parseWatchVolume(value: string | undefined): number | null {
  const text = value?.trim().replace(/[×xX]/g, "*").replace(/\s+/g, "") ?? "";
  const cylinder = /^[⌀øØφΦ]([\d.]+)\*([\d.]+)$/.exec(text);
  const rectangle = /^([\d.]+)\*([\d.]+)\*([\d.]+)$/.exec(text);
  const dimensions = cylinder ? cylinder.slice(1).map(Number) : rectangle ? rectangle.slice(1).map(Number) : [];
  if (!dimensions.length || dimensions.some((number) => !Number.isFinite(number) || number <= 0)) return null;
  return cylinder ? Math.PI * (dimensions[0] / 2) ** 2 * dimensions[1] : dimensions[0] * dimensions[1] * dimensions[2];
}

export function meWatchEnergyColumns(headers: string[]) {
  return {
    project: headers.findIndex((header) => normalizeHeader(header) === "productname"),
    size: headers.findIndex((header) => normalizeHeader(header).startsWith("sizelxwxh")),
    battery: headers.findIndex((header) => normalizeHeader(header) === "batterymah"),
  };
}

export function meWatchEnergyGroups(headers: string[], rows: string[][], projects: Project[]) {
  const {project, battery, size} = meWatchEnergyColumns(headers);
  return familyAverages(rows, project, projects, row => {
    const capacity = chartNumber(row[battery], true), volume = parseWatchVolume(row[size]);
    return [capacity !== null && volume !== null ? capacity / volume : null];
  }, ([value]) => ({value}));
}
