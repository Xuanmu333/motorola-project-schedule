import {requireAdministrator} from "@/lib/auth-guard";
import {readReviewConfig,saveReviewConfig,sameOriginPost} from "@/lib/review-ai-store";
import {allowedReviewBase} from "@/lib/review-assistant";
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(){
  const access=await requireAdministrator();if(!access.ok)return access.response;
  try{const {baseUrl,model,sharedKey}=await readReviewConfig();return reply({baseUrl,model,configured:!!sharedKey});}
  catch{return reply({error:"Cannot access the Review Assistant secret."},503);}
}
export async function POST(req:Request){
  const access=await requireAdministrator();if(!access.ok)return access.response;
  if(!sameOriginPost(req))return reply({error:"Invalid request."},403);
  const b=await req.json().catch(()=>null);
  const baseUrl=typeof b?.baseUrl==="string"?allowedReviewBase(b.baseUrl):"";
  if(!baseUrl||typeof b?.model!=="string"||!/^[-\w./:]{1,120}$/.test(b.model)||typeof b.apiKey!=="string"||b.apiKey.length>4096||/[\r\n]/.test(b.apiKey))
    return reply({error:"Enter an approved HTTPS base URL and a valid model."},400);
  try {
    const supplied=b.apiKey.trim(),prior=supplied?null:await readReviewConfig();
    const sharedKey=supplied||(prior?.baseUrl===baseUrl?prior.sharedKey:"");
    if(!sharedKey)return reply({error:"Enter the department key to enable direct calls for TPM members."},400);
    await saveReviewConfig({baseUrl,model:b.model,sharedKey});return reply({saved:true});
  }catch{return reply({error:"Could not save. Check the Review Assistant secret and its permissions."},503);}
}
