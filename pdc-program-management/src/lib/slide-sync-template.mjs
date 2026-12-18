import {planSlideWrite} from "./slide-sync-plan.mjs";

// Keep the originals on their own page: Slides' duplicateObject retains native
// text/cell margins that createShape/createTable cannot set through the API.
const markers={text:"PDC_SYNC_SEED_TEXT_V1",tile:"PDC_SYNC_SEED_TILE_V1",table:"PDC_SYNC_SEED_TABLE_V1"};
const plain=t=>(t?.textElements??[]).map(e=>e.textRun?.content??"").join("").trim();
const points=d=>d?.unit==="EMU"?d.magnitude/12700:d?.unit==="PT"?d.magnitude:0;
export function findSlideSeeds(page){
  const seeds={};
  for(const el of page?.pageElements??[]){
    const label=el.table?plain(el.table.tableRows?.[0]?.tableCells?.[0]?.text):plain(el.shape?.text);
    const key=Object.keys(markers).find(k=>markers[k]===label);
    if(!key)continue;
    if(seeds[key] || (key==="table"?el.table?.rows!==1||el.table?.columns!==1:!el.shape||!points(el.size?.width)||!points(el.size?.height)))
      throw Error("Invalid or duplicate Sync template objects.");
    seeds[key]=el;
  }
  if(Object.keys(seeds).length!==3)throw Error("Paste all three Sync template objects on the selected slide first.");
  return seeds;
}

export function planTemplateWrite(projectId,target,deck,parts){
  const seeds=findSlideSeeds(deck.slides?.find(p=>p.objectId===target.pageId));
  const batch=planSlideWrite(projectId,target,deck,parts,"seed-v1");
  const requests=[];
  for(const el of Object.values(seeds)){
    if(el.transform?.translateX===-2000 && el.transform.unit==="PT" ||
       el.transform?.translateX===-25400000 && el.transform.unit==="EMU")continue;
    requests.push({updatePageElementTransform:{objectId:el.objectId,applyMode:"ABSOLUTE",transform:{scaleX:1,scaleY:1,translateX:-2000,translateY:0,unit:"PT"}}});
  }
  for(const r of batch.requests){
    const obj=r.createTable??r.createShape;
    if(!obj){
      requests.push(r);continue;
    }
    const seed=r.createTable?seeds.table:obj.shapeType==="ROUND_RECTANGLE"?seeds.tile:seeds.text;
    const {objectId,elementProperties:{size,transform}}=obj;
    requests.push({duplicateObject:{objectId:seed.objectId,objectIds:{[seed.objectId]:objectId}}},
      {deleteText:{objectId,...(r.createTable?{cellLocation:{rowIndex:0,columnIndex:0}}:{}),textRange:{type:"ALL"}}});
    if(r.createTable){
      const cellLocation={rowIndex:0,columnIndex:0};
      for(let n=obj.columns-1;n>0;n-=20)requests.push({insertTableColumns:{tableObjectId:objectId,cellLocation,insertRight:true,number:Math.min(n,20)}});
      for(let n=obj.rows-1;n>0;n-=20)requests.push({insertTableRows:{tableObjectId:objectId,cellLocation,insertBelow:true,number:Math.min(n,20)}});
    }
    requests.push({updatePageElementTransform:{objectId,applyMode:"ABSOLUTE",transform:r.createTable?transform:
      {...transform,scaleX:points(size.width)/points(seed.size.width),scaleY:points(size.height)/points(seed.size.height)}}});
  }
  return {...batch,requests};
}
