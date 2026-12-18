import assert from 'node:assert/strict';
import test from 'node:test';
import {registerHooks} from 'node:module';
import {SE_TABLES} from '../src/lib/se-data.ts';

test('each SE request is authorized; concurrent viewers share one read and failed reads can retry', async()=>{
  let allowed=false, reads=0, checks=0, fail=true;
  globalThis.seReadFixture={
    check:async()=>{checks++;return allowed?{ok:true,session:{canEdit:false}}:{ok:false,response:new Response(null,{status:403})};},
    fetch:async()=>{reads++; await new Promise(resolve=>setImmediate(resolve)); if(fail)throw Error('fixture');
      return {data:{valueRanges:Object.values(SE_TABLES).map(headers=>({values:[headers]}))}};},
  };
  const mocks={'@/lib/auth-guard':'export const requireViewer=()=>globalThis.seReadFixture.check(); export const requireEditor=async(page)=>({ok:false,response:new Response(page,{status:403})});',
    '@/lib/function-data-sheets':'export const getFunctionSheets=()=>({spreadsheets:{values:{batchGet:()=>globalThis.seReadFixture.fetch()}}})'};
  const hook=registerHooks({resolve(s,c,next){
    if(Object.hasOwn(mocks,s))return next('data:text/javascript,'+encodeURIComponent(mocks[s]),c);
    if(s.startsWith('@/lib/'))return next(new URL('../src/lib/'+s.slice(6)+'.ts',import.meta.url).href,c);
    return next(s,c);
  }});
  try {
    const {GET,POST,PATCH}=await import('../src/app/api/se/route.ts');
    for(const write of [POST,PATCH]){
      const res=await write(new Request("https://example.invalid/api/se",{method:"POST",body:"{}"}));assert.equal(res.status,403);assert.equal(await res.text(),"function-se");assert.equal(reads,0);
    }
    assert.equal((await GET()).status,403); assert.equal(reads,0);
    allowed=true; assert.equal((await GET()).status,502);
    fail=false; const results=await Promise.all(Array.from({length:100},()=>GET()));
    assert.equal(reads,2); for(const res of results){assert.equal(res.status,200);assert.deepEqual(await res.json(),{products:[],metrics:[],generations:[],canEdit:false});}
    allowed=false;assert.equal((await GET()).status,403);assert.equal(checks,103);assert.equal(reads,2);
  } finally {hook.deregister();delete globalThis.seReadFixture;}
});
