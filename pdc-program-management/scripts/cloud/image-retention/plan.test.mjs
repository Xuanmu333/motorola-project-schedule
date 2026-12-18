import test from 'node:test';
import assert from 'node:assert/strict';
import {DAY,IMAGE_TYPES,INDEX_TYPES,retirementClock,deletionPlan} from './plan.mjs';

const d=n=>'sha256:'+n.toString(16).padStart(64,'0');
const rev=new Map([['a',[d(1)]],['b',[d(2)]],['c',[d(1)]]]);
const full=name=>[{revisionName:name,percent:100}];
const at=(gen,time,traffic)=>({uid:'service',ready:true,gen,time,traffic});
const clock=(events,latest=events.at(-1))=>retirementClock(events,latest,rev);
const image=[...IMAGE_TYPES][0],index=[...INDEX_TYPES][0];
const versions=new Map([[d(1),image],[d(2),image],[d(3),image]]);
const pick=(times,now)=>deletionPlan(times,new Set([d(2)]),versions,new Map(),now);

test('30 full days from confirmed exit, not upload; active and never-served images stay',()=>{
  const t=48*DAY, times=clock([at(1,DAY,full('a')),at(2,t,full('b'))]);
  assert.deepEqual(pick(times,t+30*DAY-1),[]);
  assert.deepEqual(pick(times,t+30*DAY),[d(1)]);
});
test('rollback, traffic splitting, tagged URLs and reusing an image postpone deletion',()=>{
  const events=[at(1,0,full('a')),at(2,DAY,full('b')),at(3,2*DAY,full('c')),
    at(4,3*DAY,[{revisionName:'c',percent:5},{revisionName:'b',percent:95}]),
    at(5,4*DAY,[...full('b'),{revisionName:'c',tag:'rollback'}])];
  assert.equal(clock(events).has(d(1)),false);
  assert.equal(clock([...events,at(6,5*DAY,full('b'))]).get(d(1)),5*DAY);
});
test('unknown history extends deadlines; stale current traffic aborts',()=>{
  const events=[at(1,DAY,full('a')),at(2,2*DAY,full('b')),at(4,9*DAY,full('b'))];
  assert.equal(clock(events).get(d(1)),9*DAY);
  assert.equal(clock([...events,at(5,10*DAY,full('unknown')),at(6,11*DAY,full('b'))]).get(d(1)),11*DAY);
  assert.throws(()=>clock(events,at(5,10*DAY,full('b'))));
  assert.throws(()=>clock(events,{...events.at(-1),uid:'recreated'}));
  assert.throws(()=>clock([...events,at(4,9*DAY,full('a'))]));
});
test('OCI parents must be expired as a whole; protect shared layers and explicitly link attestations',()=>{
  const inventory=new Map([...versions,[d(4),index],[d(5),index],[d(6),image]]);
  const attest={digest:d(6),annotations:{'vnd.docker.reference.type':'attestation-manifest','vnd.docker.reference.digest':d(1)}};
  const graph=new Map([[d(4),[{digest:d(1)},attest]],[d(5),[{digest:d(1)},{digest:d(2)}]]]);
  const retired=new Map([[d(1),0]]);
  const created=new Map([[d(4),0],[d(5),0]]);
  const run=live=>deletionPlan(retired,new Set(live),inventory,graph,31*DAY,created);
  assert.deepEqual(run([d(2)]),[d(4),d(6)]);
  assert.deepEqual(run([d(4),d(2)]),[]);
  created.set(d(4),DAY);
  assert.deepEqual(run([d(2)]),[]);
  created.set(d(4),0);
  retired.set(d(4),30*DAY);
  assert.deepEqual(run([d(2)]),[]);
  retired.delete(d(4));
  graph.get(d(4))[1]={...attest,annotations:{...attest.annotations,'vnd.docker.reference.digest':d(3)}};
  assert.deepEqual(run([d(2)]),[]);
});
