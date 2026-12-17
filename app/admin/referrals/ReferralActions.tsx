"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle, Loader2, XCircle } from "lucide-react";

export function ReferralActions({ id, status }: { id: string; status: "pending" | "paid" | "void" }) {
  const router = useRouter();
  const [busy, setBusy] = useState<"paid" | "void" | null>(null);
  const [err, setErr]   = useState<string | null>(null);

  async function act(action: "paid" | "void") {
    if (busy) return;
    let reason = "";
    if (action === "void") {
      reason = (window.prompt("Reason for voiding this reward (required):") ?? "").trim();
      if (!reason) return;
    } else if (!window.confirm("Mark this reward as paid? Do this only after you have sent the money.")) {
      return;
    }
    setBusy(action);
    setErr(null);
    try {
      const res  = await fetch(`/api/admin/referrals/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, reason }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed");
      router.refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Error");
    } finally {
      setBusy(null);
    }
  }

  if (status === "void") return null;

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex gap-2">
        {status === "pending" && (
          <button
            onClick={() => act("paid")}
            disabled={!!busy}
            className="inline-flex items-center gap-1 rounded-lg px-3 py-2 text-xs font-semibold disabled:opacity-60 min-h-[40px]"
            style={{ backgroundColor: "rgba(16,185,129,0.12)", color: "#10B981" }}
          >
            {busy === "paid" ? <Loader2 className="h-3 w-3 animate-spin" /> : <CheckCircle className="h-3 w-3" />}
            Mark paid
          </button>
        )}
        <button
          onClick={() => act("void")}
          disabled={!!busy}
          className="inline-flex items-center gap-1 rounded-lg px-3 py-2 text-xs font-semibold disabled:opacity-60 min-h-[40px]"
          style={{ backgroundColor: "rgba(239,68,68,0.1)", color: "#F87171" }}
        >
          {busy === "void" ? <Loader2 className="h-3 w-3 animate-spin" /> : <XCircle className="h-3 w-3" />}
          Void
        </button>
      </div>
      {err && <p className="text-[10px]" style={{ color: "#F87171" }}>{err}</p>}
    </div>
  );
}
