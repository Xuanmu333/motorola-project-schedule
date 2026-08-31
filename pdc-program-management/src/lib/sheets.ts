import { google, type sheets_v4 } from "googleapis";
import {
  DESIGN_TEAM_OPTIONS,
  MONTH_NAMES,
  PHASES,
  PRODUCT_FAMILY_OPTIONS,
  sanitizeSheetTitle,
  type Dimension,
} from "@/lib/constants";
import {
  SCHEDULE_TABLES,
  type ScheduleSheetName,
  type ScheduleTablesData,
} from "@/lib/schedule-dashboard";

/** 读写权限(服务账号密钥 + 表格共享) */
const SCOPES = ["https://www.googleapis.com/auth/spreadsheets"];

export interface RoadmapData {
  prices: string[]; // 纵向 Price 列表
  months: string[]; // 横向 Year-Month 列表
  cells: Record<string, Record<string, string>>; // cells[price][month] = 项目名
}

export interface ScheduleData {
  project: string;
  phases: string[];
  rows: Record<Dimension, Record<string, string>>; // rows.POR[phase] = 值
}

let client: sheets_v4.Sheets | null = null;

function getSheets(): sheets_v4.Sheets {
  if (!client) {
    const auth = new google.auth.GoogleAuth({ scopes: SCOPES });
    client = google.sheets({ version: "v4", auth });
  }
  return client;
}

function requireRoadmapId(): string {
  const id = process.env.ROADMAP_SPREADSHEET_ID;
  if (!id) throw new Error("ROADMAP_SPREADSHEET_ID 未配置");
  return id;
}

function requireScheduleId(): string {
  const id = process.env.SCHEDULE_SPREADSHEET_ID;
  if (!id) throw new Error("SCHEDULE_SPREADSHEET_ID 未配置");
  return id;
}

/** 工作表名非法字符清洗(Google Sheets 表名不能含 / \ : * ? " < > |) */
export { sanitizeSheetTitle } from "@/lib/constants";

async function getSheetId(spreadsheetId: string, title: string): Promise<number | null> {
  const sheets = getSheets();
  const meta = await sheets.spreadsheets.get({ spreadsheetId });
  const sheet = meta.data.sheets?.find(
    (s) => s.properties?.title?.toLowerCase() === title.toLowerCase(),
  );
  return sheet?.properties?.sheetId ?? null;
}

async function ensureSheet(spreadsheetId: string, title: string): Promise<void> {
  const sheets = getSheets();
  const exists = await getSheetId(spreadsheetId, title);
  if (exists !== null) return;
  await sheets.spreadsheets.batchUpdate({
    spreadsheetId,
    requestBody: {
      requests: [{ addSheet: { properties: { title } } }],
    },
  });
}

/* ============================ Roadmap ============================ */

/** 读取 Roadmap:行1=年份(合并),行2=英文月份,行3+=数据;months 为 "YYYY-MM" 内部 key */
export async function readRoadmap(
  spreadsheetId: string = requireRoadmapId(),
  sheetTitle = "Roadmap",
): Promise<RoadmapData> {
  const sheets = getSheets();
  const exists = await getSheetId(spreadsheetId, sheetTitle);
  if (exists === null) {
    return { prices: [], months: [], cells: {} }; // 工作表尚未创建
  }
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `${sheetTitle}!A1:ZZ500`,
    valueRenderOption: "UNFORMATTED_VALUE",
  });
  const rows = res.data.values ?? [];
  const yearRow = rows[0] ?? [];
  const monthRow = rows[1] ?? [];

  // 组合年份+月份名 → "YYYY-MM",并记录列号避免错位
  // 注意:年份行是合并单元格,非左上角列为空,需前向填充
  const monthCols: { month: string; col: number }[] = [];
  const maxCols = Math.max(yearRow.length, monthRow.length);
  let prevYear = "";
  for (let c = 1; c < maxCols; c++) {
    const rawY = String(yearRow[c] ?? "").trim();
    if (rawY) prevYear = rawY;
    if (!prevYear) continue;
    const m = String(monthRow[c] ?? "").trim();
    const mi = MONTH_NAMES.indexOf(m as (typeof MONTH_NAMES)[number]);
    if (mi === -1) continue;
    monthCols.push({ month: `${prevYear}-${String(mi + 1).padStart(2, "0")}`, col: c });
  }
  const months = monthCols.map((x) => x.month);

  const cells: RoadmapData["cells"] = {};
  for (let r = 2; r < rows.length; r++) {
    const price = String(rows[r][0] ?? "").trim();
    if (!price) continue;
    // 同一 price 可能出现多行(重复数据),合并而非覆盖,避免丢失单元格
    cells[price] = cells[price] ?? {};
    for (const { month, col } of monthCols) {
      const v = String(rows[r][col] ?? "").trim();
      if (v) cells[price][month] = v;
    }
  }
  const prices = rows.slice(2).map((r) => String(r[0] ?? "").trim()).filter(Boolean);
  return { prices, months, cells };
}

/** 在 Roadmap 中定位 price 行号与 year+month 列号;不存在则自动追加行/列 */
async function locateRoadmapCell(
  spreadsheetId: string,
  sheetTitle: string,
  price: string,
  month: string,
): Promise<{ row: number; col: number }> {
  const sheets = getSheets();
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `${sheetTitle}!A1:ZZ3`,
    valueRenderOption: "UNFORMATTED_VALUE",
  });
  const rows = res.data.values ?? [];
  const yearRow = rows[0] ?? [];
  const monthRow = rows[1] ?? [];

  const year = month.slice(0, 4);
  const mi = Number(month.slice(5, 7)) - 1;
  const monthName = MONTH_NAMES[mi];

  // 定位列:year + 月份名组合匹配(年份行合并,前向填充)
  const maxCols = Math.max(yearRow.length, monthRow.length, 2);
  let col = -1;
  let prevYear = "";
  for (let c = 1; c < maxCols; c++) {
    const rawY = String(yearRow[c] ?? "").trim();
    if (rawY) prevYear = rawY;
    if (
      prevYear === year &&
      String(monthRow[c] ?? "").trim() === monthName
    ) {
      col = c + 1; // c 是 0-based 数组索引 → 1-based 列号
      break;
    }
  }
  if (col === -1) {
    // 追加列:插到该年份组的最后一列之后(保持年份连续)
    const sheetId = await getSheetId(spreadsheetId, sheetTitle);
    if (sheetId === null) throw new Error(`工作表不存在: ${sheetTitle}`);
    let insertAt = maxCols - 1;
    // 正序前向填充,找该年份组的最后一列(合并单元格非左上角为空)
    let py = "";
    for (let c = 1; c < maxCols; c++) {
      const ry = String(yearRow[c] ?? "").trim();
      if (ry) py = ry;
      if (py === year) insertAt = c;
    }
    await sheets.spreadsheets.batchUpdate({
      spreadsheetId,
      requestBody: {
        requests: [
          {
            insertDimension: {
              range: {
                sheetId,
                dimension: "COLUMNS",
                startIndex: insertAt,
                endIndex: insertAt + 1,
              },
              inheritFromBefore: false,
            },
          },
        ],
      },
    });
    const colLetter = colToLetters(insertAt + 1);
    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: `${sheetTitle}!${colLetter}1:${colLetter}2`,
      valueInputOption: "USER_ENTERED",
      requestBody: { values: [[year], [monthName]] },
    });
    col = insertAt + 1;
  }

  // 定位行:数据区(行3+)中价格匹配;不存在则追加行
  // 关键:必须用 UNFORMATTED_VALUE,否则 4 位数带千分位逗号的 price 会以 "1,599" 字符串返回,
  // 跟前端传来的 number 1599 永远不匹配,导致重复创建行。
  const data = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `${sheetTitle}!A3:A500`,
    valueRenderOption: "UNFORMATTED_VALUE",
  });
  const dataRows = data.data.values ?? [];
  // 比较前再 strip 一遍逗号做兜底(防止某些历史 cell 被存成 "1,599" 文本)
  const norm = (v: unknown) => String(v ?? "").replace(/,/g, "").trim();
  let row = dataRows.findIndex((r) => norm(r[0]) === norm(price));
  // DEBUG: 临时日志,看 locateRoadmapCell 实际行为
  console.log(`[locateRoadmapCell] price="${price}" dataRows.length=${dataRows.length} matchedRow=${row}`);
  // 打印前 5 行 + 末尾 5 行 + 包含 "1599" 的所有行
  const first5 = dataRows.slice(0, 5).map((r, i) => `[${i + 3}]${typeof r[0]}=${JSON.stringify(r[0])}`).join(" ");
  const last5 = dataRows.slice(-5).map((r, i) => `[${dataRows.length - 5 + i + 3}]${typeof r[0]}=${JSON.stringify(r[0])}`).join(" ");
  const matches1599 = dataRows.map((r, i) => ({ idx: i + 3, val: String(r[0] ?? "").trim() })).filter(x => x.val === "1599");
  console.log(`[locateRoadmapCell] 前 5: ${first5}`);
  console.log(`[locateRoadmapCell] 末 5: ${last5}`);
  console.log(`[locateRoadmapCell] dataRows 中含 1599 的: ${JSON.stringify(matches1599)}`);
  if (row === -1) {
    // 二次确认:整表 A 列扫一遍(防止原 price 在 >500 行)
    const fullData = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: `${sheetTitle}!A:A`,
      valueRenderOption: "UNFORMATTED_VALUE",
    });
    const fullRows = fullData.data.values ?? [];
    const fullMatch = fullRows.findIndex((r) => norm(r[0]) === norm(price));
    const full1599 = fullRows.map((r, i) => ({ idx: i + 1, val: norm(r[0]) })).filter(x => x.val === norm(price));
    console.log(`[locateRoadmapCell] 全表 A:A 扫描 matchedRow=${fullMatch} (fullRows.length=${fullRows.length})`);
    console.log(`[locateRoadmapCell] 全表含 ${price}: ${JSON.stringify(full1599)}`);
    if (fullMatch !== -1) {
      row = fullMatch;
    }
  }
  if (row === -1) {
    const lastRow = dataRows.length + 3;
    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: `${sheetTitle}!A${lastRow}`,
      valueInputOption: "USER_ENTERED",
      requestBody: { values: [[price]] },
    });
    row = lastRow - 3;
  }
  return { row: row + 3, col }; // 1-based
}

/** 写入 Roadmap 单元格;value 为空字符串即清除(删除数据) */
export async function setRoadmapCell(
  price: string,
  month: string,
  value: string,
  spreadsheetId: string = requireRoadmapId(),
  sheetTitle = "Roadmap",
): Promise<void> {
  const sheets = getSheets();
  await ensureSheet(spreadsheetId, sheetTitle);
  const { row, col } = await locateRoadmapCell(spreadsheetId, sheetTitle, price, month);
  const cell = `${sheetTitle}!${colToLetters(col)}${row}`;
  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range: cell,
    valueInputOption: "USER_ENTERED",
    requestBody: { values: [[value]] },
  });
}

/* ============================ Roadmap 增行/增列 ============================ */

/** 新增 Price 行:数值按降序插入(1899→21),非数值追加末尾;已存在则忽略 */
export async function addRoadmapPrice(
  price: string,
  spreadsheetId: string = requireRoadmapId(),
  sheetTitle = "Roadmap",
): Promise<void> {
  const sheets = getSheets();
  const name = price.trim();
  if (!name) throw new Error("Price 不能为空");

  const res = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `${sheetTitle}!A3:A500`,
    valueRenderOption: "UNFORMATTED_VALUE",
  });
  // 比较前 strip 逗号,跟 locateRoadmapCell 保持一致(防止 1,599 跟 1599 漏匹配)
  const norm = (v: unknown) => String(v ?? "").replace(/,/g, "").trim();
  const existing = (res.data.values ?? [])
    .map((r) => norm(r[0]))
    .filter(Boolean);
  if (existing.includes(norm(name))) throw new Error(`价格 ${name} 已存在,不能重复添加`);

  const num = Number(name);
  const isNum = Number.isFinite(num);
  let insertAt = existing.length;
  if (isNum) {
    for (let i = 0; i < existing.length; i++) {
      const p = Number(existing[i]);
      if (!Number.isFinite(p) || num > p) {
        insertAt = i;
        break;
      }
    }
  }

  const sheetId = await getSheetId(spreadsheetId, sheetTitle);
  if (sheetId === null) throw new Error(`工作表不存在: ${sheetTitle}`);
  // 数据区从行 3(0-based 2)开始,插入空行
  await sheets.spreadsheets.batchUpdate({
    spreadsheetId,
    requestBody: {
      requests: [
        {
          insertDimension: {
            range: {
              sheetId,
              dimension: "ROWS",
              startIndex: 2 + insertAt,
              endIndex: 3 + insertAt,
            },
            inheritFromBefore: false,
          },
        },
      ],
    },
  });
  const row = 3 + insertAt;
  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range: `${sheetTitle}!A${row}`,
    valueInputOption: "USER_ENTERED",
    requestBody: { values: [[name]] },
  });
}

/** 新增年份:在表头末尾追加 12 列(年份合并单元格 + Jan..Dec 月份行) */
export async function addRoadmapYear(
  year: string,
  spreadsheetId: string = requireRoadmapId(),
  sheetTitle = "Roadmap",
): Promise<void> {
  const sheets = getSheets();
  const y = year.trim();
  if (!/^\d{4}$/.test(y)) throw new Error("年份格式应为 YYYY");

  const sheetId = await getSheetId(spreadsheetId, sheetTitle);
  if (sheetId === null) throw new Error(`工作表不存在: ${sheetTitle}`);

  const res = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `${sheetTitle}!A1:ZZ2`,
    valueRenderOption: "UNFORMATTED_VALUE",
  });
  const rows = res.data.values ?? [];
  const maxCols = Math.max(rows[0]?.length ?? 1, rows[1]?.length ?? 1);

  // 年份已存在检查(年份行合并,前向填充)
  let prevYear = "";
  for (let c = 1; c < maxCols; c++) {
    const ry = String(rows[0]?.[c] ?? "").trim();
    if (ry) prevYear = ry;
    if (prevYear === y) throw new Error(`年份 ${y} 已存在`);
  }

  // 追加 12 列
  const startCol = maxCols;     // 0-based
  const endCol = maxCols + 12;  // 0-based 开区间

  // 工作表网格列数不足时先扩展(默认 grid 只有 97 列)
  await sheets.spreadsheets.batchUpdate({
    spreadsheetId,
    requestBody: {
      requests: [
        {
          updateSheetProperties: {
            properties: {
              sheetId,
              gridProperties: { columnCount: endCol },
            },
            fields: "gridProperties.columnCount",
          },
        },
      ],
    },
  });

  const startL = colToLetters(startCol + 1);
  const endL = colToLetters(endCol);
  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range: `${sheetTitle}!${startL}1:${endL}2`,
    valueInputOption: "USER_ENTERED",
    requestBody: { values: [Array(12).fill(y), [...MONTH_NAMES]] },
  });
  await sheets.spreadsheets.batchUpdate({
    spreadsheetId,
    requestBody: {
      requests: [
        {
          mergeCells: {
            range: {
              sheetId,
              startRowIndex: 0,
              endRowIndex: 1,
              startColumnIndex: startCol,
              endColumnIndex: endCol,
            },
            mergeType: "MERGE_ALL",
          },
        },
      ],
    },
  });
}

/* ============================ Schedule ============================ */

function quotedSheetTitle(title: string): string {
  return `'${title.replaceAll("'", "''")}'`;
}

const GOOGLE_SHEETS_DATE_EPOCH = Date.UTC(1899, 11, 30);

function isScheduleDateField(sheetTitle: ScheduleSheetName, field: string): boolean {
  return sheetTitle.endsWith(" Schedule")
    && !["Project", "Status", "Phase", "Owner", "Regions Config"].includes(field)
    && !field.startsWith("Region ");
}

function scheduleCellValue(sheetTitle: ScheduleSheetName, field: string, value: unknown): string {
  if (typeof value === "number" && Number.isFinite(value) && isScheduleDateField(sheetTitle, field)) {
    return new Date(GOOGLE_SHEETS_DATE_EPOCH + Math.round(value * 86_400_000))
      .toISOString()
      .slice(0, 10);
  }
  return String(value ?? "").trim();
}

function scheduleTableRecords(
  sheetTitle: ScheduleSheetName,
  values: unknown[][],
): Record<string, Record<string, string>> {
  const header = (values[0] ?? []).map((value) => String(value ?? "").trim());
  if (header[0] !== "Project") return {};

  const records: Record<string, Record<string, string>> = {};
  for (const row of values.slice(1)) {
    const project = String(row[0] ?? "").trim();
    if (!project) continue;
    const record: Record<string, string> = {};
    for (let col = 1; col < header.length; col++) {
      if (!header[col]) continue;
      record[header[col]] = scheduleCellValue(sheetTitle, header[col], row[col]);
    }
    records[project] = record;
  }
  return records;
}

export async function readScheduleDashboardTables(
  spreadsheetId: string = requireScheduleId(),
): Promise<ScheduleTablesData> {
  const names = Object.keys(SCHEDULE_TABLES) as ScheduleSheetName[];
  const sheets = getSheets();
  const response = await sheets.spreadsheets.values.batchGet({
    spreadsheetId,
    ranges: names.map(quotedSheetTitle),
    valueRenderOption: "UNFORMATTED_VALUE",
    dateTimeRenderOption: "SERIAL_NUMBER",
  });
  const entries = names.map((name, index) => [
    name,
    scheduleTableRecords(name, (response.data.valueRanges?.[index]?.values ?? []) as unknown[][]),
  ] as const);
  return Object.fromEntries(entries) as ScheduleTablesData;
}

async function ensureScheduleTableHeader(
  sheetTitle: ScheduleSheetName,
  spreadsheetId: string,
): Promise<readonly string[]> {
  const sheets = getSheets();
  await ensureSheet(spreadsheetId, sheetTitle);
  const expected = SCHEDULE_TABLES[sheetTitle];

  const meta = await sheets.spreadsheets.get({
    spreadsheetId,
    fields: "sheets.properties(sheetId,title,gridProperties)",
  });
  const props = meta.data.sheets?.find((sheet) => sheet.properties?.title === sheetTitle)?.properties;
  if (props?.sheetId == null) throw new Error(`工作表不存在: ${sheetTitle}`);
  const currentColumns = props.gridProperties?.columnCount ?? 0;
  if (currentColumns < expected.length) {
    await sheets.spreadsheets.batchUpdate({
      spreadsheetId,
      requestBody: {
        requests: [{
          updateSheetProperties: {
            properties: {
              sheetId: props.sheetId,
              gridProperties: { columnCount: expected.length },
            },
            fields: "gridProperties.columnCount",
          },
        }],
      },
    });
  }

  const headerRes = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `${quotedSheetTitle(sheetTitle)}!1:1`,
  });
  const current = (headerRes.data.values?.[0] ?? []).map((value) => String(value ?? "").trim());
  const matches = expected.every((field, index) => current[index] === field);
  if (!matches) {
    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: `${quotedSheetTitle(sheetTitle)}!A1:${colToLetters(expected.length)}1`,
      valueInputOption: "USER_ENTERED",
      requestBody: { values: [[...expected]] },
    });
  }
  return expected;
}

export async function setScheduleDashboardCell(
  sheetTitle: ScheduleSheetName,
  project: string,
  field: string,
  value: string,
  spreadsheetId: string = requireScheduleId(),
): Promise<void> {
  const expected = await ensureScheduleTableHeader(sheetTitle, spreadsheetId);
  const colIndex = expected.indexOf(field as never);
  if (colIndex <= 0) throw new Error(`未知字段: ${sheetTitle} / ${field}`);

  const sheets = getSheets();
  const projectRes = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `${quotedSheetTitle(sheetTitle)}!A2:A1000`,
  });
  const rows = projectRes.data.values ?? [];
  const normalizedProject = project.trim();
  let rowIndex = rows.findIndex((row) => String(row[0] ?? "").trim() === normalizedProject);
  if (rowIndex === -1) {
    rowIndex = rows.length;
    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: `${quotedSheetTitle(sheetTitle)}!A${rowIndex + 2}`,
      valueInputOption: "USER_ENTERED",
      requestBody: { values: [[normalizedProject]] },
    });
  }

  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range: `${quotedSheetTitle(sheetTitle)}!${colToLetters(colIndex + 1)}${rowIndex + 2}`,
    valueInputOption: "USER_ENTERED",
    requestBody: { values: [[value]] },
  });
}

/** 读取某项目的 Schedule;工作表不存在时返回 null(未录入) */
export async function readSchedule(
  project: string,
  spreadsheetId: string = requireScheduleId(),
): Promise<ScheduleData | null> {
  const title = sanitizeSheetTitle(project);
  const sheets = getSheets();
  const exists = await getSheetId(spreadsheetId, title);
  if (exists === null) return null;

  const res = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `${title}!A1:Z10`,
  });
  const rows = res.data.values ?? [];
  const phases = (rows[0] ?? []).slice(1).filter(Boolean);

  const rowByDim: Record<string, string[]> = {};
  for (const r of rows.slice(1)) {
    if (r[0]) rowByDim[r[0]] = r.slice(1);
  }
  const toRecord = (vals?: string[]): Record<string, string> => {
    const rec: Record<string, string> = {};
    phases.forEach((p, i) => {
      if (vals?.[i]) rec[p] = vals[i];
    });
    return rec;
  };

  return {
    project,
    phases,
    rows: {
      POR: toRecord(rowByDim["POR"]),
      CWV: toRecord(rowByDim["CWV"]),
      Gap: {},
    },
  };
}

/** 写入某项目 Schedule 单元格(创建项目工作表不存在时自动创建) */
export async function setScheduleCell(
  project: string,
  dimension: "POR" | "CWV",
  phase: string,
  value: string,
  spreadsheetId: string = requireScheduleId(),
): Promise<void> {
  const title = sanitizeSheetTitle(project);
  const sheets = getSheets();
  await ensureSheet(spreadsheetId, title);

  // 初始化表结构(幂等):首行 = 阶段表头,首列 = POR/CWV/Gap
  const header = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `${title}!A1:Z3`,
  });
  const headerRow = header.data.values?.[0] ?? [];
  if (!headerRow.includes(phase) || headerRow[0] !== "") {
    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: `${title}!A1:R1`,
      valueInputOption: "USER_ENTERED",
      requestBody: { values: [["", ...PHASES]] },
    });
  }
  if (!header.data.values?.[1]?.[0] || !header.data.values?.[2]?.[0]) {
    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: `${title}!A2:A3`,
      valueInputOption: "USER_ENTERED",
      requestBody: { values: [["POR"], ["CWV"]] },
    });
  }

  const col = (PHASES as readonly string[]).indexOf(phase);
  if (col === -1) throw new Error(`未知阶段: ${phase}`);
  const row = dimension === "POR" ? 2 : 3;
  const cell = `${title}!${colToLetters(col + 1)}${row}`;
  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range: cell,
    valueInputOption: "USER_ENTERED",
    requestBody: { values: [[value]] },
  });
}

/* ============================ 项目对照表 ============================ */

export interface ProjectMeta {
  /** C 列 Design Team(可能为空 → uncategorized) */
  designTeam: string;
  /** D 列 Product Family(可能为空 → uncategorized) */
  productFamily: string;
}

function requireReferenceId(): string {
  const id = process.env.REFERENCE_SPREADSHEET_ID;
  if (!id) throw new Error("REFERENCE_SPREADSHEET_ID 未配置");
  return id;
}

/** 读取项目对照表:以 B 列(Project)为 key,返回 C 列(Design Team)+D 列(Product Family) */
export async function readProjectReference(
  spreadsheetId: string = requireReferenceId(),
  sheetTitle = "Roadmap",
): Promise<Record<string, ProjectMeta>> {
  const sheets = getSheets();
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `${sheetTitle}!B1:D1000`,
    valueRenderOption: "UNFORMATTED_VALUE",
  });
  const rows = res.data.values ?? [];
  const map: Record<string, ProjectMeta> = {};
  for (const r of rows.slice(1)) {
    const name = String(r[0] ?? "").trim(); // B 列 Project
    if (!name) continue;
    map[name] = {
      designTeam: String(r[1] ?? "").trim(), // C 列
      productFamily: String(r[2] ?? "").trim(), // D 列
    };
  }
  return map;
}

/* ============================ 工具 ============================ */

function colToLetters(n: number): string {
  let s = "";
  while (n > 0) {
    n--;
    s = String.fromCharCode(65 + (n % 26)) + s;
    n = Math.floor(n / 26);
  }
  return s;
}

import { ONEPAGE_FIELDS } from "@/lib/constants";

/** Onepage 表:项目详情字段(表头 = 字段名,每行一个项目,A 列为 Project 名) */
const ONEPAGE_HEADER = ["Project", ...ONEPAGE_FIELDS];

interface OnepageData {
  header: string[];
  rows: Record<string, string>[];
  /** 表头所在行(0-based);-1 表示表头不存在 */
  headerRow: number;
}

/** 读 Onepage 全表;自动查找含 "Project" 的表头行(不一定在第 1 行) */
async function readOnepage(): Promise<OnepageData> {
  const sheets = getSheets();
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: requireRoadmapId(),
    range: "Onepage!A1:Z1000",
  });
  const values = res.data.values ?? [];
  // 在前 5 行内找表头行
  let headerRow = -1;
  for (let i = 0; i < Math.min(values.length, 5); i++) {
    if ((values[i] ?? []).includes("Project")) {
      headerRow = i;
      break;
    }
  }
  if (headerRow === -1) {
    // 表头不存在(空表或首行空):返回空结构,由写入方负责创建表头
    return { header: [], rows: [], headerRow: -1 };
  }
  const header = values[headerRow];
  const rows = values.slice(headerRow + 1).map((r) => {
    const obj: Record<string, string> = {};
    header.forEach((h, i) => {
      obj[h] = r[i]?.trim() ?? "";
    });
    return obj;
  });
  return { header, rows, headerRow };
}

/** 读 Onepage 表的筛选选项(Design Team=B 列,Product Family=C 列,去重) */
export async function readOnepageFilterOptions(): Promise<{
  designs: string[];
  families: string[];
  hasUncategorized: boolean;
}> {
  const { rows } = await readOnepage();
  const designs = new Set<string>();
  const families = new Set<string>();
  let hasUncategorized = false;
  for (const r of rows) {
    const d = r["Design Team"]?.trim();
    const f = r["Product Family"]?.trim();
    if (d) designs.add(d);
    else hasUncategorized = true;
    if (f) families.add(f);
    else hasUncategorized = true;
  }
  // 选项以常量全量集为准:families 合并新分类(即使表里暂无数据),
  // designs 只保留仍在选项中的值(已删除的如 IoT 不再出现在筛选器)
  for (const f of PRODUCT_FAMILY_OPTIONS) families.add(f);
  for (const d of [...designs]) {
    if (!DESIGN_TEAM_OPTIONS.includes(d)) designs.delete(d);
  }
  return {
    designs: [...designs].sort(),
    families: [...families].sort(),
    hasUncategorized,
  };
}

/** 读 Onepage 表的项目元数据映射(project → Design Team / Product Family) */
export async function readOnepageProjectMeta(): Promise<
  Record<string, { designTeam: string; productFamily: string }>
> {
  const { rows } = await readOnepage();
  const meta: Record<string, { designTeam: string; productFamily: string }> = {};
  for (const r of rows) {
    const p = r["Project"]?.trim();
    if (!p) continue;
    meta[p] = {
      designTeam: r["Design Team"]?.trim() ?? "",
      productFamily: r["Product Family"]?.trim() ?? "",
    };
  }
  return meta;
}

/** 读单个项目详情(Onepage 表);无数据返回空对象 */
export async function readProjectDetails(
  project: string,
): Promise<Record<string, string>> {
  const { rows } = await readOnepage();
  const p = project.trim();
  return rows.find((r) => r["Project"] === p) ?? {};
}

/** 写入/更新项目详情(Onepage 表);已存在则更新该行,否则追加新行 */
export async function writeProjectDetails(
  project: string,
  fields: Record<string, string>,
): Promise<void> {
  const sheets = getSheets();
  const { rows, headerRow } = await readOnepage();
  const rowIdx = rows.findIndex((r) => r["Project"] === project.trim());
  const values = ONEPAGE_HEADER.map((h) =>
    h === "Project" ? project : fields[h] ?? "",
  );
  if (rowIdx >= 0) {
    // 更新已有数据行
    await sheets.spreadsheets.values.update({
      spreadsheetId: requireRoadmapId(),
      range: `Onepage!A${headerRow + rowIdx + 2}`,
      valueInputOption: "USER_ENTERED",
      requestBody: { values: [values] },
    });
  } else if (headerRow === -1) {
    // 表头不存在:先写入表头到第 1 行,再追加数据到第 2 行
    await sheets.spreadsheets.values.update({
      spreadsheetId: requireRoadmapId(),
      range: "Onepage!A1",
      valueInputOption: "USER_ENTERED",
      requestBody: { values: [ONEPAGE_HEADER] },
    });
    await sheets.spreadsheets.values.append({
      spreadsheetId: requireRoadmapId(),
      range: "Onepage!A2:Z",
      valueInputOption: "USER_ENTERED",
      requestBody: { values: [values] },
    });
  } else {
    // 追加数据行
    await sheets.spreadsheets.values.append({
      spreadsheetId: requireRoadmapId(),
      range: "Onepage!A2:Z",
      valueInputOption: "USER_ENTERED",
      requestBody: { values: [values] },
    });
  }
}
