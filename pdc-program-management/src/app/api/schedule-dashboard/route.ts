import { NextResponse } from "next/server";
import { getEditSession, requireViewer } from "@/lib/auth-guard";
import {
  readOnepageProjectMeta,
  readProjectReference,
  readRoadmap,
  readScheduleDashboardTables,
  setScheduleDashboardCell,
} from "@/lib/sheets";
import {
  PROJECT_PHASES,
  PROJECT_STATUSES,
  SCHEDULE_TABLES,
  type RiskLevel,
  type ScheduleSheetName,
  type ScheduleTablesData,
} from "@/lib/schedule-dashboard";

export const dynamic = "force-dynamic";

type ProjectMetaMap = Record<string, { designTeam: string; productFamily: string; launchYear: string }>;

let dashboardCache: {
  projects: string[];
  roadmapProjects: string[];
  projectMeta: ProjectMetaMap;
  tables: ScheduleTablesData;
} | null = null;

function emptyTables(): ScheduleTablesData {
  return Object.fromEntries(
    Object.keys(SCHEDULE_TABLES).map((name) => [name, {}]),
  ) as ScheduleTablesData;
}

function withTimeout<T>(promise: Promise<T>, milliseconds: number, label: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => {
      setTimeout(() => reject(new Error(`${label} timed out`)), milliseconds);
    }),
  ]);
}

export async function GET() {
  const accessGuard = await requireViewer("schedule");
  if (!accessGuard.ok) return accessGuard.response;
  const [roadmapResult, tablesResult, sessionResult, hwSessionResult, swSessionResult, cameraSessionResult, projectMetaResult] = await Promise.allSettled([
    withTimeout(readRoadmap(), 10_000, "Roadmap"),
    withTimeout(readScheduleDashboardTables(), 10_000, "Schedule sheets"),
    withTimeout(getEditSession("schedule"), 4_000, "Session"),
    withTimeout(getEditSession("schedule-hw"), 4_000, "HW session"),
    withTimeout(getEditSession("schedule-sw"), 4_000, "SW session"),
    withTimeout(getEditSession("schedule-camera"), 4_000, "Camera session"),
    withTimeout(
      Promise.all([
        readProjectReference().catch(() => ({})),
        readOnepageProjectMeta().catch(() => ({})),
      ]).then(([reference, onepage]) => {
        const merged: ProjectMetaMap = Object.fromEntries(
          Object.entries(reference).map(([project, meta]) => [project, { ...meta, launchYear: "" }]),
        );
        for (const [project, meta] of Object.entries(onepage)) {
          if (meta.designTeam || meta.productFamily) {
            merged[project] = { ...meta, launchYear: merged[project]?.launchYear ?? "" };
          }
        }
        return merged;
      }),
      10_000,
      "Project metadata",
    ),
  ]);
  try {
    const tables = tablesResult.status === "fulfilled"
      ? tablesResult.value
      : dashboardCache?.tables ?? emptyTables();
    const session = sessionResult.status === "fulfilled" ? sessionResult.value : null;
    const parentCanEdit = session?.canEdit ?? false;
    const hwSession = hwSessionResult.status === "fulfilled" ? hwSessionResult.value : null;
    const swSession = swSessionResult.status === "fulfilled" ? swSessionResult.value : null;
    const cameraSession = cameraSessionResult.status === "fulfilled" ? cameraSessionResult.value : null;
    const projectMeta = projectMetaResult.status === "fulfilled"
      ? projectMetaResult.value
      : dashboardCache?.projectMeta ?? {};
    const projects = new Set<string>();
    const roadmapProjects = new Set<string>();
    if (roadmapResult.status === "fulfilled") {
      for (const byMonth of Object.values(roadmapResult.value.cells)) {
        for (const [month, project] of Object.entries(byMonth)) {
          if (project.trim()) {
            const projectName = project.trim();
            projects.add(projectName);
            roadmapProjects.add(projectName);
            const launchYear = month.slice(0, 4);
            const currentMeta = projectMeta[projectName] ?? { designTeam: "", productFamily: "", launchYear: "" };
            if (!currentMeta.launchYear || launchYear < currentMeta.launchYear) {
              projectMeta[projectName] = { ...currentMeta, launchYear };
            }
          }
        }
      }
    } else {
      for (const project of dashboardCache?.roadmapProjects ?? []) roadmapProjects.add(project);
    }
    for (const table of Object.values(tables)) {
      for (const project of Object.keys(table)) projects.add(project);
    }
    if (projects.size === 0) {
      for (const project of dashboardCache?.projects ?? []) projects.add(project);
    }
    const projectList = [...projects].sort();
    if (projectList.length > 0 || tablesResult.status === "fulfilled") {
      dashboardCache = {
        projects: projectList,
        roadmapProjects: [...roadmapProjects].sort(),
        projectMeta,
        tables,
      };
    }
    const syncWarning = roadmapResult.status === "rejected" || tablesResult.status === "rejected"
      ? "Google Sheets connection is unstable. Showing the latest available data; edits will retry on save."
      : undefined;
    return NextResponse.json(
      {
        projects: projectList,
        roadmapProjects: [...roadmapProjects].sort(),
        projectMeta,
        tables,
        canEdit: parentCanEdit,
        canEditScopes: {
          hw: parentCanEdit || (hwSession?.canEdit ?? false),
          sw: parentCanEdit || (swSession?.canEdit ?? false),
          camera: parentCanEdit || (cameraSession?.canEdit ?? false),
        },
        email: session?.email ?? null,
        ...(syncWarning ? { syncWarning } : {}),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("[api/schedule-dashboard] GET", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "读取失败" },
      { status: 502 },
    );
  }
}

export async function POST(request: Request) {
  let body: { sheet?: string; project?: string; field?: string; value?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "请求体无效" }, { status: 400 });
  }

  const sheet = body.sheet as ScheduleSheetName;
  const project = body.project?.trim();
  const field = body.field?.trim();
  const value = body.value?.trim() ?? "";
  if (!sheet || !(sheet in SCHEDULE_TABLES) || !project || !field) {
    return NextResponse.json(
      { error: "缺少或无效的 sheet / project / field" },
      { status: 400 },
    );
  }

  const scope = sheet.startsWith("HW ")
    ? "schedule-hw"
    : sheet.startsWith("SW ")
      ? "schedule-sw"
      : "schedule-camera";
  const [parentSession, scopedSession] = await Promise.all([
    getEditSession("schedule"),
    getEditSession(scope),
  ]);
  if (!parentSession) return NextResponse.json({ error: "未登录,请先登录" }, { status: 401 });
  if (!parentSession.canEdit && !scopedSession?.canEdit) {
    return NextResponse.json({ error: `无编辑权限(${parentSession.email})` }, { status: 403 });
  }

  const allowedFields = SCHEDULE_TABLES[sheet] as readonly string[];
  if (!allowedFields.includes(field) || field === "Project") {
    return NextResponse.json({ error: `字段不属于 ${sheet}: ${field}` }, { status: 400 });
  }

  if (field === "Status" && value) {
    const statuses = PROJECT_STATUSES.map((status) => status.key) as readonly string[];
    if (!statuses.includes(value)) {
      return NextResponse.json({ error: "无效的项目状态" }, { status: 400 });
    }
  }
  if (field === "Phase" && value && !(PROJECT_PHASES as readonly string[]).includes(value)) {
    return NextResponse.json({ error: "无效的项目阶段" }, { status: 400 });
  }
  if (sheet.endsWith("Heatmap") && value && !field.endsWith(" Label") && field !== "Options Config") {
    const riskLevels: readonly RiskLevel[] = ["low", "middle", "high"];
    if (!riskLevels.includes(value as RiskLevel)) {
      return NextResponse.json({ error: "无效的风险等级" }, { status: 400 });
    }
  }

  try {
    await setScheduleDashboardCell(sheet, project, field, value);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[api/schedule-dashboard] POST", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "写入失败" },
      { status: 502 },
    );
  }
}
