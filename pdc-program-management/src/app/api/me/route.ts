import { NextResponse } from "next/server";
import { getEditSession } from "@/lib/auth-guard";

export const dynamic = "force-dynamic";

/** GET /api/me — 当前登录状态与编辑权限(UI 控制用;真正校验在写接口) */
export async function GET() {
  const s = await getEditSession();
  return NextResponse.json({
    email: s?.email ?? null,
    canEdit: s?.canEdit ?? false,
  });
}
