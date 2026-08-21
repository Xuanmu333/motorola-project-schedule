import { google, type secretmanager_v1 } from "googleapis";

export const DEFAULT_LLM_BASE_URL = "https://llmapi.lenovo.com/v1";
export const DEFAULT_LLM_MODEL = "DeepSeek-V4-Flash-0731";

export interface AiRuntimeConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
  source: "environment" | "secret-manager";
}

interface StoredAiConfig {
  apiKey: string;
  baseUrl?: string;
  model?: string;
}

const CACHE_TTL_MS = 5 * 60_000;
let secretClient: secretmanager_v1.Secretmanager | null = null;
let configCache: { at: number; value: AiRuntimeConfig | null } | null = null;

function getSecretClient(): secretmanager_v1.Secretmanager {
  if (!secretClient) {
    const auth = new google.auth.GoogleAuth({
      scopes: ["https://www.googleapis.com/auth/cloud-platform"],
    });
    secretClient = google.secretmanager({ version: "v1", auth });
  }
  return secretClient;
}

export function getAiSecretResource(): string | null {
  const explicit = process.env.PDC_LLM_SECRET_RESOURCE?.trim();
  if (explicit) return explicit.replace(/\/+$/, "");

  const project = (process.env.GOOGLE_CLOUD_PROJECT || process.env.GCLOUD_PROJECT)?.trim();
  if (!project) return null;
  const secretId = process.env.PDC_LLM_SECRET_ID?.trim() || "pdc-llm-config";
  return `projects/${project}/secrets/${secretId}`;
}

function normalizeStoredConfig(raw: string): StoredAiConfig | null {
  const value = raw.trim();
  if (!value) return null;
  if (!value.startsWith("{")) return { apiKey: value };
  try {
    const parsed = JSON.parse(value) as Partial<StoredAiConfig>;
    if (typeof parsed.apiKey !== "string" || !parsed.apiKey.trim()) return null;
    return {
      apiKey: parsed.apiKey.trim(),
      baseUrl: typeof parsed.baseUrl === "string" ? parsed.baseUrl.trim() : undefined,
      model: typeof parsed.model === "string" ? parsed.model.trim() : undefined,
    };
  } catch {
    return null;
  }
}

export function invalidateAiConfigCache(): void {
  configCache = null;
}

export async function loadAiConfig(options: { refresh?: boolean } = {}): Promise<AiRuntimeConfig | null> {
  const environmentKey = process.env.PDC_LLM_API_KEY?.trim();
  if (environmentKey) {
    return {
      apiKey: environmentKey,
      baseUrl: (process.env.PDC_LLM_BASE_URL || DEFAULT_LLM_BASE_URL).replace(/\/+$/, ""),
      model: process.env.PDC_LLM_MODEL || DEFAULT_LLM_MODEL,
      source: "environment",
    };
  }

  if (!options.refresh && configCache && Date.now() - configCache.at < CACHE_TTL_MS) {
    return configCache.value;
  }

  const resource = getAiSecretResource();
  if (!resource) {
    configCache = { at: Date.now(), value: null };
    return null;
  }

  try {
    const response = await getSecretClient().projects.secrets.versions.access({ name: `${resource}/versions/latest` });
    const encoded = response.data.payload?.data;
    const stored = normalizeStoredConfig(encoded ? Buffer.from(encoded, "base64").toString("utf8") : "");
    const value = stored ? {
      apiKey: stored.apiKey,
      baseUrl: (stored.baseUrl || process.env.PDC_LLM_BASE_URL || DEFAULT_LLM_BASE_URL).replace(/\/+$/, ""),
      model: stored.model || process.env.PDC_LLM_MODEL || DEFAULT_LLM_MODEL,
      source: "secret-manager" as const,
    } : null;
    configCache = { at: Date.now(), value };
    return value;
  } catch (error) {
    const code = typeof error === "object" && error && "code" in error ? Number(error.code) : 0;
    if (code !== 5 && code !== 404) console.error("[ai-config] unable to read Secret Manager configuration", code || "unknown");
    configCache = { at: Date.now(), value: null };
    return null;
  }
}

export async function saveAiConfig(input: StoredAiConfig): Promise<void> {
  const resource = getAiSecretResource();
  if (!resource) throw new Error("PDC_LLM_SECRET_RESOURCE 未配置");

  const payload = {
    apiKey: input.apiKey.trim(),
    baseUrl: (input.baseUrl || DEFAULT_LLM_BASE_URL).replace(/\/+$/, ""),
    model: input.model || DEFAULT_LLM_MODEL,
  };
  await getSecretClient().projects.secrets.addVersion({
    parent: resource,
    requestBody: {
      payload: { data: Buffer.from(JSON.stringify(payload), "utf8").toString("base64") },
    },
  });
  invalidateAiConfigCache();
}
