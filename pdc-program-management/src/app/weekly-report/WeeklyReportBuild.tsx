import { useLayoutEffect, useRef, type RefObject } from "react";
import styles from "./report-build.module.css";

type Stop = { at: number; x: number; y: number; clip: string; lift?: boolean };
const hidden = "inset(0 100% 100% 0)";
const colors = ["#3570c9", "#8062ac", "#187e78", "#a8653e", "#52783e", "#a45176", "#49798b"];
type Target = HTMLElement | SVGGElement;
const ink = "[data-report-ink]";
const grid = 'table:not([role="presentation"])';
const trace = "[data-weekly-chart] g[data-series]";
const summaryText = "[data-summary-block] > strong, [data-weekly-summary] :is(p,h1,h2,h3,h4,h5,h6)";
const selector = [ink, grid, trace, summaryText, "[data-report-build]", "[data-weekly-banner]", "[data-weekly-chart]"].join(",");

// Measure the rendered lines, including wrapped rich text, so the pen follows the actual glyphs.
function writingStops(element: HTMLElement, box: DOMRect): Stop[] {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  const lines: { left: number; right: number; top: number; bottom: number }[] = [];
  while (walker.nextNode()) {
    if (!walker.currentNode.textContent?.trim()) continue;
    range.selectNodeContents(walker.currentNode);
    for (const rect of range.getClientRects()) {
      if (!rect.width || !rect.height) continue;
      const last = lines.at(-1);
      if (last && Math.abs(last.top - rect.top) < rect.height * 0.4) {
        last.left = Math.min(last.left, rect.left);
        last.right = Math.max(last.right, rect.right);
        last.bottom = Math.max(last.bottom, rect.bottom);
      } else lines.push({left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom});
    }
  }
  const total = lines.reduce((sum, line) => sum + line.right - line.left, 0);
  let length = 0;
  return lines.flatMap(line => {
    const top = Math.max(0, (line.top - box.top) / box.height);
    const bottom = Math.min(1, (line.bottom - box.top) / box.height);
    return [line.left, line.right].map((edge, index) => {
      if (index) length += line.right - line.left;
      const x = (edge - box.left) / box.width;
      return {at: length / total, x, y: (top + bottom) / 2,
        clip: `polygon(0 0,100% 0,100% ${top*100}%,${x*100}% ${top*100}%,${x*100}% ${bottom*100}%,0 ${bottom*100}%)`};
    });
  });
}
const drawStops: Stop[] = [
  {at:0, x:0, y:0, clip:hidden}, {at:1, x:1, y:1, clip:"inset(0 0% 0% 0)"},
];

// StageWeekTrend has one dot per valid reading. Its original dashed strokes and gaps
// stay intact while this clip and the cursor advance through the same SVG coordinates.
function trendStops(series: SVGGElement): Stop[] {
  const box = series.getBBox();
  const dots = Array.from(series.querySelectorAll("circle"));
  const point = (x: number, y: number): Stop => ({at:x,x,y,clip:`inset(0 ${(1-x)*100}% 0 0) fill-box`});
  const stops = dots.map((dot,i)=>({
    ...point((dot.cx.baseVal.value-box.x)/box.width,(dot.cy.baseVal.value-box.y)/box.height),
    lift:i>0 && dot.hasAttribute("data-series-start"),
  }));
  return [point(0,stops[0].y),...stops,point(1,stops[stops.length-1].y)];
}

const tourBudget = 15_000;
const bulletText = "[data-weekly-summary] ul > li > :is(p,h1,h2,h3,h4,h5,h6):first-child";
type Job = {
  el: Target; kind: "Write" | "Grid" | "Plot" | "Layout"; top: number; duration: number;
  travel: number; length: number; owner: Target | null; cell: HTMLTableCellElement | null;
  bullet: HTMLElement | null; start: number; end: number;
};
type Pan = {start:number; end:number; from:number; to:number};

// Plan in report coordinates first. The same clock then scales writing, drawing and scrolling together.
function schedule(jobs: Job[], viewport: HTMLElement) {
  const lanes = colors.map(()=>({until:0, jobs:[] as Job[]}));
  const pans: Pan[] = [];
  const height = viewport.clientHeight;
  let top = viewport.scrollTop, time = 0;
  function pan(to: number, always=false) {
    if (!always && Math.abs(to-top)<1) return;
    const end = time + Math.min(950, 350 + Math.abs(to-top)*.28);
    pans.push({start:time,end,from:top,to});
    time=end; top=to;
  }
  jobs.sort((a,b)=>a.top-b.top);
  for (let first=0; first<jobs.length;) {
    const y=jobs[first].top;
    if (y<top || y>top+height*.72) pan(Math.max(0,Math.min(viewport.scrollHeight-height,y-height*.17)));
    let end=first+1;
    while (end<jobs.length && jobs[end].top<top+height-12) end++;

    // Each visible table has its own queue. Rotate between them whenever a pen frees up.
    const groups = new Map<Target | null,Job[]>();
    for (const job of jobs.slice(first,end)) {
      const list=groups.get(job.owner);
      if (list) list.push(job); else groups.set(job.owner,[job]);
    }
    const readyAt = new Map<Target,number>();
    const turns = Array.from(groups,([owner,items])=>{
      if (owner instanceof HTMLTableElement) items.sort((a,b)=>{
        if (!a.cell || !b.cell) return Number(!!a.cell)-Number(!!b.cell);
        const rowA=a.cell.parentElement as HTMLTableRowElement, rowB=b.cell.parentElement as HTMLTableRowElement;
        // Start neighboring rows in different columns, then sweep across each row.
        const rank=(cell: HTMLTableCellElement,row: HTMLTableRowElement)=>
          (cell.cellIndex+row.cells.length-Math.floor(row.rowIndex%3*row.cells.length/3))%row.cells.length;
        return Math.floor(rowA.rowIndex/3)-Math.floor(rowB.rowIndex/3) ||
          rank(a.cell,rowA)-rank(b.cell,rowB) || rowA.rowIndex-rowB.rowIndex;
      });
      return {owner,items,index:0,last:-1};
    });
    for (let n=first;n<end;n++) {
      const lane=lanes.reduce((a,b)=>a.until<=b.until?a:b);
      const open=turns.filter(g=>g.index<g.items.length);
      const earliest=(owner:Target|null)=>Math.max(time,lane.until,owner?readyAt.get(owner)??0:0);
      const start=Math.min(...open.map(g=>earliest(g.owner)));
      const ready=open.filter(g=>earliest(g.owner)===start);
      const prose=ready.find(g=>!g.owner);
      const next=prose && ready.every(g=>g===prose || prose.items[prose.index].top<g.items[g.index].top)
        ? prose : ready.reduce((a,b)=>a.last<=b.last?a:b);
      const job=next.items[next.index++];
      job.start=start;
      lane.until=job.end=start+job.travel+job.duration;
      lane.jobs.push(job);
      next.last=n;
      if (next.owner===job.el) readyAt.set(job.el,job.end);
    }
    time=Math.max(...lanes.map(lane=>lane.until));
    first=end;
  }
  time+=240;
  pan(0,viewport.scrollHeight>height);
  return {lanes,pans,duration:time};
}

export function cloneWeeklyReport(preview: HTMLElement) {
  const copy = preview.cloneNode(true) as HTMLElement;
  for (const el of copy.querySelectorAll(`.${styles.pending}, .${styles.grid}, .${styles.bullet}`)) {
    el.classList.remove(styles.pending, styles.grid, styles.bullet);
    if (!el.classList.length) el.removeAttribute("class");
  }
  return copy;
}

export default function WeeklyReportBuild({preview,onFinish}: {preview: RefObject<HTMLDivElement | null>;onFinish:()=>void}) {
  const layer = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const sheet=preview.current, surface=layer.current;
    if (!sheet || !surface) return;
    const viewport=surface.closest<HTMLElement>('[aria-label="Report preview"]')!;
    const motion=window.matchMedia("(prefers-reduced-motion: reduce)");
    const finished=new WeakSet<Target>();
    const chartScrollers=new Map<HTMLElement,number>();
    const hands=Array.from(surface.children,node=>({
      pen:node.firstElementChild as HTMLElement, frame:node.lastElementChild as HTMLElement,
      mark:node.querySelector<SVGSVGElement>("[data-drawn-marker]")!,
      index:0, mask:null as Animation|null, stops:drawStops, x:0, y:0, fromX:0, fromY:0,
      chart:null as HTMLElement|null, radius:0, markerY:0, hollow:false,
    }));
    let plan: ReturnType<typeof schedule>|undefined;
    let start=0, deadline=0, scale=1, raf=0, panIndex=0, activePan=-1;
    let lastSelection: string|undefined, wasLoading=false;
    let interrupted: string|undefined;
    sheet.classList.add(styles.sheet);

    function clear(complete=false) {
      cancelAnimationFrame(raf);
      raf=0;
      for (const lane of plan?.lanes??[]) for (const job of lane.jobs) {
        job.el.classList.remove(styles.pending,styles.grid);
        job.bullet?.classList.remove(styles.bullet);
        if (complete) finished.add(job.el);
      }
      plan=undefined;
      delete surface!.dataset.playing;
      for (const hand of hands) {
        hand.mask?.cancel(); hand.mask=null; hand.index=0; hand.chart=null;
        hand.pen.style.opacity="0"; hand.frame.hidden=true; hand.mark.style.display="none";
      }
      for (const [el,left] of chartScrollers) el.scrollLeft=left;
      chartScrollers.clear();
    }
    function scan() {
      const selection=sheet!.dataset.buildSelection, loading=sheet!.hasAttribute("data-build-loading");
      if (!plan || selection!==lastSelection || (wasLoading && !loading)) deadline=performance.now()+tourBudget;
      lastSelection=selection; wasLoading=loading;
      clear();
      if (interrupted!==selection) interrupted=undefined;
      if (motion.matches || interrupted===selection) {
        sheet!.querySelectorAll<Target>(selector).forEach(el=>finished.add(el));
        onFinish();
        return;
      }
      const bounds=viewport.getBoundingClientRect();
      const jobs:Job[]=[];
      for (const el of sheet!.querySelectorAll<Target>(selector)) {
        if (finished.has(el)) continue;
        const rect=el.getBoundingClientRect();
        if (!rect.width || !rect.height) continue;
        const cell=el.matches(ink)?el.closest("th,td") as HTMLTableCellElement:null;
        const table=el.matches(grid), series=el instanceof SVGGElement;
        if (series && !el.querySelector("circle")) continue;
        const chart=el.hasAttribute("data-weekly-chart");
        const writing=!series && (!!cell || el.dataset.reportBuild==="write" || el.matches(summaryText));
        const bullet=el.matches(bulletText)?el.parentElement:null;
        const length=el.textContent?.trim().length??0;
        const duration=cell?Math.min(410,180+length*9):series?1300+Math.min(1550,el.childElementCount*35):
          table?680:chart?380:writing?Math.min(4600,470+length*15)+(bullet?310:0):1120;
        const owner=cell?el.closest<HTMLTableElement>(grid):series?el.closest<HTMLElement>("[data-weekly-chart]"):table||chart?el:null;
        jobs.push({el,kind:series?"Plot":table?"Grid":writing?"Write":"Layout", owner,cell,bullet,length,duration,
          travel:cell?55:155,top:rect.top-bounds.top+viewport.scrollTop,start:0,end:0});
      }
      if (!jobs.length) { onFinish(); return; }
      plan=schedule(jobs,viewport);
      for (const job of jobs) {
        job.el.classList.add(styles.pending);
        job.bullet?.classList.add(styles.bullet);
      }
      panIndex=0; activePan=-1;
      start=performance.now();
      // Include measurement, the final browser paint and the return trip in the 15-second budget.
      scale=Math.max(1,plan.duration/Math.max(1,deadline-start-180));
      surface!.dataset.playing="true";
      raf=requestAnimationFrame(tick);
    }
    function tick(now:number) {
      if (!plan) return;
      const time=(now-start)*scale;
      while (panIndex<plan.pans.length && time>=plan.pans[panIndex].start) {
        const pan=plan.pans[panIndex];
        if (activePan!==panIndex) { pan.from=viewport.scrollTop; activePan=panIndex; }
        const t=Math.min(1,(time-pan.start)/(pan.end-pan.start));
        viewport.scrollTop=pan.from+(pan.to-pan.from)*t*t*(3-2*t);
        if (t<1) break;
        panIndex++;
      }
      if (time>=plan.duration) { clear(true); onFinish(); return; }
      const origin=surface!.getBoundingClientRect(), bounds=viewport.getBoundingClientRect();
      let penBottom=Infinity;
      hands.forEach((hand,i)=>{
        const jobs=plan!.lanes[i].jobs;
        while (hand.index<jobs.length && time>=jobs[hand.index].end) {
          const job=jobs[hand.index++];
          job.el.classList.remove(styles.pending);
          job.bullet?.classList.remove(styles.bullet);
          finished.add(job.el);
          hand.mask?.cancel(); hand.mask=null; hand.chart=null;
          hand.pen.style.opacity="0"; hand.frame.hidden=true; hand.mark.style.display="none";
        }
        const job=jobs[hand.index];
        if (!job || time<job.start) return;
        const {el,kind,bullet}=job, rect=el.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const left=rect.left-origin.left, top=rect.top-origin.top;
        const height=kind==="Grid"?Math.min(rect.height,bounds.height*.68):rect.height;
        if (!hand.mask) {
          let stops=kind==="Plot"?trendStops(el as SVGGElement):kind==="Write"?writingStops(el as HTMLElement,rect):drawStops;
          if (!stops.length) stops=drawStops;
          if (kind==="Grid") {
            el.classList.add(styles.grid);
            const header=Math.min(.85,((el as HTMLTableElement).rows[0]?.getBoundingClientRect().height??0)/rect.height);
            stops=[drawStops[0],{at:.42,x:1,y:header,clip:`inset(0 0% ${(1-header)*100}% 0)`},drawStops[1]];
          }
          hand.stops=stops;
          hand.mask=el.animate(stops.map(s=>({clipPath:s.clip,offset:s.at})),{duration:job.duration,fill:"both"});
          hand.mask.pause();
          el.classList.remove(styles.pending);
          if (bullet) {
            const css=getComputedStyle(bullet), size=parseFloat(css.fontSize);
            hand.radius=size*.17; hand.markerY=parseFloat(css.lineHeight)/2;
            hand.hollow=css.listStyleType==="circle";
            hand.mark.dataset.drawnMarker=css.listStyleType;
            hand.mark.style.color=css.color;
            hand.mark.style.width=hand.mark.style.height=(hand.radius*2+2)+"px";
            hand.mark.firstElementChild!.setAttribute("d",css.listStyleType==="square"?
              "M5 1H9V9H1V1H5":"M5 1a4 4 0 1 1 0 8a4 4 0 1 1 0-8");
          }
          const x=left+rect.width*stops[0].x,y=top+height*stops[0].y;
          const nearby=hand.x!==0 && Math.abs(hand.y-y)<bounds.height*.7 && Math.abs(hand.x-x)<bounds.width*.7;
          hand.fromX=nearby?hand.x:x+36; hand.fromY=nearby?hand.y:y+12;
          hand.chart=kind==="Plot"?el.closest<HTMLElement>(".overflow-x-auto"):null;
          if (hand.chart && !chartScrollers.has(hand.chart)) chartScrollers.set(hand.chart,hand.chart.scrollLeft);
        }
        const elapsed=time-job.start;
        const markerTime=bullet?310:0;
        const progress=Math.max(0,(elapsed-job.travel-markerTime)/(job.duration-markerTime));
        const steps=Math.max(8,job.length);
        const p=kind==="Write"?Math.floor(progress*steps)/steps:progress*progress*(3-2*progress);
        hand.mask.currentTime=job.duration*p;
        const stops=hand.stops;
        const next=stops.findIndex(s=>s.at>p);
        const b=stops[next<0?stops.length-1:next], a=stops[Math.max(0,(next<0?stops.length-1:next)-1)];
        const t=b.at>a.at?(p-a.at)/(b.at-a.at):0;
        let destX=left+rect.width*(a.x+(b.x-a.x)*t),destY=top+height*(a.y+(b.y-a.y)*t);
        const drawing=bullet && elapsed<job.travel+markerTime;
        if (drawing) {
          const arc=Math.max(0,(elapsed-job.travel)/markerTime),r=hand.radius;
          const cx=left-r*5.5, cy=top+hand.markerY;
          hand.mark.style.display=elapsed<job.travel?"none":"block";
          hand.mark.style.transform=`translate3d(${cx-r-1}px,${cy-r-1}px,0)`;
          const path=hand.mark.firstElementChild as SVGPathElement;
          path.style.strokeDashoffset=String(1-arc);
          path.style.fillOpacity=hand.hollow?"0":String(Math.max(0,(arc-.6)/.4));
          const point=path.getPointAtLength(path.getTotalLength()*arc);
          destX=cx+(point.x-5)*(r+1)/5; destY=cy+(point.y-5)*(r+1)/5;
        } else if (bullet) {
          hand.mark.style.display="none"; bullet.classList.remove(styles.bullet);
        }
        const travel=1-Math.pow(1-Math.min(1,elapsed/job.travel),3);
        hand.x=hand.fromX+travel*(destX-hand.fromX); hand.y=hand.fromY+travel*(destY-hand.fromY);
        hand.pen.dataset.action=drawing?"Draw":kind;
        hand.pen.style.opacity=hand.chart && b.lift && t>.02 && t<.98?"0":"1";
        hand.pen.style.transform=`translate3d(${hand.x}px,${hand.y}px,0)`;
        hand.frame.hidden=kind==="Write" || kind==="Plot" || elapsed<job.travel;
        if (!hand.frame.hidden) Object.assign(hand.frame.style,{left:left+"px",top:top+"px",width:rect.width*p+"px",height:height*p+"px"});
        if (hand.chart) {
          const overflow=origin.left+hand.x-hand.chart.getBoundingClientRect().right+18;
          if (overflow>0) hand.chart.scrollLeft+=overflow;
        }
        penBottom=Math.min(penBottom,origin.top+hand.y);
      });
      // Keep the writing point visible even when one rich-text paragraph spans a whole screen.
      if (penBottom>bounds.bottom && Number.isFinite(penBottom)) viewport.scrollTop+=penBottom-bounds.bottom+12;
      raf=requestAnimationFrame(tick);
    }
    function interrupt() {
      if (plan) { interrupted=sheet!.dataset.buildSelection; clear(true); onFinish(); }
    }
    function onKey(event:KeyboardEvent) {
      if (["ArrowUp","ArrowDown","PageUp","PageDown","Home","End"," "].includes(event.key)) interrupt();
    }
    const reduce=()=>{ if (motion.matches) {clear(true);onFinish();} };
    if (!motion.matches) viewport.scrollTop=0;
    scan();
    const observer=new MutationObserver(scan);
    observer.observe(sheet,{childList:true,subtree:true,attributes:true,attributeFilter:["data-build-loading","data-build-selection"]});
    viewport.addEventListener("wheel",interrupt,{passive:true});
    viewport.addEventListener("touchmove",interrupt,{passive:true});
    viewport.addEventListener("keydown",onKey);
    motion.addEventListener("change",reduce);
    return ()=>{
      observer.disconnect();
      motion.removeEventListener("change",reduce);
      viewport.removeEventListener("wheel",interrupt);
      viewport.removeEventListener("touchmove",interrupt);
      viewport.removeEventListener("keydown",onKey);
      clear();
      sheet.classList.remove(styles.sheet);
    };
  },[preview,onFinish]);
  return <div ref={layer} aria-hidden="true" className={styles.layer}>
    {colors.map(color=><div key={color} style={{color}}>
      <div className={styles.pen}><svg viewBox="0 0 24 28" width="21" height="25">
        <path d="M2 2.2 21 15l-9 .8-4.3 8.4Z" fill="currentColor" stroke="white" strokeWidth="1.6" strokeLinejoin="round"/>
      </svg></div>
      <svg data-drawn-marker="" className={styles.marker} viewBox="0 0 10 10"><path pathLength="1"
        strokeDasharray="1" stroke="currentColor" strokeWidth="1.3" fill="currentColor"/></svg>
      <div hidden className={styles.frame}/>
    </div>)}
  </div>;
}
