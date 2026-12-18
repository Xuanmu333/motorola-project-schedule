// Offline comparison of the Resource table calculation. No network, cache hits, or private data.
import {strict as assert} from 'node:assert';
import {projectDemandRows, RESOURCE_ARCHIVED_PROJECT} from '../src/lib/resource-model.ts';

const functions = ['TPM','ME','BB','RF','ANT'];
function fixture(count) {
  const projects = Array.from({length:count},(_,i)=>'Project-'+i);
  const allocations = Array.from({length:12},(_,i)=>String(i+1).padStart(2,'0')).flatMap(month=>
    projects.flatMap(project=>functions.map((fn,j)=>({group:'pdiii',period:'2026-'+month,project,function:fn,fte:j/4}))));
  return {projects, allocations};
}
function original(data) {
  const source=item=>item.source??(data.projects.includes(item.project)?'roadmap':'other');
  const rank=key=>key.startsWith(RESOURCE_ARCHIVED_PROJECT+'\0')?1:key.endsWith('\0other')?2:0;
  return [...new Set(data.allocations.filter(r=>r.group==='pdiii'&&r.period==='2026-12').map(r=>r.project+'\0'+source(r)))]
    .sort((a,b)=>rank(a)-rank(b)||a.localeCompare(b)).map(key=>{
      const [project,s]=key.split('\0');
      const rows=data.allocations.filter(r=>r.group==='pdiii'&&r.period==='2026-12'&&r.project===project&&source(r)===s);
      return [key,...functions.map(fn=>rows.filter(r=>r.function===fn).reduce((sum,r)=>sum+r.fte,0)),rows.reduce((sum,r)=>sum+r.fte,0)];
    });
}
const updated=data=>projectDemandRows(data,'pdiii','2026-12').map(r=>[r.key,...functions.map(fn=>r.byFunction.get(fn)??0),r.total]);
function timed(fn,data,samples) {
  const start=performance.now();const result=fn(data);samples.push(performance.now()-start);return result;
}
for(const count of [25,100,500]){
  const data=fixture(count), before=[], after=[];
  assert.deepEqual(original(data),updated(data));
  for(let i=0;i<15;i++) {
    if(i%2){timed(original,data,before);timed(updated,data,after);}
    else {timed(updated,data,after);timed(original,data,before);}
  }
  const median=xs=>xs.sort((a,b)=>a-b)[7], oldMs=median(before),newMs=median(after);
  console.log(JSON.stringify({projects:count,allocationRows:data.allocations.length,beforeMedianMs:oldMs,afterMedianMs:newMs,speedup:oldMs/newMs}));
}
