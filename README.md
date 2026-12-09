# HireAtHome

[![CI](https://github.com/Hamza-Advani/Hire-At-Home/actions/workflows/ci.yml/badge.svg)](https://github.com/Hamza-Advani/Hire-At-Home/actions/workflows/ci.yml)

Book trusted home workers in **Karachi**: cooks, drivers, nannies, repair workers, house help, and shop or office helpers. Employers search by zone and area, compare ratings and availability, and send a booking request. A worker's phone number is shared only after they accept.

A semester project for **CS-102 Web Technologies**, GU-Tech (Al-Ghazali University).

- **Live site:** https://hire-at-home.vercel.app
- **Repository:** https://github.com/Hamza-Advani/Hire-At-Home
- **Owner's GitHub profile:** https://github.com/Hamza-Advani

> **Sample data notice.** Worker profiles and reviews marked **Sample** are fictional. They use fake `0399` phone numbers and `example.com` emails, and are removed before real users join (`supabase/scripts/remove_sample_data.sql`).

## Team

| Name | Role | GitHub |
| --- | --- | --- |
| Hamza Advani | Owner | [Hamza-Advani](https://github.com/Hamza-Advani) |
| Muhammad Hamza | Team member | |
| Taha Khurram | Collaborator | [tahakhurram707889](https://github.com/tahakhurram707889) |
| Muhammad Umair Khan | Instructor | [UmairKhan13](https://github.com/UmairKhan13) |

## Features

1. Email one-time-code sign-in with roles: employer, worker, admin.
2. Worker profiles: services, Karachi areas covered, hourly rate, bio, rating.
3. Search by service, zone, area, rate and "available now", with a map (Leaflet + OpenStreetMap).
4. Booking requests: requested → accepted / declined → completed (or cancelled).
5. Phone privacy: an employer sees the worker's number only after the worker accepts (`booking_contact_phone()`).
6. Rehire and favourites from the hiring history.
7. Availability toggle and weekly schedule.
8. Two-sided reviews after a completed booking.
9. Complaints with admin resolution.
10. WhatsApp support link (+92 309 2827646).
11. Admin panel `/admin`: complaints, areas, services, user roles, bookings. Others get a 403 page.
12. Privacy and terms pages (drafts for the owner to review).
13. Mobile-first, accessible UI with loading, empty and error states.
14. Error monitoring with Sentry; Cloudflare Turnstile and rate limits on sign-in, bookings, reviews and complaints.

## Tech stack

React 19 + Vite + React Router · plain CSS with design tokens · Supabase (Postgres, Auth, Row Level Security, Edge Functions) · Leaflet + OpenStreetMap · Cloudflare Turnstile · Sentry · Resend (SMTP) · Vitest, PGlite and Playwright · GitHub Actions · Vercel.

## Folder structure

```
src/
  pages/        one file per route (Home, Search, WorkerProfile, BookingRequest, Dashboard, Complaints, Admin, SignIn, Legal)
  components/   layout, cards, map, Turnstile, auth guard, dashboard parts
  lib/          data access, validation, auth, SEO, monitoring, helpers
  data/         Karachi zones and areas, services, sample data, legal drafts
  styles/       tokens.css and global.css
supabase/
  migrations/   numbered SQL migrations (schema, RLS, functions)
  functions/    turnstile-verify Edge Function
  tests/        SQL RLS checks for the live database
  templates/    OTP email template
scripts/        seed.ts (sample data and admin), legal-md.ts
tests/
  unit/         Vitest unit tests
  db/           RLS tests on an in-memory Postgres (PGlite)
  e2e/          Playwright tests
```

## Run locally

Requires Node 24.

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

Run `npm run seed` with `ADMIN_EMAIL` set. Then sign in at `/signin` with that email address: no password is needed, because a one-time code is emailed to you. The **Admin** link appears in the header.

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
