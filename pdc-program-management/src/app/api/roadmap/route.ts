import { NextResponse } from "next/server";
import { readRoadmap, setRoadmapCell } from "@/lib/sheets";
import { requireEditor } from "@/lib/auth-guard";

export const dynamic = "force-dynamic";

/** GET /api/roadmap — 读取 Roadmap 全表 */
export async function GET() {
  try {
    const data = await readRoadmap();
    return NextResponse.json(data);
  } catch (err) {
    console.error("[api/roadmap] GET", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "读取失败" },
      { status: 502 },
    );
  }
}

/** POST /api/roadmap — 写入/更新单元格;value 为空字符串即清除该格 */
export async function POST(req: Request) {
  const guard = await requireEditor();
  if (!guard.ok) return guard.response;

  let body: { price?: string; month?: string; value?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "请求体无效" }, { status: 400 });
  }
  const { price, month, value } = body;
  if (!price?.trim() || !month?.trim()) {
    return NextResponse.json(
      { error: "缺少 price 或 month" },
      { status: 400 },
    );
  }

  try {
    await setRoadmapCell(price.trim(), month.trim(), (value ?? "").trim());
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[api/roadmap] POST", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "写入失败" },
      { status: 502 },
    );
  }
}

/** DELETE /api/roadmap?price=&month= — 删除单元格数据(清空 Sheets 对应格) */
export async function DELETE(req: Request) {
  const guard = await requireEditor();
  if (!guard.ok) return guard.response;

  const url = new URL(req.url);
  const price = url.searchParams.get("price")?.trim();
  const month = url.searchParams.get("month")?.trim();
  if (!price || !month) {
    return NextResponse.json(
      { error: "缺少 price 或 month" },
      { status: 400 },
    );
  }

  try {
    await setRoadmapCell(price, month, "");
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[api/roadmap] DELETE", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "删除失败" },
      { status: 502 },
    );
  }
}
