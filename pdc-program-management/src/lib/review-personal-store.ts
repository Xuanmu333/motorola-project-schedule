import "server-only";
import {createCipheriv,createDecipheriv,randomBytes,randomInt} from "node:crypto";
import {GoogleAuth} from "google-auth-library";
import {getFunctionSheets} from "./function-data-sheets";
import type {PersonalReviewApi} from "./review-assistant";

const tab="review_personal_api", columns=["user_email","provider","model","encrypted_key"];
const auth=new GoogleAuth({scopes:["https://www.googleapis.com/auth/cloud-platform"]});
async function wrappingKey(){
  const project=await auth.getProjectId();
  // Pin the version: rotating the wrapping key requires re-encrypting existing rows.
  const {data}=await auth.request<{payload:{data:string}}>({url:`https://secretmanager.googleapis.com/v1/projects/${project}/secrets/pdc-review-personal-wrap/versions/1:access`,timeout:12000});
  const key=Buffer.from(data.payload.data,"base64");if(key.length!==32)throw Error("Invalid wrapping key");return key;
}
async function table(create:boolean){
  const spreadsheetId=process.env.ACCESS_REQUESTS_SPREADSHEET_ID;if(!spreadsheetId)throw Error("Account storage unavailable");
  const api=getFunctionSheets().spreadsheets,range=tab+"!A:D";
  const exists=async()=>(await api.get({spreadsheetId,fields:"sheets(properties(title))"})).data.sheets?.some(s=>s.properties?.title===tab);
  if(!await exists()){
    if(!create)return null;
    const sheetId=randomInt(1,0x7fffffff);
    try{await api.batchUpdate({spreadsheetId,requestBody:{requests:[
      {addSheet:{properties:{sheetId,title:tab}}},
      {updateCells:{start:{sheetId,rowIndex:0,columnIndex:0},fields:"userEnteredValue",rows:[{values:columns.map(stringValue=>({userEnteredValue:{stringValue}}))}]}}
    ]}});}catch(e){if(!await exists())throw e;}
  }
  const rows=(await api.values.get({spreadsheetId,range})).data.values??[];
  if(rows[0]?.join("|")!==columns.join("|"))throw Error("Unexpected account storage format");
  return {api,spreadsheetId,range,rows};
}
export async function personalModel(owner:string,provider:string){
  const row=(await table(false))?.rows.findLast(r=>r[0]===owner&&r[1]===provider);
  return row?.[2]??null;
}
export async function savePersonalApi(owner:string,api:PersonalReviewApi){
  const iv=randomBytes(12), cipher=createCipheriv("aes-256-gcm",await wrappingKey(),iv);
  cipher.setAAD(Buffer.from(JSON.stringify([owner,api.provider,api.model])));
  const encrypted=Buffer.concat([cipher.update(api.key,"utf8"),cipher.final()]);
  const value=Buffer.concat([iv,cipher.getAuthTag(),encrypted]).toString("base64");
  await writeRow(owner,api.provider,api.model,value);
}
const preferenceRow="preferred_connection";
export function saveConnectionChoice(owner:string,choice:PersonalReviewApi["provider"]|"default"){
  return writeRow(owner,preferenceRow,choice,"");
}
export async function restoreConnection(owner:string){
  const rows=(await table(false))?.rows??[];
  const choice=rows.findLast(r=>r[0]===owner&&r[1]===preferenceRow)?.[2];
  if(choice===undefined||choice==="default")return null;
  if(choice!=="lenovo"&&choice!=="openai"&&choice!=="deepseek")throw Error("Unknown saved connection");
  const row=rows.findLast(r=>r[0]===owner&&r[1]===choice);
  if(!row)throw Error("Saved connection unavailable");
  return decryptRow(owner,choice,row);
}
async function writeRow(owner:string,kind:string,model:string,value:string){
  const db=(await table(true))!, i=db.rows.findLastIndex(r=>r[0]===owner&&r[1]===kind);
  const update={spreadsheetId:db.spreadsheetId,valueInputOption:"RAW",requestBody:{values:[[owner,kind,model,value]]}};
  if(i<0)await db.api.values.append({...update,range:db.range,insertDataOption:"INSERT_ROWS"});
  else await db.api.values.update({...update,range:tab+"!A"+(i+1)+":D"+(i+1)});
}
export async function loadPersonalApi(owner:string,provider:PersonalReviewApi["provider"]){
  const row=(await table(false))?.rows.findLast(r=>r[0]===owner&&r[1]===provider);if(!row)return null;
  return decryptRow(owner,provider,row);
}
async function decryptRow(owner:string,provider:PersonalReviewApi["provider"],row:string[]){
  const data=Buffer.from(row[3],"base64"),decipher=createDecipheriv("aes-256-gcm",await wrappingKey(),data.subarray(0,12));
  decipher.setAAD(Buffer.from(JSON.stringify([owner,provider,row[2]])));decipher.setAuthTag(data.subarray(12,28));
  return {provider,model:row[2] as string,key:Buffer.concat([decipher.update(data.subarray(28)),decipher.final()]).toString("utf8")};
}
