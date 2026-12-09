# HireAtHome · Karachi home services

[![CI](https://github.com/Hamza-Advani/Hire-At-Home/actions/workflows/ci.yml/badge.svg)](https://github.com/Hamza-Advani/Hire-At-Home/actions/workflows/ci.yml)

## SEO

- Every page sets its own `<title>`, meta description, canonical URL and Open Graph / Twitter tags through `usePageMeta()` (`src/lib/seo.ts`). Private pages (dashboard, admin, booking form, 404) are `noindex`; `robots.txt` also blocks `/signin`.
- `public/robots.txt` allows the public pages, blocks private routes and links the sitemap.
- `public/sitemap.xml` lists the home, search, complaints, privacy and terms pages and the sample worker profiles. Regenerate it when real workers join.
- **Google Search Console:** in Search Console choose "URL prefix" → "HTML tag", copy only the `content` value, and set it as `VITE_GOOGLE_SITE_VERIFICATION` in Vercel (Production). The build then injects `<meta name="google-site-verification">`. Redeploy, click Verify, and submit `https://hire-at-home.vercel.app/sitemap.xml`.
- `index.html` has default Open Graph tags and an `og-image.svg` for link previews on WhatsApp and social media.
- Mobile Lighthouse SEO score: 100 on home and search (see REPORT.md).
