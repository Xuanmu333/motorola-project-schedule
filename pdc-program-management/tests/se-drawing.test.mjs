import test from "node:test";
import assert from "node:assert/strict";
import { Vector3, Raycaster } from "three";
import { buildPhone } from "../src/app/function/se/phone-model.js";
import { partMetricKeys, readingMeaning, drawingPoint, drawingValue, decoFraction } from "../src/app/function/se/phone-parts.ts";

test("every source metric has a meaning and a drawing location on actual reference geometry",()=>{
  const previous=globalThis.document;
  globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},fillText(){},strokeRect(){}})})};
  try{
    const {layers}=buildPhone("",null);
    assert.equal(new Set(Object.values(partMetricKeys).flat()).size,32);
    for(const [id,keys] of Object.entries(partMetricKeys))for(const key of keys){
      assert.ok(readingMeaning[key],key);
      const [x,y]=drawingPoint(id,key),g=layers.find(g=>g.userData.id===(id==="device"?"housing":id));
      assert.ok(new Raycaster(new Vector3(x,y,-4),new Vector3(0,0,1)).intersectObjects(g.children).length,`${id}/${key}: leader must land on material, not an aperture`);
    }
  }finally{if(previous)globalThis.document=previous;else delete globalThis.document;}
});
test("area uses the full back as denominator and never turns absence into zero",()=>{
  for(const [raw,expected] of [["4.8%",.048],["4.18%",.0418],["4.8",.048],["0%",0],["100%",1],["101%",null],["N/A",null],["",null],[undefined,null]]){
    assert.equal(decoFraction(raw),expected);
  }
  for(const [raw,unit,expected] of [["4.18%","%","4.18%"],["0","%","0%"],["50M","MP","50M"],["1/1.56","","1/1.56"],["25","W","25 W"],["N/A","m","N/A"],[undefined,"%","—"]]){
    assert.equal(drawingValue(raw,unit),expected);
  }
});
