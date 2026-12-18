import test from "node:test";
import assert from "node:assert/strict";
import {industryRoadmap} from "../src/lib/se-industry-roadmap.ts";

const product=(id,brand,month)=>({id,brand,name:id,month,year:month.slice(0,4),group:"B",specs:{}});
test("roadmap uses launch months across years and preserves multiple launches, missing dates and calendar gaps",()=>{
  const p=[product("A2","Alpha","2025-02"),product("A1","Alpha","2024-11"),product("A3","Alpha","2025-02"),product("B1","Beta","2025-02"),product("B2","Beta","")];
  const {brands,years,undated}=industryRoadmap(p);
  assert.deepEqual(years,[{year:2024,months:["2024-11","2024-12"]},{year:2025,months:["2025-01","2025-02"]}]);
  assert.deepEqual(brands.get("Alpha").get("2025-02"),[p[0],p[2]]);
  assert.deepEqual(brands.get("Beta").get("2025-02"),[p[3]]);
  assert.deepEqual(brands.get("Beta").get(""),[p[4]]);assert.equal(undated,1);
});
test("empty and undated portfolios do not invent a launch month",()=>{
  assert.deepEqual(industryRoadmap([]),{brands:new Map(),years:[],undated:0});
  const r=industryRoadmap([product("Unscheduled","Alpha","")]);
  assert.deepEqual(r.years,[]);assert.equal(r.undated,1);assert.equal(r.brands.size,1);
});
