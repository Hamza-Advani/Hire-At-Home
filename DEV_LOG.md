# HireAtHome development log

Running log of decisions, bugs and open questions. Newest entries are added
under the relevant section. Dates are Pakistan time (PKT).

## Environment check (2026-12-09)

| Check | Result |
| --- | --- |
| `gh auth status` | Logged in as `Hamza-Advani` (scopes: repo, workflow, gist, read:org) |
| `vercel whoami` | Logged in as `hamzaadvani2006-1055` |
| `supabase projects list` | **Blocked.** Supabase CLI not installed globally; `npx supabase` (v3.5.0) works but reports `AccessTokenRequiredError` (not logged in, no `SUPABASE_ACCESS_TOKEN`). |
| `.env.local` | **Not present** in the project folder. No secrets were available, so nothing secret was read or printed. |
| Docker / psql | Not installed, so no local Supabase stack. RLS is tested with PGlite (Postgres compiled to WASM) instead. |
| Repository | `main` held only a README. Ruleset `main-protection` requires a PR (0 approvals), blocks force-push and deletion. |

## Decisions

1. **Branch flow.** Every change goes through a `feat/`, `fix/`, `chore/`, `test/` or `docs/` branch and a PR. No direct pushes to `main`.
2. **Stack versions.** Vite 8, React 19, React Router 8, TypeScript 7, oxlint (the current Vite template's linter), Vitest 5, Playwright 1.65.
3. **CI Turnstile key.** CI and local E2E use Cloudflare's documented always-pass test site key `1x00000000000000000000AA`, so tests do not depend on the real widget's allowed hostnames. Production uses the real site key from env.
4. **Commit trailer model name.** The brief asked for a `Claude Haiku 5.5` co-author trailer, but the session actually ran on Claude Opus 5.5. Commits use the accurate model name, plus the requested `Claude-Session` line, so the attribution stays truthful.

## Bugs found and fixed

_None yet._

## Unconfirmed items (owner to confirm)

_Added as work progresses._
