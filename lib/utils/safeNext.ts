/**
 * A `?next=` value is only safe if it stays on this site. Browsers treat
 * backslashes like slashes and strip tabs/newlines, so "/\evil.com" or
 * "/\t/evil.com" would otherwise become an off-site redirect.
 */
export function safeNextPath(raw: string | null | undefined, fallback = "/dashboard"): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return fallback;
  if (/[\\\u0000-\u001f]/.test(raw)) return fallback;
  return raw;
}
