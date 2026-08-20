"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle, Clock, ShieldCheck, UserGear, XCircle } from "@phosphor-icons/react";
import { ACCESS_PAGES } from "@/lib/access-pages";

type Status = "Pending" | "Approved" | "Denied";
type Role = "super_admin" | "admin" | "user";
interface RequestRow {
  row: number; timestamp: string; name: string; email: string; department: string;
  reason: string; status: Status; page: string; permission: "view" | "edit";
  role: Role; reviewer: string; reviewedAt: string;
}

const pageLabels = new Map(ACCESS_PAGES.map((page) => [page.id, page.label]));

export default function AdminPage() {
  const [requests, setRequests] = useState<RequestRow[]>([]);
  const [role, setRole] = useState<Role>("user");
  const [status, setStatus] = useState<Status | "All">("Pending");
  const [query, setQuery] = useState("");
  const [busyRow, setBusyRow] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [adminEmail, setAdminEmail] = useState("");

  const load = useCallback(async () => {
    const response = await fetch("/api/admin/access-requests", { cache: "no-store" });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || "Unable to load requests");
    setRequests(payload.requests);
    setRole(payload.role);
  }, []);

  useEffect(() => {
    fetch("/api/admin/access-requests", { cache: "no-store" })
      .then(async (response) => ({ response, payload: await response.json() }))
      .then(({ response, payload }) => {
        if (!response.ok) throw new Error(payload.error || "Unable to load requests");
        setRequests(payload.requests);
        setRole(payload.role);
      })
      .catch((e) => setError(e.message));
  }, []);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return requests.filter((item) =>
      (status === "All" || item.status === status) &&
      (!needle || [item.name, item.email, item.department, item.page].some((value) => value.toLowerCase().includes(needle))),
    );
  }, [query, requests, status]);

  const counts = useMemo(() => ({
    Pending: requests.filter((item) => item.status === "Pending").length,
    Approved: requests.filter((item) => item.status === "Approved").length,
    Denied: requests.filter((item) => item.status === "Denied").length,
  }), [requests]);
  const administrators = useMemo(() => [...new Set(
    requests.filter((item) => item.role === "admin" && item.status === "Approved").map((item) => item.email),
  )], [requests]);

  async function review(row: number, action: "approve" | "deny") {
    setBusyRow(row); setError("");
    try {
      const response = await fetch("/api/admin/access-requests", {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ row, action }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Review failed");
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Review failed"); }
    finally { setBusyRow(null); }
  }

  async function updateAdministrator(email: string, enabled: boolean) {
    setError("");
    const response = await fetch("/api/admin/roles", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, enabled }),
    });
    const payload = await response.json();
    if (!response.ok) { setError(payload.error || "Unable to grant administrator role"); return; }
    setAdminEmail(""); await load();
  }

  async function grantAdmin(event: React.FormEvent) {
    event.preventDefault();
    await updateAdministrator(adminEmail, true);
  }

  return (
    <div className="mx-auto w-full max-w-[1440px] px-6 py-8 sm:px-8 lg:px-12">
      <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#0066FF]">Access control</p>
          <h1 className="mt-2 text-[32px] font-semibold tracking-[-0.035em] text-[#0B1220]">Approval center</h1>
          <p className="mt-2 text-[14px] text-[#7A88A0]">Review page-level access and editing permissions from one place.</p>
        </div>
        <span className="inline-flex w-fit items-center gap-2 rounded-full border border-black/[0.06] bg-white px-3.5 py-2 text-[12px] font-medium text-[#40506B] shadow-sm">
          <ShieldCheck size={17} weight="fill" className="text-[#0066FF]" />
          {role === "super_admin" ? "Super administrator" : "Administrator"}
        </span>
      </div>

      <section className="mt-7 grid gap-3 sm:grid-cols-3">
        {([
          ["Pending", counts.Pending, Clock, "#F5A524", "#FFF9EC"],
          ["Approved", counts.Approved, CheckCircle, "#19A86B", "#F0FBF6"],
          ["Denied", counts.Denied, XCircle, "#E5484D", "#FFF4F4"],
        ] as const).map(([label, count, Icon, color, background]) => (
          <button key={label} onClick={() => setStatus(label)} className={`flex items-center justify-between rounded-[20px] border p-5 text-left transition-shadow hover:shadow-md ${status === label ? "border-[#0066FF]/30 shadow-sm" : "border-black/[0.06]"}`} style={{ background }}>
            <div><p className="text-[12px] font-medium text-[#6E7C94]">{label}</p><p className="mt-1 text-[28px] font-semibold tracking-[-0.03em] text-[#0B1220]">{count}</p></div>
            <Icon size={25} weight="fill" style={{ color }} />
          </button>
        ))}
      </section>

      <section className="mt-5 overflow-hidden rounded-[24px] border border-black/[0.06] bg-white shadow-[0_22px_70px_-50px_rgba(11,18,32,0.35)]">
        <div className="flex flex-col gap-3 border-b border-black/[0.06] p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex rounded-xl bg-[#F2F5FA] p-1">
            {(["Pending", "Approved", "Denied", "All"] as const).map((item) => (
              <button key={item} onClick={() => setStatus(item)} className={`rounded-lg px-3.5 py-2 text-[12px] font-medium transition-colors ${status === item ? "bg-white text-[#0B1220] shadow-sm" : "text-[#7A88A0]"}`}>{item}</button>
            ))}
          </div>
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name, email or page" className="h-10 w-full rounded-xl border border-black/[0.08] bg-white px-3.5 text-[13px] outline-none placeholder:text-[#A4ADBD] focus:border-[#0066FF]/45 sm:w-[300px]" />
        </div>

        {error && <div className="mx-5 mt-5 rounded-xl border border-[#E5484D]/20 bg-[#FFF4F4] px-4 py-3 text-[13px] text-[#B4232A]">{error}</div>}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] border-collapse text-left">
            <thead><tr className="border-b border-black/[0.06] text-[11px] uppercase tracking-[0.08em] text-[#96A0B2]">
              <th className="px-5 py-3.5 font-medium">Requester</th><th className="px-4 py-3.5 font-medium">Page</th><th className="px-4 py-3.5 font-medium">Permission</th><th className="px-4 py-3.5 font-medium">Reason</th><th className="px-4 py-3.5 font-medium">Status</th><th className="px-5 py-3.5 text-right font-medium">Action</th>
            </tr></thead>
            <tbody>
              {visible.map((item) => (
                <tr key={item.row} className="border-b border-black/[0.05] last:border-0">
                  <td className="px-5 py-4"><p className="text-[13px] font-medium text-[#172238]">{item.name || "—"}</p><p className="mt-0.5 text-[12px] text-[#8290A6]">{item.email}</p></td>
                  <td className="px-4 py-4 text-[13px] text-[#40506B]">{item.page === "*" ? "All pages" : pageLabels.get(item.page) ?? item.page}</td>
                  <td className="px-4 py-4"><span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${item.permission === "edit" ? "bg-[#0066FF]/[0.08] text-[#0758D5]" : "bg-[#EEF1F6] text-[#53617A]"}`}>{item.permission === "edit" ? "Edit" : "View"}</span></td>
                  <td className="max-w-[320px] px-4 py-4 text-[12px] leading-5 text-[#697890]">{item.reason || "—"}</td>
                  <td className="px-4 py-4"><span className="text-[12px] font-medium text-[#53617A]">{item.status}</span></td>
                  <td className="px-5 py-4 text-right">
                    {item.status === "Pending" ? <div className="flex justify-end gap-2">
                      <button disabled={busyRow === item.row} onClick={() => review(item.row, "deny")} className="rounded-lg border border-black/[0.08] px-3 py-2 text-[12px] font-medium text-[#53617A] disabled:opacity-50">Deny</button>
                      <button disabled={busyRow === item.row} onClick={() => review(item.row, "approve")} className="rounded-lg bg-[#0B1220] px-3 py-2 text-[12px] font-medium text-white disabled:opacity-50">Approve</button>
                    </div> : <span className="text-[11px] text-[#9AA4B4]">{item.reviewer || "Reviewed"}</span>}
                  </td>
                </tr>
              ))}
              {visible.length === 0 && <tr><td colSpan={6} className="px-5 py-14 text-center text-[13px] text-[#96A0B2]">No matching requests</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      {role === "super_admin" && (
        <section className="mt-5 rounded-[24px] border border-black/[0.06] bg-white p-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3"><div className="grid h-10 w-10 place-items-center rounded-xl bg-[#0066FF]/[0.08] text-[#0066FF]"><UserGear size={21} weight="fill" /></div><div><h2 className="text-[14px] font-semibold text-[#172238]">Administrator management</h2><p className="mt-0.5 text-[12px] text-[#8290A6]">Only super administrators can grant or remove this role.</p></div></div>
            <form onSubmit={grantAdmin} className="flex w-full gap-2 sm:w-auto"><input required type="email" value={adminEmail} onChange={(e) => setAdminEmail(e.target.value)} placeholder="admin@motorola.com" className="h-10 min-w-0 flex-1 rounded-xl border border-black/[0.08] px-3 text-[13px] outline-none focus:border-[#0066FF]/45 sm:w-[260px]" /><button className="shrink-0 rounded-xl bg-[#0B1220] px-4 text-[12px] font-medium text-white">Grant admin</button></form>
          </div>
          {administrators.length > 0 && <div className="mt-4 flex flex-wrap gap-2 border-t border-black/[0.06] pt-4">
            {administrators.map((email) => <div key={email} className="flex items-center gap-2 rounded-full bg-[#F2F5FA] py-1.5 pl-3 pr-1.5 text-[12px] text-[#40506B]"><span>{email}</span><button type="button" onClick={() => updateAdministrator(email, false)} className="rounded-full bg-white px-2 py-1 text-[10px] font-semibold text-[#A33A3F] shadow-sm">Remove</button></div>)}
          </div>}
        </section>
      )}
    </div>
  );
}
