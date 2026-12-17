"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { slugify } from "@/lib/slugify";

const input =
  "w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-blue-300 disabled:opacity-60";
const inputStyle: React.CSSProperties = { borderColor: "#D1D5DB", color: "#111827", backgroundColor: "#FFFFFF" };

export function CreateOrgForm() {
  const router = useRouter();
  const [name, setName]               = useState("");
  const [slug, setSlug]               = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [type, setType]               = useState<"individual" | "institution">("individual");
  const [description, setDescription] = useState("");
  const [website, setWebsite]         = useState("");
  const [country, setCountry]         = useState("");
  const [email, setEmail]             = useState("");
  const [status, setStatus]           = useState<"idle" | "loading" | "done" | "error">("idle");
  const [error, setError]             = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setStatus("loading");
    setError("");
    try {
      const res = await fetch("/api/orgs", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name, slug: slug || slugify(name), type, description,
          website_url: website, country, contact_email: email,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Something went wrong.");
        setStatus("error");
        return;
      }
      setStatus("done");
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
      setStatus("error");
    }
  }

  if (status === "done") {
    return (
      <div className="rounded-xl border p-5" style={{ backgroundColor: "rgba(16,185,129,0.06)", borderColor: "rgba(16,185,129,0.25)" }}>
        <p className="text-sm font-bold" style={{ color: "#059669" }}>Organization submitted</p>
        <p className="text-xs mt-1" style={{ color: "#4B5563" }}>
          It&apos;s pending review. Once approved it gets a public profile and you can publish under it.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        {(["individual", "institution"] as const).map((t) => (
          <button
            type="button"
            key={t}
            onClick={() => setType(t)}
            className="rounded-xl border px-4 py-3 text-left transition-colors"
            style={{
              borderColor:     type === t ? "#2563EB" : "#E2E8F0",
              backgroundColor: type === t ? "rgba(37,99,235,0.06)" : "#FFFFFF",
            }}
          >
            <p className="text-sm font-semibold capitalize" style={{ color: "#111827" }}>{t}</p>
            <p className="text-xs" style={{ color: "#4B5563" }}>
              {t === "individual" ? "Trainer, researcher or consultant" : "University, lab, society or NGO"}
            </p>
          </button>
        ))}
      </div>

      <input
        className={input} style={inputStyle} required placeholder="Name" maxLength={120}
        value={name}
        onChange={(e) => { setName(e.target.value); if (!slugTouched) setSlug(slugify(e.target.value)); }}
        disabled={status === "loading"}
      />
      <div>
        <input
          className={input} style={inputStyle} placeholder="handle (e.g. acme-lab)" maxLength={40}
          value={slug}
          onChange={(e) => { setSlugTouched(true); setSlug(e.target.value.toLowerCase()); }}
          disabled={status === "loading"}
        />
        <p className="text-[11px] mt-1" style={{ color: "#6B7280" }}>Your public page: /o/{slug || "your-handle"}</p>
      </div>
      <textarea
        className={input} style={inputStyle} rows={3} maxLength={2000} placeholder="What do you do? (optional)"
        value={description} onChange={(e) => setDescription(e.target.value)} disabled={status === "loading"}
      />
      <div className="grid sm:grid-cols-2 gap-3">
        <input className={input} style={inputStyle} placeholder="Website (https://…)" value={website}
          onChange={(e) => setWebsite(e.target.value)} disabled={status === "loading"} />
        <input className={input} style={inputStyle} placeholder="Country" value={country}
          onChange={(e) => setCountry(e.target.value)} disabled={status === "loading"} />
      </div>
      <input className={input} style={inputStyle} type="email" placeholder="Contact email (kept private)" value={email}
        onChange={(e) => setEmail(e.target.value)} disabled={status === "loading"} />

      {status === "error" && <p className="text-xs" style={{ color: "#EF4444" }}>{error}</p>}
      <button
        type="submit" disabled={status === "loading"}
        className="rounded-xl px-5 py-2.5 text-sm font-bold text-white disabled:opacity-60"
        style={{ backgroundColor: "#2563EB" }}
      >
        {status === "loading" ? "Submitting…" : "Create organization"}
      </button>
    </form>
  );
}
