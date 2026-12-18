import assert from "node:assert/strict";
import test from "node:test";
import {findSlideSeeds,planTemplateWrite} from "../src/lib/slide-sync-template.mjs";
import {renderPage} from "../scripts/weekly-slides/page.mjs";
const pt=magnitude=>({magnitude,unit:"PT"}),size={width:pt(200),height:pt(20)};
const text=key=>({textElements:[{textRun:{content:"PDC_SYNC_SEED_"+key+"_V1\n"}}]});
const seeds=["TEXT","TILE"].map(key=>({objectId:key,size,shape:{text:text(key)}})).concat({
  objectId:"TABLE",size,table:{rows:1,columns:1,tableRows:[{tableCells:[{text:text("TABLE")}]}]}
});
test("missing, partial, and duplicate templates fail before any write",()=>{
  for(const pageElements of [[],seeds.slice(1),[...seeds,seeds[0]]])assert.throws(()=>findSlideSeeds({pageElements}),/template objects/);
});
test("copies same-page native seeds for text, tiles and editable schedules; manual objects survive",()=>{
  const parts=[];
  renderPage({name:"Format QA",dates:{},configs:[{name:"Base",points:[{key:"TR",label:"TR"}]}],summary:[],maps:[{name:"HW Heatmap",groups:[{title:"Device",cells:[{label:"ME"}]}]}]},p=>parts.push(p));
  const deck={revisionId:"expected",pageSize:{width:pt(720),height:pt(405)},slides:[{objectId:"target",pageElements:[...seeds,{objectId:"manual",shape:{}}]}]};
  const {requests,writeControl}=planTemplateWrite("project",{pageId:"target",presentationId:"deck"},deck,parts);
  assert.equal(writeControl.requiredRevisionId,"expected");
  assert.deepEqual(new Set(requests.flatMap(r=>r.duplicateObject?[r.duplicateObject.objectId]:[])),new Set(["TEXT","TILE","TABLE"]));
  assert.ok(!requests.some(r=>r.createShape||r.createTable||r.deleteObject));
  assert.doesNotMatch(JSON.stringify(requests),/"manual"/);
  assert.ok(requests.some(r=>r.insertTableRows)&&requests.some(r=>r.updateTableBorderProperties));
});
