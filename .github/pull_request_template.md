## What

<!-- One or two sentences on what this PR changes. -->

## Why

<!-- The problem or requirement this solves. -->

## How to test

1. `npm ci`
2. `npm run lint && npm run typecheck && npm test`
3. `npm run test:e2e`
4. Manual steps, if any:

## Checklist

- [ ] No secrets or `.env.local` values in the diff
- [ ] New inputs are validated on the client and in the database
- [ ] New tables have RLS enabled with tests
- [ ] DEV_LOG.md updated for decisions or bugs
