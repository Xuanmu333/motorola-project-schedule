"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import type { RoadmapData } from "@/lib/sheets";

interface Me {
  email: string | null;
  canEdit: boolean;
}

export default function RoadmapPage() {
  const [data, setData] = useState<RoadmapData | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // 单元格编辑状态
  const [editing, setEditing] = useState<{ price: string; month: string } | null>(null);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);

  // 添加行/列
  const [adding, setAdding] = useState<"price" | "month" | null>(null);
  const [addValue, setAddValue] = useState("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [meRes, dataRes] = await Promise.all([
          fetch("/api/me"),
          fetch("/api/roadmap"),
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

  const canEdit = me?.canEdit ?? false;
  const months = data?.months ?? [];
  const prices = data?.prices ?? [];

  /** 保存单元格(空值 = 清除) */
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

  async function addPrice() {
    const name = addValue.trim();
    if (!name) return;
    setData((d) =>
      d ? { ...d, prices: [...d.prices, name] } : d,
    );
    setAdding(null);
    setAddValue("");
  }

  async function addMonth() {
    const m = addValue.trim();
    if (!m) return;
    setData((d) =>
      d ? { ...d, months: [...d.months, m] } : d,
    );
    setAdding(null);
    setAddValue("");
  }

  if (loading) {
    return <div className="p-8 text-sm text-gray-500">加载中…</div>;
  }
  if (error) {
    return (
      <div className="p-8 text-sm text-red-500">
        {error} {me?.email ? `(${me.email})` : "(未登录)"}
      </div>
    );
  }

  return (
    <div className="p-8">
      <motion.header
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 140, damping: 20 }}
        className="mb-6 flex items-end justify-between"
      >
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900">
            Roadmap
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            纵向 Price · 横向 Year-Month · 单元格为项目名称
          </p>
        </div>
        <div className="flex items-center gap-3">
          {canEdit && (
            <>
              <button
                onClick={() => {
                  setAdding("price");
                  setAddValue("");
                }}
                className="rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                + 添加 Price
              </button>
              <button
                onClick={() => {
                  setAdding("month");
                  setAddValue("");
                }}
                className="rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                + 添加月份
              </button>
            </>
          )}
          {!canEdit && me?.email && (
            <span className="text-xs text-gray-400">只读模式</span>
          )}
        </div>
      </motion.header>

      {adding && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-gray-200 bg-white p-3">
          <span className="text-sm text-gray-600">
            {adding === "price" ? "新 Price 名称" : "新月份 (YYYY-MM)"}:
          </span>
          <input
            autoFocus
            value={addValue}
            onChange={(e) => setAddValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") (adding === "price" ? addPrice : addMonth)();
              if (e.key === "Escape") setAdding(null);
            }}
            className="flex-1 rounded-md border border-gray-200 px-2 py-1 text-sm outline-none focus:border-[#0a84ff]"
            placeholder={adding === "price" ? "例如: Bali_19" : "例如: 2025-01"}
          />
          <button
            onClick={adding === "price" ? addPrice : addMonth}
            className="rounded-md bg-[#0a84ff] px-3 py-1 text-sm font-medium text-white hover:bg-[#0071e3]"
          >
            添加
          </button>
          <button
            onClick={() => setAdding(null)}
            className="rounded-md px-2 py-1 text-sm text-gray-400 hover:text-gray-600"
          >
            取消
          </button>
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-sm">
        <table className="border-collapse text-sm">
          <thead>
            <tr>
              <th className="sticky left-0 z-10 border-b border-r border-gray-200 bg-gray-50 px-4 py-2.5 text-left font-medium text-gray-700">
                Price
              </th>
              {months.map((m) => (
                <th
                  key={m}
                  className="border-b border-gray-200 px-4 py-2.5 text-center font-medium text-gray-600"
                >
                  {m}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {prices.map((price) => (
              <tr key={price} className="group">
                <td className="sticky left-0 z-10 border-b border-r border-gray-200 bg-gray-50 px-4 py-2 font-medium text-gray-700">
                  {price}
                </td>
                {months.map((month) => {
                  const value = data?.cells[price]?.[month] ?? "";
                  const isEditing =
                    editing?.price === price && editing?.month === month;
                  return (
                    <td
                      key={month}
                      className={`relative border-b border-gray-200 px-2 py-1.5 text-center ${
                        canEdit ? "cursor-cell" : ""
                      }`}
                      onClick={() => {
                        if (!canEdit) return;
                        setEditing({ price, month });
                        setDraft(value);
                      }}
                    >
                      {isEditing ? (
                        <input
                          autoFocus
                          value={draft}
                          disabled={saving}
                          onChange={(e) => setDraft(e.target.value)}
                          onKeyDown={async (e) => {
                            if (e.key === "Enter") {
                              const ok = await saveCell(price, month, draft);
                              if (ok) setEditing(null);
                            }
                            if (e.key === "Escape") setEditing(null);
                          }}
                          onBlur={() => setEditing(null)}
                          className="w-28 rounded-md border border-[#0a84ff] px-2 py-1 text-center outline-none"
                        />
                      ) : (
                        <div className="group/cell relative flex items-center justify-center gap-1">
                          <span className={value ? "text-gray-800" : "text-gray-300"}>
                            {value || "—"}
                          </span>
                          {canEdit && value && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                deleteCell(price, month);
                              }}
                              title="删除此格数据"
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
            ))}
            {prices.length === 0 && (
              <tr>
                <td
                  colSpan={Math.max(2, months.length + 1)}
                  className="px-4 py-8 text-center text-gray-400"
                >
                  {canEdit ? "点击右上角“添加 Price”开始录入" : "暂无数据"}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {canEdit && (
        <p className="mt-3 text-xs text-gray-400">
          点击单元格录入项目名,Enter 保存到 Google Sheets;悬停已有数据可点击 × 删除。
        </p>
      )}
    </div>
  );
}
