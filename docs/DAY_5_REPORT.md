# Day 5 report — production deployment preparation

Date: 2026-12-12. Nothing deployed, pushed or applied remotely. Not committed.

## Changes

| File | Change |
| --- | --- |
| `vite.config.ts` | Production build guard: on Cloudflare (`CF_PAGES`) the build fails unless `VITE_DATA_SOURCE` is set; a Supabase build fails on a missing/invalid URL or a secret key. Writes `dist/_headers` (CSP with the inline theme script's hash and the Supabase origin, frame denial, nosniff, referrer and permissions policy, HSTS, immutable caching of `/assets/*`). |
| `src/lib/supabase-config.ts` | The existing config check moved here unchanged, so the build can reuse it (plain code, no imports). `src/lib/supabase.ts` re-exports it. |
| `.node-version` | `22` for Cloudflare's build image (Vite 8 needs Node 20.19+ or 22.12+). |
| `docs/DEPLOYMENT.md` | Steps, build settings, variables, Supabase auth settings, rollback, migration tracking, backups, monitoring, maintenance. |
| `README.md` | Points to the guide. |

No UI changes, no new dependencies. SPA routing needs no file: Pages treats a site without
`404.html` as a single-page app.

## Tests actually run

| Check | Result |
| --- | --- |
| `npm run lint` | 0 warnings, 0 errors |
| `npx tsc -b` | no errors |
| `npm test` | 11 files, 68 tests passed |
| `npm run build` (demo, local) | passed; `dist/_headers` generated |
| Build with `CF_PAGES=1` and no data source | refused with a clear message (as intended) |
| Build with a `sb_secret_` key / with no URL | refused (as intended) |
| Production build against the live project, served with the generated headers and SPA fallback (local stand-in for Pages) | `/owner/members` → sign-in page with `?next=`; `/dev/components` → not found; `/forgot-password` loads; no console errors or CSP violations; no demo switcher; nothing in local or session storage before sign-in; the page can reach the Supabase project and is blocked from other sites; `X-Frame-Options: DENY` served |
| Bundle scan for secret or service-role keys | none |
| Local database: tables without RLS | none (41 tables) |
| `SECURITY DEFINER` functions without `search_path = ''` | none (34 functions) |
| Storage buckets | both private (`payment-proofs`, `progress-photos`) |

## Not verified / blockers

- **Live signed-in workflows of Day 4** (automations once-only, inbox persistence, QR check-in
  and replay refusal, starter library visible): still waiting for the owner's 8-step manual
  check. Claude does not enter passwords. Anonymous checks of the live objects passed on Day 4.
- **Not tested on real Cloudflare:** the `_headers` file and SPA fallback were tested with a
  local stand-in server that follows Cloudflare's documented rules, not on Pages itself. Check
  the response headers once after the first deploy (browser dev tools → Network → the page).
- **Password reset email** on a public URL: needs the Redirect URLs in Supabase and a real
  inbox; not tested.
- **Email sending limits:** Supabase's built-in mailer is for testing only. Custom SMTP needed
  before real members sign up (may cost money; owner's choice).
- No Git remote is configured yet; Cloudflare needs the code on GitHub.
- Bundle: main file 465 kB (146 kB gzip), mostly React and React Router. About 30 kB of
  fictional demo data stays in the production bundle unused; removing it needs a change to
  how demo mode starts, left for later.
- Sessions live in `sessionStorage` (readable by scripts on the page, like any SPA token). The
  CSP limits scripts to this site. Moving to httpOnly cookies needs a server function.
