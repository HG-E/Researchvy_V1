/**
 * Event time handling.
 *
 * Organisers enter a wall-clock time ("10:00") plus the IANA time zone it's in
 * ("Africa/Lagos"). We convert that to a true UTC instant for storage, and
 * render it back in the event's own zone with a zone label — so a webinar
 * posted from Lagos reads correctly for a visitor in Nairobi or Toronto.
 */

export function isValidTimeZone(tz: unknown): tz is string {
  if (typeof tz !== "string" || !tz || tz.length > 64) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** Offset (ms) of `tz` from UTC at the given instant. */
function offsetMs(utcMs: number, tz: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz, hourCycle: "h23",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).formatToParts(new Date(utcMs));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return asUtc - Math.floor(utcMs / 1000) * 1000;
}

const LOCAL_RE = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/;
const HAS_OFFSET_RE = /(?:[zZ]|[+-]\d{2}:?\d{2})$/;

/**
 * Parse an input date-time into a UTC Date.
 *  - "2026-08-15T10:00"        → interpreted as wall-clock time in `tz`
 *  - "2026-08-15T10:00:00Z"    → absolute instant (API clients may send offsets)
 * Returns null for anything unparseable or impossible (e.g. month 13).
 */
export function parseEventDateTime(input: unknown, tz: string): Date | null {
  if (typeof input !== "string") return null;
  const s = input.trim();
  if (!s) return null;

  if (HAS_OFFSET_RE.test(s)) {
    const d = new Date(s);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  const m = LOCAL_RE.exec(s);
  if (!m) return null;
  const [y, mo, d, h, mi, se] = [m[1], m[2], m[3], m[4], m[5], m[6] ?? "0"].map(Number);
  const guess = Date.UTC(y, mo - 1, d, h, mi, se);
  const check = new Date(guess);
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d ||
      check.getUTCHours() !== h || check.getUTCMinutes() !== mi) return null; // e.g. 31 Feb, hour 25

  // Two passes settle the offset around DST transitions.
  let t = guess - offsetMs(guess, tz);
  t = guess - offsetMs(t, tz);
  const out = new Date(t);
  return Number.isNaN(out.getTime()) ? null : out;
}

/**
 * Events created before time-zone capture shipped stored the organiser's wall-clock
 * time as if it were UTC, with no usable zone. Keep showing those exactly as they
 * always appeared (UTC clock, no label) rather than guessing.
 */
export const TZ_CAPTURE_STARTED = "2026-12-17T00:00:00Z";

export interface EventZone { timeZone: string; showLabel: boolean }

export function eventZone(event: { timezone?: string | null; created_at?: string | null }): EventZone {
  const legacy = !event.created_at || event.created_at < TZ_CAPTURE_STARTED;
  if (legacy || !isValidTimeZone(event.timezone)) return { timeZone: "UTC", showLabel: false };
  return { timeZone: event.timezone, showLabel: true };
}

function zoneLabel(iso: string, zone: EventZone): string {
  if (!zone.showLabel) return "";
  const part = new Intl.DateTimeFormat("en-GB", { timeZone: zone.timeZone, timeZoneName: "short" })
    .formatToParts(new Date(iso)).find((p) => p.type === "timeZoneName")?.value;
  return part ? ` ${part}` : "";
}

export function formatEventDate(iso: string, zone: EventZone): string {
  return new Date(iso).toLocaleDateString("en-GB", {
    timeZone: zone.timeZone, weekday: "long", day: "numeric", month: "long", year: "numeric",
  });
}

export function formatEventDateTime(iso: string, zone: EventZone): string {
  return new Date(iso).toLocaleString("en-GB", {
    timeZone: zone.timeZone, day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit",
  }) + zoneLabel(iso, zone);
}

/** Compact range for cards: "10 Aug 2026", "10–12 Aug 2026", "30 Aug – 2 Sep 2026". */
export function formatEventRange(start: string, end: string | null | undefined, zone: EventZone): string {
  const f = (iso: string, o: Intl.DateTimeFormatOptions) =>
    new Date(iso).toLocaleDateString("en-GB", { timeZone: zone.timeZone, ...o });
  const full = { day: "numeric", month: "short", year: "numeric" } as const;
  if (!end || f(start, full) === f(end, full)) return f(start, full);
  const sameMonth = f(start, { month: "short", year: "numeric" }) === f(end, { month: "short", year: "numeric" });
  return sameMonth ? `${f(start, { day: "numeric" })}–${f(end, full)}` : `${f(start, full)} – ${f(end, full)}`;
}
