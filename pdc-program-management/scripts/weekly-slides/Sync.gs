// Legacy whole-folder handlers; new installations consume the saved-project queue.
function syncWeeklyWorkbooks(event) {
  if(event?.triggerUid){installDeckQueue();processPendingDecks();return;}
  syncProgramSlides(event);
}
function retryProgramSlides(event) { syncProgramSlides(event); }
function installWeeklySync() {
  installDeckQueue();
}
const SLIDE_MIME="application/vnd.google-apps.presentation", BOOK_MIME="application/vnd.google-apps.spreadsheet";
const ZEUS_PILOT="14JuabzICPtTOrdQmdibG32sKPAqqaSZmGDgAxacpkF8";

function programFiles() {
  let token;
  const files=[];
  do{
    const page=Drive.Files.list({q:"'"+WEEKLY_CONFIG.folder+"' in parents and trashed=false",pageToken:token,pageSize:250,
      fields:"nextPageToken,files(id,name,mimeType,appProperties,properties)"});
    files.push(...(page.files||[]));token=page.nextPageToken;
  }while(token);
  return files;
}
function retryAfter(minutes) {
  const previous=ScriptApp.getProjectTriggers().filter(t=>t.getHandlerFunction()==="retryProgramSlides");
  // Install the replacement first, preserving the previous watchdog on transient trigger errors.
  if(minutes)ScriptApp.newTrigger("retryProgramSlides").timeBased().after(minutes*60000).create();
  previous.forEach(t=>ScriptApp.deleteTrigger(t));
}
function safeSyncReason(error) {
  const msg=String(error.message||error);
  for (const [expr,reason] of [[/quota|limit exceeded|too many|429/i,"quota"],[/timed?\s*out|deadline/i,"timeout"],
    [/denied|permission|unauthorized|403/i,"permission"],[/service unavailable|internal error|backend|server error|50[0234]/i,"service unavailable"],
    [/source changed/i,"source changed during read"],[/ambiguous|conflict/i,"ambiguous identity"],[/schema|columns/i,"source schema"],
    [/not found/i,"not found"],[/invalid argument|invalid value|bad request/i,"invalid request"]]) if(expr.test(msg))return reason;
  return "sync error";
}
function recordSyncStatus(status, detail) {
  try {
    Drive.Files.update({properties:{pdcSyncStatus:status,pdcSyncDetail:String(detail).substring(0,70),
      pdcSyncAt:new Date().toISOString()}},ZEUS_PILOT,null,{fields:"id"});
  } catch (error) {console.warn("Sync status unavailable: "+safeSyncReason(error));}
}
function syncProgramSlides(event) {
  const lock=LockService.getScriptLock();
  if(!lock.tryLock(1000))return;
  const state=PropertiesService.getScriptProperties(),start=Date.now(),failures=[];
  try {
    // A hard Apps Script timeout cannot reach catch/finally. Its watchdog survives.
    retryAfter(7);
    const source=readProgramSources(), files=programFiles(), decks=new Map();
    for (const f of files.filter(f=>f.mimeType===SLIDE_MIME)) {
      const key=f.properties?.pdcSlideProject||f.appProperties?.pdcSlideProject;
      if (!key)continue;
      if(decks.has(key))throw Error("Conflicting slide identity");
      decks.set(key,f);
    }
    const list=source.projects, offset=(Number(state.getProperty("slideCursor"))||0)%list.length;
    let visited=0;
    for(let step=0;step<list.length;step++){
      const i=(offset+step)%list.length,p=list[i],key=p.project_id;
      try {
        let file=decks.get(key);
        if(!file && p.project_name==="Zeus_27")file=files.find(f=>f.id===ZEUS_PILOT && f.mimeType===SLIDE_MIME);
        file=writeProgramDeck(source,p,file).file;
        decks.set(key,file);
      } catch(error) {failures.push(p.project_name+" ("+safeSyncReason(error)+")");}
      visited++;
      state.setProperty("slideCursor",String((i+1)%list.length));
      if(Date.now()-start>220000)break;
    }
    if(failures.length)throw Error("PROJECT_ERRORS");
    if(visited<list.length){retryAfter(2);recordSyncStatus("continuing",visited+" visited");return;}
    // Retire only workbooks made by our previous writer and with a verified replacement.
    if (state.getProperty("retiredWeeklyBooks")!=="yes" && files.some(f=>f.id===ZEUS_PILOT && f.properties?.pdcWorkbookMigration==="verified")) {
      const retire=files.filter(f=>f.mimeType===BOOK_MIME && f.appProperties?.pdcWeeklyProject && decks.get(f.appProperties.pdcWeeklyProject)?.properties?.pdcSlideHash);
      for(const f of retire)Drive.Files.update({trashed:true},f.id,null,{fields:"trashed"});
      state.setProperty("retiredWeeklyBooks","yes");
    }
    state.deleteProperty("slideRetryCount"); state.deleteProperty("slideLastError");
    state.setProperty("slideLastSuccess",new Date().toISOString());
    retryAfter(0);
    recordSyncStatus("ok",list.length+" projects");
    console.info("Updated or verified "+list.length+" project presentations.");
  } catch(error) {
    const n=Math.min(3,(Number(state.getProperty("slideRetryCount"))||0)+1);
    const reason=failures.length?failures.join(", "):safeSyncReason(error);
    state.setProperties({slideRetryCount:String(n),slideLastError:reason.slice(0,4000)});
    retryAfter([2,5,10][n-1]);
    recordSyncStatus("retry",reason);
    throw Error("Slides sync will retry: "+reason);
  } finally {lock.releaseLock();}
}

// Runs in the same Apps Script project as the legacy timer so both share a lock.
function syncSavedProject(projectId) {
  if(typeof projectId!=="string" || !projectId.trim())throw Error("Missing project ID");
  const lock=LockService.getScriptLock();
  if(!lock.tryLock(1000))throw Error("Writer busy; retry");
  try {
    const source=readProgramSources(projectId);
    const p=source.projects.find(row=>row.project_id===projectId);
    if(!p)throw Error("Project not found");
    const files=programFiles().filter(f=>f.mimeType===SLIDE_MIME);
    const matches=files.filter(f=>(f.properties?.pdcSlideProject||f.appProperties?.pdcSlideProject)===projectId);
    if(matches.length>1)throw Error("Conflicting slide identity");
    const file=matches[0] || (p.project_name==="Zeus_27" && files.find(f=>f.id===ZEUS_PILOT && !f.properties?.pdcSlideProject && !f.appProperties?.pdcSlideProject));
    if(!file && files.some(f=>f.name===p.project_name+" Program Status"))throw Error("Unmanaged deck with matching name");
    const result=writeProgramDeck(source,p,file);
    return result.changed?"synced":"unchanged";
  } finally {lock.releaseLock();}
}
function writeProgramDeck(source,p,file){
  const key=p.project_id;
  const name=p.project_name+" Program Status",page=SlideModel.renderPage(source.build(p));
  const digest=Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,
    JSON.stringify(page),Utilities.Charset.UTF_8));
  const changed=file?.properties?.pdcSlideHash!==digest || file?.name!==name;
  if(changed){
    const parts=Utilities.unzip(Utilities.newBlob(Utilities.base64Decode(SLIDE_TEMPLATE),"application/zip","template.zip"));
    const media=packageProgram(parts,page), metadata={name,mimeType:SLIDE_MIME,properties:{pdcSlideProject:key,pdcSlideHash:digest,
      ...(file?.properties?.pdcHeatRadiusPx?{pdcHeatRadiusPx:null}:{})}};
    const options={fields:"id,name,mimeType,properties"};
    file=file?Drive.Files.update(metadata,file.id,media,options):Drive.Files.create({...metadata,parents:[WEEKLY_CONFIG.folder]},media,options);
    if(file.mimeType!==SLIDE_MIME || file.properties?.pdcSlideHash!==digest)throw Error("Invalid write response");
  }
  return {file,changed};
}
