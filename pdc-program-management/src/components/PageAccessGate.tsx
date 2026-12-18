"use client";

import { createContext, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { pageIdFromPath, showsSwiftAiDrawer } from "@/lib/access-pages";
import SwiftAiDrawer from "@/components/SwiftAiDrawer";
import { LockKey } from "@phosphor-icons/react";

type GateState = "loading" | "allowed" | "signed-out" | "forbidden" | "unavailable";
type AdminAccess = { role: "super_admin" | "admin" | "user"; canManageAdministrators: boolean };
export const AdminRoleContext = createContext<AdminAccess>({ role: "user", canManageAdministrators: false });

export default function PageAccessGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const page = pageIdFromPath(pathname);
  const isAdmin = pathname === "/admin" || pathname.startsWith("/admin/");
  const accessKey = isAdmin ? "admin" : page;
  const [result, setResult] = useState<{ key: string; state: GateState; admin?: AdminAccess } | null>(null);

  useEffect(() => {
    if (!accessKey) return;
    let alive = true;
    fetch(`/api/me${page ? `?page=${encodeURIComponent(page)}` : ""}`, { cache: "no-store" })
      .then((response) => {
        if (!response.ok) throw new Error("Permission service unavailable");
        return response.json();
      })
      .then((me) => {
        if (!alive) return;
        const state = !me.email
          ? "signed-out"
          : (isAdmin ? me.canAdmin === true : me.canAccess) ? "allowed" : "forbidden";
        setResult({ key: accessKey, state, admin: { role: me.role, canManageAdministrators: me.canManageAdministrators === true } });
      })
      .catch(() => alive && setResult({ key: accessKey, state: "unavailable" }));
    return () => { alive = false; };
  }, [accessKey, isAdmin, page]);

  const state: GateState = !accessKey ? "allowed" : result?.key === accessKey ? result.state : "loading";

  if (state === "allowed") {
    if (isAdmin && result?.admin) return <AdminRoleContext.Provider value={result.admin}>{children}</AdminRoleContext.Provider>;
    return <>{children}{showsSwiftAiDrawer(pathname) && <SwiftAiDrawer key={pathname} />}</>;
  }
  if (state === "loading") {
    return <div className="grid min-h-[calc(100vh-72px)] place-items-center text-sm text-[#8A93A6]">Checking access…</div>;
  }
  const requestHref = `/pdc-landing.html?requestPage=${encodeURIComponent(page === "resource" ? "resource-pdi-ii" : page ?? "roadmap")}`;
  return (
    <div className="mx-auto grid min-h-[calc(100vh-72px)] max-w-[1440px] place-items-center px-6">
      <section className="w-full max-w-[520px] rounded-[28px] border border-black/[0.06] bg-white p-9 text-center shadow-[0_24px_70px_-42px_rgba(11,18,32,0.28)]">
        <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-[#0066FF]/[0.08] text-[#0066FF]"><LockKey size={23} weight="fill" /></div>
        <h1 className="mt-5 text-[24px] font-semibold tracking-[-0.02em] text-[#0B1220]">
          {state === "unavailable" ? "Access check unavailable" : state === "signed-out" ? "Sign in required" : isAdmin ? "Administrator access required" : "Page access required"}
        </h1>
        <p className="mx-auto mt-2 max-w-[390px] text-[14px] leading-6 text-[#7A88A0]">
          {state === "unavailable"
            ? "The permission service is temporarily unavailable. Please try again shortly."
            : state === "signed-out"
            ? "Sign in with your approved Google account to continue."
            : isAdmin ? "This page is available only to authorized administrators." : "Your account does not currently have access to this page. Submit a page-level request for review."}
        </p>
        <div className="mt-7 flex justify-center gap-3">
          {state === "unavailable" ? <button type="button" onClick={() => window.location.reload()} className="rounded-xl bg-[#0B1220] px-5 py-3 text-[13px] font-medium text-white">Retry</button> : <Link href="/pdc-landing.html" className="rounded-xl bg-[#0B1220] px-5 py-3 text-[13px] font-medium text-white">{isAdmin && state === "forbidden" ? "Back to home" : "Sign in"}</Link>}
          {!isAdmin && state !== "unavailable" && <Link href={requestHref} className="rounded-xl border border-black/[0.08] bg-white px-5 py-3 text-[13px] font-medium text-[#0B1220]">Request access</Link>}
        </div>
      </section>
    </div>
  );
}
