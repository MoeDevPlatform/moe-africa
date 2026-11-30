# Admin Customer Messages — all matching selection (30 November 2026)

This file covers only the current all-pages selection prompt; do not replay historical requirements.

## Existing frontend architecture

The inbox already traverses server pages using `loadAdminInbox` and `listContactMessages`. Display pagination is client-side, ten rows per page. This correction selects the complete filtered directory instead of the page slice; clicking Select All adds no requests and no new load-all mechanism. Keys remain source-qualified (`conversation:41`, `contact_message:41`, `support_ticket:41`). Page navigation preserves selection; category/search changes clear it. New records arriving during a background refresh are not silently selected. The uploaded merged-inbox service caps Contact Us at 500 before pagination; the frontend now refuses a directory reaching that cap rather than claiming it is exhaustive.

## Confirmed uploaded source contracts

- `admin.controller.ts:47–48`: JWT and admin role guards apply to the controller. Guard implementation and runtime rejection were not supplied/verified.
- `admin.controller.ts:70–72`, `admin.service.ts:504–518`: `DELETE /admin/messages/contact/:id` validates a positive integer, finds an active `source=contact_us` record, sets `status=archived` and `isRead=true`, and returns `{ success: true, id }`. Frontend single/bulk removal now requires the matching returned identity.
- `admin.controller.ts:405–408`, `conversations.service.ts:1044–1075`: `POST /admin/conversations/bulk-delete` accepts `{ ids }`, truncates to 200 distinct IDs and returns `{ success, deleted, deletedIds, skipped }`. Frontend batches the full selection sequentially in groups of 200 and retains unconfirmed IDs per batch.
- `admin.service.ts:423–436`: the merged inbox applies `take:500` to each source before computing totals. Pagination totals therefore do not prove full Contact Us coverage above 500.

## Server work / confirmation still required

- Remove the merged-inbox source-level `take:500` caps or provide a server-controlled selection contract covering the full database. Do not simply raise the cap or claim its capped total is exhaustive. Until then, Select All is safely unavailable when Contact Us reaches the cap.
- Runtime-verify the confirmed conversation and Contact Us archive contracts above on disposable data; source inspection is not proof they are deployed or durable. Legacy `support_ticket` rows have no confirmed archive operation and remain selected for retry; do not send their IDs to conversation endpoints.
- The current explicit-ID archive request does **not** submit filter criteria. Independent server filter application is **not implemented or verified**. If server-controlled all-matching selection is required, add a documented authenticated merged-inbox contract with the exact search/category predicates, source-qualified exclusions, server-resolved eligible totals and per-target outcomes. Do not accept a client-supplied total as authority. Confirm the contract before wiring it into the frontend; no endpoint is proposed as already existing.
- Any future server-paginated inbox must replace the current complete-directory selection strategy with that contract. Never select only the loaded page and label it all results.
- Verify authorization, filter reapplication, durable archives, unselected-record preservation and partial failure/retry using disposable records across three pages. This sandbox has no isolated server database access; production data must not be used.

No migration, backend source change or deployment was performed.