"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import type { ScheduleData } from "@/lib/sheets";
import { PHASES, DIMENSIONS } from "@/lib/constants";

interface Me {
  email: string | null;
  canEdit: boolean;
}

/** 宽松解析日期,返回毫秒时间戳;失败返回 null */
function parseDate(v?: string): number | null {
  if (!v || !v.trim()) return null;
  const t = Date.parse(v.trim());
  return Number.isNaN(t) ? null : t;
}

/** Gap = CWV - POR(天数);无法解析显示 "—" */
function gapDays(por?: string, cwv?: string): string {
  const p = parseDate(por);
  const c = parseDate(cwv);
  if (p === null || c === null) return "—";
  return `${Math.round((c - p) / 86400000)}d`;
}

export default function SchedulePage() {
  const [projects, setProjects] = useState<string[]>([]);
  const [selected, setSelected] = useState<string>("");
  const [data, setData] = useState<ScheduleData | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadingProjects, setLoadingProjects] = useState(true);
  const [loadingSchedule, setLoadingSchedule] = useState(false);

  const [editing, setEditing] = useState<{ dim: "POR" | "CWV"; phase: string } | null>(null);
  const [draft, setDraft] = useState("");

  // 项目列表
  useEffect(() => {
    (async () => {
      try {
        const [meRes, projRes] = await Promise.all([
          fetch("/api/me"),
          fetch("/api/projects"),
        ]);
        const [meJson, projJson] = await Promise.all([
          meRes.json(),
          projRes.json(),
        ]);
        setMe(meJson);
        setProjects(projJson.projects ?? []);
      } catch {
        setError("加载项目列表失败");
      } finally {
        setLoadingProjects(false);
      }
    })();
  }, []);

  // 选中项目 → 加载 Schedule
  useEffect(() => {
    if (!selected) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(
          `/api/schedule?project=${encodeURIComponent(selected)}`,
        );
        if (!res.ok) throw new Error("加载失败");
        const j = await res.json();
        if (!cancelled) {
          setData(j);
          setError(null);
        }
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "加载失败");
        }
      } finally {
        if (!cancelled) setLoadingSchedule(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selected]);

  const canEdit = me?.canEdit ?? false;

  async function saveCell(dim: "POR" | "CWV", phase: string, value: string) {
    try {
      const res = await fetch("/api/schedule", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ project: selected, dimension: dim, phase, value }),
      });
      if (!res.ok) {
        const j = await res.json();
        throw new Error(j.error ?? "保存失败");
      }
      setData((d) => {
        if (!d) return d;
        const rows = { ...d.rows, [dim]: { ...d.rows[dim] } };
        if (value) rows[dim][phase] = value;
        else delete rows[dim][phase];
        return { ...d, rows };
      });
      return true;
    } catch (e) {
      alert(e instanceof Error ? e.message : "保存失败");
      return false;
    }
  }

  return (
    <div className="p-8">
      <motion.header
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 140, damping: 20 }}
        className="mb-6"
      >
        <h1 className="text-2xl font-semibold tracking-tight text-gray-900">
          Schedule
        </h1>
        <p className="mt-1 text-sm text-gray-500">
          选择 Roadmap 中的项目查看排期 · POR=计划 / CWV=实际 / Gap=CWV-POR(自动计算)
        </p>
      </motion.header>

      {/* 项目选择 */}
      <div className="mb-6 flex items-center gap-3">
        <label className="text-sm font-medium text-gray-700">项目:</label>
        <select
          value={selected}
          onChange={(e) => {
            setSelected(e.target.value);
            setData(null);
            setLoadingSchedule(true);
          }}
          disabled={loadingProjects}
          className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#0a84ff]"
        >
          <option value="">
            {loadingProjects ? "加载中…" : "— 选择项目 —"}
          </option>
          {projects.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
        {!selected && !loadingProjects && projects.length === 0 && (
          <span className="text-xs text-gray-400">
            Roadmap 中暂无项目,请先在 Roadmap 页录入
          </span>
        )}
      </div>

      {error && <div className="mb-4 text-sm text-red-500">{error}</div>}

      {/* Schedule 表格 */}
      {selected && (
        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-sm">
          <table className="border-collapse text-sm">
            <thead>
              <tr>
                <th className="sticky left-0 z-10 border-b border-r border-gray-200 bg-gray-50 px-4 py-2.5 text-left font-medium text-gray-700">
                  {selected}
                </th>
                {PHASES.map((p) => (
                  <th
                    key={p}
                    className="border-b border-gray-200 px-3 py-2.5 text-center font-medium text-gray-600"
                  >
                    {p}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loadingSchedule ? (
                <tr>
                  <td colSpan={PHASES.length + 1} className="px-4 py-8 text-center text-gray-400">
                    加载中…
                  </td>
                </tr>
              ) : (
                DIMENSIONS.map((dim) => (
                  <tr key={dim} className="group">
                    <td className="sticky left-0 z-10 border-b border-r border-gray-200 bg-gray-50 px-4 py-2 font-medium text-gray-700">
                      {dim}
                    </td>
                    {PHASES.map((phase) => {
                      const raw = data?.rows[dim][phase] ?? "";
                      const isGap = dim === "Gap";
                      const gap = isGap
                        ? gapDays(data?.rows.POR[phase], data?.rows.CWV[phase])
                        : null;
                      const isEditing =
                        editing?.dim === dim && editing?.phase === phase;
                      const accent = dim === "POR" ? "#0a84ff" : dim === "CWV" ? "#34c759" : "#ff9f0a";

                      return (
                        <td
                          key={phase}
                          className={`border-b border-gray-200 px-2 py-1.5 text-center ${
                            !isGap && canEdit ? "cursor-cell" : ""
                          }`}
                          style={
                            isGap
                              ? { backgroundColor: `${accent}0d` }
                              : undefined
                          }
                          onClick={() => {
                            if (isGap || !canEdit) return;
                            setEditing({ dim, phase });
                            setDraft(raw);
                          }}
                        >
                          {isGap ? (
                            <span
                              className="text-xs font-medium"
                              style={{ color: accent }}
                            >
                              {gap}
                            </span>
                          ) : isEditing ? (
                            <input
                              autoFocus
                              value={draft}
                              onChange={(e) => setDraft(e.target.value)}
                              onKeyDown={async (e) => {
                                if (e.key === "Enter") {
                                  const ok = await saveCell(dim, phase, draft);
                                  if (ok) setEditing(null);
                                }
                                if (e.key === "Escape") setEditing(null);
                              }}
                              onBlur={() => setEditing(null)}
                              className="w-24 rounded-md border border-[#0a84ff] px-2 py-1 text-center outline-none"
                              placeholder="YYYY-MM-DD"
                            />
                          ) : (
                            <div className="group/cell relative flex items-center justify-center gap-1">
                              <span className={raw ? "text-gray-800" : "text-gray-300"}>
                                {raw || "—"}
                              </span>
                              {canEdit && raw && (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (confirm(`清除 ${phase} 的 ${dim} 数据?`)) {
                                      saveCell(dim, phase, "");
                                    }
                                  }}
                                  title="清除此格"
                                  className="absolute -right-1 top-1/2 hidden h-4 w-4 -translate-y-1/2 items-center justify-center rounded-full bg-red-500 text-[10px] text-white group-hover/cell:flex"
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
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {!selected && !loadingProjects && projects.length > 0 && (
        <div className="rounded-xl border border-dashed border-gray-300 bg-white p-10 text-center text-sm text-gray-400">
          请选择上方项目查看 Schedule;未录入过的项目显示为空表。
        </div>
      )}

      {selected && canEdit && (
        <p className="mt-3 text-xs text-gray-400">
          点击 POR / CWV 单元格录入日期(如 2025-01-15),Enter 保存;Gap 自动计算天数差。
        </p>
      )}
    </div>
  );
}
