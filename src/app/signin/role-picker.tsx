"use client";
import { useState } from "react";
import { OPEN_ROLES, ROLE_INFO, type Role } from "@/lib/access";

export function RolePicker() {
  const [busy, setBusy] = useState<Role | null>(null);
  const [error, setError] = useState(false);
  const pick = async (role: Role) => {
    setBusy(role); setError(false);
    const res = await fetch("/api/session", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ role }) }).catch(() => null);
    // A full load, so the server renders the app with the new session cookie.
    if (res?.ok) location.assign(new URL("/", location.origin)); else { setBusy(null); setError(true); }
  };
  return <><ul className="grid gap-3 sm:grid-cols-2">{OPEN_ROLES.map((r) => <li key={r}><button type="button" disabled={busy !== null} onClick={() => pick(r)} className="card min-h-24 w-full p-4 text-left transition-colors hover:border-line-strong disabled:opacity-60">
    <span className="block font-semibold">{ROLE_INFO[r].label}</span><span className="mt-1 block text-sm text-ink-2">{busy === r ? "Opening" : ROLE_INFO[r].about}</span></button></li>)}</ul>
    {error && <p role="alert" className="text-bad">That did not work. Try again.</p>}</>;
}
