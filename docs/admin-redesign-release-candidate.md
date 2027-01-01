# Admin Redesign Release Candidate

Status: Product Owner-authorised frontend release candidate. Production deployment remains a separate approval and deployment operation.

Release commit: `c30754e` on `main` (also present on `origin/main`). The historical `release/admin-redesign-rc` pointer at `a731c5a` is stale and must not be promoted.

## Authorised visual scope

All Admin visual surfaces are authorised to use the redesigned presentation when `VITE_ADMIN_REDESIGN_ENABLED=true`:

- Dashboard, Users and User Details.
- Artisans and Artisan Details.
- Products, Product Details and Product Performance.
- Artisan Performance and Artisan Scores.
- Categories, Sections and Section Details.
- Behaviour, Customer Messages and Settings.
- Orders, Order Details and Finance query/case views.
- Verification, Test Orders, Custom Orders and Disputes.

Earlier route exclusions in historical notes are superseded and retained only as history. Visual redesign does not change business workflow restrictions: Finance capability checks, claim ownership, approval/recording/verification separation, audit requirements, simulator isolation, document review permissions and order lifecycle guards remain authoritative.

`DEC-019` (the proposed five-gate Order Management journey) remains **Proposed / Not authorised for implementation**. No redesign work approves its timers, evidence rules, delivery acceptance, settlement or Finance simplification.

## Implementation contents

The cumulative implementation on `main` includes the shared Admin shell, route activation, design tokens/styles, contextual detail navigation, Dashboard, Users, Artisans, Products, Performance, Scores, Categories, Sections, Behaviour, Messages, Settings, Orders, Order Details, Finance presentation, Verification, Test Orders, Custom Orders and Disputes. Existing APIs, permissions, handlers and data contracts are reused.

## Verification

Focused checks are split so a slow hosted-backed route cannot mask unrelated results:

- `tests/playwright/admin-redesign-readonly.spec.ts` — independent route groups for catalogue/identity, operations/configuration, Orders/Order Details/Finance, and flag-off rollback.
- `tests/playwright/admin-redesign-structural.spec.ts` — isolated fixture checks for Custom Orders, Disputes, Behaviour, Section Details pagination and Orders columns.
- `tests/playwright/test-order-simulator.spec.ts` — simulator drawer and safety presentation.

Functional tests use deterministic DOM readiness assertions rather than `networkidle`. Screenshot capture is a separate opt-in test (`CAPTURE_ADMIN_SCREENSHOTS=1`) and is not part of the functional timeout budget.

Verified locally:

- `npm run build` — passed.
- `git diff --check` — passed.
- Fixture route groups — passed for Custom Orders, Disputes, Behaviour, Section Details page two and Orders.
- Flag-disabled rollback — passed in the existing mock-auth local setup.
- No hosted mutations were performed.

## Deployment and rollback

Promote exactly `c30754e` from `main` through the existing Vercel workflow. Set `VITE_ADMIN_REDESIGN_ENABLED=true` only in the approved Production environment after Product Owner visual acceptance; keep development/preview values explicit. Run the focused authenticated smoke checks against the deployed URL before considering release acceptance.

Rollback: restore the prior known-good Vercel deployment, or set the Production flag to `false` and redeploy the prior known-good commit. No backend migration or configuration change is required.

## Remaining dependencies and limitations

- Finance queue pagination metadata and Test Orders pagination metadata remain backend/API dependencies; the frontend must not manufacture totals.
- The missing stored Verification document remains an external storage/evidence issue. The UI reports unavailable-file state and does not fabricate a document.
- Hosted populated records for some management views may be insufficient; isolated fixtures are used for deterministic presentation checks.
- High-risk mutations (financial actions, destructive account actions and order transitions) remain intentionally unverified in hosted acceptance.
- A production smoke test is only reportable when authorised hosted credentials and the current deployment are available.
