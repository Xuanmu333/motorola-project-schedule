import { ISSUE_RISK_COLORS } from "../../src/lib/issue-rich-text.ts";
import { modeRgb, modeHsl, useMode } from "culori/fn";

const rgb=useMode(modeRgb);
useMode(modeHsl);
const ink="142638", body="202A31", secondary="84909A";
const header="E7E9F1";
const milestoneHeaders=new Map([["OK2Pilot","OK2P"],["OK2Ramp","OK2R"],["OK2Ship","OK2S"]]);
const heatColors={low:"E0EFE5",middle:"F8ECCC",high:"F8DFDD",neutral:"EFF1F3"};
const emu=points=>Math.round(points*12700);
export const escapeXml=value=>String(value??"").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,"")
  .replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
const solid=color=>'<a:solidFill><a:srgbClr val="'+color+'"/></a:solidFill>';
const bounds=(x,y,w,h)=>'<a:off x="'+emu(x)+'" y="'+emu(y)+'"/><a:ext cx="'+emu(w)+'" cy="'+emu(h)+'"/>';
const padding='lIns="0" rIns="0" tIns="0" bIns="0"';
function cssHex(value) {
  const c=rgb(value);
  return c && ["r","g","b"].map(k=>Math.round(255*Math.max(0,Math.min(1,1-(1-c[k])*(c.alpha??1)))).toString(16).padStart(2,"0")).join("");
}
const fontTags='<a:latin typeface="Montserrat"/><a:ea typeface="Montserrat"/><a:cs typeface="Montserrat"/>';
function run(text,{size=9,color=body,bold=false,italic=false,underline=false,strike=false}={}) {
  return '<a:r><a:rPr lang="en-US" sz="'+Math.round(100*size)+'" b="'+Number(bold)+'" i="'+Number(italic)+'" u="'+(underline?"sng":"none")+'" strike="'+(strike?"sngStrike":"noStrike")+'">'+solid(color)+fontTags+'</a:rPr><a:t>'+escapeXml(text)+'</a:t></a:r>';
}
function paragraph(runs,{center=false,depth=0,bullet="",before=0,after=0,spacing=100,size=9}={}) {
  const circleStyle=bullet==="●"||bullet==="○"?'<a:buClr><a:srgbClr val="000000"/></a:buClr><a:buSzPts val="'+Math.round(size*100)+'"/>':"";
  const marker=bullet==="ordered"?'<a:buFont typeface="Montserrat"/><a:buAutoNum type="arabicPeriod"/>':bullet?circleStyle+'<a:buFont typeface="Montserrat"/><a:buChar char="'+bullet+'"/>':'<a:buNone/>';
  return '<a:p><a:pPr algn="'+(center?"ctr":"l")+'" marL="'+emu(depth*13)+'" indent="'+emu(bullet?-9:0)+'" lvl="'+Math.min(8,Math.max(0,depth-1))+'"><a:lnSpc><a:spcPct val="'+Math.round(spacing*1000)+'"/></a:lnSpc><a:spcBef><a:spcPts val="'+Math.round(before*100)+'"/></a:spcBef><a:spcAft><a:spcPts val="'+Math.round(after*100)+'"/></a:spcAft>'+marker+'<a:defRPr sz="'+Math.round(size*100)+'">'+fontTags+'</a:defRPr></a:pPr>'+runs+'<a:endParaRPr sz="'+Math.round(size*100)+'">'+fontTags+'</a:endParaRPr></a:p>';
}
function summaryLines(blocks) {
  const lines=[{kind:"title",runs:[{text:"Executive Summary"}]}];
  function visit(node,depth=0,bullet="") {
    if (node.type==="bulletList" || node.type==="orderedList") {
      const marker=node.type==="orderedList"?"ordered":["●","○","▪"][Math.min(depth,2)];
      for (const item of node.content||[]) (item.content||[]).forEach((child,i)=>visit(child,depth+1,i?"":marker));
    } else if (node.type==="paragraph" || node.type==="heading") {
      let line={kind:"body",depth,bullet,runs:[]};
      for (const child of node.content||[]) {
        const style={bold:node.type==="heading"};
        for (const {type,attrs={}} of child.marks||[]) {
          if (["bold","italic","underline","strike"].includes(type)) style[type]=true;
          if (type==="link") Object.assign(style,{color:"0066FF",underline:true});
          if (type==="textStyle") {
            if (attrs.color) style.color=cssHex(attrs.color)||body;
            if (attrs.fontSize) {
              const unit=attrs.fontSize.match(/[a-z%]+$/)?.[0];
              style.scale=parseFloat(attrs.fontSize)*({px:.75,pt:1,rem:12,em:9.75,"%":.0975}[unit]||1)/9.75;
            }
          }
        }
        (child.type==="hardBreak"?"\n":child.text||"").split("\n").forEach((text,i)=>{
          if(i){ lines.push(line); line={kind:"body",depth,runs:[]}; }
          if(text)line.runs.push({text,...style});
        });
      }
      lines.push(line);
    } else for(const child of node.content||[]) visit(child,depth);
  }
  for(const block of blocks) {
    const runs=[{text:block.title+(block.risk?": ":"")}];
    if(block.risk)runs.push({text:block.risk,color:ISSUE_RISK_COLORS[block.risk].slice(1)});
    lines.push({kind:"section",runs}); visit(block.doc);
    while(lines.at(-1).kind==="body"&&!lines.at(-1).runs.length)lines.pop();
  }
  if(!blocks.length)lines.push({kind:"body",runs:[{text:"No executive summary recorded."}]});
  return lines;
}
function summaryText(blocks,width,height) {
  const lines=summaryLines(blocks);
  let seenPrimary=false;
  for(const line of lines){
    if(line.kind==="section")seenPrimary=false;
    if(line.bullet==="●" && line.runs.length){
      line.separate=seenPrimary;
      seenPrimary=true;
    }
  }
  let size=8.1,sp=120,itemGap=5;
  function metrics(line) {
    const title=line.kind==="title",section=line.kind==="section",blank=!line.runs.length;
    const font=title?12.6:section?size+1.35:blank?size*.6:size;
    return {size:font,spacing:title||section||blank?100:sp,before:section?6:line.separate?itemGap:0,after:title?3.5:section?2:0,bold:title||section,color:title?"152B40":section?"2C4952":body};
  }
  function measured() {
    return lines.reduce((sum,line)=>{
      const p=metrics(line),available=width-(line.depth||0)*13;
      const widthEstimate=line.runs.reduce((n,r)=>n+Array.from(r.text).reduce((v,c)=>v+(c.charCodeAt(0)>255?1:.57)*p.size*(r.scale||1),0),0);
      const rows=Math.max(1,Math.ceil(widthEstimate/(available*.9)));
      return sum+p.before+p.after+rows*p.size*1.19*p.spacing/100;
    },0);
  }
  while(measured()>height && itemGap>2)itemGap--;
  while(measured()>height && (sp>105 || size>6.5)) { if(sp>105)sp-=5; else size-=.25; }
  const paragraphs=lines.map(line=>{
    const p=metrics(line);
    return paragraph(line.runs.map(r=>run(r.text,{...p,...r,size:p.size*(r.scale||1)})).join(""),{...p,depth:line.depth,bullet:line.runs.length?line.bullet:""});
  }).join("");
  return {paragraphs,height:Math.min(height,Math.ceil(measured()))};
}
function scheduleRows(configs,plan) {
  const main=configs.find(c=>c.primary) ?? (configs.every(c=>c.primary===undefined)?configs[0]:undefined);
  const extras=configs.filter(c=>c!==main);
  const cols=new Map();
  for(const c of [main,...extras])for(const p of c?.points??[])if(!cols.has(p.key))cols.set(p.key,p.label);
  const cell=(text,fill,color=body,bold=false)=>({text,fill,color,bold});
  const row=(label,config,type)=>{
    const points=new Map(config?.points.map(p=>[p.key,p]));
    return [cell(label,null,ink,true),...Array.from(cols.keys(),key=>{
      const p=points.get(key);
      if(type!=="gap"){const d=p?.[type];return cell(d?d.slice(5).replace("-","/"):"—",null);}
      const gap=p?.por&&p.cwv?(Date.parse(p.cwv)-Date.parse(p.por))/86400000:null;
      return cell(gap===null?"—":gap>0?"+"+gap:String(gap),null,gap===null?secondary:gap>0?"AD3435":"26734A",gap>0);
    })];
  };
  return [[cell(plan,header,ink,true),...Array.from(cols.values(),v=>cell(milestoneHeaders.get(v)??v,header,ink,true))],
    row("POR",main,"por"),...extras.map(c=>row(c.name,c,"por")),row("CWV",main,"cwv"),row("Gap",main,"gap")];
}
const verticalRule={weight:.45,color:"F5F6F7"}, horizontalRule={weight:.45,color:"F1F2F3"};
function scheduleParagraphs(cell){
  return paragraph(run(cell.text,{...cell,size:6}),{center:true,size:6});
}
function softwareWidths(headers,width) {
  const measure=()=>headers.map(({text})=>Math.max(27,3+6.5*Array.from(text).reduce((sum,c)=>sum+(montserratWidths[c.codePointAt(0)-32]??1000),0)/1000));
  let widths=measure();
  if(widths.reduce((a,b)=>a+b)>width){
    // Dense Phone plans: keep the milestone name, omit the secondary SQR alias.
    for(const h of headers)h.text=h.text.replace(/\s+\(SQR\d+ Exit\)$/i,"");
    widths=measure();
  }
  const total=widths.reduce((a,b)=>a+b);
  return widths.map(w=>total>width?w*width/total:w+(width-total)/widths.length);
}
function table(id,name,x,y,width,rowHeight,rows,widths) {
  const grid=widths.map(w=>'<a:gridCol w="'+emu(w)+'"/>').join("");
  function border(side,edge){
    const {weight,color}=edge===undefined?verticalRule:horizontalRule;
    return '<a:ln'+side+' w="'+emu(weight)+'">'+solid(color)+'<a:prstDash val="solid"/></a:ln'+side+'>';
  }
  const cells=rows.map((row,i)=>'<a:tr h="'+emu(rowHeight)+'">'+row.map(c=>{
    const bottom=i+1;
    const lines=border("L")+border("R")+border("T",i)+border("B",bottom);
    const paragraphs=scheduleParagraphs(c);
    return '<a:tc><a:txBody><a:bodyPr '+padding+' anchor="ctr"/><a:lstStyle/>'+paragraphs+'</a:txBody><a:tcPr marL="0" marR="0" marT="0" marB="0" anchor="ctr">'+lines+(c.fill?solid(c.fill):"<a:noFill/>")+'</a:tcPr></a:tc>';
  }).join("")+'</a:tr>').join("");
  return '<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="'+id+'" name="'+name+'"/><p:cNvGraphicFramePr/><p:nvPr/></p:nvGraphicFramePr><p:xfrm>'+bounds(x,y,width,rowHeight*rows.length)+'</p:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr/><a:tblGrid>'+grid+'</a:tblGrid>'+cells+'</a:tbl></a:graphicData></a:graphic></p:graphicFrame>';
}
function heatRows(map) {
  let groups=map.groups.filter(group=>group.cells.length);
  const cols=6;
  if(map.name==="Camera Heatmap"){
    const cells=groups.flatMap(({title,cells})=>cells.map(cell=>{
      const label=title && cell.label.startsWith(title+" · ")
        ? cell.label.slice(title.length+3) : cell.label.replace(/^(HW|IQ|SW|UX) · /,"");
      return {...cell,label};
    }));
    groups=[{title:"",cells}];
  }
  const rows=[];
  for(const {title,cells} of groups){
    for(let i=0;i<cells.length;i+=cols){
      rows.push({heading:i===0?title:"",cells:cells.slice(i,i+cols)});
    }
  }
  return {name:map.name,cols,rows};
}
// Montserrat Regular advance widths in thousandths of an em, ASCII space through tilde.
const montserratWidths=[
  262,260,373,696,615,829,669,202,329,329,386,575,212,382,212,335,
  662,361,568,564,661,566,609,589,638,609,212,212,575,575,575,567,
  1033,717,754,709,826,669,633,773,813,302,501,711,589,955,813,839,
  718,839,723,615,574,792,698,1111,656,635,651,318,335,318,576,500,
  600,590,678,563,678,604,339,685,676,269,274,598,269,1061,676,627,
  678,678,401,488,406,672,542,879,534,542,511,334,294,334,575
];
function heatLines(text,size,width) {
  const charWidth=c=>montserratWidths[c.codePointAt(0)-32] ?? (c==="–"?510:1000);
  const fits=text=>Array.from(text).reduce((n,c)=>n+charWidth(c),0)*size/1000<=width-3.5;
  const lines=[];let line="";
  for(const word of text.match(/[^\s/–—-]+[/–—-]?|[/–—-]|\s+/g)||[]){
    if(!word.trim()){line+=" ";continue;}
    if(line.trim()&&!fits(line+word)){lines.push(line.trim());line="";}
    for(const c of word){
      if(line && !fits(line+c)){lines.push(line.trim());line="";}
      line+=c;
    }
  }
  if(line.trim()||!lines.length)lines.push(line.trim());return lines;
}
function heatLayout(maps,width,available) {
  const rows=maps.flatMap(m=>m.rows.map(({cells})=>({cells,width:width/m.cols})));
  const layout=new Map();
  if(!rows.length)return layout;
  let total;
  for(let size=7;size>=4;size-=.25) {
    for(const row of rows){
      row.size=size;row.lines=row.cells.map(c=>heatLines(c.label,size,row.width));
      row.height=Math.max(...row.lines.map(l=>l.length))*size*1.23+1.1;
    }
    total=rows.reduce((sum,row)=>sum+row.height,0);
    if(total<=available)break;
  }
  // Spare space grows short rows towards the reference pitch; taller wrapped rows retain their height.
  const shortfall=rows.reduce((sum,r)=>sum+Math.max(0,17.1-r.height),0);
  const fraction=shortfall?Math.max(0,Math.min(1,(available-total)/shortfall)):0;
  for(const row of rows){
    row.height+=Math.max(0,17.1-row.height)*fraction;
    layout.set(row.cells,row);
  }
  return layout;
}
export function renderPage(model, capture) {
  let id=1000;
  const elements=[], x=.6*72, width=9.27*72, right=5.43*72, mapWidth=x+width-right;
  function shape(name,x,y,w,h,paragraphs,{fill,middle=false,nowrap=false,radius=0}={}) {
    capture?.({name,x,y,w,h,paragraphs,fill,middle,radius});
    const adjustment=Math.round(100000*Math.min(.5,radius/Math.min(w,h)));
    const geometry=adjustment>0
      ? '<a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val '+adjustment+'"/></a:avLst></a:prstGeom>'
      : '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>';
    elements.push('<p:sp><p:nvSpPr><p:cNvPr id="'+id+++'" name="'+escapeXml(name)+'"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm>'+bounds(x,y,w,h)+'</a:xfrm>'+geometry+(fill?solid(fill):'<a:noFill/>')+'<a:ln><a:noFill/></a:ln></p:spPr><p:txBody><a:bodyPr '+padding+' anchor="'+(middle?"ctr":"t")+'" wrap="'+(nowrap?"none":"square")+'"><a:noAutofit/></a:bodyPr><a:lstStyle/>'+paragraphs+'</p:txBody></p:sp>');
  }
  function label(name,x,y,w,h,text,style,props) {shape(name,x,y,w,h,paragraph(run(text,style),style),props);}
  function rectangle(name,x,y,w,h,fill){
    capture?.({name,x,y,w,h,fill});
    elements.push('<p:sp><p:nvSpPr><p:cNvPr id="'+id+++'" name="'+escapeXml(name)+'"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm>'+bounds(x,y,w,h)+'</a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>'+solid(fill)+'<a:ln><a:noFill/></a:ln></p:spPr></p:sp>');
  }
  const titleStyle={size:21.15,color:ink};
  shape("Program Status",x,5,width,32,paragraph(run(model.name,{...titleStyle,bold:true})+run(" Program Status",titleStyle),titleStyle),{middle:true});
  const end=387, summaryAreaHeight=3.25*72;
  let y=42;
  const pitch=.15*72;
  function schedule(domain,configs) {
    const title=domain+" Schedule";
    const rows=scheduleRows(configs,model.swPoints?.length?domain+" Plan":"Plan");
    const widths=domain==="SW"?softwareWidths(rows[0],width):rows[0].map(()=>width/rows[0].length);
    if(capture){
      const cw=width/rows[0].length, cells=[], narrow=[];
      rows.forEach((row,r)=>row.forEach((c,i)=>{
        const paragraphs=scheduleParagraphs(c);
        cells.push({location:{rowIndex:r,columnIndex:i},rowSpan:1,columnSpan:1,fill:c.fill,paragraphs});
        narrow.push({name:title,x:x+i*cw,y:y+r*pitch,w:cw,h:pitch,fill:c.fill,middle:true,paragraphs});
      }));
      // Slides rejects table columns below 32 pt. Keep an editable fallback for those decks.
      const name=title+" grid";
      for(let col=0;col<=rows[0].length;col++)
        narrow.push({name,x:x+col*cw-verticalRule.weight/2,y,w:verticalRule.weight,h:rows.length*pitch,fill:verticalRule.color});
      for(let row=0;row<=rows.length;row++)
        narrow.push({name,x,y:y+row*pitch-horizontalRule.weight/2,w:width,h:horizontalRule.weight,fill:horizontalRule.color});
      capture({name:title,x,y,w:width,h:pitch*rows.length,table:{rows:rows.length,columns:rows[0].length,cells,vertical:verticalRule,horizontal:horizontalRule},narrow});
    }
    elements.push(table(id++,title,x,y,width,pitch,rows,widths));y+=pitch*rows.length;
  }
  if(model.configs.length)schedule("HW",model.configs);
  else {label("HW Schedule",x,y,width,16,"No HW milestones recorded.",{size:8,color:secondary},{middle:true});y+=16;}
  if(model.swPoints?.length){
    y+=pitch;
    schedule("SW",[{points:model.swPoints}]);
  }
  y+=11.25;
  const maps=model.maps.map(heatRows).filter(map=>map.rows.length);
  const dense=maps.reduce((sum,m)=>sum+m.rows.length,0)>12;
  const mapHeading=dense?16.5:19,groupHeading=dense?11:13.5,sectionGap=dense?4:7,groupGap=dense?2:4;
  const subheads=maps.reduce((n,m)=>n+m.rows.filter(r=>r.heading).length,0);
  const breaks=maps.reduce((n,m)=>n+m.rows.filter((r,i)=>r.heading && i>0).length,0);
  const available=end-y-maps.length*mapHeading-Math.max(0,maps.length-1)*sectionGap-subheads*groupHeading-breaks*groupGap;
  const layout=heatLayout(maps,mapWidth,available);
  const tileGap=.9;
  const summaryWidth=maps.length?right-x-14:width, rightInset=9, insetY=6;
  const textWidth=summaryWidth-rightInset;
  const summary=summaryText(model.summary,textWidth,Math.min(summaryAreaHeight,end-y)-2*insetY);
  shape("Executive Summary",x,y+insetY,textWidth,summary.height,summary.paragraphs);
  for(const [mapIndex,map] of maps.entries()){
    if(mapIndex){
      const lineHeight=.35;
      rectangle("Separator before "+map.name,right,y-(sectionGap+tileGap+lineHeight)/2,mapWidth-tileGap,lineHeight,"E1E6E8");
    }
    label(map.name,right,y,mapWidth,15.6,map.name,{size:12.6,bold:true,color:ink},{middle:true});
    y+=mapHeading;
    const columnWidth=mapWidth/map.cols;
    for(const [index,{heading,cells}] of map.rows.entries()){
      if(heading){
        if(index>0)y+=groupGap;
        label(map.name+" / category / "+heading,right,y,mapWidth,groupHeading,heading,
          {size:8.55,bold:true,color:ink},{middle:true});
        y+=groupHeading;
      }
      const row=layout.get(cells);
      cells.forEach((c,i)=>{
        const style={size:row.size,color:"2E3D45",bold:false,center:true};
        const paras=row.lines[i].map(t=>paragraph(run(t,style),style)).join("");
        shape(map.name+" / "+c.label,right+i*columnWidth,y,columnWidth-tileGap,row.height-tileGap,paras,
          {fill:heatColors[c.risk||"neutral"],middle:true,nowrap:true,radius:3*72/96});
      });
      y+=row.height;
    }
    y+=sectionGap;
  }
  const notes=[...Object.entries(model.dates).map(([key,date])=>key+": "+date),
    ...model.maps.flatMap(m=>m.groups.flatMap(g=>g.cells.filter(c=>c.note).map(c=>m.name+" / "+c.label+": "+c.note)))].join("\n");
  return {elements:elements.join(""),notes};
}
