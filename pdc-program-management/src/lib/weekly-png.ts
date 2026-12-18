import {getFontEmbedCSS, toSvg} from "html-to-image";
import {emailWidth} from "./weekly-chart-images";
import type {OutlookImage} from "./outlook-template";

// Rasterize the preview locally. No SVG or remote image URLs go into the email.
export async function weeklyPngEmail(copy:HTMLElement, density:1|2) {
  const article=copy.querySelector("article"), banner=article?.querySelector("[data-weekly-banner]"), body=banner?.nextElementSibling;
  if(!article||!banner||!body) throw Error("Missing weekly report");
  const stage=copy.cloneNode(false) as HTMLElement;
  stage.style.cssText=`position:fixed;left:-100000px;top:0;width:${emailWidth}px;pointer-events:none;background:white`;
  document.body.append(stage);
  const images:OutlookImage[]=[], rows:string[]=[];
  try {
    await document.fonts.load('400 11pt Montserrat');
    await document.fonts.ready;
    // Standalone SVG images cannot resolve the preview document's web fonts.
    const fontEmbedCSS=await getFontEmbedCSS(article,{preferredFontFormat:"woff2"});
    const blocks=[banner,...Array.from(body.children).flatMap(el=>el.matches("section[data-build-project]")?Array.from(el.children):[el])];
    for(const [index,block] of blocks.entries()){
      const frame=article.cloneNode(false) as HTMLElement;
      frame.style.display="flow-root";
      const inner=document.createElement("div");
      inner.style.cssText=index===0?"display:flow-root":`display:flow-root;padding:${index===1?24:0}px 22px ${index===blocks.length-1?28:0}px`;
      inner.append(block.cloneNode(true));frame.append(inner);stage.replaceChildren(frame);
      // A fitting table can still acquire scrollbars when serialized into the SVG.
      // Lay out the export copy without a viewport before measuring either axis.
      const dart=frame.querySelector<HTMLElement>("[data-weekly-dart-table]");
      const table=dart?.querySelector("table");
      if(dart&&table){
        Object.assign(dart.style,{overflow:"visible",height:"auto",maxHeight:"none",maxWidth:"none"});
        Object.assign(table.style,{tableLayout:"auto",width:"max-content",minWidth:"100%"});
      }
      // A scrolled chart in the preview must include the off-screen milestones too.
      for(const el of frame.querySelectorAll<HTMLElement>("div")){
        if(el.scrollWidth>el.clientWidth && ["auto","scroll","hidden"].includes(getComputedStyle(el).overflowX)) el.style.overflow="visible";
      }
      const width=Math.max(emailWidth,frame.scrollWidth,table?Math.ceil(table.getBoundingClientRect().width)+44:0);
      frame.style.width=width+"px";
      const height=Math.ceil(frame.getBoundingClientRect().height);
      if(!height)continue;
      const source=await toSvg(frame,{width,height,backgroundColor:"#fff",fontEmbedCSS});
      const svg=new DOMParser().parseFromString(decodeURIComponent(source.slice(source.indexOf(",")+1)),"image/svg+xml").documentElement;
      // Keep the full report layout; only the PNG pixel density changes.
      const content=svg.getElementsByTagName("foreignObject")[0];
      content.setAttribute("width",String(width));content.setAttribute("height",String(height));
      const mailWidth=emailWidth,scale=mailWidth/width;
      const slice=800;
      for(let top=0;top<height;top+=slice){
        const h=Math.min(slice,height-top), canvas=document.createElement("canvas");
        const displayHeight=Math.max(1,Math.round((top+h)*scale)-Math.round(top*scale));
        canvas.width=mailWidth*density;canvas.height=displayHeight*density;
        svg.setAttribute("viewBox",`0 ${top} ${width} ${h}`);
        svg.setAttribute("width",String(canvas.width));svg.setAttribute("height",String(canvas.height));
        svg.setAttribute("preserveAspectRatio","none");
        const img=new Image();
        img.src="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(new XMLSerializer().serializeToString(svg));
        await img.decode();
        const ctx=canvas.getContext("2d");if(!ctx)throw Error("Canvas unavailable");
        ctx.drawImage(img,0,0);
        const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error("PNG encoding failed")),"image/png"));
        const n=images.length+1,cid=`weekly-part-${n}@pdc`;
        images.push({cid,filename:`weekly-part-${n}.png`,mime:"image/png",bytes:new Uint8Array(await blob.arrayBuffer())});
        rows.push(`<tr><td align="center" style="padding:0;text-align:center;font-size:0;line-height:0;mso-line-height-rule:exactly"><img width="${mailWidth}" height="${displayHeight}" style="display:inline-block;vertical-align:top;width:${mailWidth}px;max-width:100%;height:auto;border:0" alt="Weekly Report · ${n}" src="cid:${cid}"></td></tr>`);
      }
    }
    if(!images.length)throw Error("Empty report");
    return {images,html:`<!doctype html><html><body bgcolor="#edf1f3" style="margin:0;background-color:#edf1f3"><table role="presentation" align="center" width="100%" cellpadding="0" cellspacing="0" bgcolor="#edf1f3" style="border-collapse:collapse;background-color:#edf1f3"><tr><td align="center" style="padding:0;text-align:center"><!--[if mso]><table role="presentation" align="center" width="${emailWidth}" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]--><table role="presentation" align="center" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:${emailWidth}px;margin:0 auto;border-collapse:collapse">${rows.join("")}</table><!--[if mso]></td></tr></table><![endif]--></td></tr></table></body></html>`};
  } finally {stage.remove();}
}
