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

## Test Orders and Document Verification extension (2026-12-31)

The current uncommitted development pass extends the route allowlist to `/admin/test-orders` and `/admin/verification` only. Test Orders uses a simulator-labelled dialog/list presentation over the existing handlers; Verification uses the existing review sheet and transparent missing-file state. Custom Orders and Disputes remain excluded, and no backend, permission, storage or business-rule changes were made.

Focused local checks passed with the redesign enabled on `http://127.0.0.1:8080` against the hosted API, including desktop/mobile rendering, Test Orders create-dialog cancellation, Verification review-sheet cancellation and 390px overflow. The endpoint limitations and missing-document storage issue remain open. These changes are not committed, pushed or deployed; the release candidate document must be updated with the eventual commit before any release promotion.

The latest focused correction adds Verification summary counts, explicit attached/unavailable file status, 10/20/50 pagination controls and an isolated 404 response check for the unavailable-file alert. It does not restore storage, alter review status or change simulator behavior.

## Final closure pass (2026-12-31)

Added `AdminContextBack` for deterministic detail-page fallbacks and reused it in User, Artisan, Product and Section details. The simulator fixture now runs in the existing isolated mock-auth mode and passes its record-specific drawer assertions. Current flag-off rollback also passes against a temporary local Vite instance using mock auth; the temporary server was stopped and the supported 8080 instance was not changed.

Current evidence: `npm run build` PASS; `git diff --check` PASS; simulator UI fixture PASS with `PLAYWRIGHT_MOCK_AUTH=1`; flag-disabled shell regression PASS with the same isolated mode. Live authenticated regression remains dependent on the supported 8080 origin and authorised credentials. No production or hosted mutation was attempted.

The consolidated usability pass also includes Custom Orders and Disputes in the route allowlist, adds category-to-product context, removes ordinary user-facing section keys and adds deterministic Test Order/Finance back destinations. These changes remain local and uncommitted; hosted acceptance and Product Owner review are still required.

## Three-package structural pass (2026-12-31)

Package A replaces the redesigned Test Orders' detached per-row controls with one accessible record-specific management drawer and compact references; Custom Orders requests now use a bounded management table with a detail drawer; Disputes provide structured desktop rows and compact mobile cases while retaining existing resolution handlers. Package B adds bounded 10/20/50 catalogue pagination to Section Details and replaces Behaviour's event badges with proportional event bars and a cohesive no-activity state. Package C standardizes Orders' default page size to 10 and separates Payment and Fulfilment columns, while adding structural regression assertions for the simulator drawer, Custom Orders table and settled Behaviour/Disputes views.

`npm run build` and `git diff --check` pass. The isolated simulator Playwright test is currently blocked before page assertions by the development fixture login returning a non-2xx response; no hosted mutations were attempted. The broad authenticated route suite timed out while waiting on a hosted-backed route and is not treated as acceptance. Fresh screenshots for the new structural states remain pending authenticated fixture access.
