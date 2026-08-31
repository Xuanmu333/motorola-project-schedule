"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Eye, EyeSlash, ShieldCheck, UserGear, UserPlus } from "@phosphor-icons/react";
import { motion } from "framer-motion";
import { ACCESS_PAGES } from "@/lib/access-pages";

type Status = "Pending" | "Approved" | "Denied";
type Role = "super_admin" | "admin" | "user";
interface RequestRow {
  row: number; timestamp: string; name: string; email: string; department: string;
  reason: string; status: Status; page: string; permission: "view" | "edit";
  role: Role; reviewer: string; reviewedAt: string;
}
interface PageSetting {
  id: string;
  label: string;
  visible: boolean;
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
  const [editing, setEditing] = useState<RequestRow | null>(null);
  const [editPage, setEditPage] = useState("");
  const [editPermission, setEditPermission] = useState<"view" | "edit">("view");
  const [grantOpen, setGrantOpen] = useState(false);
  const [grantEmail, setGrantEmail] = useState("");
  const [grantPage, setGrantPage] = useState(ACCESS_PAGES[0]?.id ?? "roadmap");
  const [grantPermission, setGrantPermission] = useState<"view" | "edit">("view");
  const [grantBusy, setGrantBusy] = useState(false);
  const [pageSettings, setPageSettings] = useState<PageSetting[]>([]);
  const [busyPage, setBusyPage] = useState("");

  const load = useCallback(async () => {
    const response = await fetch("/api/admin/access-requests", { cache: "no-store" });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || "Unable to load requests");
    setRequests(payload.requests);
    setRole(payload.role);
    setError(payload.warning || "");
  }, []);

  useEffect(() => {
    fetch("/api/admin/access-requests", { cache: "no-store" })
      .then(async (response) => ({ response, payload: await response.json() }))
      .then(({ response, payload }) => {
        if (!response.ok) throw new Error(payload.error || "Unable to load requests");
        setRequests(payload.requests);
        setRole(payload.role);
        setError(payload.warning || "");
      })
      .catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    if (role !== "super_admin") return;
    fetch("/api/admin/access-pages", { cache: "no-store" })
      .then(async (response) => ({ response, payload: await response.json() }))
      .then(({ response, payload }) => {
        if (!response.ok) throw new Error(payload.error || "Unable to load page settings");
        setPageSettings(payload.pages);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Unable to load page settings"));
  }, [role]);

  useEffect(() => {
    if (!editing && !grantOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && busyRow === null) setEditing(null);
      if (event.key === "Escape" && !grantBusy) setGrantOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [busyRow, editing, grantBusy, grantOpen]);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return requests.filter((item) =>
      (status === "All" || item.status === status) &&
      (!needle || [item.name, item.email, item.department, item.page].some((value) => value.toLowerCase().includes(needle))),
    );
  }, [query, requests, status]);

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

  function openPermissionEditor(item: RequestRow) {
    setError("");
    setEditing(item);
    setEditPage(item.page);
    setEditPermission(item.permission);
  }

  async function savePermission(event: React.FormEvent) {
    event.preventDefault();
    if (!editing) return;
    setBusyRow(editing.row); setError("");
    try {
      const response = await fetch("/api/admin/access-requests", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ row: editing.row, action: "update", page: editPage, permission: editPermission }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Permission update failed");
      setEditing(null);
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Permission update failed"); }
    finally { setBusyRow(null); }
  }

  async function grantAccess(event: React.FormEvent) {
    event.preventDefault();
    setGrantBusy(true);
    setError("");
    try {
      const response = await fetch("/api/admin/access-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: grantEmail, page: grantPage, permission: grantPermission }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Unable to grant access");
      setGrantOpen(false);
      setGrantEmail("");
      setGrantPage(ACCESS_PAGES[0]?.id ?? "roadmap");
      setGrantPermission("view");
      setStatus("Approved");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to grant access");
    } finally {
      setGrantBusy(false);
    }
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

  async function setPageVisibility(page: PageSetting, visible: boolean) {
    setBusyPage(page.id);
    setError("");
    try {
      const response = await fetch("/api/admin/access-pages", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ page: page.id, visible }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Unable to save page setting");
      setPageSettings((current) => current.map((item) => item.id === page.id ? { ...item, visible } : item));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to save page setting");
    } finally {
      setBusyPage("");
    }
  }

  return (
    <div className="mx-auto w-full max-w-[1440px] px-6 py-8 sm:px-8 lg:px-12">
      <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#0066FF]">Access control</p>
          <h1 className="mt-2 text-[32px] font-semibold tracking-[-0.035em] text-[#0B1220]">Approval center</h1>
          <p className="mt-2 text-[14px] text-[#7A88A0]">Review page-level access and editing permissions from one place.</p>
        </div>
        <div className="flex w-fit items-center gap-2">
          <button
            type="button"
            onClick={() => { setError(""); setGrantOpen(true); }}
            className="inline-flex items-center gap-2 rounded-full bg-[#0B1220] px-4 py-2 text-[12px] font-medium text-white shadow-sm transition-transform active:scale-[0.97]"
          >
            <UserPlus size={16} weight="bold" />
            Add access
          </button>
          <span className="inline-flex items-center gap-2 rounded-full border border-black/[0.06] bg-white px-3.5 py-2 text-[12px] font-medium text-[#40506B] shadow-sm">
            <ShieldCheck size={17} weight="fill" className="text-[#0066FF]" />
            {role === "super_admin" ? "Super administrator" : "Administrator"}
          </span>
        </div>
      </div>

      <section className="mt-7 overflow-hidden rounded-[24px] border border-black/[0.06] bg-white shadow-[0_22px_70px_-50px_rgba(11,18,32,0.35)]">
        <div className="flex flex-col gap-3 border-b border-black/[0.06] p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex rounded-xl bg-[#F2F5FA] p-1">
            {(["Pending", "Approved", "Denied", "All"] as const).map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setStatus(item)}
                className={`relative rounded-lg px-3.5 py-2 text-[12px] font-medium transition-colors active:scale-[0.97] ${status === item ? "text-[#0B1220]" : "text-[#7A88A0] hover:text-[#33415C]"}`}
              >
                {status === item && (
                  <motion.span
                    layoutId="admin-status-active"
                    transition={{ type: "spring", bounce: 0, duration: 0.34 }}
                    className="absolute inset-0 rounded-lg border border-black/[0.06] bg-white shadow-sm"
                  />
                )}
                <span className="relative">{item}</span>
              </button>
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
                  <td className="px-4 py-4"><button type="button" onClick={() => openPermissionEditor(item)} aria-label={`Edit ${item.name || item.email} permission`} className={`rounded-full px-2.5 py-1 text-[11px] font-semibold outline-none transition-[transform,box-shadow] active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-[#0066FF]/35 ${item.permission === "edit" ? "bg-[#0066FF]/[0.08] text-[#0758D5] hover:shadow-sm" : "bg-[#EEF1F6] text-[#53617A] hover:shadow-sm"}`}>{item.permission === "edit" ? "Edit" : "View"}</button></td>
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

      {role === "super_admin" && <section className="mt-5 rounded-[24px] border border-black/[0.06] bg-white p-5 shadow-[0_22px_70px_-50px_rgba(11,18,32,0.24)]">
        <div>
          <h2 className="text-[14px] font-semibold text-[#172238]">Request access catalog</h2>
          <p className="mt-1 text-[12px] text-[#8290A6]">Choose which permissions appear in the homepage Request Access form.</p>
        </div>
        <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {pageSettings.map((page) => (
            <div key={page.id} className="flex min-h-12 items-center justify-between gap-3 rounded-xl border border-black/[0.06] bg-[#F8FAFD] px-3.5 py-2.5">
              <span className="min-w-0 truncate text-[12px] font-medium text-[#34425B]">{page.label}</span>
              <button
                type="button"
                disabled={busyPage === page.id}
                onClick={() => setPageVisibility(page, !page.visible)}
                aria-label={`${page.visible ? "Hide" : "Show"} ${page.label} in Request Access`}
                aria-pressed={page.visible}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[10.5px] font-semibold transition-[background-color,color,transform] active:scale-[0.97] disabled:opacity-50 ${page.visible ? "bg-[#E7F7EF] text-[#16835C]" : "bg-[#EEF1F6] text-[#748196]"}`}
              >
                {page.visible ? <Eye size={14} weight="bold" /> : <EyeSlash size={14} weight="bold" />}
                {page.visible ? "Shown" : "Hidden"}
              </button>
            </div>
          ))}
          {pageSettings.length === 0 && <p className="py-4 text-[12px] text-[#96A0B2]">No page settings available</p>}
        </div>
      </section>}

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

      {grantOpen && (
        <div className="fixed inset-0 z-[70] grid place-items-center px-5" role="presentation">
          <button type="button" aria-label="Close direct access form" onClick={() => !grantBusy && setGrantOpen(false)} className="absolute inset-0 bg-[#0B1220]/35" />
          <form onSubmit={grantAccess} role="dialog" aria-modal="true" aria-labelledby="direct-access-title" className="relative w-full max-w-[460px] rounded-[22px] border border-white/60 bg-white p-6 shadow-[0_30px_90px_-28px_rgba(11,18,32,0.45)]">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#0066FF]">Organization access</p>
                <h2 id="direct-access-title" className="mt-1.5 text-[21px] font-semibold tracking-[-0.02em] text-[#0B1220]">Add member access</h2>
                <p className="mt-1 text-[12px] leading-5 text-[#8290A6]">Grant access directly without waiting for a request.</p>
              </div>
              <button type="button" aria-label="Close" disabled={grantBusy} onClick={() => setGrantOpen(false)} className="grid h-8 w-8 place-items-center rounded-full bg-[#F2F5FA] text-[19px] leading-none text-[#697890] transition-colors hover:bg-[#E8EDF5] disabled:opacity-50">&times;</button>
            </div>

            <label className="mt-5 block text-[12px] font-medium text-[#53617A]">Organization email
              <input required type="email" value={grantEmail} onChange={(event) => setGrantEmail(event.target.value)} placeholder="member@motorola.com" className="mt-2 h-11 w-full rounded-xl border border-black/[0.09] bg-white px-3 text-[13px] text-[#172238] outline-none placeholder:text-[#A4ADBD] focus:border-[#0066FF]/45 focus:ring-4 focus:ring-[#0066FF]/[0.08]" />
            </label>

            <label className="mt-4 block text-[12px] font-medium text-[#53617A]">Page
              <select value={grantPage} onChange={(event) => setGrantPage(event.target.value)} className="mt-2 h-11 w-full rounded-xl border border-black/[0.09] bg-white px-3 text-[13px] text-[#172238] outline-none focus:border-[#0066FF]/45 focus:ring-4 focus:ring-[#0066FF]/[0.08]">
                <option value="*">All pages</option>
                {ACCESS_PAGES.map((page) => <option key={page.id} value={page.id}>{page.group} · {page.label}</option>)}
              </select>
            </label>

            <fieldset className="mt-4">
              <legend className="text-[12px] font-medium text-[#53617A]">Access level</legend>
              <div className="mt-2 grid grid-cols-2 gap-2 rounded-xl bg-[#F2F5FA] p-1">
                {(["view", "edit"] as const).map((permission) => (
                  <button key={permission} type="button" onClick={() => setGrantPermission(permission)} className={`rounded-lg px-3 py-2.5 text-[12px] font-medium transition-[background-color,color,box-shadow,transform] active:scale-[0.98] ${grantPermission === permission ? "bg-white text-[#0B1220] shadow-sm" : "text-[#7A88A0] hover:text-[#40506B]"}`}>{permission === "view" ? "View" : "Edit"}</button>
                ))}
              </div>
            </fieldset>

            {error && <p role="alert" className="mt-4 rounded-xl border border-[#E5484D]/20 bg-[#FFF4F4] px-3.5 py-2.5 text-[12px] text-[#B4232A]">{error}</p>}

            <div className="mt-6 flex justify-end gap-2">
              <button type="button" disabled={grantBusy} onClick={() => setGrantOpen(false)} className="rounded-xl border border-black/[0.08] px-4 py-2.5 text-[12px] font-medium text-[#53617A] disabled:opacity-50">Cancel</button>
              <button type="submit" disabled={grantBusy} className="rounded-xl bg-[#0B1220] px-4 py-2.5 text-[12px] font-medium text-white disabled:opacity-50">{grantBusy ? "Adding…" : "Add access"}</button>
            </div>
          </form>
        </div>
      )}

      {editing && (
        <div className="fixed inset-0 z-[70] grid place-items-center px-5" role="presentation">
          <button type="button" aria-label="Close permission editor" onClick={() => busyRow === null && setEditing(null)} className="absolute inset-0 bg-[#0B1220]/35" />
          <form onSubmit={savePermission} role="dialog" aria-modal="true" aria-labelledby="permission-editor-title" className="relative w-full max-w-[460px] rounded-[22px] border border-white/60 bg-white p-6 shadow-[0_30px_90px_-28px_rgba(11,18,32,0.45)]">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#0066FF]">Permission</p>
                <h2 id="permission-editor-title" className="mt-1.5 text-[21px] font-semibold tracking-[-0.02em] text-[#0B1220]">Edit page access</h2>
                <p className="mt-1 text-[12px] text-[#8290A6]">{editing.name || editing.email} · {editing.email}</p>
              </div>
              <button type="button" aria-label="Close" disabled={busyRow !== null} onClick={() => setEditing(null)} className="grid h-8 w-8 place-items-center rounded-full bg-[#F2F5FA] text-[19px] leading-none text-[#697890] transition-colors hover:bg-[#E8EDF5] disabled:opacity-50">&times;</button>
            </div>

            <label className="mt-5 block text-[12px] font-medium text-[#53617A]">Page
              <select value={editPage} onChange={(event) => setEditPage(event.target.value)} className="mt-2 h-11 w-full rounded-xl border border-black/[0.09] bg-white px-3 text-[13px] text-[#172238] outline-none focus:border-[#0066FF]/45 focus:ring-4 focus:ring-[#0066FF]/[0.08]">
                <option value="*">All pages</option>
                {ACCESS_PAGES.map((page) => <option key={page.id} value={page.id}>{page.group} · {page.label}</option>)}
              </select>
            </label>

            <fieldset className="mt-4">
              <legend className="text-[12px] font-medium text-[#53617A]">Access level</legend>
              <div className="mt-2 grid grid-cols-2 gap-2 rounded-xl bg-[#F2F5FA] p-1">
                {(["view", "edit"] as const).map((permission) => (
                  <button key={permission} type="button" onClick={() => setEditPermission(permission)} className={`rounded-lg px-3 py-2.5 text-[12px] font-medium transition-[background-color,color,box-shadow,transform] active:scale-[0.98] ${editPermission === permission ? "bg-white text-[#0B1220] shadow-sm" : "text-[#7A88A0] hover:text-[#40506B]"}`}>{permission === "view" ? "View" : "Edit"}</button>
                ))}
              </div>
            </fieldset>

            {error && <p role="alert" className="mt-4 rounded-xl border border-[#E5484D]/20 bg-[#FFF4F4] px-3.5 py-2.5 text-[12px] text-[#B4232A]">{error}</p>}

            <div className="mt-6 flex justify-end gap-2">
              <button type="button" disabled={busyRow !== null} onClick={() => setEditing(null)} className="rounded-xl border border-black/[0.08] px-4 py-2.5 text-[12px] font-medium text-[#53617A] disabled:opacity-50">Cancel</button>
              <button type="submit" disabled={busyRow !== null} className="rounded-xl bg-[#0B1220] px-4 py-2.5 text-[12px] font-medium text-white disabled:opacity-50">{busyRow === editing.row ? "Saving…" : "Save changes"}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
