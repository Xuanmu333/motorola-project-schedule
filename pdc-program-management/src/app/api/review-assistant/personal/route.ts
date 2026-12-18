import {requireViewer} from "@/lib/auth-guard";
import {personalProviders} from "@/lib/review-assistant";
import {sameOriginPost} from "@/lib/review-ai-store";
import {loadPersonalApi,personalModel,restoreConnection,saveConnectionChoice,savePersonalApi} from "@/lib/review-personal-store";

const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store","Vary":"Cookie","Cross-Origin-Resource-Policy":"same-origin","X-Content-Type-Options":"nosniff"}});
export async function POST(req:Request){
  const guard=await requireViewer("function-tpm");if(!guard.ok)return guard.response;
  if(!sameOriginPost(req)||!["same-origin",null].includes(req.headers.get("sec-fetch-site"))||new URL(req.url).search)return reply({error:"Invalid request."},403);
  const body=await req.json().catch(()=>null);
  const owner=guard.session.email.trim().toLowerCase();
  try{
    if(body?.action==="restore"&&Object.keys(body).length===1)return reply({api:await restoreConnection(owner)});
    const provider=body?.provider;
    if(!body||typeof provider!=="string"||!(Object.hasOwn(personalProviders,provider)||(body.action==="select"&&provider==="default"))||
      !["status","load","save","select"].includes(body.action)||Object.keys(body).some(k=>!(body.action==="save"?["provider","action","model","key"]:["provider","action"]).includes(k)))return reply({error:"Invalid request."},400);
    if(body.action==="select"){
      if(provider!=="default"&&!await personalModel(owner,provider))return reply({error:"No saved key."},404);
      await saveConnectionChoice(owner,body.provider);return reply({saved:true});
    }
    if(body.action==="status")return reply({model:await personalModel(owner,provider)});
    if(body.action==="load"){const api=await loadPersonalApi(owner,body.provider);return api?reply(api):reply({error:"No saved key."},404);}
    if(typeof body.key!=="string"||!body.key.trim()||body.key.length>4096||/[\r\n]/.test(body.key)||typeof body.model!=="string"||!/^[-\w./:]{1,120}$/.test(body.model))return reply({error:"Enter a valid model ID and key."},400);
    await savePersonalApi(owner,{provider:body.provider,model:body.model,key:body.key.trim()});return reply({saved:true});
  }catch{return reply({error:"Personal key storage is unavailable. You can still use a key for this visit."},503);}
}
