import { NextResponse } from "next/server";
import { ApprovalConflict, canReviewAccessRequest, approveSelected, deletePendingRequest, listAccessRequests, reviewAccessRequest, updateAccessRequestScope, withApprovalWrite } from "@/lib/access-approval";
import { approvalKey } from "@/lib/approval-packages";
import { requireAdministrator } from "@/lib/auth-guard";
import { isAccessPageId, availablePermissions, type AccessPermission } from "@/lib/access-pages";

export const dynamic = "force-dynamic";

export async function GET() {
  const guard = await requireAdministrator();
  if (!guard.ok) return guard.response;
  try {
    const requests = await listAccessRequests();
    return NextResponse.json({ requests: requests.filter(row => canReviewAccessRequest(row, guard.session.email)).reverse(), role: guard.session.role });
  } catch (error) {
    console.error("[api/admin/access-requests] GET", error);
    return NextResponse.json({
      requests: [],
      role: guard.session.role,
      warning: "无法读取审批数据",
    });
  }
}

export async function PATCH(request: Request) {
  const guard = await requireAdministrator();
  if (!guard.ok) return guard.response;
  let body: { row?: number; action?: string; page?: string; permission?: string; key?: string; keys?: string[] };
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "请求体无效" }, { status: 400 });
  }
  if (body?.action === "approveSelected") {
    const keys = body.keys;
    if (!Array.isArray(keys) || !keys.length || keys.length > 5000 || !keys.every(k => typeof k === "string") || new Set(keys).size !== keys.length)
      return NextResponse.json({ error: "Invalid selection (select up to 5,000 requests)." }, { status: 400 });
    try {
      await withApprovalWrite(() => approveSelected(keys, guard.session.email));
      return NextResponse.json({ ok: true, count: keys.length });
    } catch (error) {
      if (error instanceof ApprovalConflict) return NextResponse.json({ error: error.message }, { status: 409 });
      return NextResponse.json({ error: "Unable to save approvals. Refresh before retrying." }, { status: 502 });
    }
  }
  if (!Number.isInteger(body?.row) || (body.row ?? 0) < 2 || !["approve", "deny", "update", "delete"].includes(body.action ?? "")) {
    return NextResponse.json({ error: "审批参数无效" }, { status: 400 });
  }
  if (body.action === "update" && (
    !isAccessPageId(body.page ?? "") ||
    (body.permission !== "view" && body.permission !== "edit") ||
    (!availablePermissions(body.page ?? "").includes(body.permission as AccessPermission))
  )) {
    return NextResponse.json({ error: "页面或权限无效" }, { status: 400 });
  }
  return withApprovalWrite(async () => {
    const target = (await listAccessRequests(true)).find((item) => item.row === body.row);
    if (!target || approvalKey(target) !== body.key || (body.action !== "update" && target.status !== "Pending")) {
      throw new ApprovalConflict("This request has changed. Refresh and review it again.");
    }
    if (body.action === "approve" && target.page === "function-tpm" && target.permission !== "edit") return NextResponse.json({error:"Please select Edit before approving TPM Workspace access."},{status:400});
    if (!canReviewAccessRequest(target, guard.session.email)) {
      return NextResponse.json({ error: "只有系统所有者可以修改此授权" }, { status: 403 });
    }
    if (body.action === "delete") {
      await deletePendingRequest(target);
    } else if (body.action === "update") {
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
  }).catch((error) => {
    if (error instanceof ApprovalConflict) return NextResponse.json({ error: error.message }, { status: 409 });
    return NextResponse.json({ error: "Unable to confirm the change. Refresh before retrying." }, { status: 502 });
  });
}
