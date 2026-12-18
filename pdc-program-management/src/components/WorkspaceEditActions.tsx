type Props = {
  editing: boolean;
  busy: boolean;
  count: number;
  onPrimary: () => void;
  onDiscard: () => void;
  actions?: {label:string; run:()=>void}[];
  pendingLabel?: string;
  discardLabel?: string;
  showCancelWhenClean?: boolean;
};

export default function WorkspaceEditActions({editing,busy,count,onPrimary,onDiscard,actions=[],pendingLabel,discardLabel="Cancel",showCancelWhenClean=false}:Props) {
  return <div role="group" aria-label="Edit actions" className="workspace-floating-actions flex max-w-[calc(100vw-56px)] flex-wrap items-center justify-end gap-2">
    {editing && count>0 &&
      <span aria-live="polite" className="flex h-9 items-center rounded-full bg-amber-100 px-3 text-[12px] font-semibold text-amber-800 shadow-[0_8px_24px_-8px_rgba(217,119,6,0.45)]">{pendingLabel??(count+" unsaved")}</span>
    }
    {editing && (showCancelWhenClean || count>0) &&
      <button type="button" disabled={busy} onClick={onDiscard} className="flex h-9 items-center rounded-full bg-white px-3 text-[12px] font-semibold text-[#6B7280] shadow-[0_8px_24px_-8px_rgba(15,23,42,0.18)] transition-colors hover:bg-black/5">{discardLabel}</button>}
    {editing && actions.map(({label,run})=><button type="button" key={label} disabled={busy} onClick={run} className="flex h-12 items-center rounded-full bg-white px-5 text-[13.5px] font-semibold text-[#0B1220] shadow-[0_12px_30px_-8px_rgba(15,23,42,0.25)] transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.98]">{label}</button>)}
    <button type="button" disabled={busy} onClick={onPrimary} className={`flex h-12 items-center gap-2 rounded-full px-6 text-[14px] font-semibold text-white shadow-[0_12px_30px_-8px_rgba(15,23,42,0.35)] transition-all duration-200 hover:-translate-y-0.5 disabled:opacity-60 ${editing?"bg-[#0B1220] hover:bg-[#1F2937]":"bg-[#2563EB] hover:bg-[#1d4ed8]"}`}>
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={editing?"M5 13l4 4L19 7":"M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"}/></svg>
      {editing?(count?`Save (${count})`:"Save"):"Edit"}
    </button>
  </div>;
}
