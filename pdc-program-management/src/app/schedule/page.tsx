"use client";

import { useEffect, useMemo, useState, type DragEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  CheckCircle,
  Warning,
} from "@phosphor-icons/react";
import {
  CAMERA_MILESTONES,
  CAMERA_HEATMAP_GROUPS,
  HW_MILESTONES,
  ISSUE_FIELDS,
  PROJECT_PHASES,
  SCHEDULE_TABLES,
  SW_MILESTONES,
  type RiskLevel,
  type ScheduleDashboardData,
  type ScheduleSheetName,
} from "@/lib/schedule-dashboard";

type Workspace =
  | "overview"
  | "schedules"
  | "heatmaps"
  | "briefs"
  | "review360"
  | "esg"
  | "altDvt"
  | "lotX"
  | "performance"
  | "titc";
type IssueSheet = keyof typeof ISSUE_FIELDS;
type DomainWorkspace = "schedules" | "heatmaps" | "briefs";
type IssueTextStyle = { color: string; size: number; bold: boolean };
type ProjectStatusValue = "" | "on_track" | "middle_risk" | "high_risk";

const PROJECT_DRAG_TYPE = "application/x-pdc-project";
const STATUS_DRAG_TYPE = "application/x-pdc-status";
const NOT_STARTED_DRAG_VALUE = "__not_started__";

const RISK_STYLE: Record<RiskLevel, { label: string; color: string; tint: string }> = {
  low: { label: "Low risk", color: "#28A96B", tint: "#EAF8F0" },
  middle: { label: "Middle risk", color: "#E9A23B", tint: "#FFF5DC" },
  high: { label: "High risk", color: "#E25151", tint: "#FFE9E7" },
};

const REFERENCE_LINKS: Record<string, string> = {
  CTS: "https://docs.google.com/presentation/d/1hM51rbvRBOEGmw38eMTTdSQBYw-c_FAkT0cJ9KLPGZw/edit#slide=id.g37b056ec8cb_0_14",
  "A16.R3": "https://docs.google.com/spreadsheets/d/1f6SWajhUqhdDL8ouSnuQHOUHj6CGHRNonPGMwoKOeuc/edit?gid=0#gid=0",
  Stability: "https://docs.google.com/spreadsheets/d/1UYXT5yi5ZcxqYzF6Nw7mobRE4KHNMe0HqL-pC1Lvn9E/edit?gid=28019296#gid=28019296",
  Camera: "https://docs.google.com/presentation/d/1rgilQ6W-UINgA9xXkxcNlbi5dg0l65Bd7qKptP3wNN4/edit?slide=id.g276643fb874_0_816#slide=id.g276643fb874_0_816",
};

const workspaceItems: { key: Workspace; label: string; description: string }[] = [
  { key: "overview", label: "Overview", description: "Projects in development" },
];

const projectWorkspaceItems: { key: Exclude<Workspace, "overview">; label: string; placeholder?: boolean }[] = [
  { key: "schedules", label: "HW Status" },
  { key: "heatmaps", label: "SW Status" },
  { key: "briefs", label: "Camera Status" },
  { key: "review360", label: "360° Review Status", placeholder: true },
  { key: "esg", label: "ESG", placeholder: true },
  { key: "altDvt", label: "ALT/DVT Summary", placeholder: true },
  { key: "lotX", label: "Lot X", placeholder: true },
  { key: "performance", label: "Performance Card", placeholder: true },
  { key: "titc", label: "TITC", placeholder: true },
];

const DOMAIN_CONFIG: Record<DomainWorkspace, {
  label: string;
  schedule: "HW Schedule" | "SW Schedule" | "Camera Schedule";
  heatmap: "HW Heatmap" | "SW Heatmap" | "Camera Heatmap";
  issues: IssueSheet;
}> = {
  schedules: { label: "HW", schedule: "HW Schedule", heatmap: "HW Heatmap", issues: "HW Issues" },
  heatmaps: { label: "SW", schedule: "SW Schedule", heatmap: "SW Heatmap", issues: "SW Issues" },
  briefs: { label: "Camera", schedule: "Camera Schedule", heatmap: "Camera Heatmap", issues: "Camera Issues" },
};

const DOMAIN_MILESTONES: Record<DomainWorkspace, readonly string[]> = {
  schedules: HW_MILESTONES,
  heatmaps: SW_MILESTONES,
  briefs: CAMERA_MILESTONES,
};

const DEFAULT_ISSUE_STYLE: IssueTextStyle = { color: "#33415C", size: 13, bold: false };

function parseIssueStyle(value: string): IssueTextStyle {
  try {
    const parsed = JSON.parse(value) as Partial<IssueTextStyle>;
    return {
      color: typeof parsed.color === "string" ? parsed.color : DEFAULT_ISSUE_STYLE.color,
      size: typeof parsed.size === "number" && parsed.size >= 11 && parsed.size <= 24 ? parsed.size : DEFAULT_ISSUE_STYLE.size,
      bold: parsed.bold === true,
    };
  } catch {
    return DEFAULT_ISSUE_STYLE;
  }
}

const HEALTH_ITEMS = [
  { label: "On Track", status: "on_track", stat: "onTrack", icon: CheckCircle, color: "#1FA76A", tint: "#E5F7EE" },
  { label: "Middle Risk", status: "middle_risk", stat: "middleRisk", icon: Warning, color: "#E5A12B", tint: "#FFF3D9" },
  { label: "High Risk", status: "high_risk", stat: "highRisk", icon: Warning, color: "#E54865", tint: "#FFE8EE" },
  { label: "Not Started", status: "", stat: "notStarted", icon: CheckCircle, color: "#748196", tint: "#F0F3F6" },
] as const;

const PROJECT_STATUS_STYLE: Record<ProjectStatusValue, { color: string; tint: string; border: string }> = {
  "": { color: "#748196", tint: "#FFFFFF", border: "rgba(15,23,42,0.055)" },
  on_track: { color: "#1FA76A", tint: "#F0FAF5", border: "rgba(31,167,106,0.28)" },
  middle_risk: { color: "#D99216", tint: "#FFF8E8", border: "rgba(229,161,43,0.34)" },
  high_risk: { color: "#E54865", tint: "#FFF1F4", border: "rgba(229,72,101,0.34)" },
};

function fuzzyProjectMatch(project: string, query: string): boolean {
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

function ProjectPill({ project, canEdit, onStart, onOpen }: { project: string; canEdit: boolean; onStart: (project: string) => void; onOpen: (project: string) => void }) {
  return (
    <div
      draggable={canEdit}
      onDragStart={(event) => {
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData(PROJECT_DRAG_TYPE, project);
        event.dataTransfer.setData("text/plain", project);
        onStart(project);
      }}
      onClick={() => onOpen(project)}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") onOpen(project);
      }}
      role="button"
      tabIndex={0}
      className={`group flex items-center justify-between gap-3 rounded-xl border border-black/[0.07] bg-white px-3 py-2.5 text-[12.5px] font-medium text-[#26344E] shadow-[0_6px_16px_-14px_rgba(11,18,32,0.45)] transition-transform hover:-translate-y-px ${canEdit ? "cursor-grab active:cursor-grabbing" : "cursor-pointer"}`}
    >
      <span className="truncate">{project}</span>
    </div>
  );
}

function StageProjectCard({
  project,
  productFamily,
  owner,
  status,
  canEdit,
  onStart,
  onOpen,
  onStatusDrop,
}: {
  project: string;
  productFamily?: string;
  owner?: string;
  status: ProjectStatusValue;
  canEdit: boolean;
  onStart: (project: string) => void;
  onOpen: (project: string) => void;
  onStatusDrop: (project: string, status: ProjectStatusValue) => void;
}) {
  const statusStyle = PROJECT_STATUS_STYLE[status] ?? PROJECT_STATUS_STYLE[""];
  return (
    <div
      draggable={canEdit}
      onDragStart={(event) => {
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData(PROJECT_DRAG_TYPE, project);
        event.dataTransfer.setData("text/plain", project);
        onStart(project);
      }}
      onDragOver={(event) => {
        if (!canEdit || !event.dataTransfer.types.includes(STATUS_DRAG_TYPE)) return;
        event.preventDefault();
        event.stopPropagation();
        event.dataTransfer.dropEffect = "copy";
      }}
      onDrop={(event) => {
        const rawStatus = event.dataTransfer.getData(STATUS_DRAG_TYPE);
        if (!rawStatus) return;
        event.preventDefault();
        event.stopPropagation();
        const nextStatus = rawStatus === NOT_STARTED_DRAG_VALUE ? "" : rawStatus as ProjectStatusValue;
        onStatusDrop(project, nextStatus);
      }}
      onClick={() => onOpen(project)}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") onOpen(project);
      }}
      role="button"
      tabIndex={0}
      className="rounded-[13px] border px-3 py-3 text-left shadow-[0_9px_24px_-16px_rgba(15,23,42,0.42)] outline-none transition-[transform,box-shadow,background-color,border-color] hover:-translate-y-0.5 hover:shadow-[0_13px_28px_-15px_rgba(15,23,42,0.48)] active:scale-[0.985] focus-visible:ring-2 focus-visible:ring-[#0066FF]/25"
      style={{ backgroundColor: statusStyle.tint, borderColor: statusStyle.border }}
    >
      <p className="truncate text-[11px] font-semibold tracking-[-0.01em] text-[#273247]">{project}</p>
      <p className="mt-1.5 truncate text-[9.5px] font-medium text-[#778397]">
        {productFamily || "Uncategorized"}
      </p>
      <p className="mt-1.5 truncate text-[9.5px] text-[#8792A5]">
        Owner&nbsp;&nbsp; <span className="font-medium text-[#4B5870]">{owner || "Not assigned"}</span>
      </p>
    </div>
  );
}

function parseScheduleDate(value: string): Date | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(trimmed);
  const slash = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(trimmed);
  if (iso) return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
  if (slash) {
    const shortYear = Number(slash[3]);
    const year = slash[3].length === 2 ? 2000 + shortYear : shortYear;
    return new Date(year, Number(slash[1]) - 1, Number(slash[2]));
  }
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function isAtLeastNinetyDaysAfterOk2Ship(value: string): boolean {
  const ok2Ship = parseScheduleDate(value);
  if (!ok2Ship) return false;
  const cutoff = new Date();
  cutoff.setHours(0, 0, 0, 0);
  cutoff.setDate(cutoff.getDate() - 90);
  return ok2Ship <= cutoff;
}

function dateInputValue(value: string): string {
  const date = parseScheduleDate(value);
  if (!date) return "";
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function scheduleGap(porValue: string, cwvValue: string): number | null {
  const por = parseScheduleDate(porValue);
  const cwv = parseScheduleDate(cwvValue);
  if (!por || !cwv) return null;
  const millisecondsPerDay = 24 * 60 * 60 * 1000;
  return Math.round((por.getTime() - cwv.getTime()) / millisecondsPerDay);
}

function IssueEditor({
  field,
  sheet,
  project,
  value,
  formatValue,
  canEdit,
  onSave,
}: {
  field: string;
  sheet: IssueSheet;
  project: string;
  value: string;
  formatValue: string;
  canEdit: boolean;
  onSave: (sheet: ScheduleSheetName, project: string, field: string, value: string) => void;
}) {
  const [style, setStyle] = useState<IssueTextStyle>(() => parseIssueStyle(formatValue));

  function updateStyle(next: IssueTextStyle) {
    setStyle(next);
    onSave(sheet, project, `${field} Format`, JSON.stringify(next));
  }

  return (
    <div className="rounded-2xl border border-black/[0.07] bg-white p-4 shadow-[0_16px_36px_-32px_rgba(11,18,32,0.55)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[12px] font-semibold text-[#26344E]">{field}</p>
          <p className="mt-1 text-[9px] uppercase tracking-[0.13em] text-[#A0AEC0]">{sheet} · {project}</p>
        </div>
        <div className="flex items-center gap-1 rounded-lg border border-black/[0.07] bg-[#F5F7FA] p-1" aria-label={`${field} text formatting`}>
          <label className="grid h-7 w-8 cursor-pointer place-items-center rounded-md bg-white text-[11px] font-semibold shadow-sm" title="Text color">
            A
            <span className="absolute mt-4 h-0.5 w-3" style={{ backgroundColor: style.color }} />
            <input
              type="color"
              value={style.color}
              disabled={!canEdit}
              onChange={(event) => updateStyle({ ...style, color: event.target.value })}
              className="sr-only"
            />
          </label>
          <select
            aria-label="Font size"
            value={style.size}
            disabled={!canEdit}
            onChange={(event) => updateStyle({ ...style, size: Number(event.target.value) })}
            className="h-7 rounded-md border-0 bg-white px-1.5 text-[10px] font-medium text-[#4A5A74] shadow-sm outline-none"
          >
            {[11, 13, 15, 18, 22].map((size) => <option key={size} value={size}>{size}px</option>)}
          </select>
          <button
            type="button"
            disabled={!canEdit}
            aria-pressed={style.bold}
            title="Bold"
            onClick={() => updateStyle({ ...style, bold: !style.bold })}
            className={`grid h-7 w-8 place-items-center rounded-md text-[12px] font-bold transition-colors ${style.bold ? "bg-[#0B1220] text-white" : "bg-white text-[#33415C] shadow-sm"}`}
          >
            B
          </button>
        </div>
      </div>
      <textarea
        key={`${project}:${field}:${value}`}
        defaultValue={value}
        disabled={!canEdit}
        onBlur={(event) => {
          if (event.currentTarget.value !== value) onSave(sheet, project, field, event.currentTarget.value);
        }}
        rows={sheet === "Camera Issues" ? 5 : 7}
        placeholder="Add the latest signal, owner, decision, and next action…"
        className="mt-3 w-full resize-y rounded-xl border border-black/[0.08] bg-[#FBFCFE] px-3.5 py-3 leading-6 outline-none transition-colors placeholder:text-[#B3BDCC] focus:border-[#0066FF]/45 focus:bg-white disabled:cursor-default"
        style={{ color: style.color, fontSize: `${style.size}px`, fontWeight: style.bold ? 700 : 400 }}
      />
    </div>
  );
}

function EmptyProjectWorkspace() {
  return (
    <div className="rounded-2xl border border-dashed border-black/[0.10] bg-[#FBFCFE] px-6 py-16 text-center">
      <p className="text-[13px] font-semibold text-[#354158]">Select a project to open its workspace</p>
      <p className="mt-2 text-[11px] text-[#8794AA]">Use Search project above to find any Roadmap project.</p>
    </div>
  );
}

export default function SchedulePage() {
  const [payload, setPayload] = useState<ScheduleDashboardData | null>(null);
  const [workspace, setWorkspace] = useState<Workspace>("overview");
  const [selectedProject, setSelectedProject] = useState("");
  const [draggedProject, setDraggedProject] = useState<string | null>(null);
  const [draggedStatus, setDraggedStatus] = useState<ProjectStatusValue | null>(null);
  const [draggedRisk, setDraggedRisk] = useState<RiskLevel | null>(null);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [projectDockOpen, setProjectDockOpen] = useState(false);
  const [projectQuery, setProjectQuery] = useState("");
  const [projectPickerOpen, setProjectPickerOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/schedule-dashboard", { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error ?? "Unable to load schedule workspace");
        return body as ScheduleDashboardData;
      })
      .then((body) => {
        if (cancelled) return;
        setPayload(body);
        if (body.syncWarning) setMessage(body.syncWarning);
      })
      .catch((error) => {
        if (!cancelled) setMessage(error instanceof Error ? error.message : "Unable to load schedule workspace");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const canEdit = payload?.canEdit ?? false;
  const roadmapProjects = useMemo(() => payload?.roadmapProjects ?? [], [payload?.roadmapProjects]);
  const domain = workspace === "schedules" || workspace === "heatmaps" || workspace === "briefs"
    ? DOMAIN_CONFIG[workspace]
    : null;

  const phaseGroups = useMemo(() => {
    const groups = Object.fromEntries(PROJECT_PHASES.map((phase) => [phase, [] as string[]])) as Record<
      (typeof PROJECT_PHASES)[number],
      string[]
    >;
    for (const project of roadmapProjects) {
      const schedule = payload?.tables["HW Schedule"][project];
      if (isAtLeastNinetyDaysAfterOk2Ship(schedule?.OK2Ship ?? "")) continue;
      const raw = schedule?.Phase ?? "";
      const phase = raw === "Ship" ? "OK2Ship" : raw;
      if ((PROJECT_PHASES as readonly string[]).includes(phase)) {
        groups[phase as (typeof PROJECT_PHASES)[number]].push(project);
      }
    }
    return groups;
  }, [payload, roadmapProjects]);

  const availableProjects = useMemo(() => {
    return roadmapProjects.filter((project) => {
      const schedule = payload?.tables["HW Schedule"][project];
      const storedPhase = schedule?.Phase === "Ship" ? "OK2Ship" : schedule?.Phase ?? "";
      const assignedPhase = (PROJECT_PHASES as readonly string[]).includes(storedPhase);
      const retired = isAtLeastNinetyDaysAfterOk2Ship(schedule?.OK2Ship ?? "");
      return !retired && !assignedPhase;
    });
  }, [payload, roadmapProjects]);

  const assignedProjects = useMemo(
    () => PROJECT_PHASES.flatMap((phase) => phaseGroups[phase]),
    [phaseGroups],
  );

  const healthStats = useMemo(() => {
    const status = { onTrack: 0, middleRisk: 0, highRisk: 0, notStarted: 0 };
    for (const project of assignedProjects) {
      const value = payload?.tables["HW Schedule"][project]?.Status;
      if (value === "on_track") status.onTrack += 1;
      else if (value === "middle_risk") status.middleRisk += 1;
      else if (value === "high_risk") status.highRisk += 1;
      else status.notStarted += 1;
    }
    return status;
  }, [assignedProjects, payload]);

  const filteredProjects = useMemo(
    () => roadmapProjects.filter((project) => fuzzyProjectMatch(project, projectQuery)).slice(0, 10),
    [projectQuery, roadmapProjects],
  );

  function setLocalCell(sheet: ScheduleSheetName, project: string, field: string, value: string) {
    setPayload((current) => {
      if (!current) return current;
      return {
        ...current,
        tables: {
          ...current.tables,
          [sheet]: {
            ...current.tables[sheet],
            [project]: { ...current.tables[sheet][project], [field]: value },
          },
        },
      };
    });
  }

  async function saveCell(sheet: ScheduleSheetName, project: string, field: string, value: string) {
    if (!canEdit) {
      setMessage("Sign in with an approved account to edit Schedule data.");
      return;
    }
    const previous = payload?.tables[sheet][project]?.[field] ?? "";
    const key = `${sheet}:${project}:${field}`;
    setLocalCell(sheet, project, field, value);
    setSavingKey(key);
    setMessage(null);
    try {
      const response = await fetch("/api/schedule-dashboard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sheet, project, field, value }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Save failed");
    } catch (error) {
      setLocalCell(sheet, project, field, previous);
      setMessage(error instanceof Error ? error.message : "Save failed");
    } finally {
      setSavingKey((current) => (current === key ? null : current));
    }
  }

  function allowDrop(event: DragEvent) {
    if (canEdit) event.preventDefault();
  }

  function dropProjectIntoPhase(event: DragEvent<HTMLElement>, phase: (typeof PROJECT_PHASES)[number]) {
    event.preventDefault();
    const project = event.dataTransfer.getData(PROJECT_DRAG_TYPE)
      || event.dataTransfer.getData("text/plain")
      || draggedProject;
    if (project) saveCell("HW Schedule", project, "Phase", phase);
    setDraggedProject(null);
  }

  function openProject(project: string) {
    setSelectedProject(project);
    setProjectQuery("");
    setProjectPickerOpen(false);
    setWorkspace("schedules");
    setProjectDockOpen(false);
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-[1600px] px-6 py-14 lg:px-10">
        <div className="h-7 w-64 animate-pulse rounded-lg bg-[#DDE6F5]" />
        <div className="mt-3 h-4 w-[420px] animate-pulse rounded bg-[#E8EDF5]" />
        <div className="mt-10 h-[420px] animate-pulse rounded-3xl border border-black/[0.05] bg-white" />
      </div>
    );
  }

  return (
    <div className="flex min-h-[calc(100vh-72px)] flex-col bg-[#fafafa] px-5 pb-4 pt-4 text-[#0B1220] sm:px-8 lg:px-10">
      <motion.section
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="min-h-0 w-full flex-1 overflow-hidden rounded-2xl bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03),0_16px_48px_-20px_rgba(15,23,42,0.10)]"
      >
        <div className="relative z-20 flex gap-1 overflow-visible border-b border-black/[0.06] px-4 pt-3 sm:px-6 lg:px-8">
          {workspaceItems.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                setWorkspace(item.key);
                setSelectedProject("");
                setProjectQuery("");
                setProjectPickerOpen(false);
              }}
              className={`relative min-w-[165px] px-4 pb-4 pt-2 text-left outline-none transition-colors ${workspace === item.key ? "text-[#0B1220]" : "text-[#8794AA] hover:text-[#3D4A63]"}`}
            >
              <span className="block text-[13px] font-semibold">{item.label}</span>
              {item.description && <span className="mt-0.5 block text-[10px]">{item.description}</span>}
              {workspace === item.key && (
                <motion.span layoutId="workspace-active" className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-[#0066FF]" />
              )}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setWorkspace(workspace === "overview" ? "schedules" : workspace)}
            className={`relative min-w-[165px] px-4 pb-4 pt-2 text-left outline-none transition-colors ${workspace !== "overview" ? "text-[#0B1220]" : "text-[#8794AA] hover:text-[#3D4A63]"}`}
          >
            <span className="block truncate text-[13px] font-semibold">
              {selectedProject || "Project workspace"}
            </span>
            {selectedProject && <span className="mt-0.5 block text-[10px]">Project workspace</span>}
            {workspace !== "overview" && (
              <motion.span layoutId="workspace-active" className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-[#0066FF]" />
            )}
          </button>
          {workspace === "overview" && (
            <div className="ml-auto flex h-[48px] shrink-0 items-center gap-1 self-start rounded-xl border border-black/[0.055] bg-[#FBFCFE] px-2 shadow-[0_8px_22px_-20px_rgba(15,23,42,0.35)]">
              <span className="whitespace-nowrap px-2 text-[10px] font-semibold text-[#354158]">Health Summary</span>
              {HEALTH_ITEMS.map((item) => {
                const HealthIcon = item.icon;
                const active = draggedStatus === item.status;
                return (
                  <div
                    key={item.label}
                    draggable={canEdit}
                    title={canEdit ? `Drag ${item.label} onto a project` : item.label}
                    onDragStart={(event) => {
                      event.dataTransfer.effectAllowed = "copy";
                      event.dataTransfer.setData(
                        STATUS_DRAG_TYPE,
                        item.status || NOT_STARTED_DRAG_VALUE,
                      );
                      setDraggedStatus(item.status);
                    }}
                    onDragEnd={() => setDraggedStatus(null)}
                    className={`flex h-9 items-center gap-2 rounded-lg px-2 transition-[background-color,transform,box-shadow] ${
                      canEdit ? "cursor-grab active:cursor-grabbing" : "cursor-default"
                    } ${active ? "scale-[1.03] bg-white shadow-sm" : "hover:bg-white/85"}`}
                  >
                    <span
                      className="grid h-7 w-7 shrink-0 place-items-center rounded-full"
                      style={{ backgroundColor: item.tint, color: item.color }}
                    >
                      <HealthIcon size={16} weight="regular" aria-hidden="true" />
                    </span>
                    <span className="min-w-[52px]">
                      <span className="block text-[12px] font-semibold leading-3 tabular-nums text-[#172033]">
                        {healthStats[item.stat]}
                      </span>
                      <span className="mt-1 block whitespace-nowrap text-[8.5px] leading-none text-[#748196]">
                        {item.label}
                      </span>
                    </span>
                  </div>
                );
              })}
            </div>
          )}
          {workspace !== "overview" && (
            <div className="relative ml-auto h-[48px] w-[280px] shrink-0 self-start">
              <label className="sr-only" htmlFor="project-workspace-picker">Select project</label>
              <input
                id="project-workspace-picker"
                type="search"
                value={projectQuery}
                onFocus={() => setProjectPickerOpen(true)}
                onChange={(event) => {
                  setProjectQuery(event.target.value);
                  setProjectPickerOpen(true);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && filteredProjects[0]) openProject(filteredProjects[0]);
                  if (event.key === "Escape") setProjectPickerOpen(false);
                }}
                placeholder={selectedProject ? `Search project · ${selectedProject}` : "Search project"}
                autoComplete="off"
                className="h-10 w-full rounded-xl border border-black/[0.09] bg-[#FBFCFE] px-3.5 text-[12px] text-[#26344E] shadow-[0_8px_22px_-20px_rgba(15,23,42,0.4)] outline-none transition-colors placeholder:text-[#9AA6B8] focus:border-[#0066FF]/40 focus:bg-white"
              />
              <AnimatePresence>
                {projectPickerOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: -4, scale: 0.98 }}
                    animate={{ opacity: 1, y: 4, scale: 1 }}
                    exit={{ opacity: 0, y: -2, scale: 0.98 }}
                    transition={{ duration: 0.14 }}
                    className="absolute left-0 right-0 top-10 z-50 max-h-[310px] overflow-y-auto rounded-xl border border-black/[0.08] bg-white p-1.5 shadow-[0_18px_50px_-20px_rgba(15,23,42,0.34)]"
                  >
                    {filteredProjects.length > 0 ? (
                      filteredProjects.map((project) => (
                        <button
                          key={project}
                          type="button"
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => openProject(project)}
                          className="flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-[12px] font-medium text-[#26344E] transition-colors hover:bg-[#F2F6FC] focus-visible:bg-[#F2F6FC] focus-visible:outline-none"
                        >
                          <span className="truncate">{project}</span>
                          <span className="ml-3 shrink-0 text-[9.5px] text-[#8A97AA]">
                            {payload?.projectMeta[project]?.productFamily || "Uncategorized"}
                          </span>
                        </button>
                      ))
                    ) : (
                      <p className="px-3 py-4 text-center text-[11px] text-[#8A97AA]">No matching projects</p>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}
        </div>
      <main className="px-6 py-8 lg:px-8">
        {workspace !== "overview" && selectedProject && (
          <div className="mb-7 flex max-w-full overflow-x-auto rounded-xl border border-black/[0.07] bg-[#F2F5FA] p-1">
            {projectWorkspaceItems.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setWorkspace(item.key)}
                className={`relative shrink-0 rounded-lg px-4 py-2 text-[12px] font-medium transition-colors ${workspace === item.key ? "text-[#0B1220]" : "text-[#718096] hover:text-[#33415C]"}`}
              >
                {workspace === item.key && (
                  <motion.span layoutId="project-workspace-active" className="absolute inset-0 rounded-lg border border-black/[0.06] bg-white shadow-sm" />
                )}
                <span className="relative">{item.label}</span>
              </button>
            ))}
          </div>
        )}
        <AnimatePresence mode="wait">
          {workspace === "overview" && (
            <motion.div key="overview" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -5 }}>
              <div className="min-w-0 overflow-x-auto px-px pb-2 pt-1">
                <div className="grid h-[calc(100vh-210px)] min-h-[520px] max-h-[760px] min-w-[1120px] grid-cols-10 overflow-hidden rounded-[17px] border border-black/[0.055] bg-[#FCFDFE]">
                  {PROJECT_PHASES.map((phase, index) => {
                    return (
                      <section
                        key={phase}
                        onDragOver={allowDrop}
                        onDrop={(event) => dropProjectIntoPhase(event, phase)}
                        className={`relative flex min-h-0 flex-col bg-[#FCFDFE] px-3 pb-3 ${index > 0 ? "border-l border-black/[0.055]" : ""}`}
                      >
                        <div className="sticky top-0 z-10 shrink-0 bg-[#FCFDFE] pb-3 pt-4">
                          <div className="relative flex h-5 items-center justify-center">
                            <span className="absolute left-0 text-[9px] font-medium tracking-[0.12em] text-[#9AA6B8]">
                              {String(index + 1).padStart(2, "0")}
                            </span>
                            <h3 className="text-center text-[13px] font-semibold tracking-[-0.015em] text-[#172033]">{phase}</h3>
                          </div>
                          <p className="mt-2 text-center text-[10px] font-medium tabular-nums text-[#70809A]">
                            {phaseGroups[phase].length} {phaseGroups[phase].length === 1 ? "project" : "projects"}
                          </p>
                          <div className="relative mt-3 h-px bg-[#2F80ED]">
                            <span className="absolute left-1/2 top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#1672E8] shadow-[0_0_0_2px_rgba(255,255,255,0.9)]" />
                          </div>
                        </div>
                        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pt-3 pr-0.5">
                          {phaseGroups[phase].map((project) => (
                            <StageProjectCard
                              key={project}
                              project={project}
                              productFamily={payload?.projectMeta[project]?.productFamily}
                              owner={payload?.tables["HW Schedule"][project]?.Owner}
                              status={(payload?.tables["HW Schedule"][project]?.Status ?? "") as ProjectStatusValue}
                              canEdit={canEdit}
                              onStart={setDraggedProject}
                              onOpen={openProject}
                              onStatusDrop={(targetProject, status) => {
                                saveCell("HW Schedule", targetProject, "Status", status);
                                setDraggedStatus(null);
                              }}
                            />
                          ))}
                        </div>
                      </section>
                    );
                  })}
                </div>
              </div>
            </motion.div>
          )}

          {domain && selectedProject && (
            <motion.div key={workspace} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -5 }}>
              <div className="overflow-hidden rounded-2xl border border-black/[0.07] bg-white shadow-[0_18px_50px_-38px_rgba(11,18,32,0.55)]">
                <div className="flex items-center justify-between border-b border-black/[0.06] px-5 py-4">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#0066FF]">Schedule</p>
                    <p className="mt-1 text-[13px] font-medium text-[#26344E]">{domain.schedule} · {selectedProject}</p>
                  </div>
                  <span className="text-[11px] text-[#8794AA]">Scroll horizontally to review every gate</span>
                </div>
                {domain.schedule === "HW Schedule" && (
                  <div className="flex items-center gap-3 border-b border-black/[0.06] bg-[#FBFCFE] px-5 py-3">
                    <label className="text-[10px] font-semibold uppercase tracking-[0.13em] text-[#8794AA]" htmlFor="hw-schedule-owner">Owner</label>
                    <input
                      id="hw-schedule-owner"
                      key={`${selectedProject}:${payload?.tables[domain.schedule][selectedProject]?.Owner ?? ""}`}
                      type="text"
                      defaultValue={payload?.tables[domain.schedule][selectedProject]?.Owner ?? ""}
                      disabled={!canEdit}
                      onBlur={(event) => {
                        const value = payload?.tables[domain.schedule][selectedProject]?.Owner ?? "";
                        if (event.currentTarget.value !== value) saveCell(domain.schedule, selectedProject, "Owner", event.currentTarget.value);
                      }}
                      placeholder="Enter owner"
                      className="h-8 w-52 rounded-lg border border-black/[0.08] bg-white px-2.5 text-[11px] text-[#26344E] outline-none focus:border-[#0066FF]/45 disabled:bg-[#F4F6F9]"
                    />
                  </div>
                )}
                <div className="overflow-x-auto">
                  <table className="min-w-max border-separate border-spacing-0 text-left">
                    <thead>
                      <tr>
                        <th className="sticky left-0 z-10 w-[78px] min-w-[78px] border-b border-r border-black/[0.07] bg-white px-4 py-3 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#8794AA]">Plan</th>
                        {DOMAIN_MILESTONES[workspace as DomainWorkspace].map((milestone) => (
                          <th key={milestone} className="w-[142px] min-w-[142px] border-b border-r border-black/[0.06] bg-white px-3 py-3 text-[11px] font-semibold text-[#4A5A74] last:border-r-0">{milestone}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {(["POR", "CWV", "Gap"] as const).map((row) => (
                        <tr key={row}>
                          <th className="sticky left-0 z-10 border-b border-r border-black/[0.07] bg-[#FBFCFE] px-4 py-3 text-[11px] font-semibold text-[#354158] last:border-b-0">{row}</th>
                          {DOMAIN_MILESTONES[workspace as DomainWorkspace].map((milestone) => {
                            const porValue = payload?.tables[domain.schedule][selectedProject]?.[milestone] ?? "";
                            const cwvField = `${milestone} CWV`;
                            const cwvValue = payload?.tables[domain.schedule][selectedProject]?.[cwvField] ?? "";
                            const gap = scheduleGap(porValue, cwvValue);
                            const field = row === "POR" ? milestone : cwvField;
                            const value = row === "POR" ? porValue : cwvValue;
                            const key = `${domain.schedule}:${selectedProject}:${field}`;
                            return (
                              <td key={`${row}:${milestone}`} className="border-b border-r border-black/[0.06] bg-white px-2 py-2 last:border-r-0">
                                {row === "Gap" ? (
                                  <span className={`inline-flex min-w-10 justify-center rounded-md px-2 py-1 text-[11px] font-semibold tabular-nums ${gap == null ? "bg-[#F2F4F7] text-[#A0AEC0]" : gap < 0 ? "bg-[#FFE9E7] text-[#D93F3F]" : "bg-[#EAF8F0] text-[#208B59]"}`}>
                                    {gap == null ? "—" : gap}
                                  </span>
                                ) : (
                                  <div>
                                    <input
                                      type="date"
                                      value={dateInputValue(value)}
                                      disabled={!canEdit}
                                      onChange={(event) => saveCell(domain.schedule, selectedProject, field, event.target.value)}
                                      className="w-[124px] rounded-lg border border-black/[0.08] bg-[#FBFCFE] px-2 py-2 text-[10px] text-[#26344E] outline-none focus:border-[#0066FF]/45 focus:bg-white disabled:bg-[#F4F6F9]"
                                    />
                                    {savingKey === key && <span className="mt-1 block text-[8px] font-medium uppercase tracking-[0.1em] text-[#7B8BA4]">Saving</span>}
                                  </div>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(320px,1fr)_minmax(0,2fr)]">
                <section className="min-w-0 rounded-2xl border border-black/[0.07] bg-white p-4 shadow-[0_18px_50px_-38px_rgba(11,18,32,0.55)]">
                  <div className="flex flex-wrap items-center gap-2 border-b border-black/[0.06] pb-3">
                    <div className="mr-auto">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#0066FF]">Heatmap</p>
                      <p className="mt-1 text-[11px] text-[#8794AA]">{domain.heatmap}</p>
                    </div>
                    {(Object.keys(RISK_STYLE) as RiskLevel[]).map((risk) => (
                      <button
                        key={risk}
                        type="button"
                        draggable={canEdit}
                        onDragStart={() => setDraggedRisk(risk)}
                        onClick={() => setDraggedRisk(risk)}
                        className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[10px] font-semibold transition-transform ${draggedRisk === risk ? "scale-[1.03] border-[#0066FF]/35" : "border-black/[0.07]"}`}
                        style={{ backgroundColor: RISK_STYLE[risk].tint, color: RISK_STYLE[risk].color }}
                      >
                        <span className="h-2 w-2 rounded-sm" style={{ backgroundColor: RISK_STYLE[risk].color }} />
                        {RISK_STYLE[risk].label}
                      </button>
                    ))}
                  </div>
                  <div className="mt-4 grid grid-cols-4 gap-2">
                    {(SCHEDULE_TABLES[domain.heatmap] as readonly string[])
                      .filter((field) => field !== "Project")
                      .map((field) => {
                        const risk = (payload?.tables[domain.heatmap][selectedProject]?.[field] || "low") as RiskLevel;
                        const display = field.includes(" · ") ? field.split(" · ")[1] : field;
                        const group = field.includes(" · ") ? field.split(" · ")[0] : domain.label;
                        const reference = REFERENCE_LINKS[display];
                        return (
                          <div
                            key={field}
                            onDragOver={allowDrop}
                            onDrop={() => {
                              if (draggedRisk) saveCell(domain.heatmap, selectedProject, field, draggedRisk);
                              setDraggedRisk(null);
                            }}
                            onClick={() => {
                              if (!canEdit) return;
                              const order: RiskLevel[] = ["low", "middle", "high"];
                              saveCell(domain.heatmap, selectedProject, field, order[(order.indexOf(risk) + 1) % order.length]);
                            }}
                            className={`min-h-[82px] rounded-xl border border-black/[0.07] p-3 ${canEdit ? "cursor-pointer" : ""}`}
                            style={{ backgroundColor: RISK_STYLE[risk].tint }}
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-[8px] font-semibold uppercase tracking-[0.13em] text-[#8794AA]">{group}</span>
                              <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: RISK_STYLE[risk].color }} />
                            </div>
                            {reference ? (
                              <a href={reference} target="_blank" rel="noreferrer" onClick={(event) => event.stopPropagation()} className="mt-3 block text-[11px] font-semibold text-[#26344E]">{display}</a>
                            ) : (
                              <p className="mt-3 text-[11px] font-semibold text-[#26344E]">{display}</p>
                            )}
                          </div>
                        );
                      })}
                  </div>
                  {domain.heatmap === "Camera Heatmap" && (
                    <div className="mt-4 flex flex-wrap gap-2 border-t border-black/[0.06] pt-3 text-[9px] text-[#8794AA]">
                      {Object.entries(CAMERA_HEATMAP_GROUPS).map(([group, fields]) => (
                        <span key={group} className="rounded-full bg-[#F3F6FA] px-2.5 py-1">{group} · {fields.length} signals</span>
                      ))}
                    </div>
                  )}
                </section>

                <section className="min-w-0 rounded-2xl border border-black/[0.07] bg-[#FBFCFE] p-4">
                  <div className="mb-4 border-b border-black/[0.06] pb-3">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#0066FF]">Executive summaries &amp; issues</p>
                    <p className="mt-1 text-[11px] text-[#8794AA]">{domain.issues} · formatting saves with each field</p>
                  </div>
                  <div className="space-y-3">
                    {ISSUE_FIELDS[domain.issues].map((field) => (
                      <IssueEditor
                        key={`${domain.issues}:${selectedProject}:${field}`}
                        field={field}
                        sheet={domain.issues}
                        project={selectedProject}
                        value={payload?.tables[domain.issues][selectedProject]?.[field] ?? ""}
                        formatValue={payload?.tables[domain.issues][selectedProject]?.[`${field} Format`] ?? ""}
                        canEdit={canEdit}
                        onSave={saveCell}
                      />
                    ))}
                  </div>
                </section>
              </div>
            </motion.div>
          )}

          {workspace !== "overview" && !selectedProject && <EmptyProjectWorkspace />}

          {projectWorkspaceItems
            .filter((item) => item.placeholder && item.key === workspace)
            .map((item) => (
              <motion.div
                key={item.key}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -5 }}
                className="rounded-2xl border border-black/[0.07] bg-[#FBFCFE] px-6 py-10"
              >
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#0066FF]">
                  Project workspace
                </p>
                <h2 className="mt-2 text-[24px] font-semibold tracking-[-0.025em] text-[#0B1220]">
                  {item.label}
                </h2>
                <p className="mt-2 text-[13px] text-[#718096]">
                  This tab is ready. Google Sheets connection will be added later.
                </p>
              </motion.div>
            ))}
        </AnimatePresence>
      </main>
      </motion.section>

      <div className="fixed bottom-6 right-6 z-40 flex flex-col items-end gap-3">
        <AnimatePresence>
          {projectDockOpen && (
            <motion.div
              initial={{ opacity: 0, scale: 0.88, y: 18, filter: "blur(8px)" }}
              animate={{ opacity: 1, scale: 1, y: 0, filter: "blur(0px)" }}
              exit={{ opacity: 0, scale: 0.9, y: 14, filter: "blur(6px)" }}
              transition={{ type: "spring", stiffness: 360, damping: 30 }}
              style={{ transformOrigin: "bottom right" }}
              className="w-[300px] overflow-hidden rounded-[24px] border border-white/70 bg-white/75 p-3 shadow-[0_24px_70px_-22px_rgba(11,18,32,0.45)] backdrop-blur-2xl"
            >
              <div className="flex items-center justify-between px-2 pb-2 pt-1">
                <div>
                  <p className="text-[12px] font-semibold text-[#172033]">Active projects</p>
                  <p className="mt-0.5 text-[10px] text-[#7A879C]">Drag into Project Stage</p>
                </div>
                <span className="rounded-full bg-[#EEF4FF] px-2 py-1 text-[10px] font-semibold text-[#0066FF]">
                  {availableProjects.length}
                </span>
              </div>
              <div className="max-h-[min(52vh,430px)] space-y-2 overflow-y-auto p-1">
                {availableProjects.length === 0 ? (
                  <div className="rounded-2xl bg-black/[0.035] px-4 py-5 text-center text-[11px] leading-5 text-[#7A879C]">
                    All active projects are assigned.
                  </div>
                ) : (
                  availableProjects.map((project, index) => (
                    <motion.div
                      key={project}
                      initial={{ opacity: 0, y: 10, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={{ type: "spring", stiffness: 420, damping: 32, delay: Math.min(index * 0.025, 0.2) }}
                    >
                      <ProjectPill project={project} canEdit={canEdit} onStart={setDraggedProject} onOpen={openProject} />
                    </motion.div>
                  ))
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        <motion.button
          type="button"
          aria-label={projectDockOpen ? "Close active projects" : "Open active projects"}
          aria-expanded={projectDockOpen}
          onClick={() => setProjectDockOpen((open) => !open)}
          whileTap={{ scale: 0.92 }}
          className="relative grid h-14 w-14 place-items-center rounded-full border border-white/80 bg-[#111827]/95 text-white shadow-[0_15px_38px_-12px_rgba(11,18,32,0.65)] backdrop-blur-xl"
        >
          {!projectDockOpen && availableProjects.length > 0 && (
            <span className="absolute -right-0.5 -top-0.5 min-w-5 rounded-full border-2 border-[#F7F9FC] bg-[#0066FF] px-1 text-center text-[9px] font-semibold leading-4 text-white">
              {availableProjects.length}
            </span>
          )}
          <motion.span
            animate={{ rotate: projectDockOpen ? 45 : 0 }}
            transition={{ type: "spring", stiffness: 420, damping: 28 }}
            className="block text-[30px] font-light leading-none"
          >
            +
          </motion.span>
        </motion.button>
      </div>
    </div>
  );
}
