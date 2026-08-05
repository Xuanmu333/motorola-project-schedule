import { NextResponse } from "next/server";
import { readRoadmap } from "@/lib/sheets";

export const dynamic = "force-dynamic";

/** GET /api/projects — 从 Roadmap 单元格提取全部项目名(去重排序) */
export async function GET() {
  try {
    const { cells } = await readRoadmap();
    const set = new Set<string>();
    for (const byMonth of Object.values(cells)) {
      for (const name of Object.values(byMonth)) {
        if (name) set.add(name);
      }
    }
    return NextResponse.json({ projects: [...set].sort() });
  } catch (err) {
    console.error("[api/projects]", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "读取失败" },
      { status: 502 },
    );
  }
}
