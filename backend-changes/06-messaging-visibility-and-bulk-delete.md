# Messaging visibility and bulk archive — 29 November 2026

Only the current messaging brief. Reuse the existing NestJS messaging services and permissions; do not create another messaging implementation or run unrelated historical requirements.

## Live observations

Authenticated read-only requests returned one incoming inquiry for the artisan under `GET /conversations?as=provider`, none under `as=customer`, and two admin conversations. The tested account's provider query already works. The frontend floating/full inboxes had requested only customer scope; these now combine both scopes for artisans. Do not claim all backend ownership/permission scenarios are verified from this one account.

## Visibility and permissions contract

- `as=customer`: conversations where the signed-in user is the initiating customer, including an artisan acting personally as a buyer.
- `as=provider`: conversations received by the signed-in artisan's provider profile. Resolve provider membership from the authenticated account, not a client-supplied user ID.
- Keep the same conversation ID, customer/provider IDs and history for customer, receiving artisan and admin views. Return `viewerContext` (`as_customer`/`as_provider`), customer/provider display names, latest message/time, status and viewer-specific unread count.
- If paginated, return `{ data, pagination: { page, pageSize, totalPages, totalItems } }`. Raw-array responses remain supported. Do not truncate silently without pagination metadata.
- Incoming artisan inquiry histories remain read-only. Existing `PATCH /conversations/:id/artisan-note` is the private-note channel; public replies remain MOE Support-managed through `/admin/conversations/:id/reply`.
- Enforce customer/provider membership for details, history, attachments and read markers. Admin visibility remains authenticated/admin-authorized.
- Never serialize `artisanNote` or messages with `senderRole=artisan_note` into a customer's history or details. Return private notes only to the owning artisan and authorized admin. Frontend filtering is defense-in-depth, not a replacement for this server restriction.

## Existing archive endpoints

Keep `DELETE /admin/conversations/:id` and `POST /admin/conversations/bulk-delete`, body `{ "ids": [41,42] }`.

Validate authenticated admin authority, positive integer IDs, duplicates, invalid/nonexistent IDs and active records. Do not pass synthetic Contact Us ticket IDs through these conversation endpoints. Prefer existing soft archive; preserve messages, attachments, notes and audit records.

For partial outcomes, return actual identities:

```json
{
  "success": true,
  "deleted": 1,
  "deletedIds": [41],
  "failedIds": [42]
}
```

Here `success: true` means the request was processed; per-ID outcome is authoritative. For a wholly rejected request, return an appropriate error or `{ "success": false, "deleted": 0 }`.

The frontend supports legacy count-only replies **only when the count equals the full selection**. A partial count without IDs is ambiguous and leaves rows/selection intact with a useful error. An atomic all-or-nothing implementation can retain the legacy complete-success response.

Archived records must be excluded consistently from customer/provider/admin active lists, search, tab counts, pagination and unread totals after reload. The frontend no longer hides failed deletions behind local tombstones. Personal inbox clear-all (`DELETE /conversations?as=customer`) must not remove incoming provider inquiries or another participant's history; retain existing per-viewer hide/archive semantics if that endpoint is participant-scoped.

## Message content and retries

Continue existing text, multipart attachment and voice routes. Store internal newlines in `content`; do not flatten them. Preserve attachment kind/name/MIME/size/duration and existing authenticated delivery paths.

Existing attachment/voice clients send `clientKey`. Ensure idempotency scoped to sender/conversation and echo the key plus real message ID in send/list responses. Check that initial conversation creation persists the initial message exactly once. No new text DTO field is sent by this change; extend plain-text idempotency only if required and supported by the existing server contract.

## Unverified server checks

Confirm unrelated users receive 403 for inquiry histories/attachments/notes; customers cannot read private notes; incoming artisans cannot post public replies; invalid selections are safe; archiving persists across participants, counts and refresh; attachment delivery and voice retries work with real storage. These require disposable records and explicit approval for mutations.

**No server code, schema migration, production conversation mutation or deployment was performed.**