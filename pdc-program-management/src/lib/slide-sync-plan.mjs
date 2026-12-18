import {createHash,randomUUID} from "node:crypto";
import {SaxesParser} from "saxes";

export function slideDestination(value){
  if(typeof value!=="string" || value.length>2000)throw Error("Invalid Slides URL.");
  if(!value.trim())return null;
  const url=new URL(value.trim()), deck=url.pathname.match(/^\/presentation\/(?:u\/\d+\/)?d\/([\w-]+)\/(?:edit|present|preview)\/?$/);
  const slides=[...url.searchParams.getAll("slide"),...new URLSearchParams(url.hash.slice(1)).getAll("slide")];
  if(url.origin!=="https://docs.google.com" || url.username || url.password || !deck || new Set(slides).size!==1 || !/^id\.[\w:-]+$/.test(slides[0]))throw Error("Paste a Google Slides link to a specific page.");
  return {presentationId:deck[1],pageId:slides[0].slice(3)};
}
const hash=value=>createHash("sha256").update(value).digest("hex");
const rgb=hex=>({red:parseInt(hex.slice(0,2),16)/255,green:parseInt(hex.slice(2,4),16)/255,blue:parseInt(hex.slice(4,6),16)/255});
const pt=magnitude=>({magnitude,unit:"PT"});
// Translate only the paragraphs emitted by weekly-slides/page.mjs; project text is XML-escaped there.
function textRequests(objectId,xml,scale,cellLocation){
  const target=cellLocation?{objectId,cellLocation}:{objectId};
  let text="",inText=false,style=null,start=0,paraStart=0,para={},preset="",level=0,markerSize=0,fontSize,spaceKey;
  const ranges=[],paragraphs=[],parser=new SaxesParser({fragment:true});
  const color=hex=>({opaqueColor:{rgbColor:rgb(hex)}});
  function addStyle(startIndex,endIndex,style){
    if(endIndex>startIndex)ranges.push({updateTextStyle:{...target,textRange:{type:"FIXED_RANGE",startIndex,endIndex},style,fields:Object.keys(style).join(",")}});
  }
  parser.on("opentag",({name,attributes:a})=>{
    if(name==="a:p"){if(paragraphs.length)text+="\n";paraStart=text.length;preset="";markerSize=0;level=0;para={};}
    if(name==="a:pPr"){
      const left=Number(a.marL||0);
      level=Number(a.lvl||0);
      para.alignment=a.algn==="ctr"?"CENTER":"START";
      para.indentStart=pt(left/12700*scale);
      para.indentFirstLine=pt((left+Number(a.indent||0))/12700*scale);
    }
    if(name==="a:buChar")preset="BULLET_DISC_CIRCLE_SQUARE";
    if(name==="a:buAutoNum")preset="NUMBERED_DIGIT_ALPHA_ROMAN";
    if(name==="a:buSzPts")markerSize=Number(a.val)/100*scale;
    if(name==="a:defRPr"){
      fontSize=pt(Number(a.sz)/100*scale);
      // The original Google PPTX import places a native bullet at its centre.
      if(preset)para.indentFirstLine.magnitude+=(markerSize||fontSize.magnitude)/2;
    }
    if(name==="a:spcPct")para.lineSpacing=Number(a.val)/1000;
    if(name==="a:spcBef")spaceKey="spaceAbove";
    if(name==="a:spcAft")spaceKey="spaceBelow";
    if(name==="a:spcPts" && spaceKey)para[spaceKey]=pt(Number(a.val)/100*scale);
    if(name==="a:rPr"){
      const fontSize=pt(Number(a.sz)/100*scale);
      start=text.length;style={fontFamily:"Montserrat",fontSize,bold:a.b==="1",italic:a.i==="1",underline:a.u==="sng",strikethrough:a.strike==="sngStrike"};
    }
    if(name==="a:srgbClr" && style)style.foregroundColor=color(a.val);
    if(name==="a:t")inText=true;
  });
  parser.on("text",v=>{if(inText)text+=v;});
  parser.on("closetag",({name})=>{
    if(name==="a:t")inText=false;
    if(name==="a:spcBef" || name==="a:spcAft")spaceKey=undefined;
    if(name==="a:r"){addStyle(start,text.length,style);style=null;}
    if(name==="a:p")paragraphs.push({start:paraStart,end:text.length,style:para,preset,level,fontSize});
  });
  parser.write(xml).close();
  if(!text)return [];
  let inserted="",group;
  const lists=[],defaults=[],layout=[];
  for(const [i,p] of paragraphs.entries()){
    if(i)inserted+="\n";
    const textRange=i===paragraphs.length-1?{type:"FROM_START_INDEX",startIndex:p.start}:{type:"FIXED_RANGE",startIndex:p.start,endIndex:p.end+1};
    // Style the paragraph terminator too: it controls empty lines and the native list marker.
    defaults.push({updateTextStyle:{...target,textRange,style:{fontFamily:"Montserrat",fontSize:p.fontSize,foregroundColor:color("000000"),bold:false,italic:false,underline:false,strikethrough:false},fields:"fontFamily,fontSize,foregroundColor,bold,italic,underline,strikethrough"}});
    const style={...p.style,spaceAbove:pt((p.style.spaceAbove?.magnitude??0)+(paragraphs[i-1]?.style.spaceBelow?.magnitude??0)),spaceBelow:i===paragraphs.length-1?p.style.spaceBelow:pt(0),spacingMode:"NEVER_COLLAPSE"};
    layout.push({updateParagraphStyle:{...target,textRange,style,fields:Object.keys(style).join(",")}});
    const from=inserted.length;
    inserted+=(p.preset?"\t".repeat(p.level):"")+text.slice(p.start,p.end);
    if(!p.preset){group=null;continue;}
    if(!group||group.bulletPreset!==p.preset){
      group={...target,bulletPreset:p.preset,textRange:{type:"FIXED_RANGE",startIndex:from,endIndex:from}};
      lists.push(group);
    }
    group.textRange.endIndex=inserted.length;
  }
  // Creating native lists consumes indentation tabs. Process ranges back to front;
  // subsequent text styles address the plain text after all tabs have been consumed.
  return [{insertText:{...target,text:inserted}},...lists.reverse().map(createParagraphBullets=>({createParagraphBullets})),...defaults,...ranges,...layout];
}
function scheduleRequests(objectId,p,elementProperties,scale){
  const {rows,columns,cells,horizontal,vertical}=p.table;
  const requests=[{createTable:{objectId,rows,columns,elementProperties}},
    {updateTableColumnProperties:{objectId,tableColumnProperties:{columnWidth:pt(p.w*scale/columns)},fields:"columnWidth"}},
    {updateTableRowProperties:{objectId,tableRowProperties:{minRowHeight:pt(p.h*scale/rows)},fields:"minRowHeight"}}];
  function borders(borderPosition,rule,tableRange){
    requests.push({updateTableBorderProperties:{objectId,borderPosition,tableRange,tableBorderProperties:{weight:pt(rule.weight*scale),dashStyle:"SOLID",tableBorderFill:{solidFill:{color:{rgbColor:rgb(rule.color)}}}},fields:"weight,dashStyle,tableBorderFill"}});
  }
  borders("ALL",vertical);
  for(const pos of ["TOP","BOTTOM","INNER_HORIZONTAL"])borders(pos,horizontal);
  for(const {location,rowSpan,columnSpan,fill,paragraphs} of cells){
    const tableRange={location,rowSpan,columnSpan};
    if(rowSpan>1||columnSpan>1)requests.push({mergeTableCells:{objectId,tableRange}});
    requests.push({updateTableCellProperties:{objectId,tableRange,tableCellProperties:{contentAlignment:"MIDDLE",tableCellBackgroundFill:fill?{solidFill:{color:{rgbColor:rgb(fill)}}}:{propertyState:"NOT_RENDERED"}},fields:"contentAlignment,tableCellBackgroundFill"}},
      ...textRequests(objectId,paragraphs,scale,location));
  }
  return requests;
}
export function planSlideWrite(projectId,target,deck,parts,formatVersion=4){
  const page=deck.slides?.find(p=>p.objectId===target.pageId);
  if(!page||!deck.revisionId||!parts.length)throw Error("Missing target page, revision or render.");
  const prefix="pdc_"+hash(JSON.stringify([projectId,target.presentationId,target.pageId])).slice(0,16)+"_";
  const belongs=e=>e.objectId?.startsWith(prefix)&&e.description?.startsWith("PDC Sync "+prefix);
  const hasOwnedChild=e=>e.elementGroup?.children?.some(c=>belongs(c)||hasOwnedChild(c));
  const elements=page.pageElements??[];
  if(elements.some(hasOwnedChild))throw Error("Ungroup PDC elements before syncing this page.");
  const old=elements.filter(e=>belongs(e)&&(e.shape||e.table)&&!e.elementGroup);
  const points=d=>d?.unit==="EMU"?d.magnitude/12700:d?.unit==="PT"?d.magnitude:0;
  const w=points(deck.pageSize?.width),h=points(deck.pageSize?.height),scale=Math.min(w/720,h/405);
  if(!(scale>0))throw Error("Unknown page size.");
  parts=parts.flatMap(p=>p.table && p.w*scale/p.table.columns<32?p.narrow:[p]);
  const signature="PDC Sync "+prefix+hash(JSON.stringify([formatVersion,w,h,parts]));
  // Even an unchanged delivery must advance the revision: an older task may have
  // read a transient source value and still be preparing a write against this revision.
  if(old.length===parts.length && old.every(e=>e.description.split(" @")[0]===signature))
    return {writeControl:{requiredRevisionId:deck.revisionId},requests:[{updatePageElementAltText:{objectId:old[0].objectId,description:signature+" @"+randomUUID()}}]};
  const requests=old.map(e=>({deleteObject:{objectId:e.objectId}})),ids=[];
  const run=randomUUID().slice(0,8);
  for(const [i,p] of parts.entries()){
    const objectId=prefix+run+"_"+i;ids.push(objectId);
    const elementProperties={pageObjectId:page.objectId,size:{width:pt(p.w*scale),height:pt(p.h*scale)},transform:{scaleX:1,scaleY:1,translateX:(w-720*scale)/2+p.x*scale,translateY:(h-405*scale)/2+p.y*scale,unit:"PT"}};
    if(p.table)requests.push(...scheduleRequests(objectId,p,elementProperties,scale));
    else requests.push({createShape:{objectId,shapeType:p.radius?"ROUND_RECTANGLE":p.paragraphs&&!p.fill?"TEXT_BOX":"RECTANGLE",elementProperties}},
      {updateShapeProperties:{objectId,shapeProperties:{outline:{propertyState:"NOT_RENDERED"},shapeBackgroundFill:p.fill?{solidFill:{color:{rgbColor:rgb(p.fill)},alpha:1}}:{propertyState:"NOT_RENDERED"},contentAlignment:p.middle?"MIDDLE":"TOP"},fields:"outline,shapeBackgroundFill,contentAlignment"}},
    );
    requests.push({updatePageElementAltText:{objectId,title:p.name,description:signature}});
    if(p.paragraphs)requests.push(...textRequests(objectId,p.paragraphs,scale));
  }
  requests.push({updatePageElementsZOrder:{pageElementObjectIds:ids,operation:"SEND_TO_BACK"}});
  return {writeControl:{requiredRevisionId:deck.revisionId},requests};
}
