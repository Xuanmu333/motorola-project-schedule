import type { SeProduct } from "./se-data";

export function industryRoadmap(products: SeProduct[]) {
  const brands = new Map<string, Map<string, SeProduct[]>>();
  const dates: string[] = [];
  let undated = 0;
  for (const p of products) {
    if (!brands.has(p.brand)) brands.set(p.brand, new Map());
    const launches = brands.get(p.brand)!;
    if (!launches.has(p.month)) launches.set(p.month, []);
    launches.get(p.month)!.push(p);
    if (p.month) dates.push(p.month);
    else undated++;
  }
  dates.sort(); // launch_month is validated as YYYY-MM by readSeTables.
  const years: {year:number; months:string[]}[] = [];
  if (dates.length) {
    const [firstYear, firstMonth] = dates[0].split("-").map(Number);
    const [lastYear, lastMonth] = dates[dates.length-1].split("-").map(Number);
    for (let year=firstYear; year<=lastYear; year++) {
      const months = [];
      for (let month=year===firstYear?firstMonth:1; month<=(year===lastYear?lastMonth:12); month++)
        months.push(year+"-"+String(month).padStart(2,"0"));
      years.push({year,months});
    }
  }
  return {brands,years,undated};
}
