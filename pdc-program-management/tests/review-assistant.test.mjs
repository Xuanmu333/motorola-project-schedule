import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyReview,fiveQuestions,reviewMessages,allowedReviewBase,defaultReviewConnection,requestReviewAnswer,personalProviders,requestPersonalReviewAnswer} from '../src/lib/review-assistant.ts';
import {QUESTION_CATEGORIES as categories} from '../src/lib/review-bank.ts';
test('built-in library preserves the source groups and question count',()=>{
  assert.equal(categories.length,16);assert.equal(categories.reduce((n,g)=>n+g.questions.length,0),112);
});
test('every deep dive includes old and new notes, and distinguishes scope and AI questions from evidence',()=>{
 const history=[{kind:'note',text:'First observation'},{kind:'general',scope:'',text:'Which batch?'},{kind:'topic',scope:'Mechanical',text:'Which fixture?'},{kind:'note',text:'Same batch'}];
 for(const mode of ['general','topic','summary']){
   const [system,user]=reviewMessages(mode,history,'Validation only');
   assert.deepEqual(JSON.parse(user.content),{history:mode==='summary'?history.filter(m=>m.kind==='note'):history,scope:mode==='topic'?'Validation only':''});
   if(mode!=='summary')assert.match(system.content,/恰好五个/);
   else {assert.match(system.content,/全部会议笔记合并去重/);assert.match(system.content,/不加标题、编号、列表或固定栏目/);}
 }
 assert.deepEqual(emptyReview(),[]);
});
test('requires five distinct nonempty questions, including numbered or fenced output',()=>{
 const qs=['A?','B?','C?','D?','E?'];const list=qs.map((q,i)=>(i+1)+'. '+q).join('\n');
 for(const raw of [JSON.stringify(qs),list,'```json\n'+JSON.stringify(qs)+'\n```'])assert.equal(fiveQuestions(raw),list);
 for(const raw of [qs.slice(1),[...qs,'F?'],['','B?','C?','D?','E?'],qs.map(()=>qs[0])])assert.throws(()=>fiveQuestions(JSON.stringify(raw)),/five distinct/);
});
test('only the approved Lenovo origin can receive personal credentials',()=>{
 assert.equal(allowedReviewBase(defaultReviewConnection.baseUrl+'/'),defaultReviewConnection.baseUrl);
 for(const u of ['https://api.openai.com/v1','http://llmapi.lenovo.com','https://llmapi.lenovo.com.other.example','https://x@llmapi.lenovo.com','https://llmapi.lenovo.com/?a=b'])assert(!allowedReviewBase(u));
});
test('AI actions send one direct request and never fall back to PDC',async t=>{
 const r=[{kind:'note',text:'Synthetic note'}];
 const f=t.mock.method(globalThis,'fetch',async(u,options)=>{
   assert.equal(u,'https://llmapi.lenovo.com/v1/chat/completions');assert.equal(options.redirect,'error');assert.equal(options.credentials,'omit');
   assert.equal(options.headers.Authorization,'Bearer TEST_ONLY');assert.equal(JSON.parse(options.body).model,'DeepSeek-V4.1-Flash-1017');
   const isTopic=JSON.parse(options.body).messages[0].content.includes('"topic"');
   const content=isTopic?JSON.stringify({topic:'Mechanical',questions:['A?','B?','C?','D?','E?']}):'1. A?\n2. B?\n3. C?\n4. D?\n5. E?';
   return Response.json({choices:[{message:{content}}]});});
 const ask=mode=>requestReviewAnswer(defaultReviewConnection,'TEST_ONLY',mode,r,'scope',new AbortController().signal);
 for(const mode of ['general','topic','summary']){
   const reply=await ask(mode);assert.match(reply.text,/5\. E\?/);assert.equal(reply.topic,mode==='topic'?'Mechanical':undefined);
 }
 f.mock.mockImplementation(async()=>{throw TypeError('network');});await assert.rejects(ask('summary'),/Cannot reach Lenovo/);
 assert.equal(f.mock.calls.length,4);
});
test('all review modes allow 120 seconds and identify a timeout separately from network failure',async t=>{
 const deadline=new AbortController();
 t.mock.method(AbortSignal,'timeout',ms=>{assert.equal(ms,120_000);return deadline.signal;});
 t.mock.method(globalThis,'fetch',async(_url,{signal})=>{deadline.abort();signal.throwIfAborted();});
 for(const mode of ['general','topic','summary']){
   await assert.rejects(requestReviewAnswer(defaultReviewConnection,'TEST_ONLY',mode,[],'Mechanical',new AbortController().signal),/within 120 seconds/);
 }
});
test('personal keys use a single OpenAI protocol, never request the departmental key or follow redirects',async t=>{
 assert.deepEqual(Object.keys(personalProviders),['lenovo','openai','deepseek']);
 for(const provider of Object.keys(personalProviders)){
   const f=t.mock.method(globalThis,'fetch',async(url,o)=>{
     assert.equal(url,personalProviders[provider].baseUrl+'/chat/completions');assert.equal(o.redirect,'error');
     assert.equal(o.headers.Authorization,'Bearer PERSONAL_TEST_ONLY');assert.equal(JSON.parse(o.body).model,'my-model');
     return Response.json({choices:[{message:{content:'OK'}}]});});
   const r=await requestPersonalReviewAnswer({provider,key:'PERSONAL_TEST_ONLY',model:'my-model'},'summary',[],'',new AbortController().signal);
   assert.equal(r.text,'OK');assert.equal(f.mock.calls.length,1);f.mock.restore();
 }
 assert.throws(()=>requestReviewAnswer({baseUrl:personalProviders.openai.baseUrl,model:'m'},'DEMO','general',[],'',new AbortController().signal));
});
