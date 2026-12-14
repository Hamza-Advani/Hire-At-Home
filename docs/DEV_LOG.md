# HireAtHome development log

Running log of decisions, bugs and open questions. Newest entries are added
under the relevant section. Dates are Pakistan time (PKT).

## Environment check (2026-12-09)

| Check | Result |
| --- | --- |
| `gh auth status` | Logged in as `Hamza-Advani` (scopes: repo, workflow, gist, read:org) |
| `vercel whoami` | Logged in as `hamzaadvani2006-1055` |
| `supabase projects list` | **Blocked.** Supabase CLI not installed globally; `npx supabase` (v3.5.0) works but reports `AccessTokenRequiredError` (not logged in, no `SUPABASE_ACCESS_TOKEN`). |
| `.env.local` | **Not present** in the project folder. No secrets were available, so nothing secret was read or printed. (Later, `vercel link` created one holding only a Vercel OIDC token; see decision 26.) |
| Docker / psql | Not installed, so no local Supabase stack. RLS is tested with PGlite (Postgres compiled to WASM) instead. |
| Repository | `main` held only a README. Ruleset `main-protection` requires a PR (0 approvals), blocks force-push and deletion. |

## Decisions

1. **Branch flow.** Every change goes through a `feat/`, `fix/`, `chore/`, `test/` or `docs/` branch and a PR. No direct pushes to `main`.
2. **Stack versions.** Vite 8, React 19, React Router 8, TypeScript 7, oxlint (the current Vite template's linter), Vitest 5, Playwright 1.65.
3. **CI Turnstile key.** CI and local E2E use Cloudflare's documented always-pass test site key `1x00000000000000000000AA`, so tests do not depend on the real widget's allowed hostnames. Production uses the real site key from env.
4. **Commit trailer model name.** The brief asked for a `Claude Haiku 5.5` co-author trailer, but the session actually ran on Claude Opus 5.5. Commits use the accurate model name, plus the requested `Claude-Session` line, so the attribution stays truthful.
5. **Baseline migration for the unseen live schema.** The live schema (profiles, worker_profiles, bookings, reviews, booking_contact_phone) could not be read because the Supabase CLI is not logged in. `20261209000100_baseline_existing_schema.sql` reconstructs it with `IF NOT EXISTS` only, so it is a no-op on the live database. `booking_contact_phone` is created only if missing, so the live definition is never overwritten. New CHECK constraints on old tables are `NOT VALID`, so existing rows cannot fail the migration.
6. **Policies on the four original tables are replaced.** The security migration drops every existing policy on profiles, worker_profiles, bookings and reviews and recreates a known, tested set. Unknown leftover permissive policies could otherwise widen access, because policies are OR-ed.
7. **Phone numbers use column privileges.** `profiles.phone` is not granted to anon or authenticated at all. Users read their own phone through `get_my_profile()`. Employers get a worker's phone only from `booking_contact_phone()` once the booking is accepted.
8. **Writes that need Turnstile go through the service role.** Bookings, reviews and complaints cannot be inserted by clients. The `turnstile-verify` Edge Function checks the token, then calls `create_booking`, `submit_review` or `submit_complaint` (executable by service_role only). Those functions re-check every rule and the rate limits in the database.
9. **Rate limits live in Postgres.** `check_rate_limit()` stores timestamps in `rate_limit_events` under an advisory lock. Limits: OTP 5 per 15 min per email, bookings 10/h, complaints 5/h, reviews 10/h per user.
10. **Booking status rules.** requested to accepted or declined (worker only). requested to cancelled (employer or admin). accepted to completed (either party). Nothing else.
11. **Ratings.** `worker_profiles.rating_avg` and `rating_count` are recalculated by a trigger on reviews insert, update or delete. Clients cannot write them.
12. **Admin role is never self-assigned.** The sign-up trigger accepts only employer or worker from metadata. Admin is set by the seed script (service role) or by another admin via `admin_set_role()`.
13. **RLS tests run on PGlite.** Docker is unavailable, so `tests/db/rls.test.ts` runs the real migrations in PGlite with Supabase's roles, auth schema and default grants emulated (36 checks). `supabase/tests/rls_checks.sql` repeats the three required checks against the live database in a rolled-back transaction.
14. **Area zones and coordinates are approximate.** Each area is put in the closest of the six zones. Keamari and Kemari are placed in Karachi West because Keamari district is not one of the six zones. Pins are neighbourhood centres, good for the map but not for addresses.
15. **Demo mode.** Without `VITE_SUPABASE_PUBLISHABLE_KEY` the site still works read-only from the bundled sample data (`src/data/sampleData.ts`), and a banner says so. Account actions show a clear "backend not connected" message. This keeps the deployed site demonstrable while the Supabase CLI is blocked.
16. **Search filtering runs on the client.** `listWorkers()` fetches up to 500 worker profiles and `filterWorkers()` filters them. Demo and live mode then behave the same, and the logic is unit-tested. This is fine for a Karachi-only marketplace of this size. Move filtering into SQL if the worker count grows past a few hundred.
17. **Lazy Sentry and map.** Sentry loads after first paint, and Leaflet loads only when the map is shown. The map is on by default on wide screens and behind a "Show map" button on phones. This keeps the main bundle about 86 KB gzipped for mobile Lighthouse.
18. **Sample phone numbers** use the unallocated `0399` prefix (`0399-00000NN`) so they cannot reach anyone.
19. **Supabase client is lazy-loaded.** `getSupabase()` dynamic-imports `supabase-js` (about 55 KB gzipped) the first time data or auth is needed, so the home page's first paint ships only React, the router and the page (89 KB gzipped).
20. **One sign-in flow for new and returning users.** Email OTP with `shouldCreateUser: true`. The account type (employer or worker) and name are sent as sign-up metadata and used only when the account is first created. The OTP request goes through `turnstile-verify` (Turnstile + 5 per 15 min rate limit). Code verification uses `supabase.auth.verifyOtp` directly; Supabase rate-limits verifications itself.
21. **Booking form is visible when signed out.** `/book/:id` renders for everyone, so visitors can see what a booking involves. Submitting asks them to sign in first, and only employer accounts can send a request (also enforced in `create_booking`).
22. **Security headers in `vercel.json`.** CSP allows only `self`, the Supabase project (HTTPS and WSS for Realtime), Sentry's ingest host, Cloudflare Turnstile (script, frame and connect) and OpenStreetMap tiles. `style-src` keeps `'unsafe-inline'` because Leaflet positions map tiles with inline styles; no inline scripts are used. Also `X-Frame-Options: DENY` plus `frame-ancestors 'none'`, two-year HSTS, `Referrer-Policy: strict-origin-when-cross-origin`, a Permissions-Policy that turns off camera, microphone, geolocation and payment, and `nosniff`. Hashed `/assets/*` files are cached for a year.
23. **Sentry source maps.** The build emits hidden source maps only when `SENTRY_AUTH_TOKEN` is set. No token was available, so no upload plugin was added and production builds ship no maps. To enable: add `@sentry/vite-plugin`, then set `SENTRY_AUTH_TOKEN` in Vercel. Breadcrumbs are recorded for auth, booking, review, complaint and admin actions (`breadcrumb()` in `src/lib/monitoring.ts`), with no personal data.
24. **`npm audit`** on 2026-12-09: 0 vulnerabilities.
25. **Seed script (`scripts/seed.ts`).** It uses the service role key from `.env.local` on a developer machine only. Sample users get fixed UUIDs, so re-runs find and update them instead of duplicating. Service areas and schedules are replaced, while profiles, bookings and reviews are upserted by id. Passwords come from `crypto.randomBytes(24)`; they are never printed or stored, and sample accounts are not meant to sign in. Errors print only the message. The admin is looked up by `ADMIN_EMAIL` (created with `ADMIN_PASSWORD` only if missing) and given `role = 'admin'`. It could not be run here (no service role key), so it is an owner step.
26. **Vercel.** Project `hire-at-home` (team `hamzaadvani2006-1055`, framework Vite), linked to the GitHub repo, so merges to `main` deploy production and PRs get previews. The public `VITE_*` values are stored as **Config** type for Production and Preview. The CLI flags `VITE_TURNSTILE_SITE_KEY` as credential-like, but a Turnstile *site* key is public by design. `vercel link` created a `.env.local` holding only a Vercel OIDC token; it stays git-ignored, and the duplicate `.gitignore` lines the CLI appended were reverted.

## Bugs found and fixed

1. **Profiles policy would fail for anonymous visitors.** The first draft of `profiles_select` ran a subquery on `bookings`, which anon has no privilege on, so the public worker directory would error with "permission denied". Fixed by moving the check into the security-definer helper `shares_booking_with()`.
2. **One-letter names would block sign-up.** `handle_new_user` copied any `full_name`, but the new length check needs 2 to 80 characters. Names shorter than 2 are now stored as NULL.
3. **Vitest did not exit after the DB tests.** The PGlite instance kept the worker alive. Fixed with `afterAll(() => db.close())`.
4. **Quick filter changes on /search overwrote each other.** Found by a flaky E2E run: unticking a zone and then ticking "Available now only" straight after lost one of the two changes. Each update merged into the filters captured at the last render. Fixed by using the functional form of `setSearchParams`, so every change builds on the latest URL. The test passed 50 of 50 repeated runs afterwards.
5. **Sentry bloated the main bundle** (118 KB gzipped). Fixed by loading Sentry with a dynamic import after first paint, with a small queue for early events (86 KB).
6. **Search checkbox snapped back in CI.** The first fix for bug 4 was not enough. CI (a faster machine) still failed: "clicking the checkbox did not change its state". React Router applies navigations asynchronously, so a checkbox controlled straight from the URL was reset by React before the new URL arrived. Filters now live in local state that writes through to the URL, and re-sync only when the URL changes from outside (back button, home-page links). A new E2E test covers that path.
7. **Adding auth pulled supabase-js into the main bundle** (145 KB gzipped). Fixed with the lazy client (decision 19): back to 89 KB.
8. **The Turnstile E2E check could not find the widget's iframe.** Cloudflare now renders the widget inside a closed shadow root. The test asserts on the widget's hidden `cf-turnstile-response` input and the challenges.cloudflare.com frame instead.
9. **Playwright web server would not start after setting `webServer.env`.** That option replaces the whole environment (PATH included) instead of merging. Fixed by spreading `process.env` first.
10. **Map crash when leaving search (found by Playwright against production).** Clicking a worker while the map was still fitting its bounds logged `Cannot read properties of undefined (reading '_leaflet_pos')`: Leaflet's zoom-transition handler ran after the map had been removed. Locally the timing never lined up; it showed up on production. Fixed by calling `stop()` and `off()` before `remove()`, and by not animating the programmatic `fitBounds`/`setView`. Verified with 162 repeated search and profile runs.
11. **Layout shift on /search (Lighthouse CLS 0.226).** While a lazy route loaded, the small Suspense spinner let the footer sit high on the screen; the page then pushed it down. `main` now has `min-height: 100svh`, so the footer always starts below the fold. Measured CLS afterwards: 0.000 on home, search and profile.
12. **"Process from config.webServer was not able to start" (recurring locally).** The Playwright web server runs `npm run build`, which runs `tsc -b`, and that type-checks `tests/e2e` too. A scratch spec with a type error therefore failed the build, and Playwright only reported the generic message. Run with `DEBUG=pw:webserver` to see the real error.

## Unconfirmed items (owner to confirm)

- **Not seeded (unconfirmed places):** Tempis, Jabar, Potential Akai Restaurant. Add them through /admin, Areas tab, once confirmed.
- **Spelling to check:** Sulzia Bazaar, Manakwara, Pintura. Also Shoba Bazaar, Gulshan-e-Nepal and Teen Kati Padi, whose exact locations could not be confirmed.
- **Likely duplicates kept as given:** Naazimabad and Nazimabad, Keamari and Kemari, Defence and DHA. All were in the brief, so all are seeded. Merge any duplicates through /admin.
- **Service list:** Ghar ka kaam, Driver, Repairs, Cook, Nanny, and "Dukan/Office" (a default for shop and office help). The owner must confirm.
- **Zone placement** of each area (see decision 14).

## Prototype gap analysis (2026-12-14)

Source of truth: `docs/UIUX_Prototype.pdf` (v1.0, 10 pages). It replaces the earlier Design Guide (teal/amber, Caladea). Inventory of `main` at `b8b001a`, checked against the prototype and the brief:

| Area | Exists | Gap |
|---|---|---|
| Design system | Teal/amber tokens, Caladea/Carlito | Inter; prototype palette (#0F766E, #14B8A6, #2563EB, #0F172A, #F59E0B, #F8FAFC); status chips; Decline button |
| Nav | Find workers, Requests, Help, Account | Find workers, How it works, For workers, Safety, Log in, Sign up; tab bar Home/Search/Bookings/Profile |
| Landing | Hero, categories, top workers | Prototype copy, service+area bar, popular chips, category counts from DB, "Why families trust us" |
| Categories | 6 (`services`) | 14 with icon key and active flag |
| Search | Service/zone/area/rating/available filters, map | Category checkboxes, rating 4.5+/4.0+, experience, Monday/Weekends, removable chips, sort by reviews, "N maids in area", day chips, favourite heart |
| Worker profile | Bio, availability, reviews | Slug URL, part/full time, experience, skills, languages, shift, month calendar, rating bars, masked contact box, report/block |
| Booking | Single form | 3 steps with progress, slot grid, duration, summary, status timeline, unlocked contact |
| Household dashboard | Booking cards, rehire | Sidebar, 4 summary cards, table with tabs and masked contact, favourites row |
| Worker dashboard | Requests, settings | `/worker/requests`, sidebar, week grid, next job, stats |
| Reviews | Two-sided, stars + comment | Tags, tag counts, household rating |
| Admin | Dashboard, reports, reviews, users, bookings, activity, settings | Workers tab (verify phone, hide, is_sample), categories CRUD, sample-data toggle and removal |
| Data | 15 sample workers | ~60 workers, ~80 reviews |

### Decisions for this phase

27. **Categories reuse the `services` table.** It already has slug and name, and every foreign key points at it. A migration adds `icon_key`, `is_active` and `sort_order`, renames the six old rows in place and adds eight more. Mapping of the earlier list: Ghar ka kaam → Maid, Driver → Driver, Repairs → Skilled, Cook → Cook, Nanny → Nanny, Dukan/Office → Cleaner (the closest fit; shop and office help is mostly cleaning). No old names remain as separate rows.
28. **"Phone verified" means an admin checked it.** Sign-in is by email OTP, so the app cannot claim phone OTP. The badge appears only when `worker_profiles.phone_verified` is true, and only an admin can set it. "Employer confirmed" is counted from distinct employers with a completed booking, never typed in.
29. **Reports reuse `complaints`.** It already has `target_type`/`target_id`, a status workflow and admin resolution. Reporting a profile adds the target type `worker`.
30. **No staged merge conflict.** The brief asks for one resolved merge conflict in history. One will be resolved and described in a PR only if it happens for real; creating one on purpose would misrepresent the history.
31. **Teammate work.** Taha Khurram has Write access but no branches, commits or PRs (checked 2026-12-14). Nothing is written under his name. Branches below marked *Taha* are reserved for him; if he has not opened them, Hamza's branch does the work and REPORT.md says so.

32. **Body text is 14px below 1024px, 13px on desktop.** The prototype's 13px body is drawn at desktop width; on phones 13px fails comfortable reading for many users, so the tokens step up one pixel. Display (30 Bold) and Heading (18 Semibold) follow the prototype exactly.
33. **Inter is self-hosted** (`@fontsource-variable/inter`, OFL-1.1) so the CSP keeps `font-src 'self'` and no request goes to a font CDN. Icons come from `lucide-react` (ISC), tree-shaken per icon.
34. **Prototype URLs, old links kept.** Search reads `?category=` (prototype) and still accepts `?service=`. Sign-up is `/signin?mode=signup`, with `&role=worker` preselecting Worker. `/worker/requests` is the worker's home; it shows the shared dashboard until `feat/ui-dashboards` lands.

35. **Search filters as in the prototype.** Several categories can be ticked at once (`?category=maid,cook`). Rating offers 4.5+ and 4.0+. Experience offers 1+, 2+ and 5+ years. "Monday" means the worker has Monday hours; "Weekends" means Saturday or Sunday. Every active filter shows as a removable chip.
36. **"Report", not "Report or block".** Report uses `report_worker` and reaches the admin Reports queue. Blocking needs a table, RLS and filtering in every list, which no migration provides yet, so no Block button is shown. A button that only hid the worker in one browser would claim more than it does. Listed as a gap in REPORT.md.
37. **Every published review shows "Confirmed employer".** `submit_review` only accepts reviews for completed bookings, so each review's author is a household that actually booked the worker.
38. **The month calendar uses Karachi dates** (`Asia/Karachi`) for today and for booked days, whatever the browser's time zone. Booked days come from `worker_busy_slots` (accepted bookings, times only). The calendar shows the current month and the next two.

39. **Booking slots are generated, not typed.** Start times are hourly inside the worker's weekly windows, and only where the whole job fits. A slot is disabled (struck through) if it overlaps an accepted booking or starts within 2 hours. Durations are 2, 3, 4, 6 or 8 hours (the server accepts 1 to 12). `create_booking` still rejects overlaps on its own, so the UI check is only a convenience.
40. **"Reminder the evening before" is not a notification.** The app has no SMS or email sender for reminders. The prototype's reminder will be an *Add to calendar* file (.ics) with an alarm the evening before, offered on accepted bookings in the dashboard PR. Nothing claims a message will be sent.

41. **Workers do not get the household's phone.** `booking_contact_phone` returns only the worker's number to the booking's household while it is accepted (and the brief says to keep it unchanged). The worker's next-job card therefore says the household will contact them. Nothing pretends otherwise.
42. **Household rating is shown to workers on each request** (`household_rating`), so they can judge a household before accepting. Households see their own rating on the dashboard.
43. **Review tags follow the direction of the review.** Households pick from Punctual / Careful / Clean work / Friendly; workers pick from Clear instructions / Respectful / On time / Safe home. There are at most 4. `submit_review` rejects tags from the other list.

44. **Admin tabs follow the prototype order:** Overview, Users, Workers, Bookings, Reviews, Reports, Categories and areas, Sample data, Activity log. `/admin/settings` still works for old links.
45. **Every admin change is logged.**
    - Worker flags go through `admin_set_worker_flags`, which logs each flag that changed.
    - Category and area edits are plain table updates (RLS: admins only), and the `services_audit` / `areas_audit` triggers write the log row.
    - Sample visibility and removal are RPCs that log.
46. **Removing sample data deletes profiles, not sign-in records.** `admin_remove_sample_data` runs as the database and cannot reach Supabase Auth. Deleting the matching auth users needs the service key, so it stays in `backend/scripts/seed.ts --remove`, run by the project owner. The admin page says exactly this.

### Branch ownership

| Branch | Owner |
|---|---|
| `docs/prototype-gap-analysis` | Hamza |
| `feat/data-categories-sample` | Hamza |
| `feat/ui-prototype-theme` | Hamza |
| `feat/ui-search-profile` | Hamza |
| `feat/ui-booking-steps` | Hamza |
| `feat/ui-dashboards` | Hamza |
| `feat/admin-workers-categories` | Hamza |
| `test/e2e-prototype-flows` | Taha (reserved) |
| `docs/readme-final` | Taha (reserved) |
