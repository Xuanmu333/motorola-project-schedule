import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const root = new URL('../src/', import.meta.url);
const hook = registerHooks({resolve(s,c,next) {
  if (s === 'next/server') return next('data:text/javascript,export const NextResponse=Response',c);
  if (s === '@/lib/auth-guard') return next('data:text/javascript,export const requireAdministrator=()=>({ok:true,session:{email:"delegate@example.test"}})',c);
  if (s === 'googleapis') return next('data:text/javascript,' + encodeURIComponent('export const google={auth:{GoogleAuth:class{}},sheets:()=>({get spreadsheets(){return globalThis.testApprovalSheets}})}'),c);
  if (s.startsWith('@/')) return next(new URL(s.slice(2)+'.ts',root).href,c);
  if (s.startsWith('.') && c.parentURL?.startsWith(root.href) && !s.endsWith('.ts')) return next(new URL(s+'.ts',c.parentURL).href,c);
  return next(s,c);
}});
const { approvalKey, validPackageScopes } = await import('../src/lib/approval-packages.ts');
const { REQUEST_HEADERS, approveSelected, listAccessRequests, getAccessProfile, invalidateAccessCache } = await import('../src/lib/access-approval.ts');
const { PATCH } = await import('../src/app/api/admin/access-requests/route.ts');
hook.deregister();

test('deletion removes only the confirmed pending page, even with a shared request ID', async () => {
  const row = (page, status = 'Pending') => ['now','Test','test@example.test','','Reason',status,page,'view','user','','','shared-id'];
  const rows = [[...REQUEST_HEADERS], row('schedule','Approved'), row('roadmap'), row('prototype'), row('*'), row('schedule','Denied')];
  const writes = [];
  process.env.ACCESS_REQUESTS_SPREADSHEET_ID = 'fixture';
  invalidateAccessCache();
  globalThis.testApprovalSheets = {
    get: async () => ({data:{sheets:[{properties:{title:'Other',sheetId:12}},{properties:{title:'Requests',sheetId:0}}]}}),
    values: {get: async () => ({data:{values:rows}})},
    batchUpdate: async ({requestBody:{requests}}) => {
      writes.push(requests);
      rows.splice(requests[0].deleteDimension.range.startIndex, 1);
    },
  };
  const patch = (item, action='delete') => PATCH(new Request('https://example.test', {
    method:'PATCH', body:JSON.stringify({action,row:item.row,key:approvalKey(item)}),
  }));
  try {
    const [approved, first, second, protectedRow, denied] = await listAccessRequests();
    assert.equal((await patch(protectedRow)).status,403);
    for (const item of [approved,denied]) assert.equal((await patch(item)).status,409);
    rows[2][5]='Approved';
    assert.equal((await patch(first)).status,409);
    rows[2][5]='Pending';
    assert.equal(writes.length,0);
    const results = await Promise.all([patch(first),patch(first)]);
    assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
    assert.deepEqual(writes,[[{deleteDimension:{range:{sheetId:0,dimension:'ROWS',startIndex:2,endIndex:3}}}]]);
    assert.equal((await patch(second,'approve')).status,409);
    assert.deepEqual((await listAccessRequests()).map(r=>r.page),['schedule','prototype','*','schedule']);
  } finally {
    invalidateAccessCache(); delete globalThis.testApprovalSheets; delete process.env.ACCESS_REQUESTS_SPREADSHEET_ID;
  }
});

test('bulk approvals and upgrade lifecycle',async()=>{
  const email='fixture@motorola.com', reviewer='owner@example.test', scopes=[{page:'roadmap',permission:'view'},{page:'schedule-hw',permission:'edit'}];
  assert.ok(validPackageScopes(scopes));
  for (const scope of [{page:'*',permission:'edit'},{page:'prototype',permission:'edit'},{page:'function-tpm',permission:'view'}]) assert.equal(validPackageScopes([scope]),false);
  assert.equal(validPackageScopes([scopes[0],scopes[0]]),false);
  const row=(page,perm,status)=>['now','Test',email,'','Testing',status,page,perm,'user','','','shared-id'];
  const rows=[[...REQUEST_HEADERS],row('roadmap','view','Approved'),row('roadmap','edit','Pending'),row('schedule','view','Pending')];
  const writes=[];
  process.env.ACCESS_REQUESTS_SPREADSHEET_ID='fixture';
  globalThis.testApprovalSheets={
    get:async()=>({data:{sheets:['Requests','Permission Packages'].map((title,sheetId)=>({properties:{title,sheetId}}))}}),
    values:{get:async({range})=>({data:{values:range.startsWith('Requests!')?rows:[['package_id','name','permissions_json'],['pkg','Test package',JSON.stringify(scopes)]]}}),
      batchUpdate:async({requestBody:{data}})=>{writes.push(data);for(const {range,values} of data){const [,col,n]=range.match(/Requests!([FJ])(\d+)/);rows[n-1].splice(col==='F'?5:9,values[0].length,...values[0]);}}},
    batchUpdate:async({requestBody:{requests}})=>{writes.push(requests);for(const {appendCells,updateCells} of requests){
      const values=(appendCells??updateCells).rows[0].values.map(c=>c.userEnteredValue.stringValue);
      if(appendCells)rows.push(values);else rows[updateCells.start.rowIndex].splice(updateCells.start.columnIndex,values.length,...values);
    }},
  };
  try {
    assert.equal((await getAccessProfile(email)).permissions.roadmap,'view');
    const keys=(await listAccessRequests()).slice(1).map(approvalKey);
    rows[2][5]='Denied';
    await assert.rejects(approveSelected(keys,reviewer),/changed/);
    assert.equal(writes.length,0);invalidateAccessCache();
    assert.equal((await getAccessProfile(email)).permissions.roadmap,'view');
    rows[2][5]='Pending';
    await approveSelected(keys,reviewer);
    assert.equal(writes.length,1);assert.equal(rows[3][9],reviewer);
    assert.equal((await getAccessProfile(email)).permissions.roadmap,'edit');
    await assert.rejects(approveSelected(keys,reviewer),/changed/);
    const editorList=process.env.EDITOR_EMAILS;
    try {
      process.env.EDITOR_EMAILS=email;
      const grant=row('*','edit','Pending');grant[8]='admin';rows.push(grant);invalidateAccessCache();
      const protectedKey=approvalKey((await listAccessRequests()).at(-1));
      await assert.rejects(approveSelected([protectedKey],reviewer),/unsupported/);
      assert.equal(writes.length,1);
      grant[5]='Approved';invalidateAccessCache();
      assert.equal((await getAccessProfile(email)).role,'admin');
      grant[5]='Denied';invalidateAccessCache();
      const afterRemoval=await getAccessProfile(email);
      assert.equal(afterRemoval.role,'user');assert.equal(afterRemoval.permissions['*'],'edit');
    } finally { if(editorList===undefined)delete process.env.EDITOR_EMAILS;else process.env.EDITOR_EMAILS=editorList; }
  } finally {delete globalThis.testApprovalSheets;delete process.env.ACCESS_REQUESTS_SPREADSHEET_ID;}
});
