"use client";

import { useMeState } from "@/lib/client/useMeState";
import { SaveOpportunityButton } from "@/components/opportunities/SaveOpportunityButton";

export function OpportunitySaveSlot({ opportunityId }: { opportunityId: string }) {
  const { data } = useMeState<{ saved: boolean }>(`/api/opportunities/${encodeURIComponent(opportunityId)}/me`);
  const saved = !!data?.saved;
  return <SaveOpportunityButton key={`${!!data}-${saved}`} opportunityId={opportunityId} initialSaved={saved} />;
}
