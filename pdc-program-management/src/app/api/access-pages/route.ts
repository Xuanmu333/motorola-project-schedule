import { NextResponse } from "next/server";
import { listAccessPageSettings } from "@/lib/access-page-settings";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const settings = await listAccessPageSettings();
    return NextResponse.json({ pages: settings.filter((page) => page.visible) });
  } catch (error) {
    console.error("[api/access-pages] GET", error);
    return NextResponse.json({ error: "无法读取可申请权限清单" }, { status: 502 });
  }
}
