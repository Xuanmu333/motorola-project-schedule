import assert from 'node:assert/strict';
import test from 'node:test';
import {google as full} from 'googleapis';
import {google as runtime} from '../src/lib/google-runtime.mjs';

test('the production Google clients preserve SDK requests, bodies, auth and per-call options without network access',async()=>{
  assert.equal(runtime.auth.GoogleAuth,full.auth.GoogleAuth);
  assert.equal(runtime.auth.OAuth2,full.auth.OAuth2);
  async function capture(sdk){
    const calls=[];
    const auth={request:async req=>{calls.push([req.url.toString(),req.method,req.params,req.body,req.timeout]);return {data:{}};}};
    const opt={timeout:1234};
    await sdk.sheets({version:'v4',auth}).spreadsheets.values.batchGet({spreadsheetId:'fixture',ranges:['Sheet1!A:B']},opt);
    await sdk.sheets({version:'v4',auth}).spreadsheets.batchUpdate({spreadsheetId:'fixture',requestBody:{requests:[]}},opt);
    await sdk.drive({version:'v3',auth}).files.get({fileId:'fixture'},opt);
    await sdk.slides({version:'v1',auth}).presentations.batchUpdate({presentationId:'fixture',requestBody:{requests:[]}},opt);
    await sdk.iamcredentials({version:'v1',auth}).projects.serviceAccounts.generateAccessToken({name:'projects/-/serviceAccounts/test',requestBody:{scope:[]}},opt);
    await sdk.cloudtasks({version:'v2',auth}).projects.locations.queues.tasks.create({parent:'projects/test/locations/test/queues/test',requestBody:{task:{}}},opt);
    return calls;
  }
  const expected=await capture(full);assert.equal(expected.length,6);
  assert.deepEqual(await capture(runtime),expected);
});
