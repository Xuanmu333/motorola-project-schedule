export const DAY = 86_400_000;
export const digestPattern = /^sha256:[a-f0-9]{64}$/;
export const INDEX_TYPES = new Set(['application/vnd.oci.image.index.v1+json','application/vnd.docker.distribution.manifest.list.v2+json']);
export const IMAGE_TYPES = new Set(['application/vnd.oci.image.manifest.v1+json','application/vnd.docker.distribution.manifest.v2+json']);

// A tagged revision is reachable even at 0%. A percentage split protects every serving revision.
export function trafficNames(traffic) {
  if (!Array.isArray(traffic) || traffic.reduce((n,x)=>n+(x.percent??0),0)!==100 ||
      traffic.some(x=>!x.revisionName || !Number.isInteger(x.percent??0) || (x.percent??0)<0)) throw Error('Incomplete traffic snapshot');
  return [...new Set(traffic.filter(x=>x.percent>0||x.tag).map(x=>x.revisionName))].sort();
}

export function retirementClock(events, live, revisions) {
  const retired=new Map(), records=new Map();
  for(const e of events) {
    if (e.uid!==live.uid || !e.ready) continue;
    const prior=records.get(e.gen), names=trafficNames(e.traffic);
    if (!Number.isSafeInteger(e.gen) || !Number.isFinite(e.time)) throw Error('Invalid cutover event');
    if(prior && JSON.stringify(prior.names)!==JSON.stringify(names)) throw Error('Conflicting traffic records');
    // Use the latest confirmation of a transition, never an earlier request timestamp.
    if(!prior || prior.time<e.time) records.set(e.gen,{...e,names});
  }
  const ordered=[...records.values()].sort((a,b)=>a.gen-b.gen);
  const last=ordered.at(-1);
  if (!last || last.gen!==live.gen || JSON.stringify(last.names)!==JSON.stringify(trafficNames(live.traffic))) throw Error('Live traffic not yet confirmed by audit history');
  let active=new Set(), previous=0, uncertain=false, time=0;
  for(const e of ordered) {
    time=Math.max(time,e.time);
    const ids=e.names.flatMap(name=>revisions.get(name)??[]);
    if(e.names.some(name=>!revisions.has(name))){uncertain=true;continue;}
    if(uncertain||e.gen!==previous+1) for(const key of retired.keys())retired.set(key,time);
    const next=new Set(ids);
    for(const id of active) if(!next.has(id)) retired.set(id,time);
    for(const id of next) retired.delete(id);
    active=next;previous=e.gen;uncertain=false;
  }
  if(uncertain)throw Error('Unknown live revision');
  return retired;
}

// Delete an index only when every runnable child is proven expired. Its attestation
// must explicitly reference a child of the same index. Never delete a shared child
// while an unexpired index still references it.
export function deletionPlan(retired, liveIds, versions, indexes, now, created) {
  const leaves=new Set([...retired].filter(([d,t])=>now-t>=30*DAY && IMAGE_TYPES.has(versions.get(d)) && !liveIds.has(d)).map(([d])=>d));
  const parents=new Map(), removable=new Set(), attestations=new Set();
  for(const [parent,children] of indexes) {
    if(!children.length||children.some(c=>!digestPattern.test(c.digest)))throw Error('Incomplete image index');
    for(const c of children) {if(!parents.has(c.digest))parents.set(c.digest,[]);parents.get(c.digest).push(parent);}
    const real=children.filter(c=>c.annotations?.['vnd.docker.reference.type']!=='attestation-manifest');
    const attest=children.filter(c=>!real.includes(c));
    // An index assembled after its child last went offline is not evidence
    // of that index's retirement. Also honor any directly observed index rollback.
    if(liveIds.has(parent)||(retired.has(parent)&&now-retired.get(parent)<30*DAY)||!real.length||
      !real.every(c=>leaves.has(c.digest)&&created.get(parent)<=retired.get(c.digest))||
      !attest.every(c=>!liveIds.has(c.digest)&&real.some(x=>x.digest===c.annotations?.['vnd.docker.reference.digest'])))continue;
    removable.add(parent);for(const c of attest)attestations.add(c.digest);
  }
  // Nested indexes are deliberately not traversed for deletion.
  for(const d of [...removable])if(parents.has(d))removable.delete(d);
  const safeChild=d=>!liveIds.has(d)&&(parents.get(d)??[]).every(p=>removable.has(p));
  return [...removable,...new Set([...leaves,...attestations].filter(safeChild))];
}
