import { GoogleAuth } from "google-auth-library";
import { NextResponse } from "next/server";
import { auth } from "@/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ACTION_PATHS = {
  preview: "/datasets/preview",
  descriptive: "/analysis/descriptive",
  train: "/models/train",
} as const;

function serviceUrl() {
  return (process.env.ANALYTICS_SERVICE_URL?.trim() || "http://127.0.0.1:8081").replace(/\/$/, "");
}

async function analyticsFetch(path: string, init?: RequestInit) {
  const baseUrl = serviceUrl();
  const endpoint = `${baseUrl}${path}`;
  const headers = new Headers(init?.headers);
  headers.set("Content-Type", "application/json");

  if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(baseUrl)) {
    const client = await new GoogleAuth().getIdTokenClient(baseUrl);
    const identityHeaders = await client.getRequestHeaders(endpoint);
    identityHeaders.forEach((value, key) => headers.set(key, value));
  }

  return fetch(endpoint, {
    ...init,
    headers,
    cache: "no-store",
    signal: AbortSignal.timeout(60_000),
  });
}

async function signedIn() {
  const session = await auth();
  return Boolean(session?.user?.email);
}

export async function GET() {
  if (!(await signedIn())) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }
  try {
    const response = await analyticsFetch("/health");
    const payload = await response.json().catch(() => null);
    return NextResponse.json(payload ?? { status: "unavailable" }, { status: response.status });
  } catch {
    return NextResponse.json({ error: "Analytics service is unavailable" }, { status: 503 });
  }
}

export async function POST(request: Request) {
  if (!(await signedIn())) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }

  let body: { action?: keyof typeof ACTION_PATHS; payload?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  const path = body.action ? ACTION_PATHS[body.action] : undefined;
  if (!path) {
    return NextResponse.json({ error: "Unknown analytics action" }, { status: 400 });
  }

  try {
    const response = await analyticsFetch(path, {
      method: "POST",
      body: JSON.stringify(body.payload ?? {}),
    });
    const payload = await response.json().catch(() => null);
    return NextResponse.json(
      response.ok ? payload : { error: payload?.detail ?? "Analytics request failed" },
      { status: response.status },
    );
  } catch {
    return NextResponse.json({ error: "Analytics service is unavailable" }, { status: 503 });
  }
}
