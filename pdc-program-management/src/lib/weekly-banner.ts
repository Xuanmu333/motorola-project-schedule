import type { OutlookImage } from "./outlook-template";
import { emailWidth } from "./weekly-chart-images";

export const bannerArt = "/tpm-workspace/weekly-report-header-full.png";

export async function embedWeeklyBanner(copy: HTMLElement): Promise<OutlookImage[]> {
  const el=copy.querySelector<HTMLElement>('[data-weekly-art="banner"]');
  if(!el) throw Error("Missing banner artwork");
  const response=await fetch(bannerArt);
  if(!response.ok) throw Error("Banner artwork unavailable");
  const bytes=new Uint8Array(await response.arrayBuffer());
  if(bytes[0]!==0x89 || bytes[1]!==0x50) throw Error("Invalid banner artwork");
  const cid="weekly-banner-full@pdc", src="cid:"+cid;
  el.setAttribute("background",src);
  el.style.backgroundImage=`url("${src}")`;
  // Classic Outlook uses VML; both renderers wrap the same editable title.
  const comment=(s:string)=>copy.ownerDocument.createComment(s);
  el.prepend(comment(`[if mso]><v:rect xmlns:v="urn:schemas-microsoft-com:vml" fill="true" stroke="false" style="width:${emailWidth*0.75}pt;height:81pt"><v:fill type="frame" src="${src}" color="#061626"/><v:textbox inset="0,0,0,0" style="mso-fit-shape-to-text:true"><![endif]`));
  el.append(comment("[if mso]></v:textbox></v:rect><![endif]"));
  return [{cid,filename:"weekly-banner-full.png",mime:"image/png",bytes}];
}
