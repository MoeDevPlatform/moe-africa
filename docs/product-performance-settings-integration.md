# Product Performance and Admin Settings — integration report

## Root causes

- The product detail URL was already correct: `GET /admin/performance/products/:id`. The shared drawer only rendered its list columns plus an empty trend chart. It omitted unique views, cancelled orders, review count, currency breakdown, identity/image and the review schedule. It also substituted list values when detail metrics were null, disguising missing detail data.
- The uploaded `performance-analytics.service.ts:55` returns `{ metrics: { id, name, imageUrl, artisanName, providerId, category, status, createdAt, updatedAt, stockCount, reviewSchedule, ...measuredValues }, trend: [] }`. Product identity is **inside `metrics`**, not in a separate `product` object. Review history uses `reviewSchedule.lastReviewedAt`.
- Settings URLs and flat PATCH payload were already correct. The old screen rendered every local metric definition even if absent from the server catalogue, omitted `uniqueViews` and `reviewCount`, left switches active while saving, and did not restore saved values after failure. Its blanket unavailable message was therefore misleading about artisan visibility.
- The old security panel claimed a precise five-failure/five-minute lockout without supplied login service code or verified security API. The existing rate-limit test is not proof of that policy and was not run against production.

## Connected endpoints and mapping

- `GET /admin/performance/products`: existing list, filters, search, sort parameters, pagination and dates retained. The supplied service summary key is `productCount`; Total products now reads that key. Other absent summary metrics remain `—`, never calculated from a single page.
- `GET /admin/performance/products/:id`: selected row ID is the request identity; dates remain in the query. A dedicated product report reads only this response. It shows identity, image, artisan name/ID, category/status/dates, views/unique views, orders/completed/cancelled, disputes, approved rating/review count, conversion and last order, revenue separately for every `revenueByCurrency` key, and review status/last/next dates.
- The detail service does not emit an availability string, but supplies `stockCount`. The report applies the same explicit available/out-of-stock mapping used in the uploaded list service; null stock stays `—`.
- `GET /admin/settings/artisan-metrics`: saved booleans are authoritative, including revenue/disputes. The uploaded updated controller returns `{ metrics, catalogue }`; descriptions are retained. Only supported boolean keys with known labels become switches.
- `PATCH /admin/settings/artisan-metrics`: sends a flat object containing **changed supported fields only**, matching the updated controller/service. Saving disables controls; success is reported only when the returned metrics confirm requested values. The query cache and draft then use the confirmed server response. Failure restores the previously saved values and displays an error.

No runtime application metric or mock dataset was introduced. Disposable response fixtures exist only in tests. Admin reports do not consult artisan visibility settings; artisan views still use the server's `visibleMetrics`.

## Detail states

Query keys include the selected identity and date range. While a different product loads, its report is absent and a loading placeholder is shown. Failed requests display a retry button; null/absent metrics show `—`, actual zero stays `0`, and an empty currency map displays “No revenue data recorded.” No previous row's values are substituted into the report. The supplied server currently returns no historical trend points.

## Security status

| Feature | Status | Basis |
|---|---|---|
| Email/password sign-in | Active | Existing sign-in and login/profile flow |
| Session | Active | Existing access/refresh token flow and local logout |
| Failed-login lockout | Not verified | Exact implementation/API absent from supplied files; unverified policy claim removed |
| Two-factor authentication | Unavailable | Not implemented, as specified; no new 2FA work |

No security status is presented as a switch. Password change remains a real existing form. No Configurable badge is added without a configuration endpoint.

## Verification

Python Playwright is installed and its bundled Chromium runs successfully. The Node Playwright runner's previously diagnosed browser revision mismatch was avoided by using the available Python runner. Tests target the local running app, sign in with an isolated intercepted profile, and intercept external traffic; **no production settings or records were read or changed**.

The report fixtures match the uploaded analytics service response, and settings match the updated controller's flat PATCH and `{ metrics, catalogue }` response. The fixture store demonstrates UI readback, not real database persistence.

| Requested scenario | Result | Evidence / scope |
|---|---|---|
| 1. Admin opens Product Performance | PASS | Local signed-in screen loaded |
| 2. Admin selects a product | PASS | Selected product 101 requested |
| 3. Correct product detail loads | PASS | ID 101 response displayed with identity, 51 views and NGN/USD revenue |
| 4. Second product displays its own data | PASS | ID 102 requested; first report absent while loading; second identity rendered |
| 5. Loading, empty and error states | PASS | Delayed responses showed loading; null metrics/empty revenue retained; error retry loaded report |
| 6. Admin opens metric settings | PASS | Settings loaded through existing navigation destination |
| 7. Existing persisted settings load | PASS | Isolated API booleans reflected; revenue/disputes false; unknown key omitted |
| 8. Toggle and save | PASS | Saving state/disabled switches; PATCH exactly `{ views: false }`; confirmed readback |
| 9. Refresh preserves state | PASS | GET read stored fixture state after reload and a new isolated login |
| 10. Failed save avoids false success | PASS | 503 restored the saved unchecked state and disabled Save |
| 11. Security status has no fake switches | PASS | No switches in security section; lockout Not verified and 2FA Unavailable |
| 12. Desktop and mobile usability | PASS | 1280 × 1800 and 390 × 844; visible mobile switch clicked; detail opened; no page overflow |
| Real database persistence / live backend deployment | NOT TESTED | No disposable server database provided; production mutation prohibited |
| Real failed-login lockout policy | NOT TESTED | Waiting on login service/security contract; no production failed-login attempts |
| Uploaded backend test suite | NOT TESTED | Read-only server snippets lack their dependency/project context; no backend code added |

- `bun test tests/performance-metrics.test.ts`: **10 PASS, 0 FAIL**.
- `python3 tests/playwright/performance-integration-regression.py`: frontend scenario checks **PASS** against intercepted isolated APIs.
- Build: preview diagnostics **build OK**.
- Typecheck: **not separately run** (the platform handles checks; no manual build/typecheck invoked). No independent typecheck pass is claimed.
- `git diff --check`: passed.

## Files changed

- `src/lib/performanceApi.ts`: full detail response type and validated settings response.
- `src/lib/productPerformanceDetail.ts`: detail identity/metric/schedule mapping and currency entries.
- `src/lib/performanceMetrics.ts`: missing supported metric labels, server catalogue parsing and changed-key selection.
- `src/components/performance/PerformanceView.tsx`: detail renderer extension, guarded query, loading/error retry, no list fallback.
- `src/components/performance/ProductPerformanceReport.tsx`: actual product report presentation.
- `src/pages/admin/ProductPerformance.tsx`: dedicated report integration and `productCount` mapping.
- `src/components/admin/ArtisanMetricVisibility.tsx`: real supported switches, delta saving, confirmed response and rollback.
- `src/pages/admin/Settings.tsx`: honest lockout status, unchanged security forms/navigation.
- `tests/performance-metrics.test.ts`: ten focused contract/value rules.
- `tests/playwright/performance-integration-regression.py`: durable isolated browser regression.
- `AGENTS.md`, `roadmap.md`, this report: architecture and work status.

## Remaining limitations

The supplied analytics service does not provide historical trend points or most list summary totals. Missing values remain unavailable. Backend sorting currently uses updatedAt rather than individual requested metric sort keys; search only matches product name/description, not artisan name. These server behaviors were not changed or bypassed in this frontend-only task.

Login lockout verification still needs the login implementation or a security-status contract. Durable real-server settings persistence requires a disposable test environment. No backend changes, migrations, production mutations or deployment were performed.