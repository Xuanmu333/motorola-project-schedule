"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowsInSimple,
  ArrowsLeftRight,
  ArrowsOutSimple,
  ChartBar,
  Check,
  MagnifyingGlass,
  X,
} from "@phosphor-icons/react";
import { ONEPAGE_FIELDS } from "@/lib/constants";
import type { ProjectMeta } from "@/lib/sheets";

export type RoadmapPlacement = {
  project: string;
  price: string;
  month: string;
  meta: ProjectMeta;
};

export type RoadmapContextMenuState = {
  project: string;
  x: number;
  y: number;
};

const ALL = "__all__";
const UNCATEGORIZED = "__uncategorized__";
const SPEC_FIELDS = ONEPAGE_FIELDS.filter(
  (field) => !["Design Team", "Product Family", "SKU"].includes(field),
);

function projectMatches(project: string, query: string) {
  const needle = query.trim().toLowerCase().replace(/[\s_-]+/g, "");
  return !needle || project.toLowerCase().replace(/[\s_-]+/g, "").includes(needle);
}

function DialogShell({
  eyebrow,
  title,
  maximized,
  onToggleMaximized,
  onClose,
  children,
}: {
  eyebrow: string;
  title: string;
  maximized: boolean;
  onToggleMaximized: () => void;
  onClose: () => void;
  children: React.ReactNode;
}) {
  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);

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
        initial={{ opacity: 0, y: 24, scale: 0.965, filter: "blur(10px)" }}
        animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
        exit={{ opacity: 0, y: 18, scale: 0.975, filter: "blur(7px)" }}
        transition={{ type: "spring", stiffness: 390, damping: 34 }}
        className={`flex w-full flex-col overflow-hidden border border-white/75 bg-white/92 shadow-[0_40px_110px_-38px_rgba(11,18,32,0.55)] backdrop-blur-2xl ${maximized ? "h-[calc(100vh-24px)] max-w-none rounded-[22px]" : "h-[min(84vh,800px)] max-w-[1420px] rounded-[28px]"}`}
      >
        <header className="flex shrink-0 items-center justify-between border-b border-black/[0.06] px-6 py-4">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#0066FF]">{eyebrow}</p>
            <h2 className="mt-1 text-[21px] font-semibold tracking-[-0.025em] text-[#0B1220]">{title}</h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label={maximized ? "Restore window" : "Maximize window"}
              onClick={onToggleMaximized}
              className="grid h-9 w-9 cursor-pointer place-items-center rounded-full bg-[#EEF2F7] text-[#53617A] transition-[background-color,transform] hover:bg-[#E3E9F1] active:scale-[0.9]"
            >
              {maximized ? <ArrowsInSimple size={17} weight="bold" /> : <ArrowsOutSimple size={17} weight="bold" />}
            </button>
            <button
              type="button"
              aria-label="Close"
              onClick={onClose}
              className="grid h-9 w-9 cursor-pointer place-items-center rounded-full bg-[#EEF2F7] text-[#53617A] transition-[background-color,transform] hover:bg-[#E3E9F1] active:scale-[0.9]"
            >
              <X size={17} weight="bold" />
            </button>
          </div>
        </header>
        {children}
      </motion.section>
    </motion.div>,
    document.body,
  );
}

export function RoadmapRadialMenu({
  menu,
  onClose,
  onCompare,
  onExplore,
}: {
  menu: RoadmapContextMenuState;
  onClose: () => void;
  onCompare: () => void;
  onExplore: () => void;
}) {
  return createPortal(
    <AnimatePresence>
      <motion.button
        type="button"
        aria-label="Close project actions"
        className="fixed inset-0 z-[79] cursor-default bg-transparent"
        onClick={onClose}
        onContextMenu={(event) => {
          event.preventDefault();
          onClose();
        }}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
      />
      <motion.div
        role="menu"
        aria-label={`${menu.project} actions`}
        style={{ left: menu.x, top: menu.y, transformOrigin: "50% 50%" }}
        className="fixed z-[80] grid h-[122px] w-[122px] -translate-x-1/2 -translate-y-1/2 grid-cols-2 overflow-hidden rounded-full border border-white/80 bg-white/82 text-[#172033] shadow-[0_24px_64px_-18px_rgba(11,18,32,0.5)] backdrop-blur-2xl"
        initial={{ opacity: 0, scale: 0.2, rotate: -14, filter: "blur(8px)" }}
        animate={{ opacity: 1, scale: 1, rotate: 0, filter: "blur(0px)" }}
        exit={{ opacity: 0, scale: 0.35, rotate: 10, filter: "blur(6px)" }}
        transition={{ type: "spring", stiffness: 430, damping: 28 }}
      >
        <button
          type="button"
          role="menuitem"
          onClick={onCompare}
          className="flex cursor-pointer flex-col items-center justify-center gap-1 border-r border-black/[0.07] pl-1 transition-colors hover:bg-[#EEF5FF] active:bg-[#E2EEFF]"
        >
          <ArrowsLeftRight size={19} weight="bold" className="text-[#0066FF]" />
          <span className="text-[9.5px] font-semibold">Compare</span>
        </button>
        <button
          type="button"
          role="menuitem"
          onClick={onExplore}
          className="flex cursor-pointer flex-col items-center justify-center gap-1 pr-1 transition-colors hover:bg-[#F0F8F5] active:bg-[#E4F3EC]"
        >
          <ChartBar size={19} weight="bold" className="text-[#169B62]" />
          <span className="text-[9.5px] font-semibold">Explore</span>
        </button>
      </motion.div>
    </AnimatePresence>,
    document.body,
  );
}

export function RoadmapCompareDialog({
  currentProject,
  placements,
  onClose,
}: {
  currentProject: string;
  placements: RoadmapPlacement[];
  onClose: () => void;
}) {
  const [maximized, setMaximized] = useState(false);
  const [query, setQuery] = useState("");
  const [designTeam, setDesignTeam] = useState(ALL);
  const [productFamily, setProductFamily] = useState(ALL);
  const [launchYear, setLaunchYear] = useState(ALL);
  const [selected, setSelected] = useState<string[]>([]);
  const [details, setDetails] = useState<Record<string, Record<string, string>>>({});
  const compared = [currentProject, ...selected];
  const loading = compared.some((project) => !details[project]);
  const projectMeta = useMemo(() => {
    const map = new Map<string, { designTeam: string; productFamily: string; launchYear: string }>();
    for (const placement of placements) {
      if (map.has(placement.project)) continue;
      map.set(placement.project, {
        designTeam: placement.meta.designTeam || "",
        productFamily: placement.meta.productFamily || "",
        launchYear: placement.month.split("-")[0] || "",
      });
    }
    return map;
  }, [placements]);
  const projects = useMemo(() => [...projectMeta.keys()].sort(), [projectMeta]);
  const filterOptions = useMemo(() => {
    const designs = new Set<string>();
    const families = new Set<string>();
    const years = new Set<string>();
    let missingDesign = false;
    let missingFamily = false;
    let missingYear = false;
    for (const project of projects) {
      const meta = projectMeta.get(project);
      if (meta?.designTeam) designs.add(meta.designTeam); else missingDesign = true;
      if (meta?.productFamily) families.add(meta.productFamily); else missingFamily = true;
      if (meta?.launchYear) years.add(meta.launchYear); else missingYear = true;
    }
    return {
      designs: [...designs].sort(),
      families: [...families].sort(),
      years: [...years].sort(),
      missingDesign,
      missingFamily,
      missingYear,
    };
  }, [projectMeta, projects]);
  const candidates = useMemo(() => projects.filter((project) => {
    if (project === currentProject || !projectMatches(project, query)) return false;
    const meta = projectMeta.get(project);
    if (designTeam !== ALL && (meta?.designTeam || UNCATEGORIZED) !== designTeam) return false;
    if (productFamily !== ALL && (meta?.productFamily || UNCATEGORIZED) !== productFamily) return false;
    if (launchYear !== ALL && (meta?.launchYear || UNCATEGORIZED) !== launchYear) return false;
    return true;
  }), [currentProject, designTeam, launchYear, productFamily, projectMeta, projects, query]);
  const allVisibleSelected = candidates.length > 0 && candidates.every((project) => selected.includes(project));

  function toggleVisibleProjects() {
    if (allVisibleSelected) {
      const visible = new Set(candidates);
      setSelected((current) => current.filter((project) => !visible.has(project)));
      return;
    }
    setSelected((current) => [...new Set([...current, ...candidates])]);
  }

  useEffect(() => {
    let cancelled = false;
    const requested = [currentProject, ...selected];
    Promise.all(requested.map(async (project) => {
      const response = await fetch(`/api/project-details?project=${encodeURIComponent(project)}`, { cache: "no-store" });
      if (!response.ok) throw new Error("Unable to load project specifications");
      const body = await response.json();
      return [project, body.fields ?? {}] as const;
    }))
      .then((entries) => {
        if (!cancelled) setDetails((current) => ({ ...current, ...Object.fromEntries(entries) }));
      })
      .catch(() => {
        if (!cancelled) {
          setDetails((current) => ({
            ...current,
            ...Object.fromEntries(requested.map((project) => [project, {}])),
          }));
        }
      });
    return () => { cancelled = true; };
  }, [currentProject, selected]);

  return (
    <DialogShell
      eyebrow="Roadmap specifications"
      title="Compare projects"
      maximized={maximized}
      onToggleMaximized={() => setMaximized((value) => !value)}
      onClose={onClose}
    >
      <div className="grid min-h-0 flex-1 lg:grid-cols-[280px_minmax(0,1fr)]">
        <aside className="flex min-h-0 flex-col border-b border-black/[0.06] bg-white/55 p-4 lg:border-b-0 lg:border-r">
          <label className="relative block">
            <MagnifyingGlass size={15} weight="bold" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#8794AA]" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search projects"
              className="h-10 w-full rounded-xl border border-black/[0.08] bg-white/85 pl-9 pr-3 text-[12px] text-[#26344E] outline-none focus:border-[#0066FF]/40 focus:ring-4 focus:ring-[#0066FF]/[0.08]"
            />
          </label>
          <div className="mt-2.5 grid gap-1.5">
            <select value={designTeam} onChange={(event) => setDesignTeam(event.target.value)} aria-label="Filter by Design Team" className="h-10 cursor-pointer rounded-xl border border-black/[0.07] bg-white/85 px-3 text-[11px] font-medium text-[#40506B] outline-none focus:border-[#0066FF]/35">
              <option value={ALL}>Design Team · All</option>
              {filterOptions.designs.map((value) => <option key={value} value={value}>{value}</option>)}
              {filterOptions.missingDesign && <option value={UNCATEGORIZED}>Uncategorized</option>}
            </select>
            <select value={productFamily} onChange={(event) => setProductFamily(event.target.value)} aria-label="Filter by Product Family" className="h-10 cursor-pointer rounded-xl border border-black/[0.07] bg-white/85 px-3 text-[11px] font-medium text-[#40506B] outline-none focus:border-[#0066FF]/35">
              <option value={ALL}>Product Family · All</option>
              {filterOptions.families.map((value) => <option key={value} value={value}>{value}</option>)}
              {filterOptions.missingFamily && <option value={UNCATEGORIZED}>Uncategorized</option>}
            </select>
            <select value={launchYear} onChange={(event) => setLaunchYear(event.target.value)} aria-label="Filter by Launch Year" className="h-10 cursor-pointer rounded-xl border border-black/[0.07] bg-white/85 px-3 text-[11px] font-medium text-[#40506B] outline-none focus:border-[#0066FF]/35">
              <option value={ALL}>Launch Year · All</option>
              {filterOptions.years.map((value) => <option key={value} value={value}>{value}</option>)}
              {filterOptions.missingYear && <option value={UNCATEGORIZED}>Uncategorized</option>}
            </select>
          </div>
          <div className="mt-2 flex items-center gap-2">
            <button type="button" disabled={candidates.length === 0} onClick={toggleVisibleProjects} className="min-w-0 flex-1 cursor-pointer truncate rounded-xl bg-[#EAF3FF] px-3 py-2.5 text-[10.5px] font-semibold text-[#1262C7] transition-[background-color,transform] hover:bg-[#DCEBFF] active:scale-[0.98] disabled:cursor-default disabled:opacity-45">
              {allVisibleSelected ? `Remove filtered (${candidates.length})` : `Select filtered (${candidates.length})`}
            </button>
            {selected.length > 0 && <button type="button" onClick={() => setSelected([])} className="cursor-pointer rounded-xl px-2 py-2.5 text-[10px] font-semibold text-[#748196] hover:bg-black/[0.04]">Clear</button>}
          </div>
          <div className="mt-3 rounded-xl border border-[#0066FF]/15 bg-[#EEF5FF] px-3 py-2.5">
            <p className="truncate text-[11px] font-semibold text-[#17375E]">{currentProject}</p>
            <p className="mt-0.5 text-[9px] font-medium uppercase tracking-[0.12em] text-[#2671D9]">Current project</p>
          </div>
          <div className="mt-2 min-h-0 flex-1 space-y-1 overflow-y-auto pr-1">
            {candidates.map((project) => {
              const active = selected.includes(project);
              const meta = projectMeta.get(project);
              return (
                <button
                  key={project}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelected((current) => active ? current.filter((item) => item !== project) : [...current, project])}
                  className={`flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-[11px] font-medium transition-colors ${active ? "bg-[#0B1220] text-white" : "text-[#40506B] hover:bg-black/[0.045]"}`}
                >
                  <span className={`grid h-4 w-4 shrink-0 place-items-center rounded-[5px] border ${active ? "border-white/30 bg-white text-[#0B1220]" : "border-black/[0.13] bg-white"}`}>
                    {active && <Check size={10} weight="bold" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{project}</span>
                    <span className={`mt-0.5 block truncate text-[8.5px] ${active ? "text-white/60" : "text-[#96A0B2]"}`}>{meta?.productFamily || "Uncategorized"}{meta?.launchYear ? ` · ${meta.launchYear}` : ""}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </aside>
        <div className="min-h-0 min-w-0 overflow-auto bg-white">
          {selected.length === 0 ? (
            <div className="grid h-full min-h-[280px] place-items-center px-8 text-center">
              <div>
                <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-[#EEF4FF] text-[#0066FF]"><ArrowsLeftRight size={21} weight="bold" /></div>
                <p className="mt-4 text-[13px] font-semibold text-[#26344E]">Choose one or more projects</p>
                <p className="mt-1 text-[11px] text-[#8794AA]">Specifications will be aligned field by field.</p>
              </div>
            </div>
          ) : (
            <table className="min-w-max border-separate border-spacing-0 text-left align-middle">
              <thead className="sticky top-0 z-20">
                <tr>
                  <th className="sticky left-0 z-30 w-[170px] min-w-[170px] border-b border-r border-black/[0.07] bg-[#F8FAFD] px-4 py-3 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#8794AA]">Specification</th>
                  {compared.map((project) => (
                    <th key={project} className="w-[240px] min-w-[240px] border-b border-r border-black/[0.06] bg-[#F8FAFD] px-4 py-3 text-[11px] font-semibold text-[#26344E]">
                      {project}
                      {project === currentProject && <span className="ml-2 text-[8px] uppercase tracking-[0.1em] text-[#0066FF]">Current</span>}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {SPEC_FIELDS.map((field) => (
                  <tr key={field}>
                    <th className="sticky left-0 z-10 border-b border-r border-black/[0.06] bg-[#FBFCFE] px-4 py-3 text-[10.5px] font-medium text-[#65748B]">{field}</th>
                    {compared.map((project) => (
                      <td key={`${field}:${project}`} className="max-w-[240px] border-b border-r border-black/[0.06] bg-white px-4 py-3 text-[11px] leading-5 text-[#27344B]">
                        {details[project]?.[field] || (loading ? "Loading…" : "—")}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </DialogShell>
  );
}

type TimeGrouping = "year" | "quarter" | "month";

function timeLabel(month: string, grouping: TimeGrouping) {
  const [year, monthValue] = month.split("-").map(Number);
  if (grouping === "year") return String(year);
  if (grouping === "quarter") return `${year} Q${Math.ceil(monthValue / 3)}`;
  return month;
}

export function RoadmapExploreDialog({
  placements,
  onClose,
}: {
  placements: RoadmapPlacement[];
  onClose: () => void;
}) {
  const [maximized, setMaximized] = useState(false);
  const [designTeam, setDesignTeam] = useState(ALL);
  const [productFamily, setProductFamily] = useState(ALL);
  const [grouping, setGrouping] = useState<TimeGrouping>("quarter");
  const [priceStep, setPriceStep] = useState(200);

  const options = useMemo(() => ({
    designs: [...new Set(placements.map((item) => item.meta.designTeam).filter(Boolean))].sort(),
    families: [...new Set(placements.map((item) => item.meta.productFamily).filter(Boolean))].sort(),
  }), [placements]);
  const filtered = useMemo(() => placements.filter((item) => {
    if (designTeam !== ALL && (item.meta.designTeam || "Uncategorized") !== designTeam) return false;
    if (productFamily !== ALL && (item.meta.productFamily || "Uncategorized") !== productFamily) return false;
    return Number.isFinite(Number(item.price));
  }), [designTeam, placements, productFamily]);
  const rows = useMemo(() => {
    const groups = new Map<string, { time: string; priceRange: string; projects: Set<string>; prices: number[] }>();
    for (const item of filtered) {
      const price = Number(item.price);
      const lower = Math.floor(price / priceStep) * priceStep;
      const upper = lower + priceStep - 1;
      const time = timeLabel(item.month, grouping);
      const priceRange = `${lower}–${upper}`;
      const key = `${time}|${lower}`;
      const group = groups.get(key) ?? { time, priceRange, projects: new Set<string>(), prices: [] };
      group.projects.add(item.project);
      group.prices.push(price);
      groups.set(key, group);
    }
    return [...groups.values()].sort((a, b) => a.time.localeCompare(b.time) || Number(b.priceRange.split("–")[0]) - Number(a.priceRange.split("–")[0]));
  }, [filtered, grouping, priceStep]);
  const projectCount = new Set(filtered.map((item) => item.project)).size;
  const averagePrice = filtered.length > 0 ? filtered.reduce((sum, item) => sum + Number(item.price), 0) / filtered.length : 0;

  return (
    <DialogShell
      eyebrow="Roadmap analytics"
      title="Explore portfolio"
      maximized={maximized}
      onToggleMaximized={() => setMaximized((value) => !value)}
      onClose={onClose}
    >
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="grid shrink-0 gap-3 border-b border-black/[0.06] bg-[#FBFCFE] px-5 py-4 sm:grid-cols-2 xl:grid-cols-[1fr_1fr_1fr_1fr_auto_auto]">
          <label className="text-[9px] font-semibold uppercase tracking-[0.12em] text-[#8794AA]">
            Design Team
            <select value={designTeam} onChange={(event) => setDesignTeam(event.target.value)} className="mt-1.5 h-9 w-full cursor-pointer rounded-xl border border-black/[0.08] bg-white px-3 text-[11px] normal-case tracking-normal text-[#34425A] outline-none focus:border-[#0066FF]/35">
              <option value={ALL}>All</option>
              {options.designs.map((value) => <option key={value} value={value}>{value}</option>)}
              <option value="Uncategorized">Uncategorized</option>
            </select>
          </label>
          <label className="text-[9px] font-semibold uppercase tracking-[0.12em] text-[#8794AA]">
            Product Family
            <select value={productFamily} onChange={(event) => setProductFamily(event.target.value)} className="mt-1.5 h-9 w-full cursor-pointer rounded-xl border border-black/[0.08] bg-white px-3 text-[11px] normal-case tracking-normal text-[#34425A] outline-none focus:border-[#0066FF]/35">
              <option value={ALL}>All</option>
              {options.families.map((value) => <option key={value} value={value}>{value}</option>)}
              <option value="Uncategorized">Uncategorized</option>
            </select>
          </label>
          <label className="text-[9px] font-semibold uppercase tracking-[0.12em] text-[#8794AA]">
            Year-Month grouping
            <select value={grouping} onChange={(event) => setGrouping(event.target.value as TimeGrouping)} className="mt-1.5 h-9 w-full cursor-pointer rounded-xl border border-black/[0.08] bg-white px-3 text-[11px] normal-case tracking-normal text-[#34425A] outline-none focus:border-[#0066FF]/35">
              <option value="year">Year</option>
              <option value="quarter">Quarter</option>
              <option value="month">Month</option>
            </select>
          </label>
          <label className="text-[9px] font-semibold uppercase tracking-[0.12em] text-[#8794AA]">
            Price interval
            <select value={priceStep} onChange={(event) => setPriceStep(Number(event.target.value))} className="mt-1.5 h-9 w-full cursor-pointer rounded-xl border border-black/[0.08] bg-white px-3 text-[11px] normal-case tracking-normal text-[#34425A] outline-none focus:border-[#0066FF]/35">
              {[50, 100, 200, 500].map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
          <div className="rounded-xl border border-black/[0.06] bg-white px-4 py-2.5">
            <p className="text-[9px] font-semibold uppercase tracking-[0.12em] text-[#8794AA]">Projects</p>
            <p className="mt-1 text-[18px] font-semibold tabular-nums text-[#172033]">{projectCount}</p>
          </div>
          <div className="rounded-xl border border-black/[0.06] bg-white px-4 py-2.5">
            <p className="text-[9px] font-semibold uppercase tracking-[0.12em] text-[#8794AA]">Average price</p>
            <p className="mt-1 text-[18px] font-semibold tabular-nums text-[#172033]">{averagePrice ? averagePrice.toFixed(0) : "—"}</p>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-auto bg-white p-5">
          <table className="w-full min-w-[760px] border-separate border-spacing-0 overflow-hidden rounded-2xl border border-black/[0.07] text-left">
            <thead className="sticky top-0 z-10 bg-[#F7F9FC]">
              <tr>
                <th className="border-b border-black/[0.07] px-4 py-3 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#8794AA]">Year-Month</th>
                <th className="border-b border-black/[0.07] px-4 py-3 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#8794AA]">Price range</th>
                <th className="border-b border-black/[0.07] px-4 py-3 text-center text-[10px] font-semibold uppercase tracking-[0.12em] text-[#8794AA]">Project count</th>
                <th className="border-b border-black/[0.07] px-4 py-3 text-center text-[10px] font-semibold uppercase tracking-[0.12em] text-[#8794AA]">Average price</th>
                <th className="border-b border-black/[0.07] px-4 py-3 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#8794AA]">Projects</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={`${row.time}:${row.priceRange}`} className="hover:bg-[#FAFBFD]">
                  <td className="border-b border-black/[0.055] px-4 py-3 text-[11px] font-semibold text-[#26344E]">{row.time}</td>
                  <td className="border-b border-black/[0.055] px-4 py-3 text-[11px] tabular-nums text-[#40506B]">{row.priceRange}</td>
                  <td className="border-b border-black/[0.055] px-4 py-3 text-center text-[11px] font-semibold tabular-nums text-[#26344E]">{row.projects.size}</td>
                  <td className="border-b border-black/[0.055] px-4 py-3 text-center text-[11px] tabular-nums text-[#40506B]">{(row.prices.reduce((sum, value) => sum + value, 0) / row.prices.length).toFixed(0)}</td>
                  <td className="border-b border-black/[0.055] px-4 py-3 text-[10.5px] leading-5 text-[#53617A]">{[...row.projects].sort().join(", ")}</td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr><td colSpan={5} className="px-5 py-16 text-center text-[12px] text-[#8794AA]">No projects match these filters.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </DialogShell>
  );
}
