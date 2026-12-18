import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {registerHooks} from "node:module";
import {JSDOM} from "jsdom";
import ts from "typescript";
import {createElement} from "react";
import {createRoot} from "react-dom/client";
import {flushSync} from "react-dom";

test("temporary report formatting affects the download copy, never the generated source",async()=>{
  const hooks=registerHooks({
    resolve(s,c,next){
      if(s==="./WeeklyReportBuild")return next(s+".tsx",c);
      if(s.endsWith(".module.css"))return {url:"data:text/javascript,export default {}",shortCircuit:true};
      return next(s,c);
    },
    load(url,c,next){
      if(!url.endsWith(".tsx"))return next(url,c);
      return {format:"module",shortCircuit:true,source:ts.transpileModule(readFileSync(new URL(url),"utf8"),{compilerOptions:{module:ts.ModuleKind.ESNext,jsx:ts.JsxEmit.ReactJSX}}).outputText};
    }
  });
  const {default:Editor}=await import("../src/app/weekly-report/WeeklyDownloadEditor.tsx");
  const {cloneWeeklyReport}=await import("../src/app/weekly-report/WeeklyReportBuild.tsx");
  hooks.deregister();
  const {window}=new JSDOM("<div id='source'><article><p>Original</p></article></div><div id='root'></div>");
  Object.assign(globalThis,{window,document:window.document,HTMLElement:window.HTMLElement,NodeFilter:window.NodeFilter});
  const source={current:document.querySelector("#source")},draft={current:null},root=createRoot(document.querySelector("#root"));
  try{
    flushSync(()=>root.render(createElement(Editor,{source,draft})));
    const p=draft.current.querySelector("p");
    p.textContent="Revised title";
    assert.equal(draft.current.getAttribute("contenteditable"),"true");
    assert.equal(p.hasAttribute("contenteditable"),false);
    assert.equal(document.querySelector('[role="toolbar"]'),null);
    const summary=document.createElement("div");summary.setAttribute("data-weekly-summary","");
    summary.innerHTML="<ul><li><p>HW</p><ul><li><p><span>Base</span></p></li></ul></li></ul>";
    draft.current.append(summary);
    const list=summary.querySelector("ul ul"),s=window.getSelection();
    s.collapse(list.querySelector("span").firstChild,4);
    const enter=type=>draft.current.dispatchEvent(new window.InputEvent("beforeinput",{inputType:type,bubbles:true,cancelable:true}));
    assert.equal(enter("insertLineBreak"),true);
    assert.equal(enter("insertParagraph"),false);
    assert.equal(list.children.length,2);
    assert.equal(s.anchorNode,list.lastElementChild.firstElementChild);
    summary.remove();
    s.removeAllRanges();
    window.Range.prototype.getBoundingClientRect=()=>({left:100,top:200,bottom:220});
    const range=document.createRange();range.selectNodeContents(p);window.getSelection().addRange(range);
    flushSync(()=>document.dispatchEvent(new window.Event("selectionchange")));
    const controls=document.querySelectorAll("select");
    for(const [i,value] of ["Georgia","24"].entries()){
      controls[i].value=value;
      controls[i].dispatchEvent(new window.Event("change",{bubbles:true}));
    }
    const commands=[];
    document.execCommand=(name,_,value)=>commands.push([name,value,window.getSelection().toString()]);
    document.querySelector('[aria-label="Text #bb2255"]').click();
    document.querySelector('[aria-label="Highlight #fff099"]').click();
    assert.deepEqual(commands,[["foreColor","#bb2255","Revised title"],["hiliteColor","#fff099","Revised title"]]);
    const copy=cloneWeeklyReport(draft.current);
    assert.equal(copy.textContent,"Revised title");
    for(const prop of ["font-family","font-size"])assert.ok(copy.querySelector('[style*="'+prop+':"]'),prop);
    assert.equal(source.current.innerHTML,"<article><p>Original</p></article>");
    window.getSelection().collapse(p,0);
    flushSync(()=>document.dispatchEvent(new window.Event("selectionchange")));
    assert.equal(document.querySelector('[role="toolbar"]'),null);
  }finally{flushSync(()=>root.unmount());window.close();}
});
