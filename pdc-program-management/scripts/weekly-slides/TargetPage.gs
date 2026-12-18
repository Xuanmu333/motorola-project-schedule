// Private API executable, separate from the whole-deck timer. Only the binding
// identifiers cross the API; neither slide destinations nor slide XML are accepted.
function syncTargetPage(projectId, bindingId) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try { return writeTargetPage_(projectId, bindingId); }
  finally { lock.releaseLock(); }
}

function binding_(projectId, bindingId) {
  const rows = Sheets.Spreadsheets.Values.get(TARGET_CONFIG.spreadsheetId, TARGET_CONFIG.table + "!A:F").values || [];
  if ((rows.shift() || []).join("|") !== TARGET_CONFIG.headers.join("|")) throw Error("Unexpected binding schema.");
  const current = new Map(rows.map(r => [r[1], r])), row = current.get(projectId);
  if (!row || row[0] !== bindingId || !row[2] || !row[3]) return null;
  if ([...current.values()].some(r => r[1] !== projectId && r[2] === row[2] && r[3] === row[3])) throw Error("Ambiguous destination.");
  return {deck: row[2], page: row[3]};
}

function renderTarget_(id) {
  const source = readProgramSources(id);
  return SlideModel.renderPage(source.build(source.projects[0]));
}

function hexDigest_(value) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,value,Utilities.Charset.UTF_8)
    .map(b => (b & 255).toString(16).padStart(2,"0")).join("");
}

function writeTargetPage_(projectId, bindingId) {
  const dest = binding_(projectId,bindingId);
  if (!dest) return "disconnected";
  const file = Drive.Files.get(dest.deck,{supportsAllDrives:true,fields:"trashed,properties,appProperties,capabilities(canEdit)"});
  if (file.trashed || !file.capabilities.canEdit || file.properties?.pdcSlideProject || file.appProperties?.pdcSlideProject) throw Error("Invalid target.");
  const prefix = "pdc_"+hexDigest_(JSON.stringify([projectId,dest.deck,dest.page])).slice(0,16)+"_";
  const marker = "PDC Sync "+prefix;
  const owned = e => e.objectId.startsWith(prefix) && e.description?.startsWith(marker);
  const containsOwned = e => owned(e) || (e.elementGroup?.children || []).some(containsOwned);
  const page = () => Slides.Presentations.Pages.get(dest.deck,dest.page);
  const oldObjects = slide => {
    if (slide.pageType && slide.pageType !== "SLIDE") throw Error("Not a slide.");
    const es = slide.pageElements || [];
    if (es.some(e => (e.elementGroup?.children || []).some(containsOwned))) throw Error("Ungroup PDC objects first.");
    return es.filter(e => (e.shape || e.table) && owned(e));
  };
  const old = oldObjects(page()), rendered = renderTarget_(projectId);
  const sig = marker+"native2_"+hexDigest_(rendered.elements);
  if (old.length && old.every(e => e.description === sig+"_"+old.length)) return "unchanged";
  const parts = Utilities.unzip(Utilities.newBlob(Utilities.base64Decode(SLIDE_TEMPLATE),"application/zip"));
  const pptx = packageProgram(parts,rendered);
  const temp = Drive.Files.create({name:"PDC Sync staging",mimeType:"application/vnd.google-apps.presentation"},pptx,{fields:"id"}).id;
  const staged = [];
  let dst;
  try {
    const src = SlidesApp.openById(temp);
    dst = SlidesApp.openById(dest.deck);
    const target = dst.getSlideById(dest.page), source = src.getSlides()[0];
    const sw = src.getPageWidth(), sh = src.getPageHeight(), w = dst.getPageWidth(), h = dst.getPageHeight();
    const scale = Math.min(w/sw,h/sh), dx = (w-sw*scale)/2, dy = (h-sh*scale)/2;
    for (const el of source.getPageElements()) {
      const t = el.getTransform();
      const transform = {scaleX:t.getScaleX()*scale,scaleY:t.getScaleY()*scale,shearX:t.getShearX()*scale,shearY:t.getShearY()*scale,
        translateX:t.getTranslateX()*scale+dx,translateY:t.getTranslateY()*scale+dy,unit:"PT"};
      // Native object copy retains the text insets, runs and table borders
      // that aren't representable by the Slides REST creation requests.
      el.setLeft(-2*Math.max(w,sw)-el.getWidth());
      staged.push({id:target.insertPageElement(el).getObjectId(),transform});
    }
    dst.saveAndClose();
    dst = null;
    if (!staged.length) throw Error("Empty import.");
    const now = binding_(projectId,bindingId);
    if (now?.deck !== dest.deck || now?.page !== dest.page) return "disconnected";
    const snapshot = Slides.Presentations.get(dest.deck,{fields:"revisionId,slides(objectId,pageElements(objectId,description,shape/shapeType,table/rows,elementGroup))"});
    const current = snapshot.slides.find(s => s.objectId === dest.page);
    const ids = arr => arr.map(e=>e.objectId).sort().join("|");
    if (!current || !snapshot.revisionId || ids(oldObjects(current)) !== ids(old)) throw Error("Target changed.");
    const run = Utilities.getUuid().slice(0,8), finalIds = [];
    const requests = staged.flatMap(({id,transform},i) => {
      const objectId = prefix+run+"_"+i;
      finalIds.push(objectId);
      return [{duplicateObject:{objectId:id,objectIds:{[id]:objectId}}},
        {updatePageElementTransform:{objectId,applyMode:"ABSOLUTE",transform}},
        {updatePageElementAltText:{objectId,description:sig+"_"+staged.length}},
        {deleteObject:{objectId:id}}];
    });
    requests.push(...old.map(e=>({deleteObject:{objectId:e.objectId}})),
      {updatePageElementsZOrder:{pageElementObjectIds:finalIds,operation:"SEND_TO_BACK"}});
    Slides.Presentations.batchUpdate({writeControl:{requiredRevisionId:snapshot.revisionId},requests},dest.deck);
    staged.length = 0;
    return "synced";
  } finally {
    // Only this attempt's copies; never a user's duplicate, background, or notes.
    try {
      if (dst) dst.saveAndClose();
      if (staged.length) {
        const present = new Set((page().pageElements || []).map(e=>e.objectId));
        const requests = staged.filter(s=>present.has(s.id)).map(s=>({deleteObject:{objectId:s.id}}));
        if (requests.length) Slides.Presentations.batchUpdate({requests},dest.deck);
      }
    } finally { Drive.Files.update({trashed:true},temp); }
  }
}
