import { isValidTimeZone, parseEventDateTime } from "./time";

export const EVENT_TYPES = [
  "conference", "seminar", "workshop", "symposium", "webinar",
  "lecture", "panel", "hackathon", "meeting", "other",
] as const;
export const EVENT_FORMATS    = ["in-person", "virtual", "hybrid"] as const;
export const REGISTRATION_TYPES = ["external", "internal", "none"] as const;
export const AUDIENCES        = ["early_career", "mid", "senior", "all"] as const;
export const ORGANIZER_TYPES  = ["external", "partner", "researchvy"] as const;

const EMAIL_RE = /^[^\s@?]+@[^\s@?]+\.[^\s@?]+$/;

type Fail = { ok: false; error: string };
type Ok<T> = { ok: true; value: T };

const oneLine = (v: unknown, max: number) =>
  typeof v === "string" ? v.replace(/[\r\n]+/g, " ").trim().slice(0, max) : "";

/** http(s) only — blocks javascript:, data:, etc. Returns normalised URL, "" if absent, null if invalid. */
export function cleanHttpUrl(v: unknown): string | "" | null {
  const raw = oneLine(v, 500);
  if (!raw) return "";
  try {
    const u = new URL(raw);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}

function cleanList(v: unknown, maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(v)) return [];
  const out = new Set<string>();
  for (const item of v) {
    const s = oneLine(item, maxLen);
    if (s) out.add(s);
    if (out.size >= maxItems) break;
  }
  return [...out];
}

const isOneOf = <T extends readonly string[]>(list: T, v: unknown): v is T[number] =>
  typeof v === "string" && (list as readonly string[]).includes(v);

export interface ValidateOptions {
  /** Admins may add past events and set organizer_type. */
  admin?: boolean;
  now?: number;
}

/**
 * Validate + normalise an event submission. Returns only whitelisted DB columns,
 * with dates converted to UTC ISO strings using the submitted time zone.
 */
export function validateEventInput(
  body: unknown,
  opts: ValidateOptions = {},
): Ok<Record<string, unknown>> | Fail {
  const b = (body ?? {}) as Record<string, unknown>;
  const now = opts.now ?? Date.now();
  const fail = (error: string): Fail => ({ ok: false, error });

  const title = oneLine(b.title, 200);
  if (title.length < 3) return fail("Title is required (at least 3 characters).");

  const description = typeof b.description === "string" ? b.description.trim().slice(0, 10_000) : "";
  if (description.length < 10) return fail("Please add a description (at least 10 characters).");

  if (!isOneOf(EVENT_TYPES, b.event_type))   return fail("Please choose a valid event type.");
  if (!isOneOf(EVENT_FORMATS, b.format))     return fail("Please choose a valid format.");

  const organizer_name = oneLine(b.organizer_name, 200);
  if (organizer_name.length < 2) return fail("Organizer name is required.");

  const organizer_email = oneLine(b.organizer_email, 200).toLowerCase();
  if (organizer_email && !EMAIL_RE.test(organizer_email)) return fail("Organizer email looks invalid.");

  const timezone = b.timezone === undefined || b.timezone === "" ? "UTC" : b.timezone;
  if (!isValidTimeZone(timezone)) return fail("Please choose a valid time zone.");

  const start = parseEventDateTime(b.start_date, timezone);
  if (!start) return fail("Please enter a valid start date and time.");

  let end: Date | null = null;
  if (b.end_date) {
    end = parseEventDateTime(b.end_date, timezone);
    if (!end) return fail("End date is not valid.");
    if (end < start) return fail("The end date can't be before the start date.");
  }
  if (!opts.admin && (end ?? start).getTime() < now - 24 * 3600_000) {
    return fail("This event has already finished. Only upcoming events can be listed.");
  }

  let regDeadline: Date | null = null;
  if (b.registration_deadline) {
    regDeadline = parseEventDateTime(b.registration_deadline, timezone);
    if (!regDeadline) return fail("Registration deadline is not valid.");
    if (regDeadline > (end ?? start)) return fail("The registration deadline must be before the event ends.");
  }
  let cfpDeadline: Date | null = null;
  if (b.call_for_papers_deadline) {
    cfpDeadline = parseEventDateTime(b.call_for_papers_deadline, timezone);
    if (!cfpDeadline) return fail("Call-for-papers deadline is not valid.");
  }

  const registration_type = b.registration_type === undefined ? "external" : b.registration_type;
  if (!isOneOf(REGISTRATION_TYPES, registration_type)) return fail("Invalid registration type.");

  const urls: Record<string, string> = {};
  for (const key of ["website_url", "registration_url", "featured_image", "call_for_papers_url", "funding_url", "application_url"]) {
    const u = cleanHttpUrl(b[key]);
    if (u === null) return fail(`${key.replace(/_/g, " ")} must be a valid http(s) link.`);
    urls[key] = u;
  }
  if (!opts.admin && registration_type === "external" && !urls.registration_url && !urls.website_url) {
    return fail("Please add a registration link or the event website.");
  }

  let capacity: number | null = null;
  if (b.capacity !== undefined && b.capacity !== null && b.capacity !== "") {
    const n = Number(b.capacity);
    if (!Number.isInteger(n) || n < 1 || n > 100_000) return fail("Capacity must be a whole number between 1 and 100,000.");
    capacity = n;
  }

  const is_free = b.is_free === undefined ? true : b.is_free === true;
  let fee_amount: number | null = null;
  if (!is_free && b.fee_amount !== undefined && b.fee_amount !== null && b.fee_amount !== "") {
    const n = Number(b.fee_amount);
    if (!Number.isFinite(n) || n < 0 || n > 10_000_000) return fail("Fee amount is not valid.");
    fee_amount = n;
  }
  const fee_currency = oneLine(b.fee_currency, 3).toUpperCase() || "USD";
  if (!/^[A-Z]{3}$/.test(fee_currency)) return fail("Currency must be a 3-letter code, e.g. USD.");

  const target_audience = b.target_audience === undefined ? "all" : b.target_audience;
  if (!isOneOf(AUDIENCES, target_audience)) return fail("Invalid target audience.");

  const organizer_type = opts.admin && isOneOf(ORGANIZER_TYPES, b.organizer_type) ? b.organizer_type : opts.admin ? "researchvy" : "external";

  return {
    ok: true,
    value: {
      title,
      description,
      short_description: oneLine(b.short_description, 160) || null,
      event_type: b.event_type,
      format: b.format,
      location: oneLine(b.location, 200) || null,
      venue: oneLine(b.venue, 200) || null,
      timezone,
      start_date: start.toISOString(),
      end_date: end ? end.toISOString() : null,
      registration_deadline: regDeadline ? regDeadline.toISOString() : null,
      call_for_papers_deadline: cfpDeadline ? cfpDeadline.toISOString() : null,
      featured_image: urls.featured_image || null,
      website_url: urls.website_url || null,
      registration_url: urls.registration_url || null,
      call_for_papers_url: urls.call_for_papers_url || null,
      funding_url: urls.funding_url || null,
      application_url: urls.application_url || null,
      registration_type,
      capacity,
      is_free,
      fee_amount,
      fee_currency,
      organizer_name,
      organizer_email: organizer_email || null,
      organizer_type,
      target_audience,
      disciplines: cleanList(b.disciplines, 10, 60),
      tags: cleanList(b.tags, 10, 40),
      has_travel_funding: b.has_travel_funding === true,
      funding_description: oneLine(b.funding_description, 1000) || null,
      is_competitive_admission: b.is_competitive_admission === true,
    },
  };
}

/** Escape a user search string for use inside a PostgREST `.or()` ilike filter. */
export function safeSearchTerm(q: unknown): string {
  if (typeof q !== "string") return "";
  return q.replace(/[,()*\\%_.:"']/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
}

/** Slug from a title; never empty (non-Latin titles fall back to "event"). */
export function eventSlugBase(title: string): string {
  const s = title
    .toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s-]/g, "").trim().replace(/[\s_-]+/g, "-").replace(/^-+|-+$/g, "")
    .slice(0, 80).replace(/-+$/g, "");
  return s || "event";
}
