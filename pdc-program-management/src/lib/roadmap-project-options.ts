import "server-only";

import { cancelledRoadmapProjects, visibleRoadmapCellProjects } from "@/lib/roadmap-projects";
import { readRoadmap } from "@/lib/sheets";
import { createReadCache } from "@/lib/read-cache";

const cache = createReadCache(60_000, async () => {
  const { cells } = await readRoadmap();
  const projects = [...new Set(Object.values(cells).flatMap(byMonth => Object.values(byMonth).flatMap(visibleRoadmapCellProjects)))].sort();
  return { projects, cancelled: cancelledRoadmapProjects(cells) };
});
export const invalidateRoadmapProjectOptions = cache.invalidate;
export const loadRoadmapProjects = async () => (await cache.get()).projects;
export const loadCancelledProjects = async () => (await cache.get()).cancelled;
