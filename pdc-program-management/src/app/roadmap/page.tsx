"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import type { ProjectMeta, RoadmapData } from "@/lib/sheets";
import {
  FAMILY_COLORS,
  FAMILY_DOT_COLORS,
  MONTH_NAMES,
  ONEPAGE_FIELDS,
  DESIGN_TEAM_OPTIONS,
  PRODUCT_FAMILY_OPTIONS,
  SKU_OPTIONS,
} from "@/lib/constants";
import {
  useRoadmapControls,
  ALL,
  UNCATEGORIZED,
} from "@/lib/roadmap-controls";
import {
  RoadmapCompareDialog,
  RoadmapExploreDialog,
  RoadmapRadialMenu,
  type RoadmapContextMenuState,
  type RoadmapPlacement,
} from "./RoadmapInsights";

interface Me {
  email: string | null;
  canEdit: boolean;
}

/** 详情字段图标(Apple 风格线条图标,stroke path) */
const FIELD_ICONS: Record<string, string> = {
  "Design Team": "M17 20h5v-2a3 3 0 0 0-5.36-1.86M17 20H7m10 0v-2a3 3 0 0 0-.36-1.86M7 20H2v-2a3 3 0 0 1 5.36-1.86M7 20v-2a3 3 0 0 1 .36-1.86m8.28 0a5 5 0 0 0-8.28 0M15 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm6 3a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM7 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z",
  "Product Family":
    "M12 18h.01M8 21h8a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2Z",
  SKU: "M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.83Z M7 7h.01",
  Network: "M2 20h.01M7 20v-4M12 20v-8M17 20V8M22 4v16",
  Dimensions: "M3 21L21 3M7 17l2-2M11 13l2-2M15 9l2-2",
  Weight: "M12 3a3 3 0 0 0-3 3v12a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3ZM6 7h12M6 17h12",
  SIM: "M9 3h6l3 3v15H6V6l3-3Z M9 3v3H6",
  Display: "M2 4h20v13H2ZM8 21h8M12 17v4",
  OS: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm9-3a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
  Chipset: "M9 3v2M15 3v2M9 19v2M15 19v2M3 9h2M3 15h2M19 9h2M19 15h2M5 5h14v14H5ZM9 9h6v6H9Z",
  Memory: "M6 3h12v18H6ZM9 7h6v10H9Z",
  "Main Camera": "M23 7l-7 5 7 5V7ZM1 5h15v14H1Z",
  "Front Camera": "M23 7l-7 5 7 5V7ZM1 5h15v14H1Z",
  Sound: "M11 5L6 9H2v6h4l5 4V5Z",
  WLAN: "M5 12.55a11 11 0 0 1 14.08 0M1.42 9a16 16 0 0 1 21.16 0M8.53 16.11a6 6 0 0 1 6.95 0M12 20h.01",
  Bluetooth: "m7 7 10 10-5 5V2l5 5L7 17",
  Sensor: "M12 2a10 10 0 0 1 10 10M12 6a6 6 0 0 1 6 6M12 10a2 2 0 0 1 2 2",
  NFC: "M4 3h16a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Zm3 6a5 5 0 0 1 5-5M7 15a8 8 0 0 1 8-8",
  USB: "M12 2l4 6H8l4-6ZM8 8v3a4 4 0 0 0 8 0V8",
  Biometrics: "M12 11c0 3-2 5-2 7a2 2 0 0 0 4 0c0-1.5.6-2.6 1.5-3.5M8 8a4 4 0 0 1 8 0",
  "Water Proof": "M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0Z",
  Battery: "M3 7h16v10H3ZM19 10h2v4h-2",
  Charging: "M13 2L3 14h9l-1 8 10-12h-9l1-8Z",
  CMF: "M12 22a10 10 0 1 1 10-10c0 1.66-1.34 3-3 3h-2a2 2 0 0 0 0 4h1a3 3 0 0 1 3 3Z",
  Colors: "M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4Zm2 5h6",
};

/** 详情字段行内图标 */
function FieldIcon({ name, className }: { name: string; className?: string }) {
  const d = FIELD_ICONS[name] ?? "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-11v5";
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}

/** API 返回:RoadmapData + 对照元数据 + Onepage 筛选选项与项目元数据 */
type RoadmapResponse = RoadmapData & {
  projects?: Record<string, ProjectMeta>;
  onepageProjects?: Record<string, ProjectMeta>;
  filterOptions?: {
    designs: string[];
    families: string[];
    hasUncategorized: boolean;
  };
};


/**
 * Product Portfolio Roadmap — Apple-style dashboard
 * 保留与 Google Sheets 的完整联动:读取 /api/roadmap、单元格编辑、添加 Price/Year、组合筛选。
 * 视觉:白底、大留白、极细网格、玻璃胶囊项目、sticky 行/列、hover 缩放。
 */
export default function RoadmapPage() {
  const [data, setData] = useState<RoadmapResponse | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // 组合筛选 + 编辑模式(状态在顶部导航栏,经 Context 共享)
  const {
    editingMode,
    setEditingMode,
    filterDesign,
    filterFamily,
    filterOptions,
    setFilterOptions,
    canEdit,
    setCanEdit,
    adding,
    setAdding,
  } = useRoadmapControls();

  // 单元格编辑状态
  const [editing, setEditing] = useState<{ price: string; month: string } | null>(null);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  // 暂存未保存的单元格修改:key = `${price}|${month}`,值 = 用户输入
  const [pendingChanges, setPendingChanges] = useState<Record<string, string>>({});
  const [savingAll, setSavingAll] = useState(false);

  // 添加行/列输入值
  const [addValue, setAddValue] = useState("");

  // 项目详情卡片(点击胶囊弹出)
  const [selected, setSelected] = useState<string | null>(null);
  const [details, setDetails] = useState<Record<string, string>>({});
  const [detailLoading, setDetailLoading] = useState(false);
  const [editingDetail, setEditingDetail] = useState(false);
  const [detailDraft, setDetailDraft] = useState<Record<string, string>>({});
  const [detailSaving, setDetailSaving] = useState(false);
  const [projectMenu, setProjectMenu] = useState<RoadmapContextMenuState | null>(null);
  const [compareProject, setCompareProject] = useState<string | null>(null);
  const [exploreOpen, setExploreOpen] = useState(false);
  // 打开时序令牌:防止快速点击多个胶囊时响应乱序覆盖
  const openSeq = useRef(0);

  /** 打开项目详情卡片(从 Onepage 表加载) */
  async function openDetail(project: string) {
    const seq = ++openSeq.current;
    setSelected(project);
    setEditingDetail(false);
    setDetailLoading(true);
    try {
      const res = await fetch(
        `/api/project-details?project=${encodeURIComponent(project)}`, { cache: "no-store" },
      );
      if (seq !== openSeq.current) return; // 过期响应,丢弃
      const j = await res.json();
      const f = j.fields ?? {};
      setDetails(f);
      setDetailDraft({ ...f });
    } catch {
      if (seq !== openSeq.current) return;
      setDetails({});
      setDetailDraft({});
    } finally {
      if (seq === openSeq.current) setDetailLoading(false);
    }
  }

  /** 保存项目详情(写回 Onepage 表) */
  async function saveDetail() {
    if (!selected) return;
    setDetailSaving(true);
    try {
      const res = await fetch("/api/project-details", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ project: selected, fields: detailDraft }),
      });
      if (!res.ok) {
        const j = await res.json();
        throw new Error(j.error ?? "保存失败");
      }
      setDetails({ ...detailDraft });
      setEditingDetail(false);
    } catch (e) {
      alert(e instanceof Error ? e.message : "保存失败");
    } finally {
      setDetailSaving(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [meRes, dataRes] = await Promise.all([
          fetch("/api/me?page=roadmap", { cache: "no-store" }),
          fetch("/api/roadmap", { cache: "no-store" }),
        ]);
        if (!meRes.ok || !dataRes.ok) throw new Error("加载失败");
        const [meJson, dataJson] = await Promise.all([
          meRes.json(),
          dataRes.json(),
        ]);
        if (!cancelled) {
          setMe(meJson);
          setData(dataJson);
          setError(null);
        }
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "加载失败");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const months = data?.months ?? [];
  // 去重防御:防止表格数据出现重复 price 导致 React key 冲突
  const prices = [...new Set(data?.prices ?? [])];

  // 同步 canEdit 到 Context(顶部导航栏显示编辑按钮)
  useEffect(() => {
    setCanEdit(me?.canEdit ?? false);
  }, [me, setCanEdit]);

  // 按月 key("YYYY-MM")分组成年份组,用于两级表头渲染
  const monthGroups = useMemo(() => {
    const groups: { year: string; months: string[] }[] = [];
    for (const m of months) {
      const y = m.slice(0, 4);
      const last = groups[groups.length - 1];
      if (last && last.year === y) last.months.push(m);
      else groups.push({ year: y, months: [m] });
    }
    return groups;
  }, [months]);

  // 每年最后一个月份(用于 Dec 与次年 Jan 之间的分隔线)
  const lastMonthOfYear = useMemo(() => {
    const set = new Set<string>();
    for (const g of monthGroups) {
      if (g.months.length > 0) set.add(g.months[g.months.length - 1]);
    }
    return set;
  }, [monthGroups]);

  // 筛选项:优先用 Onepage 表选项(API 返回),否则回退从对照表计算
  useEffect(() => {
    if (data?.filterOptions) {
      setFilterOptions(data.filterOptions);
      return;
    }
    const designs = new Set<string>();
    const families = new Set<string>();
    let hasUncategorized = false;
    for (const meta of Object.values(data?.projects ?? {})) {
      if (meta.designTeam) designs.add(meta.designTeam);
      else hasUncategorized = true;
      if (meta.productFamily) families.add(meta.productFamily);
      else hasUncategorized = true;
    }
    setFilterOptions({
      designs: [...designs].sort(),
      families: [...families].sort(),
      hasUncategorized,
    });
  }, [data, setFilterOptions]);

  /** 项目元数据(Onepage 表优先,对照表回退;未匹配 → uncategorized) */
  const getMeta = (name: string): ProjectMeta => {
    const op = data?.onepageProjects?.[name];
    if (op && (op.designTeam || op.productFamily)) {
      return { designTeam: op.designTeam ?? "", productFamily: op.productFamily ?? "" };
    }
    const m = data?.projects?.[name];
    if (!m) return { designTeam: "", productFamily: "" };
    return m;
  };

  const roadmapPlacements = useMemo<RoadmapPlacement[]>(() => {
    const placements: RoadmapPlacement[] = [];
    const sourcePrices = [...new Set(data?.prices ?? [])];
    const sourceMonths = data?.months ?? [];
    for (const price of sourcePrices) {
      for (const month of sourceMonths) {
        const project = data?.cells[price]?.[month]?.trim();
        if (!project) continue;
        const onepageMeta = data?.onepageProjects?.[project];
        const referenceMeta = data?.projects?.[project];
        placements.push({
          project,
          price,
          month,
          meta: onepageMeta && (onepageMeta.designTeam || onepageMeta.productFamily)
            ? onepageMeta
            : referenceMeta ?? { designTeam: "", productFamily: "" },
        });
      }
    }
    return placements;
  }, [data]);

  const roadmapProjects = useMemo(
    () => [...new Set(roadmapPlacements.map((item) => item.project))].sort(),
    [roadmapPlacements],
  );

  function openProjectMenu(event: React.MouseEvent<HTMLElement>, project: string) {
    event.preventDefault();
    event.stopPropagation();
    const radius = 70;
    setProjectMenu({
      project,
      x: Math.min(window.innerWidth - radius, Math.max(radius, event.clientX)),
      y: Math.min(window.innerHeight - radius, Math.max(radius, event.clientY)),
    });
  }

  /** 是否通过当前组合筛选 */
  const matchesFilter = (meta: ProjectMeta): boolean => {
    if (filterDesign !== ALL) {
      const d = meta.designTeam || UNCATEGORIZED;
      if (d !== filterDesign) return false;
    }
    if (filterFamily !== ALL) {
      const f = meta.productFamily || UNCATEGORIZED;
      if (f !== filterFamily) return false;
    }
    return true;
  };

  /** 保存单元格(空值 = 清除) → 写回 Google Sheets */
  async function saveCell(price: string, month: string, value: string) {
    setSaving(true);
    try {
      const res = await fetch("/api/roadmap", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ price, month, value }),
      });
      if (!res.ok) {
        const j = await res.json();
        throw new Error(j.error ?? "保存失败");
      }
      // 本地更新
      setData((d) => {
        if (!d) return d;
        const cells = { ...d.cells };
        const row = { ...(cells[price] ?? {}) };
        if (value) row[month] = value;
        else delete row[month];
        cells[price] = row;
        return { ...d, cells };
      });
      return true;
    } catch (e) {
      alert(e instanceof Error ? e.message : "保存失败");
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function deleteCell(price: string, month: string) {
    if (!confirm(`删除 ${price} @ ${month} 的数据?`)) return;
    await saveCell(price, month, "");
  }

  // ── 暂存式编辑辅助:Enter/Blur 不保存,点 Done 才统一保存 ──
  const cellKey = (price: string, month: string) => `${price}|${month}`;
  const getPendingValue = (price: string, month: string): string | undefined =>
    pendingChanges[cellKey(price, month)];
  const hasPending = (price: string, month: string) =>
    cellKey(price, month) in pendingChanges;

  /** 暂存一个单元格的修改(onChange 时调用) */
  function stageChange(price: string, month: string, value: string) {
    setPendingChanges((prev) => ({ ...prev, [cellKey(price, month)]: value }));
  }
  /** 丢弃当前正在编辑单元格的暂存(Escape 时调用) */
  function discardCurrentDraft() {
    if (!editing) return;
    setPendingChanges((prev) => {
      const next = { ...prev };
      delete next[cellKey(editing.price, editing.month)];
      return next;
    });
  }

  /** 点 Done:汇总确认后批量保存,然后退出编辑模式 */
  async function handleDone() {
    const entries = Object.entries(pendingChanges).map(([key, value]) => {
      const [price, month] = key.split("|");
      return { price, month, value };
    });
    if (entries.length === 0) {
      setEditingMode(false);
      return;
    }
    const summary = entries
      .map((e) => `  ${e.price} @ ${e.month}: "${e.value || "(空)"}"`)
      .join("\n");
    if (!confirm(`确认保存以下 ${entries.length} 处修改?\n${summary}`)) return;
    setSavingAll(true);
    try {
      for (const e of entries) {
        const ok = await saveCell(e.price, e.month, e.value);
        if (!ok) {
          // 任一失败就停下,保留剩余 pending 以便用户继续处理
          return;
        }
      }
      setPendingChanges({});
      setEditingMode(false);
    } finally {
      setSavingAll(false);
    }
  }

  /** 点 Edit 切换:从编辑模式退出时,若有暂存先确认丢弃 */
  function handleEditToggle() {
    if (editingMode && Object.keys(pendingChanges).length > 0) {
      const n = Object.keys(pendingChanges).length;
      if (!confirm(`有 ${n} 处未保存的修改,确定丢弃?`)) return;
      setPendingChanges({});
    }
    setEditingMode(!editingMode);
  }

  /** 重新拉取数据(添加 Price/年份后与 Sheets 保持一致) */
  async function reloadData() {
    setLoading(true);
    try {
      const [meRes, dataRes] = await Promise.all([
        fetch("/api/me?page=roadmap", { cache: "no-store" }),
        fetch("/api/roadmap", { cache: "no-store" }),
      ]);
      if (!meRes.ok || !dataRes.ok) throw new Error("加载失败");
      const [meJson, dataJson] = await Promise.all([
        meRes.json(),
        dataRes.json(),
      ]);
      setMe(meJson);
      setData(dataJson);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }

  async function addPrice() {
    const name = addValue.trim();
    if (!name) return;
    try {
      const res = await fetch("/api/roadmap", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "addPrice", price: name }),
      });
      if (!res.ok) {
        const j = await res.json();
        throw new Error(j.error ?? "添加失败");
      }
      setAdding(null);
      setAddValue("");
      await reloadData();
    } catch (e) {
      alert(e instanceof Error ? e.message : "添加失败");
    }
  }

  async function addYear() {
    const y = addValue.trim();
    if (!y) return;
    try {
      const res = await fetch("/api/roadmap", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "addYear", year: y }),
      });
      if (!res.ok) {
        const j = await res.json();
        throw new Error(j.error ?? "添加失败");
      }
      setAdding(null);
      setAddValue("");
      await reloadData();
    } catch (e) {
      alert(e instanceof Error ? e.message : "添加失败");
    }
  }

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#fafafa]">
        <div className="flex items-center gap-3 text-sm text-[#6B7280]">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#2563EB]/30 border-t-[#2563EB]" />
          Loading portfolio…
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#fafafa] p-8 text-sm text-red-500">
        {error} {me?.email ? `(${me.email})` : "(未登录)"}
      </div>
    );
  }

  return (
    <div className="flex h-[calc(100vh-72px)] flex-col bg-[#fafafa] px-5 pt-4 pb-4 sm:px-8 lg:px-10">
      {/* 添加 Price / Year 输入条(编辑模式下由顶部导航触发) */}
      {adding && (
        <div className="mb-4 flex items-center gap-2 rounded-2xl border border-black/[0.05] bg-white/80 p-3 shadow-[0_8px_30px_-12px_rgba(15,23,42,0.12)] backdrop-blur">
          <span className="px-1 text-[13px] text-[#6B7280]">
            {adding === "price" ? "New Price tier" : "New Year (YYYY)"}:
          </span>
          <input
            autoFocus
            value={addValue}
            onChange={(e) => setAddValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") (adding === "price" ? addPrice : addYear)();
              if (e.key === "Escape") setAdding(null);
            }}
            className="flex-1 rounded-xl border border-black/[0.08] bg-white px-3 py-1.5 text-sm outline-none focus:border-[#2563EB]/50 focus:ring-[3px] focus:ring-[#2563EB]/10"
            placeholder={adding === "price" ? "e.g. Bali_19" : "e.g. 2028"}
          />
          <button
            onClick={adding === "price" ? addPrice : addYear}
            className="rd-ctl rd-ctl-primary"
          >
            Add
          </button>
          <button
            onClick={() => setAdding(null)}
            className="rd-ctl"
          >
            Cancel
          </button>
        </div>
      )}

      {/* ════════ Roadmap 主区 ════════ */}
      <div className="min-h-0 flex-1 overflow-auto rounded-2xl bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03),0_16px_48px_-20px_rgba(15,23,42,0.10)]">
        {/* 表格显式总宽 = 列宽总和(table-fixed 下需显式宽度,容器横向滚动) */}
        <table
          className="border-separate border-spacing-0 table-fixed text-sm"
          style={{ width: 92 + months.length * 128 }}
        >
          {/* colgroup 显式定义列宽(table-fixed 下最可靠,年份 colSpan 行不干扰) */}
          <colgroup>
            <col style={{ width: 92 }} />
            {months.map((m) => (
              <col key={m} style={{ width: 128 }} />
            ))}
          </colgroup>
          {/* thead 整体 sticky:垂直滚动时表头(年份/月份/PRICE)始终固定,z 高于内容行 */}
          <thead className="sticky top-0 z-40">
            {/* 年份行 */}
            <tr>
              <th
                rowSpan={2}
                style={{ width: 92 }}
                className="sticky left-0 top-0 z-30 bg-[#FCFCFD]/95 px-4 py-0 text-left align-middle text-[11px] font-semibold uppercase tracking-[0.1em] text-[#9CA3AF] backdrop-blur"
              >
                Price
              </th>
              {monthGroups.map((g) => (
                <th
                  key={g.year}
                  colSpan={g.months.length}
                  className="sticky top-0 z-20 h-9 bg-[#FCFCFD]/95 px-2 text-center align-middle text-[11px] font-semibold uppercase tracking-[0.12em] text-[#9CA3AF] backdrop-blur"
                >
                  {g.year}
                </th>
              ))}
            </tr>
            {/* 月份行 */}
            <tr>
              {months.map((m) => (
                <th
                  key={m}
                  style={{ width: 128 }}
                  className={`sticky top-9 z-20 h-8 bg-white/95 px-0 text-center align-middle text-[10.5px] font-medium text-[#9CA3AF] backdrop-blur ${
                    lastMonthOfYear.has(m)
                      ? "border-r border-[#EEF0F3]"
                      : ""
                  }`}
                >
                  {MONTH_NAMES[Number(m.slice(5, 7)) - 1]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {prices.map((price) => (
              <tr key={price} className="group">
                {/* Price 列(sticky 左) */}
                <td
                  style={{ width: 92 }}
                  className="sticky left-0 z-10 bg-[#FCFCFD]/95 px-4 py-[6px] text-left align-middle text-[12.5px] font-semibold tabular-nums tracking-[-0.01em] text-[#374151] backdrop-blur"
                >
                  {price}
                </td>
                {months.map((month) => {
                  const value = data?.cells[price]?.[month] ?? "";
                  // 暂存模式下,有未保存的修改时优先显示暂存值
                  const displayValue = getPendingValue(price, month) ?? value;
                  const isPending = hasPending(price, month);
                  const isEditing =
                    editing?.price === price && editing?.month === month;
                  const meta = displayValue ? getMeta(displayValue) : null;
                  const visible = meta ? matchesFilter(meta) : true;
                  const dotColor = meta
                    ? FAMILY_DOT_COLORS[meta.productFamily]
                    : undefined;
                  const bgColor = meta
                    ? FAMILY_COLORS[meta.productFamily]
                    : undefined;
                  return (
                    <td
                      key={month}
                      style={{ width: 128 }}
                      className={`relative border-l border-[#F7F8FA] px-1 py-[6px] text-center align-middle ${
                        canEdit && editingMode ? "cursor-cell" : ""
                      }`}
                      onClick={() => {
                        if (!canEdit || !editingMode) return;
                        setEditing({ price, month });
                        // 进入编辑时,优先用暂存值,没有再读原值
                        setDraft(getPendingValue(price, month) ?? value);
                      }}
                    >
                      {isEditing ? (
                        <input
                          autoFocus
                          value={draft}
                          disabled={saving}
                          onChange={(e) => {
                            const v = e.target.value;
                            setDraft(v);
                            stageChange(price, month, v);
                          }}
                          onKeyDown={(e) => {
                            // Enter: 关闭输入框(保留暂存),不再触发保存
                            if (e.key === "Enter") setEditing(null);
                            // Escape: 关闭并丢弃这个 cell 的暂存
                            if (e.key === "Escape") {
                              discardCurrentDraft();
                              setEditing(null);
                            }
                          }}
                          onBlur={() => setEditing(null)}
                          className="w-28 rounded-lg border border-[#2563EB]/50 bg-white px-2 py-1 text-center text-[12px] shadow-[0_0_0_3px_rgba(37,99,235,0.10)] outline-none"
                        />
                      ) : (
                        <div className="group/cell relative flex items-center justify-center">
                          {displayValue ? (
                            visible ? (
                              <span
                                className="rd-pill cursor-pointer"
                                style={bgColor ? { backgroundColor: bgColor } : undefined}
                                onContextMenu={(event) => openProjectMenu(event, displayValue)}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  // 编辑模式:点击进单元格编辑;只读模式:点击打开详情卡片
                                  if (canEdit && editingMode) return;
                                  openDetail(displayValue);
                                }}
                              >
                                <span
                                  className={dotColor ? "rd-dot" : "rd-pill-dot-empty"}
                                  style={
                                    dotColor ? { backgroundColor: dotColor } : undefined
                                  }
                                />
                                <span className="truncate">{displayValue}</span>
                              </span>
                            ) : (
                              <span className="text-[#E5E7EB]">·</span>
                            )
                          ) : null}
                          {/* 暂存未保存标识(右上角小黄点) */}
                          {isPending && !isEditing && (
                            <span
                              className="pointer-events-none absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full bg-amber-500 ring-1 ring-white"
                              title="有未保存的修改,点击 Done 统一保存"
                            />
                          )}
                          {canEdit && editingMode && value && visible && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                // 编辑模式下:X 改为暂存空值(不立即保存),点 Done 时统一写
                                stageChange(price, month, "");
                              }}
                              title="删除此格数据(暂存,点 Done 时生效)"
                              className="absolute -right-1 top-1/2 hidden h-4 w-4 -translate-y-1/2 items-center justify-center rounded-full bg-[#EF4444] text-[10px] leading-none text-white shadow-sm group-hover/cell:flex"
                            >
                              ×
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
            {prices.length === 0 && (
              <tr>
                <td
                  colSpan={Math.max(2, months.length + 1)}
                  className="px-4 py-10 text-center text-sm text-[#9CA3AF]"
                >
                  {canEdit
                    ? editingMode
                      ? "点击“添加 Price”或“添加年份”开始录入"
                      : "点击右上角“编辑”进入编辑模式"
                    : "暂无数据"}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* 底部:图例 + 编辑提示 */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="flex items-center gap-1.5 text-[11px] text-[#6B7280]">
            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: "#E0E0F0", border: "1px solid #C9C4EA" }} />
            Signature / Razr / Moto Edge
          </span>
          <span className="flex items-center gap-1.5 text-[11px] text-[#6B7280]">
            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: "#E0F0F0", border: "1px solid #C2E2E2" }} />
            Moto G / Moto E
          </span>
          <span className="flex items-center gap-1.5 text-[11px] text-[#6B7280]">
            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: "#F0F0E0", border: "1px solid #DCDCC0" }} />
            FCNT
          </span>
          <span className="flex items-center gap-1.5 text-[11px] text-[#6B7280]">
            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: "#E0E0E0", border: "1px solid #C8C8CC" }} />
            IoT
          </span>
          <span className="flex items-center gap-1.5 text-[11px] text-[#6B7280]">
            <span className="h-2.5 w-2.5 rounded-full border border-[#CBD5E1] bg-white" />
            uncategorized
          </span>
        </div>
        {canEdit && editingMode && (
          <span className="text-[11px] text-[#9CA3AF]">
            编辑模式:点击单元格录入项目名,Enter 保存;悬停数据可点击 × 删除
          </span>
        )}
      </div>

      {/* 右下角悬浮按钮组 */}
      {canEdit && (
        <div className="fixed bottom-7 right-7 z-50 flex items-center gap-2">
          {/* 暂存计数(只在有未保存修改时显示) */}
          {editingMode && Object.keys(pendingChanges).length > 0 && (
            <span
              className="flex h-9 items-center rounded-full bg-amber-100 px-3 text-[12px] font-semibold text-amber-800 shadow-[0_8px_24px_-8px_rgba(217,119,6,0.45)]"
              title="未保存的暂存修改,点 Done 一次性写入 Sheets"
            >
              {Object.keys(pendingChanges).length} 处未保存
            </span>
          )}
          {editingMode && Object.keys(pendingChanges).length > 0 && (
            <button
              onClick={() => {
                if (confirm(`丢弃 ${Object.keys(pendingChanges).length} 处未保存的修改?`)) {
                  setPendingChanges({});
                }
              }}
              className="flex h-9 items-center rounded-full bg-white px-3 text-[12px] font-semibold text-[#6B7280] shadow-[0_8px_24px_-8px_rgba(15,23,42,0.18)] transition-colors hover:bg-black/5"
              title="丢弃所有暂存修改"
            >
              取消
            </button>
          )}
          {editingMode && (
            <>
              <button
                onClick={() => {
                  setAdding("price");
                  setAddValue("");
                }}
                className="flex h-12 items-center rounded-full bg-white px-5 text-[13.5px] font-semibold text-[#0B1220] shadow-[0_12px_30px_-8px_rgba(15,23,42,0.25)] transition-all duration-200 hover:-translate-y-0.5"
              >
                + Add Price
              </button>
              <button
                onClick={() => {
                  setAdding("year");
                  setAddValue("");
                }}
                className="flex h-12 items-center rounded-full bg-white px-5 text-[13.5px] font-semibold text-[#0B1220] shadow-[0_12px_30px_-8px_rgba(15,23,42,0.25)] transition-all duration-200 hover:-translate-y-0.5"
              >
                + Add Year
              </button>
            </>
          )}
          <button
            onClick={() => {
              if (editingMode) {
                // Done: 有暂存则批量保存后退出,无暂存直接退出
                void handleDone();
              } else {
                setEditingMode(true);
              }
            }}
            disabled={savingAll}
            title={editingMode ? "完成编辑(批量保存所有暂存修改)" : "进入编辑模式"}
            className={`flex h-12 items-center gap-2 rounded-full px-6 text-[14px] font-semibold text-white shadow-[0_12px_30px_-8px_rgba(15,23,42,0.35)] transition-all duration-200 hover:-translate-y-0.5 disabled:opacity-60 ${
              editingMode
                ? "bg-[#0B1220] hover:bg-[#1F2937]"
                : "bg-[#2563EB] hover:bg-[#1d4ed8]"
            }`}
          >
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              {editingMode ? (
                <path d="M5 13l4 4L19 7" />
              ) : (
                <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
              )}
            </svg>
            {editingMode
              ? (Object.keys(pendingChanges).length > 0
                  ? `Done (${Object.keys(pendingChanges).length})`
                  : "Done")
              : "Edit"}
          </button>
        </div>
      )}

      {projectMenu && (
        <RoadmapRadialMenu
          menu={projectMenu}
          onClose={() => setProjectMenu(null)}
          onCompare={() => {
            setCompareProject(projectMenu.project);
            setProjectMenu(null);
          }}
          onExplore={() => {
            setExploreOpen(true);
            setProjectMenu(null);
          }}
        />
      )}

      <AnimatePresence>
        {compareProject && (
          <RoadmapCompareDialog
            currentProject={compareProject}
            projects={roadmapProjects}
            onClose={() => setCompareProject(null)}
          />
        )}
        {exploreOpen && (
          <RoadmapExploreDialog
            placements={roadmapPlacements}
            onClose={() => setExploreOpen(false)}
          />
        )}
      </AnimatePresence>

      {/* ════════ 项目详情右侧卡片 ════════ */}
      <AnimatePresence>
        {selected && (
          <>
            <motion.div
              className="fixed inset-0 z-40 bg-[#0B1220]/25 backdrop-blur-[2px]"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelected(null)}
              aria-hidden="true"
            />
            <motion.aside
              className="fixed inset-y-0 right-0 z-50 flex w-[500px] max-w-[94vw] flex-col bg-white shadow-[-20px_0_60px_-20px_rgba(15,23,42,0.25)]"
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "tween", duration: 0.25, ease: "easeOut" }}
              role="dialog"
              aria-modal="true"
              aria-label={`${selected} 项目详情`}
            >
              {/* 头部:项目名 + 关闭 */}
              <div className="flex items-start justify-between border-b border-black/[0.05] px-6 py-5">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#9CA3AF]">
                    Project Details
                  </p>
                  <h2 className="mt-1 text-[20px] font-semibold tracking-[-0.01em] text-[#0B1220]">
                    {selected}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  aria-label="关闭"
                  className="grid h-9 w-9 place-items-center rounded-full text-[22px] leading-none text-[#9CA3AF] transition-colors hover:bg-black/5 hover:text-[#0B1220]"
                >
                  &times;
                </button>
              </div>

              {/* 卡片内容 */}
              <div className="flex-1 overflow-y-auto px-6 py-5">
                {detailLoading ? (
                  <div className="flex items-center gap-3 py-10 text-sm text-[#9CA3AF]">
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#2563EB]/30 border-t-[#2563EB]" />
                    Loading…
                  </div>
                ) : (
                  <>
                    {/* Overview:Design Team / Product Family 单选 + SKU 多选(三列并排) */}
                    <section>
                      <h3 className="mb-3 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#9CA3AF]">
                        <span className="h-1 w-1 rounded-full bg-[#2563EB]" />
                        Overview
                      </h3>
                      <div className="grid grid-cols-3 gap-3">
                        {/* Design Team 单选 */}
                        <div className="rounded-2xl border border-black/[0.05] bg-[#FAFAFB] p-3.5">
                          <div className="flex items-center justify-center gap-2 text-[#9CA3AF]">
                            <FieldIcon name="Design Team" />
                            <p className="text-[11px] font-medium">Design Team</p>
                          </div>
                          {editingDetail ? (
                            <div className="mt-2.5 flex flex-wrap justify-center gap-1.5">
                              {DESIGN_TEAM_OPTIONS.map((o) => {
                                const active = detailDraft["Design Team"] === o;
                                return (
                                  <button
                                    key={o}
                                    type="button"
                                    onClick={() =>
                                      setDetailDraft((d) => ({ ...d, "Design Team": o }))
                                    }
                                    className={`rounded-full px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
                                      active
                                        ? "bg-[#0B1220] text-white"
                                        : "border border-black/[0.08] bg-white text-[#3d4a63] hover:border-black/[0.2]"
                                    }`}
                                  >
                                    {o}
                                  </button>
                                );
                              })}
                            </div>
                          ) : (
                            <p className="mt-2 truncate text-center text-[13px] font-medium text-[#0B1220]">
                              {details["Design Team"] || "—"}
                            </p>
                          )}
                        </div>
                        {/* Product Family 单选 */}
                        <div className="rounded-2xl border border-black/[0.05] bg-[#FAFAFB] p-3.5">
                          <div className="flex items-center justify-center gap-2 text-[#9CA3AF]">
                            <FieldIcon name="Product Family" />
                            <p className="text-[11px] font-medium">Product Family</p>
                          </div>
                          {editingDetail ? (
                            <div className="mt-2.5 flex flex-wrap justify-center gap-1.5">
                              {PRODUCT_FAMILY_OPTIONS.map((o) => {
                                const active = detailDraft["Product Family"] === o;
                                return (
                                  <button
                                    key={o}
                                    type="button"
                                    onClick={() =>
                                      setDetailDraft((d) => ({ ...d, "Product Family": o }))
                                    }
                                    className={`rounded-full px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
                                      active
                                        ? "bg-[#0B1220] text-white"
                                        : "border border-black/[0.08] bg-white text-[#3d4a63] hover:border-black/[0.2]"
                                    }`}
                                  >
                                    {o}
                                  </button>
                                );
                              })}
                            </div>
                          ) : (
                            <p className="mt-2 truncate text-center text-[13px] font-medium text-[#0B1220]">
                              {details["Product Family"] || "—"}
                            </p>
                          )}
                        </div>
                        {/* SKU 多选 */}
                        <div className="rounded-2xl border border-black/[0.05] bg-[#FAFAFB] p-3.5">
                          <div className="flex items-center justify-center gap-2 text-[#9CA3AF]">
                            <FieldIcon name="SKU" />
                            <p className="text-[11px] font-medium">SKU</p>
                          </div>
                          {editingDetail ? (
                            <div className="mt-2.5 flex flex-wrap justify-center gap-1.5">
                              {SKU_OPTIONS.map((o) => {
                                const selected = (detailDraft["SKU"] ?? "")
                                  .split(",")
                                  .map((s) => s.trim())
                                  .filter(Boolean)
                                  .includes(o);
                                return (
                                  <button
                                    key={o}
                                    type="button"
                                    onClick={() =>
                                      setDetailDraft((d) => {
                                        const cur = (d["SKU"] ?? "")
                                          .split(",")
                                          .map((s) => s.trim())
                                          .filter(Boolean);
                                        const next = selected
                                          ? cur.filter((s) => s !== o)
                                          : [...cur, o];
                                        return { ...d, SKU: next.join(",") };
                                      })
                                    }
                                    className={`rounded-full px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
                                      selected
                                        ? "bg-[#2563EB] text-white"
                                        : "border border-black/[0.08] bg-white text-[#3d4a63] hover:border-black/[0.2]"
                                    }`}
                                  >
                                    {o}
                                  </button>
                                );
                              })}
                            </div>
                          ) : (
                            <div className="mt-2.5 flex flex-wrap justify-center gap-1.5">
                              {(details["SKU"] ?? "")
                                .split(",")
                                .map((s) => s.trim())
                                .filter(Boolean)
                                .map((s) => (
                                  <span
                                    key={s}
                                    className="rounded-full bg-[#2563EB]/[0.1] px-2 py-0.5 text-[11px] font-medium text-[#1d4ed8]"
                                  >
                                    {s}
                                  </span>
                                ))}
                              {!details["SKU"] && (
                                <span className="text-[13px] text-[#9CA3AF]">—</span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </section>

                    {/* Specifications:Network / Dimensions / Weight / SIM */}
                    <section className="mt-7">
                      <h3 className="mb-3 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#9CA3AF]">
                        <span className="h-1 w-1 rounded-full bg-[#9CA3AF]" />
                        Specifications
                      </h3>
                      <div className="overflow-hidden rounded-2xl border border-black/[0.05]">
                        {ONEPAGE_FIELDS.filter(
                          (f) =>
                            !["Design Team", "Product Family", "SKU"].includes(f),
                        ).map(
                          (f, idx) => (
                            <div
                              key={f}
                              className={`flex items-center justify-between gap-4 px-3.5 py-3 ${
                                idx % 2 === 1 ? "bg-[#FAFAFB]" : "bg-white"
                              }`}
                            >
                              <span className="flex shrink-0 items-center gap-2 text-[12.5px] text-[#9CA3AF]">
                                <FieldIcon name={f} className="text-[#A8B0BE]" />
                                {f}
                              </span>
                              {editingDetail ? (
                                <input
                                  value={detailDraft[f] ?? ""}
                                  onChange={(e) =>
                                    setDetailDraft((d) => ({ ...d, [f]: e.target.value }))
                                  }
                                  className="w-full min-w-0 rounded-lg border border-black/[0.08] bg-white px-2 py-1 text-right text-[12.5px] outline-none focus:border-[#2563EB]/50"
                                />
                              ) : (
                                <span className="min-w-0 truncate text-right text-[12.5px] font-medium text-[#0B1220]">
                                  {details[f] || "—"}
                                </span>
                              )}
                            </div>
                          ),
                        )}
                      </div>
                    </section>
                  </>
                )}
              </div>

              {/* 底部:Edit / Save / Cancel */}
              <div className="border-t border-black/[0.05] px-6 py-4">
                {editingDetail ? (
                  <div className="flex gap-2">
                    <button
                      onClick={saveDetail}
                      disabled={detailSaving}
                      className="flex h-10 flex-1 items-center justify-center rounded-full bg-[#2563EB] text-[13.5px] font-semibold text-white transition-colors hover:bg-[#1d4ed8] disabled:opacity-60"
                    >
                      {detailSaving ? "Saving…" : "Save"}
                    </button>
                    <button
                      onClick={() => {
                        setEditingDetail(false);
                        setDetailDraft({ ...details });
                      }}
                      className="flex h-10 items-center justify-center rounded-full border border-black/[0.1] px-5 text-[13.5px] font-medium text-[#0B1220] transition-colors hover:bg-black/5"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => setEditingDetail(true)}
                    disabled={!canEdit}
                    className="flex h-10 w-full items-center justify-center gap-2 rounded-full border border-black/[0.1] text-[13.5px] font-semibold text-[#0B1220] transition-colors hover:bg-black/5 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
                    </svg>
                    Edit
                  </button>
                )}
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
