import "server-only";
import {google} from "googleapis";

export const writerEmail="pdc-sheets-maint@pdc-digital-system.iam.gserviceaccount.com";
const targetScopes=["https://www.googleapis.com/auth/presentations","https://www.googleapis.com/auth/drive.metadata.readonly"];
export const seedFields="objectId,size,transform,description,elementGroup,shape(shapeType,text/textElements/textRun/content),table(rows,columns,tableRows/tableCells/text/textElements/textRun/content)";
export async function destinationClients(){
  const runtime=new google.auth.GoogleAuth({scopes:["https://www.googleapis.com/auth/cloud-platform"]});
  let auth;
  if((await runtime.getCredentials()).client_email===writerEmail){
    auth=new google.auth.GoogleAuth({scopes:targetScopes});
  }else{
    const iam=google.iamcredentials({version:"v1",auth:runtime});
    const {data}=await iam.projects.serviceAccounts.generateAccessToken({name:"projects/-/serviceAccounts/"+writerEmail,requestBody:{scope:targetScopes,lifetime:"600s"}});
    if(!data.accessToken)throw Error("Sync writer authorization unavailable.");
    auth=new google.auth.OAuth2();
    auth.setCredentials({access_token:data.accessToken});
  }
  return {drive:google.drive({version:"v3",auth}),slides:google.slides({version:"v1",auth})};
}
