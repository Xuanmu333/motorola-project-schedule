// Run against a local app. All API responses are fixtures; no user or project data is written.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import {pathToFileURL} from "node:url";
import CFB from "cfb";
import {JSDOM} from "jsdom";

const {chromium}=await import(process.env.PLAYWRIGHT_MODULE?pathToFileURL(process.env.PLAYWRIGHT_MODULE).href:"playwright");
const browser=await chromium.launch({executablePath:process.env.CHROME_EXECUTABLE});
try {
  const page=await browser.newPage({viewport:{width:1470,height:980}});
  const projects=["Atlas_27","Luna_27"], [a,b]=projects, email="weekly@example.invalid";
  const plan={timelines:[
    {id:1,name:"Main",isMain:true,milestones:Array.from({length:9},(_,i)=>({id:10+i,name:"EVT "+(i+1),date:"2026-10-21",cwvDate:"2026-10-23"}))},
    {id:2,name:"Camera",milestones:[{id:2,name:"Qualification",date:"2026-10-27",cwvDate:"2026-10-29"}]},
    {id:3,name:"Software",milestones:[{id:3,name:"Release",date:"2026-11-02",cwvDate:"2026-11-02"}]},
  ]};
  const paragraph=text=>({type:"paragraph",content:[{type:"text",text}]});
  const summaryDoc={type:"doc",content:[{type:"bulletList",content:[{type:"listItem",content:[
    paragraph("Second historical review."),{type:"bulletList",content:[{type:"listItem",content:[paragraph("EVT samples have completed their checks.")]}]},
  ]}]}]};
  const metricRows=Array.from({length:5},(_,i)=>({stage:"DVT1",week:i,target:.85+i*.02,cwv:[.81,.9,null,.86,.93][i],tcTarget:.9,tcCwv:.88}));
  let releaseSources;
  const firstSelection = new Promise(resolve=>{releaseSources=resolve});
  await page.route("**/api/**",async r=>{
    const u=new URL(r.request().url()), route=u.pathname.split("/").pop();
    if(u.searchParams.get("project")===a)await firstSelection;
    // A broken source must not block a project that no longer includes that module.
    if(route==="fty"&&u.searchParams.get("project")===b)return r.fulfill({status:503,json:{}});
    const fixtures={me:{email,canAccess:true},session:{user:{email}},projects:{projects,groups:{[a]:"IOT",[b]:"ODM"}},
      "weekly-report-draft":{owner:email,drafts:[]},"project-schedule":{plan},"status-history":{versions:{"HW Issues":{"2026-10-19":{Schedule:"First historical review."},"2026-10-26":{Schedule:"Second historical review.\nEVT samples have completed their checks.", "Schedule Format":JSON.stringify({version:2,doc:summaryDoc}), "Key Issue and Risk":"Awaiting camera qualification."}}}},
      fty:{rows:metricRows},titc:{rows:metricRows},edart:{stages:["DVT1","PVT"],rates:{},weeks:{DVT1:2,PVT:1}},
      "alt-dvt":{tests:[{id:"t1",name:"Inspection"}],stages:["DVT1"],selected:["t1"],suppliers:{DVT1:1},results:{}}};
    return r.fulfill({json:fixtures[route]??{}});
  });
  await page.goto((process.env.PREVIEW_URL??"http://127.0.0.1:3000")+"/weekly-report");
  const search=page.getByRole("combobox",{name:"Roadmap project"});
  const picker=name=>page.getByRole("combobox",{name:"Report modules for "+name});
  async function choose(project,...names){
    await picker(project).click();
    for(const name of ["None",...names]) await page.getByRole("option",{name,exact:true}).click();
    await picker(project).press("Escape");
  }
  const preview=page.getByRole("region",{name:"Report preview"});
  const download=page.getByRole("button",{name:"Classic Outlook"});
  const running=()=>page.waitForFunction(()=>document.querySelector("article")?.getAnimations({subtree:true}).length>0);
  const settled=()=>page.waitForFunction(()=>!document.querySelector("[data-playing]"));
  const motionChecks=()=>page.evaluate(()=>{
    const samples={grid:false,cells:false,summary:false,trace:false,gaps:false,badOrder:false,parallelFrames:0,disc:false,circle:false,tours:[]};
    const active=el=>el?.getAnimations().some(a=>a.currentTime>0 && a.effect.getKeyframes().some(k=>k.clipPath));
    let clock=null, previousSurface=null;
    const observe=()=>{
      const pane=document.querySelector('[aria-label="Report preview"]');
      if(!pane){requestAnimationFrame(observe);return;}
      const surface=pane.querySelector("[data-playing]");
      if(surface && !pane.querySelector("[data-build-loading]") && surface!==previousSurface) {
        clock=performance.now();previousSurface=surface;
      }
      if(!surface && clock!==null){
        samples.tours.push(performance.now()-clock);clock=null;previousSurface=null;
      }
      const visible=el=>{const r=el.getBoundingClientRect(),v=pane.getBoundingClientRect();return r.top>=v.top && r.bottom<=v.bottom};
      const activeTables=new Set([...pane.querySelectorAll("table [data-report-ink]")].filter(el=>active(el)&&visible(el)).map(el=>el.closest("table")));
      if(activeTables.size>=2)samples.parallelFrames++;
      for(const mark of pane.querySelectorAll("[data-drawn-marker]")){
        if(mark.style.display!=="block")continue;
        const path=mark.querySelector("path"), dash=Number(path.style.strokeDashoffset);
        const li=[...pane.querySelectorAll("[data-weekly-summary] li")].find(el=>
          getComputedStyle(el).listStyleType===mark.dataset.drawnMarker && getComputedStyle(el,"::marker").color==="rgba(0, 0, 0, 0)" &&
          Math.abs(el.getBoundingClientRect().top+parseFloat(getComputedStyle(el).lineHeight)/2-mark.getBoundingClientRect().top)<10);
        if(li && dash>0 && dash<1 && visible(mark)){
          const fill=Number(path.style.fillOpacity);
          if(mark.dataset.drawnMarker==="circle" && fill===0)samples.circle=true;
          if(mark.dataset.drawnMarker==="disc" && fill>0 && fill<1)samples.disc=true;
        }
      }
      const table=pane.querySelector('table[aria-label="Milestone schedule"]');
      if(table){
        const ink=[...table.querySelectorAll("[data-report-ink]")], writing=ink.filter(active);
        if(active(table)){
          if(ink.every(el=>getComputedStyle(el).opacity==="0"))samples.grid=true;
          else samples.badOrder=true;
        }
        if(new Set(writing.map(el=>el.closest("tr"))).size>=2)samples.cells=true;
      }
      const head=pane.querySelector("[data-weekly-banner]");
      const summary=[...pane.querySelectorAll("[data-summary-block] > strong, [data-weekly-summary] p")];
      if(active(head)&&summary.filter(active).length>=2)samples.summary=true;
      for(const group of pane.querySelectorAll("[data-weekly-chart] g[data-series]")){
        if(!active(group))continue;
        const clip=getComputedStyle(group).clipPath, path=group.querySelector("path");
        if(clip.includes("inset")&&pane.querySelector('[data-action="Plot"][style*="opacity: 1"]'))samples.trace=true;
        if(path.getAttribute("d").split("M").length>2)samples.gaps=true;
      }
      requestAnimationFrame(observe);
    };
    window.weeklySamples=samples;requestAnimationFrame(observe);
  });
  await preview.waitFor();
  await motionChecks();
  for(const project of projects){
    await search.fill(project);await page.getByRole("option",{name:project}).click();
    if(project===a){
      await running();
      assert.ok(await download.isDisabled());
      assert.ok(await preview.getByText("Waiting for selected report data…").isVisible());
      releaseSources();
      await preview.getByRole("heading",{name:"Schedule",exact:true}).waitFor();
      await page.waitForFunction(()=>[...document.querySelectorAll("button")].some(b=>b.textContent.includes("Classic Outlook")&&!b.disabled));
      await running();
      const [file]=await Promise.all([page.waitForEvent("download"),download.click()]);
      const draft=CFB.read(await readFile(await file.path()),{type:"buffer"});
      function chartImages(doc){
        const hashes={};
        doc.FullPaths.forEach((path,i)=>{
          if(!path.endsWith("__substg1.0_3712001F"))return;
          const cid=Buffer.from(doc.FileIndex[i].content).toString("utf16le");
          if(!/^weekly-(fty|titc)-/.test(cid))return;
          const bin=doc.FullPaths.indexOf(path.replace("3712001F","37010102"));
          hashes[cid]=createHash("sha256").update(doc.FileIndex[bin].content).digest("hex");
        });
        return hashes;
      }
      const markup=Buffer.from(CFB.find(draft,"/__substg1.0_10130102").content).toString();
      assert.match(markup,/Integrated Plan/);
      assert.match(markup,/Qualification/);
      const mail=new JSDOM(markup).window.document;
      assert.match(mail.querySelector('table[aria-label="eDart/iDart by stage and week"]').textContent,/WK2/);
      assert.match(mail.body.textContent,/Inspection/);
      assert.ok(await preview.locator('table:not([role="presentation"])').evaluateAll(tables=>tables.every(table=>
        [...table.querySelectorAll("th,td")].every(cell=>!cell.textContent.trim()||cell.querySelector("[data-report-ink]")))));
      assert.match(markup,/cid:weekly-fty/);assert.match(markup,/cid:weekly-titc/);
      assert.match(markup,/No summary recorded for this week/);
      assert.doesNotMatch(markup,/data-action=|clip-path:|report-build_.*pen/);
      const week=page.getByRole("combobox",{name:"Reporting week"});
      const currentWeek=await week.innerText();
      const lowerWriting=()=>page.waitForFunction(()=>{
        const pane=document.querySelector('[aria-label="Report preview"]'), bounds=pane.getBoundingClientRect();
        return pane.scrollTop>65 && [...pane.querySelectorAll('section[aria-label$=" project details"] :is([data-report-build],[data-report-ink],table,g[data-series])')].some(el=>{
          const box=el.getBoundingClientRect();
          return box.top<bounds.bottom && box.bottom>bounds.top && el.getAnimations().some(a=>
            a.currentTime>150 && a.effect.getKeyframes()[0].clipPath);
        });
      },null,{timeout:90000});
      const returned=()=>page.waitForFunction(()=>{
        const pane=document.querySelector('[aria-label="Report preview"]');
        return pane.scrollTop<1 && !pane.querySelector("[data-playing]");
      },null,{timeout:90000});
      async function changeWeek(name){
        await week.click();await page.getByRole("option",{name}).click();
        assert.equal(await preview.evaluate(el=>el.scrollTop),0);
        await running();
      }
      if(process.env.QA_TABLE_SCREENSHOT){
        await page.waitForFunction(()=>[...document.querySelectorAll('table[aria-label="Milestone schedule"] [data-report-ink]')].filter(el=>el.getAnimations().some(a=>a.currentTime>0)).length>=3);
        await page.screenshot({path:process.env.QA_TABLE_SCREENSHOT});
      }
      if(process.env.QA_PARALLEL_SCREENSHOT){
        await page.waitForFunction(()=>{
          const pane=document.querySelector('[aria-label="Report preview"]'),v=pane.getBoundingClientRect();
          return [...pane.querySelectorAll("table")].filter(t=>[...t.querySelectorAll("[data-report-ink]")].some(el=>{
            const box=el.getBoundingClientRect();
            return box.top>=v.top && box.bottom<=v.bottom && el.closest("table")===t && el.getAnimations().some(a=>a.currentTime>0);
          })).length>=2;
        });
        await page.screenshot({path:process.env.QA_PARALLEL_SCREENSHOT});
      }
      await lowerWriting();
      if(process.env.QA_SCROLL_SCREENSHOT)await page.screenshot({path:process.env.QA_SCROLL_SCREENSHOT});
      if(process.env.QA_CHART_SCREENSHOT){
        await page.waitForFunction(()=>[...document.querySelectorAll('[data-weekly-chart="fty"] g[data-series]')].some(el=>el.getAnimations().some(a=>a.currentTime>400 && a.currentTime<a.effect.getTiming().duration*.85)));
        await page.screenshot({path:process.env.QA_CHART_SCREENSHOT});
      }
      await returned();
      const [completeFile]=await Promise.all([page.waitForEvent("download"),download.click()]);
      const after=CFB.read(await readFile(await completeFile.path()),{type:"buffer"});
      assert.equal(Object.keys(chartImages(after)).length,2);
      assert.deepEqual(chartImages(draft),chartImages(after),"Both exported charts match after playback");
      const first=await page.evaluate(()=>window.weeklySamples);
      assert.ok(first.grid && first.cells && first.trace && first.gaps && !first.badOrder, JSON.stringify(first));
      assert.ok(first.parallelFrames>=3,"Writers should overlap in two visible tables");
      assert.ok(first.tours.length && first.tours.at(-1)<=15300,JSON.stringify(first.tours));
      console.log("Verified full report and return to top in "+(first.tours.at(-1)/1000).toFixed(2)+" s, with "+first.parallelFrames+" frames of simultaneous writing across tables.");
      await changeWeek(/2026-10-26/);
      if(process.env.QA_MARKER_SCREENSHOT){
        await page.waitForFunction(()=>document.querySelector('[data-drawn-marker="circle"][style*="display: block"]'));
        await page.screenshot({path:process.env.QA_MARKER_SCREENSHOT});
      }
      await lowerWriting();
      const markers=await page.evaluate(()=>window.weeklySamples);
      assert.ok(markers.disc && markers.circle,"Both solid and hollow markers should be drawn");
      const items=preview.locator("[data-weekly-summary] ul > li");
      assert.deepEqual(await items.evaluateAll(nodes=>nodes.slice(0,2).map(li=>[getComputedStyle(li).listStyleType,getComputedStyle(li,"::marker").color===getComputedStyle(li).color])),[["disc",true],["circle",true]]);
      const [listFile]=await Promise.all([page.waitForEvent("download"),download.click()]);
      const listDraft=CFB.read(await readFile(await listFile.path()),{type:"buffer"});
      const listHtml=Buffer.from(CFB.find(listDraft,"/__substg1.0_10130102").content).toString();
      const mailList=new JSDOM(listHtml).window.document.querySelector("[data-weekly-summary] ul > li > ul > li");
      assert.equal(mailList.style.listStyleType,"circle");assert.match(mailList.textContent,/EVT samples/);
      assert.doesNotMatch(listHtml,/data-drawn-marker|data-action=|report-build_.*bullet/);
      await returned();
      const replayTime=await page.evaluate(()=>window.weeklySamples.tours.at(-1));
      assert.ok(replayTime<=15300,String(replayTime));
      console.log("Verified filled and hollow marker strokes, Outlook lists and week replay in "+(replayTime/1000).toFixed(2)+" s.");
      assert.ok(await page.evaluate(()=>window.weeklySamples.summary),"Summary writers overlap the banner");
      await changeWeek(/2026-10-19/);await lowerWriting();await returned();
      assert.ok(await preview.getByText("First historical review.").isVisible());
      assert.equal(await preview.getByText("Second historical review.").count(),0);
      assert.equal(await page.evaluate(()=>window.scrollY),0);
      await changeWeek(currentWeek);
      console.log("Verified lower sections animate in view, return to top and restart on consecutive week changes.");
      await choose(a,"Executive Summary","Schedule");
      await settled();
    } else {
      await running();
      assert.equal(await preview.locator('[data-build-project="'+a+'"]').evaluateAll(nodes=>
        nodes.flatMap(n=>n.getAnimations({subtree:true})).length),0);
    }
  }
  assert.match(await picker(b).innerText(),/10 selected/);
  await choose(b,"HW Heatmap");
  await preview.getByRole("heading",{name:"HW Heatmap",exact:true}).waitFor();
  function sections(doc){
    return {summary:[...doc.querySelectorAll("h4")].map(h=>h.textContent),
      details:[...doc.querySelectorAll('section[aria-label$=" project details"]')].map(s=>[s.getAttribute("aria-label"),[...s.querySelectorAll("h3")].map(h=>h.textContent)])};
  }
  function checkDateLine(doc){
    const heading=[...doc.querySelectorAll("h2")].find(el=>el.textContent==="Program progress");
    const date=heading?.nextElementSibling?.textContent??"";
    assert.match(date,/20\d\d/);
    for(const project of projects) assert.ok(!date.includes(project));
  }
  checkDateLine(new JSDOM(await preview.innerHTML()).window.document);
  const expected={summary:[a],details:[[a+" project details",["Schedule"]],[b+" project details",["HW Heatmap"]]]};
  assert.deepEqual(sections(new JSDOM(await preview.innerHTML()).window.document),expected);
  if(process.env.QA_SCREENSHOT)await page.screenshot({path:process.env.QA_SCREENSHOT});
  const [file]=await Promise.all([page.waitForEvent("download"),download.click()]);
  const draft=CFB.read(await readFile(await file.path()),{type:"buffer"});
  const html=Buffer.from(CFB.find(draft,"/__substg1.0_10130102").content).toString();
  assert.deepEqual(sections(new JSDOM(html).window.document),expected);
  checkDateLine(new JSDOM(html).window.document);
  for(const project of projects) await choose(project,"Executive Summary","Schedule","Integrated Plan","TITC","ALT/DVT Summary");
  const weekPicker=page.getByRole("combobox",{name:"Reporting week"});
  await weekPicker.click();await page.getByRole("option",{name:/2026-10-26/}).click();
  await running();
  const previousTours=await page.evaluate(()=>window.weeklySamples.tours.length);
  await page.waitForFunction(count=>window.weeklySamples.tours.length>count,previousTours,{timeout:20000});
  const multiTime=await page.evaluate(()=>window.weeklySamples.tours.at(-1));
  assert.ok(multiTime<=15150,"Multi-project replay took "+multiTime+" ms");
  assert.equal(await preview.evaluate(pane=>pane.scrollTop),0);
  assert.equal(await preview.locator('section[aria-label$=" project details"]').count(),2);
  console.log("Verified two-project replay and return to top in "+(multiTime/1000).toFixed(2)+" s.");
  await choose(a,"Executive Summary");
  assert.equal(await preview.getByLabel(a+" project details").count(),0);
  await choose(b);
  await preview.getByRole("heading",{name:a,exact:true}).waitFor();
  assert.equal(await preview.getByText(b,{exact:true}).count(),0);
  assert.ok(await download.isEnabled());
  await choose(a);
  assert.ok(await download.isDisabled());
  await page.getByRole("button",{name:"Remove "+b}).click();
  assert.equal(await picker(b).count(),0);
  await page.emulateMedia({reducedMotion:"reduce"});
  await search.fill(b);await search.press("Enter");
  await preview.getByRole("heading",{name:b,exact:true}).waitFor();
  await settled();
  assert.equal(await preview.locator("[data-action]").count(),0);
  await page.getByRole("button",{name:"Remove "+b}).click();
  await page.setViewportSize({width:390,height:844});
  await page.emulateMedia({reducedMotion:"no-preference"});
  await search.fill(b);await search.press("Enter");await running();
  await page.getByRole("button",{name:"Remove "+b}).click();
  assert.equal(await preview.locator("article").count(),0);
  assert.ok(await download.isDisabled());
  console.log("Verified cursor composition, incremental projects, reduced motion and export during playback.");
  console.log("Verified independent project modules, grouped Summary, empty selections and exported Outlook content.");
} finally {await browser.close();}
