import { chartNumber, familyAverages, normalizeHeader, type ChartProject as Project } from "./me-chart-series.ts";

export function meScreenRatioColumns(headers: string[]) {
  return {
    project: headers.findIndex((header) => ["project", "productname"].includes(normalizeHeader(header))),
    housing: headers.findIndex((header) => normalizeHeader(header) === "aatohousingratio"),
    lens: headers.findIndex((header) => normalizeHeader(header) === "aatolensratio"),
  };
}

export function meScreenRatioGroups(headers: string[], rows: string[][], projects: Project[]) {
  const {project, housing, lens} = meScreenRatioColumns(headers);
  return familyAverages(rows, project, projects, row => [chartNumber(row[housing], true), chartNumber(row[lens], true)],
    ([housing, lens]) => ({housing, lens}));
}
