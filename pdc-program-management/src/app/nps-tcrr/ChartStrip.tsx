import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { chartOffsets, chartWindow } from "./chart-window";

type Props<T> = {
  rows: T[];
  groupWidth: (row: T, viewport: number) => number;
  children: (row: T, index: number, minWidth: number) => ReactNode;
};

export default function ChartStrip<T>({ rows, groupWidth, children }: Props<T>) {
  const strip = useRef<HTMLDivElement>(null);
  const [range, setRange] = useState({start:0, end:0, before:0, after:0, width:0});

  useLayoutEffect(() => {
    const el = strip.current!;
    let width = -1;
    let offsets = [0];
    let previous: ReturnType<typeof chartWindow> | undefined;
    function update() {
      if (width !== el.clientWidth) {
        width = el.clientWidth;
        offsets = chartOffsets(rows.map(row => groupWidth(row, width)));
        previous = undefined;
      }
      const next = chartWindow(offsets, el.scrollLeft, width);
      if (previous?.start === next.start && previous.end === next.end) return;
      previous = next;
      setRange({...next, width});
    }
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    el.addEventListener("scroll", update, {passive:true});
    return () => {
      observer.disconnect();
      el.removeEventListener("scroll", update);
    };
  }, [rows, groupWidth]);

  return <div ref={strip} className="flex min-w-0 flex-1 snap-x overflow-x-auto pb-1 [scrollbar-width:thin]">
    {range.before > 0 && <div aria-hidden="true" className="shrink-0" style={{width:range.before}}/>}
    {rows.slice(range.start, range.end).map((row,i) => children(row, range.start+i, groupWidth(row, range.width)))}
    {range.after > 0 && <div aria-hidden="true" className="shrink-0" style={{width:range.after}}/>}
  </div>;
}
