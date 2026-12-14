# HireAtHome

[![CI](https://github.com/Hamza-Advani/Hire-At-Home/actions/workflows/ci.yml/badge.svg)](https://github.com/Hamza-Advani/Hire-At-Home/actions/workflows/ci.yml)

Book trusted home workers in **Karachi** across 14 categories: maids, drivers, cooks, nannies, cleaners, gardeners, laundry, elder care, electricians, plumbers, carpenters, painters, AC technicians and skilled handymen. Households search by area, compare ratings, reviews and availability, and send a booking request for a time slot. A worker's phone number is shared only after they accept.

A semester project for **CS-102 Web Technologies**, GU-Tech (Al-Ghazali University).

- **Live site:** https://hire-at-home.vercel.app
- **Repository:** https://github.com/Hamza-Advani/Hire-At-Home
- **Owner's GitHub profile:** https://github.com/Hamza-Advani

> **Sample data notice.** The 60 worker profiles, bookings and reviews marked **Sample** are fictional. They use fake `0399` phone numbers and `example.com` emails, and are removed before real users join. An admin can hide or remove them from the **Sample data** tab in `/admin`. The owner can also run `npm run seed -- --remove` (also deletes the sample sign-in accounts) or `backend/supabase/scripts/remove_sample_data.sql`.

## Team

| Name | Role | GitHub |
| --- | --- | --- |
| Hamza Advani | Owner | [Hamza-Advani](https://github.com/Hamza-Advani) |
| Muhammad Hamza | Team member | |
| Taha Khurram | Collaborator | [tahakhurram707889](https://github.com/tahakhurram707889) |
| Muhammad Umair Khan | Instructor | [UmairKhan13](https://github.com/UmairKhan13) |

## Features

1. **Sign-in** with an emailed one-time code (no password) and a role: household, worker or admin.
2. **Landing page** with quick search, popular categories, worker counts per category and top-rated workers.
3. **Search** by category, zone and area, minimum rating, experience, working days and "available now", with sorting and removable filter chips; map view with Leaflet + OpenStreetMap; save favourites.
4. **Worker profile**: about, skills, rates, month calendar and weekly hours, rating breakdown, tagged reviews, "Phone verified" and "Confirmed employer" badges, report a profile.
5. **Booking in three steps**: duration and an open time slot, then details, then a confirmation with a status timeline.
6. **Booking lifecycle** with coloured status: Pending → Accepted → Completed → Reviewed (or Declined / Cancelled).
7. **Phone privacy**: a household sees the worker's number only after the worker accepts (`booking_contact_phone()`). The number is never shown in search or on profiles.
8. **Household dashboard**: bookings table (All / Upcoming / Past), favourites, rehire, and an "Add to calendar" file with a reminder the evening before.
9. **Worker dashboard** (`/worker/requests`): new requests with accept / decline, next job, week view, availability and profile settings.
10. **Two-sided reviews** after a completed booking, with tags (e.g. Punctual, Clean work; Clear instructions, Respectful).
11. **Complaints** and reports, handled by an admin.
12. **Admin panel** `/admin`: Overview, Users, Workers, Bookings, Reviews, Reports, Categories and areas, Sample data, Activity log. Every admin action needs a reason and is written to the activity log. Everyone else gets a 403 page.
13. Privacy and terms pages (drafts for the owner to review).
14. Mobile-first, accessible UI (WCAG AA) with loading, empty and error states.
15. Security: Row Level Security on every table, Cloudflare Turnstile checked on the server, and rate limits on sign-in, bookings, reviews and complaints. Errors are reported to Sentry.

## Tech stack

React 19 + TypeScript + Vite + React Router · plain CSS with design tokens · Inter font and Lucide icons · Supabase (Postgres, Auth, Row Level Security, Edge Functions) · Leaflet + OpenStreetMap · Cloudflare Turnstile · Sentry · Resend (SMTP) · Vitest, PGlite and Playwright · GitHub Actions · Vercel.

## Folder structure

npm workspaces: `frontend` (the website) and `backend` (database, Edge Function, seed script).

```
frontend/
  src/pages/        one file per route; admin pages in pages/admin/
  src/components/   layout, cards, calendar, map, Turnstile, auth guard, dashboard parts
  src/lib/          data access, search, slots, validation, auth, SEO, monitoring
  src/data/         Karachi zones and areas, the 14 categories, legal drafts
  src/fixtures/     sample workers, bookings and reviews (also used by the seed script)
  src/styles/       tokens.css, global.css, prototype.css
  public/           robots.txt, sitemap.xml, icons
  tests/unit/       Vitest unit tests
  tests/e2e/        Playwright tests (fixtures build and a mocked backend)
backend/
  supabase/migrations/  numbered SQL migrations (schema, RLS, functions)
  supabase/functions/   turnstile-verify Edge Function
  supabase/scripts/     remove_sample_data.sql
  supabase/tests/       SQL RLS checks for the live database
  supabase/templates/   OTP email template
  scripts/seed.ts       sample data and the admin account
  tests/db/             RLS tests on an in-memory Postgres (PGlite)
docs/               DEV_LOG.md (decisions), REPORT.md, UI/UX prototype
```

## Run locally

Requires Node 22 or newer.

```bash
npm ci
cp .env.example .env.local   # then fill in the values
npm run dev                  # http://localhost:5173
```

Without `VITE_SUPABASE_PUBLISHABLE_KEY` the site runs in **demo mode**: it shows the bundled sample workers read-only and sign-in is switched off.

### Environment variables

Names only; values live in `.env.local` (never committed) and in Vercel / Supabase settings.

| Name | Where it is used |
| --- | --- |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` | Frontend (public) |
| `VITE_TURNSTILE_SITE_KEY` | Frontend (public) |
| `VITE_SENTRY_DSN` | Frontend (public) |
| `VITE_GOOGLE_SITE_VERIFICATION` | Optional, Search Console meta tag |
| `SUPABASE_SERVICE_ROLE_KEY` | Seed script only |
| `TURNSTILE_SECRET_KEY`, `RESEND_API_KEY`, `ALLOWED_ORIGINS` | Supabase secrets (Edge Function, SMTP) |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Seed script only |
| `SENTRY_AUTH_TOKEN` | Optional, source map upload at build time |

### Database and backend

```bash
npx supabase login
npx supabase link --project-ref oqxhsgziaokbrtztruha
npx supabase db push                          # apply migrations
npx supabase secrets set --env-file .env.local
npx supabase functions deploy turnstile-verify
npm run seed                                  # sample data + admin role
```

### Admin sign-in

1. In `backend/.env.local`, set `ADMIN_EMAIL` to the admin's email address. `ADMIN_PASSWORD` is needed only the first time, to create the account; it is never used to sign in on the site.
2. Run `npm run seed`. It gives that account the admin role.
3. Open `/signin`, enter the same email address and type the one-time code that is emailed to you.
4. Your name in the header now opens the admin panel (`/admin`). Other accounts get a 403 page there, and the database refuses admin actions from them as well.

## Tests

```bash
npm run lint
npm run typecheck
npm test            # unit + RLS tests (Vitest, PGlite)
npm run test:e2e    # Playwright, mobile and desktop Chrome
PLAYWRIGHT_BASE_URL=https://hire-at-home.vercel.app npm run test:e2e   # against production
```

CI (`.github/workflows/ci.yml`) runs all of these on every pull request.

## SEO

- Every page sets its own `<title>`, meta description, canonical URL and Open Graph / Twitter tags through `usePageMeta()` (`src/lib/seo.ts`). Private pages (dashboard, admin, booking form, 404) are `noindex`; `robots.txt` also blocks `/signin`.
- `public/robots.txt` allows the public pages, blocks private routes and links the sitemap.
- `public/sitemap.xml` lists the home, search, complaints, privacy and terms pages and the sample worker profiles. Regenerate it when real workers join.
- **Google Search Console:** in Search Console choose "URL prefix" → "HTML tag", copy only the `content` value, and set it as `VITE_GOOGLE_SITE_VERIFICATION` in Vercel (Production). The build then injects `<meta name="google-site-verification">`. Redeploy, click Verify, and submit `https://hire-at-home.vercel.app/sitemap.xml`.
- `index.html` has default Open Graph tags and an `og-image.svg` for link previews on WhatsApp and social media.
- Mobile Lighthouse SEO score: 100 on home and search (see REPORT.md).
