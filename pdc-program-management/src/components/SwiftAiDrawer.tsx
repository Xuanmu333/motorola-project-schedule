"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowClockwise, ArrowSquareOut, X } from "@phosphor-icons/react";
import { swiftIntegration } from "@/lib/page-integrations";
import useSwiftAiHover from "./useSwiftAiHover";

const action = "apple-tooltip-trigger grid size-9 place-items-center rounded-full text-[#718099] hover:bg-[#f2f4f7] hover:text-[#0b1220] focus-visible:outline-2 focus-visible:outline-[#7297ce]";

export default function SwiftAiDrawer() {
  const { enabled } = useSwiftAiHover();
  const [state, setState] = useState<"idle" | "open" | "closed">("idle");
  const [revision, setRevision] = useState(0);
  const previousFocus = useRef<HTMLElement | null>(null);
  const panel = useRef<HTMLElement>(null);
  const open = state === "open";

  function show() {
    previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setState("open");
  }

  function close() {
    setState("closed");
  }

  useEffect(() => {
    if (!open) return;
    panel.current?.focus({ preventScroll: true });
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.stopPropagation();
        close();
      }
    }
    document.addEventListener("keydown", onKeyDown, true);
    const target = previousFocus.current;
    return () => {
      document.removeEventListener("keydown", onKeyDown, true);
      target?.focus({ preventScroll: true });
    };
  }, [open]);

  return (
    <div className={`pointer-events-none fixed inset-x-0 bottom-0 top-[72px] overflow-hidden ${open ? "z-50" : "z-30"}`}>
      <button
        type="button" aria-label="Open Swift AI" aria-controls="swift-ai-panel" aria-expanded={open}
        inert={open} onClick={show}
        onPointerMove={event => {
          if (enabled && event.pointerType === "mouse" && event.buttons === 0) show();
        }}
        className="pointer-events-auto absolute inset-y-0 right-0 w-2 bg-transparent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#7297ce]"
      />
      {open && <div className="pointer-events-auto absolute inset-0" onClick={close} />}
      <aside
        ref={panel} tabIndex={-1} id="swift-ai-panel" aria-label="Swift AI" inert={!open}
        className={`pointer-events-auto absolute inset-y-0 right-0 flex w-3/4 flex-col bg-white outline-none motion-safe:transition-transform motion-safe:duration-250 ${open ? "translate-x-0 shadow-[-20px_0_60px_-20px_rgba(15,23,42,0.25)] ease-out" : "translate-x-full ease-in"}`}
      >
        <div className="flex justify-end border-b border-black/[0.06] px-2 py-1">
          <button type="button" className={action} aria-label="Refresh conversation" data-tooltip="Refresh conversation" onClick={() => setRevision(n => n + 1)}>
            <ArrowClockwise size={16} />
          </button>
          <a className={action} href={swiftIntegration.url} target="_blank" rel="noopener noreferrer" aria-label="Open in new tab" data-tooltip="Open in new tab" data-tooltip-align="end">
            <ArrowSquareOut size={16} />
          </a>
          <button type="button" className={action} aria-label="Close assistant" data-tooltip="Close assistant" data-tooltip-align="end" onClick={close}>
            <X size={16} />
          </button>
        </div>
        {state !== "idle" && (
          <iframe key={revision} src={swiftIntegration.url} title="Swift AI conversation"
            allow="clipboard-write; microphone; camera; fullscreen; display-capture; unload"
            className="min-h-0 w-full flex-1 border-0" />
        )}
      </aside>
    </div>
  );
}
