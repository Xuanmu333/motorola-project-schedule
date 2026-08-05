import { google, type sheets_v4 } from "googleapis";
import {
  PHASES,
  sanitizeSheetTitle,
  type Dimension,
} from "@/lib/constants";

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

/** 读取 Roadmap:Row1 = 表头(Year-Month),Col A = Price,单元格 = 项目名 */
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
  });
  const rows = res.data.values ?? [];
  const months = (rows[0] ?? []).slice(1).filter(Boolean);
  const cells: RoadmapData["cells"] = {};

  for (let r = 1; r < rows.length; r++) {
    const price = rows[r][0]?.trim();
    if (!price) continue;
    cells[price] = {};
    for (let c = 1; c < rows[r].length; c++) {
      const month = months[c - 1];
      if (month && rows[r][c]) cells[price][month] = rows[r][c].trim();
    }
  }
  const prices = rows.slice(1).map((r) => r[0]?.trim()).filter(Boolean);
  return { prices, months, cells };
}

/** 在 Roadmap 中定位 price 行号与 month 列号;不存在则自动追加行/列 */
async function locateRoadmapCell(
  spreadsheetId: string,
  sheetTitle: string,
  price: string,
  month: string,
): Promise<{ row: number; col: number }> {
  const sheets = getSheets();
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `${sheetTitle}!A1:ZZ500`,
  });
  const rows = res.data.values ?? [];
  const header = rows[0] ?? [];

  let row = rows.findIndex((r) => r[0]?.trim() === price);
  if (row === -1) {
    // 追加行(末尾)
    const lastRow = rows.length + 1;
    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: `${sheetTitle}!A${lastRow}`,
      valueInputOption: "USER_ENTERED",
      requestBody: { values: [[price]] },
    });
    row = lastRow - 1; // 0-based
  }

  let col = header.findIndex((h) => h.trim() === month);
  if (col === -1) {
    // 追加列(表头行末尾)
    col = header.length;
    const colLetter = colToLetters(col);
    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: `${sheetTitle}!${colLetter}1`,
      valueInputOption: "USER_ENTERED",
      requestBody: { values: [[month]] },
    });
  }
  return { row: row + 1, col: col + 1 }; // 1-based 行号 / 列号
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

/* ============================ Schedule ============================ */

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
