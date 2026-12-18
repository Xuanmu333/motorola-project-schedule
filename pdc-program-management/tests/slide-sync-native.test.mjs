import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import {readFileSync} from "node:fs";
import {renderPage} from "../scripts/weekly-slides/page.mjs";
import {SaxesParser} from "saxes";

const code=readFileSync(new URL("../scripts/weekly-slides/TargetPage.gs",import.meta.url),"utf8");
test("the native import uses one visible left edge, including the Cello two-lane schedule",()=>{
  const model={name:"Cello_27",configs:["Base","SE"].map(name=>({name,points:["DVT Exit","PVT Exit"].map(key=>({key,label:key}))})),
    maps:[{name:"HW Heatmap",groups:[{title:"",cells:[{label:"ME"}]}]}],summary:[],dates:{}};
  const pos={}, parser=new SaxesParser({fragment:true});let name="";
  parser.on("opentag",({name:tag,attributes:a})=>{
    if(tag==="p:cNvPr")name=a.name;
    if(tag==="a:off")pos[name]=a.x;
    if(tag==="a:bodyPr")assert.deepEqual([a.lIns,a.rIns,a.tIns,a.bIns],["0","0","0","0"]);
    if(tag==="a:tcPr")assert.deepEqual([a.marL,a.marR,a.marT,a.marB],["0","0","0","0"]);
  });
  parser.write(renderPage(model).elements).close();
  assert.deepEqual(["Program Status","HW Schedule","Executive Summary"].map(k=>pos[k]),["548640","548640","548640"]);
});

function writer(disconnect=false){
  const calls=[], manual={objectId:"manual",description:"manual",shape:{}}, legacy={objectId:"pdc_abcd_old",description:"PDC Sync pdc_abcd_previous",table:{}};
  const tgt={objectId:"target",pageElements:[manual,legacy]}, dest={deck:"dest",page:"target"};
  let bindingChecks=0;
  const shape={getWidth:()=>200,setLeft:x=>assert.ok(x<0),getTransform:()=>({getScaleX:()=>1,getScaleY:()=>1,getShearX:()=>0,getShearY:()=>0,getTranslateX:()=>43.2,getTranslateY:()=>20})};
  const context=vm.createContext({SLIDE_TEMPLATE:"blank",
    Slides:{Presentations:{Pages:{get:()=>tgt},get:()=>({revisionId:"rev",slides:[tgt]}),batchUpdate:(body,id)=>calls.push({body,id})}},
    Drive:{Files:{get:()=>({capabilities:{canEdit:true}}),create:()=>({id:"temp"}),update:(props,id)=>calls.push({props,id})}},
    SlidesApp:{openById:id=>({getPageWidth:()=>720,getPageHeight:()=>405,getSlides:()=>[{getPageElements:()=>[shape]}],
      getSlideById:page=>{assert.equal(id,"dest");assert.equal(page,"target");return {insertPageElement:el=>{
        assert.equal(el,shape);tgt.pageElements.push({objectId:"staged",shape:{}});return {getObjectId:()=>"staged"};
      }};},saveAndClose:()=>{}})},
    Utilities:{getUuid:()=>"abcdefgh",base64Decode:()=>[],newBlob:()=>({}),unzip:()=>[],zip:()=>({setContentType:()=>({})})}
  });
  vm.runInContext(readFileSync(new URL("../scripts/weekly-slides/ProgramPage.gs",import.meta.url),"utf8"),context);
  vm.runInContext(code,context);
  Object.assign(context,{hexDigest_:()=>"abcd",binding_:()=>++bindingChecks===2&&disconnect?null:dest,renderTarget_:()=>({elements:"<native/>",notes:""})});
  return {result:context.writeTargetPage_("project","revision"),calls};
}
test("native copy restores the original geometry and publishes atomically without touching manual objects",()=>{
  const {result,calls}=writer();assert.equal(result,"synced");
  const {requests,writeControl}=calls[0].body;
  assert.equal(writeControl.requiredRevisionId,"rev");
  assert.deepEqual(Array.from(requests.flatMap(r=>r.deleteObject?[r.deleteObject.objectId]:[])),["staged","pdc_abcd_old"]);
  assert.equal(requests[0].duplicateObject.objectId,"staged");
  assert.equal(requests[1].updatePageElementTransform.transform.translateX,43.2);
  assert.ok(!JSON.stringify(requests).includes("manual"));
  assert.equal(calls.at(-1).id,"temp");assert.equal(calls.at(-1).props.trashed,true);
});
test("disconnect during staging cleans only this attempt; previous and manual content survive",()=>{
  const {result,calls}=writer(true);assert.equal(result,"disconnected");
  assert.equal(JSON.stringify(calls[0].body.requests),JSON.stringify([{deleteObject:{objectId:"staged"}}]));
});
