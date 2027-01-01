# Admin Redesign Release Candidate

Status: Product Owner-authorised frontend release candidate. Production deployment remains a separate approval and deployment operation.

Implementation baseline: `c30754e` on `main`. The current `main`/`origin/main`
tip is `3051cd2`, which also contains the structural regression fixtures and
documentation update. The historical `release/admin-redesign-rc` pointer at
`a731c5a` is stale and must not be promoted.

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

## Regression housekeeping

The former monolithic route sweep has been replaced by independently executable
route groups. Each group uses `domcontentloaded` plus a deterministic shell or
transparent unavailable-state assertion; it does not wait for `networkidle`.
Screenshot capture is intentionally separate and remains opt-in so capture
latency cannot hide a functional failure. The flag-off rollback test is retained
as a separate check.

The current focused run passed 9 checks: three redesign route groups, five
isolated structural-fixture checks (Custom Orders, Disputes, Behaviour, Section
Details pagination and Orders), and the simulator safety check. The separate
flag-disabled rollback run passed. Two tests were skipped by design (rollback
and screenshot capture in the redesign-enabled run).

## Visual/media evidence review

The cumulative release history contains 54 committed PNG screenshots under
`docs/design-system/evidence/`. Their filenames and Git history establish when
they entered the repository, but do not provide independently verifiable
provenance for whether each capture is synthetic, hosted, or genuine
operational evidence. They are therefore classified as **provenance requiring
manual review** rather than being assumed privacy-safe:

- Phase 2, Phase 3 and Phase 4 captures: likely hosted/operational review
  evidence, but not machine-provenance verified.
- `moe-admin-redesigned-*` and `moe-admin-refined-*`: likely design/redesign
  evidence, but still unverified because the images contain populated records.
- No screenshot is classified as definitively synthetic without an accompanying
  provenance record.

Representative captures visibly contain names, email-like identifiers, user or
  order IDs, order references, amounts, message text and Finance/Test Order
  operational details. Treat all 54 files as sensitive operational evidence:
they require manual privacy review/redaction before public distribution or
external hosting. They were not deleted, modified or re-encoded, and existing
documentation references remain intact.

## Deployment and rollback

Promote the reviewed `main` tip (currently `3051cd2`, plus any approved
housekeeping commit) through the existing Vercel workflow; never promote the
stale release branch. Set `VITE_ADMIN_REDESIGN_ENABLED=true` only in the
approved Production environment after Product Owner visual acceptance; keep
development/preview values explicit. Run the focused authenticated smoke checks
against the deployed URL before considering release acceptance.

Rollback: restore the prior known-good Vercel deployment, or set the Production flag to `false` and redeploy the prior known-good commit. No backend migration or configuration change is required.

## Remaining dependencies and limitations

- Finance queue pagination metadata and Test Orders pagination metadata remain backend/API dependencies; the frontend must not manufacture totals.
- The missing stored Verification document remains an external storage/evidence issue. The UI reports unavailable-file state and does not fabricate a document.
- Hosted populated records for some management views may be insufficient; isolated fixtures are used for deterministic presentation checks.
- High-risk mutations (financial actions, destructive account actions and order transitions) remain intentionally unverified in hosted acceptance.
- A production smoke test is only reportable when authorised hosted credentials and the current deployment are available.

## Products toolbar and state correction

The Products search now owns a dedicated full-width row (46px high). Secondary
controls use a six-column grid where the available content width permits it and
fall back to two rows of three at narrower desktop/tablet widths. On mobile,
`Filters (N)` opens an accessible expandable panel, while sorting remains beside
the button; the panel includes reset and Done dismissal controls. This is the
preferred reusable mobile Admin filter pattern for future pages.

Products now has mutually exclusive loading, populated, successful-empty/search
no-match and retryable API-error states. Failed requests clear stale rows and
do not emit a duplicate toast plus inline error.

The focused Products suite is now the permanent
`tests/playwright/products-toolbar-focused.spec.ts` and covers Retry recovery,
active-filter counts, reset, balanced desktop columns and full-width search.

Product Performance was investigated independently: direct navigation completed
with HTTP 200 in approximately 8 seconds and the route rendered. The broad
route-sweep timeout was caused by the sequential test's cumulative navigation
and unrelated background API/image requests against an unavailable local
backend, not by a Product Performance route exception or fixture assertion.
This remains a test-environment/suite-isolation limitation; it is not a new
Products regression.

The frontend repository is public (`MoeDevPlatform/moe-africa`). The 54 evidence
screenshots remain under `docs/design-system/evidence/`, outside Vite's public
and source asset paths; the production build contains no evidence screenshots
(`0` matching evidence files in `dist`). The repository's public visibility and
the sensitive operational content identified in the screenshot review are a
confirmed privacy concern requiring separate review/redaction. No files or Git
history were changed to address it in this task.

Final housekeeping: the temporary Products regression filename is retired; the
release suite is maintained at `tests/playwright/products-toolbar-focused.spec.ts`.
