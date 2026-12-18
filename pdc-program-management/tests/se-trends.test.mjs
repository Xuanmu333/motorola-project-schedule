import assert from "node:assert/strict";
import test from "node:test";
import {trendLanes,trendReading,trendTicks} from "../src/lib/se-trends.ts";

const product=(id,brand,name,specs={})=>({id,brand,name,specs});
const gen=members=>({members});
const m=(key,kind="number",unit="")=>({key,kind,unit});
test("pairs only the latest two source blocks in physical column order; no borrowing across brands or blanks",()=>{
  const products=[product("1","Huawei","Pura 70"),product("2","Huawei","Pura 80"),
    product("3","Apple","17"),product("4","Samsung","S24"),product("5","Vivo","X300")];
  const rows=[gen({C:"3"}),gen({Z:"4",B:"1"}),gen({AA:"3",Z:"5",B:"2"})];
  assert.deepEqual(trendLanes(rows,products).map(l=>[l.column,l.previous?.id,l.latest?.id]),[
    ["B","1","2"],["Z","4",undefined],["Z",undefined,"5"],["AA",undefined,"3"]]);
  assert.equal(trendLanes(rows,products)[0].family,"Pura");
  assert.equal(trendLanes([rows[0]],products)[0].previous,undefined);
  assert.deepEqual(trendLanes([],products),[]);
});
test("screen size is the ordinate for both cover glass fields; categories, zeros and missing readings are distinct",()=>{
  const p=product("id","Samsung","Model",{display_inch:"6.7",cg_type:"2D",si_percent:"0%",main_inch:"1/1.56",slp:"N",vc_area:"#DIV/0!",ipxx:"N/A"});
  assert.equal(trendReading(p,m("cg_type","text")).low,6.7);
  assert.equal(trendReading(p,m("display_inch","number","in")).low,6.7);
  assert.equal(trendReading(p,m("si_percent","number","%")).low,0);
  assert.equal(trendReading(p,m("main_inch","text")).category,"1/1.56");
  assert.equal(trendReading(p,m("slp","text")).category,"N");
  for(const metric of [m("vc_area"),m("ipxx","text"),m("ed")])assert.equal(trendReading(p,metric),null);
  assert.equal(trendReading(undefined,m("weight")),null);
});
test("zoom intervals retain their endpoints; invalid units do not become readings",()=>{
  const read=raw=>trendReading(product("i","b","n",{tele1_zoom:raw}),m("tele1_zoom","number","×"));
  assert.deepEqual(read("3.2-4.3×"),{low:3.2,high:4.3,raw:"3.2-4.3×",category:null});
  assert.equal(read("3.2-4.3 mm"),null);
  assert.equal(read("4.3-3.2×"),null);
});
test("numeric ticks cover the values, including a single constant or no data",()=>{
  assert.deepEqual(trendTicks([0,0]),[0]);
  assert.deepEqual(trendTicks([]),[]);
  for(const [low,high] of [[6.2,6.9],[3.89,14.58],[-1,1],[3300,5000]]){
    const t=trendTicks([low,high]);assert.ok(t[0]<=low&&t.at(-1)>=high);
    assert.ok(t.length>=2&&t.length<=8);
  }
});
