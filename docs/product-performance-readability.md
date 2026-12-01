# Product performance readability

## Rule
Product names must remain fully readable in product columns and reports. Availability-check dates must not be confused with customer reviews.

## Places inspected
- Admin Product Performance: read `src/pages/admin/ProductPerformance.tsx` and `src/components/performance/PerformanceView.tsx`. Removed name truncation, bounded the name column and enabled wrapping. Renamed the last/next dates to availability checks without changing their keys or values.
- Admin product detail report: read `src/components/performance/ProductPerformanceReport.tsx`. Names already wrap; the shared report title now also wraps unbroken names. Renamed the availability section and its date labels.
- Artisan Product Performance table and detail report: read `src/components/artisan/ArtisanProductPerformance.tsx` and its shared `PerformanceView`. Receives the same name-column/title fix. Its next-date label comes from `src/lib/performanceMetrics.ts`, now named Next availability check.
- Admin metric visibility settings: read `src/components/admin/ArtisanMetricVisibility.tsx`. Uses the same catalogue label; no switches, saved settings or visibility permissions changed.
- Admin Artisan Performance: read `src/pages/admin/ArtisanPerformance.tsx`. Shares the wrapped name column and report title; has no availability-review dates.
- Admin product catalogue: read the table in `src/pages/admin/Products.tsx` and checked `src/components/ui/table.tsx`. Names are not truncated; the table can scroll horizontally. No change needed.
- Artisan My Products: read the product rows in `src/pages/artisan/Dashboard.tsx` and their rules in `src/index.css`. Names already wrap, with minimum-width reset and overflow-wrap anywhere. No change needed.
- Uploaded analytics service: read `/mnt/user-uploads/project/performance-analytics.service.ts`. The list maps `lastReviewAt` from `reviewSchedule.lastReviewedAt`, and detail returns the same schedule; these dates are separate from the approved customer review metrics. No server code or stored records changed. The upload does not include the process that records availability checks, so its actor and trigger remain unverified.

## Verification
- Existing metric tests: 10 passed.
- Existing isolated report/settings browser regression passed: detail identity, loading, retry, currency values, saved visibility and rollback remained intact.
- Isolated admin table at 1428×755, 822×634 and 390×844: an unbroken 106-character product name wraps completely, no text-container clipping or horizontal page overflow; selecting it opens its report, whose title also fits. No uncaught browser errors.
- Other screens above were inspected in code, not independently exercised with live accounts. No production records accessed or modified; nothing deployed.