"use client";

import { useState, useTransition } from "react";

const OPTIONS = [
  { value: "pending",   label: "Pending",   text: "#FCD34D" },
  { value: "active",    label: "Active",    text: "#34D399" },
  { value: "suspended", label: "Suspended", text: "#F87171" },
];

export function OrgStatusSelect({ id, initial, locked }: { id: string; initial: string; locked?: boolean }) {
  const [status, setStatus] = useState(initial);
  const [error, setError]   = useState(false);
  const [pending, startTransition] = useTransition();
  const current = OPTIONS.find((o) => o.value === status) ?? OPTIONS[0];

  function onChange(e: React.ChangeEvent<HTMLSelectElement>) {
    const next = e.target.value;
    const prev = status;
    setStatus(next);
    setError(false);
    startTransition(async () => {
      const res = await fetch(`/api/admin/orgs/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: next }),
      }).catch(() => null);
      if (!res?.ok) { setStatus(prev); setError(true); }
    });
  }

  return (
    <div className="inline-flex items-center gap-2">
      <select
        value={status} onChange={onChange} disabled={pending || locked}
        className="rounded-lg border px-2.5 py-1 text-xs font-medium outline-none cursor-pointer"
        style={{ color: current.text, backgroundColor: "#0F172A", borderColor: "#1E293B", opacity: pending ? 0.6 : 1 }}
      >
        {OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      {error && <span className="text-[10px]" style={{ color: "#F87171" }}>failed</span>}
    </div>
  );
}
