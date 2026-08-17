import { NextResponse } from "next/server";
import { google, type sheets_v4 } from "googleapis";

export const dynamic = "force-dynamic";

/** 申请写入权限(读写,凭据为 ADC) */
const SCOPES = ["https://www.googleapis.com/auth/spreadsheets"];

let client: sheets_v4.Sheets | null = null;

function getSheets(): sheets_v4.Sheets {
  if (!client) {
    const auth = new google.auth.GoogleAuth({ scopes: SCOPES });
    client = google.sheets({ version: "v4", auth });
  }
  return client;
}

function requireRequestsId(): string {
  const id = process.env.ACCESS_REQUESTS_SPREADSHEET_ID;
  if (!id) throw new Error("ACCESS_REQUESTS_SPREADSHEET_ID 未配置");
  return id;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** 简单速率限制:每 IP 每分钟最多 10 次(内存 Map,防脚本刷表) */
const RATE_LIMIT = { windowMs: 60_000, max: 10 };
const hits = new Map<string, { count: number; resetAt: number }>();

function rateLimited(ip: string): boolean {
  const now = Date.now();
  const rec = hits.get(ip);
  if (!rec || now >= rec.resetAt) {
    hits.set(ip, { count: 1, resetAt: now + RATE_LIMIT.windowMs });
    return false;
  }
  rec.count += 1;
  return rec.count > RATE_LIMIT.max;
}

/** 从请求获取客户端 IP(Cloud Run 提供 X-Forwarded-For) */
function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return "unknown";
}

/**
 * POST /api/access-requests — 提交访问申请,写入 Google Sheets
 * body: { name, email, department?, reason }
 */
export async function POST(req: Request) {
  const ip = clientIp(req);
  if (rateLimited(ip)) {
    return NextResponse.json({ error: "提交过于频繁,请稍后再试" }, { status: 429 });
  }

  let body: { name?: string; email?: string; department?: string; reason?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "请求体无效" }, { status: 400 });
  }

  const name = body.name?.trim() ?? "";
  const email = body.email?.trim().toLowerCase() ?? "";
  const department = body.department?.trim() ?? "";
  const reason = body.reason?.trim() ?? "";

  if (!name || name.length > 100) {
    return NextResponse.json({ error: "请填写姓名(≤100 字符)" }, { status: 400 });
  }
  if (!EMAIL_RE.test(email) || email.length > 150) {
    return NextResponse.json({ error: "邮箱格式不正确" }, { status: 400 });
  }
  if (!reason || reason.length > 500) {
    return NextResponse.json({ error: "请填写申请原因(≤500 字符)" }, { status: 400 });
  }
  if (department.length > 100) {
    return NextResponse.json({ error: "部门信息过长" }, { status: 400 });
  }

  const row = [
    new Date().toISOString(), // Timestamp
    name,
    email,
    department,
    reason,
    "Pending", // Status: Pending / Approved / Denied
  ];

  try {
    const sheets = getSheets();
    const id = requireRequestsId();
    // RAW 模式写入,避免以 = + - @ 开头的内容被当作公式执行(公式注入防护)
    await sheets.spreadsheets.values.append({
      spreadsheetId: id,
      range: "Requests!A1:F1",
      valueInputOption: "RAW",
      insertDataOption: "INSERT_ROWS",
      requestBody: { values: [row] },
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[api/access-requests] POST", err);
    // 不向客户端泄漏底层错误(可能含表 ID/范围等内部信息)
    return NextResponse.json({ error: "提交失败,请稍后重试" }, { status: 502 });
  }
}
