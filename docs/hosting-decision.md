# Hosting after Vercel Pro (decision record)

Status: **proposed** · Written 2026-12-17 · Owner: project owner decides

## Situation
- Vercel Pro is **not being renewed**; the project falls to the free **Hobby** plan.
- Supabase is on the free plan. Everything must keep working at **zero recurring cost**.
- Researchvy sells paid services (clinics), so it is plausibly **commercial use**.

## What was verified (Dec 2026)
| Fact | Source |
|---|---|
| Hobby cron jobs: max **once per day** per job (classic `vercel.json` crons). All 6 of ours are daily/weekly. | [Vercel cron limits](https://vercel.com/docs/schedules/cron-jobs/usage-and-pricing) |
| Hobby: 100 GB data transfer, ~1M function invocations. | [Vercel fair use](https://vercel.com/docs/limits/fair-use-guidelines) |
| **Hobby is restricted to non-commercial personal use**; Vercel can pause a Hobby team that breaks the rules. | [Vercel fair use](https://vercel.com/docs/limits/fair-use-guidelines) |
| Cloudflare Workers Free: 100k requests/day, **10 ms CPU per request** (I/O wait excluded), 5 cron triggers, 50 subrequests/request. | [Workers limits](https://developers.cloudflare.com/workers/platform/limits) |
| Cloudflare recommends vinext over OpenNext for *new* Next.js apps; Node.js middleware (Next 15.2+) was not yet supported by the OpenNext adapter. | [Cloudflare OpenNext docs](https://developers.cloudflare.com/workers/framework-guides/web-apps/opennext/) |
| Netlify Free permits commercial projects; credit-based: 300 credits/month, bandwidth 20 credits/GB (~15 GB if bandwidth were the only use), then paused until next cycle. | [Netlify pricing](https://docs.netlify.com/manage/billing/billing-for-credit-based-plans/credit-based-pricing-plans/) |

Not verified: whether Cloudflare's free plan terms allow commercial use (widely believed yes; read the ToS before relying on it), and whether the OpenNext adapter currently supports Next 16.2.6 end to end.

## How portable is the app? (audited from the repo)
Good: no `@vercel/*` packages, no `VERCEL_*` env or `x-vercel-*` header use, no edge-runtime routes. Only `vercel.json` (crons) is platform-specific.

Cloudflare Workers blockers found in the code:
1. `proxy.ts` (Next 16 Node middleware) runs on every request, see adapter support above.
2. `sharp` (avatar resize in `app/api/auth/avatar/route.ts`) does not run on Workers.
3. `lib/cms/mdx.ts` reads `content/*.mdx` from the filesystem at runtime; Workers has no filesystem (would need pre-bundling at build time).
4. `web-push`, `rss-parser`, `crypto` usage need Node-compat verification.
5. Free-tier **10 ms CPU** is tight for React server rendering of any page that is not cached.

## Options
| Option | Cost | Commercial OK | Technical fit | Verdict |
|---|---|---|---|---|
| **A. Stay on Vercel Hobby** | $0 | **No (per ToS)** | Complete; crons compliant; pages now CDN-cached | Works today; carries ToS/pause risk |
| B. Cloudflare Workers (OpenNext/vinext) | $0 | Likely (verify) | 4 blockers above + 10 ms CPU | Not recommended under time pressure |
| C. Netlify Free | $0 | Yes | Unverified for Next 16; ~15 GB-equivalent monthly credit cap | Viable fallback; test on a branch first |
| D. Vercel Pro | ~$20/mo | Yes | Zero work | Only fully compliant + zero-effort path |

## Recommendation
1. **Now (before Pro lapses): do option A, deliberately.** It is the only option that works today with no migration risk, and the app is already tuned for it (static/ISR public pages, daily crons, explicit `maxDuration`). Accept the ToS risk knowingly, or pay for D if the risk is unacceptable.
2. **Do not migrate to Cloudflare under deadline pressure**; the blockers above make it a project, not a switch.
3. **Prepare an exit, cheaply:** keep the app free of platform-specific APIs (already true), keep CI building on every PR, and keep the weekly encrypted DB backup running so a move never risks data.
4. **Revisit when any trigger fires:**
   - Vercel warns, pauses, or emails about commercial use, or
   - monthly usage approaches a Hobby limit (Vercel usage page, check monthly), or
   - paid revenue makes $20/month trivial, at which point option D is the right answer.

## If a move is ever needed: Netlify (C) trial plan
1. Create a branch deploy on Netlify with the same env vars (no DNS change).
2. Replace `vercel.json` crons with Netlify scheduled functions (or GitHub Actions `schedule` hitting the existing `/api/cron/*` routes with `Authorization: Bearer $CRON_SECRET`).
3. Run the Playwright suite against the Netlify URL; compare Core Web Vitals.
4. Cut DNS only after a week of parity; keep Vercel project paused (not deleted) for rollback.

## Hobby survival checklist (monthly, 5 minutes)
- Vercel → Usage: data transfer < 100 GB, invocations < 1M.
- Supabase → Usage: egress < 5 GB, storage < 1 GB (each project in its **own** free org).
- Actions → "Database backup": latest run green, artifact present.
- Never add a cron that runs more than once per day.
