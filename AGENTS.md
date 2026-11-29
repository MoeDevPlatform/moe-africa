# Architecture rules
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
- Remove archived rows only for server-confirmed IDs, retaining unconfirmed selections; count-only partial responses cannot identify successful deletions safely.
- Normalize verification metadata centrally and preserve server document keys on replacement; custom names are metadata, not filenames or browser-only persistence.