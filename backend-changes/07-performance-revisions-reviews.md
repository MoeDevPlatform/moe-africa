# 07 — Performance dashboards, metric visibility, product revisions, periodic review

Checked live (admin + artisan test accounts): none of these endpoints exist yet. The frontend
calls the paths below and shows an "isn't available on the server yet" state on 404/501 — it
never estimates or fills values.

## Product edit — size profiles (no server change needed)
The edit error `sizeProfiles.0.property version/createdAt/updatedAt should not exist` is fixed in
the frontend: profiles are reduced to editable fields (`toEditableSizeProfiles`) before every
create/update/sizing request. Keep the DTO's whitelist validation as is.

## Performance (REQUIRED for the new pages)
All accept `from`, `to` (YYYY-MM-DD), `q`, `sort`, `dir` (asc|desc), `page`, `pageSize`.
Return `null` for metrics without data (shown as "—"); `0` only for real zeros.

- `GET /admin/performance/products` → `{ summary, trend, data, pagination }`
  - summary: totalProducts, approvedProducts, pendingApproval, dueForReview, views, orders,
    completedOrders, cancelledOrders, disputes, averageRating, conversionRate (0–1), revenue
  - trend: `[{ date, views, orders, revenue }]`
  - data rows: id, name, artisanName, category, createdAt, lastReviewAt, nextReviewAt, views,
    orders, completedOrders, disputes, averageRating, lastOrderAt, revenue, availability
- `GET /admin/performance/products/:id` → `{ metrics, trend }`
- `GET /admin/performance/artisans` → summary: totalArtisans, newArtisans, activeArtisans,
  profileViews, totalProducts, approvedProducts, orders, completedOrders, reviewCount,
  averageRating, disputes; trend: `[{ date, profileViews, orders, newArtisans }]`; rows: id, name,
  onboardedAt, profileViews, totalProducts, approvedProducts, orders, completedOrders, reviewCount,
  averageRating, disputes, lastProfileInteractionAt, lastProductUpdateAt, lastLoginAt
  (no email/phone/address).
- `GET /admin/performance/artisans/:id` → `{ metrics, trend }`
- `GET /artisans/me/performance/products` (artisan's own products only) → same shape as admin
  products plus `visibleMetrics: string[]`. The server must omit disabled metrics from the
  payload, not just list them.
- `GET /artisans/me/performance/products/:id` → `{ metrics, trend }` (filtered the same way)

Note: `/admin/products/performance` currently returns 500 because it collides with
`/admin/products/:id`; the frontend uses `/admin/performance/...` to avoid that.

## Artisan metric visibility (REQUIRED)
- `GET /admin/settings/artisan-metric-visibility` → `{ metrics: { [key]: boolean } }`
- `PUT /admin/settings/artisan-metric-visibility` body `{ metrics }` → same shape
- Keys: views, orders, completedOrders, cancelledOrders, conversionRate, revenue, lastOrderAt,
  averageRating, disputes, availability, nextReviewAt. Default revenue and disputes to false.

## Admin verification queue (OPTIONAL, performance)
The Document Verification page works today by loading every artisan's
`/admin/artisans/:id/documents` (6 at a time). A single
`GET /admin/verification/documents?status&type&q&from&to&page` would make it faster.
Also return `documentName`/`documentKey` (see 05).

## Product revisions — NOT built in the frontend yet (needs contract first)
Needed: `POST /artisans/products/:id/revisions` (price, images, variations, size profiles, title,
description, category), artisan `GET /artisans/products/:id/revisions/latest`
(status pending|rejected|approved, rejectionReason), admin `GET /admin/products/:id/revisions/pending`
returning `{ approved, proposed, changedFields }`, `POST .../approve`, `POST .../reject { reason }`.
Live product must stay on the approved version until approval.

## 30-day periodic review — NOT built in the frontend yet (needs contract first)
Needed: product fields `lastReviewAt`, `nextReviewAt`, `reviewStatus` (ok|due_soon|due|overdue);
`POST /artisans/products/:id/review-confirmation { availability, materials, price, variations,
sizing, content }` → `{ nextReviewAt }`; a notification when due. Never auto-hide overdue products.
