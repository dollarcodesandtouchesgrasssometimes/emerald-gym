# Day 4 report — automations, payments, QR attendance, owner tools

Date: 2026-12-11 / 12. Nothing is committed, pushed or applied to the live project.

## Fixed first (open Day 3 issues)

| Issue | Fix |
| --- | --- |
| Members and trainers could read the owner's private `notes` on a member record | Notes moved to `member_notes` (owner/staff only); `members.notes` dropped. The app keeps the same `Member.notes` field. |
| A gym created without the demo seed had no exercises or foods | `supabase/starter-library.sql`: the shared library only (no people), safe on any project and safe to run twice. |

## What was built

**Automations (real backend).** `private.run_automations()` creates in-app messages for
membership expiry, overdue balances (weekly), inactive members (weekly), welcome (once per
member) and a daily or weekly business summary for the owner. Every message has a
de-duplication key with a unique index, so running twice never sends twice. Members' opt-outs
(`member_preferences`) are respected. Owners turn rules on, set thresholds and press "Run now"
(`run_automations_now`, owner only). Migration 21 schedules a daily 08:00 IST run with
pg_cron where available. All five rules start **off**. WhatsApp and push stay recorded as
"not connected".

**Inbox and preferences.** Automation messages appear in the member inbox and survive reloads.
Members choose membership reminders, activity reminders and announcements (pinned notices
always show) under Profile.

**Payments.** The UPI QR is now a real, scannable code (amount filled in for rupees) on the
member pay page and the owner's settings preview. Receipts (`EG-R-…`), proof review, settlement
confirmation and configurable methods already existed. `services/integrations.ts` defines the
gateway and message-provider interfaces (Razorpay, Cashfree, Stripe, email, WhatsApp, push);
every provider is `not_configured` and refuses rather than pretending. Settings → Modules lists them.

**QR attendance (real backend).** The member card shows a one-time code that changes every
minute. Only its SHA-256 hash is stored. The front desk types or scans it (camera where the
browser supports `BarcodeDetector`). The server checks staff role, gym, expiry (60 s), single
use, QR setting and the usual eligibility and duplicate-visit rules. Manual check-in is unchanged.
Demo mode keeps the old simulated QR, labelled as such.

**Owner productivity.** Members list: select rows (or a whole page), export the selection, bulk
archive with confirmation (one save, all or nothing). WhatsApp click-to-chat on member profiles
and outstanding balances opens WhatsApp on the owner's device with an editable template
(Settings → Notifications); the app sends nothing itself. Search, filters, CSV import with
preview and CSV export already existed.

New dependency: **uqr** 0.1.3 (MIT, no dependencies, about 10 kB) for real QR codes.

## Tests actually run

| Check | Result |
| --- | --- |
| `npm run lint` (oxlint) | 0 warnings, 0 errors |
| `npx tsc -b` | no errors |
| `npm test` (Vitest) | 11 files, 68 tests passed (10 new: link builders, providers, bulk archive, inbox preferences) |
| `npm run build` | passed; main bundle 465 kB (146 kB gzip) |
| Local database security suite (PGlite, Supabase-like roles, no default grants) | 107 passed, 0 failed |
| Local app end-to-end suite (app services against the migrations) | 54 passed, 0 failed |
| Starter library on an empty database, twice, then the demo seed on top | passed |
| Browser (demo mode): bulk archive, WhatsApp links, settings templates, member UPI QR, 375 px members list | passed, no console errors |

New database checks include: QR code stored only as a hash; members cannot check themselves
in; another gym cannot use a code; a used code is refused; an expired code is refused; a new
code cancels the previous one; a failed duplicate visit does not burn the code; codes refused
when QR is off; running automations twice sends nothing twice; one owner summary per day;
opt-outs respected; members read only their own messages and cannot write them; only the owner
can run automations, and only their own gym's enabled rules; owner notes hidden from members
and trainers.

## Live project verification (2026-12-12)

The owner applied migrations 19 and 20 and `starter-library.sql` in the SQL Editor.
Migration 21 (daily pg_cron schedule) was **not** applied, so rules run only on "Run now".

Checked from this machine with the publishable key, not signed in (read-only):

| Check | Result |
| --- | --- |
| `member_notes`, `member_preferences`, `member_notifications` exist and refuse anonymous access | passed (401 / 42501) |
| `members.notes` column removed (owner notes no longer reachable through `members`) | passed (42703 undefined column) |
| `issue_check_in_token`, `check_in_with_token`, `run_automations_now` exist and refuse anonymous callers | passed (401 / 42501) |
| `private.run_automations` is not exposed through the API | passed (404 PGRST202) |
| `exercises`, `foods`, `automation_rules`, `notification_deliveries` refuse anonymous access | passed |

**Not yet verified on the live project (needs a signed-in owner and member; Claude does not
enter passwords):** that the starter library rows are visible to signed-in users, Run now
sending once and not twice, the reminder appearing in the member inbox after a reload, and a
QR code checking the member in once and being refused the second time. Each of these passed in
the local suites against the same migrations. The 8-step manual check is in the thread; record
its result here when done.

Change after the live apply: the member card has a **Copy code** button so a desk without a
scanner (or a test on one computer) can paste the one-time code. A second request is no longer
sent while one is in flight near expiry.

## Other limits

- Camera scanning needs a browser with `BarcodeDetector` (Chrome/Edge on Android, Chrome on
  desktop with a camera); not tested on a device. Pasting the code works everywhere.
- pg_cron scheduling is skipped by the local test database; on Supabase, check
  Integrations → Cron after running migration 21.

## Applying to the live project (owner)

Run each file separately in the SQL Editor, in this order:

1. `supabase/migrations/20261211001900_automation_kinds.sql`
2. `supabase/migrations/20261212000100_notes_qr_automations.sql`
3. `supabase/migrations/20261212000200_automation_schedule.sql` (optional, daily schedule)
4. `supabase/starter-library.sql` (exercise library and foods)

## Suggested next

Apply the four files above and repeat the live check (member QR code scanned at the desk,
"Run now" on the expiry rule). Then: staff and trainer screens, a payment gateway behind an
Edge Function with webhook verification, and Edge Functions for email or WhatsApp delivery.
