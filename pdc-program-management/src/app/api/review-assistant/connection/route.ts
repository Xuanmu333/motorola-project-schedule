import {requireViewer} from "@/lib/auth-guard";
import {readReviewConfig,sameOriginPost} from "@/lib/review-ai-store";

const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store","Vary":"Cookie","Cross-Origin-Resource-Policy":"same-origin","X-Content-Type-Options":"nosniff"}});
export async function POST(req:Request){
  const access=await requireViewer("function-tpm");
  if(!access.ok)return access.response;
  if(!sameOriginPost(req)||(req.headers.get("sec-fetch-site")&&req.headers.get("sec-fetch-site")!=="same-origin"))return reply({error:"Invalid request."},403);
  if(new URL(req.url).search||await req.text()!=="")return reply({error:"This endpoint accepts no meeting data."},400);
  try{
    const {baseUrl,model,sharedKey}=await readReviewConfig();
    if(!sharedKey)return reply({error:"Ask a PDC administrator to configure the department Lenovo key."},503);
    return reply({baseUrl,model,sharedKey});
  }catch{return reply({error:"The department connection is unavailable."},503);}
}
