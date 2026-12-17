"use client";

import { useState } from "react";
import { Check, Copy, Mail, MessageCircle } from "lucide-react";
import { trackCtaClick } from "@/lib/analytics/posthog";

/**
 * One share row used by the referral page and the scorecard result.
 * Every network gets the same URL; the message is plain text only (no HTML),
 * and each value is URL-encoded, so nothing user-controlled can break out.
 */
export function ShareButtons({
  url,
  text,
  source,
  subject = "Worth a look",
}: {
  url: string;
  text: string;
  /** Analytics label, e.g. "referral-page" */
  source: string;
  subject?: string;
}) {
  const [copied, setCopied] = useState(false);
  const full = `${text} ${url}`;

  const links = [
    { label: "WhatsApp", href: `https://wa.me/?text=${encodeURIComponent(full)}`, bg: "#25D366", Icon: MessageCircle },
    { label: "LinkedIn", href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`, bg: "#0A66C2", Icon: null },
    { label: "X",        href: `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`, bg: "#111827", Icon: null },
    { label: "Email",    href: `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(full)}`, bg: "#6B7280", Icon: Mail },
  ];

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      trackCtaClick("Copy share link", source, url);
      setTimeout(() => setCopied(false), 2000);
    } catch { /* clipboard blocked: the link is still visible to copy by hand */ }
  }

  return (
    <div className="flex flex-wrap gap-2">
      {links.map(({ label, href, bg, Icon }) => (
        <a
          key={label}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => trackCtaClick(`Share on ${label}`, source, url)}
          className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold text-white transition-opacity hover:opacity-90 min-h-[40px]"
          style={{ backgroundColor: bg }}
        >
          {Icon && <Icon className="h-3.5 w-3.5" />} {label}
        </a>
      ))}
      <button
        type="button"
        onClick={copy}
        className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold border transition-all min-h-[40px]"
        style={{
          backgroundColor: copied ? "rgba(16,185,129,0.1)" : "#FFFFFF",
          borderColor:     copied ? "rgba(16,185,129,0.3)" : "#D1D5DB",
          color:           copied ? "#059669" : "#374151",
        }}
      >
        {copied ? <><Check className="h-3.5 w-3.5" /> Copied</> : <><Copy className="h-3.5 w-3.5" /> Copy link</>}
      </button>
    </div>
  );
}
