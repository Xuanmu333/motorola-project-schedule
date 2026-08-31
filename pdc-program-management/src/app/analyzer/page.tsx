"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Check,
  CircleNotch,
  Database,
  FileArrowUp,
  Flask,
} from "@phosphor-icons/react";

type DataRecord = Record<string, string | number | boolean | null>;
type FieldSummary = {
  name: string;
  type: "number" | "text";
  missing: number;
  unique: number;
  mean?: number | null;
  median?: number | null;
  min?: number | null;
  max?: number | null;
  topValues?: { value: string; count: number }[];
};
type AnalysisResult = { rows: number; columns: FieldSummary[] };
type ModelResult = {
  task: "classification" | "regression";
  target: string;
  features: string[];
  trainRows: number;
  testRows: number;
  metrics: Record<string, number>;
};

const SAMPLE_RECORDS: DataRecord[] = Array.from({ length: 36 }, (_, index) => {
  const families = ["Moto G", "Moto Edge", "Razr"];
  const teams = ["ODM", "ID", "Core"];
  const family = families[index % families.length];
  const price = [399, 599, 899][index % 3] + (index % 4) * 25;
  return {
    Project: `Sample_${String(index + 1).padStart(2, "0")}`,
    ProductFamily: family,
    DesignTeam: teams[index % teams.length],
    LaunchYear: 2025 + (index % 3),
    Price: price,
    ScheduleGap: (index % 9) - 3,
    Risk: index % 7 === 0 ? "High" : index % 4 === 0 ? "Middle" : "On Track",
  };
});

function parseCsvLine(line: string) {
  const values: string[] = [];
  let value = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char === '"' && quoted && line[index + 1] === '"') {
      value += '"';
      index += 1;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (char === "," && !quoted) {
      values.push(value.trim());
      value = "";
    } else {
      value += char;
    }
  }
  values.push(value.trim());
  return values;
}

function typedValue(value: string): string | number | null {
  if (!value) return null;
  const number = Number(value);
  return Number.isFinite(number) && value.trim() !== "" ? number : value;
}

function parseCsv(text: string): DataRecord[] {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((line) => line.trim());
  if (lines.length < 2) throw new Error("CSV needs a header and at least one data row");
  const headers = parseCsvLine(lines[0]);
  return lines.slice(1, 10_001).map((line) => {
    const values = parseCsvLine(line);
    return Object.fromEntries(headers.map((header, index) => [header, typedValue(values[index] ?? "")]));
  });
}

function formatMetric(value: number) {
  return Math.abs(value) < 1 ? value.toFixed(3) : value.toLocaleString(undefined, { maximumFractionDigits: 3 });
}

export default function AnalyzerPage() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [serviceOnline, setServiceOnline] = useState<boolean | null>(null);
  const [records, setRecords] = useState<DataRecord[]>(SAMPLE_RECORDS);
  const [datasetName, setDatasetName] = useState("PDC sample dataset");
  const [mode, setMode] = useState<"explore" | "model">("explore");
  const [target, setTarget] = useState("Risk");
  const [features, setFeatures] = useState<string[]>(["ProductFamily", "DesignTeam", "Price", "ScheduleGap"]);
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [model, setModel] = useState<ModelResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const columns = useMemo(() => Object.keys(records[0] ?? {}), [records]);
  const displayFields: FieldSummary[] = analysis?.columns ?? columns.map((name) => ({
    name,
    type: "text",
    missing: records.filter((row) => row[name] == null).length,
    unique: new Set(records.map((row) => row[name])).size,
  }));

  useEffect(() => {
    fetch("/api/analyzer", { cache: "no-store" })
      .then((response) => setServiceOnline(response.ok))
      .catch(() => setServiceOnline(false));
  }, []);

  async function callAnalyzer(action: "descriptive" | "train", payload: unknown) {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/analyzer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, payload }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) throw new Error(result?.error ?? "Analysis failed");
      setServiceOnline(true);
      return result;
    } catch (requestError) {
      setServiceOnline(false);
      setError(requestError instanceof Error ? requestError.message : "Analysis failed");
      return null;
    } finally {
      setLoading(false);
    }
  }

  async function runAnalysis() {
    if (mode === "explore") {
      const result = await callAnalyzer("descriptive", { records });
      if (result) setAnalysis(result as AnalysisResult);
      return;
    }
    if (!target || features.length === 0) {
      setError("Choose one target and at least one feature");
      return;
    }
    const result = await callAnalyzer("train", { records, target, features, task: "auto" });
    if (result) setModel(result as ModelResult);
  }

  async function loadFile(file: File) {
    setError(null);
    try {
      const text = await file.text();
      const parsed = file.name.toLowerCase().endsWith(".json")
        ? JSON.parse(text)
        : parseCsv(text);
      if (!Array.isArray(parsed) || parsed.length === 0 || typeof parsed[0] !== "object") {
        throw new Error("Use a CSV file or a JSON array of table rows");
      }
      const nextRecords = parsed.slice(0, 10_000) as DataRecord[];
      const nextColumns = Object.keys(nextRecords[0] ?? {});
      setRecords(nextRecords);
      setDatasetName(file.name);
      setTarget(nextColumns.at(-1) ?? "");
      setFeatures(nextColumns.slice(0, Math.max(1, nextColumns.length - 1)));
      setAnalysis(null);
      setModel(null);
    } catch (fileError) {
      setError(fileError instanceof Error ? fileError.message : "Could not read the file");
    }
  }

  return (
    <div className="min-h-[calc(100vh-72px)] bg-[#F4F6FA] p-4 sm:p-6">
      <section className="mx-auto min-h-[calc(100vh-120px)] max-w-[1880px] overflow-hidden rounded-[30px] border border-black/[0.05] bg-white shadow-[0_22px_60px_-44px_rgba(11,18,32,0.28)]">
        <header className="flex min-h-[76px] flex-col gap-4 border-b border-black/[0.06] px-6 py-4 lg:flex-row lg:items-center lg:justify-between lg:px-8">
          <nav aria-label="Analyzer sections" className="flex items-center gap-2">
            {([{"id":"explore","label":"Overview","subtitle":"Dataset profile"},{"id":"model","label":"Model Lab","subtitle":"Machine learning"}] as const).map((item) => {
              const active = mode === item.id;
              return (
                <button key={item.id} type="button" onClick={() => setMode(item.id)} className={`relative min-w-[150px] rounded-xl px-4 py-2.5 text-left transition-colors active:scale-[0.98] ${active ? "text-[#0B1220]" : "text-[#8A96A9] hover:bg-black/[0.025] hover:text-[#40506B]"}`}>
                  {active && <motion.span layoutId="analyzer-section-tab" className="absolute inset-0 rounded-xl bg-[#F1F4F9]" transition={{ type: "spring", stiffness: 500, damping: 42 }} />}
                  <span className="relative z-10 block text-[13px] font-semibold">{item.label}</span>
                  <span className="relative z-10 mt-0.5 block text-[10px] font-medium text-[#96A0B2]">{item.subtitle}</span>
                </button>
              );
            })}
          </nav>
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-2 rounded-full border border-black/[0.06] bg-[#F7F9FC] px-3 py-2 text-[12px] text-[#5C6B82]">
              <span className={`h-2 w-2 rounded-full ${serviceOnline ? "bg-[#20B26B]" : serviceOnline === false ? "bg-[#E9A23B]" : "bg-[#AAB3C2]"}`} />
              {serviceOnline ? "Python service online" : serviceOnline === false ? "Python service setup required" : "Checking service"}
            </span>
            <input ref={fileRef} type="file" accept=".csv,.json,text/csv,application/json" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file) void loadFile(file); event.currentTarget.value = ""; }} />
            <button type="button" onClick={() => fileRef.current?.click()} className="flex items-center gap-2 rounded-full bg-[#0B1220] px-4 py-2.5 text-[13px] font-medium text-white shadow-sm transition-transform hover:-translate-y-0.5">
              <FileArrowUp size={17} /> Import table
            </button>
          </div>
        </header>

        <div className="px-6 pb-7 pt-6 lg:px-8">
          <div className="flex flex-col gap-4 border-b border-black/[0.05] pb-6 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#0066FF]">Data intelligence</p>
              <h1 className="mt-2 text-[27px] font-semibold tracking-[-0.035em] text-[#0B1220]">Analysis workspace</h1>
              <p className="mt-2 max-w-[680px] text-[13px] leading-6 text-[#718096]">Explore table structure, review data quality, and run a baseline machine-learning experiment.</p>
            </div>
            <div className="rounded-full bg-[#F4F6FA] px-3 py-2 text-[11px] font-medium text-[#718096]">CSV · JSON · up to 10,000 rows</div>
          </div>

          <div className="mt-6 grid gap-5 xl:grid-cols-[320px_minmax(0,1fr)]">
          <aside className="rounded-[22px] border border-black/[0.06] bg-[#FBFCFE] p-5">
            <div className="flex items-center gap-3">
              <div className="grid h-10 w-10 place-items-center rounded-2xl bg-[#0066FF]/[0.08] text-[#0066FF]"><Database size={20} weight="fill" /></div>
              <div className="min-w-0"><p className="truncate text-[14px] font-semibold text-[#0B1220]">{datasetName}</p><p className="mt-0.5 text-[11px] text-[#8A96A9]">{records.length.toLocaleString()} rows · {columns.length} columns</p></div>
            </div>
            {mode === "model" && <div className="mt-5 space-y-4">
              <label className="block"><span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#8A96A9]">Target</span><select value={target} onChange={(event) => { setTarget(event.target.value); setFeatures((current) => current.filter((name) => name !== event.target.value)); }} className="mt-2 h-10 w-full rounded-xl border border-black/[0.08] bg-white px-3 text-[13px] text-[#24334D] outline-none focus:border-[#0066FF]/40">{columns.map((name) => <option key={name}>{name}</option>)}</select></label>
              <div><p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#8A96A9]">Features</p><div className="mt-2 max-h-[270px] space-y-1 overflow-y-auto pr-1">{columns.filter((name) => name !== target).map((name) => { const selected = features.includes(name); return <button key={name} type="button" onClick={() => setFeatures((current) => selected ? current.filter((item) => item !== name) : [...current, name])} className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-[12px] transition-colors ${selected ? "bg-[#EEF5FF] text-[#075CD8]" : "text-[#52627B] hover:bg-[#F5F7FA]"}`}><span className="truncate">{name}</span><span className={`grid h-5 w-5 place-items-center rounded-md border ${selected ? "border-[#0066FF] bg-[#0066FF] text-white" : "border-black/[0.1] bg-white"}`}>{selected && <Check size={12} weight="bold" />}</span></button>; })}</div></div>
            </div>}

            <button type="button" disabled={loading || records.length === 0} onClick={() => void runAnalysis()} className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0B1220] px-4 py-3 text-[13px] font-medium text-white transition-transform hover:-translate-y-0.5 disabled:translate-y-0 disabled:opacity-50">
              {loading ? <CircleNotch className="animate-spin" size={17} /> : <ArrowRight size={17} weight="bold" />} {mode === "explore" ? "Analyze dataset" : "Train model"}
            </button>
            {error && <p className="mt-3 rounded-xl bg-[#FFF2F1] px-3 py-2.5 text-[11px] leading-5 text-[#B84045]">{error}</p>}
          </aside>

          <main className="min-w-0 rounded-[22px] border border-black/[0.06] bg-white p-6">
            {mode === "explore" ? <>
              <div className="flex items-end justify-between gap-4"><div><p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#0066FF]">Dataset profile</p><h2 className="mt-2 text-[23px] font-semibold tracking-[-0.025em] text-[#0B1220]">Fields and data quality</h2></div><p className="text-[12px] text-[#8A96A9]">Run analysis to calculate the complete profile.</p></div>
              <div className="mt-6 overflow-hidden rounded-[20px] border border-black/[0.06]">
                <div className="grid grid-cols-[minmax(150px,1.4fr)_100px_100px_100px_minmax(180px,1fr)] bg-[#F7F9FC] px-4 py-3 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#8A96A9]"><span>Field</span><span>Type</span><span>Missing</span><span>Unique</span><span>Signal</span></div>
                <div className="max-h-[530px] divide-y divide-black/[0.05] overflow-y-auto">{displayFields.map((field, index) => <motion.div key={field.name} initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(index * 0.025, 0.2) }} className="grid grid-cols-[minmax(150px,1.4fr)_100px_100px_100px_minmax(180px,1fr)] items-center px-4 py-3 text-[12px] text-[#52627B]"><span className="truncate font-medium text-[#19263C]">{field.name}</span><span>{field.type}</span><span>{field.missing}</span><span>{field.unique}</span><span className="truncate text-[#718096]">{field.type === "number" && field.mean != null ? `Avg ${formatMetric(field.mean)} · ${formatMetric(field.min ?? 0)}–${formatMetric(field.max ?? 0)}` : field.topValues?.slice(0, 2).map((item) => `${item.value} ${item.count}`).join(" · ") || "—"}</span></motion.div>)}</div>
              </div>
            </> : <>
              <div><p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#0066FF]">Machine learning</p><h2 className="mt-2 text-[23px] font-semibold tracking-[-0.025em] text-[#0B1220]">Baseline model</h2><p className="mt-2 text-[13px] text-[#718096]">Analyzer automatically selects classification or regression from the target field.</p></div>
              {model ? <div className="mt-7"><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{Object.entries(model.metrics).map(([name, value]) => <div key={name} className="rounded-[20px] border border-black/[0.06] bg-[#F8FAFD] p-5"><p className="text-[10px] font-semibold uppercase tracking-[0.13em] text-[#8A96A9]">{name}</p><p className="mt-3 text-[28px] font-semibold tracking-[-0.04em] text-[#0B1220]">{formatMetric(value)}</p></div>)}<div className="rounded-[20px] border border-black/[0.06] bg-[#F8FAFD] p-5"><p className="text-[10px] font-semibold uppercase tracking-[0.13em] text-[#8A96A9]">Task</p><p className="mt-3 text-[18px] font-semibold capitalize text-[#0B1220]">{model.task}</p></div><div className="rounded-[20px] border border-black/[0.06] bg-[#F8FAFD] p-5"><p className="text-[10px] font-semibold uppercase tracking-[0.13em] text-[#8A96A9]">Test rows</p><p className="mt-3 text-[28px] font-semibold tracking-[-0.04em] text-[#0B1220]">{model.testRows}</p></div></div><div className="mt-5 rounded-[22px] border border-[#0066FF]/10 bg-[#F4F8FF] p-5"><p className="text-[12px] font-semibold text-[#0B1220]">Model contract</p><p className="mt-2 text-[12px] leading-6 text-[#62728A]">Predict <strong>{model.target}</strong> from {model.features.join(", ")}. This is a baseline result for exploration, not a production decision model.</p></div></div> : <div className="mt-12 grid min-h-[370px] place-items-center rounded-[24px] border border-dashed border-black/[0.1] bg-[#FBFCFE]"><div className="max-w-[390px] text-center"><div className="mx-auto grid h-14 w-14 place-items-center rounded-[20px] bg-[#0066FF]/[0.08] text-[#0066FF]"><Flask size={27} weight="fill" /></div><h3 className="mt-5 text-[17px] font-semibold text-[#0B1220]">Configure a baseline experiment</h3><p className="mt-2 text-[12px] leading-5 text-[#718096]">Choose the result you want to predict, select its input fields, then train the first model.</p></div></div>}
            </>}
          </main>
          </div>
        </div>
      </section>
    </div>
  );
}
