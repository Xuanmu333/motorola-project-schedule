// The Cloud Tasks worker only appends rows; this trigger is the only consumer.
const DECK_PENDING_SHEET = "deck_sync_pending";
const DECK_PENDING_HEADER = ["project_id","requested_at"];

function installDeckQueue() {
  const lock=LockService.getUserLock();
  lock.waitLock(30000);
  try {
    if(typeof syncSavedProject!=="function")throw Error("Original project writer is missing");
    const book=SpreadsheetApp.openById(WEEKLY_CONFIG.database);
    let sheet=book.getSheetByName(DECK_PENDING_SHEET);
    if(!sheet){
      sheet=book.insertSheet(DECK_PENDING_SHEET);
      sheet.appendRow(DECK_PENDING_HEADER);
      SpreadsheetApp.flush();
    }
    if(sheet.getRange("A1:B1").getValues()[0].join("|")!==DECK_PENDING_HEADER.join("|"))
      throw Error("Unexpected deck queue schema");
    ensureDeckTimer_();
  } finally {lock.releaseLock();}
}

// Trigger objects do not expose their interval. Remember the ID we created at ten minutes.
function ensureDeckTimer_() {
  const props=PropertiesService.getUserProperties(), key="deckQueueTenMinuteTriggerId";
  const triggers=ScriptApp.getProjectTriggers();
  let id=props.getProperty(key);
  if(!triggers.some(t=>t.getHandlerFunction()==="processPendingDecks" && t.getUniqueId()===id)){
    id=ScriptApp.newTrigger("processPendingDecks").timeBased().everyMinutes(10).create().getUniqueId();
    props.setProperty(key,id);
  }
  for(const t of triggers)if(t.getUniqueId()!==id &&
    ["processPendingDecks","syncWeeklyWorkbooks","retryProgramSlides"].includes(t.getHandlerFunction()))ScriptApp.deleteTrigger(t);
}

function processPendingDecks(event) {
  // The owner runs this timer. The existing writer takes its own, distinct script lock.
  const lock=LockService.getUserLock();
  if(!lock.tryLock(100))return;
  try {
    const sheet=SpreadsheetApp.openById(WEEKLY_CONFIG.database).getSheetByName(DECK_PENDING_SHEET);
    const rows=sheet.getDataRange().getValues();
    if(rows[0].join("|")!==DECK_PENDING_HEADER.join("|"))throw Error("Unexpected deck queue schema");
    if(event?.triggerUid && String(event.triggerUid)!==PropertiesService.getUserProperties().getProperty("deckQueueTenMinuteTriggerId"))ensureDeckTimer_();
    const pending=new Map();
    rows.slice(1).forEach(([id],i)=>{
      if(typeof id!=="string"||!id.trim())throw Error("Invalid deck queue record");
      if(!pending.has(id))pending.set(id,[]);
      pending.get(id).push(i+2);
    });
    if(!pending.size)return;
    const state=PropertiesService.getScriptProperties(),ids=[...pending.keys()].sort();
    const next=ids.findIndex(id=>id>(state.getProperty("deckQueueCursor")||""));
    const order=next>0?ids.slice(next).concat(ids.slice(0,next)):ids;
    const done=[],start=Date.now();
    let failed=false;
    for(const id of order){
      try{
        const result=syncSavedProject(id);
        if(result!=="synced"&&result!=="unchanged")throw Error("Write not confirmed");
        done.push(...pending.get(id));
      }catch{failed=true;}
      state.setProperty("deckQueueCursor",id);
      if(Date.now()-start>=180000)break;
    }
    // Only remove rows from the initial snapshot. Appends during rendering stay pending.
    done.sort((a,b)=>b-a);
    for(let i=0;i<done.length;){
      const high=done[i++];
      let low=high;
      while(i<done.length && done[i]===low-1)low=done[i++];
      sheet.deleteRows(low,high-low+1);
    }
    if(failed)throw Error("Some deck writes failed and remain pending");
  } finally {lock.releaseLock();}
}
