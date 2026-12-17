"use client";

import { useEffect, useState } from "react";

// Public pages are statically cached (CDN), so anything personal — "have I saved
// this?", "am I registered?", "am I enrolled?" — is fetched in the browser after
// load. We only hit the network when a Supabase auth cookie exists, so anonymous
// visitors (the vast majority of traffic) cost no extra request.
const HAS_AUTH_COOKIE = /(?:^|;\s*)sb-[^=;]*-auth-token/;

// De-dupe: several islands on one page asking for the same URL share one request.
const inflight = new Map<string, Promise<unknown>>();
function load(url: string): Promise<unknown> {
  let p = inflight.get(url);
  if (!p) {
    p = fetch(url, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
    inflight.set(url, p);
    setTimeout(() => inflight.delete(url), 10_000);
  }
  return p;
}

export function useMeState<T>(url: string | null): { loading: boolean; data: T | null } {
  const [state, setState] = useState<{ loading: boolean; data: T | null }>({ loading: false, data: null });

  useEffect(() => {
    if (!url || !HAS_AUTH_COOKIE.test(document.cookie)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setState({ loading: false, data: null });
      return;
    }
    let cancelled = false;
    setState((s) => ({ ...s, loading: true }));
    load(url).then((d) => { if (!cancelled) setState({ loading: false, data: (d as T | null) ?? null }); });
    return () => { cancelled = true; };
  }, [url]);

  return state;
}
