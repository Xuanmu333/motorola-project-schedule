"use client";

import { useEffect, useMemo, useState, type DragEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  CAMERA_HEATMAP_GROUPS,
  ISSUE_FIELDS,
  PROJECT_PHASES,
  PROJECT_STATUSES,
  SCHEDULE_TABLES,
  type ProjectStatus,
  type RiskLevel,
  type ScheduleDashboardData,
  type ScheduleSheetName,
} from "@/lib/schedule-dashboard";

type Workspace = "overview" | "schedules" | "heatmaps" | "briefs";
type ScheduleSheet = "HW Schedule" | "SW Schedule" | "Camera Schedule";
type HeatmapSheet = "HW Heatmap" | "SW Heatmap" | "Camera Heatmap";
type IssueSheet = keyof typeof ISSUE_FIELDS;

const STATUS_STYLE: Record<ProjectStatus, { dot: string; tint: string; border: string }> = {
  on_track: { dot: "#28A96B", tint: "#F2FBF6", border: "#BEE8D1" },
  middle_risk: { dot: "#E9A23B", tint: "#FFF9ED", border: "#F2D7A6" },
  high_risk: { dot: "#E25151", tint: "#FFF5F4", border: "#F2C0BC" },
};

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
  { key: "overview", label: "Portfolio", description: "Status & phase" },
  { key: "schedules", label: "Schedules", description: "HW · SW · Camera" },
  { key: "heatmaps", label: "Heatmaps", description: "Risk by domain" },
  { key: "briefs", label: "Executive briefs", description: "Issues & updates" },
];

function SectionHeading({ eyebrow, title, copy }: { eyebrow: string; title: string; copy: string }) {
  return (
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#0066FF]">{eyebrow}</p>
      <h2 className="mt-2 text-[24px] font-semibold tracking-[-0.025em] text-[#0B1220]">{title}</h2>
      <p className="mt-1 max-w-3xl text-[13px] leading-5 text-[#718096]">{copy}</p>
    </div>
  );
}

function ProjectPill({ project, canEdit, onStart }: { project: string; canEdit: boolean; onStart: (project: string) => void }) {
  return (
    <motion.div
      layout
      draggable={canEdit}
      onDragStart={() => onStart(project)}
      whileHover={{ y: -1 }}
      className={`group flex items-center justify-between gap-3 rounded-xl border border-black/[0.07] bg-white px-3 py-2.5 text-[12.5px] font-medium text-[#26344E] shadow-[0_6px_16px_-14px_rgba(11,18,32,0.45)] ${canEdit ? "cursor-grab active:cursor-grabbing" : ""}`}
    >
      <span className="truncate">{project}</span>
      <span className="text-[10px] font-normal text-[#A0AEC0] opacity-0 transition-opacity group-hover:opacity-100">
        {canEdit ? "Drag" : "View"}
      </span>
    </motion.div>
  );
}

function Segment<T extends string>({ items, value, onChange }: { items: readonly T[]; value: T; onChange: (value: T) => void }) {
  return (
    <div className="inline-flex rounded-xl border border-black/[0.07] bg-[#F2F5FA] p-1">
      {items.map((item) => (
        <button
          key={item}
          type="button"
          onClick={() => onChange(item)}
          className={`relative rounded-lg px-3.5 py-2 text-[12px] font-medium transition-colors ${
            value === item ? "text-[#0B1220]" : "text-[#718096] hover:text-[#33415C]"
          }`}
        >
          {value === item && (
            <motion.span
              layoutId="schedule-segment"
              className="absolute inset-0 rounded-lg border border-black/[0.06] bg-white shadow-sm"
            />
          )}
          <span className="relative">{item.replace(" Schedule", "").replace(" Heatmap", "").replace(" Issues", "")}</span>
        </button>
      ))}
    </div>
  );
}

export default function SchedulePage() {
  const [payload, setPayload] = useState<ScheduleDashboardData | null>(null);
  const [workspace, setWorkspace] = useState<Workspace>("overview");
  const [selectedProject, setSelectedProject] = useState("");
  const [scheduleSheet, setScheduleSheet] = useState<ScheduleSheet>("HW Schedule");
  const [heatmapSheet, setHeatmapSheet] = useState<HeatmapSheet>("HW Heatmap");
  const [issueSheet, setIssueSheet] = useState<IssueSheet>("HW Issues");
  const [draggedProject, setDraggedProject] = useState<string | null>(null);
  const [draggedRisk, setDraggedRisk] = useState<RiskLevel | null>(null);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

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
        setSelectedProject((current) => current || body.projects[0] || "");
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
  const projects = payload?.projects ?? [];

  const statusGroups = useMemo(() => {
    const groups: Record<ProjectStatus, string[]> = { on_track: [], middle_risk: [], high_risk: [] };
    for (const project of projects) {
      const raw = payload?.tables["HW Schedule"][project]?.Status as ProjectStatus | undefined;
      groups[raw && raw in groups ? raw : "on_track"].push(project);
    }
    return groups;
  }, [payload, projects]);

  const phaseGroups = useMemo(() => {
    const groups = Object.fromEntries(PROJECT_PHASES.map((phase) => [phase, [] as string[]])) as Record<
      (typeof PROJECT_PHASES)[number],
      string[]
    >;
    for (const project of projects) {
      const raw = payload?.tables["HW Schedule"][project]?.Phase ?? "";
      const phase = (PROJECT_PHASES as readonly string[]).includes(raw) ? raw : "Evaluation";
      groups[phase as (typeof PROJECT_PHASES)[number]].push(project);
    }
    return groups;
  }, [payload, projects]);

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
    <div className="min-h-[calc(100vh-72px)] bg-[#F7F9FC] text-[#0B1220]">
      <motion.section
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 150, damping: 22 }}
        className="border-b border-black/[0.06] bg-white"
      >
        <div className="mx-auto flex max-w-[1680px] flex-col gap-7 px-6 py-8 lg:flex-row lg:items-end lg:justify-between lg:px-10">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-[#0066FF]">Program command center</p>
            <h1 className="mt-3 text-[34px] font-semibold tracking-[-0.035em] text-[#0B1220]">Schedule intelligence</h1>
            <p className="mt-2 max-w-2xl text-[14px] leading-6 text-[#718096]">
              Move projects through risk and delivery stages, align three schedules, and keep executive signals synchronized.
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <label className="block">
              <span className="mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.18em] text-[#8794AA]">Active project</span>
              <select
                value={selectedProject}
                onChange={(event) => setSelectedProject(event.target.value)}
                className="h-11 min-w-[240px] rounded-xl border border-black/[0.09] bg-white px-3.5 text-[13px] font-medium text-[#26344E] shadow-sm outline-none focus:border-[#0066FF]/60"
              >
                {projects.length === 0 && <option value="">No projects in Roadmap</option>}
                {projects.map((project) => <option key={project}>{project}</option>)}
              </select>
            </label>
            <div className="flex h-11 items-center gap-2 rounded-xl border border-black/[0.07] bg-[#F7F9FC] px-3.5 text-[11px] text-[#718096]">
              <span className={`h-2 w-2 rounded-full ${canEdit ? "bg-[#28A96B]" : "bg-[#A0AEC0]"}`} />
              {savingKey ? "Syncing…" : canEdit ? "Google Sheets connected" : "View only"}
            </div>
          </div>
        </div>

        <div className="mx-auto flex max-w-[1680px] gap-1 overflow-x-auto px-6 lg:px-10">
          {workspaceItems.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setWorkspace(item.key)}
              className={`relative min-w-[165px] px-4 pb-4 pt-2 text-left transition-colors ${workspace === item.key ? "text-[#0B1220]" : "text-[#8794AA] hover:text-[#3D4A63]"}`}
            >
              <span className="block text-[13px] font-semibold">{item.label}</span>
              <span className="mt-0.5 block text-[10px]">{item.description}</span>
              {workspace === item.key && (
                <motion.span layoutId="workspace-active" className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-[#0066FF]" />
              )}
            </button>
          ))}
        </div>
      </motion.section>

      {message && (
        <div className="mx-auto mt-5 max-w-[1680px] px-6 lg:px-10">
          <div className="flex items-center justify-between rounded-xl border border-[#F2C0BC] bg-[#FFF5F4] px-4 py-3 text-[12px] text-[#A13D3D]">
            <span>{message}</span>
            <button type="button" onClick={() => setMessage(null)} className="font-semibold">Dismiss</button>
          </div>
        </div>
      )}

      <main className="mx-auto max-w-[1680px] px-6 py-8 lg:px-10">
        <AnimatePresence mode="wait">
          {workspace === "overview" && (
            <motion.div key="overview" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -5 }}>
              <SectionHeading
                eyebrow="Portfolio pulse"
                title="Project Status Summary"
                copy="Drag each project into the risk column that reflects today’s delivery confidence. Counts update automatically."
              />
              <div className="mt-6 grid gap-4 lg:grid-cols-3">
                {PROJECT_STATUSES.map((status) => {
                  const style = STATUS_STYLE[status.key];
                  return (
                    <section
                      key={status.key}
                      onDragOver={allowDrop}
                      onDrop={() => {
                        if (draggedProject) saveCell("HW Schedule", draggedProject, "Status", status.key);
                        setDraggedProject(null);
                      }}
                      className="min-h-[260px] rounded-2xl border p-4"
                      style={{ backgroundColor: style.tint, borderColor: style.border }}
                    >
                      <div className="flex items-center justify-between border-b border-black/[0.06] pb-3">
                        <div className="flex items-center gap-2.5">
                          <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: style.dot }} />
                          <h3 className="text-[13px] font-semibold text-[#26344E]">{status.label}</h3>
                        </div>
                        <span className="rounded-full bg-white/80 px-2.5 py-1 text-[11px] font-semibold text-[#4A5A74] shadow-sm">
                          {statusGroups[status.key].length}
                        </span>
                      </div>
                      <div className="mt-3 grid max-h-[430px] gap-2 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                        {statusGroups[status.key].map((project) => (
                          <ProjectPill key={project} project={project} canEdit={canEdit} onStart={setDraggedProject} />
                        ))}
                      </div>
                    </section>
                  );
                })}
              </div>

              <div className="mt-12 flex items-end justify-between gap-6">
                <SectionHeading
                  eyebrow="Delivery flow"
                  title="Project stage"
                  copy="Move projects across the ten stage gates. The pipeline remains horizontally scrollable as the portfolio grows."
                />
                <span className="hidden text-[11px] text-[#8794AA] lg:block">Evaluation → Ship</span>
              </div>
              <div className="mt-6 overflow-x-auto pb-4">
                <div className="grid min-w-[1720px] grid-cols-10 gap-3">
                  {PROJECT_PHASES.map((phase, index) => (
                    <section
                      key={phase}
                      onDragOver={allowDrop}
                      onDrop={() => {
                        if (draggedProject) saveCell("HW Schedule", draggedProject, "Phase", phase);
                        setDraggedProject(null);
                      }}
                      className="min-h-[230px] rounded-2xl border border-black/[0.07] bg-white p-3.5 shadow-[0_14px_32px_-28px_rgba(11,18,32,0.5)]"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-semibold tracking-[0.15em] text-[#A0AEC0]">{String(index + 1).padStart(2, "0")}</span>
                        <span className="rounded-full bg-[#EEF4FF] px-2 py-0.5 text-[10px] font-semibold text-[#0066FF]">{phaseGroups[phase].length}</span>
                      </div>
                      <h3 className="mt-2 text-[13px] font-semibold text-[#26344E]">{phase}</h3>
                      <div className="mt-3 max-h-[360px] space-y-2 overflow-y-auto pr-1">
                        {phaseGroups[phase].map((project) => (
                          <ProjectPill key={project} project={project} canEdit={canEdit} onStart={setDraggedProject} />
                        ))}
                      </div>
                    </section>
                  ))}
                </div>
              </div>
            </motion.div>
          )}

          {workspace === "schedules" && (
            <motion.div key="schedules" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -5 }}>
              <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
                <SectionHeading
                  eyebrow="Milestone control"
                  title="Three schedules, one project view"
                  copy="Edit milestone dates inline. Every committed date is written back to its matching Google Sheets tab."
                />
                <Segment items={["HW Schedule", "SW Schedule", "Camera Schedule"] as const} value={scheduleSheet} onChange={setScheduleSheet} />
              </div>
              <div className="mt-6 overflow-hidden rounded-2xl border border-black/[0.07] bg-white shadow-[0_18px_50px_-38px_rgba(11,18,32,0.55)]">
                <div className="flex items-center justify-between border-b border-black/[0.06] px-5 py-4">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#0066FF]">{scheduleSheet}</p>
                    <p className="mt-1 text-[13px] font-medium text-[#26344E]">{selectedProject || "Select a project"}</p>
                  </div>
                  <span className="text-[11px] text-[#8794AA]">Scroll horizontally to review every gate</span>
                </div>
                <div className="overflow-x-auto p-5">
                  <div className="flex min-w-max gap-3">
                    {(SCHEDULE_TABLES[scheduleSheet] as readonly string[])
                      .filter((field) => !["Project", "Status", "Phase"].includes(field))
                      .map((field, index) => {
                        const value = payload?.tables[scheduleSheet][selectedProject]?.[field] ?? "";
                        const key = `${scheduleSheet}:${selectedProject}:${field}`;
                        return (
                          <motion.label
                            key={field}
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: Math.min(index * 0.015, 0.25) }}
                            className="block w-[154px] shrink-0 rounded-xl border border-black/[0.07] bg-[#FBFCFE] p-3 transition-colors focus-within:border-[#0066FF]/45 focus-within:bg-white"
                          >
                            <span className="block h-8 text-[11px] font-semibold leading-4 text-[#4A5A74]">{field}</span>
                            <input
                              type="date"
                              value={value}
                              disabled={!canEdit || !selectedProject}
                              onChange={(event) => saveCell(scheduleSheet, selectedProject, field, event.target.value)}
                              className="mt-2 w-full rounded-lg border border-black/[0.08] bg-white px-2 py-2 text-[11px] text-[#26344E] outline-none disabled:cursor-default disabled:bg-[#F4F6F9]"
                            />
                            <span className="mt-2 block text-[9px] font-medium uppercase tracking-[0.12em] text-[#A0AEC0]">
                              {savingKey === key ? "Saving" : value ? "Committed" : "Open"}
                            </span>
                          </motion.label>
                        );
                      })}
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {workspace === "heatmaps" && (
            <motion.div key="heatmaps" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -5 }}>
              <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
                <SectionHeading
                  eyebrow="Cross-functional risk"
                  title="Domain heatmaps"
                  copy="Drag a risk token onto any cell. The color and value are synchronized to the selected project’s heatmap sheet."
                />
                <Segment items={["HW Heatmap", "SW Heatmap", "Camera Heatmap"] as const} value={heatmapSheet} onChange={setHeatmapSheet} />
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-3 rounded-2xl border border-black/[0.07] bg-white p-4">
                <span className="mr-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#8794AA]">Risk palette</span>
                {(Object.keys(RISK_STYLE) as RiskLevel[]).map((risk) => (
                  <button
                    key={risk}
                    type="button"
                    draggable={canEdit}
                    onDragStart={() => setDraggedRisk(risk)}
                    onClick={() => setDraggedRisk(risk)}
                    className={`flex items-center gap-2 rounded-full border px-3 py-2 text-[11px] font-semibold transition-transform ${draggedRisk === risk ? "scale-[1.03] border-[#0066FF]/35" : "border-black/[0.07]"}`}
                    style={{ backgroundColor: RISK_STYLE[risk].tint, color: RISK_STYLE[risk].color }}
                  >
                    <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: RISK_STYLE[risk].color }} />
                    {RISK_STYLE[risk].label}
                  </button>
                ))}
                <span className="ml-auto text-[11px] text-[#A0AEC0]">Selected project: {selectedProject || "—"}</span>
              </div>

              <div className="mt-4 rounded-2xl border border-black/[0.07] bg-white p-5 shadow-[0_18px_50px_-38px_rgba(11,18,32,0.55)]">
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6">
                  {(SCHEDULE_TABLES[heatmapSheet] as readonly string[])
                    .filter((field) => field !== "Project")
                    .map((field) => {
                      const risk = (payload?.tables[heatmapSheet][selectedProject]?.[field] || "low") as RiskLevel;
                      const display = field.includes(" · ") ? field.split(" · ")[1] : field;
                      const group = field.includes(" · ") ? field.split(" · ")[0] : heatmapSheet.replace(" Heatmap", "");
                      const reference = REFERENCE_LINKS[display];
                      return (
                        <div
                          key={field}
                          onDragOver={allowDrop}
                          onDrop={() => {
                            if (draggedRisk && selectedProject) saveCell(heatmapSheet, selectedProject, field, draggedRisk);
                            setDraggedRisk(null);
                          }}
                          onClick={() => {
                            if (!canEdit || !selectedProject) return;
                            const order: RiskLevel[] = ["low", "middle", "high"];
                            saveCell(heatmapSheet, selectedProject, field, order[(order.indexOf(risk) + 1) % order.length]);
                          }}
                          className={`group min-h-[112px] rounded-xl border border-black/[0.07] p-3 transition-transform ${canEdit ? "cursor-pointer hover:-translate-y-0.5" : ""}`}
                          style={{ backgroundColor: RISK_STYLE[risk].tint }}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-[9px] font-semibold uppercase tracking-[0.14em] text-[#8794AA]">{group}</span>
                            <span className="h-3 w-3 rounded-sm" style={{ backgroundColor: RISK_STYLE[risk].color }} />
                          </div>
                          {reference ? (
                            <a
                              href={reference}
                              target="_blank"
                              rel="noreferrer"
                              onClick={(event) => event.stopPropagation()}
                              className="mt-5 block text-[13px] font-semibold text-[#1F5FC4] underline decoration-[#1F5FC4]/25 underline-offset-4"
                            >
                              {display}
                            </a>
                          ) : (
                            <p className="mt-5 text-[13px] font-semibold text-[#26344E]">{display}</p>
                          )}
                          <p className="mt-1 text-[10px] font-medium" style={{ color: RISK_STYLE[risk].color }}>{RISK_STYLE[risk].label}</p>
                        </div>
                      );
                    })}
                </div>
                {heatmapSheet === "Camera Heatmap" && (
                  <div className="mt-5 flex flex-wrap gap-2 border-t border-black/[0.06] pt-4 text-[10px] text-[#8794AA]">
                    {Object.entries(CAMERA_HEATMAP_GROUPS).map(([group, fields]) => (
                      <span key={group} className="rounded-full bg-[#F3F6FA] px-2.5 py-1">{group} · {fields.length} signals</span>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {workspace === "briefs" && (
            <motion.div key="briefs" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -5 }}>
              <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
                <SectionHeading
                  eyebrow="Leadership narrative"
                  title="Executive summaries & issues"
                  copy="Capture the few updates that need attention. Changes save to the matching Issues sheet when you leave a field."
                />
                <Segment items={["HW Issues", "SW Issues", "Camera Issues"] as const} value={issueSheet} onChange={setIssueSheet} />
              </div>
              <div className={`mt-6 grid gap-4 ${issueSheet === "Camera Issues" ? "lg:grid-cols-2 xl:grid-cols-3" : "lg:grid-cols-2"}`}>
                {ISSUE_FIELDS[issueSheet].map((field, index) => {
                  const value = payload?.tables[issueSheet][selectedProject]?.[field] ?? "";
                  const key = `${issueSheet}:${selectedProject}:${field}:${value}`;
                  return (
                    <motion.label
                      key={key}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: index * 0.05 }}
                      className="block rounded-2xl border border-black/[0.07] bg-white p-5 shadow-[0_16px_36px_-32px_rgba(11,18,32,0.55)]"
                    >
                      <span className="text-[12px] font-semibold text-[#26344E]">{field}</span>
                      <span className="mt-1 block text-[10px] uppercase tracking-[0.13em] text-[#A0AEC0]">{issueSheet} · {selectedProject || "No project"}</span>
                      <textarea
                        defaultValue={value}
                        disabled={!canEdit || !selectedProject}
                        onBlur={(event) => {
                          if (event.currentTarget.value !== value) {
                            saveCell(issueSheet, selectedProject, field, event.currentTarget.value);
                          }
                        }}
                        rows={issueSheet === "Camera Issues" ? 6 : 9}
                        placeholder="Add the latest signal, owner, decision, and next action…"
                        className="mt-4 w-full resize-y rounded-xl border border-black/[0.08] bg-[#FBFCFE] px-3.5 py-3 text-[12.5px] leading-6 text-[#33415C] outline-none transition-colors placeholder:text-[#B3BDCC] focus:border-[#0066FF]/45 focus:bg-white disabled:cursor-default"
                      />
                    </motion.label>
                  );
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}
