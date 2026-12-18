import assert from 'node:assert/strict';
import {after, test} from 'node:test';
import {readFile} from 'node:fs/promises';
import {registerHooks} from 'node:module';
const srcUrl=new URL('../src/',import.meta.url).href;
const approvalUrl=new URL('../src/lib/access-approval.ts',import.meta.url).href;
const source=await readFile(new URL(approvalUrl),'utf8');
const owner=source.match(/const CODE_OWNER_EMAILS = \["([^"]+)"\]/)[1];
const moduleUrl=code=>'data:text/javascript,'+encodeURIComponent(code);
const approvalMock=moduleUrl(`export * from ${JSON.stringify(approvalUrl)}; export async function listAccessRequests(){return [{row:2,status:'Pending',role:'admin',page:'*'},{row:3,status:'Pending',role:'user',page:'roadmap'}]} export async function reviewAccessRequest(){globalThis.__adminOwnerTest.reviewed=true} export async function getAccessProfile(email){ return {email,role:globalThis.__adminOwnerTest.role,canSignIn:true,permissions:{'*':'edit'}}; }`);
const authMock=moduleUrl('export async function auth(){const t=globalThis.__adminOwnerTest;return t.email?{user:{email:t.email}}:null;}');
const nextMock=moduleUrl('export const NextResponse={json:(body,init)=>Response.json(body,init)};');
const hook=registerHooks({resolve(specifier,context,next){
 if(specifier==='@/auth')return next(authMock,context);
 if(specifier==='@/lib/access-approval')return next(approvalMock,context);
 if(specifier==='next/server')return next(nextMock,context);
 if(specifier.startsWith('@/'))return next(new URL('../src/'+specifier.slice(2)+'.ts',import.meta.url).href,context);
 if(specifier.startsWith('.')&&context.parentURL?.startsWith(srcUrl)&&!/\.[a-z]+$/i.test(specifier))return next(new URL(specifier+'.ts',context.parentURL).href,context);
 return next(specifier,context);
}});
const guard=await import('../src/lib/auth-guard.ts');
const {approvalKey}=await import('../src/lib/approval-packages.ts');
const me=await import('../src/app/api/me/route.ts');
const routes=await Promise.all(['access-requests','access-pages','roles','permission-packages','project-classifications','page-integrations','product-status'].map(name=>import(`../src/app/api/admin/${name}/route.ts`)));
hook.deregister();
after(()=>{delete globalThis.__adminOwnerTest;});
const session=(email,role='user')=>{globalThis.__adminOwnerTest={email,role};};
test('the owner can administer and sees the badge capability',async()=>{
 session(owner.toUpperCase(),'super_admin');
 assert.equal((await guard.requireAdministrationOwner()).ok,true);
 const profile=await (await me.GET(new Request('https://example.test/api/me'))).json();
 assert.equal(profile.canAdmin,true);assert.equal(profile.canManageAdministrators,true);
});
test('delegated administrators can enter Admin but cannot manage administrator grants',async()=>{
 for(const role of ['user','admin','super_admin']){
  session('another-person@example.test',role);
  const result=await guard.requireAdministrationOwner();assert.equal(result.ok,false);assert.equal(result.response.status,403);
  const profile=await (await me.GET(new Request('https://example.test/api/me'))).json();assert.equal(profile.canAdmin,role!=='user');assert.equal(profile.canManageAdministrators,false);
  if(role!=='user')assert.equal((await routes[2].POST(new Request('https://example.test',{method:'POST'}))).status,403);
 }
});
test('delegates can review ordinary requests but cannot see or alter administrator grants',async()=>{
 const patch=(row,action)=>routes[0].PATCH(new Request('https://example.test',{method:'PATCH',body:JSON.stringify({row,action,key:approvalKey(row===2?{row,role:'admin',page:'*'}:{row,role:'user',page:'roadmap'}),page:'roadmap',permission:'view'})}));
 for(const role of ['admin','super_admin']){
  session('delegate@example.test',role);
  assert.deepEqual((await (await routes[0].GET()).json()).requests.map(r=>r.row),[3]);
  for(const action of ['approve','deny','update','delete'])assert.equal((await patch(2,action)).status,403);
  assert.equal(globalThis.__adminOwnerTest.reviewed,undefined);
  assert.equal((await patch(3,'approve')).status,200);assert.equal(globalThis.__adminOwnerTest.reviewed,true);
 }
});
test('every Admin data and write endpoint rejects other users and anonymous requests',async()=>{
 for(const route of routes)for(const [method,handler]of Object.entries(route).filter(([method,value])=>['GET','POST','PATCH'].includes(method)&&typeof value==='function')){
  {
   session('another-person@example.test','user');
   const response=await handler(new Request('https://example.test/api/admin/test',{method}));assert.equal(response.status,403);
  }
  session(null);const response=await handler(new Request('https://example.test/api/admin/test',{method}));assert.equal(response.status,401);
 }
 session(null);assert.equal((await (await me.GET(new Request('https://example.test/api/me'))).json()).canAdmin,false);
});
