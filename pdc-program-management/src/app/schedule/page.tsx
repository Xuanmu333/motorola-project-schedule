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

type View = "overview" | "details";
type Domain = "Integration" | "HW" | "SW" | "Cam";
type ScheduleSheet = "HW Schedule" | "SW Schedule" | "Camera Schedule";
type HeatmapSheet = "HW Heatmap" | "SW Heatmap" | "Camera Heatmap";
type IssueSheet = keyof typeof ISSUE_FIELDS;

const STATUS_STYLE: Record<ProjectStatus, { dot: string; tint: string; border: string; label: string }> = {
  on_track: { dot: "#28A96B", tint: "#F2FBF6", border: "#BEE8D1", label: "On Track" },
  middle_risk: { dot: "#E9A23B", tint: "#FFF9ED", border: "#F2D7A6", label: "Middle Risk" },
  high_risk: { dot: "#E25151", tint: "#FFF5F4", border: "#F2C0BC", label: "High Risk" },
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

const DOMAIN_CONFIG: Record<Domain, { schedule: ScheduleSheet; heatmap?: HeatmapSheet; issues?: IssueSheet }> = {
  Integration: { schedule: "HW Schedule" },
  HW: { schedule: "HW Schedule", heatmap: "HW Heatmap", issues: "HW Issues" },
  SW: { schedule: "SW Schedule", heatmap: "SW Heatmap", issues: "SW Issues" },
  Cam: { schedule: "Camera Schedule", heatmap: "Camera Heatmap", issues: "Camera Issues" },
};

function Segment<T extends string>({ items, value, onChange }: { items: readonly T[]; value: T; onChange: (value: T) => void }) {
  return (
    <div className="inline-flex rounded-xl border border-black/[0.07] bg-[#EEF2F7] p-1">
      {items.map((item) => (
        <button
          key={item}
          type="button"
          onClick={() => onChange(item)}
          className={`relative rounded-lg px-4 py-2 text-[12px] font-semibold transition-colors ${value === item ? "text-[#0B1220]" : "text-[#718096] hover:text-[#33415C]"}`}
        >
          {value === item && <motion.span layoutId="domain-segment" className="absolute inset-0 rounded-lg border border-black/[0.06] bg-white shadow-sm" />}
          <span className="relative">{item}</span>
        </button>
      ))}
    </div>
  );
}

function ProjectPill({ project, status, onOpen, onDrag }: { project: string; status?: ProjectStatus; onOpen: () => void; onDrag: (event: DragEvent<HTMLDivElement>) => void }) {
  return (
    <div
      draggable
      onDragStart={onDrag}
      onClick={onOpen}
      title="Drag to move · Click for details"
      className="group flex cursor-grab items-center justify-between gap-2 rounded-lg border border-black/[0.07] bg-white px-2.5 py-2 text-[11px] font-semibold text-[#26344E] shadow-sm transition hover:-translate-y-0.5 hover:border-[#0066FF]/25 active:cursor-grabbing"
    >
      <span className="truncate">{project}</span>
      {status && <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: STATUS_STYLE[status].dot }} />}
    </div>
  );
}

function SectionTitle({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="flex items-end justify-between gap-4">
      <h2 className="border-l-4 border-[#0066FF] pl-3 text-[16px] font-semibold tracking-[-0.01em] text-[#0B1220]">{title}</h2>
      {hint && <span className="text-[10px] text-[#8794AA]">{hint}</span>}
    </div>
  );
}

export default function SchedulePage() {
  const [payload, setPayload] = useState<ScheduleDashboardData | null>(null);
  const [view, setView] = useState<View>("overview");
  const [domain, setDomain] = useState<Domain>("Integration");
  const [selectedProject, setSelectedProject] = useState("");
  const [draggedProject, setDraggedProject] = useState<string | null>(null);
  const [selectedRisk, setSelectedRisk] = useState<RiskLevel | null>(null);
  const [dragOverKey, setDragOverKey] = useState<string | null>(null);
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
      .catch((error) => !cancelled && setMessage(error instanceof Error ? error.message : "Unable to load schedule workspace"))
      .finally(() => !cancelled && setLoading(false));
    return () => { cancelled = true; };
  }, []);

  const canEdit = payload?.canEdit ?? false;
  const projects = payload?.projects ?? [];

  const projectStatus = (project: string): ProjectStatus => {
    const value = payload?.tables["HW Schedule"][project]?.Status as ProjectStatus | undefined;
    return value && value in STATUS_STYLE ? value : "on_track";
  };

  const statusGroups = useMemo(() => {
    const groups: Record<ProjectStatus, string[]> = { on_track: [], middle_risk: [], high_risk: [] };
    for (const project of projects) groups[projectStatus(project)].push(project);
    return groups;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [payload, projects]);

  const phaseGroups = useMemo(() => {
    const groups = Object.fromEntries(PROJECT_PHASES.map((phase) => [phase, [] as string[]])) as Record<(typeof PROJECT_PHASES)[number], string[]>;
    for (const project of projects) {
      const value = payload?.tables["HW Schedule"][project]?.Phase ?? "Evaluation";
      const phase = (PROJECT_PHASES as readonly string[]).includes(value) ? value : "Evaluation";
      groups[phase as (typeof PROJECT_PHASES)[number]].push(project);
    }
    return groups;
  }, [payload, projects]);

  function setLocalCell(sheet: ScheduleSheetName, project: string, field: string, value: string) {
    setPayload((current) => current ? ({
      ...current,
      tables: {
        ...current.tables,
        [sheet]: {
          ...current.tables[sheet],
          [project]: { ...current.tables[sheet][project], [field]: value },
        },
      },
    }) : current);
  }

  async function saveCell(sheet: ScheduleSheetName, project: string, field: string, value: string) {
    if (!canEdit) {
      setMessage("当前为只读模式。请先使用已审批的 Google 账号登录，再进行拖拽或编辑。");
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
      setSavingKey((current) => current === key ? null : current);
    }
  }

  function startProjectDrag(event: DragEvent<HTMLDivElement>, project: string) {
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("application/x-pdc-project", project);
    event.dataTransfer.setData("text/plain", project);
    setDraggedProject(project);
  }

  function readDraggedProject(event: DragEvent) {
    return event.dataTransfer.getData("application/x-pdc-project") || event.dataTransfer.getData("text/plain") || draggedProject;
  }

  function startRiskDrag(event: DragEvent<HTMLButtonElement>, risk: RiskLevel) {
    event.dataTransfer.effectAllowed = "copy";
    event.dataTransfer.setData("application/x-pdc-risk", risk);
    event.dataTransfer.setData("text/plain", risk);
    setSelectedRisk(risk);
  }

  function readDraggedRisk(event: DragEvent) {
    const value = event.dataTransfer.getData("application/x-pdc-risk") || event.dataTransfer.getData("text/plain") || selectedRisk;
    return value === "low" || value === "middle" || value === "high" ? value : null;
  }

  function openProject(project: string) {
    setSelectedProject(project);
    setView("details");
    setDomain("Integration");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function switchView(next: View) {
    setView(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  if (loading) {
    return <div className="mx-auto max-w-[1680px] px-6 py-12"><div className="h-[560px] animate-pulse rounded-3xl bg-white" /></div>;
  }

  return (
    <div className="min-h-[calc(100vh-72px)] bg-[#F5F7FB] text-[#0B1220]">
      <header className="border-b border-black/[0.06] bg-white">
        <div className="mx-auto flex max-w-[1720px] flex-col gap-5 px-6 py-6 lg:flex-row lg:items-end lg:justify-between lg:px-8">
          <div>
            {view === "details" && <button type="button" onClick={() => switchView("overview")} className="mb-2 text-[11px] font-medium text-[#718096] hover:text-[#0066FF]">← Back to overview</button>}
            <p className="text-[10px] font-semibold uppercase tracking-[0.26em] text-[#0066FF]">Program command center</p>
            <h1 className="mt-2 text-[32px] font-semibold tracking-[-0.035em]">{view === "overview" ? "Development Status Overview" : `${selectedProject || "Project"} · Project Details`}</h1>
            <p className="mt-1 text-[13px] text-[#8794AA]">{view === "overview" ? "Portfolio risk, delivery stage and integrated schedule in one view" : "Milestone tracking, module health and executive issues"}</p>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <label>
              <span className="mb-1 block text-[9px] font-semibold uppercase tracking-[0.16em] text-[#8794AA]">Project</span>
              <select value={selectedProject} onChange={(event) => setSelectedProject(event.target.value)} className="h-10 min-w-[220px] rounded-lg border border-black/[0.1] bg-white px-3 text-[12px] font-semibold outline-none focus:border-[#0066FF]/50">
                {projects.length === 0 && <option value="">No projects</option>}
                {projects.map((project) => <option key={project}>{project}</option>)}
              </select>
            </label>
            <button type="button" onClick={() => switchView(view === "overview" ? "details" : "overview")} disabled={!selectedProject} className="h-10 rounded-lg bg-[#0066FF] px-4 text-[11px] font-semibold text-white shadow-sm disabled:opacity-40">
              {view === "overview" ? "Open project details" : "Portfolio overview"}
            </button>
            {canEdit ? (
              <div className="flex h-10 items-center gap-2 rounded-lg border border-black/[0.07] bg-[#F7F9FC] px-3 text-[10px] text-[#718096]">
                <span className="h-2 w-2 rounded-full bg-[#28A96B]" />
                {savingKey ? "Syncing…" : "Sheets connected"}
              </div>
            ) : (
              <a href="/login" className="flex h-10 items-center gap-2 rounded-lg border border-[#0066FF]/20 bg-[#EEF5FF] px-3 text-[10px] font-semibold text-[#0066FF] hover:border-[#0066FF]/40">
                <span className="h-2 w-2 rounded-full bg-[#A0AEC0]" />Sign in to edit
              </a>
            )}
          </div>
        </div>
      </header>

      {message && <div className="mx-auto mt-4 max-w-[1720px] px-6 lg:px-8"><div className="flex items-center justify-between rounded-xl border border-[#F2C0BC] bg-[#FFF5F4] px-4 py-3 text-[11px] text-[#A13D3D]"><span>{message}</span><button type="button" onClick={() => setMessage(null)} className="font-semibold">Dismiss</button></div></div>}

      <main className="mx-auto max-w-[1720px] px-6 py-6 lg:px-8">
        <AnimatePresence mode="wait">
          {view === "overview" ? (
            <motion.div key="overview" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }}>
              <div className="grid gap-5 xl:grid-cols-[430px_minmax(0,1fr)]">
                <section className="rounded-2xl border border-black/[0.07] bg-white p-4 shadow-[0_18px_50px_-42px_rgba(11,18,32,0.55)]">
                  <SectionTitle title="Project Status Summary" hint="Drag projects between columns" />
                  <div className="mt-4 grid grid-cols-3 gap-2.5">
                    {PROJECT_STATUSES.map((status) => {
                      const style = STATUS_STYLE[status.key];
                      const active = dragOverKey === `status:${status.key}`;
                      return (
                        <div
                          key={status.key}
                          onDragEnter={() => setDragOverKey(`status:${status.key}`)}
                          onDragLeave={() => setDragOverKey(null)}
                          onDragOver={(event) => { event.preventDefault(); event.dataTransfer.dropEffect = "move"; }}
                          onDrop={(event) => {
                            event.preventDefault();
                            const project = readDraggedProject(event);
                            if (project) saveCell("HW Schedule", project, "Status", status.key);
                            setDraggedProject(null); setDragOverKey(null);
                          }}
                          className={`min-h-[292px] rounded-xl border p-3 transition ${active ? "scale-[1.015] ring-2 ring-[#0066FF]/25" : ""}`}
                          style={{ backgroundColor: style.tint, borderColor: style.border }}
                        >
                          <div className="text-center">
                            <div className="flex items-center justify-center gap-1.5 text-[10px] font-semibold text-[#4A5A74]"><span className="h-2 w-2 rounded-full" style={{ backgroundColor: style.dot }} />{style.label}</div>
                            <strong className="mt-2 block text-[38px] leading-none text-[#26344E]">{statusGroups[status.key].length}</strong>
                          </div>
                          <div className="mt-4 max-h-[220px] space-y-1.5 overflow-y-auto pr-1">
                            {statusGroups[status.key].map((project) => <ProjectPill key={project} project={project} onOpen={() => openProject(project)} onDrag={(event) => startProjectDrag(event, project)} />)}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>

                <section className="min-w-0 rounded-2xl border border-black/[0.07] bg-white p-4 shadow-[0_18px_50px_-42px_rgba(11,18,32,0.55)]">
                  <SectionTitle title="Project Stage" hint="Evaluation → Ship · Drag to update" />
                  <div className="mt-4 overflow-x-auto pb-2">
                    <div className="grid min-w-[1300px] grid-cols-10 gap-2">
                      {PROJECT_PHASES.map((phase) => {
                        const active = dragOverKey === `phase:${phase}`;
                        return (
                          <div
                            key={phase}
                            onDragEnter={() => setDragOverKey(`phase:${phase}`)}
                            onDragLeave={() => setDragOverKey(null)}
                            onDragOver={(event) => { event.preventDefault(); event.dataTransfer.dropEffect = "move"; }}
                            onDrop={(event) => {
                              event.preventDefault();
                              const project = readDraggedProject(event);
                              if (project) saveCell("HW Schedule", project, "Phase", phase);
                              setDraggedProject(null); setDragOverKey(null);
                            }}
                            className={`min-h-[292px] rounded-xl border border-black/[0.07] bg-[#FAFBFD] p-2.5 transition ${active ? "bg-[#EEF5FF] ring-2 ring-[#0066FF]/25" : ""}`}
                          >
                            <div className="flex items-center justify-between border-b border-black/[0.06] pb-2">
                              <span className="text-[10px] font-semibold text-[#33415C]">{phase}</span>
                              <span className="rounded-full bg-white px-1.5 py-0.5 text-[9px] font-semibold text-[#0066FF]">{phaseGroups[phase].length}</span>
                            </div>
                            <div className="mt-2 max-h-[230px] space-y-1.5 overflow-y-auto pr-1">
                              {phaseGroups[phase].map((project) => <ProjectPill key={project} project={project} status={projectStatus(project)} onOpen={() => openProject(project)} onDrag={(event) => startProjectDrag(event, project)} />)}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </section>
              </div>

              <section className="mt-5 rounded-2xl border border-black/[0.07] bg-white p-4 shadow-[0_18px_50px_-42px_rgba(11,18,32,0.55)]">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <SectionTitle title="Integrated Schedule" hint="Select a project to inspect its milestone line" />
                  <Segment items={["Integration", "HW", "SW", "Cam"] as const} value={domain} onChange={setDomain} />
                </div>
                <ScheduleTimeline sheet={DOMAIN_CONFIG[domain].schedule} project={selectedProject} payload={payload} canEdit={canEdit} savingKey={savingKey} onSave={saveCell} />
              </section>
            </motion.div>
          ) : (
            <motion.div key="details" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }}>
              <section className="rounded-2xl border border-black/[0.07] bg-white p-4">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <SectionTitle title="Project Timeline" hint="Edit dates inline; changes sync to Google Sheets" />
                  <Segment items={["Integration", "HW", "SW", "Cam"] as const} value={domain} onChange={setDomain} />
                </div>
                <ScheduleTimeline sheet={DOMAIN_CONFIG[domain].schedule} project={selectedProject} payload={payload} canEdit={canEdit} savingKey={savingKey} onSave={saveCell} />
              </section>

              <div className="mt-6"><SectionTitle title="Module Status" hint="Drag a color token, or select a color then click a cell" /></div>
              <RiskPalette selectedRisk={selectedRisk} onSelect={setSelectedRisk} onDrag={startRiskDrag} />

              {domain === "Integration" ? (
                <div className="mt-4 grid gap-4 xl:grid-cols-3">
                  {(["HW Heatmap", "SW Heatmap", "Camera Heatmap"] as HeatmapSheet[]).map((sheet) => (
                    <HeatmapPanel key={sheet} sheet={sheet} project={selectedProject} payload={payload} selectedRisk={selectedRisk} dragOverKey={dragOverKey} setDragOverKey={setDragOverKey} readDraggedRisk={readDraggedRisk} onSave={saveCell} compact />
                  ))}
                </div>
              ) : (
                <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,0.9fr)_minmax(520px,1.6fr)]">
                  <HeatmapPanel sheet={DOMAIN_CONFIG[domain].heatmap!} project={selectedProject} payload={payload} selectedRisk={selectedRisk} dragOverKey={dragOverKey} setDragOverKey={setDragOverKey} readDraggedRisk={readDraggedRisk} onSave={saveCell} />
                  <IssuesPanel sheet={DOMAIN_CONFIG[domain].issues!} project={selectedProject} payload={payload} canEdit={canEdit} onSave={saveCell} />
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}

function ScheduleTimeline({ sheet, project, payload, canEdit, savingKey, onSave }: { sheet: ScheduleSheet; project: string; payload: ScheduleDashboardData | null; canEdit: boolean; savingKey: string | null; onSave: (sheet: ScheduleSheetName, project: string, field: string, value: string) => void }) {
  const fields = (SCHEDULE_TABLES[sheet] as readonly string[]).filter((field) => !["Project", "Status", "Phase"].includes(field));
  return (
    <div className="mt-4 overflow-x-auto rounded-xl border border-black/[0.06] bg-[#FAFBFD]">
      <div className="flex min-w-max">
        {fields.map((field) => {
          const value = payload?.tables[sheet][project]?.[field] ?? "";
          const key = `${sheet}:${project}:${field}`;
          return (
            <label key={field} className="w-[132px] shrink-0 border-r border-black/[0.06] p-3 last:border-r-0">
              <span className="block h-8 text-[10px] font-semibold leading-4 text-[#4A5A74]">{field}</span>
              <input
                type="text"
                defaultValue={value}
                disabled={!canEdit || !project}
                onBlur={(event) => event.currentTarget.value !== value && onSave(sheet, project, field, event.currentTarget.value)}
                placeholder="M/D"
                className="mt-2 w-full rounded-md border border-black/[0.08] bg-white px-2 py-1.5 text-[11px] text-[#26344E] outline-none focus:border-[#0066FF]/45 disabled:bg-transparent"
              />
              <span className="mt-1 block text-[8px] font-semibold uppercase tracking-[0.12em] text-[#A0AEC0]">{savingKey === key ? "Saving" : value ? "Committed" : "Open"}</span>
            </label>
          );
        })}
      </div>
    </div>
  );
}

function RiskPalette({ selectedRisk, onSelect, onDrag }: { selectedRisk: RiskLevel | null; onSelect: (risk: RiskLevel) => void; onDrag: (event: DragEvent<HTMLButtonElement>, risk: RiskLevel) => void }) {
  return (
    <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-black/[0.07] bg-white p-3">
      <span className="mr-2 text-[9px] font-semibold uppercase tracking-[0.16em] text-[#8794AA]">Risk palette</span>
      {(Object.keys(RISK_STYLE) as RiskLevel[]).map((risk) => (
        <button
          key={risk}
          type="button"
          draggable
          onDragStart={(event) => onDrag(event, risk)}
          onClick={() => onSelect(risk)}
          className={`flex cursor-grab items-center gap-2 rounded-full border px-3 py-2 text-[10px] font-semibold transition ${selectedRisk === risk ? "scale-[1.03] border-[#0066FF]/45 ring-2 ring-[#0066FF]/10" : "border-black/[0.07]"}`}
          style={{ backgroundColor: RISK_STYLE[risk].tint, color: RISK_STYLE[risk].color }}
        >
          <span className="h-3 w-3 rounded-sm" style={{ backgroundColor: RISK_STYLE[risk].color }} />{RISK_STYLE[risk].label}
        </button>
      ))}
      <span className="ml-auto text-[9px] text-[#A0AEC0]">Click is available as a drag alternative</span>
    </div>
  );
}

function HeatmapPanel({ sheet, project, payload, selectedRisk, dragOverKey, setDragOverKey, readDraggedRisk, onSave, compact = false }: { sheet: HeatmapSheet; project: string; payload: ScheduleDashboardData | null; selectedRisk: RiskLevel | null; dragOverKey: string | null; setDragOverKey: (key: string | null) => void; readDraggedRisk: (event: DragEvent) => RiskLevel | null; onSave: (sheet: ScheduleSheetName, project: string, field: string, value: string) => void; compact?: boolean }) {
  const fields = (SCHEDULE_TABLES[sheet] as readonly string[]).filter((field) => field !== "Project");
  return (
    <section className="rounded-2xl border border-black/[0.07] bg-white p-4">
      <h3 className="text-center text-[14px] font-semibold text-[#26344E]">{sheet.replace(" Heatmap", "")}</h3>
      <div className={`mt-4 grid gap-2 ${compact ? "grid-cols-3 2xl:grid-cols-4" : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4"}`}>
        {fields.map((field) => {
          const risk = (payload?.tables[sheet][project]?.[field] || "low") as RiskLevel;
          const display = field.includes(" · ") ? field.split(" · ")[1] : field;
          const group = field.includes(" · ") ? field.split(" · ")[0] : null;
          const reference = REFERENCE_LINKS[display];
          const key = `${sheet}:${field}`;
          return (
            <div
              key={field}
              onDragEnter={() => setDragOverKey(key)}
              onDragLeave={() => setDragOverKey(null)}
              onDragOver={(event) => { event.preventDefault(); event.dataTransfer.dropEffect = "copy"; }}
              onDrop={(event) => {
                event.preventDefault();
                const droppedRisk = readDraggedRisk(event);
                if (droppedRisk && project) onSave(sheet, project, field, droppedRisk);
                setDragOverKey(null);
              }}
              onClick={() => selectedRisk && project && onSave(sheet, project, field, selectedRisk)}
              className={`min-h-[64px] cursor-pointer rounded-lg border border-black/[0.07] p-2.5 transition hover:-translate-y-0.5 ${dragOverKey === key ? "scale-[1.03] ring-2 ring-[#0066FF]/35" : ""}`}
              style={{ backgroundColor: RISK_STYLE[risk].tint }}
            >
              <div className="flex items-start justify-between gap-2">
                <div>{group && <span className="block text-[8px] font-semibold uppercase tracking-[0.1em] text-[#8794AA]">{group}</span>}{reference ? <a href={reference} target="_blank" rel="noreferrer" onClick={(event) => event.stopPropagation()} className="text-[10px] font-semibold text-[#1F5FC4] underline underline-offset-2">{display}</a> : <span className="text-[10px] font-semibold text-[#33415C]">{display}</span>}</div>
                <span className="h-3 w-3 shrink-0 rounded-sm" style={{ backgroundColor: RISK_STYLE[risk].color }} />
              </div>
            </div>
          );
        })}
      </div>
      {sheet === "Camera Heatmap" && !compact && <div className="mt-3 flex flex-wrap gap-1.5 border-t border-black/[0.06] pt-3">{Object.entries(CAMERA_HEATMAP_GROUPS).map(([group, fieldsInGroup]) => <span key={group} className="rounded-full bg-[#F3F6FA] px-2 py-1 text-[8px] text-[#718096]">{group} · {fieldsInGroup.length}</span>)}</div>}
    </section>
  );
}

function IssuesPanel({ sheet, project, payload, canEdit, onSave }: { sheet: IssueSheet; project: string; payload: ScheduleDashboardData | null; canEdit: boolean; onSave: (sheet: ScheduleSheetName, project: string, field: string, value: string) => void }) {
  return (
    <section className="rounded-2xl border border-black/[0.07] bg-white p-4">
      <h3 className="text-center text-[14px] font-semibold text-[#26344E]">Executive Summary</h3>
      <div className={`mt-4 grid gap-3 ${sheet === "Camera Issues" ? "lg:grid-cols-2" : ""}`}>
        {ISSUE_FIELDS[sheet].map((field) => {
          const value = payload?.tables[sheet][project]?.[field] ?? "";
          return (
            <label key={`${sheet}:${project}:${field}:${value}`} className="block rounded-xl border border-black/[0.06] bg-[#FAFBFD] p-3">
              <span className="inline-block rounded-md bg-[#EAF4EB] px-2 py-1 text-[10px] font-semibold text-[#446C4B]">{field}</span>
              <textarea
                defaultValue={value}
                disabled={!canEdit || !project}
                onBlur={(event) => event.currentTarget.value !== value && onSave(sheet, project, field, event.currentTarget.value)}
                rows={sheet === "Camera Issues" ? 4 : 7}
                placeholder="Add update, owner, decision and next action…"
                className="mt-2 w-full resize-y border-0 bg-transparent p-1 text-[11px] leading-5 text-[#33415C] outline-none placeholder:text-[#B3BDCC] disabled:cursor-default"
              />
            </label>
          );
        })}
      </div>
    </section>
  );
}
