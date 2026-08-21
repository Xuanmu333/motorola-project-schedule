import { NextResponse } from "next/server";
import { requireAdministrator } from "@/lib/auth-guard";
import {
  DEFAULT_LLM_BASE_URL,
  DEFAULT_LLM_MODEL,
  getAiSecretResource,
  loadAiConfig,
  saveAiConfig,
} from "@/lib/ai-config";

export const dynamic = "force-dynamic";

export async function GET() {
  const guard = await requireAdministrator(true);
  if (!guard.ok) return guard.response;

  const config = await loadAiConfig({ refresh: true });
  return NextResponse.json({
    configured: Boolean(config),
    source: config?.source ?? null,
    baseUrl: config?.baseUrl ?? process.env.PDC_LLM_BASE_URL ?? DEFAULT_LLM_BASE_URL,
    model: config?.model ?? process.env.PDC_LLM_MODEL ?? DEFAULT_LLM_MODEL,
    secretManagerReady: Boolean(getAiSecretResource()),
  });
}

export async function PUT(request: Request) {
  const guard = await requireAdministrator(true);
  if (!guard.ok) return guard.response;

  let body: { apiKey?: unknown; baseUrl?: unknown; model?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "请求体无效" }, { status: 400 });
  }

  const apiKey = typeof body.apiKey === "string" ? body.apiKey.trim() : "";
  const baseUrl = typeof body.baseUrl === "string" ? body.baseUrl.trim().replace(/\/+$/, "") : "";
  const model = typeof body.model === "string" ? body.model.trim() : "";
  if (apiKey.length < 16 || apiKey.length > 512) {
    return NextResponse.json({ error: "请输入有效的 API key" }, { status: 400 });
  }
  if (!model || model.length > 120) {
    return NextResponse.json({ error: "模型名称无效" }, { status: 400 });
  }
  try {
    const parsed = new URL(baseUrl);
    if (parsed.protocol !== "https:") throw new Error("invalid protocol");
  } catch {
    return NextResponse.json({ error: "Base URL 必须是有效的 HTTPS 地址" }, { status: 400 });
  }

  try {
    await saveAiConfig({ apiKey, baseUrl, model });
    return NextResponse.json({ ok: true, configured: true, baseUrl, model, source: "secret-manager" });
  } catch (error) {
    console.error("[api/admin/ai-settings] unable to save AI configuration");
    const message = error instanceof Error && error.message.includes("PDC_LLM_SECRET_RESOURCE")
      ? "Secret Manager 尚未配置，请先使用部署脚本创建"
      : "AI 配置保存失败，请检查 Cloud Run 服务账号的 Secret Manager 权限";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
