import { NextResponse } from "next/server";
import { appendAccessRequests } from "@/lib/access-approval";
import { isAccessPageId, type AccessPermission } from "@/lib/access-pages";

export const dynamic = "force-dynamic";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ALLOWED_EMAIL_DOMAINS = new Set(["motorola.com", "lenovo.com"]);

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

  let body: {
    name?: string; email?: string; department?: string; reason?: string;
    page?: string; permission?: string;
    requests?: Array<{ page?: string; permission?: string }>;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "请求体无效" }, { status: 400 });
  }

  const name = body.name?.trim() ?? "";
  const email = body.email?.trim().toLowerCase() ?? "";
  const department = body.department?.trim() ?? "";
  const reason = body.reason?.trim() ?? "";
  const requestedScopes = Array.isArray(body.requests)
    ? body.requests
    : [{ page: body.page, permission: body.permission }];

  if (!name || name.length > 100) {
    return NextResponse.json({ error: "请填写姓名(≤100 字符)" }, { status: 400 });
  }
  if (!EMAIL_RE.test(email) || email.length > 150) {
    return NextResponse.json({ error: "邮箱格式不正确" }, { status: 400 });
  }
  const emailDomain = email.split("@").pop() ?? "";
  if (!ALLOWED_EMAIL_DOMAINS.has(emailDomain)) {
    return NextResponse.json({ error: "仅支持 @motorola.com 或 @lenovo.com 邮箱申请" }, { status: 400 });
  }
  if (!reason || reason.length > 500) {
    return NextResponse.json({ error: "请填写申请原因(≤500 字符)" }, { status: 400 });
  }
  if (department.length > 100) {
    return NextResponse.json({ error: "部门信息过长" }, { status: 400 });
  }
  if (requestedScopes.length < 1 || requestedScopes.length > 20) {
    return NextResponse.json({ error: "请选择 1–20 个页面" }, { status: 400 });
  }
  const normalizedScopes = requestedScopes.map((scope) => ({
    page: scope.page?.trim() ?? "",
    permission: scope.permission?.trim().toLowerCase() as AccessPermission,
  }));
  if (normalizedScopes.some((scope) => !isAccessPageId(scope.page) || scope.page === "*")) {
    return NextResponse.json({ error: "页面选择无效" }, { status: 400 });
  }
  if (normalizedScopes.some((scope) => scope.permission !== "view" && scope.permission !== "edit")) {
    return NextResponse.json({ error: "请选择访问或编辑权限" }, { status: 400 });
  }
  if (new Set(normalizedScopes.map((scope) => scope.page)).size !== normalizedScopes.length) {
    return NextResponse.json({ error: "同一页面不能重复申请" }, { status: 400 });
  }

  try {
    await appendAccessRequests(normalizedScopes.map((scope) => ({ name, email, department, reason, ...scope })));
    return NextResponse.json({ ok: true, count: normalizedScopes.length });
  } catch (err) {
    console.error("[api/access-requests] POST", err);
    // 不向客户端泄漏底层错误(可能含表 ID/范围等内部信息)
    return NextResponse.json({ error: "提交失败,请稍后重试" }, { status: 502 });
  }
}
