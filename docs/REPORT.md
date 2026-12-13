**Live site: https://hire-at-home.vercel.app**

# HireAtHome: completion report

- **Repository:** https://github.com/Hamza-Advani/Hire-At-Home
- **Owner profile:** https://github.com/Hamza-Advani
- **Date:** 9 December 2026 (deadline 13 December 2026)
- **Current state:** the full frontend, database schema, security rules, Edge Function and tests are done and merged. The live site runs in **demo mode** (sample workers, read-only) until the owner finishes the Supabase steps below. Those steps need credentials that were not available here.

## Merged pull requests

| PR | Title |
| --- | --- |
| [#1](https://github.com/Hamza-Advani/Hire-At-Home/pull/1) | chore: scaffold project, tooling and CI |
| [#2](https://github.com/Hamza-Advani/Hire-At-Home/pull/2) | feat(db): schema, reference data, RLS and business-rule functions |
| [#3](https://github.com/Hamza-Advani/Hire-At-Home/pull/3) | feat(auth): Supabase auth config and turnstile-verify Edge Function |
| [#4](https://github.com/Hamza-Advani/Hire-At-Home/pull/4) | feat(ui): design system, layout, home page and WhatsApp contact |
| [#5](https://github.com/Hamza-Advani/Hire-At-Home/pull/5) | feat(search): worker search with filters, map and sample data |
| [#6](https://github.com/Hamza-Advani/Hire-At-Home/pull/6) | feat(profile): public worker profile with availability and reviews |
| [#7](https://github.com/Hamza-Advani/Hire-At-Home/pull/7) | feat(auth): email OTP sign-in with Turnstile, roles and route guard |
| [#8](https://github.com/Hamza-Advani/Hire-At-Home/pull/8) | feat(booking): booking request flow with Turnstile and rate limit |
| [#9](https://github.com/Hamza-Advani/Hire-At-Home/pull/9) | feat(dashboard): employer and worker dashboards with reviews, rehire and schedule |
| [#10](https://github.com/Hamza-Advani/Hire-At-Home/pull/10) | feat(admin): complaints page and admin panel |
| [#11](https://github.com/Hamza-Advani/Hire-At-Home/pull/11) | feat(legal): privacy and terms drafts, robots.txt and sitemap |
| [#12](https://github.com/Hamza-Advani/Hire-At-Home/pull/12) | chore(security): CSP and security headers in vercel.json |
| [#13](https://github.com/Hamza-Advani/Hire-At-Home/pull/13) | feat(seed): idempotent sample data and admin seed script |
| [#14](https://github.com/Hamza-Advani/Hire-At-Home/pull/14) | fix(map): stop Leaflet animations before unmounting |
| [#15](https://github.com/Hamza-Advani/Hire-At-Home/pull/15) | fix(perf): stop footer layout shift while routes load |
| [#16](https://github.com/Hamza-Advani/Hire-At-Home/pull/16) | docs: project README |
| [#17](https://github.com/Hamza-Advani/Hire-At-Home/pull/17) | docs: README SEO section and CI badge |
| [#18](https://github.com/Hamza-Advani/Hire-At-Home/pull/18) | perf: start Sentry after page load to cut blocking time |

18 pull requests, all merged through PRs (no direct pushes to `main`), each with green CI. #17 had a real merge conflict, resolved and described in its PR body (see "Git journey").

## Results

| Check | Result |
| --- | --- |
| CI (GitHub Actions: lint, typecheck, unit + RLS tests, build, Playwright) | Green on every merged PR and on `main`, e.g. [latest run](https://github.com/Hamza-Advani/Hire-At-Home/actions/runs/48245431520) |
| Unit + database tests (Vitest) | **97/97 passed**: 36 RLS tests on an in-memory Postgres (PGlite), plus 61 unit tests (validation 12, rating 6, phone masking 5, zones 5, search 5, availability 4, reference data 5, Edge Function 8, mapping 3, sample data 4, legal 3, admin 1) |
| Playwright, local (mobile Pixel 7 + desktop Chrome) | **54 passed, 2 skipped** (the security-header test runs only against Vercel) |
| Playwright, **production** | **56/56 passed** against https://hire-at-home.vercel.app, including the security headers |
| `npm audit` | **0 vulnerabilities** |
| HTTP | `200` for `/`, `/search`, `/workers/:id`, `/privacy`, `/robots.txt`, `/sitemap.xml` |
| Security headers (live) | CSP, `X-Frame-Options: DENY`, HSTS (2 years), `Referrer-Policy: strict-origin-when-cross-origin`, Permissions-Policy, nosniff |
| Main bundle | 89 KB gzipped. Supabase, Sentry, Leaflet and each page load lazily. |

### Lighthouse (mobile, production)

Run locally with Lighthouse CLI (mobile form factor, simulated slow 4G). This machine's Lighthouse **benchmark index is about 410**. The default 4× CPU slowdown assumes a desktop around 1500, so on this machine it acts like a much slower phone than Lighthouse intends. Both settings are shown; each row has several runs. PageSpeed Insights could not be used because its anonymous daily quota was used up.

| Page | Performance (CPU calibrated, 1.1×) | Performance (default 4×) | Accessibility | Best practices | SEO | CLS |
| --- | --- | --- | --- | --- | --- | --- |
| Home `/` | **100, 100** | 72, 86, 90 | 100 | 100 | 100 | 0 |
| Search `/search` | **100, 97, 100** | 79 | 100 | 100 | 100 | 0 |

The **≥ 85 target is met** with calibrated throttling, and on home also with the default setting in 2 of 3 runs. Two fixes came out of these runs: footer layout shift (CLS 0.226 → 0, #15) and Sentry starting after load (#18). The owner can re-check from a faster machine or at https://pagespeed.web.dev.

## Feature checklist

| # | Feature | Status |
| --- | --- | --- |
| 1 | Auth with roles (email OTP; employer, worker, admin) | Done (#3, #7). **Live once Supabase steps 1–6 are done** |
| 2 | Worker profile (services, areas, rate, bio, rating) | Done (#6, #9) |
| 3 | Search with filters and map (Leaflet + OSM) | Done, live (#5) |
| 4 | Booking status flow (requested → accepted / declined → completed / cancelled) | Done (#2, #8, #9) |
| 5 | Phone privacy via `booking_contact_phone()` | Done, RLS-tested (#2, #9) |
| 6 | Rehire and favourites (`hiring_history` view) | Done (#2, #9) |
| 7 | Availability toggle and weekly schedule | Done (#6, #9) |
| 8 | Two-sided reviews and the rating trigger | Done (#2, #9) |
| 9 | Complaints with admin resolution | Done (#10) |
| 10 | WhatsApp link (wa.me/923092827646) on worker and home pages | Done, live (#4) |
| 11 | `/admin` tabs (complaints, areas, services, users and roles, bookings) and the 403 page | Done (#10) |
| 12 | Pages: home, search, profile, booking, dashboards, complaints, sign-in, admin, privacy, terms | Done, live |
| 13 | Mobile-first, accessible UI with one primary colour | Done. Lighthouse accessibility 100 |
| 14 | Error handling: Sentry, loading, empty and error states | Done. Sentry is live with breadcrumbs |
| – | Turnstile on sign-in, booking, review and complaint; rate limits (OTP 5/15 min, bookings 10/h, complaints 5/h, reviews 10/h) | Done in the Edge Function and DB (#3). **Needs deploy (step 5)** |
| – | Seed script (12 workers, 10 reviews, admin role) | Done (#13). **Needs a run (step 7)** |
| – | SEO: titles and descriptions, Open Graph, robots, sitemap, Search Console placeholder | Done (#11, #17) |
| – | Privacy and terms drafts ("Draft, owner to review") | Done (#11) |
| – | Security headers and CSP | Done, live (#12) |

## Blockers and owner steps (in order)

The Supabase CLI here was **not logged in**, and there was **no `.env.local` with secrets** (the only `.env.local` now is the one `vercel link` created, holding a Vercel OIDC token). Nothing below could be done without them. Run these in the project folder:

1. **Create `.env.local`** from `.env.example` and fill in `VITE_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `TURNSTILE_SECRET_KEY`, `RESEND_API_KEY`, `ADMIN_EMAIL` and `ADMIN_PASSWORD`. Keep the existing `VERCEL_OIDC_TOKEN` line. Never commit this file.
2. `npx supabase login`, then `npx supabase link --project-ref oqxhsgziaokbrtztruha`
3. `npx supabase db push`: applies the 4 migrations. They are additive: `IF NOT EXISTS`, `NOT VALID` checks, and existing rows are kept.
4. `npx supabase secrets set --env-file .env.local`, which sets `TURNSTILE_SECRET_KEY`, `RESEND_API_KEY` and optionally `ALLOWED_ORIGINS`.
5. `npx supabase functions deploy turnstile-verify`
6. `npx supabase config push`: **review the diff it prints** before confirming. It sets email OTP, phone off, confirmations on, Resend SMTP, the OTP template, `site_url = https://hire-at-home.vercel.app` and redirect URLs.
7. `npm run seed`: sample data and the admin role for `ADMIN_EMAIL`. It is safe to run twice.
8. Supabase SQL editor: run `supabase/tests/rls_checks.sql`. It checks the live RLS and rolls back.
9. In Vercel, add **`VITE_SUPABASE_PUBLISHABLE_KEY`** (Production and Preview, type Config), then redeploy. The site leaves demo mode and sign-in turns on.
10. Sign in at `/signin` with the `ADMIN_EMAIL` address: a code is emailed, and no password is needed. Check that **Admin** shows in the header.
11. Confirm the items under "Unconfirmed items" in DEV_LOG.md: the service list, the spelling of some areas, likely duplicate areas, and the three unseeded places (Tempis, Jabar, Potential Akai Restaurant).
12. Review the **privacy and terms drafts** (`PRIVACY.md`, `TERMS.md`, generated from `src/data/legal.ts`).
13. Optional: rotate the Turnstile secret if it was ever shared. Add `VITE_GOOGLE_SITE_VERIFICATION` for Search Console and submit the sitemap. Add `SENTRY_AUTH_TOKEN` plus `@sentry/vite-plugin` for source maps.
14. Before real users join: run `supabase/scripts/remove_sample_data.sql`.

## Git journey

- Work went through **feature branches** (`feat/*`, `fix/*`, `chore/*`, `docs/*`) with small commits, one topic per PR. Every PR had a what/why/how-to-test body, and the PR and issue templates live in `.github/`.
- **CI gated every merge**: no PR merged with failing checks. CI caught a real bug once: a search checkbox race that only showed on the faster CI machine (fixed in #7, DEV_LOG bug 6).
- **Merge conflict:** #16 (`docs/readme`) and #17 (`docs/readme-seo`) both branched from `ce434e4` and both rewrote the README's title lines. After #16 merged, GitHub marked #17 `CONFLICTING`. It was resolved by merging `main` into the branch: main's README was kept, the CI badge placed under the title, and the SEO section moved to the end. #17 was merged with a merge commit so the resolution stays in history (`5445872`).
- **Testing against production found 2 more bugs**: a Leaflet teardown race (#14) and footer layout shift (#15). Both are fixed and logged in DEV_LOG.
- Commits carry `Co-Authored-By: Claude Opus 5.5` and the Claude session trailer. The brief asked for "Claude Haiku 5.5", but the work was done by Opus 5.5, so the accurate model name is used (DEV_LOG decision 4).
- Team: Hamza Advani (owner), Muhammad Hamza, Taha Khurram (collaborator, write access), instructor Muhammad Umair Khan.

## Where to look

- `DEV_LOG.md`: environment check, 26 decisions, 12 bugs found and fixed, unconfirmed items.
- `README.md`: setup, environment variable names, tests, admin sign-in, SEO.
