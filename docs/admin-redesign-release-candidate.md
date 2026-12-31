# Admin Redesign Release Candidate

Status: Product Owner approved for restricted production release; Vercel production deployment is pending because Vercel project access is unavailable in this environment.

Release commit: `a731c5a16b837a41f51d722098bdd6e0bf5c0dc2` on `main`.

## Scope

This candidate contains the route-scoped Admin redesign corrections in `UserDetail.tsx`, the Orders/Finance presentation pass, and focused read-only regression coverage in `tests/playwright/admin-redesign-readonly.spec.ts`. Customer addresses and order customer specifications are rendered as labelled information instead of raw JSON. Orders, Order Details and Finance query/case views are now included in the visual redesign scope; their existing workflows, permissions and financial safeguards remain unchanged. The redesigned Orders listing uses explicit View Order actions, while status management is confirmed from Order Details. Product Performance, User Details and Section Details receive mobile overflow assertions.

The Dashboard command-centre package adds a marketplace overview hero, contextual quick actions, a compact attention queue and a verified marketplace-pulse panel while retaining existing revision, activity, curation and scoring data sources.

## Verification

- `npm run build`: passed.
- Redesign enabled (`VITE_ADMIN_REDESIGN_ENABLED=true`): focused route-isolation and responsive checks passed.
- Redesign disabled (`VITE_ADMIN_REDESIGN_ENABLED=false`): rollback shell checks passed.
- Dashboard desktop and mobile overflow checks: passed locally.
- Screenshots are written to a local temporary directory only and are not part of the release candidate.

## Release controls

Set `VITE_ADMIN_REDESIGN_ENABLED=true` only in the Vercel **Production** environment for the approved `main` deployment. Keep Preview and Development values explicit and separate. Promote the exact `main` commit through the existing Vercel workflow; rollback by restoring the prior deployment or setting the Production flag to `false` and redeploying the prior known-good commit.

Current deployment status: GitHub `main` is pushed and clean; no Vercel deployment was initiated or verified from this environment because the Vercel CLI/project credentials are unavailable. Manual release steps are required: open the linked Vercel project, set the Production environment variable, redeploy commit `a731c5a16b837a41f51d722098bdd6e0bf5c0dc2`, then run the focused authenticated read-only suite against the deployment URL.
