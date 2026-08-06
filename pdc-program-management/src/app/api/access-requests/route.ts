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

/**
 * POST /api/access-requests — 提交访问申请,写入 Google Sheets
 * body: { name, email, department?, reason }
 */
export async function POST(req: Request) {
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
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "提交失败" },
      { status: 502 },
    );
  }
}
