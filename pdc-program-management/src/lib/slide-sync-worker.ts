import "server-only";
import {getFunctionSheets} from "./function-data-sheets";

export async function recordPendingDeck(projectId:string){
  const spreadsheetId=process.env.PDC_DATABASE_ID;
  if(!spreadsheetId)throw Error("Deck queue database is not configured.");
  const {data}=await getFunctionSheets().spreadsheets.values.append({
    spreadsheetId,range:"'deck_sync_pending'!A:B",valueInputOption:"RAW",insertDataOption:"INSERT_ROWS",
    requestBody:{values:[[projectId,new Date().toISOString()]]}
  });
  if(data.updates?.updatedRows!==1)throw Error("Deck queue append was not confirmed.");
}
