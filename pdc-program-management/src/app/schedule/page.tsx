"use client";

import { useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  CalendarBlank,
  CaretDown,
  CaretLeft,
  CaretRight,
  Check,
  CheckCircle,
  ArrowsInSimple,
  ArrowsLeftRight,
  ArrowsOutSimple,
  LinkSimple,
  MagnifyingGlass,
  PencilSimple,
  Plus,
  Trash,
  Warning,
  X,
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
type PendingEdit = { sheet: ScheduleSheetName; project: string; field: string; value: string };
type SwHeatmapCustomOption = { id: string; label: string; risk: RiskLevel };
type SwHeatmapConfig = { hidden: string[]; custom: SwHeatmapCustomOption[] };

const PROJECT_DRAG_TYPE = "application/x-pdc-project";
const STATUS_DRAG_TYPE = "application/x-pdc-status";
const NOT_STARTED_DRAG_VALUE = "__not_started__";
const COMPARE_ALL = "__all__";
const COMPARE_UNCATEGORIZED = "__uncategorized__";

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
const SW_REGIONS = ["ROW", "NA", "PRC", "JP"] as const;
const ISSUE_COLORS = [
  "#111111", "#3F3F46", "#71717A", "#A1A1AA", "#D4D4D8", "#F4F4F5", "#FFFFFF",
  "#B42318", "#DC2626", "#F97316", "#F59E0B", "#A3E635", "#22C55E", "#2DD4BF", "#38BDF8", "#2563EB", "#4F46E5", "#7C3AED", "#C026D3",
  "#7F1D1D", "#9A3412", "#854D0E", "#3F6212", "#166534", "#115E59", "#075985", "#1E3A8A", "#312E81", "#581C87", "#701A75",
  "#FCA5A5", "#FDBA74", "#FDE68A", "#BEF264", "#86EFAC", "#99F6E4", "#7DD3FC", "#93C5FD", "#A5B4FC", "#C4B5FD", "#F0ABFC",
  "#9F1239", "#C2410C", "#A16207", "#4D7C0F", "#15803D", "#0F766E", "#0369A1", "#1D4ED8", "#4338CA", "#6D28D9", "#A21CAF",
] as const;

const ISSUE_LINK_PATTERN = /\[([^\]]+)\]\((https?:\/\/[^)\s]+|mailto:[^)\s]+)\)/g;
const ISSUE_LINK_TEST = /\[([^\]]+)\]\((https?:\/\/[^)\s]+|mailto:[^)\s]+)\)/;

function normalizeIssueLink(value: string): string | null {
  const candidate = value.trim();
  if (!candidate) return null;
  const normalized = /^(https?:\/\/|mailto:)/i.test(candidate) ? candidate : `https://${candidate}`;
  try {
    const parsed = new URL(normalized);
    return ["http:", "https:", "mailto:"].includes(parsed.protocol) ? normalized : null;
  } catch {
    return null;
  }
}

function issueTextWithLinks(value: string) {
  const parts = [];
  let cursor = 0;
  for (const match of value.matchAll(ISSUE_LINK_PATTERN)) {
    const index = match.index ?? 0;
    if (index > cursor) parts.push(value.slice(cursor, index));
    parts.push(
      <a
        key={`${index}:${match[2]}`}
        href={match[2]}
        target="_blank"
        rel="noreferrer"
        className="font-semibold text-[#0066FF] underline decoration-[#0066FF]/35 underline-offset-2"
      >
        {match[1]}
      </a>,
    );
    cursor = index + match[0].length;
  }
  if (cursor < value.length) parts.push(value.slice(cursor));
  return parts;
}

function parseSwRegions(value: string): Array<(typeof SW_REGIONS)[number]> {
  try {
    const parsed = JSON.parse(value) as unknown;
    if (!Array.isArray(parsed)) return [];
    return SW_REGIONS.filter((region) => parsed.includes(region));
  } catch {
    return [];
  }
}

function parseSwHeatmapConfig(value: string): SwHeatmapConfig {
  try {
    const parsed = JSON.parse(value) as Partial<SwHeatmapConfig>;
    const hidden = Array.isArray(parsed.hidden)
      ? parsed.hidden.filter((field): field is string => typeof field === "string")
      : [];
    const custom = Array.isArray(parsed.custom)
      ? parsed.custom.filter((item): item is SwHeatmapCustomOption =>
        Boolean(item)
        && typeof item.id === "string"
        && typeof item.label === "string"
        && ["low", "middle", "high"].includes(item.risk),
      )
      : [];
    return { hidden, custom };
  } catch {
    return { hidden: [], custom: [] };
  }
}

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
  { label: "Evaluation", status: "", stat: "notStarted", icon: CheckCircle, color: "#748196", tint: "#F0F3F6" },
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
  showComplete,
  onStart,
  onOpen,
  onStatusDrop,
  onComplete,
}: {
  project: string;
  productFamily?: string;
  owner?: string;
  status: ProjectStatusValue;
  canEdit: boolean;
  showComplete?: boolean;
  onStart: (project: string) => void;
  onOpen: (project: string) => void;
  onStatusDrop: (project: string, status: ProjectStatusValue) => void;
  onComplete?: (project: string) => void;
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
      {showComplete && onComplete && (
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onComplete(project);
          }}
          onPointerDown={(event) => event.stopPropagation()}
          className="mt-2.5 flex h-7 w-full items-center justify-center gap-1.5 rounded-lg border border-[#1FA76A]/20 bg-[#E5F7EE] text-[10px] font-semibold text-[#167A50] transition-colors hover:bg-[#D8F2E6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1FA76A]/25"
        >
          <Check size={12} weight="bold" aria-hidden="true" />
          Complete
        </button>
      )}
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

function scheduleGap(porValue: string, cwvValue: string): number | null {
  const por = parseScheduleDate(porValue);
  const cwv = parseScheduleDate(cwvValue);
  if (!por || !cwv) return null;
  const millisecondsPerDay = 24 * 60 * 60 * 1000;
  return Math.round((por.getTime() - cwv.getTime()) / millisecondsPerDay);
}

function scheduleField(milestone: string, row: "POR" | "CWV", region?: (typeof SW_REGIONS)[number]): string {
  if (!region || region === "ROW") return row === "POR" ? milestone : `${milestone} CWV`;
  return `${milestone} ${region} ${row}`;
}

function ScheduleDateInput({
  value,
  disabled,
  onChange,
}: {
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  const selectedDate = parseScheduleDate(value);
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(() => selectedDate ?? new Date());
  const [position, setPosition] = useState({ left: 0, top: 0 });
  const buttonRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const button = buttonRef.current;
    if (!button) return;
    const rect = button.getBoundingClientRect();
    const width = 286;
    const height = 340;
    const left = Math.min(Math.max(12, rect.left + rect.width / 2 - width / 2), window.innerWidth - width - 12);
    const below = rect.bottom + 8;
    const top = below + height <= window.innerHeight - 12 ? below : Math.max(12, rect.top - height - 8);
    setPosition({ left, top });

    function dismiss(event: PointerEvent) {
      const target = event.target as Node;
      if (!buttonRef.current?.contains(target) && !popoverRef.current?.contains(target)) setOpen(false);
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    function closeOnViewportChange() {
      setOpen(false);
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", closeOnEscape);
    window.addEventListener("resize", closeOnViewportChange);
    window.addEventListener("scroll", closeOnViewportChange, true);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", closeOnEscape);
      window.removeEventListener("resize", closeOnViewportChange);
      window.removeEventListener("scroll", closeOnViewportChange, true);
    };
  }, [open]);

  const year = month.getFullYear();
  const monthIndex = month.getMonth();
  const firstDay = new Date(year, monthIndex, 1);
  const startOffset = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const daysInPreviousMonth = new Date(year, monthIndex, 0).getDate();
  const calendarDays = Array.from({ length: 42 }, (_, index) => {
    const dayNumber = index - startOffset + 1;
    if (dayNumber < 1) return new Date(year, monthIndex - 1, daysInPreviousMonth + dayNumber);
    if (dayNumber > daysInMonth) return new Date(year, monthIndex + 1, dayNumber - daysInMonth);
    return new Date(year, monthIndex, dayNumber);
  });

  function commitDate(date: Date) {
    const next = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    onChange(next);
    setMonth(date);
    setOpen(false);
  }

  const displayValue = selectedDate
    ? `${String(selectedDate.getMonth() + 1).padStart(2, "0")} / ${String(selectedDate.getDate()).padStart(2, "0")} / ${selectedDate.getFullYear()}`
    : "";

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        disabled={disabled}
        aria-label={displayValue ? `Schedule date ${displayValue}` : "Choose schedule date"}
        aria-expanded={open}
        onClick={(event) => {
          if (disabled) return;
          const rect = event.currentTarget.getBoundingClientRect();
          const width = 286;
          const height = 340;
          setPosition({
            left: Math.min(Math.max(12, rect.left + rect.width / 2 - width / 2), window.innerWidth - width - 12),
            top: rect.bottom + 8 + height <= window.innerHeight - 12 ? rect.bottom + 8 : Math.max(12, rect.top - height - 8),
          });
          setMonth(selectedDate ?? new Date());
          setOpen((current) => !current);
        }}
        className="group relative flex h-10 w-full min-w-[132px] items-center justify-center rounded-lg px-6 text-center text-[11px] font-medium tabular-nums text-[#26344E] outline-none transition-[background-color,transform] hover:bg-[#F2F6FC] active:scale-[0.98] disabled:cursor-default disabled:bg-transparent"
      >
        <span className="block w-full text-center">{displayValue}</span>
        {!disabled && <CalendarBlank size={14} className="absolute right-2.5 text-[#8794AA] opacity-0 transition-opacity group-hover:opacity-100" aria-hidden="true" />}
      </button>
      {typeof document !== "undefined" && createPortal(
        <AnimatePresence>
          {open && (
            <motion.div
              ref={popoverRef}
              initial={{ opacity: 0, scale: 0.96, y: -6, filter: "blur(5px)" }}
              animate={{ opacity: 1, scale: 1, y: 0, filter: "blur(0px)" }}
              exit={{ opacity: 0, scale: 0.97, y: -4, filter: "blur(4px)" }}
              transition={{ type: "spring", bounce: 0, duration: 0.28 }}
              style={{ left: position.left, top: position.top, transformOrigin: "top center" }}
              className="fixed z-[100] w-[286px] rounded-[22px] border border-white/80 bg-white/90 p-3 shadow-[0_28px_80px_-24px_rgba(11,18,32,0.42)] backdrop-blur-2xl"
            >
              <div className="flex items-center justify-between px-1 pb-2">
                <p className="text-[13px] font-semibold tracking-[-0.01em] text-[#172033]">{year}年{monthIndex + 1}月</p>
                <div className="flex gap-1">
                  {[{ icon: CaretLeft, delta: -1, label: "Previous month" }, { icon: CaretRight, delta: 1, label: "Next month" }].map(({ icon: Icon, delta, label }) => (
                    <button key={label} type="button" aria-label={label} onClick={() => setMonth(new Date(year, monthIndex + delta, 1))} className="grid h-8 w-8 place-items-center rounded-full text-[#526078] transition-colors hover:bg-black/[0.055] active:scale-[0.94]">
                      <Icon size={15} weight="bold" aria-hidden="true" />
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-7 px-0.5 text-center text-[10px] font-medium text-[#8A97AA]">
                {['一', '二', '三', '四', '五', '六', '日'].map((day) => <span key={day} className="py-1.5">{day}</span>)}
              </div>
              <div className="grid grid-cols-7 gap-0.5">
                {calendarDays.map((date) => {
                  const inMonth = date.getMonth() === monthIndex;
                  const selected = selectedDate?.toDateString() === date.toDateString();
                  const today = new Date().toDateString() === date.toDateString();
                  return (
                    <button
                      key={date.toISOString()}
                      type="button"
                      onClick={() => commitDate(date)}
                      className={`relative grid h-8 w-8 place-items-center justify-self-center rounded-full text-[11px] font-medium transition-[background-color,color,transform] active:scale-[0.9] ${selected ? "bg-[#0066FF] text-white shadow-[0_6px_14px_-7px_rgba(0,102,255,0.85)]" : inMonth ? "text-[#26344E] hover:bg-black/[0.055]" : "text-[#B4BDCB] hover:bg-black/[0.035]"}`}
                    >
                      {date.getDate()}
                      {today && !selected && <span className="absolute bottom-0.5 h-1 w-1 rounded-full bg-[#0066FF]" />}
                    </button>
                  );
                })}
              </div>
              <div className="mt-2 flex items-center justify-between border-t border-black/[0.06] px-1 pt-2">
                <button type="button" onClick={() => { onChange(""); setOpen(false); }} className="rounded-lg px-2.5 py-1.5 text-[11px] font-medium text-[#68768C] hover:bg-black/[0.045] active:scale-[0.97]">Clear</button>
                <button type="button" onClick={() => commitDate(new Date())} className="rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-[#0066FF] hover:bg-[#EAF3FF] active:scale-[0.97]">Today</button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </>
  );
}

function HeatmapCell({
  field,
  display,
  risk,
  canEdit,
  canRename = false,
  onRiskDrop,
  onLabelSave,
  onDelete,
}: {
  field: string;
  display: string;
  risk: RiskLevel;
  canEdit: boolean;
  canRename?: boolean;
  onRiskDrop: (field: string) => void;
  onLabelSave?: (value: string) => void;
  onDelete?: () => void;
}) {
  const reference = REFERENCE_LINKS[display];
  return (
    <div
      onDragOver={(event) => {
        if (!canEdit) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "copy";
      }}
      onDrop={(event) => {
        event.preventDefault();
        if (canEdit) onRiskDrop(field);
      }}
      className="relative flex min-h-[82px] cursor-default flex-col items-center justify-center rounded-xl border border-black/[0.07] p-3 text-center"
      style={{ backgroundColor: RISK_STYLE[risk].tint }}
    >
      <span className="absolute right-3 top-3 h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: RISK_STYLE[risk].color }} />
      {onDelete && (
        <button
          type="button"
          aria-label={`Delete ${display}`}
          title="Delete option"
          onClick={onDelete}
          className="absolute left-2.5 top-2.5 grid h-6 w-6 place-items-center rounded-md bg-white/75 text-[#D55252] shadow-sm transition-transform active:scale-[0.94]"
        >
          <Trash size={12} weight="bold" aria-hidden="true" />
        </button>
      )}
      {canRename ? (
        <input
          type="text"
          value={display}
          aria-label={`Edit ${field} label`}
          onChange={(event) => {
            const nextLabel = event.currentTarget.value.trim();
            if (nextLabel && nextLabel !== display) onLabelSave?.(nextLabel);
          }}
        className="h-8 w-full rounded-md border border-black/[0.07] bg-white/70 px-2 text-center text-[11px] font-semibold text-[#26344E] outline-none focus:border-[#0066FF]/40 focus:bg-white"
      />
    ) : reference ? (
        <a href={reference} target="_blank" rel="noreferrer" onClick={(event) => event.stopPropagation()} className="block text-center text-[11px] font-semibold text-[#26344E]">{display}</a>
      ) : (
        <p className="text-center text-[11px] font-semibold text-[#26344E]">{display}</p>
      )}
    </div>
  );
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
  const [colorOpen, setColorOpen] = useState(false);
  const [sizeOpen, setSizeOpen] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkLabel, setLinkLabel] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [linkError, setLinkError] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const linkSelectionRef = useRef({ start: 0, end: 0 });

  function updateStyle(next: IssueTextStyle) {
    setStyle(next);
    onSave(sheet, project, `${field} Format`, JSON.stringify(next));
  }

  function openLinkEditor() {
    const textarea = textareaRef.current;
    if (!textarea) return;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    linkSelectionRef.current = { start, end };
    setLinkLabel(textarea.value.slice(start, end));
    setLinkUrl("");
    setLinkError("");
    setColorOpen(false);
    setSizeOpen(false);
    setLinkOpen(true);
  }

  function insertLink() {
    const textarea = textareaRef.current;
    const normalizedUrl = normalizeIssueLink(linkUrl);
    if (!textarea || !normalizedUrl) {
      setLinkError("Enter a valid web or email address.");
      return;
    }
    const { start, end } = linkSelectionRef.current;
    const label = (linkLabel.trim() || normalizedUrl).replaceAll("[", "").replaceAll("]", "");
    const linkedText = `[${label}](${normalizedUrl})`;
    const nextValue = `${textarea.value.slice(0, start)}${linkedText}${textarea.value.slice(end)}`;
    textarea.value = nextValue;
    setLinkOpen(false);
    onSave(sheet, project, field, nextValue);
    requestAnimationFrame(() => {
      textarea.focus();
      const nextCursor = start + linkedText.length;
      textarea.setSelectionRange(nextCursor, nextCursor);
    });
  }

  function closeLinkEditor() {
    const currentValue = textareaRef.current?.value ?? value;
    setLinkOpen(false);
    if (currentValue !== value) onSave(sheet, project, field, currentValue);
  }

  if (!canEdit) {
    return (
      <article className="border-b border-black/[0.06] py-5 last:border-b-0">
        <h3 className="text-[13px] font-semibold text-[#26344E]">{field}</h3>
        <div
          className="mt-2 whitespace-pre-wrap leading-6 text-[#33415C]"
          style={{ color: style.color, fontSize: `${style.size}px`, fontWeight: style.bold ? 700 : 400 }}
        >
          {value ? issueTextWithLinks(value) : <span className="font-normal text-[#A0AEC0]">No update</span>}
        </div>
      </article>
    );
  }

  return (
    <div className="rounded-2xl border border-black/[0.07] bg-white p-4 shadow-[0_16px_36px_-32px_rgba(11,18,32,0.55)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[12px] font-semibold text-[#26344E]">{field}</p>
        <div className="relative flex items-center gap-1 rounded-lg border border-black/[0.07] bg-[#F5F7FA] p-1" aria-label={`${field} text formatting`}>
          <button
            type="button"
            disabled={!canEdit}
            title="Text color"
            aria-expanded={colorOpen}
            onClick={() => {
              setLinkOpen(false);
              setSizeOpen(false);
              setColorOpen((current) => !current);
            }}
            className="relative grid h-7 w-8 place-items-center rounded-md bg-white text-[11px] font-semibold shadow-sm"
          >
            A
            <span className="absolute bottom-1 h-0.5 w-3" style={{ backgroundColor: style.color }} />
          </button>
          <AnimatePresence>
            {colorOpen && (
              <motion.div
                initial={{ opacity: 0, y: -4, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -3, scale: 0.98 }}
                transition={{ duration: 0.12 }}
                className="absolute right-0 top-9 z-30 grid w-[238px] grid-cols-11 gap-1 rounded-xl border border-black/[0.09] bg-white p-2.5 shadow-[0_18px_45px_-16px_rgba(15,23,42,0.38)]"
              >
                {ISSUE_COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    title={color}
                    aria-label={`Use text color ${color}`}
                    onClick={() => {
                      updateStyle({ ...style, color });
                      setColorOpen(false);
                    }}
                    className={`h-4 w-4 rounded-full border transition-transform hover:scale-125 ${style.color.toUpperCase() === color ? "ring-2 ring-[#0066FF] ring-offset-1" : "border-black/10"}`}
                    style={{ backgroundColor: color }}
                  />
                ))}
              </motion.div>
            )}
          </AnimatePresence>
          <div className="relative">
            <button
              type="button"
              aria-label="Font size"
              aria-expanded={sizeOpen}
              onClick={() => {
                setColorOpen(false);
                setLinkOpen(false);
                setSizeOpen((current) => !current);
              }}
              className="flex h-7 min-w-[58px] items-center justify-center gap-1 rounded-md bg-white px-2 text-[10px] font-medium tabular-nums text-[#4A5A74] shadow-sm transition-[background-color,transform] hover:bg-[#F8FAFD] active:scale-[0.97]"
            >
              {style.size}px <CaretDown size={10} weight="bold" aria-hidden="true" />
            </button>
            <AnimatePresence>
              {sizeOpen && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.94, y: -4, filter: "blur(4px)" }}
                  animate={{ opacity: 1, scale: 1, y: 0, filter: "blur(0px)" }}
                  exit={{ opacity: 0, scale: 0.96, y: -3, filter: "blur(3px)" }}
                  transition={{ type: "spring", bounce: 0, duration: 0.24 }}
                  style={{ transformOrigin: "top center" }}
                  className="absolute left-1/2 top-9 z-30 w-[112px] -translate-x-1/2 rounded-[15px] border border-white/80 bg-white/90 p-1.5 shadow-[0_18px_48px_-18px_rgba(11,18,32,0.38)] backdrop-blur-xl"
                >
                  {[11, 13, 15, 18, 22].map((size) => (
                    <button
                      key={size}
                      type="button"
                      onClick={() => {
                        updateStyle({ ...style, size });
                        setSizeOpen(false);
                      }}
                      className={`flex h-8 w-full items-center justify-between rounded-[10px] px-2.5 text-[11px] font-medium transition-colors ${style.size === size ? "bg-[#EAF3FF] text-[#0066FF]" : "text-[#40506B] hover:bg-black/[0.045]"}`}
                    >
                      <span>{size}px</span>
                      {style.size === size && <Check size={12} weight="bold" aria-hidden="true" />}
                    </button>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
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
          <button
            type="button"
            disabled={!canEdit}
            title="Insert link"
            aria-label="Insert link"
            aria-expanded={linkOpen}
            onMouseDown={(event) => event.preventDefault()}
            onClick={openLinkEditor}
            className={`grid h-7 w-8 place-items-center rounded-md transition-colors ${linkOpen ? "bg-[#0B1220] text-white" : "bg-white text-[#33415C] shadow-sm"}`}
          >
            <LinkSimple size={15} weight="bold" aria-hidden="true" />
          </button>
          <AnimatePresence>
            {linkOpen && (
              <motion.div
                initial={{ opacity: 0, y: -4, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -3, scale: 0.98 }}
                transition={{ duration: 0.12 }}
                className="absolute right-0 top-9 z-30 w-[280px] rounded-xl border border-black/[0.09] bg-white p-3 shadow-[0_18px_45px_-16px_rgba(15,23,42,0.38)]"
              >
                <label className="block text-[9px] font-semibold uppercase tracking-[0.12em] text-[#8794AA]">
                  Link text
                  <input
                    type="text"
                    value={linkLabel}
                    onChange={(event) => setLinkLabel(event.target.value)}
                    placeholder="Displayed text"
                    className="mt-1.5 h-9 w-full rounded-lg border border-black/[0.08] bg-[#FBFCFE] px-2.5 text-[11px] normal-case tracking-normal text-[#26344E] outline-none focus:border-[#0066FF]/45 focus:bg-white"
                  />
                </label>
                <label className="mt-2.5 block text-[9px] font-semibold uppercase tracking-[0.12em] text-[#8794AA]">
                  URL
                  <input
                    type="url"
                    value={linkUrl}
                    autoFocus
                    onChange={(event) => {
                      setLinkUrl(event.target.value);
                      setLinkError("");
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        insertLink();
                      }
                      if (event.key === "Escape") closeLinkEditor();
                    }}
                    placeholder="https://…"
                    className="mt-1.5 h-9 w-full rounded-lg border border-black/[0.08] bg-[#FBFCFE] px-2.5 text-[11px] normal-case tracking-normal text-[#26344E] outline-none focus:border-[#0066FF]/45 focus:bg-white"
                  />
                </label>
                {linkError && <p className="mt-1.5 text-[10px] text-[#D93F3F]">{linkError}</p>}
                <div className="mt-3 flex justify-end gap-2">
                  <button type="button" onClick={closeLinkEditor} className="h-8 rounded-lg px-3 text-[10px] font-semibold text-[#65748B] hover:bg-[#F4F6F9]">Cancel</button>
                  <button type="button" onClick={insertLink} className="h-8 rounded-lg bg-[#0B1220] px-3 text-[10px] font-semibold text-white active:scale-[0.97]">Insert link</button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
      <textarea
        ref={textareaRef}
        value={value}
        disabled={!canEdit}
        onChange={(event) => onSave(sheet, project, field, event.currentTarget.value)}
        rows={sheet === "Camera Issues" ? 5 : 7}
        placeholder="Add the latest signal, owner, decision, and next action…"
        className="mt-3 w-full resize-y rounded-xl border border-black/[0.08] bg-[#FBFCFE] px-3.5 py-3 leading-6 outline-none transition-colors placeholder:text-[#B3BDCC] focus:border-[#0066FF]/45 focus:bg-white disabled:cursor-default"
        style={{ color: style.color, fontSize: `${style.size}px`, fontWeight: style.bold ? 700 : 400 }}
      />
      {ISSUE_LINK_TEST.test(value) && (
        <div
          className="mt-2 whitespace-pre-wrap rounded-xl border border-black/[0.06] bg-[#F7F9FC] px-3.5 py-3 leading-6 text-[#33415C]"
          style={{ color: style.color, fontSize: `${style.size}px`, fontWeight: style.bold ? 700 : 400 }}
        >
          {issueTextWithLinks(value)}
        </div>
      )}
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

function ScheduleCompareDialog({
  currentProject,
  selectedProjects,
  candidateProjects,
  query,
  sheet,
  milestones,
  records,
  projectMeta,
  onQueryChange,
  onToggleProject,
  onSetProjects,
  onClose,
}: {
  currentProject: string;
  selectedProjects: string[];
  candidateProjects: string[];
  query: string;
  sheet: "HW Schedule" | "SW Schedule" | "Camera Schedule";
  milestones: readonly string[];
  records: Record<string, Record<string, string>>;
  projectMeta: ScheduleDashboardData["projectMeta"];
  onQueryChange: (value: string) => void;
  onToggleProject: (project: string) => void;
  onSetProjects: (projects: string[]) => void;
  onClose: () => void;
}) {
  const [maximized, setMaximized] = useState(false);
  const [designTeam, setDesignTeam] = useState(COMPARE_ALL);
  const [productFamily, setProductFamily] = useState(COMPARE_ALL);
  const [launchYear, setLaunchYear] = useState(COMPARE_ALL);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const comparedProjects = [currentProject, ...selectedProjects];
  const filterOptions = useMemo(() => {
    const designs = new Set<string>();
    const families = new Set<string>();
    const years = new Set<string>();
    let missingDesign = false;
    let missingFamily = false;
    let missingYear = false;
    for (const project of candidateProjects) {
      const meta = projectMeta[project];
      if (meta?.designTeam) designs.add(meta.designTeam); else missingDesign = true;
      if (meta?.productFamily) families.add(meta.productFamily); else missingFamily = true;
      if (meta?.launchYear) years.add(meta.launchYear); else missingYear = true;
    }
    return {
      designs: [...designs].sort(), families: [...families].sort(), years: [...years].sort(),
      missingDesign, missingFamily, missingYear,
    };
  }, [candidateProjects, projectMeta]);
  const visibleCandidates = useMemo(() => candidateProjects.filter((project) => {
    const meta = projectMeta[project];
    if (!fuzzyProjectMatch(project, query)) return false;
    if (designTeam !== COMPARE_ALL && (meta?.designTeam || COMPARE_UNCATEGORIZED) !== designTeam) return false;
    if (productFamily !== COMPARE_ALL && (meta?.productFamily || COMPARE_UNCATEGORIZED) !== productFamily) return false;
    if (launchYear !== COMPARE_ALL && (meta?.launchYear || COMPARE_UNCATEGORIZED) !== launchYear) return false;
    return true;
  }), [candidateProjects, designTeam, launchYear, productFamily, projectMeta, query]);
  const allVisibleSelected = visibleCandidates.length > 0 && visibleCandidates.every((project) => selectedProjects.includes(project));

  function toggleVisibleProjects() {
    if (allVisibleSelected) {
      const visibleSet = new Set(visibleCandidates);
      onSetProjects(selectedProjects.filter((project) => !visibleSet.has(project)));
      return;
    }
    onSetProjects([...new Set([...selectedProjects, ...visibleCandidates])]);
  }

  return createPortal(
    <motion.div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-[#0B1220]/20 p-3 backdrop-blur-[3px]"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <motion.section
        layout
        role="dialog"
        aria-modal="true"
        aria-labelledby="schedule-compare-title"
        initial={{ opacity: 0, y: 24, scale: 0.965, filter: "blur(10px)" }}
        animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
        exit={{ opacity: 0, y: 18, scale: 0.975, filter: "blur(7px)" }}
        transition={{ type: "spring", stiffness: 390, damping: 34 }}
        className={`flex w-full flex-col overflow-hidden border border-white/75 bg-white/90 shadow-[0_40px_110px_-38px_rgba(11,18,32,0.55)] backdrop-blur-2xl ${maximized ? "h-[calc(100vh-24px)] max-w-none rounded-[22px]" : "h-[min(82vh,760px)] max-w-[1420px] rounded-[28px]"}`}
      >
        <header className="flex shrink-0 items-center justify-between border-b border-black/[0.06] px-6 py-4">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#0066FF]">{sheet}</p>
            <h2 id="schedule-compare-title" className="mt-1 text-[21px] font-semibold tracking-[-0.025em] text-[#0B1220]">Compare schedules</h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label={maximized ? "Restore comparison window" : "Maximize comparison window"}
              onClick={() => setMaximized((current) => !current)}
              className="grid h-9 w-9 cursor-pointer place-items-center rounded-full bg-[#EEF2F7] text-[#53617A] transition-[background-color,transform] hover:bg-[#E3E9F1] active:scale-[0.9]"
            >
              {maximized ? <ArrowsInSimple size={17} weight="bold" aria-hidden="true" /> : <ArrowsOutSimple size={17} weight="bold" aria-hidden="true" />}
            </button>
            <button type="button" aria-label="Close comparison" onClick={onClose} className="grid h-9 w-9 cursor-pointer place-items-center rounded-full bg-[#EEF2F7] text-[#53617A] transition-[background-color,transform] hover:bg-[#E3E9F1] active:scale-[0.9]">
              <X size={17} weight="bold" aria-hidden="true" />
            </button>
          </div>
        </header>

        <div className="grid min-h-0 flex-1 lg:grid-cols-[280px_minmax(0,1fr)]">
          <aside className="flex min-h-0 flex-col border-b border-black/[0.06] bg-white/55 p-4 lg:border-b-0 lg:border-r">
            <label className="relative block">
              <MagnifyingGlass size={15} weight="bold" aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#8794AA]" />
              <input
                type="search"
                value={query}
                onChange={(event) => onQueryChange(event.target.value)}
                placeholder="Search projects"
                aria-label="Search comparison projects"
                className="h-10 w-full rounded-xl border border-black/[0.08] bg-white/85 pl-9 pr-3 text-[12px] text-[#26344E] outline-none focus:border-[#0066FF]/40 focus:ring-4 focus:ring-[#0066FF]/[0.08]"
              />
            </label>
            <div className="mt-2.5 grid gap-1.5">
              <select value={designTeam} onChange={(event) => setDesignTeam(event.target.value)} aria-label="Filter by Design Team" className="h-8 cursor-pointer rounded-lg border border-black/[0.07] bg-white/80 px-2.5 text-[10.5px] font-medium text-[#40506B] outline-none focus:border-[#0066FF]/35">
                <option value={COMPARE_ALL}>Design Team · All</option>
                {filterOptions.designs.map((value) => <option key={value} value={value}>{value}</option>)}
                {filterOptions.missingDesign && <option value={COMPARE_UNCATEGORIZED}>Uncategorized</option>}
              </select>
              <select value={productFamily} onChange={(event) => setProductFamily(event.target.value)} aria-label="Filter by Product Family" className="h-8 cursor-pointer rounded-lg border border-black/[0.07] bg-white/80 px-2.5 text-[10.5px] font-medium text-[#40506B] outline-none focus:border-[#0066FF]/35">
                <option value={COMPARE_ALL}>Product Family · All</option>
                {filterOptions.families.map((value) => <option key={value} value={value}>{value}</option>)}
                {filterOptions.missingFamily && <option value={COMPARE_UNCATEGORIZED}>Uncategorized</option>}
              </select>
              <select value={launchYear} onChange={(event) => setLaunchYear(event.target.value)} aria-label="Filter by Launch Year" className="h-8 cursor-pointer rounded-lg border border-black/[0.07] bg-white/80 px-2.5 text-[10.5px] font-medium text-[#40506B] outline-none focus:border-[#0066FF]/35">
                <option value={COMPARE_ALL}>Launch Year · All</option>
                {filterOptions.years.map((value) => <option key={value} value={value}>{value}</option>)}
                {filterOptions.missingYear && <option value={COMPARE_UNCATEGORIZED}>Uncategorized</option>}
              </select>
            </div>
            <div className="mt-2 flex items-center gap-2">
              <button type="button" disabled={visibleCandidates.length === 0} onClick={toggleVisibleProjects} className="min-w-0 flex-1 cursor-pointer truncate rounded-lg bg-[#EAF3FF] px-2.5 py-2 text-[10px] font-semibold text-[#1262C7] transition-[background-color,transform] hover:bg-[#DCEBFF] active:scale-[0.98] disabled:cursor-default disabled:opacity-45">
                {allVisibleSelected ? `Remove filtered (${visibleCandidates.length})` : `Select filtered (${visibleCandidates.length})`}
              </button>
              {selectedProjects.length > 0 && <button type="button" onClick={() => onSetProjects([])} className="cursor-pointer rounded-lg px-2 py-2 text-[10px] font-semibold text-[#748196] hover:bg-black/[0.04]">Clear</button>}
            </div>
            <div className="mt-3 rounded-xl border border-[#0066FF]/15 bg-[#EEF5FF] px-3 py-2.5">
              <p className="truncate text-[11px] font-semibold text-[#17375E]">{currentProject}</p>
              <p className="mt-0.5 text-[9px] font-medium uppercase tracking-[0.12em] text-[#2671D9]">Current project</p>
            </div>
            <div className="mt-2 min-h-0 flex-1 space-y-1 overflow-y-auto pr-1">
              {visibleCandidates.map((project) => {
                const selected = selectedProjects.includes(project);
                const meta = projectMeta[project];
                return (
                  <button
                    key={project}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => onToggleProject(project)}
                    className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-[11px] font-medium transition-colors ${selected ? "bg-[#0B1220] text-white" : "text-[#40506B] hover:bg-black/[0.045]"}`}
                  >
                    <span className={`grid h-4 w-4 shrink-0 place-items-center rounded-[5px] border ${selected ? "border-white/30 bg-white text-[#0B1220]" : "border-black/[0.13] bg-white"}`}>
                      {selected && <Check size={10} weight="bold" aria-hidden="true" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{project}</span>
                      <span className={`mt-0.5 block truncate text-[8.5px] ${selected ? "text-white/60" : "text-[#96A0B2]"}`}>{meta?.productFamily || "Uncategorized"}{meta?.launchYear ? ` · ${meta.launchYear}` : ""}</span>
                    </span>
                  </button>
                );
              })}
              {visibleCandidates.length === 0 && <p className="px-3 py-6 text-center text-[11px] text-[#8A97AA]">No matching projects</p>}
            </div>
          </aside>

          <div className="min-h-0 min-w-0 overflow-auto bg-white">
            {selectedProjects.length === 0 ? (
              <div className="grid h-full min-h-[280px] place-items-center px-8 text-center">
                <div>
                  <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-[#EEF4FF] text-[#0066FF]"><ArrowsLeftRight size={21} weight="bold" /></div>
                  <p className="mt-4 text-[13px] font-semibold text-[#26344E]">Choose one or more projects</p>
                  <p className="mt-1 text-[11px] text-[#8794AA]">Selected schedules will appear beside {currentProject}.</p>
                </div>
              </div>
            ) : (
              <table className="min-w-max border-separate border-spacing-0 text-center align-middle">
                <thead className="sticky top-0 z-20">
                  <tr>
                    <th className="sticky left-0 z-30 w-[150px] min-w-[150px] border-b border-r border-black/[0.07] bg-[#F8FAFD] px-4 py-3 text-left text-[10px] font-semibold uppercase tracking-[0.12em] text-[#8794AA]">Project</th>
                    <th className="sticky left-[150px] z-30 w-[64px] min-w-[64px] border-b border-r border-black/[0.07] bg-[#F8FAFD] px-2 py-3 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#8794AA]">Plan</th>
                    {milestones.map((milestone) => <th key={milestone} className="h-12 w-[118px] min-w-[118px] border-b border-r border-black/[0.06] bg-[#F8FAFD] px-2 py-3 text-[10px] font-semibold text-[#4A5A74]">{milestone}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {comparedProjects.flatMap((project) => (["POR", "CWV", "Gap"] as const).map((row, rowIndex) => (
                    <tr key={`${project}:${row}`}>
                      {rowIndex === 0 && (
                        <th rowSpan={3} className="sticky left-0 z-10 border-b border-r border-black/[0.07] bg-white px-4 py-3 text-left align-middle text-[11px] font-semibold text-[#26344E]">
                          <span className="block max-w-[126px] truncate">{project}</span>
                          {project === currentProject && <span className="mt-1 block text-[8px] font-semibold uppercase tracking-[0.1em] text-[#0066FF]">Current</span>}
                        </th>
                      )}
                      <th className="sticky left-[150px] z-10 h-12 border-b border-r border-black/[0.07] bg-[#FBFCFE] px-2 py-2 text-[10px] font-semibold text-[#53617A]">{row}</th>
                      {milestones.map((milestone) => {
                        const por = records[project]?.[milestone] ?? "";
                        const cwv = records[project]?.[`${milestone} CWV`] ?? "";
                        const gap = scheduleGap(por, cwv);
                        const value = row === "POR" ? por : row === "CWV" ? cwv : gap;
                        return (
                          <td key={`${project}:${row}:${milestone}`} className="h-12 border-b border-r border-black/[0.06] bg-white px-2 py-2 text-[10px] tabular-nums text-[#40506B]">
                            {row === "Gap" && typeof value === "number" ? <span className={`font-semibold ${value < 0 ? "text-[#D93F3F]" : "text-[#208B59]"}`}>{value}</span> : value}
                          </td>
                        );
                      })}
                    </tr>
                  )))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </motion.section>
    </motion.div>,
    document.body,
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
  const [projectDockQuery, setProjectDockQuery] = useState("");
  const [projectQuery, setProjectQuery] = useState("");
  const [projectPickerOpen, setProjectPickerOpen] = useState(false);
  const [overviewEditing, setOverviewEditing] = useState(false);
  const [pageEditing, setPageEditing] = useState(false);
  const [pendingEdits, setPendingEdits] = useState<Record<string, PendingEdit>>({});
  const [savingPage, setSavingPage] = useState(false);
  const [newHeatmapItem, setNewHeatmapItem] = useState("");
  const [scheduleMenu, setScheduleMenu] = useState<{ x: number; y: number } | null>(null);
  const [compareOpen, setCompareOpen] = useState(false);
  const [compareQuery, setCompareQuery] = useState("");
  const [compareProjects, setCompareProjects] = useState<string[]>([]);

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

  const domain = workspace === "schedules" || workspace === "heatmaps" || workspace === "briefs"
    ? DOMAIN_CONFIG[workspace]
    : null;
  const canEdit = payload?.canEdit ?? false;
  const domainEditAllowed = domain
    ? payload?.canEditScopes?.[domain.label === "HW" ? "hw" : domain.label === "SW" ? "sw" : "camera"] ?? canEdit
    : false;
  const roadmapProjects = useMemo(() => payload?.roadmapProjects ?? [], [payload?.roadmapProjects]);
  const swRegions = useMemo(
    () => parseSwRegions(payload?.tables["SW Schedule"][selectedProject]?.["Regions Config"] ?? ""),
    [payload, selectedProject],
  );
  const swHeatmapConfig = useMemo(
    () => parseSwHeatmapConfig(payload?.tables["SW Heatmap"][selectedProject]?.["Options Config"] ?? ""),
    [payload, selectedProject],
  );
  const showSwRegionColumn = domain?.schedule === "SW Schedule" && swRegions.length > 0;
  const displayedScheduleRegions: Array<(typeof SW_REGIONS)[number] | undefined> = showSwRegionColumn
    ? swRegions
    : [undefined];

  const phaseGroups = useMemo(() => {
    const groups = Object.fromEntries(PROJECT_PHASES.map((phase) => [phase, [] as string[]])) as Record<
      (typeof PROJECT_PHASES)[number],
      string[]
    >;
    for (const project of roadmapProjects) {
      const schedule = payload?.tables["HW Schedule"][project];
      const raw = schedule?.Phase ?? "";
      const phase = raw === "Ship" ? "OK2Ship" : raw;
      if ((PROJECT_PHASES as readonly string[]).includes(phase)) {
        groups[phase as (typeof PROJECT_PHASES)[number]].push(project);
      }
    }
    return groups;
  }, [payload, roadmapProjects]);

  const dockProjects = useMemo(
    () => roadmapProjects.filter((project) => fuzzyProjectMatch(project, projectDockQuery)),
    [projectDockQuery, roadmapProjects],
  );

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
    () => {
      const query = projectQuery.trim();
      if (!query) return [];
      return roadmapProjects.filter((project) => fuzzyProjectMatch(project, query));
    },
    [projectQuery, roadmapProjects],
  );

  const comparisonCandidateProjects = useMemo(
    () => roadmapProjects.filter((project) => project !== selectedProject),
    [roadmapProjects, selectedProject],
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

  function stageCell(sheet: ScheduleSheetName, project: string, field: string, value: string) {
    if (!pageEditing || !domainEditAllowed) return;
    setLocalCell(sheet, project, field, value);
    const key = `${sheet}:${project}:${field}`;
    setPendingEdits((current) => ({ ...current, [key]: { sheet, project, field, value } }));
  }

  async function savePageChanges() {
    const edits = Object.values(pendingEdits);
    if (!domainEditAllowed) return;
    if (edits.length === 0) {
      setPageEditing(false);
      return;
    }
    setSavingPage(true);
    setMessage(null);
    try {
      for (const edit of edits) {
        const response = await fetch("/api/schedule-dashboard", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(edit),
        });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error ?? "Save failed");
      }
      setPendingEdits({});
      setPageEditing(false);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Save failed");
    } finally {
      setSavingPage(false);
    }
  }

  function resetPageEditor() {
    setPageEditing(false);
    setPendingEdits({});
    setNewHeatmapItem("");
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
    if (overviewEditing) event.preventDefault();
  }

  function dropProjectIntoPhase(event: DragEvent<HTMLElement>, phase: (typeof PROJECT_PHASES)[number]) {
    event.preventDefault();
    if (!overviewEditing) return;
    const project = event.dataTransfer.getData(PROJECT_DRAG_TYPE)
      || event.dataTransfer.getData("text/plain")
      || draggedProject;
    if (project) saveCell("HW Schedule", project, "Phase", phase);
    setDraggedProject(null);
  }

  function openProject(project: string) {
    setOverviewEditing(false);
    resetPageEditor();
    setSelectedProject(project);
    setProjectQuery("");
    setProjectPickerOpen(false);
    setWorkspace("schedules");
    setProjectDockOpen(false);
    setProjectDockQuery("");
    setScheduleMenu(null);
    setCompareOpen(false);
    setCompareProjects([]);
    setCompareQuery("");
  }

  function openScheduleMenu(event: React.MouseEvent<HTMLElement>) {
    event.preventDefault();
    const margin = 58;
    setScheduleMenu({
      x: Math.min(window.innerWidth - margin, Math.max(margin, event.clientX)),
      y: Math.min(window.innerHeight - margin, Math.max(margin, event.clientY)),
    });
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
    <div className="flex h-[calc(100vh-72px)] flex-col overflow-hidden bg-[#fafafa] px-5 pb-4 pt-4 text-[#0B1220] sm:px-8 lg:px-10">
      <motion.section
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="flex min-h-0 w-full flex-1 flex-col overflow-hidden rounded-2xl bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03),0_16px_48px_-20px_rgba(15,23,42,0.10)]"
      >
        <div className="relative z-20 flex gap-1 overflow-visible border-b border-black/[0.06] px-4 pt-3 sm:px-6 lg:px-8">
          {workspaceItems.map((item) => (
            <button
              key={item.key}
              type="button"
              disabled={pageEditing}
              onClick={() => {
                setOverviewEditing(false);
                resetPageEditor();
                setWorkspace(item.key);
                setSelectedProject("");
                setProjectQuery("");
                setProjectPickerOpen(false);
              }}
              className={`relative min-w-[165px] px-4 pb-4 pt-2 text-left outline-none transition-colors disabled:cursor-default disabled:opacity-55 ${workspace === item.key ? "text-[#0B1220]" : "text-[#8794AA] hover:text-[#3D4A63]"}`}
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
            disabled={pageEditing}
            onClick={() => {
              setOverviewEditing(false);
              resetPageEditor();
              setWorkspace(workspace === "overview" ? "schedules" : workspace);
            }}
            className={`relative min-w-[165px] px-4 pb-4 pt-2 text-left outline-none transition-colors disabled:cursor-default disabled:opacity-55 ${workspace !== "overview" ? "text-[#0B1220]" : "text-[#8794AA] hover:text-[#3D4A63]"}`}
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
                    draggable={overviewEditing}
                    title={overviewEditing ? `Drag ${item.label} onto a project` : item.label}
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
                      overviewEditing ? "cursor-grab active:cursor-grabbing" : "cursor-default"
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
                disabled={pageEditing}
                value={projectQuery}
                onFocus={() => setProjectPickerOpen(Boolean(projectQuery.trim()))}
                onChange={(event) => {
                  const nextQuery = event.target.value;
                  setProjectQuery(nextQuery);
                  setProjectPickerOpen(Boolean(nextQuery.trim()));
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && filteredProjects[0]) openProject(filteredProjects[0]);
                  if (event.key === "Escape") setProjectPickerOpen(false);
                }}
                placeholder={selectedProject ? `Search project · ${selectedProject}` : "Search project"}
                autoComplete="off"
                className="h-10 w-full rounded-xl border border-black/[0.09] bg-[#FBFCFE] px-3.5 text-[12px] text-[#26344E] shadow-[0_8px_22px_-20px_rgba(15,23,42,0.4)] outline-none transition-colors placeholder:text-[#9AA6B8] focus:border-[#0066FF]/40 focus:bg-white disabled:cursor-not-allowed disabled:opacity-55"
              />
              <AnimatePresence>
                {projectPickerOpen && Boolean(projectQuery.trim()) && (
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
      <main className="min-h-0 flex-1 overflow-y-auto px-6 py-8 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:px-8">
        {workspace !== "overview" && selectedProject && (
          <div className="mb-7 flex max-w-full overflow-x-auto rounded-xl border border-black/[0.07] bg-[#F2F5FA] p-1">
            {projectWorkspaceItems.map((item) => (
              <button
                key={item.key}
                type="button"
                disabled={pageEditing && item.key !== workspace}
                onClick={() => setWorkspace(item.key)}
                className={`relative shrink-0 rounded-lg px-4 py-2 text-[12px] font-medium transition-colors disabled:cursor-default disabled:opacity-50 ${workspace === item.key ? "text-[#0B1220]" : "text-[#718096] hover:text-[#33415C]"}`}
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
                              canEdit={overviewEditing}
                              showComplete={phase === "OK2Ship" && overviewEditing}
                              onStart={setDraggedProject}
                              onOpen={openProject}
                              onStatusDrop={(targetProject, status) => {
                                saveCell("HW Schedule", targetProject, "Status", status);
                                setDraggedStatus(null);
                              }}
                              onComplete={(targetProject) => saveCell("HW Schedule", targetProject, "Phase", "")}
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
              <div onContextMenuCapture={openScheduleMenu} className="overflow-hidden rounded-2xl border border-black/[0.07] bg-white shadow-[0_18px_50px_-38px_rgba(11,18,32,0.55)]">
                <div className="flex items-center justify-between border-b border-black/[0.06] px-5 py-4">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#0066FF]">Schedule</p>
                  <div className="flex items-center gap-2">
                    <label className="text-[10px] font-semibold uppercase tracking-[0.13em] text-[#8794AA]" htmlFor={`${domain.schedule}-owner`}>Owner</label>
                    {pageEditing ? (
                      <input
                        id={`${domain.schedule}-owner`}
                        type="text"
                        value={payload?.tables[domain.schedule][selectedProject]?.Owner ?? ""}
                        onChange={(event) => stageCell(domain.schedule, selectedProject, "Owner", event.currentTarget.value)}
                        placeholder="Enter owner"
                        className="h-8 w-40 rounded-lg border border-black/[0.08] bg-[#FBFCFE] px-2.5 text-[11px] text-[#26344E] outline-none focus:border-[#0066FF]/45 focus:bg-white"
                      />
                    ) : (
                      <span className="min-w-24 text-[11px] font-medium text-[#354158]">{payload?.tables[domain.schedule][selectedProject]?.Owner || "Not assigned"}</span>
                    )}
                  </div>
                </div>
                {domain.schedule === "SW Schedule" && pageEditing && (
                  <div className="flex items-center gap-2 border-b border-black/[0.06] bg-[#FBFCFE] px-5 py-2.5">
                    <span className="mr-1 text-[10px] font-semibold uppercase tracking-[0.13em] text-[#8794AA]">Optional regions</span>
                    {SW_REGIONS.map((region) => {
                      const selected = swRegions.includes(region);
                      return (
                        <button
                          key={region}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => {
                            const next = selected ? swRegions.filter((item) => item !== region) : [...swRegions, region];
                            stageCell("SW Schedule", selectedProject, "Regions Config", JSON.stringify(next));
                          }}
                          className={`h-7 rounded-full border px-3 text-[10px] font-semibold transition-colors ${selected ? "border-[#0066FF]/25 bg-[#EAF3FF] text-[#0066FF]" : "border-black/[0.07] bg-white text-[#718096]"}`}
                        >
                          {region}
                        </button>
                      );
                    })}
                  </div>
                )}
                <div className="overflow-x-auto">
                  <table className="min-w-max border-separate border-spacing-0 text-center align-middle">
                    <thead>
                      <tr>
                        {showSwRegionColumn && (
                          <th className="sticky left-0 z-20 w-[78px] min-w-[78px] border-b border-r border-black/[0.07] bg-white px-3 py-3 text-center text-[10px] font-semibold uppercase tracking-[0.12em] text-[#8794AA]">Region</th>
                        )}
                        <th className={`sticky z-10 w-[78px] min-w-[78px] border-b border-r border-black/[0.07] bg-white px-3 py-3 text-center text-[10px] font-semibold uppercase tracking-[0.12em] text-[#8794AA] ${showSwRegionColumn ? "left-[78px]" : "left-0"}`}>Plan</th>
                        {DOMAIN_MILESTONES[workspace as DomainWorkspace].map((milestone) => (
                          <th key={milestone} className="h-12 w-[142px] min-w-[142px] border-b border-r border-black/[0.06] bg-white px-3 py-3 text-center align-middle text-[11px] font-semibold text-[#4A5A74] last:border-r-0">{milestone}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {displayedScheduleRegions.flatMap((region) =>
                        (["POR", "CWV", "Gap"] as const).map((row, rowIndex) => (
                        <tr key={`${region ?? domain.label}:${row}`}>
                          {showSwRegionColumn && region && rowIndex === 0 && (
                            <th rowSpan={3} className="sticky left-0 z-20 border-b border-r border-black/[0.07] bg-[#F5F8FC] px-2 py-3 text-center align-middle text-[11px] font-semibold text-[#26344E]">
                              {payload?.tables[domain.schedule][selectedProject]?.[`Region ${region} Label`] || region}
                            </th>
                          )}
                          <th className={`sticky z-10 h-14 border-b border-r border-black/[0.07] bg-[#FBFCFE] px-3 py-3 text-center align-middle text-[11px] font-semibold text-[#354158] ${showSwRegionColumn ? "left-[78px]" : "left-0"}`}>{row}</th>
                          {DOMAIN_MILESTONES[workspace as DomainWorkspace].map((milestone) => {
                            const porField = scheduleField(milestone, "POR", region);
                            const cwvField = scheduleField(milestone, "CWV", region);
                            const porValue = payload?.tables[domain.schedule][selectedProject]?.[porField] ?? "";
                            const cwvValue = payload?.tables[domain.schedule][selectedProject]?.[cwvField] ?? "";
                            const gap = scheduleGap(porValue, cwvValue);
                            const field = row === "POR" ? porField : cwvField;
                            const value = row === "POR" ? porValue : cwvValue;
                            const key = `${domain.schedule}:${selectedProject}:${field}`;
                            return (
                              <td key={`${region ?? domain.label}:${row}:${milestone}`} className="h-14 border-b border-r border-black/[0.06] bg-white px-2 py-2 text-center align-middle last:border-r-0">
                                {row === "Gap" ? (
                                  gap == null ? null : (
                                    <span className={`inline-flex min-w-10 justify-center rounded-md px-2 py-1 text-[11px] font-semibold tabular-nums ${gap < 0 ? "bg-[#FFE9E7] text-[#D93F3F]" : "bg-[#EAF8F0] text-[#208B59]"}`}>
                                      {gap}
                                    </span>
                                  )
                                ) : (
                                  <div className="flex flex-col items-center justify-center">
                                    <ScheduleDateInput
                                      key={`${field}:${pageEditing}`}
                                      value={value}
                                      disabled={!pageEditing}
                                      onChange={(nextValue) => stageCell(domain.schedule, selectedProject, field, nextValue)}
                                    />
                                    {savingKey === key && <span className="mt-1 block text-[8px] font-medium uppercase tracking-[0.1em] text-[#7B8BA4]">Saving</span>}
                                  </div>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      ))) }
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(320px,1fr)_minmax(0,2fr)]">
                <section className="min-w-0 rounded-2xl border border-black/[0.07] bg-white p-4 shadow-[0_18px_50px_-38px_rgba(11,18,32,0.55)]">
                  <div className="flex flex-nowrap items-center gap-2 overflow-x-auto border-b border-black/[0.06] pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    <p className="mr-auto text-[11px] font-semibold uppercase tracking-[0.16em] text-[#0066FF]">Heatmap</p>
                    {(Object.keys(RISK_STYLE) as RiskLevel[]).map((risk) => (
                      <button
                        key={risk}
                        type="button"
                        draggable={pageEditing}
                        onDragStart={() => setDraggedRisk(risk)}
                        onDragEnd={() => setDraggedRisk(null)}
                        className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1.5 text-[10px] font-semibold transition-transform ${pageEditing ? "cursor-grab active:cursor-grabbing" : "cursor-default"} ${draggedRisk === risk ? "scale-[1.03] border-[#0066FF]/35" : "border-black/[0.07]"}`}
                        style={{ backgroundColor: RISK_STYLE[risk].tint, color: RISK_STYLE[risk].color }}
                      >
                        <span className="h-2 w-2 rounded-sm" style={{ backgroundColor: RISK_STYLE[risk].color }} />
                        {RISK_STYLE[risk].label}
                      </button>
                    ))}
                  </div>
                  {domain.heatmap === "SW Heatmap" && pageEditing && (
                    <div className="mt-3 flex items-center gap-2 rounded-xl border border-black/[0.06] bg-[#F7F9FC] p-2">
                      <input
                        type="text"
                        value={newHeatmapItem}
                        onChange={(event) => setNewHeatmapItem(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key !== "Enter") return;
                          event.preventDefault();
                          const label = newHeatmapItem.trim();
                          if (!label) return;
                          const custom = [...swHeatmapConfig.custom, { id: `custom-${Date.now()}`, label, risk: "low" as const }];
                          stageCell("SW Heatmap", selectedProject, "Options Config", JSON.stringify({ ...swHeatmapConfig, custom }));
                          setNewHeatmapItem("");
                        }}
                        placeholder="New heatmap option"
                        className="h-8 min-w-0 flex-1 rounded-lg border border-black/[0.08] bg-white px-2.5 text-[10px] text-[#26344E] outline-none focus:border-[#0066FF]/40"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const label = newHeatmapItem.trim();
                          if (!label) return;
                          const custom = [...swHeatmapConfig.custom, { id: `custom-${Date.now()}`, label, risk: "low" as const }];
                          stageCell("SW Heatmap", selectedProject, "Options Config", JSON.stringify({ ...swHeatmapConfig, custom }));
                          setNewHeatmapItem("");
                        }}
                        className="flex h-8 items-center gap-1 rounded-lg bg-[#0B1220] px-2.5 text-[10px] font-semibold text-white active:scale-[0.97]"
                      >
                        <Plus size={12} weight="bold" aria-hidden="true" /> Add
                      </button>
                    </div>
                  )}
                  {domain.heatmap === "Camera Heatmap" ? (
                    <div className="mt-4 grid grid-cols-4 gap-2">
                      {Object.entries(CAMERA_HEATMAP_GROUPS).map(([group, fields]) => (
                        <div key={group} className="min-w-0 space-y-2">
                          <p className="px-1 text-center text-[10px] font-semibold uppercase tracking-[0.14em] text-[#53627A]">{group}</p>
                          {fields.map((display) => {
                            const field = `${group} · ${display}`;
                            const risk = (payload?.tables[domain.heatmap][selectedProject]?.[field] || "low") as RiskLevel;
                            return (
                              <HeatmapCell
                                key={field}
                                field={field}
                                display={display}
                                risk={risk}
                                canEdit={pageEditing}
                                onRiskDrop={(droppedField) => {
                                  if (draggedRisk) stageCell(domain.heatmap, selectedProject, droppedField, draggedRisk);
                                  setDraggedRisk(null);
                                }}
                              />
                            );
                          })}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="mt-4 grid grid-cols-4 gap-2">
                      {(SCHEDULE_TABLES[domain.heatmap] as readonly string[])
                        .filter((field) => field !== "Project"
                          && !field.endsWith(" Label")
                          && field !== "Options Config"
                          && (domain.heatmap !== "SW Heatmap" || !swHeatmapConfig.hidden.includes(field)))
                        .map((field) => {
                          const risk = (payload?.tables[domain.heatmap][selectedProject]?.[field] || "low") as RiskLevel;
                          const display = domain.heatmap === "SW Heatmap"
                            ? payload?.tables[domain.heatmap][selectedProject]?.[`${field} Label`] || field
                            : field;
                          return (
                            <HeatmapCell
                              key={field}
                              field={field}
                              display={display}
                              risk={risk}
                              canEdit={pageEditing}
                              canRename={domain.heatmap === "SW Heatmap" && pageEditing}
                              onRiskDrop={(droppedField) => {
                                if (draggedRisk) stageCell(domain.heatmap, selectedProject, droppedField, draggedRisk);
                                setDraggedRisk(null);
                              }}
                              onLabelSave={(label) => stageCell(domain.heatmap, selectedProject, `${field} Label`, label)}
                              onDelete={domain.heatmap === "SW Heatmap" && pageEditing ? () => {
                                const hidden = [...new Set([...swHeatmapConfig.hidden, field])];
                                stageCell("SW Heatmap", selectedProject, "Options Config", JSON.stringify({ ...swHeatmapConfig, hidden }));
                              } : undefined}
                            />
                          );
                        })}
                      {domain.heatmap === "SW Heatmap" && swHeatmapConfig.custom.map((item) => (
                        <HeatmapCell
                          key={item.id}
                          field={item.id}
                          display={item.label}
                          risk={item.risk}
                          canEdit={pageEditing}
                          canRename={pageEditing}
                          onRiskDrop={() => {
                            if (!draggedRisk) return;
                            const custom = swHeatmapConfig.custom.map((option) => option.id === item.id ? { ...option, risk: draggedRisk } : option);
                            stageCell("SW Heatmap", selectedProject, "Options Config", JSON.stringify({ ...swHeatmapConfig, custom }));
                            setDraggedRisk(null);
                          }}
                          onLabelSave={(label) => {
                            const custom = swHeatmapConfig.custom.map((option) => option.id === item.id ? { ...option, label } : option);
                            stageCell("SW Heatmap", selectedProject, "Options Config", JSON.stringify({ ...swHeatmapConfig, custom }));
                          }}
                          onDelete={pageEditing ? () => {
                            const custom = swHeatmapConfig.custom.filter((option) => option.id !== item.id);
                            stageCell("SW Heatmap", selectedProject, "Options Config", JSON.stringify({ ...swHeatmapConfig, custom }));
                          } : undefined}
                        />
                      ))}
                    </div>
                  )}
                </section>

                <section className="min-w-0 rounded-2xl border border-black/[0.07] bg-[#FBFCFE] p-4">
                  <div className="mb-4 border-b border-black/[0.06] pb-3">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#0066FF]">Executive summaries &amp; issues</p>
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
                        canEdit={pageEditing}
                        onSave={stageCell}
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

      {((workspace === "overview" && canEdit) || (domain && selectedProject && domainEditAllowed)) && (
        <div className="fixed bottom-6 right-6 z-40 flex items-end gap-2">
          {workspace === "overview" && overviewEditing && (
            <div className="relative">
              <AnimatePresence>
                {projectDockOpen && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.88, y: 18, filter: "blur(8px)" }}
                    animate={{ opacity: 1, scale: 1, y: 0, filter: "blur(0px)" }}
                    exit={{ opacity: 0, scale: 0.9, y: 14, filter: "blur(6px)" }}
                    transition={{ type: "spring", stiffness: 360, damping: 30 }}
                    style={{ transformOrigin: "bottom right" }}
                    className="absolute bottom-[60px] right-0 w-[300px] overflow-hidden rounded-[24px] border border-white/70 bg-white/80 p-3 shadow-[0_24px_70px_-22px_rgba(11,18,32,0.45)] backdrop-blur-2xl"
                  >
                    <div className="flex items-center justify-between px-2 pb-2 pt-1">
                      <div>
                        <p className="text-[12px] font-semibold text-[#172033]">All projects</p>
                        <p className="mt-0.5 text-[10px] text-[#7A879C]">Drag into Project Stage</p>
                      </div>
                      <span className="rounded-full bg-[#EEF4FF] px-2 py-1 text-[10px] font-semibold text-[#0066FF]">
                        {roadmapProjects.length}
                      </span>
                    </div>
                    <label className="relative mb-2 block px-1">
                      <MagnifyingGlass
                        size={15}
                        weight="bold"
                        aria-hidden="true"
                        className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#8794AA]"
                      />
                      <input
                        type="search"
                        value={projectDockQuery}
                        onChange={(event) => setProjectDockQuery(event.target.value)}
                        placeholder="Search projects"
                        aria-label="Search all projects"
                        className="h-10 w-full rounded-xl border border-black/[0.07] bg-white/75 pl-9 pr-3 text-[12px] text-[#172033] outline-none transition focus:border-[#80AEFF] focus:bg-white focus:ring-4 focus:ring-[#0066FF]/10"
                      />
                    </label>
                    <div className="max-h-[min(52vh,430px)] space-y-2 overflow-y-auto p-1">
                      {dockProjects.length === 0 ? (
                        <div className="rounded-2xl bg-black/[0.035] px-4 py-5 text-center text-[11px] leading-5 text-[#7A879C]">
                          {roadmapProjects.length === 0 ? "No Roadmap projects found." : "No matching projects."}
                        </div>
                      ) : (
                        dockProjects.map((project, index) => (
                          <motion.div
                            key={project}
                            initial={{ opacity: 0, y: 10, scale: 0.96 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            transition={{ type: "spring", stiffness: 420, damping: 32, delay: Math.min(index * 0.025, 0.2) }}
                          >
                            <ProjectPill project={project} canEdit onStart={setDraggedProject} onOpen={openProject} />
                          </motion.div>
                        ))
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
              <motion.button
                type="button"
                aria-label={projectDockOpen ? "Close all projects" : "Open all projects"}
                aria-expanded={projectDockOpen}
                onClick={() => {
                  if (projectDockOpen) setProjectDockQuery("");
                  setProjectDockOpen((open) => !open);
                }}
                whileTap={{ scale: 0.92 }}
                className="relative grid h-12 w-12 place-items-center rounded-full border border-white/80 bg-[#111827]/95 text-white shadow-[0_14px_34px_-12px_rgba(11,18,32,0.55)] backdrop-blur-xl"
              >
                {!projectDockOpen && roadmapProjects.length > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 min-w-5 rounded-full border-2 border-[#F7F9FC] bg-[#0066FF] px-1 text-center text-[9px] font-semibold leading-4 text-white">
                    {roadmapProjects.length}
                  </span>
                )}
                <motion.span
                  animate={{ rotate: projectDockOpen ? 45 : 0 }}
                  transition={{ type: "spring", stiffness: 420, damping: 28 }}
                  className="block text-[27px] font-light leading-none"
                >
                  +
                </motion.span>
              </motion.button>
            </div>
          )}
          {domain && selectedProject && pageEditing && Object.keys(pendingEdits).length > 0 && (
            <span className="flex h-9 items-center rounded-full bg-[#FFF3D8] px-3 text-[11px] font-semibold text-[#9A6418] shadow-[0_10px_26px_-12px_rgba(154,100,24,0.4)]">
              {Object.keys(pendingEdits).length} unsaved
            </span>
          )}
          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            disabled={savingPage}
            onClick={() => {
              if (workspace === "overview") {
                setOverviewEditing((current) => !current);
                setProjectDockOpen(false);
                setProjectDockQuery("");
                return;
              }
              if (pageEditing) void savePageChanges();
              else setPageEditing(true);
            }}
            className={`flex h-12 items-center gap-2 rounded-full px-6 text-[13px] font-semibold text-white shadow-[0_14px_34px_-12px_rgba(11,18,32,0.45)] transition-colors disabled:opacity-60 ${overviewEditing || pageEditing ? "bg-[#0B1220]" : "bg-[#2563EB] hover:bg-[#1D4ED8]"}`}
          >
            {overviewEditing || pageEditing ? <Check size={15} weight="bold" aria-hidden="true" /> : <PencilSimple size={15} weight="bold" aria-hidden="true" />}
            {savingPage ? "Saving…" : workspace === "overview" ? (overviewEditing ? "Done" : "Edit") : (pageEditing ? "Save" : "Edit")}
          </motion.button>
        </div>
      )}

      {scheduleMenu && createPortal(
        <AnimatePresence>
          <motion.button
            key="schedule-menu-dismiss"
            type="button"
            aria-label="Close schedule menu"
            className="fixed inset-0 z-[79] cursor-default bg-transparent"
            onClick={() => setScheduleMenu(null)}
            onContextMenu={(event) => { event.preventDefault(); setScheduleMenu(null); }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          />
          <motion.button
            key="schedule-compare-action"
            type="button"
            aria-label="Compare schedules"
            style={{ left: scheduleMenu.x, top: scheduleMenu.y }}
            onClick={() => {
              setScheduleMenu(null);
              setCompareQuery("");
              setCompareProjects([]);
              setCompareOpen(true);
            }}
            initial={{ opacity: 0, scale: 0.2, rotate: -16, filter: "blur(8px)" }}
            animate={{ opacity: 1, scale: 1, rotate: 0, filter: "blur(0px)" }}
            exit={{ opacity: 0, scale: 0.35, rotate: 10, filter: "blur(6px)" }}
            transition={{ type: "spring", stiffness: 430, damping: 28 }}
            className="fixed z-[80] flex h-[86px] w-[86px] -translate-x-1/2 -translate-y-1/2 cursor-pointer flex-col items-center justify-center gap-1 rounded-full border border-white/80 bg-white/82 text-[#172033] shadow-[0_20px_55px_-18px_rgba(11,18,32,0.48)] backdrop-blur-2xl active:scale-[0.94]"
          >
            <span className="grid h-8 w-8 place-items-center rounded-full bg-[#EAF3FF] text-[#0066FF]"><ArrowsLeftRight size={17} weight="bold" aria-hidden="true" /></span>
            <span className="text-[10px] font-semibold">Compare</span>
          </motion.button>
        </AnimatePresence>,
        document.body,
      )}

      <AnimatePresence>
        {compareOpen && domain && selectedProject && (
          <ScheduleCompareDialog
            key={`${domain.schedule}:${selectedProject}`}
            currentProject={selectedProject}
            selectedProjects={compareProjects}
            candidateProjects={comparisonCandidateProjects}
            query={compareQuery}
            sheet={domain.schedule}
            milestones={DOMAIN_MILESTONES[workspace as DomainWorkspace]}
            records={payload?.tables[domain.schedule] ?? {}}
            projectMeta={payload?.projectMeta ?? {}}
            onQueryChange={setCompareQuery}
            onToggleProject={(project) => setCompareProjects((current) => current.includes(project) ? current.filter((item) => item !== project) : [...current, project])}
            onSetProjects={setCompareProjects}
            onClose={() => { setCompareOpen(false); setCompareQuery(""); }}
          />
        )}
      </AnimatePresence>

    </div>
  );
}
