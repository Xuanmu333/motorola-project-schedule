import { google, type sheets_v4 } from "googleapis";
import { ACCESS_PAGES } from "@/lib/access-pages";

const SETTINGS_SHEET = "Access Page Settings";
const SETTINGS_RANGE = `'${SETTINGS_SHEET}'!A:C`;
const CACHE_TTL_MS = 30_000;

export interface AccessPageSetting {
  id: string;
  label: string;
  visible: boolean;
}

let sheetClient: sheets_v4.Sheets | null = null;
let settingsCache: { at: number; settings: AccessPageSetting[] } | null = null;

function getSheets(): sheets_v4.Sheets {
  if (!sheetClient) {
    const auth = new google.auth.GoogleAuth({
      scopes: ["https://www.googleapis.com/auth/spreadsheets"],
    });
    sheetClient = google.sheets({ version: "v4", auth });
  }
  return sheetClient;
}

function requireSpreadsheetId(): string {
  const id = process.env.ACCESS_REQUESTS_SPREADSHEET_ID;
  if (!id) throw new Error("ACCESS_REQUESTS_SPREADSHEET_ID 未配置");
  return id;
}

function parseVisible(value: unknown): boolean {
  return !["false", "no", "0", "hidden"].includes(String(value ?? "true").trim().toLowerCase());
}

async function ensureSettingsSheet(): Promise<void> {
  const spreadsheetId = requireSpreadsheetId();
  const sheets = getSheets();
  const metadata = await sheets.spreadsheets.get({
    spreadsheetId,
    fields: "sheets.properties.title",
  });
  const exists = metadata.data.sheets?.some((sheet) => sheet.properties?.title === SETTINGS_SHEET);
  if (!exists) {
    await sheets.spreadsheets.batchUpdate({
      spreadsheetId,
      requestBody: { requests: [{ addSheet: { properties: { title: SETTINGS_SHEET } } }] },
    });
  }

  const response = await sheets.spreadsheets.values.get({ spreadsheetId, range: SETTINGS_RANGE });
  const rows = response.data.values ?? [];
  const header = rows[0] ?? [];
  if (header[0] !== "Page ID" || header[1] !== "Page Label" || header[2] !== "Visible") {
    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: `'${SETTINGS_SHEET}'!A1:C1`,
      valueInputOption: "RAW",
      requestBody: { values: [["Page ID", "Page Label", "Visible"]] },
    });
  }

  const existingIds = new Set(rows.slice(1).map((row) => String(row[0] ?? "").trim()).filter(Boolean));
  const missing = ACCESS_PAGES.filter((page) => !existingIds.has(page.id));
  if (missing.length > 0) {
    await sheets.spreadsheets.values.append({
      spreadsheetId,
      range: SETTINGS_RANGE,
      valueInputOption: "RAW",
      insertDataOption: "INSERT_ROWS",
      requestBody: { values: missing.map((page) => [page.id, page.label, true]) },
    });
  }
}

export async function listAccessPageSettings(): Promise<AccessPageSetting[]> {
  if (settingsCache && Date.now() - settingsCache.at < CACHE_TTL_MS) return settingsCache.settings;
  await ensureSettingsSheet();
  const response = await getSheets().spreadsheets.values.get({
    spreadsheetId: requireSpreadsheetId(),
    range: SETTINGS_RANGE,
  });
  const visibility = new Map(
    (response.data.values ?? []).slice(1).map((row) => [String(row[0] ?? "").trim(), parseVisible(row[2])]),
  );
  const settings = ACCESS_PAGES.map((page) => ({
    id: page.id,
    label: page.label,
    visible: visibility.get(page.id) ?? true,
  }));
  settingsCache = { at: Date.now(), settings };
  return settings;
}

export async function updateAccessPageVisibility(pageId: string, visible: boolean): Promise<void> {
  await ensureSettingsSheet();
  const spreadsheetId = requireSpreadsheetId();
  const sheets = getSheets();
  const response = await sheets.spreadsheets.values.get({ spreadsheetId, range: SETTINGS_RANGE });
  const rows = response.data.values ?? [];
  const rowIndex = rows.findIndex((row, index) => index > 0 && String(row[0] ?? "").trim() === pageId);
  const page = ACCESS_PAGES.find((item) => item.id === pageId);
  if (!page) throw new Error("页面不存在");

  if (rowIndex >= 1) {
    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: `'${SETTINGS_SHEET}'!B${rowIndex + 1}:C${rowIndex + 1}`,
      valueInputOption: "RAW",
      requestBody: { values: [[page.label, visible]] },
    });
  } else {
    await sheets.spreadsheets.values.append({
      spreadsheetId,
      range: SETTINGS_RANGE,
      valueInputOption: "RAW",
      insertDataOption: "INSERT_ROWS",
      requestBody: { values: [[page.id, page.label, visible]] },
    });
  }
  settingsCache = null;
}
