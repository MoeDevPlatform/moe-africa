# Product performance readability
- [x] Show complete product names without clipping and clarify availability-check dates in the table and report; desktop/tablet/mobile isolated presentation and report-opening checks passed.

# Product performance and admin settings integration
- [x] Correct product detail response mapping and loading/error/empty transitions using the uploaded analytics contract (identity, image and schedule inside metrics).
- [x] Render only server-supported metric toggles, persist changed keys, restore saved values on failed saves.
- [x] Replace unverified lockout claims with honest status; preserve sign-in/session status and unavailable 2FA.
- [x] Run isolated desktop/mobile API-contract and browser checks; document root causes and per-scenario results in docs/product-performance-settings-integration.md, no production changes or deployment.
- [ ] Verify failed-login lockout and real database persistence — waiting on login-service/security contract and disposable server test environment; no production attempts/settings changes permitted.

# Admin messages — all matching results
- [x] Select all filtered results across client-side pages, preserve exclusions/navigation, clear selection on filter changes, and archive the full selection.
- [x] Run isolated three-page mixed-source tests and report PASS/FAIL/NOT TESTED without production access or deployment — docs/admin-messages-all-pages-verification.md.
- [x] Inspect uploaded admin/conversation server files; confirm Contact Us archive identities and batch complete conversation selections within the 200-ID server limit.
- [ ] Remove the server's 500-record Contact Us cap / add server-owned all-matching filters and runtime-verify authorization/archive with disposable records — waiting on external server changes and isolated database access; legacy support-ticket archive remains unsupported.

# Frontend implementation brief (verification, size guide, performance)
- [x] Product edit error: size profiles sent without system fields.
- [x] Customer Size Guide with type-specific illustration, cm/in, made-to-measure/one-size states.
- [x] Colour options show swatch + name (product page, editor chips).
- [x] Document-specific SAMPLE illustrations in verification guides.
- [x] Admin Document Verification queue (tabs, search, type/date filters, detail with history, approve/reject with reason).
- [x] Admin nav dropdowns; Product/Artisan Performance pages; artisan Performance tab; metric visibility settings — all show "not available yet" until server endpoints exist (backend-changes/07).
- [ ] Product revisions + admin comparison: waiting on server contract (backend-changes/07).
- [ ] 30-day periodic review reminders: waiting on server contract (backend-changes/07).
- [ ] Add Product step-1 classification path + SEO guidance: not started this round.

# Commerce frontend sprint
- [x] Verification brief frontend: trace missing live name/key metadata, preserve replacement identity, improve selected-document guides and add focused checks.
- [x] Messaging brief frontend: restore incoming inquiry visibility, correct admin filtered-page selection/deletion, and expand shared multiline/media presentation.
- [x] Separate server contracts and review report for both briefs; 80 rule tests passed, real read-only desktop/mobile checks and isolated submission flows completed.
- [ ] Verification name persistence/server upload enforcement: external NestJS changes in backend-changes/05-verification-document-names.md must be applied; no backend source access or permission to mutate production documents.
- [ ] Messaging archive/privacy/storage server checks: external contracts in backend-changes/06-messaging-visibility-and-bulk-delete.md need disposable records and approval for mutations; existing live image delivery remains unconfirmed.
- [x] Final refinement: shared width/gutters, density, surface depth and interactive states.
- [x] Final refinement: product gallery, storefront, cart, inbox and account/dashboard presentation.
- [x] Final refinement: public desktop/tablet/mobile preview checks; authenticated dashboard/populated account and inbox checks blocked by unavailable session (documented in docs/final-visual-refinement.md).
- [x] Marketplace redesign: shared visual foundation and navigation.
- [x] Marketplace redesign: homepage shelves, product collections and artisan discovery.
- [x] Marketplace redesign: storefront, product detail and customer account presentation.
- [x] Marketplace redesign: artisan dashboard/forms presentation, preserving workflows (signed-in visual check blocked by unavailable external session).
- [x] Marketplace redesign: responsive public/signed-out review and concise design/content documentation.
- [ ] Marketplace redesign signed-in verification: populated orders/messages, account persistence and dashboard/forms require an authenticated external preview session.
- [x] Remove duplicate artisans from filtered marketplace listings (live tailoring carousel now shows three unique artisans; seven regression tests passed).
- [x] Search the complete admin artisan list and keep pagination clear of floating controls (three tests and desktop/mobile fixture checks passed; live admin data unverified without account access).
- [x] Custom-order card/product CTAs and ranked discovery.
- [x] Structured category-specific request form and validation.
- [x] Dashboard visual refresh preserving all existing behavior.
- [x] Listing-supplied thumbnails and manual recommended carousel.
- [x] Section motion, skeletons, hover polish and route entry transitions.
- [x] Document missing API fields and verify public flows and rule tests.
- [ ] Verify signed-in commission submission/readback and dashboard: no authenticated session or test account available.
- [ ] Confirm reference-image persistence and optional dashboard aggregates: service contracts are unconfirmed; documented in backendRequirements.md.