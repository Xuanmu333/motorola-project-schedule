import "server-only";
import { GoogleAuth } from "google-auth-library";
import { allowedReviewBase,defaultReviewConnection,type ReviewConnection } from "./review-assistant";
const auth=new GoogleAuth({scopes:["https://www.googleapis.com/auth/cloud-platform"]});
async function secretUrl(){
  const project=await auth.getProjectId();
  return "https://secretmanager.googleapis.com/v1/projects/"+encodeURIComponent(project)+"/secrets/pdc-review-openai";
}
type Settings=ReviewConnection & {sharedKey:string};
const emptySettings={...defaultReviewConnection,sharedKey:""};
export async function readReviewConfig():Promise<Settings>{
  const url=await secretUrl();
  try {
    const {data}=await auth.request<{payload:{data:string}}>({url:url+"/versions/latest:access",timeout:12000});
    const stored=JSON.parse(Buffer.from(data.payload.data,"base64").toString());
    const baseUrl=typeof stored?.baseUrl==="string"?allowedReviewBase(stored.baseUrl):"";
    // A backend-only legacy key was never approved for distribution to browsers.
    return baseUrl&&typeof stored.model==="string"&&/^[-\w./:]{1,120}$/.test(stored.model)?{baseUrl,model:stored.model,sharedKey:stored.mode==="tpm-browser"&&typeof stored.sharedKey==="string"?stored.sharedKey:""}:emptySettings;
  } catch(e){
    if((e as {response?:{status:number}}).response?.status===404)return emptySettings;
    throw Error("Secret unavailable");
  }
}
export async function saveReviewConfig({baseUrl,model,sharedKey}:Settings){
  await auth.request({url:await secretUrl()+":addVersion",method:"POST",timeout:12000,
    data:{payload:{data:Buffer.from(JSON.stringify({mode:"tpm-browser",baseUrl,model,sharedKey})).toString("base64")}}});
}
export function sameOriginPost(req:Request) {
  const origin=req.headers.get("origin");return !!origin && URL.canParse(origin) && new URL(origin).host===(req.headers.get("x-forwarded-host")??req.headers.get("host")) && req.headers.get("content-type")?.startsWith("application/json");
}
