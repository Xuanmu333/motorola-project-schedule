import { google, type sheets_v4 } from "googleapis";
import { ACCESS_PAGES, type AccessPermission } from "@/lib/access-pages";

const CACHE_TTL_MS = 30_000;
const REQUESTS_SHEET = "Requests";
export const REQUEST_HEADERS = [
  "Timestamp", "Full Name", "Email", "Department", "Reason", "Status",
  "Page", "Permission", "Role", "Reviewer", "Reviewed At", "Request ID",
] as const;

export type AccessRole = "super_admin" | "admin" | "user";
export type RequestStatus = "Pending" | "Approved" | "Denied";

export interface AccessRequestRecord {
  row: number;
  timestamp: string;
  name: string;
  email: string;
  department: string;
  reason: string;
  status: RequestStatus;
  page: string;
  permission: AccessPermission;
  role: AccessRole;
  reviewer: string;
  reviewedAt: string;
  requestId: string;
}

export interface AccessProfile {
  email: string;
  role: AccessRole;
  canSignIn: boolean;
  permissions: Record<string, AccessPermission>;
}

/**
 * 项目 Owner 必须始终可编辑。
 * 这份代码级白名单不依赖本地 .env、审批表或 Google Sheets 网络状态，
 * 避免 Owner 在重启、换机器或 Sheets 短暂不可用时被错误降级为只读。
 */
const CODE_OWNER_EMAILS = ["yuanyl10@motorola.com"];

let accessCache: { at: number; rows: AccessRequestRecord[] } | null = null;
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

function envEmails(name: string): string[] {
  return (process.env[name] ?? "").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
}

function ownerEmails(): Set<string> {
  return new Set([...CODE_OWNER_EMAILS, ...envEmails("SUPER_ADMIN_EMAILS")]);
}

function parseStatus(value: unknown): RequestStatus {
  const normalized = String(value ?? "").trim().toLowerCase();
  if (normalized === "approved") return "Approved";
  if (normalized === "denied" || normalized === "rejected") return "Denied";
  return "Pending";
}

function parseRows(values: unknown[][]): AccessRequestRecord[] {
  return values.slice(1).map((row, index) => ({
    row: index + 2,
    timestamp: String(row[0] ?? ""),
    name: String(row[1] ?? ""),
    email: String(row[2] ?? "").trim().toLowerCase(),
    department: String(row[3] ?? ""),
    reason: String(row[4] ?? ""),
    status: parseStatus(row[5]),
    // Old six-column Approved rows remain global editors for backwards compatibility.
    page: String(row[6] ?? "*").trim() || "*",
    permission: (String(row[7] ?? "edit").trim().toLowerCase() === "view" ? "view" : "edit") as AccessPermission,
    role: (String(row[8] ?? "user").trim().toLowerCase() === "admin" ? "admin" : "user") as AccessRole,
    reviewer: String(row[9] ?? ""),
    reviewedAt: String(row[10] ?? ""),
    requestId: String(row[11] ?? ""),
  })).filter((row) => row.email);
}

async function ensureHeaders(): Promise<void> {
  const id = requireSpreadsheetId();
  const response = await getSheets().spreadsheets.values.get({
    spreadsheetId: id,
    range: `${REQUESTS_SHEET}!A1:L1`,
  });
  const existing = response.data.values?.[0] ?? [];
  if (REQUEST_HEADERS.every((header, index) => existing[index] === header)) return;
  await getSheets().spreadsheets.values.update({
    spreadsheetId: id,
    range: `${REQUESTS_SHEET}!A1:L1`,
    valueInputOption: "RAW",
    requestBody: { values: [[...REQUEST_HEADERS]] },
  });
}

function requireSpreadsheetId(): string {
  const id = process.env.ACCESS_REQUESTS_SPREADSHEET_ID;
  if (!id) throw new Error("ACCESS_REQUESTS_SPREADSHEET_ID 未配置");
  return id;
}

export function invalidateAccessCache(): void {
  accessCache = null;
}

export async function listAccessRequests(): Promise<AccessRequestRecord[]> {
  if (accessCache && Date.now() - accessCache.at < CACHE_TTL_MS) return accessCache.rows;
  await ensureHeaders();
  const id = requireSpreadsheetId();
  const res = await getSheets().spreadsheets.values.get({
    spreadsheetId: id,
    range: `${REQUESTS_SHEET}!A1:L2000`,
  });
  const rows = parseRows(res.data.values ?? []);
  accessCache = { at: Date.now(), rows };
  return rows;
}

export async function getAccessProfile(email: string): Promise<AccessProfile> {
  const e = email.trim().toLowerCase();
  const permissions: Record<string, AccessPermission> = {};
  if (!e) return { email: e, role: "user", canSignIn: false, permissions };
  if (ownerEmails().has(e)) return { email: e, role: "super_admin", canSignIn: true, permissions: { "*": "edit" } };
  if (envEmails("ADMIN_EMAILS").includes(e)) return { email: e, role: "admin", canSignIn: true, permissions: { "*": "edit" } };
  if (envEmails("EDITOR_EMAILS").includes(e)) return { email: e, role: "user", canSignIn: true, permissions: { "*": "edit" } };

  try {
    const approved = (await listAccessRequests()).filter((row) => row.email === e && row.status === "Approved");
    const role: AccessRole = approved.some((row) => row.role === "admin") ? "admin" : "user";
    for (const row of approved) {
      const current = permissions[row.page];
      if (!current || row.permission === "edit") permissions[row.page] = row.permission;
    }
    if (role === "admin") permissions["*"] = "edit";
    return { email: e, role, canSignIn: approved.length > 0, permissions };
  } catch (err) {
    console.error("[access-approval] 读取审批表失败", err);
    return { email: e, role: "user", canSignIn: false, permissions };
  }
}

export async function isApprovedUser(email: string): Promise<boolean> {
  return (await getAccessProfile(email)).canSignIn;
}

export function permissionFor(profile: AccessProfile, page: string): AccessPermission | null {
  const direct = profile.permissions[page] ?? profile.permissions["*"] ?? null;
  if (direct) return direct;
  if (page === "schedule" && ["schedule-hw", "schedule-sw", "schedule-camera"].some((scope) => profile.permissions[scope])) {
    return "view";
  }
  return null;
}

export async function reviewAccessRequest(
  row: number,
  status: Exclude<RequestStatus, "Pending">,
  reviewer: string,
): Promise<void> {
  if (!Number.isInteger(row) || row < 2) throw new Error("无效的申请行");
  const id = requireSpreadsheetId();
  await getSheets().spreadsheets.values.batchUpdate({
    spreadsheetId: id,
    requestBody: {
      valueInputOption: "RAW",
      data: [
        { range: `${REQUESTS_SHEET}!F${row}`, values: [[status]] },
        { range: `${REQUESTS_SHEET}!J${row}:K${row}`, values: [[reviewer, new Date().toISOString()]] },
      ],
    },
  });
  invalidateAccessCache();
}

export async function updateAccessRequestScope(
  row: number,
  page: string,
  permission: AccessPermission,
  reviewer: string,
): Promise<void> {
  if (!Number.isInteger(row) || row < 2) throw new Error("无效的申请行");
  const id = requireSpreadsheetId();
  await getSheets().spreadsheets.values.batchUpdate({
    spreadsheetId: id,
    requestBody: {
      valueInputOption: "RAW",
      data: [
        { range: `${REQUESTS_SHEET}!G${row}:H${row}`, values: [[page, permission]] },
        { range: `${REQUESTS_SHEET}!J${row}:K${row}`, values: [[reviewer, new Date().toISOString()]] },
      ],
    },
  });
  invalidateAccessCache();
}

export async function setAdministrator(email: string, enabled: boolean, reviewer: string): Promise<void> {
  const normalized = email.trim().toLowerCase();
  if (!normalized) throw new Error("邮箱不能为空");
  if (!enabled) {
    const rows = (await listAccessRequests()).filter((row) => row.email === normalized && row.role === "admin" && row.status === "Approved");
    for (const row of rows) await reviewAccessRequest(row.row, "Denied", reviewer);
    return;
  }
  const now = new Date().toISOString();
  await getSheets().spreadsheets.values.append({
    spreadsheetId: requireSpreadsheetId(),
    range: `${REQUESTS_SHEET}!A:L`,
    valueInputOption: "RAW",
    insertDataOption: "INSERT_ROWS",
    requestBody: { values: [[now, "Administrator", normalized, "", "Administrator role granted", "Approved", "*", "edit", "admin", reviewer, now, crypto.randomUUID()]] },
  });
  invalidateAccessCache();
}

export async function appendAccessRequests(inputs: Array<{
  name: string; email: string; department: string; reason: string;
  page: string; permission: AccessPermission;
}>): Promise<void> {
  if (inputs.length === 0) return;
  await ensureHeaders();
  const timestamp = new Date().toISOString();
  const requestId = crypto.randomUUID();
  await getSheets().spreadsheets.values.append({
    spreadsheetId: requireSpreadsheetId(),
    range: `${REQUESTS_SHEET}!A:L`,
    valueInputOption: "RAW",
    insertDataOption: "INSERT_ROWS",
    requestBody: {
      values: inputs.map((input) => [
        timestamp, input.name, input.email, input.department, input.reason,
        "Pending", input.page, input.permission, "user", "", "", requestId,
      ]),
    },
  });
  invalidateAccessCache();
}

export async function grantAccessDirectly(input: {
  email: string;
  page: string;
  permission: AccessPermission;
  reviewer: string;
}): Promise<void> {
  await ensureHeaders();
  const now = new Date().toISOString();
  const normalizedEmail = input.email.trim().toLowerCase();
  const displayName = normalizedEmail.split("@")[0] || "Organization member";
  await getSheets().spreadsheets.values.append({
    spreadsheetId: requireSpreadsheetId(),
    range: `${REQUESTS_SHEET}!A:L`,
    valueInputOption: "RAW",
    insertDataOption: "INSERT_ROWS",
    requestBody: {
      values: [[
        now,
        displayName,
        normalizedEmail,
        "",
        "Direct access granted by administrator",
        "Approved",
        input.page,
        input.permission,
        "user",
        input.reviewer,
        now,
        crypto.randomUUID(),
      ]],
    },
  });
  invalidateAccessCache();
}

export function accessiblePageIds(profile: AccessProfile): string[] {
  if (profile.permissions["*"]) return ACCESS_PAGES.map((page) => page.id);
  return ACCESS_PAGES.filter((page) => profile.permissions[page.id]).map((page) => page.id);
}
