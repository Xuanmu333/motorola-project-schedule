import assert from "node:assert/strict";
import test from "node:test";
import {normalizeSe,newCohortRows} from "../scripts/lib/se-matrix.mjs";
import {planSeSave,productDraft,unpackSe} from "../src/lib/se-roadmap-edit.ts";
import {specEntry} from "../src/lib/se-spec-entry.ts";
const block=(year,model)=>[["","Brand"],["",model],["Launch Date",year+"/02"],["Weight","180"],["CG type","2D"]];
const rows=[...block("24","A"),[],...block("25","B")];
const tables=()=>structuredClone([...normalizeSe(rows,[2024,2025]),rows]);
const tabs={se_products:{sheetId:1,columns:4},se_product_specs:{sheetId:3,columns:3},se_benchmark_members:{sheetId:4,columns:2}};
// Apply the actual Sheets requests to a fixture, then use the normal GET reader.
function apply(ranges,requests){
  for(const r of requests){
    if(r.appendDimension)continue;
    const a=r.appendCells??r.updateCells,t=ranges[(a.sheetId??a.start.sheetId)-1];
    const start=a.start?.rowIndex??t.length,col=a.start?.columnIndex??0;
    a.rows.forEach((row,i)=>{const dest=t[start+i]??(t[start+i]=[]);row.values.forEach((cell,j)=>dest[col+j]=cell.userEnteredValue.stringValue);});
  }
  return unpackSe(ranges);
}
test("first edit freezes both generations, moves a group, changes month and name, and updates/clears actual specification rows",()=>{
  const r=tables(),data=unpackSe(r),p=data.products[0],original=productDraft(p,data);
  const edit={...original,name:"Renamed",month:"2026-03",group:"C",specs:{weight:"0"}};
  const saved=planSeSave(r,tabs,{id:p.id,original,product:edit},false,"unused");
  assert.ok(saved.requests.some(req=>req.appendDimension));
  const actual=apply(r,saved.requests);assert.deepEqual(actual.generations,saved.data.generations);
  assert.deepEqual(productDraft(actual.products[0],actual),edit);
  assert.equal(actual.products[0].year,"2026");assert.equal(actual.generations[0].members.B,undefined);
  assert.equal(actual.generations[1].members.B,data.products[1].id);assert.deepEqual(r[4],rows);
  assert.throws(()=>planSeSave(r,tabs,{id:p.id,original,product:edit},false,""),/changed/);
  const future=normalizeSe([...rows,[],...block("26","C")],[2024,2025,2026],true);
  const extra=newCohortRows(r.slice(0,4),future);assert.equal(extra[0].length,1);assert.equal(extra[3][0][2],"3");
});
test("can add a new generation and another product in a new lane; occupied slots, invalid months, unknown metrics are rejected",()=>{
  const r=tables(),p={brand:"Other",name:"C",month:"",group:"B",generation:3,specs:{cg_type:"2.5D"}};
  const saved=planSeSave(r,tabs,{product:p},true,"new-id");
  const next=apply(r,saved.requests);assert.equal(next.generations[2].members.B,"new-id");
  assert.deepEqual(productDraft(next.products.at(-1),next),p);
  assert.throws(()=>planSeSave(r,tabs,{product:{...p,name:"Different"}},true,"other"),/already contain/);
  assert.throws(()=>planSeSave(r,tabs,{product:{...p,group:"D",month:"2024-13"}},true,"other"),/launch month/);
  assert.throws(()=>planSeSave(r,tabs,{product:{...p,group:"D",specs:{not_a_metric:"1"}}},true,"other"),/specification/);
  const more=planSeSave(r,tabs,{product:{...p,name:"D",group:"D"}},true,"other");
  const final=apply(r,more.requests);assert.equal(final.generations[2].members.D,"other");assert.equal(final.products.length,4);
});
test("new readings with or without a matching unit save identically; wrong units do not save",()=>{
  const input={brand:"brand",name:"C",month:"",group:"B",generation:3};
  const save=weight=>planSeSave(tables(),tabs,{product:{...input,specs:{weight,cg_type:"2.5D"}}},true,"new").data.products.at(-1);
  assert.deepEqual(save("187"),save("187 g"));
  assert.equal(save("187g").brand,"Brand");assert.throws(()=>save("187 kg"),/Weight/);
  for(const [unit,a,b,value] of [["%","4.18","4.18%","4.18"],["MP","50M","50 MP","50"],["×","3.2–4.3","3.2x-4.3×","3.2-4.3"],["mAh","5000","5000 mAh","5000"]]){
    assert.equal(specEntry({kind:"number",unit},a),value);assert.equal(specEntry({kind:"number",unit},b),value);
  }
  assert.equal(specEntry({kind:"text"},"0915"),"0915");assert.equal(specEntry({kind:"text"},"1/1.56"),"1/1.56");
  assert.equal(specEntry({kind:"number",unit:"g"},"N/A"),"N/A");assert.equal(specEntry({kind:"number",unit:"g"},"0g"),"0");
});
