/**
 * Referral programme — single source of truth for every number and rule.
 * Change values here only; the server computes all money from these.
 *
 * Model: the referee (new customer) gets a discount on their first order.
 * If referrerCommissionPct > 0 the referrer also earns a commission, recorded as
 * "pending" only when an admin CONFIRMS the referee's payment and paid manually
 * (bank transfer checkout). At 0 the programme is "give only": conversions are still
 * recorded (status "void" + reason NO_PAYOUT_REASON, shown as "Enrolled") but nothing is owed.
 */
export const REFERRAL = {
  /** % off the referee's first order. Applied server-side only. */
  refereeDiscountPct: 10,
  /** % of the amount the referee actually paid, earned by the referrer. 0 = no payout. */
  referrerCommissionPct: 0 as number,

  /** Cookie that carries a referral code from share link to checkout. */
  cookieName: "rvy_ref",
  cookieDays: 30,

  /** Unambiguous characters only (no 0/O, 1/I/L) so codes survive WhatsApp/phone. */
  codeAlphabet: "ABCDEFGHJKMNPQRSTUVWXYZ23456789",
  codeLength: 8,
} as const;

export type ReferralStatus = "pending" | "paid" | "void";

/** True when referrers earn money; drives every "you earn" string and the payout UI. */
export const REFERRAL_PAYS = REFERRAL.referrerCommissionPct > 0;

/** void_reason used for a legitimate referral that carries no payout (not fraud). */
export const NO_PAYOUT_REASON = "no_payout";
