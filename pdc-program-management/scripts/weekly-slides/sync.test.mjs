import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { createHash } from "node:crypto";
import { softwarePoints } from "./software.mjs";

const script=["ProgramPage.gs","Sync.gs"].map(f=>readFileSync(new URL(f,import.meta.url),"utf8")).join("\n");
function environment() {
  const files=[],properties=new Map(),timers=new Map();let created=0,fail=true;
  const state={getProperty:k=>properties.get(k),setProperty:(k,v)=>properties.set(k,v),
    setProperties:o=>Object.entries(o).forEach(([k,v])=>properties.set(k,v)),deleteProperty:k=>properties.delete(k)};
  const clock={getProjectTriggers:()=>Array.from(timers.keys()),deleteTrigger:t=>timers.delete(t),
    newTrigger:name=>({timeBased:()=>({after:delay=>({create:()=>timers.set({getHandlerFunction:()=>name},delay/60000)})})})};
  const ctx=vm.createContext({console:{info(){},warn(){}},WEEKLY_CONFIG:{folder:"test"},SLIDE_TEMPLATE:"",ScriptApp:clock,
    PropertiesService:{getScriptProperties:()=>state},LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})},
    SlideModel:{renderPage:p=>({elements:p.project_name,notes:""})},
    Utilities:{computeDigest:(_,s)=>createHash("sha256").update(s).digest(),base64EncodeWebSafe:b=>b.toString("base64url"),
      DigestAlgorithm:{SHA_256:1},Charset:{UTF_8:1},unzip:()=>[],newBlob(){},base64Decode(){},zip:()=>({setContentType(){}})},
    Drive:{Files:{list:()=>({files}),create:meta=>{
      if(fail && meta.name.startsWith("Second"))throw Error("service unavailable");
      const f={...meta,id:String(++created)};files.push(f);return f;
    },update:(meta,id)=>{const f=files.find(f=>f.id===id);return Object.assign(f,meta);}}}});
  vm.runInContext(script,ctx);
  ctx.readProgramSources=()=>({projects:["First","Second"].map(s=>({project_id:s,project_name:s})),build:p=>p});
  return {ctx,files,timers,properties,recover:()=>{fail=false;}};
}
test("an old recurring whole-folder trigger migrates to the queue without starting another full scan",()=>{
  const e=environment(),calls=[];
  e.ctx.installDeckQueue=()=>calls.push("install");e.ctx.processPendingDecks=()=>calls.push("drain");
  e.ctx.syncWeeklyWorkbooks({triggerUid:"legacy"});
  assert.deepEqual(calls,["install","drain"]);assert.equal(e.files.length,0);
});
test("partial failure schedules one retry, reuses successful files, then clears the retry",()=>{
  const e=environment();
  assert.throws(()=>e.ctx.syncWeeklyWorkbooks(),/Second \(service unavailable\)/);
  const first=e.files[0];
  assert.deepEqual([...e.timers.values()],[2]);
  assert.throws(()=>e.ctx.retryProgramSlides(),/Second/);
  assert.deepEqual([...e.timers.values()],[5]);
  e.recover();e.ctx.retryProgramSlides();e.ctx.syncWeeklyWorkbooks();
  assert.equal(e.files.length,2);assert.equal(e.files[0],first);assert.equal(e.timers.size,0);
  assert.equal(e.properties.has("slideLastError"),false);
});
test("source read errors keep outputs intact and retry with bounded delay",()=>{
  const e=environment();e.ctx.readProgramSources=()=>{throw Error("Service unavailable");};
  for(const delay of [2,5,10,10]) {
    assert.throws(()=>e.ctx.syncWeeklyWorkbooks(),/service unavailable/);
    assert.deepEqual([...e.timers.values()],[delay]);
  }
  assert.equal(e.files.length,0);
});
test("only trashes managed workbooks after the replacement decks pass verification",()=>{
  const e=environment();e.recover();
  const old={id:"old",mimeType:"application/vnd.google-apps.spreadsheet",appProperties:{pdcWeeklyProject:"First"}};
  const other={id:"unmanaged",mimeType:old.mimeType};
  const pilot={id:"14JuabzICPtTOrdQmdibG32sKPAqqaSZmGDgAxacpkF8",mimeType:"application/vnd.google-apps.presentation"};
  e.files.push(old,other,pilot);e.ctx.syncWeeklyWorkbooks();assert.equal(old.trashed,undefined);
  pilot.properties.pdcWorkbookMigration="verified";e.ctx.syncWeeklyWorkbooks();
  assert.equal(old.trashed,true);assert.equal(other.trashed,undefined);assert.equal(pilot.trashed,undefined);
});
test("weekly summary has transparent text over the slide and preserves heatmap separators",async()=>{
  const {renderPage}=await import("./page.mjs");
  const maps=["HW","SW","Camera"].map(domain=>({name:domain+" Heatmap",groups:[{title:"",cells:[{label:"Module"}]}]}));
  const render=(summary,configs=[],visibleMaps=maps)=>renderPage({name:"Sample",configs,summary,dates:{},maps:visibleMaps}).elements;
  const block=title=>({title,risk:"Low-Risk",doc:{type:"doc",content:[{type:"paragraph",content:[{type:"text",text:"Action"}]}]}});
  const xml=render([block("Schedule"),block("Key Issue and Risk")]);
  function element(xml,name){
    return xml.match(/<p:sp>.*?<\/p:sp>/gs).find(s=>s.includes('name="'+name+'"'));
  }
  const height=s=>Number(s.match(/<a:ext cx="\d+" cy="(\d+)"/)[1]);
  const top=s=>Number(s.match(/<a:off x="\d+" y="(\d+)"/)[1]);
  const bottom=s=>top(s)+height(s);
  const checkSummary=layout=>{
    assert.doesNotMatch(layout,/name="Executive Summary (?:background|left border)"|val="F3F6F7"/);
    const summary=element(layout,"Executive Summary");
    assert.match(summary,/<\/a:prstGeom><a:noFill\/><a:ln><a:noFill\/><\/a:ln>/);
    return summary;
  };
  for(const count of [0,1,2,3]){
    const configs=Array.from({length:count},(_,i)=>({name:String(i),points:[{key:"PCL",label:"PCL"}]}));
    const layout=render([],configs),summary=checkSummary(layout);
    assert.ok(bottom(summary)<=387*12700);
    if(count){
      const frame=layout.match(/<p:graphicFrame>.*?<\/p:graphicFrame>/s)[0];
      assert.ok(top(summary)>=42*12700+height(frame)+10*12700);
    }
  }
  const summary=checkSummary(xml);
  assert.match(summary,/Schedule: .*Key Issue and Risk: /s);assert.match(summary,/val="1D7248"/);
  assert.doesNotMatch(xml,/name="[^"]* divider"|val="C8D0D6"/);
  const tallMaps=maps.map((map,i)=>({...map,groups:[{title:"",cells:Array.from({length:[24,20,19][i]},(_,j)=>({label:"Tile "+j}))}]}));
  const tall=render([],[{name:"Main",points:[{key:"PCL",label:"PCL"}]}],tallMaps);
  checkSummary(tall);
  for(const [prev,next,last] of [["HW","SW",23],["SW","Camera",19]]){
    const separator=element(tall,"Separator before "+next+" Heatmap");
    assert.match(separator,/val="E1E6E8"/);
    assert.equal(height(separator),Math.round(.35*12700));
    assert.ok(top(separator)>bottom(element(tall,prev+" Heatmap / Tile "+last)));
    assert.ok(bottom(separator)<top(element(tall,next+" Heatmap")));
  }
  assert.equal((tall.match(/name="Separator before /g)||[]).length,2);
  for(const visible of [[],maps.slice(0,1),[maps[0],{name:"Camera Heatmap",groups:[]}]]){
    const short=render([],[],visible);
    checkSummary(short);
    assert.doesNotMatch(short,/name="Separator before /);
  }
});
test("summary list levels use equal-sized circles and space sibling topics within each section",async()=>{
  const {renderPage}=await import("./page.mjs");
  const para=text=>({type:"paragraph",content:[{type:"text",text}]});
  const item=(...content)=>({type:"listItem",content});
  const list=(...content)=>({type:"bulletList",content});
  const block=(title,a,b)=>({title,risk:"Low-Risk",doc:{type:"doc",content:[
    list(item(para(a),list(item(para("Detail")))),item(para(b)))
  ]}});
  const xml=renderPage({name:"Test",maps:[],configs:[],dates:{},summary:[
    block("Schedule","HW","SW"),block("Key Issue and Risk","First issue","Second issue")
  ]}).elements;
  const bullets=[...xml.matchAll(/<a:p>.*?<\/a:p>/gs)].map(m=>m[0]).filter(p=>p.includes("<a:buChar "));
  assert.deepEqual(bullets.map(p=>p.match(/buChar char="(.)"/)[1]),["●","○","●","●","○","●"]);
  assert.deepEqual(bullets.map(p=>Number(p.match(/spcBef><a:spcPts val="(\d+)"/)[1])),[0,0,500,0,0,500]);
  assert.ok(bullets.every(p=>p.includes('<a:buClr><a:srgbClr val="000000"/></a:buClr><a:buSzPts val="810"/>')));
  assert.equal((xml.match(/val="1D7248"/g)||[]).length,2);
});
test("heatmap cells use regular Montserrat and preserve their risk colors",async()=>{
  const {renderPage}=await import("./page.mjs");
  const cells=[{label:"Overall",risk:"middle"},{label:"BSP/EBL",risk:"high"},{label:"Performance",risk:"low"},{label:"Thermal",risk:null}];
  const {elements}=renderPage({name:"Sample",configs:[],summary:[],dates:{},maps:[
    {name:"SW Heatmap",groups:[{title:"Device",cells}]}]});
  const shapes=elements.match(/<p:sp>.*?<\/p:sp>/gs);
  for(const [label,color] of [["Overall","F8ECCC"],["BSP/EBL","F8DFDD"],["Performance","E0EFE5"],["Thermal","EFF1F3"]]){
    const shape=shapes.find(s=>s.includes('name="SW Heatmap / '+label+'"'));
    assert.ok(shape?.includes('val="'+color+'"'));assert.match(shape,/typeface="Montserrat"/);assert.match(shape,/<a:rPr [^>]* b="0"/);assert.doesNotMatch(shape,/ b="1"/);
  }
  assert.match(shapes.find(s=>s.includes('name="SW Heatmap"')),/ b="1"/);
  assert.doesNotMatch(elements,/Camera Heatmap/);
});
test("six-column software sections and continuous camera grids retain module order",async()=>{
  const {renderPage}=await import("./page.mjs");
  const cells=(...names)=>names.map(label=>({label,risk:"low"}));
  const maps=[
    {name:"SW Heatmap",groups:[{title:"Device",cells:cells("A","B","C","D","E","F","F2")},{title:"Empty",cells:[]},{title:"Companion App",cells:cells("G")}]},
    {name:"Camera Heatmap",groups:[{title:"HW",cells:cells("HW · Module")},{title:"IQ",cells:cells("Photo","Engine · Zoom")},{title:"",cells:cells("UX · KPI","IQ · Photo")}]}
  ];
  const {elements}=renderPage({name:"Sample",configs:[],summary:[],dates:{},maps});
  const shapes=Array.from(elements.matchAll(/<p:sp>.*?<\/p:sp>/gs),([xml])=>({
    name:xml.match(/name="([^"]+)"/)[1],xml,x:Number(xml.match(/<a:off x="(\d+)"/)[1]),y:Number(xml.match(/<a:off x="\d+" y="(\d+)"/)[1])
  }));
  const sw=shapes.filter(s=>s.name.startsWith("SW Heatmap / "));
  assert.deepEqual(sw.map(s=>s.name.slice("SW Heatmap / ".length)),["category / Device","A","B","C","D","E","F","F2","category / Companion App","G"]);
  assert.equal(sw[0].x,sw[1].x);assert.equal(sw[6].y,sw[1].y);assert.equal(sw[7].x,sw[1].x);assert.ok(sw[7].y>sw[6].y);
  assert.ok(sw[8].y>sw[7].y && sw[9].y>sw[8].y);assert.equal(sw[8].x,sw[9].x);
  assert.match(sw[0].xml,/ b="1"/);assert.doesNotMatch(sw[1].xml,/ b="1"/);
  const camera=shapes.filter(s=>s.name.startsWith("Camera Heatmap / "));
  assert.deepEqual(camera.map(s=>s.name.slice("Camera Heatmap / ".length)),["Module","Photo","Engine · Zoom","KPI","Photo"]);
  assert.equal(new Set(camera.map(s=>s.y)).size,1);
  assert.ok(camera.every((s,i)=>i===0 || s.x>camera[i-1].x));
});

test("Cello-style schedule keeps main dates, shows only configuration POR and reflows both panels through four additions",async()=>{
  const {renderPage}=await import("./page.mjs");
  const point=(key,por,cwv)=>({key,label:key,por,cwv});
  const main={name:"Standard",primary:true,points:[point("PCL","2026-07-21","2026-07-22"),point("OK2Ship","2027-04-24","")]};
  const extras=["SE","SKU B","SKU C","SKU D"].map((name,i)=>({name,primary:false,points:[
    point("PCL","2026-09-22","2099-12-31"),point("Extra","2026-10-01","2099-12-31")]}));
  const maps=["HW","SW","Camera"].map((domain,i)=>({name:domain+" Heatmap",groups:[{title:"",cells:Array.from({length:[24,20,19][i]},(_,j)=>({label:"Tile "+j}))}]}));
  for(let n=0;n<=4;n++){
    const parts=[],{elements}=renderPage({name:"Cello_27",configs:[...extras.slice(0,n),main],summary:[],dates:{},maps},p=>parts.push(p));
    const rows=[...elements.matchAll(/<a:tr [^>]*>(.*?)<\/a:tr>/gs)].map(([,r])=>[...r.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map(m=>m[1]));
    assert.deepEqual(rows.map(r=>r[0]),["Plan","POR",...extras.slice(0,n).map(c=>c.name),"CWV","Gap"]);
    assert.deepEqual(rows[0].slice(1),n?["PCL","OK2S","Extra"]:["PCL","OK2S"]);
    assert.equal(rows[1][1],"07/21");assert.equal(rows.at(-2)[1],"07/22");assert.equal(rows.at(-1)[1],"+1");
    for(const r of rows.slice(2,-2))assert.deepEqual(r.slice(1),["09/22","—","10/01"]);
    const table=parts.find(p=>p.table), summary=parts.find(p=>p.name==="Executive Summary"),heat=parts.find(p=>p.name==="HW Heatmap");
    assert.equal(table.table.rows,4+n);assert.ok(Math.abs(heat.y-(42+(4+n)*10.8+11.25))<.01);
    assert.equal(summary.y,heat.y+6);assert.ok(heat.y>table.y+table.h);
    assert.ok(parts.every(p=>p.y+p.h<=387.001));
  }
});
test("SW uses only first PD/region, requires POR and stops at Wave 1 only for Phone",()=>{
  const lanes=["first","other"].map(timeline_id=>({schedule_id:"p",domain:"SW",timeline_id}));
  const stages=["MS0","MS1","Wave1 CF","Wave 1 LE","Wave 1 TA","Later","Wave2 CF"].map((name,sort_order)=>({
    ...lanes[0],name,sort_order,por_date:name==="MS1"?"":"2026-10-02",cwv_date:"2026-10-03"
  }));
  const rows=[{...stages[0],...lanes[1],name:"Other"},...stages.slice().reverse()];
  const names=category=>softwarePoints(lanes,rows,category).map(m=>m.label);
  assert.deepEqual(names("Phone"),["MS0","Wave1 CF","Wave 1 LE","Wave 1 TA"]);
  assert.deepEqual(names("IoT"),[...names("Phone"),"Later","Wave2 CF"]);
  stages[4].por_date="";stages[2].excluded=true;
  assert.deepEqual(names("Phone"),["MS0","Wave 1 LE"]);
  assert.deepEqual(softwarePoints(lanes,rows.slice(0,1),"Phone"),[]);
});
test("only Phone SW uses SQR Exit headers, preserving milestone keys and dates",async()=>{
  const {renderPage}=await import("./page.mjs");
  const lane={domain:"SW",name:"SW Phone",schedule_id:"p",timeline_id:"sw"};
  const names=["SW POR (SQR1 Exit)","CF-12wks (SQR2 Exit)","CF-8wks (SQR3 Exit)","Pre-RRR (SQR4 Exit)","Wave1 CF"];
  const stages=names.map((name,i)=>({...lane,name,sort_order:i,por_date:"2026-10-0"+(i+1),cwv_date:"2026-10-09"}));
  const swPoints=softwarePoints([lane],stages,"Phone");
  const expected=["SQR1 Exit","SQR2 Exit","SQR3 Exit","SQR4 Exit","Wave1 CF"];
  assert.deepEqual(swPoints.map(p=>p.label),expected);
  assert.deepEqual(swPoints.map(p=>p.key),names);
  assert.deepEqual(softwarePoints([lane],stages,"IoT").map(p=>p.label),names);
  const {elements}=renderPage({name:"Example",configs:[],swPoints,maps:[],summary:[],dates:{}});
  const rows=[...elements.matchAll(/<a:tr [^>]*>(.*?)<\/a:tr>/gs)].map(([,r])=>[...r.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map(m=>m[1]));
  assert.deepEqual(rows[0],["SW Plan",...expected]);
  assert.deepEqual(rows[1],["POR","10/01","10/02","10/03","10/04","10/05"]);
});
test("HW and SW are 6 pt with 0.15 inch rows, one row apart, above both panels",async()=>{
  const {renderPage}=await import("./page.mjs");
  const points=[{key:"CF",label:"Wave1 CF",por:"2026-10-02",cwv:"2026-10-03"}];
  const maps=["HW","SW","Camera"].map(domain=>({name:domain+" Heatmap",groups:[{title:"",cells:Array.from({length:20},()=>({label:"Module"}))}]}));
  for(let n=0;n<=4;n++){
    const configs=Array.from({length:1+n},(_,i)=>({name:"SKU "+i,points}));
    const parts=[],{elements}=renderPage({name:"Example",configs,swPoints:points,maps,summary:[],dates:{}},p=>parts.push(p));
    const [hw,sw]=parts.filter(p=>p.table);
    assert.deepEqual([hw.name,sw.name,hw.y,hw.x,hw.w],["HW Schedule","SW Schedule",42,sw.x,sw.w]);
    assert.ok(Math.abs(hw.h-(4+n)*10.8)<.001 && Math.abs(sw.y-hw.y-hw.h-10.8)<.001 && Math.abs(sw.h-43.2)<.001);
    const frames=elements.match(/<p:graphicFrame>.*?<\/p:graphicFrame>/gs);
    assert.equal(frames.length,2);
    for(const frame of frames){
      assert.doesNotMatch(frame,/sz="(?!600")|<a:tr h="(?!137160")/);
    }
    assert.deepEqual([...frames[1].matchAll(/<a:t>([^<]*)<\/a:t>/g)].map(m=>m[1]),["SW Plan","Wave1 CF","POR","10/02","CWV","10/03","Gap","+1"]);
    for(const name of ["Executive Summary","HW Heatmap"])assert.ok(parts.find(p=>p.name===name).y>sw.y+sw.h);
    assert.ok(parts.every(p=>p.y+p.h<=387.001));
  }
});
test("every heatmap module has a 3 px corner radius and editable text",async()=>{
  const {renderPage}=await import("./page.mjs");
  const data={name:"Sample",configs:[],summary:[],dates:{},maps:[
    ...["HW","SW","Camera"].map(domain=>({name:domain+" Heatmap",groups:[{title:"",cells:[{label:"Thermal",risk:null}]}]}))
  ]};
  const shapes=renderPage(data).elements.match(/<p:sp>.*?<\/p:sp>/gs);
  const rounded=shapes.filter(s=>s.includes('prst="roundRect"'));
  assert.equal(rounded.length,3);
  for(const [i,shape] of rounded.entries()){
    assert.ok(shape.includes('name="'+["HW","SW","Camera"][i]+' Heatmap / Thermal"'));
    const [,w,h]=shape.match(/<a:ext cx="(\d+)" cy="(\d+)"/);
    const [,adj]=shape.match(/name="adj" fmla="val (\d+)"/);
    assert.ok(Math.abs(Math.min(w,h)/12700*adj/100000-2.25)<.001);
    assert.match(shape,/<p:txBody>/);
  }
});
test("saved project updates only its owned deck, repeats safely and rejects collisions",()=>{
  const e=environment(); e.recover();
  assert.equal(e.ctx.syncSavedProject("Second"),"synced");
  const file=e.files[0];assert.equal(file.name,"Second Program Status");assert.equal(file.parents[0],"test");
  assert.equal(e.ctx.syncSavedProject("Second"),"unchanged");assert.equal(e.files.length,1);
  file.properties.pdcSlideHash="old";assert.equal(e.ctx.syncSavedProject("Second"),"synced");assert.equal(e.files[0].id,file.id);
  e.files.push({...file,id:"conflict"});assert.throws(()=>e.ctx.syncSavedProject("Second"),/Conflicting/);
  e.files.push({name:"First Program Status",mimeType:file.mimeType});assert.throws(()=>e.ctx.syncSavedProject("First"),/Unmanaged/);
  assert.throws(()=>e.ctx.syncSavedProject("unknown"),/not found/);
  e.ctx.LockService.getScriptLock=()=>({tryLock:()=>false});assert.throws(()=>e.ctx.syncSavedProject("Second"),/busy/);
});
