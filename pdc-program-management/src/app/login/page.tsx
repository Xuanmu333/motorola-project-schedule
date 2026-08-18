"use client";

import { useSearchParams } from "next/navigation";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { Suspense, useEffect } from "react";

function LoginContent() {
  const params = useSearchParams();
  const router = useRouter();
  const { status } = useSession();
  const error = params.get("error");
  const denied = error === "AccessDenied";

  useEffect(() => {
    if (status === "authenticated") router.replace("/schedule");
  }, [router, status]);

  if (status === "loading" || status === "authenticated") {
    return (
      <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", background: "#fafafa", fontFamily: "system-ui, -apple-system, 'Segoe UI', sans-serif" }}>
        <p style={{ color: "#666", fontSize: 14 }}>{status === "authenticated" ? "正在进入系统…" : "正在检查登录状态…"}</p>
      </main>
    );
  }

  return (
    <main
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#fafafa",
        fontFamily: "system-ui, -apple-system, 'Segoe UI', sans-serif",
      }}
    >
      <div
        style={{
          background: "#fff",
          borderRadius: 16,
          boxShadow: "0 4px 24px rgba(0,0,0,0.08)",
          padding: "40px 48px",
          maxWidth: 420,
          textAlign: "center",
        }}
      >
        {denied ? (
          <>
            <div style={{ fontSize: 40, marginBottom: 12 }}>⏳</div>
            <h1 style={{ fontSize: 20, margin: "0 0 8px", color: "#111" }}>
              您的访问申请正在审批中
            </h1>
            <p style={{ color: "#555", lineHeight: 1.6, margin: 0 }}>
              请等待管理员在 Access Requests 表中将您的申请状态改为
              <strong> Approved </strong>后，再重新登录。
            </p>
          </>
        ) : (
          <>
            <div style={{ fontSize: 40, marginBottom: 12 }}>🔐</div>
            <h1 style={{ fontSize: 20, margin: "0 0 8px", color: "#111" }}>
              登录
            </h1>
            <p style={{ color: "#555", lineHeight: 1.6, margin: "0 0 16px" }}>
              使用您的 Google 账号登录。
            </p>
            <form action="/api/auth/signin/google" method="post">
              <button
                type="submit"
                style={{
                  background: "#111",
                  color: "#fff",
                  border: "none",
                  borderRadius: 10,
                  padding: "10px 28px",
                  fontSize: 15,
                  cursor: "pointer",
                }}
              >
                使用 Google 登录
              </button>
            </form>
          </>
        )}
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginContent />
    </Suspense>
  );
}
