export type AccessPermission = "view" | "edit";

export interface AccessPage {
  id: string;
  label: string;
  path: string;
  group: "Database" | "Function" | "Toolbox" | "AI";
}

export const ACCESS_PAGES: AccessPage[] = [
  { id: "roadmap", label: "Roadmap", path: "/roadmap", group: "Database" },
  { id: "schedule", label: "Schedule · Overview", path: "/schedule", group: "Database" },
  { id: "schedule-hw", label: "Schedule · HW Status", path: "/schedule?status=hw", group: "Database" },
  { id: "schedule-sw", label: "Schedule · SW Status", path: "/schedule?status=sw", group: "Database" },
  { id: "schedule-camera", label: "Schedule · Camera Status", path: "/schedule?status=camera", group: "Database" },
  { id: "resource", label: "Resource", path: "/resource", group: "Database" },
  { id: "prototype", label: "Prototype", path: "/prototype", group: "Database" },
  { id: "development", label: "Development", path: "/development", group: "Database" },
  { id: "component", label: "Component", path: "/component", group: "Database" },
  { id: "topic-sharing", label: "Topic Sharing", path: "/topic-sharing", group: "Database" },
  { id: "fupan", label: "Fupan", path: "/fupan", group: "Database" },
  { id: "function-me", label: "ME", path: "/function/me", group: "Function" },
  { id: "function-bb", label: "BB", path: "/function/bb", group: "Function" },
  { id: "function-rf", label: "RF", path: "/function/rf", group: "Function" },
  { id: "function-ant", label: "ANT", path: "/function/ant", group: "Function" },
  { id: "function-audio", label: "Audio", path: "/function/audio", group: "Function" },
  { id: "function-se", label: "SE", path: "/function/se", group: "Function" },
  { id: "toolbox-process", label: "Process", path: "/toolbox/process", group: "Toolbox" },
  { id: "toolbox-template", label: "Template", path: "/toolbox/template", group: "Toolbox" },
  { id: "toolbox-checklist", label: "Checklist", path: "/toolbox/checklist", group: "Toolbox" },
  { id: "toolbox-guidance", label: "Guidance", path: "/toolbox/guidance", group: "Toolbox" },
  { id: "toolbox-big-rule", label: "Big Rule", path: "/toolbox/big-rule", group: "Toolbox" },
  { id: "toolbox-others", label: "Others", path: "/toolbox/others", group: "Toolbox" },
  { id: "ai-assistant", label: "AI Assistant", path: "/ai-assistant", group: "AI" },
];

export function pageIdFromPath(pathname: string): string | null {
  return ACCESS_PAGES.find(
    (page) => !page.path.includes("?") && (pathname === page.path || pathname.startsWith(`${page.path}/`)),
  )?.id ?? null;
}

export function isAccessPageId(value: string): boolean {
  return value === "*" || ACCESS_PAGES.some((page) => page.id === value);
}
