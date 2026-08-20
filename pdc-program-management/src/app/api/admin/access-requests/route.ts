import { NextResponse } from "next/server";
import { listAccessRequests, reviewAccessRequest } from "@/lib/access-approval";
import { requireAdministrator } from "@/lib/auth-guard";

export const dynamic = "force-dynamic";

export async function GET() {
  const guard = await requireAdministrator();
  if (!guard.ok) return guard.response;
  try {
    const requests = await listAccessRequests();
    return NextResponse.json({ requests: requests.slice().reverse(), role: guard.session.role });
  } catch (error) {
    console.error("[api/admin/access-requests] GET", error);
    return NextResponse.json({ error: "无法读取审批数据" }, { status: 502 });
  }
}

export async function PATCH(request: Request) {
  const guard = await requireAdministrator();
  if (!guard.ok) return guard.response;
  let body: { row?: number; action?: string };
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "请求体无效" }, { status: 400 });
  }
  if (!Number.isInteger(body.row) || (body.row ?? 0) < 2 || !["approve", "deny"].includes(body.action ?? "")) {
    return NextResponse.json({ error: "审批参数无效" }, { status: 400 });
  }
  try {
    const target = (await listAccessRequests()).find((item) => item.row === body.row);
    if (!target) return NextResponse.json({ error: "申请不存在" }, { status: 404 });
    if (target.role === "admin" && guard.session.role !== "super_admin") {
      return NextResponse.json({ error: "只有超级管理员可以审批管理员角色" }, { status: 403 });
    }
    await reviewAccessRequest(body.row!, body.action === "approve" ? "Approved" : "Denied", guard.session.email);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[api/admin/access-requests] PATCH", error);
    return NextResponse.json({ error: "审批保存失败" }, { status: 502 });
  }
}
