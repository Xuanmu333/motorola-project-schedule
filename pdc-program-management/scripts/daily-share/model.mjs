import { overviewData } from "./overview.mjs";
import { qualityTabs } from "./quality.mjs";

export function buildTabs(read, ids) {
  const {tab, roadmapRows} = overviewData(read, ids);
  return [tab, ...qualityTabs(read, roadmapRows)];
}
