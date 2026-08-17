import { google, type sheets_v4 } from "googleapis";

/** 审批缓存 60s,避免每次登录/权限检查都打 Sheets API */
const CACHE_TTL_MS = 60_000;

let approvedCache: { at: number; emails: Set<string> } | null = null;
let sheetClient: sheets_v4.Sheets | null = null;

function getSheets(): sheets_v4.Sheets {
  if (!sheetClient) {
    const auth = new google.auth.GoogleAuth({
      scopes: ["https://www.googleapis.com/auth/spreadsheets"],
    });
    sheetClient = google.sheets({ version: "v4", auth });
  }
  return sheetClient;
}

/** 读 Access Requests 表中所有 Status=Approved 的邮箱(缓存 60s) */
async function readApprovedEmails(): Promise<Set<string>> {
  if (approvedCache && Date.now() - approvedCache.at < CACHE_TTL_MS) {
    return approvedCache.emails;
  }
  const id = process.env.ACCESS_REQUESTS_SPREADSHEET_ID;
  if (!id) throw new Error("ACCESS_REQUESTS_SPREADSHEET_ID 未配置");
  const res = await getSheets().spreadsheets.values.get({
    spreadsheetId: id,
    range: "Requests!A1:F1000",
  });
  const rows = res.data.values ?? [];
  const emails = new Set<string>();
  for (const r of rows) {
    // 列结构: [Timestamp, name, email, department, reason, Status]
    const status = String(r[5] ?? "").trim().toLowerCase();
    const email = String(r[2] ?? "").trim().toLowerCase();
    if (status === "approved" && email) emails.add(email);
  }
  approvedCache = { at: Date.now(), emails };
  return emails;
}

/**
 * 是否允许登录/编辑:
 * - EDITOR_EMAILS 内邮箱(管理员)→ 直接放行
 * - 其余一律需在 Access Requests 表中 Status=Approved
 * - EDITOR_EMAILS 为空或查表失败 → 拒绝(fail-closed,严格模式不会绕过审批)
 */
export async function isApprovedUser(email: string): Promise<boolean> {
  const e = email.trim().toLowerCase();
  if (!e) return false;

  const admins = (process.env.EDITOR_EMAILS ?? "")
    .split(",")
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean);
  if (admins.includes(e)) return true;

  try {
    const approved = await readApprovedEmails();
    return approved.has(e);
  } catch (err) {
    console.error("[access-approval] 读取审批表失败", err);
    return false;
  }
}
