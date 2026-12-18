import assert from 'node:assert/strict';
import {test} from 'node:test';
import {registerHooks} from 'node:module';

const stub=s=>'data:text/javascript,'+encodeURIComponent(s);
const mocks=new Map([
  ['server-only',stub('export {};')],
  ['./function-data-sheets',stub('export const getFunctionSheets=()=>({spreadsheets:{values:{get:async()=>({data:{values:[["project_id","project_name"],["stable-id","Demo"]]}}),append:async req=>{globalThis.call=req;return {data:globalThis.result};}}}});')],
  ['googleapis',stub('export const google={auth:{GoogleAuth:class{}},cloudtasks:()=>({projects:{locations:{queues:{tasks:{create:req=>globalThis.task=req.requestBody.task}}}}})};')],
  ['google-auth-library',stub('export class OAuth2Client{async verifyIdToken({idToken}){return {getPayload:()=>({email:idToken,email_verified:true})};}}')],
  ['@/lib/slide-sync-store',new URL('../src/lib/slide-sync-store.ts',import.meta.url).href],
  ['@/lib/slide-sync-worker',new URL('../src/lib/slide-sync-worker.ts',import.meta.url).href],
]);
const hooks=registerHooks({resolve(s,c,next){return next(mocks.get(s)??s,c);}});
const {notifySlideSync}=await import('../src/lib/slide-sync-store.ts');
const {POST}=await import('../src/app/api/slide-sync/worker/route.ts');
hooks.deregister();

test('saved project enqueues; authenticated delivery only appends a pending row and retries on failure',async()=>{
  const email='invoker@example.gserviceaccount.com',origin='https://test.invalid';
  Object.assign(process.env,{SLIDE_SYNC_QUEUE:'projects/test/locations/test/queues/test',SLIDE_SYNC_ORIGIN:origin,SLIDE_SYNC_INVOKER:email,PDC_DATABASE_ID:'test-database'});
  assert.equal(await notifySlideSync('Demo'),'queued');
  const req=globalThis.task.httpRequest,payload=JSON.parse(Buffer.from(req.body,'base64'));
  assert.deepEqual(payload,{projectId:'stable-id'});assert.equal(req.oidcToken.audience,origin);
  const deliver=(token,body)=>POST(new Request(req.url,{method:'POST',headers:{authorization:'Bearer '+token},body:JSON.stringify(body)}));
  assert.equal((await deliver('other',payload)).status,403);
  assert.equal((await deliver(email,{...payload,bindingId:'retired'})).status,204);
  assert.equal(globalThis.call,undefined);
  globalThis.result={updates:{updatedRows:1}};
  assert.equal((await deliver(email,payload)).status,204);
  assert.equal(globalThis.call.spreadsheetId,'test-database');
  assert.equal(globalThis.call.range,"'deck_sync_pending'!A:B");
  assert.equal(globalThis.call.requestBody.values[0][0],'stable-id');
  assert.equal(globalThis.call.valueInputOption,'RAW');
  globalThis.result={};
  assert.equal((await deliver(email,payload)).status,503);
});
