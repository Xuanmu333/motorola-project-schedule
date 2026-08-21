import { auth } from "@/auth";
import { loadAiConfig } from "@/lib/ai-config";

export const dynamic = "force-dynamic";

const AI_OWNER_EMAIL = "yuanyl10@motorola.com";
const MAX_MESSAGES = 16;
const MAX_MESSAGE_LENGTH = 4_000;

type ChatMessage = { role: "user" | "assistant"; content: string };

function normalizeMessages(input: unknown): ChatMessage[] {
  if (!Array.isArray(input)) return [];
  return input
    .slice(-MAX_MESSAGES)
    .filter((item): item is { role: string; content: string } => (
      Boolean(item) &&
      typeof item === "object" &&
      typeof item.role === "string" &&
      typeof item.content === "string"
    ))
    .filter((item) => item.role === "user" || item.role === "assistant")
    .map((item) => ({
      role: item.role as ChatMessage["role"],
      content: item.content.trim().slice(0, MAX_MESSAGE_LENGTH),
    }))
    .filter((item) => item.content.length > 0);
}

export async function POST(request: Request) {
  const session = await auth();
  const email = session?.user?.email?.trim().toLowerCase();
  if (!email) return Response.json({ error: "请先登录" }, { status: 401 });
  if (email !== AI_OWNER_EMAIL) return Response.json({ error: "无 AI 助手权限" }, { status: 403 });

  let body: { messages?: unknown; pathname?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "请求体无效" }, { status: 400 });
  }

  const messages = normalizeMessages(body.messages);
  if (messages.length === 0 || messages[messages.length - 1]?.role !== "user") {
    return Response.json({ error: "请输入问题" }, { status: 400 });
  }

  const config = await loadAiConfig();
  if (!config) return Response.json({ error: "AI 服务尚未配置" }, { status: 503 });

  const { apiKey, baseUrl, model } = config;
  const pathname = typeof body.pathname === "string" ? body.pathname.slice(0, 200) : "/";
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45_000);

  try {
    const upstream = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        stream: false,
        model,
        max_tokens: 2048,
        temperature: 0.8,
        messages: [
          {
            role: "system",
            content: [
              "You are PDC Assistant, a concise program-management copilot.",
              "Answer in the language used by the user.",
              "Help with schedules, risks, roadmaps, executive summaries, and clear status communication.",
              "Do not claim to have live project data unless it is explicitly supplied in the conversation.",
              `The user opened the assistant from this application path: ${pathname}.`,
            ].join(" "),
          },
          ...messages,
        ],
      }),
      cache: "no-store",
      signal: controller.signal,
    });

    if (!upstream.ok) {
      console.error("[api/ai/chat] upstream status", upstream.status);
      return Response.json({ error: "AI 服务暂时不可用" }, { status: 502 });
    }

    const payload = await upstream.json();
    const content = payload?.choices?.[0]?.message?.content;
    if (typeof content !== "string" || !content.trim()) {
      return Response.json({ error: "AI 服务未返回有效内容" }, { status: 502 });
    }
    return Response.json({ message: content.trim(), model });
  } catch (error) {
    const timedOut = error instanceof Error && error.name === "AbortError";
    console.error("[api/ai/chat] request failed", timedOut ? "timeout" : "upstream error");
    return Response.json({ error: timedOut ? "AI 请求超时，请重试" : "AI 服务连接失败" }, { status: 502 });
  } finally {
    clearTimeout(timeout);
  }
}
