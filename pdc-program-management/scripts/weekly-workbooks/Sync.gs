// Runs as the Workspace user who installs the time trigger.
function installWeeklySync() {
  runWeeklySync(true);
  const handler="syncWeeklyWorkbooks";
  const triggers=ScriptApp.getProjectTriggers().filter(t=>t.getHandlerFunction()===handler);
  if (!triggers.length) ScriptApp.newTrigger(handler).timeBased().everyMinutes(15).create();
}

function readWeeklyRanges(id, names) {
  const response = Sheets.Spreadsheets.Values.batchGet(id, {
    ranges: names.map(name => "'" + name.replace(/'/g,"''") + "'"),
    valueRenderOption: "UNFORMATTED_VALUE", dateTimeRenderOption: "SERIAL_NUMBER"
  });
  return response.valueRanges.map(range => range.values || []);
}

function getWeeklyFiles() {
  const index = new Map();
  let pageToken;
  do {
    const page = Drive.Files.list({q:"'" + WEEKLY_CONFIG.folder + "' in parents and trashed = false",
      fields:"nextPageToken,files(id,name,appProperties,mimeType)",pageSize:1000,pageToken:pageToken});
    for (const file of page.files || []) {
      const project = file.appProperties && file.appProperties.pdcWeeklyProject;
      if (!project) continue;
      if (index.has(project) || file.mimeType !== "application/vnd.google-apps.spreadsheet")
        throw Error("Conflicting managed workbook. Check the folder before retrying.");
      index.set(project,file);
    }
    pageToken = page.nextPageToken;
  } while (pageToken);
  return index;
}

function weeklyDigest(tab) {
  return Utilities.base64EncodeWebSafe(Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256, JSON.stringify(tab), Utilities.Charset.UTF_8));
}

function scheduleColor(hex) {
  const rgb = parseInt(hex,16);
  return {red:(rgb >> 16)/255, green:((rgb >> 8) & 255)/255, blue:(rgb & 255)/255};
}

function scheduleCellFormat(row, column, value) {
  const header = row === 0, label = column === 0;
  const format = {
    horizontalAlignment:label ? "LEFT" : "CENTER", verticalAlignment:"MIDDLE", wrapStrategy:"WRAP",
    textFormat:{fontFamily:"Arial",fontSize:10,bold:header || label,
      foregroundColor:scheduleColor(header || label ? "29445a" : "253247")},
    borders:{bottom:{style:"SOLID",color:scheduleColor("e1e7ec")}}
  };
  if (header || label) format.backgroundColor = scheduleColor(header ? "eaf0f4" : "f2f5f7");
  if (typeof value === "number" && !label) {
    if (row === 3) {
      format.numberFormat = {type:"NUMBER",pattern:"+0;-0;0"};
      format.backgroundColor = scheduleColor(value > 0 ? "fbeaec" : "e7f4ed");
      format.textFormat.foregroundColor = scheduleColor(value > 0 ? "a22c35" : "186542");
      format.textFormat.bold = true;
    } else {
      format.numberFormat = {type:"DATE",pattern:"mm/dd"};
    }
  } else if (!header && !label && value === "—") {
    format.textFormat.foregroundColor = scheduleColor("596980");
  }
  return format;
}

function sheetRows(tab) {
  if (tab.formats.layout === "summary-cell-v2") return [{values:[{
    userEnteredValue:{stringValue:tab.header[0]},textFormatRuns:tab.formats.runs,
    userEnteredFormat:{
      horizontalAlignment:"LEFT",verticalAlignment:"TOP",wrapStrategy:"WRAP",
      textFormat:{fontFamily:"Arial",fontSize:10,foregroundColor:scheduleColor("33415c")},
      padding:{top:15,bottom:15,left:18,right:18},
      borders:{left:{style:"SOLID_THICK",color:scheduleColor("467681")}}
    }
  }]}];
  return [tab.header,...tab.rows].map((row,r)=>({values:row.map((value,c)=>{
    const cell = {userEnteredFormat:{verticalAlignment:"TOP",wrapStrategy:"WRAP"}};
    if (typeof value === "number") {
      cell.userEnteredValue={numberValue:value};
      if (c >= tab.formats.percentFrom) cell.userEnteredFormat.numberFormat={type:"PERCENT",pattern:"0.##%"};
    } else if (value != null && value !== "") cell.userEnteredValue={stringValue:String(value)};
    if (r === 0) Object.assign(cell.userEnteredFormat,{
      backgroundColor:{red:0.89,green:0.93,blue:0.97},textFormat:{bold:true}
    });
    if (tab.formats.layout === "schedule-matrix-v1") cell.userEnteredFormat = scheduleCellFormat(r,c,value);
    return cell;
  })}));
}

function syncWeeklyFile(file, project, tabs) {
  const key = project.project_id;
  if (!file) {
    file = Drive.Files.create({name:project.project_name,parents:[WEEKLY_CONFIG.folder],
      mimeType:"application/vnd.google-apps.spreadsheet",appProperties:{pdcWeeklyProject:key}},
      null,{fields:"id,name,appProperties"});
  }
  const saved = file.appProperties || {};
  const hashes = tabs.map(weeklyDigest);
  const changed = tabs.some((_,i)=>saved["h"+i]!==hashes[i]);
  if (!changed && file.name === project.project_name) return file;
  if (changed) {
    const metadata = Sheets.Spreadsheets.get(file.id,{fields:"sheets(properties(sheetId,title,gridProperties))"});
    const sheets = metadata.sheets.map(s=>s.properties);
    const requests = [];
    for (const [i,tab] of tabs.entries()) {
      if (hashes[i] === saved["h"+i]) continue;
      const seed = i === 0 && !saved.seed ? sheets.find(s=>s.title===tab.name) || (sheets.length===1 ? sheets[0] : null) : null;
      const sheetId = i === 0 ? Number(saved.seed ?? seed?.sheetId ?? 72000) : 72000+i;
      if (i===0) saved.seed=String(sheetId);
      const old = sheets.find(s=>s.sheetId===sheetId);
      const rowCount = Math.max(2,tab.rows.length+1,old?.gridProperties.rowCount || 0);
      const columnCount = Math.max(tab.header.length,old?.gridProperties.columnCount || 0);
      const summaryCell = tab.formats.layout === "summary-cell-v2";
      const properties = {sheetId,title:tab.name,gridProperties:{rowCount,columnCount,frozenRowCount:summaryCell ? 0 : 1}};
      const scheduleMatrix = tab.formats.layout === "schedule-matrix-v1";
      let fields = "title,gridProperties.rowCount,gridProperties.columnCount,gridProperties.frozenRowCount";
      if (scheduleMatrix || summaryCell) {
        properties.gridProperties.hideGridlines = true;
        fields += ",gridProperties.hideGridlines";
      }
      requests.push(old ? {updateSheetProperties:{properties,fields}} : {addSheet:{properties}});
      // A bounded update clears the managed sheet's stale trailing values in the same atomic batch.
      requests.push({updateCells:{range:{sheetId},rows:sheetRows(tab),
        fields:"userEnteredValue,userEnteredFormat" + (summaryCell ? ",textFormatRuns" : "")}});
      if (summaryCell) {
        requests.push({updateDimensionProperties:{range:{sheetId,dimension:"COLUMNS",startIndex:0,endIndex:1},
          properties:{pixelSize:720},fields:"pixelSize"}});
        requests.push({autoResizeDimensions:{dimensions:{sheetId,dimension:"ROWS",startIndex:0,endIndex:1}}});
        continue;
      }
      if (scheduleMatrix) {
        requests.push({updateDimensionProperties:{range:{sheetId,dimension:"ROWS",startIndex:0,endIndex:4},
          properties:{pixelSize:36},fields:"pixelSize"}});
        for (const [c,title] of tab.header.entries()) {
          const width = c === 0 ? 88 : Math.max(76, Math.min(300, title.length*8+18));
          requests.push({updateDimensionProperties:{range:{sheetId,dimension:"COLUMNS",startIndex:c,endIndex:c+1},
            properties:{pixelSize:width},fields:"pixelSize"}});
        }
        continue;
      }
      requests.push({updateDimensionProperties:{range:{sheetId,dimension:"COLUMNS",startIndex:0,endIndex:tab.header.length},
        properties:{pixelSize:140},fields:"pixelSize"}});
      for (const [c,heading] of tab.header.entries()) {
        if (["Summary","Comment","Testing item","Timeline","Milestone","Module"].includes(heading)) requests.push({
          updateDimensionProperties:{range:{sheetId,dimension:"COLUMNS",startIndex:c,endIndex:c+1},
            properties:{pixelSize:heading==="Summary"||heading==="Comment"?450:240},fields:"pixelSize"}
        });
      }
    }
    if (requests.length) Sheets.Spreadsheets.batchUpdate({requests},file.id);
  }
  hashes.forEach((hash,i)=>{saved["h"+i]=hash;});
  return Drive.Files.update({name:project.project_name,appProperties:saved},file.id,null,{fields:"id,name,appProperties"});
}

function runWeeklySync(oneProject) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  try {
    const started = Date.now(), state=PropertiesService.getScriptProperties();
    const source=WeeklyModel.loadReportSource(readWeeklyRanges,WEEKLY_CONFIG), files=getWeeklyFiles();
    const next=Number(state.getProperty("cursor") || 0), list=source.projects;
    const failures=[];
    for (let step=0; step<list.length; step++) {
      const i = oneProject ? 0 : (next+step)%list.length, project=list[i];
      try {
        const tabs=source.build(project);
        const file=syncWeeklyFile(files.get(project.project_id),project,tabs);
        files.set(project.project_id,file);
        if (oneProject) {
          const check=Sheets.Spreadsheets.get(file.id,{fields:"sheets.properties.title"});
          if (!tabs.every(t=>check.sheets.some(s=>s.properties.title===t.name))) throw Error("Workbook verification failed.");
          return;
        }
      } catch (error) {
        if (oneProject) throw error;
        failures.push(project.project_name);
        // Quota or transient failures retry on a later clock tick.
      }
      state.setProperty("cursor",String((i+1)%list.length));
      if (Date.now()-started>220000) break;
    }
    if (failures.length) throw Error("Retry required for " + failures.length + " project(s).");
  } finally { lock.releaseLock(); }
}

function syncWeeklyWorkbooks() { runWeeklySync(false); }
