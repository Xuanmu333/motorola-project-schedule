import { chartNumber, familyAverages, normalizeHeader, type ChartProject as Project } from "./me-chart-series.ts";

export const ME_BORDER_FIELDS = {
  phone: ["Phone Top Border", "Phone Bot Border", "Phone Side Border"],
  cg: ["CG Top Border", "CG Bot Border", "CG Side Border"],
} as const;

export function meBorderColumns(headers: string[]) {
  const find = (label: string) => headers.findIndex((header) => normalizeHeader(header).startsWith(normalizeHeader(label)));
  return {
    project: headers.findIndex((header) => normalizeHeader(header) === "project"),
    phone: ME_BORDER_FIELDS.phone.map(find),
    cg: ME_BORDER_FIELDS.cg.map(find),
  };
}

export function meBorderGroups(headers: string[], rows: string[][], projects: Project[]) {
  const {project, phone, cg} = meBorderColumns(headers);
  const indices = [...phone, ...cg];
  return familyAverages(rows, project, projects, row => indices.map(i => chartNumber(row[i])),
    means => ({phone: means.slice(0, phone.length), cg: means.slice(phone.length)}));
}

export function meWatchBorderColumns(headers: string[]) {
  return {
    project: headers.findIndex((header) => normalizeHeader(header) === "productname"),
    width: headers.findIndex((header) => normalizeHeader(header) === "sideborderwmm"),
    length: headers.findIndex((header) => normalizeHeader(header) === "sideborderlmm"),
  };
}

export function meWatchBorderGroups(headers: string[], rows: string[][], projects: Project[]) {
  const {project, width, length} = meWatchBorderColumns(headers);
  return familyAverages(rows, project, projects, row => [chartNumber(row[width]), chartNumber(row[length])],
    ([width, length]) => ({width, length}));
}
