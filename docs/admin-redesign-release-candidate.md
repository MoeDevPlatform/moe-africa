# Admin Redesign Release Candidate

Status: preview-only; Product Owner visual acceptance and production approval are pending.

## Scope

This candidate contains the route-scoped Admin redesign corrections in `UserDetail.tsx` and the focused read-only regression coverage in `tests/playwright/admin-redesign-readonly.spec.ts`. Customer addresses are rendered as labelled fields instead of raw JSON. Finance query views, Order Details and Finance case routes remain held outside the redesign. Product Performance, User Details and Section Details receive mobile overflow assertions.

## Verification

- `npm run build`: passed.
- Redesign enabled (`VITE_ADMIN_REDESIGN_ENABLED=true`): focused route-isolation and responsive checks passed.
- Redesign disabled (`VITE_ADMIN_REDESIGN_ENABLED=false`): rollback shell checks passed.
- Screenshots are written to a local temporary directory only and are not part of the release candidate.

## Release controls

Keep `VITE_ADMIN_REDESIGN_ENABLED=false` in production until visual acceptance. Enable it only in a protected Vercel preview for review. Promote the exact approved commit through the existing Vercel workflow; rollback by restoring the prior deployment or disabling the flag and redeploying.
