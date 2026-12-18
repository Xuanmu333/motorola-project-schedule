// Run once from this standalone project as the Workspace account that will own the trigger.
function installDailySync() {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const counts = refreshSharedTabs_();
    const triggers = ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === "syncDailyShare");
    if (!triggers.length) {
      ScriptApp.newTrigger("syncDailyShare").timeBased().everyDays(1).atHour(6).inTimezone("Asia/Shanghai").create();
    }
    triggers.slice(1).forEach(t => ScriptApp.deleteTrigger(t));
    console.log(JSON.stringify({rows: counts, dailyTriggers: ScriptApp.getProjectTriggers()
      .filter(t => t.getHandlerFunction() === "syncDailyShare").length}));
  } finally {
    lock.releaseLock();
  }
}

function syncDailyShare() {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    return refreshSharedTabs_();
  } finally {
    lock.releaseLock();
  }
}

function readDailyRanges_(id, ranges) {
  const result = Sheets.Spreadsheets.Values.batchGet(id, {
    ranges: ranges, valueRenderOption: "UNFORMATTED_VALUE", dateTimeRenderOption: "SERIAL_NUMBER"
  });
  return result.valueRanges.map(r => r.values || []);
}

function refreshSharedTabs_() {
  const tabs = DailyShare.buildTabs(readDailyRanges_, DAILY_SHARE);
  const id = DAILY_SHARE.destination;
  const meta = Sheets.Spreadsheets.get(id, {
    fields: "sheets(properties(sheetId,title,gridProperties),developerMetadata(metadataKey,metadataValue),merges,charts(chartId),protectedRanges(protectedRangeId),conditionalFormats(ranges),basicFilter,bandedRanges(bandedRangeId),filterViews(filterViewId),tables(tableId),slicers(slicerId))"
  }).sheets;
  const seed = meta.length === 1 && meta[0].properties.sheetId === 0 && meta[0].properties.title === "Sheet1" &&
    !Object.keys(meta[0]).some(k => k !== "properties" && (Array.isArray(meta[0][k]) ? meta[0][k].length : !!meta[0][k])) &&
    !(Sheets.Spreadsheets.Values.get(id, "'Sheet1'", {valueRenderOption: "FORMULA"}).values || []).length;
  const requests = dailyShareRequests_(tabs, meta, seed);
  Sheets.Spreadsheets.batchUpdate({requests: requests}, id);
  return Object.fromEntries(tabs.map(t => [t.name, t.rows.length]));
}

function dailyShareRequests_(tabs, sheets, emptySeed) {
  const requests = [];
  const marker = "pdcDailySharedTab";
  const usedIds = new Set(sheets.map(s => s.properties.sheetId));
  let nextId = 70100;
  for (const [index, tab] of tabs.entries()) {
    const managed = sheets.filter(s => (s.developerMetadata || []).some(m =>
      m.metadataKey === marker && m.metadataValue === tab.name));
    if (managed.length > 1) throw Error("Multiple managed sheets for " + tab.name);
    const old = managed[0] || (index === 0 && emptySeed ? sheets[0] : null);
    if (sheets.some(s => s !== old && s.properties.title.toLowerCase() === tab.name.toLowerCase())) {
      throw Error("An existing sheet already uses the name " + tab.name + ". Rename it to preserve its data.");
    }
    while (usedIds.has(nextId)) nextId++;
    const sheetId = old ? old.properties.sheetId : nextId++;
    usedIds.add(sheetId);
    const rowCount = Math.max(tab.rows.length + 1, 2, old?.properties.gridProperties.rowCount || 0);
    const columnCount = Math.max(tab.header.length, old?.properties.gridProperties.columnCount || 0);
    const properties = {sheetId, title: tab.name, gridProperties: {rowCount, columnCount, frozenRowCount: 1}};
    requests.push(old ? {updateSheetProperties: {properties, fields: "title,gridProperties(rowCount,columnCount,frozenRowCount)"}} :
      {addSheet: {properties}});
    if (!managed.length) requests.push({createDeveloperMetadata: {developerMetadata: {
      metadataKey: marker, metadataValue: tab.name, location: {sheetId}, visibility: "DOCUMENT"
    }}});
    const rows = [tab.header, ...tab.rows].map(row => ({values: row.map(v => v == null || v === "" ? {} :
      {userEnteredValue: typeof v === "number" ? {numberValue: v} : {stringValue: String(v)}})}));
    // Omitted trailing rows are cleared across the published columns in the same commit.
    requests.push({updateCells: {range: {sheetId, endColumnIndex: tab.header.length}, rows, fields: "userEnteredValue"}});
    if (tab.percentFrom != null) requests.push({repeatCell: {range: {sheetId, startRowIndex: 1,
      startColumnIndex: tab.percentFrom, endColumnIndex: tab.header.length},
      cell: {userEnteredFormat: {numberFormat: {type: "PERCENT", pattern: "0.##%"}}}, fields: "userEnteredFormat.numberFormat"}});
    if (!managed.length) {
      requests.push({repeatCell: {range: {sheetId, endRowIndex: 1, endColumnIndex: tab.header.length},
        cell: {userEnteredFormat: {backgroundColor: {red: 0.89, green: 0.93, blue: 0.97}, textFormat: {bold: true}}},
        fields: "userEnteredFormat(backgroundColor,textFormat)" }});
      requests.push({autoResizeDimensions: {dimensions: {sheetId, dimension: "COLUMNS", startIndex: 0, endIndex: tab.header.length}}});
    }
  }
  return requests;
}
