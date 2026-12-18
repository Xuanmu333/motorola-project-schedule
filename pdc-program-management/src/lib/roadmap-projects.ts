/**
 * A Roadmap cell can contain multiple independent projects, one per line.
 * Normalize them at the data boundary so every downstream picker and view
 * receives project names rather than the cell's combined display value.
 */
export function parseRoadmapCellProjects(value: unknown): { project: string; cancelled: boolean }[] {
  return String(value ?? "")
    .split(/\r\n?|\n/)
    .map((line) => {
      const text = line.trim();
      const cancelled = text.startsWith("~~") && text.endsWith("~~");
      return { project: cancelled ? text.slice(2, -2).trim() : text, cancelled };
    })
    .filter(({ project }) => Boolean(project));
}

export function formatRoadmapCellProjects(projects: { project: string; cancelled: boolean }[]): string {
  return projects.map(({ project, cancelled }) => cancelled ? `~~${project}~~` : project).join("\n");
}

export function splitRoadmapCellProjects(value: unknown): string[] {
  return [...new Set(parseRoadmapCellProjects(value).map(({ project }) => project))];
}

export function visibleRoadmapCellProjects(value: unknown): string[] {
  return [...new Set(parseRoadmapCellProjects(value).filter(entry => !entry.cancelled).map(entry => entry.project))];
}

export function cancelledRoadmapProjects(cells: Record<string, Record<string, string>>) {
  const cancelled = new Set<string>(), visible = new Set<string>();
  for (const row of Object.values(cells)) for (const cell of Object.values(row))
    for (const entry of parseRoadmapCellProjects(cell)) (entry.cancelled ? cancelled : visible).add(entry.project.toLowerCase());
  for (const name of visible) cancelled.delete(name);
  return cancelled;
}

export function fuzzyProjectMatch(project: string, query: string): boolean {
  const normalizedProject = project.toLowerCase();
  const normalizedQuery = query.trim().toLowerCase();
  if (!normalizedQuery || normalizedProject.includes(normalizedQuery)) return true;
  let queryIndex = 0;
  for (const character of normalizedProject) {
    if (character === normalizedQuery[queryIndex]) queryIndex += 1;
    if (queryIndex === normalizedQuery.length) return true;
  }
  return false;
}
