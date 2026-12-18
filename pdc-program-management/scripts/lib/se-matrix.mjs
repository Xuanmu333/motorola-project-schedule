import {createHash} from 'node:crypto';
import {SE_TABLES,SE_MEMBER_FIELDS,readSeTables,readSeGenerations} from '../../src/lib/se-data.ts';

// Source labels are preserved; ambiguous units are left unspecified.
const groups={
  'Industrial design':{'CG type':null,'inlay type':null,'deco ratio':'%','Phone Z':'mm',Weight:'g'},
  Display:{'display inch':'in'},
  Mainboard:{SLP:null},
  Camera:Object.fromEntries(['Main','Wide','Tele1','Tele2','Selfie'].flatMap(s=>[[s+' mega','MP'],[s+' inch',null],...(/^Tele/.test(s)?[[s+' zoom','×']]:[])])),
  'Battery & charging':{capacity:'mAh','Capa/Vol':'','Si%':'%',ED:'',Charging:'W','WLC charging':'W'},
  'Audio & haptics':{'TOP SPK':null,'BOT SPK':null,Vibrator:null,MIC:''},
  Thermal:{'VC area':''}, Protection:{IPXX:null,'IPX8 height':'m'}
};
const catalog=new Map(Object.entries(groups).flatMap(([group,fields])=>Object.entries(fields).map(([label,unit])=>[label,[group,unit]])));
const key=s=>s.toLowerCase().replace(/%/g,' percent').replace(/[^a-z0-9]+/g,'_').replace(/^_|_$/g,'');
export function normalizeSe(rows,years,explicitGeneration=false){
  const [products,metrics,specs,members]=Object.values(SE_TABLES).map(header=>[header]);
  if(explicitGeneration)members[0]=SE_MEMBER_FIELDS;
  const metricsByKey=new Map(),seen=new Set();
  const blocks=rows.flatMap((r,i)=>String(r[0]??'').trim()==='Launch Date'?[i]:[]);
  if(!blocks.length || blocks.length!==years.length || new Set(years).size!==years.length)throw Error('Supply one distinct cohort year per source block');
  for(const [b,start] of blocks.entries()){
    const year=Number(years[b]);
    if(!Number.isInteger(year)||year<2000||year>2100)throw Error('Invalid cohort year');
    const labels=rows[start-1], brands=rows[start-2];
    const fields=[];
    for(let r=start+1;r<(blocks[b+1]!==undefined?blocks[b+1]-2:rows.length);r++){
      const label=String(rows[r][0]??'').trim();
      if(!label){if(rows[r].some(v=>String(v).trim()))throw Error('Unlabelled specification row '+(r+1));continue;}
      const k=key(label); if(!k || fields.some(f=>f.k===k))throw Error('Duplicate or invalid metric '+label);
      const [module,unit]=catalog.get(label)??['Other',null];
      if(!metricsByKey.has(k)){metricsByKey.set(k,label);metrics.push([k,module,label,unit===null?'text':'number',unit??'']);}
      if(metricsByKey.get(k)!==label)throw Error('Metric key collision '+label);
      fields.push({k,r});
    }
    let brand='';
    for(let c=1;c<labels.length;c++){
      if(String(brands[c]??'').trim())brand=String(brands[c]).trim();
      const name=String(labels[c]??'').trim();if(!name||name==='/')continue;
      if(!brand)throw Error('Missing brand in source');
      const id='se_'+createHash('sha256').update(JSON.stringify([year,brand,name])).digest('hex').slice(0,24);
      if(seen.has(id))throw Error('Duplicate product in cohort');seen.add(id);
      const raw=String(rows[start][c]??'').trim(), date=/^(?:20)?(\d{2})[/\-](0?[1-9]|1[0-2])$/.exec(raw);
      if(raw&&!date)throw Error('Unexpected launch month '+raw);
      products.push([id,brand,name,date?'20'+date[1]+'-'+date[2].padStart(2,'0'):'']);
      let col='', n=c+1;
      while(n){n--;col=String.fromCharCode(65+n%26)+col;n=Math.floor(n/26);}
      members.push(explicitGeneration?[id,col,String(b+1)]:[id,col]);
      for(const {k,r} of fields){const value=String(rows[r][c]??'');if(value.trim())specs.push([id,k,value]);}
    }
  }
  return [products,metrics,specs,members];
}

// Incremental imports may add later cohorts only; changed or removed historical cells are never overwritten.
export function newCohortRows(existing, next) {
  if(existing[3]?.[0]?.[2]==="generation"){
    const current=readSeTables(existing),source=readSeTables(next);
    const known=new Set(current.products.map(p=>p.id)),imported=new Set(source.products.map(p=>p.id));
    if(current.products.some(p=>/^se_[a-f0-9]{24}$/.test(p.id)&&!imported.has(p.id)))throw Error('Historical source identities changed; no overwrite allowed');
    const fresh=new Set(source.products.filter(p=>!known.has(p.id)).map(p=>p.id));
    const knownMetrics=new Map(current.metrics.map(m=>[m.key,m]));
    if(source.metrics.some(m=>knownMetrics.has(m.key)&&JSON.stringify(m)!==JSON.stringify(knownMetrics.get(m.key))))throw Error('Existing SE metric definition changed');
    const extra=next.map((rows,i)=>rows.slice(1).filter(row=>i===1?!knownMetrics.has(row[0]):fresh.has(row[0])));
    const merged=readSeTables(existing.map((rows,i)=>[...rows,...extra[i]]));
    readSeGenerations([],merged.products); // Never displace a manually assigned generation/group.
    return extra;
  }
  const sameRow=(a,b)=>a.length<=b.length && b.every((v,c)=>String(a[c]??'')===String(v));
  const extra=next.map((rows,i)=>{
    if(!existing[i]?.length || existing[i].some((row,r)=>!rows[r] || !sameRow(row,rows[r])))
      throw Error('Existing SE database differs from historical source; no overwrite allowed');
    return rows.slice(existing[i].length);
  });
  const newIds=new Set(extra[0].map(r=>r[0]));
  if(!extra[0].length || [...extra[2],...extra[3]].some(r=>!newIds.has(r[0])))
    throw Error('Only new products can be appended');
  return extra;
}
