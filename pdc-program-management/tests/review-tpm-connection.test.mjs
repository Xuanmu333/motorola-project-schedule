import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import ts from 'typescript';
import {requestTpmReviewAnswer,defaultReviewConnection,allowedReviewBase} from '../src/lib/review-assistant.ts';

function handlers(path,deps){
 const code=ts.transpileModule(readFileSync(new URL(path,import.meta.url),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
 const exports={};runInNewContext(code,{exports,require:id=>deps[id],Response,URL});return exports;
}
const demo={...defaultReviewConnection,sharedKey:'TEST_ONLY'};
test('personal storage is TPM-gated, same-origin and scoped to the authenticated owner',async()=>{
 let ok=false;const calls=[];
 const {POST}=handlers('../src/app/api/review-assistant/personal/route.ts',{
 '@/lib/auth-guard':{requireViewer:async grant=>{assert.equal(grant,'function-tpm');return ok?{ok:true,session:{email:'User@example.com'}}:{ok:false,response:new Response(null,{status:403})};}},
 '@/lib/review-assistant':{personalProviders:{lenovo:{},openai:{},deepseek:{}}},
 '@/lib/review-ai-store':{sameOriginPost:()=>true},'@/lib/review-personal-store':{
 restoreConnection:async(...a)=>{calls.push(a);return null;},saveConnectionChoice:async(...a)=>{calls.push(a);},
 personalModel:async(...a)=>{calls.push(a);return 'my-model';},loadPersonalApi:async(...a)=>{calls.push(a);return null;},savePersonalApi:async(...a)=>{calls.push(a);}}});
 const post=(b,site='same-origin')=>POST(new Request('https://pdc.example/api/review-assistant/personal',{method:'POST',headers:{'sec-fetch-site':site},body:JSON.stringify(b)}));
 const status={action:'status',provider:'lenovo'};
 assert.equal((await post(status)).status,403);ok=true;
 assert.equal((await post(status,'cross-site')).status,403);
 for(const b of [{...status,owner:'other@example.com'},{...status,provider:'__proto__'},{...status,notes:'private'}])assert.equal((await post(b)).status,400);
 assert.deepEqual(calls,[]);const r=await post(status);assert.match(r.headers.get('cache-control'),/no-store/);assert.deepEqual(await r.json(),{model:'my-model'});
 assert.equal((await post({...status,action:'load'})).status,404);
 assert.equal((await post({...status,action:'save',model:'my-model',key:'TEST_ONLY'})).status,200);
 assert.deepEqual(calls.map(a=>a[0]),Array(3).fill('user@example.com'));
 assert.deepEqual(await (await post({action:'restore'})).json(),{api:null});
 assert.equal((await post({action:'select',provider:'default'})).status,200);
 assert.deepEqual(calls.slice(-2),[['user@example.com'],['user@example.com','default']]);
 assert.equal((await post({action:'restore',owner:'another'})).status,400);
 assert.equal((await post({action:'select',provider:'__proto__'})).status,400);
});
test('connection rechecks the TPM page grant; denied, unavailable and cross-site requests receive no key',async()=>{
 let status=401,reads=0;
 const url='https://pdc.example/api/review-assistant/connection';
 const post=(site='same-origin',body)=>new Request(url,{method:'POST',headers:{'sec-fetch-site':site},body});
 const {POST}=handlers('../src/app/api/review-assistant/connection/route.ts',{
 '@/lib/auth-guard':{requireViewer:async id=>{assert.equal(id,'function-tpm');return status===200?{ok:true}:{ok:false,response:new Response(null,{status})};}},
 '@/lib/review-ai-store':{sameOriginPost:()=>true,readReviewConfig:async()=>{reads++;return demo;}}});
 for(status of [401,403,503]){const r=await POST(post());assert.equal(r.status,status);assert.equal(await r.text(),'');}
 status=200;assert.equal((await POST(post('cross-site'))).status,403);assert.equal((await POST(post('same-origin','notes'))).status,400);assert.equal(reads,0);
 const r=await POST(post());assert.equal(r.status,200);assert.match(r.headers.get('cache-control'),/no-store/);assert.equal((await r.json()).sharedKey,'TEST_ONLY');
});
test('administrators alone set the key, GET never returns it, blank preserves an existing browser-sharing key',async()=>{
 let admin=false,saved=null;
 const {GET,POST}=handlers('../src/app/api/admin/review-assistant/route.ts',{
 '@/lib/auth-guard':{requireAdministrator:async()=>admin?{ok:true}:{ok:false,response:new Response(null,{status:403})}},
 '@/lib/review-assistant':{allowedReviewBase},
 '@/lib/review-ai-store':{sameOriginPost:()=>true,readReviewConfig:async()=>saved??{...demo,sharedKey:''},saveReviewConfig:async c=>{saved=c;}}});
 const post=key=>POST(new Request('https://pdc.example',{method:'POST',body:JSON.stringify({...defaultReviewConnection,apiKey:key})}));
 assert.equal((await GET()).status,403);assert.equal((await post('TEST_ONLY')).status,403);assert.equal(saved,null);
 admin=true;assert.equal((await post('')).status,400);assert.equal((await post('TEST_ONLY')).status,200);assert.equal((await post('')).status,200);
 assert.equal(saved.sharedKey,'TEST_ONLY');assert.deepEqual(await (await GET()).json(),{...defaultReviewConnection,configured:true});
});
test('PDC gets no body; only the direct Lenovo call gets meeting notes, with no fallback',async t=>{
 const calls=[];let denied=false;
 t.mock.method(globalThis,'fetch',async(url,o)=>{calls.push(url);
 if(url==='/api/review-assistant/connection'){assert.equal(o.body,undefined);assert.equal(o.cache,'no-store');return denied?new Response(null,{status:403}):Response.json(demo);}
 assert.equal(url,'https://llmapi.lenovo.com/v1/chat/completions');assert.ok(o.body.includes('Synthetic discussion'));return Response.json({choices:[{message:{content:'OK'}}]});});
 const ask=()=>requestTpmReviewAnswer('summary',[{kind:'note',text:'Synthetic discussion'}],'',new AbortController().signal);
 assert.deepEqual(await ask(),{text:'OK'});denied=true;await assert.rejects(ask(),/TPM access/);assert.equal(calls.length,3);
});
