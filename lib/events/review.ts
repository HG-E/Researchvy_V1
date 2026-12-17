import type { EventStatus } from "@/types/event";

export type ReviewAction = "publish" | "feature" | "unfeature" | "reject" | "archive" | "cancel";

const RULES: Record<ReviewAction, { from: EventStatus[]; to: EventStatus }> = {
  publish:   { from: ["pending", "approved", "rejected", "archived"],                to: "published" },
  feature:   { from: ["published"],                                                 to: "featured"  },
  unfeature: { from: ["featured"],                                                  to: "published" },
  reject:    { from: ["pending", "approved", "published", "featured"],              to: "rejected"  },
  cancel:    { from: ["published", "featured"],                                     to: "cancelled" },
  archive:   { from: ["pending", "published", "featured", "rejected", "cancelled"], to: "archived"  },
};

export function reviewTransition(
  action: unknown,
  current: string,
): { ok: true; status: EventStatus } | { ok: false; code: 400 | 409; error: string } {
  if (typeof action !== "string" || !Object.hasOwn(RULES, action)) {
    return { ok: false, code: 400, error: "Unknown action." };
  }
  const rule = RULES[action as ReviewAction];
  if (!rule.from.includes(current as EventStatus)) {
    return { ok: false, code: 409, error: `Can't ${action} an event that is ${current}.` };
  }
  return { ok: true, status: rule.to };
}
