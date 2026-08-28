import { NextResponse } from "next/server";
import { grantAccessDirectly, listAccessRequests, reviewAccessRequest, updateAccessRequestScope } from "@/lib/access-approval";
import { requireAdministrator } from "@/lib/auth-guard";
import { isAccessPageId, type AccessPermission } from "@/lib/access-pages";

export const dynamic = "force-dynamic";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ALLOWED_EMAIL_DOMAINS = new Set(["motorola.com", "lenovo.com"]);

export async function GET() {
  const guard = await requireAdministrator();
  if (!guard.ok) return guard.response;
  try {
    const requests = await listAccessRequests();
    return NextResponse.json({ requests: requests.slice().reverse(), role: guard.session.role });
  } catch (error) {
    console.error("[api/admin/access-requests] GET", error);
    return NextResponse.json({
      requests: [],
      role: guard.session.role,
      warning: "无法读取审批数据",
    });
  }
}

export async function POST(request: Request) {
  const guard = await requireAdministrator();
  if (!guard.ok) return guard.response;
  let body: { email?: string; page?: string; permission?: string };
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "请求体无效" }, { status: 400 });
  }
  const email = body.email?.trim().toLowerCase() ?? "";
  const domain = email.split("@").pop() ?? "";
  if (!EMAIL_RE.test(email) || !ALLOWED_EMAIL_DOMAINS.has(domain)) {
    return NextResponse.json({ error: "请输入 @motorola.com 或 @lenovo.com 组织邮箱" }, { status: 400 });
  }
  if (!isAccessPageId(body.page ?? "") || (body.permission !== "view" && body.permission !== "edit")) {
    return NextResponse.json({ error: "页面或权限无效" }, { status: 400 });
  }
  try {
    await grantAccessDirectly({
      email,
      page: body.page!,
      permission: body.permission as AccessPermission,
      reviewer: guard.session.email,
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[api/admin/access-requests] POST", error);
    return NextResponse.json({ error: "直接授权保存失败" }, { status: 502 });
  }
}

export async function PATCH(request: Request) {
  const guard = await requireAdministrator();
  if (!guard.ok) return guard.response;
  let body: { row?: number; action?: string; page?: string; permission?: string };
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "请求体无效" }, { status: 400 });
  }
  if (!Number.isInteger(body.row) || (body.row ?? 0) < 2 || !["approve", "deny", "update"].includes(body.action ?? "")) {
    return NextResponse.json({ error: "审批参数无效" }, { status: 400 });
  }
  if (body.action === "update" && (
    !isAccessPageId(body.page ?? "") ||
    (body.permission !== "view" && body.permission !== "edit")
  )) {
    return NextResponse.json({ error: "页面或权限无效" }, { status: 400 });
  }
  try {
    const target = (await listAccessRequests()).find((item) => item.row === body.row);
    if (!target) return NextResponse.json({ error: "申请不存在" }, { status: 404 });
    if (target.role === "admin" && guard.session.role !== "super_admin") {
      return NextResponse.json({ error: "只有超级管理员可以审批管理员角色" }, { status: 403 });
    }
    if (body.action === "update") {
      await updateAccessRequestScope(
        body.row!,
        body.page!,
        body.permission as AccessPermission,
        guard.session.email,
      );
    } else {
      await reviewAccessRequest(body.row!, body.action === "approve" ? "Approved" : "Denied", guard.session.email);
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[api/admin/access-requests] PATCH", error);
    return NextResponse.json({ error: "审批保存失败" }, { status: 502 });
  }
}
