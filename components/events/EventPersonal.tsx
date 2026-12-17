"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useMeState } from "@/lib/client/useMeState";
import { SaveEventButton } from "@/components/events/SaveEventButton";
import { RSVPButton } from "@/components/events/RSVPButton";
import type { EventRegistrationStatus } from "@/types/event";

type Me = { saved: boolean; status: EventRegistrationStatus | null };

/** Counts one view per browser session (the event page itself is statically cached). */
export function EventViewTracker({ slug }: { slug: string }) {
  useEffect(() => {
    const key = `rv:event-view:${slug}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch { /* storage blocked — count anyway */ }
    fetch(`/api/events/${encodeURIComponent(slug)}/view`, { method: "POST", keepalive: true }).catch(() => {});
  }, [slug]);
  return null;
}

export function EventSaveSlot({ slug, withSignUpHint = false }: { slug: string; withSignUpHint?: boolean }) {
  const { data } = useMeState<Me>(`/api/events/${encodeURIComponent(slug)}/me`);
  const saved = !!data?.saved;
  // key remounts the button when the real state arrives (it seeds state from props once)
  const button = <SaveEventButton key={`${!!data}-${saved}`} slug={slug} initialSaved={saved} isAuthenticated={!!data} />;
  if (!withSignUpHint) return button;
  return (
    <>
      {button}
      {!data && (
        <p className="text-[11px] text-center" style={{ color: "#4B5563" }}>
          <Link href="/signup" style={{ color: "#2563EB" }}>Create an account</Link> to save events and track registrations.
        </p>
      )}
    </>
  );
}

export function EventRsvpSlot({
  slug, isFullPublic, isPast,
}: { slug: string; isFullPublic: boolean; isPast: boolean }) {
  const { data } = useMeState<Me>(`/api/events/${encodeURIComponent(slug)}/me`);
  const status = data?.status ?? null;
  // A person who already holds a place must still be able to cancel when the event is full.
  const isFull = isFullPublic && status !== "registered";
  return (
    <RSVPButton
      key={`${!!data}-${status}`}
      slug={slug}
      isAuthenticated={!!data}
      currentStatus={status}
      isFull={isFull}
      isPast={isPast}
    />
  );
}
