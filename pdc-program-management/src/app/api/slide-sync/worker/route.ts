import {OAuth2Client} from "google-auth-library";
import {queueConfig} from "@/lib/slide-sync-store";
import {recordPendingDeck} from "@/lib/slide-sync-worker";
const verifier=new OAuth2Client();
export async function POST(request:Request){
  const token=request.headers.get("authorization")?.match(/^Bearer (\S+)$/)?.[1];
  if(!token)return new Response(null,{status:401});
  try{
    const {origin,email}=queueConfig();
    const claims=(await verifier.verifyIdToken({idToken:token,audience:origin})).getPayload();
    if(!claims?.email_verified || claims.email!==email)return new Response(null,{status:403});
  }catch{return new Response(null,{status:403});}
  const body=await request.json().catch(()=>null);
  if(typeof body?.projectId!=="string"||!body.projectId.trim())return new Response(null,{status:400});
  if("bindingId" in body)return new Response(null,{status:204}); // Retired link-based delivery.
  try{await recordPendingDeck(body.projectId);return new Response(null,{status:204});}
  catch{console.warn("[slide-sync] Delivery pending; retry required.");return new Response(null,{status:503});}
}
