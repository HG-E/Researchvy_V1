/**
 * Referral programme — single source of truth for every number and rule.
 * Change values here only; the server computes all money from these.
 *
 * Model: the referee (new customer) gets a discount on their first order; the
 * referrer earns a commission, recorded as "pending" only when an admin
 * CONFIRMS the referee's payment, and paid manually (bank transfer checkout).
 */
export const REFERRAL = {
  /** % off the referee's first order. Applied server-side only. */
  refereeDiscountPct: 10,
  /** % of the amount the referee actually paid, earned by the referrer. */
  referrerCommissionPct: 5,

  /** Cookie that carries a referral code from share link to checkout. */
  cookieName: "rvy_ref",
  cookieDays: 30,

  /** Unambiguous characters only (no 0/O, 1/I/L) so codes survive WhatsApp/phone. */
  codeAlphabet: "ABCDEFGHJKMNPQRSTUVWXYZ23456789",
  codeLength: 8,
} as const;

export type ReferralStatus = "pending" | "paid" | "void";
