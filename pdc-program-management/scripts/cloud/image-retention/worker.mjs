import {DAY,digestPattern,INDEX_TYPES,IMAGE_TYPES,trafficNames,retirementClock,deletionPlan} from './plan.mjs';
const project='pdc-digital-system',region='asia-east1',service='pdc-program-management',repo='cloud-run-source-deploy';
const view=`projects/${project}/locations/global/buckets/_Required/views/pdc-retention-run-events`;
const parent=`projects/${project}/locations/${region}/repositories/${repo}/packages/${service}`;
const registry=`${region}-docker.pkg.dev`,image=`${registry}/${project}/${repo}/${service}`;
const ar='https://artifactregistry.googleapis.com/v1/',run1=`https://${region}-run.googleapis.com/apis/serving.knative.dev/v1/namespaces/${project}/`;
const meta='http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token';
const apply=process.argv.slice(2).join(' ')==='--apply';
let token,renew=0;
async function api(url,{method='GET',body,headers,missing=false}={}){
  if(Date.now()>renew){const r=await fetch(meta,{headers:{'Metadata-Flavor':'Google'},redirect:'error',signal:AbortSignal.timeout(10000)});
    if(!r.ok)throw Error('Workload identity unavailable');const v=await r.json();token=v.access_token;renew=Date.now()+(v.expires_in-100)*1000;}
  const r=await fetch(url,{method,redirect:'error',signal:AbortSignal.timeout(45000),headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',...headers},body:body?JSON.stringify(body):undefined});
  if(missing&&r.status===404)return null;
  if(!r.ok)throw Error(method+' '+new URL(url).pathname+' HTTP '+r.status+' '+(await r.json().catch(()=>({}))).error?.status);
  return r.json();
}
async function collect(read,field){const rows=[];let pageToken;do{const r=await read(pageToken);rows.push(...(r[field]??[]));pageToken=r.nextPageToken;}while(pageToken);return rows;}
function digest(uri){if(!uri?.startsWith(image+'@'))return null;const d=uri.slice(image.length+1);return digestPattern.test(d)?d:null;}
async function live(){const r=await api(run1+'services/'+service+'?fields=metadata(uid,generation),status(observedGeneration,conditions,traffic,latestReadyRevisionName,latestCreatedRevisionName)');
  const {metadata:m,status:s}=r;if(!m.uid||Number(m.generation)!==Number(s.observedGeneration)||s.conditions?.find(c=>c.type==='Ready')?.status!=='True'||
    !s.latestReadyRevisionName||s.latestReadyRevisionName!==s.latestCreatedRevisionName)throw Error('Service transition in progress');
  return {uid:m.uid,gen:Number(m.generation),traffic:s.traffic,latest:s.latestReadyRevisionName};
}
async function revisions(){
  const base=`https://run.googleapis.com/v2/projects/${project}/locations/${region}/services/${service}/revisions`;
  const rows=await collect(p=>api(base+'?pageSize=100&fields=revisions(name,containers/image),nextPageToken'+(p?'&pageToken='+encodeURIComponent(p):'')),'revisions');
  const result=new Map();
  for(const row of rows){const name=row.name.split('/').pop(),ids=row.containers.map(c=>digest(c.image));
    if(ids.every(Boolean))result.set(name,ids);
    else if(row.containers.length===1){const s=await api(run1+'revisions/'+encodeURIComponent(name)+'?fields=status/imageDigest');const id=digest(s.status?.imageDigest);if(id)result.set(name,[id]);}
  }return result;
}
async function history(){
  const filter=`resource.type="cloud_run_revision" AND resource.labels.location="${region}" AND resource.labels.service_name="${service}" AND protoPayload.serviceName="run.googleapis.com" AND log_id("cloudaudit.googleapis.com/system_event") AND protoPayload.response.kind="Service" AND protoPayload.response.status.traffic:* AND timestamp>="${new Date(Date.now()-399*DAY).toISOString()}"`;
  // AuditLog is a protobuf Any: request it whole, then discard everything except traffic evidence.
  const fields='nextPageToken,entries(timestamp,protoPayload)';
  const rows=await collect(p=>api('https://logging.googleapis.com/v2/entries:list?fields='+encodeURIComponent(fields),{method:'POST',body:{resourceNames:[view],filter,pageSize:1000,orderBy:'timestamp desc',pageToken:p}}),'entries');
  return rows.map(x=>{const {metadata:m,status:s}=x.protoPayload.response;return {uid:m.uid,gen:Number(m.generation),ready:Number(m.generation)===Number(s.observedGeneration)&&s.conditions?.find(c=>c.type==='Ready')?.status==='True',traffic:s.traffic,time:Date.parse(x.timestamp)+(/\.\d{3}\d*[1-9]\d*Z$/.test(x.timestamp)?1:0)};});
}
async function inventory(){
  const rows=await collect(p=>api(ar+parent+'/versions?view=FULL&pageSize=100&fields=nextPageToken,versions(name,metadata,createTime)'+(p?'&pageToken='+encodeURIComponent(p):'')),'versions');
  const versions=new Map(),indexes=new Map(),created=new Map();
  for(const v of rows){const d=v.name.slice((parent+'/versions/').length),kind=v.metadata?.mediaType;
    if(!v.name.startsWith(parent+'/versions/')||!digestPattern.test(d)||(!INDEX_TYPES.has(kind)&&!IMAGE_TYPES.has(kind)))throw Error('Unsupported inventory entry; not deleting');
    versions.set(d,kind);created.set(d,Date.parse(v.createTime));}
  const all=[...versions].filter(([,kind])=>INDEX_TYPES.has(kind));
  for(let i=0;i<all.length;i+=5)await Promise.all(all.slice(i,i+5).map(async([d])=>{
    const doc=await api(`https://${registry}/v2/${project}/${repo}/${service}/manifests/${d}`,{headers:{Accept:[...INDEX_TYPES].join(', ')}});
    if(!INDEX_TYPES.has(doc.mediaType)||!Array.isArray(doc.manifests))throw Error('Invalid image index');indexes.set(d,doc.manifests);
  }));return {versions,indexes,created};
}
async function execute(){
  const start=await live(), [known,events,{versions,indexes,created}]=await Promise.all([revisions(),history(),inventory()]);
  const retired=retirementClock(events,start,known),protectedIds=new Set();
  for(const name of [...trafficNames(start.traffic),start.latest]){if(!known.has(name))throw Error('Unresolved live image');for(const d of known.get(name))protectedIds.add(d);}
  const check=async()=>{const current=await live();if(current.uid!==start.uid||current.gen!==start.gen||current.latest!==start.latest||JSON.stringify(trafficNames(current.traffic))!==JSON.stringify(trafficNames(start.traffic)))throw Error('Traffic changed; aborting');};
  const plan=deletionPlan(retired,protectedIds,versions,indexes,Date.now(),created);await check();
  console.log(JSON.stringify({mode:apply?'apply':'preview',generation:start.gen,protected:[...protectedIds],retired:retired.size,eligible:plan.length,inventory:versions.size,
    latestRetirement:[...retired].sort((a,b)=>b[1]-a[1]).slice(0,1).map(([digest,t])=>({digest,eligibleAt:new Date(t+30*DAY).toISOString()}))}));
  for(const digest of plan){
    console.log(JSON.stringify({action:apply?'delete':'would-delete',package:service,digest}));
    if(!apply)continue;
    await check();
    const path=ar+parent+'/versions/'+digest;
    const op=await api(path+'?force=true',{method:'DELETE',missing:true});
    if(op?.error)throw Error('Registry rejected delete');
    if(!op||op.done)continue;
    let gone=false;for(let n=0;n<20;n++){await new Promise(r=>setTimeout(r,1000));if(!await api(path+'?fields=name',{missing:true})){gone=true;break;}}
    if(!gone)throw Error('Deletion not confirmed; stop here and retry next run');
  }
}
execute().catch(e=>{console.error(e.message);process.exitCode=1;});
