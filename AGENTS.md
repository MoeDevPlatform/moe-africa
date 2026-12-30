# Architecture rules

## Governance
- Follow the repository constitution in `../ENGINEERING_GOVERNANCE.md` and root `AGENTS.md`.
- Follow the product scope baseline in `../PRODUCT_CHARTER.md` and `PRODUCT_CHARTER.md`; classify work as Retain, Refine, Correct or Explore before implementation.
- Keep changes narrowly scoped, preserve API contracts and authorization, and report hosted/deployment status separately from local validation.
- Do not expose credentials or private documents, modify production data, or deploy without explicit authorization.

- Deduplicate public artisan listings centrally before filtering, sorting or pagination; match repeated IDs or complete public-profile fingerprints, never business names alone.
- Admin artisan search loads the complete paginated directory through its shared loader before filtering and paginating locally, because the listing endpoint does not support search.
- Admin content reserves a right-side and bottom lane for global floating controls so table actions and pagination cannot be covered.

- Use the shared ImageThumbnail control for product gallery thumbnails; its overlay keeps selection and keyboard focus visible inside scroll-clipped bounds.
- Keep custom-order ranking in its dedicated discovery service; homepage curated sections must retain their own data sources.
- Normalize listing product previews centrally and render through ArtisanProductPreviews; previews never trigger per-card catalogue requests.
- Extend the existing custom-order modal through its compatibility export and shared form validation; structured requests must never silently fall back to a lossy legacy payload.
- Use AnimatedSection and RouteEntry for entry-only CSS motion and the common Skeleton variants for loading; respect reduced-motion preferences.
- Keep the dashboard redesign presentational: quick actions invoke existing controls, stats read optional profile aggregates, and product rows share a desktop-table/mobile-card layout.
- Scope shared marketplace presentation through marketplace-page, commerce-tabs and product-media roles; reuse semantic CSS tokens so refinements preserve page APIs and state.
- Keep density refinements in shared responsive page roles; gallery, summary and inbox lanes get explicit proportionate tracks so desktop spacing never shrinks mobile gutters.
- Combine artisan customer/provider inbox scopes in the shared messaging loader and preserve conversation IDs/context; this prevents view-specific visibility and identity drift.
- Use the shared multiline composer and public-history normalizer across messaging views; this keeps keyboard handling, message order and private-note exclusion consistent.
- Chat scrolling uses the actual viewport and follows updates only at the thread end; saved offsets are restoration data, not scroll commands, so reading history never triggers snapback.
- Remove archived rows only for server-confirmed IDs, retaining unconfirmed selections; count-only partial responses cannot identify successful deletions safely.
- Admin message selection uses source-qualified keys across the complete filtered inbox before client-side pagination; preserve page selection, batch conversation archives within the confirmed server limit, require matching Contact Us confirmation IDs, and refuse capped Contact Us directories rather than claiming exhaustive coverage.
- Normalize verification metadata centrally and preserve server document keys on replacement; custom names are metadata, not filenames or browser-only persistence.
- Strip size profiles to editable fields with toEditableSizeProfiles before any product write; the DTO rejects system-managed version/timestamps.
- Performance pages go through performanceApi and PerformanceView; 404/501 shows an unavailable state and null renders as "—", so metrics are never estimated.
- Performance name columns and report titles wrap complete names inside bounded widths so long names remain readable without hiding adjacent metrics.
- Product detail reports render only detail-response fields, never list-row fallbacks; query by product identity and dates to isolate loading/error state and currency amounts.
- Metric visibility controls intersect known labels with the server's boolean catalogue and PATCH only changed keys; saved server state is restored on failure so unknown controls and false confirmations cannot appear.
- Artisan-visible metrics come only from the server's visibleMetrics; the frontend catalogue holds labels, never visibility rules.
- Size guide illustrations are chosen from saved productType/audience and show only measurement columns with saved values.

## Task workflow

- Identify requested scope, exclusions, affected FE-P/PRD/API/design/parity records and risk level before editing.
- Consult the minimum authoritative references in `../docs/DOCUMENTATION_LOOKUP.md`; expand only for dependencies or material risk.
- Preserve existing functionality, API contracts, permissions, ownership, audit history and design boundaries. Do not invent API shapes, permissions or business rules.
- Check shared-component consumers before changing navigation, pagination, tokens or other cross-page infrastructure; avoid unrelated refactoring.
- Use focused validation proportional to risk, isolated fixtures for mutations and the regression guidance in `../docs/REGRESSION_TESTING_AND_ACCEPTANCE.md`.
- Update affected documentation and report unresolved gaps or deviations. Distinguish implemented, locally validated, deployed, hosted-verified and accepted states.
- Never deploy, change production data, enable the Admin redesign flag or alter payment/Finance settings without separate explicit authorization.

Apply the approved Level 1–3 classification in `../ENGINEERING_GOVERNANCE.md`: assess cumulative impact (do not split high-risk work to evade review); stop Level 2 work when missing documentation prevents reliable impact assessment; stop Level 3 work until required specifications, approvals and recovery evidence exist.

The workspace-relative documentation path is `../docs/`; standalone checkouts must either provide the same docs or report that limitation before proceeding.
