import "server-only";
import {google} from "googleapis";
import {getFunctionSheets} from "./function-data-sheets";
async function catalog(){
  const r=await getFunctionSheets().spreadsheets.values.get({spreadsheetId:process.env.ROADMAP_SPREADSHEET_ID,range:"Onepage!A:B"});
  const [header,...rows]=r.data.values??[];
  if(header?.join("|")!=="project_id|project_name")throw Error("Unexpected Roadmap schema.");
  return rows.filter(([id,name])=>id&&name).map(([id,name])=>({id:String(id),name:String(name)})).sort((a,b)=>a.name.localeCompare(b.name));
}
export function queueConfig(){
  const parent=process.env.SLIDE_SYNC_QUEUE, origin=process.env.SLIDE_SYNC_ORIGIN, email=process.env.SLIDE_SYNC_INVOKER;
  if(!parent||!/^projects\/[\w-]+\/locations\/[\w-]+\/queues\/[\w-]+$/.test(parent)||!origin||new URL(origin).origin!==origin||!origin.startsWith("https://")||!email?.endsWith(".gserviceaccount.com"))throw Error("Sync queue not configured.");
  return {parent,origin,email};
}
export async function enqueue(projectId:string){
  const {parent,origin,email}=queueConfig();
  const client=google.cloudtasks({version:"v2",auth:new google.auth.GoogleAuth({scopes:["https://www.googleapis.com/auth/cloud-platform"]})});
  await client.projects.locations.queues.tasks.create({parent,requestBody:{task:{httpRequest:{url:origin+"/api/slide-sync/worker",httpMethod:"POST",headers:{"Content-Type":"application/json"},
    oidcToken:{serviceAccountEmail:email,audience:origin},body:Buffer.from(JSON.stringify({projectId})).toString("base64")}}}});
}
// A slide failure must never turn an already committed status save into a failed save.
export async function notifySlideSync(project:string){
  try{
    const matches=(await catalog()).filter(p=>p.name===project);
    if(matches.length!==1)throw Error("Missing or ambiguous project.");
    await enqueue(matches[0].id);return "queued";
  }catch{console.warn("[slide-sync] Could not dispatch after save.");return "dispatch_failed";}
}
