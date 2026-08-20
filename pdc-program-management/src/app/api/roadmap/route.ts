import { NextResponse } from "next/server";
import {
  addRoadmapPrice,
  addRoadmapYear,
  readOnepageFilterOptions,
  readOnepageProjectMeta,
  readProjectReference,
  readRoadmap,
  setRoadmapCell,
} from "@/lib/sheets";
import { requireEditor, requireViewer } from "@/lib/auth-guard";

export const dynamic = "force-dynamic";

/** GET /api/roadmap — 读取 Roadmap 全表 + 对照元数据 + Onepage 筛选选项与项目元数据 */
export async function GET() {
  const guard = await requireViewer("roadmap");
  if (!guard.ok) return guard.response;
  try {
    const [data, projects, filterOptions, onepageProjects] = await Promise.all([
      readRoadmap(),
      readProjectReference().catch(() => ({})), // 对照表不可用时不影响主数据
      // 筛选选项:Onepage 表 B/C 列;读取失败时省略,由客户端回退对照表
      readOnepageFilterOptions().catch(() => undefined),
      // 项目元数据(Design Team/Product Family):Onepage 表优先,客户端用于筛选匹配
      readOnepageProjectMeta().catch(() => ({})),
    ]);
    return NextResponse.json(
      {
        ...data,
        projects,
        onepageProjects,
        ...(filterOptions ? { filterOptions } : {}),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    console.error("[api/roadmap] GET", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "读取失败" },
      { status: 502 },
    );
  }
}

/** POST /api/roadmap — 写入/更新单元格;value 为空字符串即清除该格
 *  支持 action:
 *  - 默认: { price, month, value } 写单元格
 *  - { action: "addPrice", price } 新增 Price 行(降序插入)
 *  - { action: "addYear", year } 新增年份(自动生成 12 个月份列)
 */
export async function POST(req: Request) {
  const guard = await requireEditor("roadmap");
  if (!guard.ok) return guard.response;

  let body: {
    action?: string;
    price?: string;
    month?: string;
    value?: string;
    year?: string;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "请求体无效" }, { status: 400 });
  }

  // 新增 Price 行
  if (body.action === "addPrice") {
    const price = body.price?.trim();
    if (!price) {
      return NextResponse.json({ error: "缺少 price" }, { status: 400 });
    }
    try {
      await addRoadmapPrice(price);
      return NextResponse.json({ ok: true });
    } catch (err) {
      console.error("[api/roadmap] POST addPrice", err);
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "添加失败" },
        { status: 502 },
      );
    }
  }

  // 新增年份(自动生成 12 个月份列)
  if (body.action === "addYear") {
    const year = body.year?.trim();
    if (!year) {
      return NextResponse.json({ error: "缺少 year" }, { status: 400 });
    }
    try {
      await addRoadmapYear(year);
      return NextResponse.json({ ok: true });
    } catch (err) {
      console.error("[api/roadmap] POST addYear", err);
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "添加失败" },
        { status: 502 },
      );
    }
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
  const guard = await requireEditor("roadmap");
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
