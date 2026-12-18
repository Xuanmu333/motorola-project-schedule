import test from "node:test";
import assert from "node:assert/strict";
import {slideDestination,planSlideWrite} from "../src/lib/slide-sync-plan.mjs";
import {renderPage} from "../scripts/weekly-slides/page.mjs";
const dst={presentationId:"deck",pageId:"p"};
const size={width:{magnitude:720,unit:"PT"},height:{magnitude:405,unit:"PT"}};
const manual={objectId:"manual",shape:{shapeType:"TEXT_BOX"},description:"Authored by a user"};
const makeDeck=(elements=[manual],revisionId="v1")=>({revisionId,pageSize:size,slides:[{objectId:"another"},{objectId:"p",pageElements:elements,slideProperties:{notesPage:{objectId:"speaker-notes"}}}]});
function parts(name){const p=[];renderPage({name,configs:[],summary:[],maps:[],dates:{}},s=>p.push(s));return p;}
function written(batch){return batch.requests.flatMap(r=>r.updatePageElementAltText?[{...r.updatePageElementAltText,shape:{shapeType:"RECTANGLE"}}]:[]);}
test("empty link disconnects; deck-only, foreign hosts, and conflicting page IDs are rejected",()=>{
  assert.equal(slideDestination(" "),null);
  assert.deepEqual(slideDestination("https://docs.google.com/presentation/d/deck/edit?slide=id.p#slide=id.p"),dst);
  for(const url of ["https://docs.google.com/presentation/d/deck/edit","https://docs.google.com.example.org/presentation/d/deck/edit#slide=id.p","https://docs.google.com/presentation/d/deck/edit?slide=id.x#slide=id.y"])assert.throws(()=>slideDestination(url));
});
test("initial write and subsequent writes preserve manual shapes, copied PDC shapes, other slides and notes",()=>{
  const first=planSlideWrite("project",dst,makeDeck(),parts("First")),objects=written(first);
  assert.ok(objects.length>=3);assert.ok(first.requests.every(r=>!r.deleteObject));
  const copy={...objects[0],objectId:"user_copy"};
  const next=planSlideWrite("project",dst,makeDeck([manual,copy,...objects],"v2"),parts("Changed & revised"));
  assert.deepEqual(next.requests.flatMap(r=>r.deleteObject?[r.deleteObject.objectId]:[]),objects.map(x=>x.objectId));
  assert.ok(!JSON.stringify(next).includes("speaker-notes")&&!JSON.stringify(next).includes("user_copy"));
  assert.equal(next.requests.at(-1).updatePageElementsZOrder.operation,"SEND_TO_BACK");
  assert.ok(next.requests.some(r=>r.insertText?.text.includes("Changed & revised")));
  assert.equal(next.writeControl.requiredRevisionId,"v2");
  assert.throws(()=>planSlideWrite("project",dst,makeDeck([{elementGroup:{children:[manual,objects[0]]}}]),parts("Next")),/Ungroup/);
});
test("a stale writer is rejected even when the later save restores the original content",()=>{
  const oldParts=parts("Original"),objects=written(planSlideWrite("project",dst,makeDeck(),oldParts));
  let revision="v1";
  const prepare=p=>planSlideWrite("project",dst,makeDeck(objects,revision),p);
  const commit=b=>{if(b.writeControl.requiredRevisionId!==revision)throw Error("stale");revision+="x";};
  const stale=prepare(parts("Intermediate")),restored=prepare(oldParts);commit(restored);
  assert.equal(restored.requests.length,1);assert.ok(restored.requests[0].updatePageElementAltText);
  assert.throws(()=>commit(stale),/stale/);commit(prepare(oldParts));
});
test("missing page fails closed; never falls back to the first page",()=>{
  assert.throws(()=>planSlideWrite("project",{...dst,pageId:"absent"},makeDeck(),parts("First")),/Missing target/);
});

function synced(model,deck=makeDeck()){
  const parts=[];renderPage({name:"Cello_27",maps:[],configs:[],summary:[],dates:{},...model},s=>parts.push(s));
  return planSlideWrite("project",dst,deck,parts).requests;
}
test("native and narrow schedule grids each render a single SE plan row",()=>{
  const configs=["Base","SE"].map(name=>({name,points:[{key:"pcl",label:"PCL"}]}));
  const native=synced({configs});
  assert.equal(native.find(r=>r.createTable).createTable.rows,5);
  assert.equal(native.find(r=>r.createTable).createTable.columns,2);
  assert.ok(!native.some(r=>r.mergeTableCells));
  assert.deepEqual(native.flatMap(r=>r.insertText?.cellLocation?.columnIndex===0?[r.insertText.text]:[]),["Plan","POR","SE","CWV","Gap"]);
  const rules=configs=>{
    const req=synced({configs},{...makeDeck(),pageSize:{width:{magnitude:60,unit:"PT"},height:{magnitude:34,unit:"PT"}}});
    const ids=new Set(req.flatMap(r=>r.updatePageElementAltText?.title==="HW Schedule grid"?[r.updatePageElementAltText.objectId]:[]));
    return req.flatMap(({createShape:s})=>s&&ids.has(s.objectId)?[s.elementProperties]:[]);
  };
  const lines=rules(configs),horizontal=lines.filter(e=>e.size.width.magnitude>e.size.height.magnitude);
  assert.equal(horizontal.length,6);
  assert.ok(horizontal.every(e=>e.transform.translateX===horizontal[0].transform.translateX));
  const vertical=lines.filter(e=>!horizontal.includes(e));
  assert.equal(vertical.length,3);
  assert.ok(vertical.every(e=>e.transform.translateY===vertical[0].transform.translateY));
  assert.equal(rules([configs[0]]).length,8);
  assert.equal(rules([]).length,0);
});
test("native Executive Summary starts at the schedule's left edge, with or without a heatmap",()=>{
  const configs=[{name:"Base",points:[{key:"pcl",label:"PCL"}]}];
  for(const maps of [[],[{name:"HW Heatmap",groups:[{title:"",cells:[{label:"Module"}]}]}]]){
    const req=synced({configs,maps});
    const x=title=>{
      const id=req.find(r=>r.updatePageElementAltText?.title===title).updatePageElementAltText.objectId;
      return req.map(r=>r.createShape??r.createTable).find(e=>e?.objectId===id).elementProperties.transform.translateX;
    };
    assert.equal(x("Executive Summary"),x("HW Schedule"));
  }
});
test("resync replaces only its owned table, not a manual or copied table",()=>{
  const p=[];renderPage({name:"Example",configs:[{name:"Base",points:[{key:"PCL",label:"PCL"}]}],dates:{},summary:[],maps:[]},s=>p.push(s));
  const initial=planSlideWrite("project",dst,makeDeck(),p);
  const id=initial.requests.find(r=>r.createTable).createTable.objectId;
  const owned=written(initial).map(e=>e.objectId===id?{objectId:id,description:e.description,table:{rows:4}}:e);
  const deck=makeDeck([...owned,{objectId:"manual-table",table:{rows:2}},{...owned.find(e=>e.objectId===id),objectId:"copied-table"}]);
  assert.equal(planSlideWrite("project",dst,deck,p).requests.length,1);
  const removed=planSlideWrite("project",dst,deck,parts("Changed")).requests.flatMap(r=>r.deleteObject?[r.deleteObject.objectId]:[]);
  assert.deepEqual(removed,owned.map(e=>e.objectId));
});
test("native summary preserves risk colors, rich text, hanging indents and section spacing",()=>{
  const paragraph=(text,marks=[])=>({type:"paragraph",content:[{type:"text",text,marks}]});
  const nested=(...children)=>({type:"bulletList",content:[{type:"listItem",content:children}]});
  const risks=[["Low-Risk","1d7248"],["Mid-Risk","8f6600"],["High-Risk","b6333b"]];
  const req=synced({summary:risks.map(([risk])=>({title:"Schedule",risk,doc:{type:"doc",content:[
    nested(paragraph("HW"),nested(paragraph("Base",[{type:"bold"},{type:"underline"}]),nested(paragraph("DVT1"))))
  ]}}))});
  const id=req.find(r=>r.updatePageElementAltText?.title==="Executive Summary").updatePageElementAltText.objectId;
  const {text:inserted}=req.find(r=>r.insertText?.objectId===id).insertText;
  assert.match(inserted,/\nHW\n\tBase\n\t\tDVT1/);
  assert.equal(req.filter(r=>r.createParagraphBullets?.bulletPreset==="BULLET_DISC_CIRCLE_SQUARE").length,3);
  const text=inserted.replace(/^\t+/gm,"");
  const styles=key=>req.map(r=>r[key]).filter(r=>r?.objectId===id).map(r=>[text.slice(r.textRange.startIndex,r.textRange.endIndex).replace(/\n$/,""),r.style]);
  const runs=styles("updateTextStyle"),paras=styles("updateParagraphStyle");
  for(const [risk,hex] of risks){
    const color=runs.find(([t])=>t===risk)[1].foregroundColor.opaqueColor.rgbColor;
    assert.deepEqual([color.red,color.green,color.blue].map(c=>Math.round(c*255)),hex.match(/../g).map(c=>parseInt(c,16)));
  }
  for(const [label,depth] of [["HW",1],["Base",2],["DVT1",3]]){
    const p=paras.find(([t])=>t===label)[1];
    assert.equal(p.indentStart.magnitude,depth*13);
    assert.equal(p.indentFirstLine.magnitude,depth*13-9+runs.find(([t])=>t===label)[1].fontSize.magnitude/2);
  }
  const base=runs.findLast(([t])=>t==="Base")[1];
  assert.ok(base.bold && base.underline);
  const section=paras.find(([t])=>t==="Schedule: Low-Risk")[1];
  assert.equal(section.spaceAbove.magnitude,9.5);assert.equal(section.spaceBelow.magnitude,0);
  assert.equal(paras.find(([t])=>t==="HW")[1].spaceAbove.magnitude,2);
});
