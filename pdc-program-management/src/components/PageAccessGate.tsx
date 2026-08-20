"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { pageIdFromPath } from "@/lib/access-pages";
import { LockKey } from "@phosphor-icons/react";

type GateState = "loading" | "allowed" | "signed-out" | "forbidden";

export default function PageAccessGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const page = pageIdFromPath(pathname);
  const isAdmin = pathname === "/admin" || pathname.startsWith("/admin/");
  const [result, setResult] = useState<{ path: string; state: GateState } | null>(null);

  useEffect(() => {
    if (!page && !isAdmin) return;
    let alive = true;
    fetch(`/api/me${page ? `?page=${encodeURIComponent(page)}` : ""}`, { cache: "no-store" })
      .then((response) => response.json())
      .then((me) => {
        if (!alive) return;
        const state = !me.email
          ? "signed-out"
          : (isAdmin ? ["admin", "super_admin"].includes(me.role) : me.canAccess) ? "allowed" : "forbidden";
        setResult({ path: pathname, state });
      })
      .catch(() => alive && setResult({ path: pathname, state: "forbidden" }));
    return () => { alive = false; };
  }, [isAdmin, page, pathname]);

  const state: GateState = !page && !isAdmin ? "allowed" : result?.path === pathname ? result.state : "loading";

  if (state === "allowed") return children;
  if (state === "loading") {
    return <div className="grid min-h-[calc(100vh-72px)] place-items-center text-sm text-[#8A93A6]">Checking access…</div>;
  }
  const requestHref = `/pdc-landing.html?requestPage=${encodeURIComponent(page ?? "roadmap")}`;
  return (
    <div className="mx-auto grid min-h-[calc(100vh-72px)] max-w-[1440px] place-items-center px-6">
      <section className="w-full max-w-[520px] rounded-[28px] border border-black/[0.06] bg-white p-9 text-center shadow-[0_24px_70px_-42px_rgba(11,18,32,0.28)]">
        <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-[#0066FF]/[0.08] text-[#0066FF]"><LockKey size={23} weight="fill" /></div>
        <h1 className="mt-5 text-[24px] font-semibold tracking-[-0.02em] text-[#0B1220]">
          {state === "signed-out" ? "Sign in required" : "Page access required"}
        </h1>
        <p className="mx-auto mt-2 max-w-[390px] text-[14px] leading-6 text-[#7A88A0]">
          {state === "signed-out"
            ? "Sign in with your approved Google account to continue."
            : "Your account does not currently have access to this page. Submit a page-level request for review."}
        </p>
        <div className="mt-7 flex justify-center gap-3">
          <Link href="/pdc-landing.html" className="rounded-xl bg-[#0B1220] px-5 py-3 text-[13px] font-medium text-white">Sign in</Link>
          <Link href={requestHref} className="rounded-xl border border-black/[0.08] bg-white px-5 py-3 text-[13px] font-medium text-[#0B1220]">Request access</Link>
        </div>
      </section>
    </div>
  );
}
