/**
 * Pure referral rules — no I/O, no framework imports, so they are trivially
 * unit-testable (see core.test.ts) and shared by every route.
 * Imports use relative paths on purpose so Node's test runner can load this.
 */
import { REFERRAL } from "../../constants/referral.ts";

const CODE_RE = new RegExp(`^[${REFERRAL.codeAlphabet}]{${REFERRAL.codeLength}}$`);

/**
 * Normalise user-typed or cookie input to a canonical code, or null if it can
 * never be a valid code. Rejecting on shape first means junk never hits the DB.
 */
export function normalizeCode(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const cleaned = input.trim().toUpperCase().replace(/[\s-]/g, "");
  return CODE_RE.test(cleaned) ? cleaned : null;
}

/** Generate a random code. `rand(n)` must return a uniform int in [0, n). */
export function generateCode(rand: (n: number) => number): string {
  let out = "";
  for (let i = 0; i < REFERRAL.codeLength; i++) {
    out += REFERRAL.codeAlphabet[rand(REFERRAL.codeAlphabet.length)];
  }
  return out;
}

/**
 * Collapse an email to the mailbox it really delivers to, so
 * `Jane.Doe+promo@gmail.com` and `janedoe@gmail.com` are recognised as the
 * same person when screening self-referrals.
 */
export function canonicalEmail(email: string | null | undefined): string {
  const raw = (email ?? "").trim().toLowerCase();
  const at = raw.lastIndexOf("@");
  if (at < 1) return raw;
  let local = raw.slice(0, at);
  let domain = raw.slice(at + 1);
  if (domain === "googlemail.com") domain = "gmail.com";
  const plus = local.indexOf("+");
  if (plus >= 0) local = local.slice(0, plus);
  if (domain === "gmail.com") local = local.replace(/\./g, "");
  return `${local}@${domain}`;
}

/** Digits only, with a Nigerian leading 0 treated as +234, for phone comparison. */
export function canonicalPhone(phone: string | null | undefined): string {
  let d = (phone ?? "").replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.startsWith("0") && d.length === 11) d = "234" + d.slice(1);
  return d;
}

export interface Party {
  userId: string;
  email: string;
  phone?: string | null;
}

/** True when referrer and referee are evidently the same person. */
export function isSelfReferral(referrer: Party, referee: Party): boolean {
  if (referrer.userId === referee.userId) return true;
  const a = canonicalEmail(referrer.email);
  const b = canonicalEmail(referee.email);
  if (a && a === b) return true;
  const pa = canonicalPhone(referrer.phone);
  const pb = canonicalPhone(referee.phone);
  // 8+ digits so an empty/short value can never match by accident.
  return pa.length >= 8 && pa === pb;
}

/** Discount is floored (never over-discounts); amount never drops below 1. */
export function applyDiscount(listAmount: number, pct: number = REFERRAL.refereeDiscountPct) {
  if (!Number.isFinite(listAmount) || listAmount <= 0) return { discount: 0, amount: Math.max(0, listAmount || 0) };
  const discount = Math.min(Math.floor((listAmount * pct) / 100), listAmount - 1);
  return { discount, amount: listAmount - discount };
}

/** Commission on what the referee actually paid, floored to whole currency units. */
export function commissionFor(paidAmount: number, pct: number = REFERRAL.referrerCommissionPct): number {
  if (!Number.isFinite(paidAmount) || paidAmount <= 0) return 0;
  return Math.floor((paidAmount * pct) / 100);
}

/** Only same-site relative paths are allowed as a post-redirect target. */
export function safeInternalPath(input: unknown, fallback = "/"): string {
  if (typeof input !== "string") return fallback;
  if (!input.startsWith("/")) return fallback;
  if (input.startsWith("//") || input.includes("\\")) return fallback;
  if (/[\u0000-\u001f]/.test(input)) return fallback;
  return input.length <= 200 ? input : fallback;
}

/** "jane.doe@example.com" → "j***@example.com" for showing referees to a referrer. */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf("@");
  if (at < 1) return "***";
  return `${email[0]}***${email.slice(at)}`;
}
