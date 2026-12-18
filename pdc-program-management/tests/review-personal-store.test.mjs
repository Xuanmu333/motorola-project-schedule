import test from 'node:test';
import assert from 'node:assert/strict';
import * as crypto from 'node:crypto';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import ts from 'typescript';

test('account store creates its own tab, encrypts keys and binds them to owner, provider and model',async()=>{
 const rows=[['user_email','provider','model','encrypted_key']],wrap=crypto.randomBytes(32);
 let created=false;
 const api={get:async()=>({data:{sheets:created?[{properties:{title:'review_personal_api'}}]:[]}}),
   batchUpdate:async req=>{assert.equal(req.requestBody.requests[0].addSheet.properties.title,'review_personal_api');created=true;},
   values:{get:async()=>({data:{values:rows}}),append:async req=>rows.push(...req.requestBody.values),update:async req=>{rows[Number(req.range.match(/!A(\d+)/)[1])-1]=req.requestBody.values[0];}}};
 class GoogleAuth {
   async getProjectId(){return 'test';}
   async request(){return {data:{payload:{data:wrap.toString('base64')}}};}
 }
 const modules={'./function-data-sheets':{getFunctionSheets:()=>({spreadsheets:api})},'node:crypto':crypto,'google-auth-library':{GoogleAuth}};
 const code=ts.transpileModule(readFileSync(new URL('../src/lib/review-personal-store.ts',import.meta.url),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
 const store={};runInNewContext(code,{exports:store,require:id=>modules[id],Buffer,process:{env:{ACCESS_REQUESTS_SPREADSHEET_ID:'test'}}});
 assert.equal(await store.personalModel('a','lenovo'),null);assert.equal(created,false);
 const profile={provider:'lenovo',model:'my-model',key:'TEST_ONLY'};
 await store.savePersonalApi('a',profile);
 assert(!rows.flat().includes(profile.key));assert.equal((await store.loadPersonalApi('a','lenovo')).key,profile.key);
 assert.equal(await store.loadPersonalApi('b','lenovo'),null);
 for(const [i,v] of [[0,'b'],[1,'deepseek'],[2,'different-model']]){
   const original=rows[1][i];rows[1][i]=v;await assert.rejects(store.loadPersonalApi(rows[1][0],rows[1][1]));rows[1][i]=original;
 }
 const previous=rows[1][3];await store.savePersonalApi('a',profile);assert.notEqual(rows[1][3],previous);assert.equal(rows.length,2);
 // Legacy saved keys are reusable, but they do not silently change the active provider.
 assert.equal(await store.restoreConnection('a'),null);
 await store.saveConnectionChoice('a','lenovo');
 assert.equal((await store.restoreConnection('a')).model,profile.model);
 assert.equal(await store.restoreConnection('b'),null);
 const ciphertext=rows[1][3];
 await store.saveConnectionChoice('a','default');
 assert.equal(await store.restoreConnection('a'),null);
 assert.equal(rows[1][3],ciphertext);
 await store.saveConnectionChoice('a','lenovo');
 assert.equal((await store.restoreConnection('a')).key,profile.key);
 await store.saveConnectionChoice('b','openai');
 await assert.rejects(store.restoreConnection('b')); // Never silently send via department default.
});
