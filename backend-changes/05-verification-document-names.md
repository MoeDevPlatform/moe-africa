# Verification document names — 29 November 2026

Only this prompt's corrections; do not rerun older backend requirements wholesale. This refines `03-verification-document-rules.md`, not a new verification system.

## Confirmed live issue

Read-only checks against the existing artisan test account returned one `other` document from `GET /artisans/verification/documents`. Its response contains **neither `documentName` nor `documentKey`**. The frontend already submitted those multipart fields before this task. Backend access is needed to distinguish a DTO/persistence failure from a serializer omission. No production document was uploaded, replaced, reviewed or modified.

## Required existing-controller changes

1. Inspect the multipart DTO whitelist, controller, service create/replacement transaction, existing ORM model and serializers. Keep `type`/`fileType` separate from `documentName`.
2. Accept trimmed `documentName` (required for `other`, maximum 80 characters) and `documentKey` on named Other uploads. Existing fixed-type uploads must continue working. Do not silently discard the custom fields or use the filename as the name.
3. Persist both values in the actual verification record. Reuse existing fields if present; add nullable fields only if absent, using an additive migration. No guessed names or destructive backfill for legacy rows.
4. Return these fields consistently in:
   - `POST /artisans/verification/documents` (record, or `{ data: record }`)
   - `GET /artisans/verification/documents`
   - `GET /admin/artisans/:artisanUserId/documents`
   - `PATCH /admin/artisans/:artisanUserId/documents/:documentId`
5. Preserve storage URLs, file metadata, notes, review history and the existing upload integration.

Example relevant response fields:

```json
{
  "id": 123,
  "type": "other",
  "documentName": "Tailoring guild certificate",
  "documentKey": "other:tailoring-guild-certificate",
  "status": "pending"
}
```

## Replacement and restrictions

- Scope identities to the authenticated artisan. Validate ownership server-side; do not trust a submitted document key to access another artisan's record.
- No active submission: allow upload. Pending/approved: reject replacement. Rejected: create a new pending row, retaining the old row and admin review history.
- A named rejected replacement uses its **original server key and original name**; do not regenerate an unrelated identity from the display name.
- Multiple named Other documents are independent. Frontend keys retain letters/digits across writing systems; the server should preserve a supplied validated existing key and use compatible normalization for new names.
- Legacy Other rows without names must not collapse into a single slot. The frontend uses `other:legacy:<documentId>` when no server key exists. For an artisan-owned rejected legacy row, resolve that key to the original record, accept a descriptive name for the replacement and keep the relationship/history. Do not invent names for existing pending or approved documents.
- Enforce identity/status checks atomically. Reuse existing locking/uniqueness semantics; only add an index if the schema lacks equivalent protection. Keep JPEG/PNG/WebP/PDF and the existing 5MB limit enforced server-side.

## Server acceptance checks (not executed here)

Upload a clearly labelled sample Other document with a descriptive name; read it after a new session and in admin review. Reject a disposable test submission, replace it, and verify unchanged name/key, pending status, and retained history. Check two different named Other documents and concurrent attempts against pending/approved identities. Use non-production/disposable records only after approval.

**No migration or server deployment was executed from this project.**