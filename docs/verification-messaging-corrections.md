# Verification and messaging corrections

29 November 2026 · No deployment, server migration or production document/conversation mutation.

## 1. Verification document names

**Confirmed cause:** The live artisan document list returns an Other document without `documentName` or `documentKey`. The upload form already sent both fields before this task, and the original renderer already supported a custom name. A display-only patch cannot restore metadata missing from the server. Whether it was never persisted or merely omitted by the serializer still requires backend inspection.

**Frontend changes:**
- Shared, explicit metadata normalization for artisan lists/uploads and admin review. A filename is no longer treated as a descriptive custom name.
- Rejected replacements retain the original document name and server identity; an unnamed legacy rejected document asks for a descriptive name rather than immediately opening a picker with an empty name.
- Legacy unnamed Other records retain independent identities instead of collapsing together. Missing names use the honest “Other document” fallback.
- Pending/approved restrictions, independent named Other documents, submission history, and existing storage remain intact.
- Failed document-list requests now show a retry state and disable upload rather than masquerading as an empty list. An upload response missing its submitted name/key produces a warning, not simulated persistence.

**Guides:** Government ID, Proof of address, CAC registration and Other document each cover purpose, who should upload, required visible information, capture/scan steps, accepted JPEG/PNG/WebP/PDF formats, the existing 5MB limit, common rejection reasons and an unmistakably labelled SAMPLE illustration. The selected guide opens automatically when changing type. No fake official document or seal was generated.

**Server work still required:** `backend-changes/05-verification-document-names.md` contains exact DTO, persistence, response and replacement requirements. Existing schema fields should be reused; only missing nullable fields would require an additive migration. Nothing was migrated here. Custom-name persistence on the real server remains **unfixed/unverified** until that work is applied.

## 2. Conversation visibility

**Confirmed causes:** Floating Messages and the full Messages page requested only `as=customer`, excluding the artisan's receiving-provider inbox. The full page also applied local tombstones/clear timestamps, including after failed server deletions, so it could hide records still visible elsewhere. `ChatThread` previously blocked every thread addressed to the artisan's own provider ID, including legitimate incoming inquiries, and its early return preceded hooks.

**Corrections:** Artisans' floating/full inboxes now combine customer and provider scopes centrally, deduplicate by actual conversation ID, and preserve viewer context and customer identity. Incoming threads are labelled Customer Inquiry and read-only; no additional public reply permission was granted. Customer Inquiries keeps its provider scope and private-note workflow. New self-conversations remain blocked. Route resolution also supports incoming scope. Failed deletions no longer hide server records locally.

Public histories exclude private-note message rows defensively, deduplicate server IDs and render chronologically. Backend permission/privacy enforcement remains essential; frontend filtering does not replace it.

## 3. Admin selection and deletion

**Confirmed causes:** The admin list ignored pagination beyond its initial server page. A growing “Show more” list blurred current-page selection. Bulk deletion treated any fulfilled HTTP response as complete success, removing all selected IDs even if `success=false` or only some were deleted. Search cleared selection only after its request completed.

**Corrections:** Load all advertised server pages before local filtering; use ten-row numbered pages; select only actual conversation IDs on the current filtered page; show selected count/indeterminate state; clear selection immediately on search, category or page changes; preserve Clear Selection and confirmations; prevent selection changes during an archive request. Synthetic Contact Us ticket IDs remain excluded from conversation deletion.

Only server-confirmed `deletedIds` leave the list. Failed selections remain selected; full legacy count-only success remains supported. Ambiguous partial count-only responses show an error without pretending every row was deleted. Single deletion checks application-level failure too. Successful removal updates rows/counts/page bounds.

**Server contract:** `backend-changes/06-messaging-visibility-and-bulk-delete.md` specifies ownership, existing support-only replies/private notes, archive response identities, refresh/count consistency and existing attachment/idempotency behavior. No archive endpoint was exercised against production.

## 4. Composer and media

- One shared auto-expanding textarea for floating, expanded, full and admin replies.
- Enter submits; Shift+Enter inserts a newline; IME composition does not accidentally send.
- Existing captions/internal newlines are retained, long text/filenames wrap, and height is capped with internal scrolling.
- Draft text is cleared only after successful submission; floating compact/expanded views preserve controlled drafts.
- Failed text resubmission reuses the failed bubble; synchronous send locks cover voice and text.
- Image previews preserve aspect ratio and have bounded dimensions; existing larger-preview actions, file controls and voice players remain. Admin and inquiry views reuse the existing attachment viewer.
- Mobile admin rows stack their action/status lane instead of squeezing conversation details.

## 5. Verification actually performed

### Automated rule tests
`bun test tests/*.test.ts`: **80 passed, 0 failed** across nine files, including 31 focused messaging/verification checks. New checks cover custom metadata mapping, independent unnamed legacy documents, named replacement identity/history, combined inbox IDs, provider-scope exclusion for customers, pagination, IME/Enter handling, private-note exclusion, chronological deduplication, and complete/partial/failed archive results.

### Real, read-only checks
Authenticated existing artisan/admin/customer test accounts against the live API. Artisan provider scope returned one inquiry; personal customer scope returned none; admin scope returned two conversations. The artisan document response lacked both custom metadata fields.

On the local frontend connected to the real API, checked artisan inbox, floating list, dashboard inquiries and verification at **1440×1000 and 390×844**. Incoming inquiry was visible across all three artisan interfaces; its full thread was read-only. The legacy unnamed document rendered honestly. No horizontal page overflow or browser runtime errors were observed. All non-read production requests were blocked during these UI checks, including read-marker changes.

### Isolated browser flows (simulated records, not real persistence)
Using the available Python Playwright driver:
- Admin: ten-row current-page Select All, indeterminate state, clearing selection on page navigation, and partial archive retaining the failed ID.
- Customer: multiline message submit and history readback; draft retained while the reply was pending; draft preserved on floating-panel expansion.
- Verification: original name/key present in replacement multipart payload; pending replacement and retained history read back after refresh; replacement disabled; selected Other guide visibly expanded on mobile.

These prove frontend behavior with controlled responses, **not real backend persistence or server permission enforcement**.

### Build / existing browser suite
The preview's latest build reports **build OK**; `git diff --check` passes. No manual production build or deployment was run.

The repository's Node Playwright suite was attempted: six selected messaging tests could not launch because its Playwright 1.57 expects a Chromium revision absent in this sandbox. The sandbox's Python Playwright 1.59 browser works and was used for the checks above. No CI configuration, browser installation or dependency upgrade was imposed. The six Node tests are **not reported as passed**.

## 6. Remaining checks and limitations

- Apply/check the document backend changes, then verify real upload, refresh, admin review and rejected replacement using approved disposable records.
- Verify pending/approved restrictions and concurrent uploads server-side, including named Other identities and legacy replacements.
- Verify real single/bulk archive, invalid selections, partial outcomes and persistence after refresh using disposable conversations and approval.
- Validate all role/ownership combinations and private-note exclusion server-side, not only the tested account's receiving inbox.
- One existing live chat image displayed the placeholder; real attachment/storage delivery still needs diagnosis. Simulated media UI checks are not proof that every real image/document/voice asset is accessible.
- Real message/voice sends and retries, attachment delivery and stored multiline content were not exercised against production.
- The screenshot and recordings referenced inside the briefs were not attached in this request; review used the two supplied markdown briefs, current source and current screens.
- No unrelated dashboard, order, notification, payment, Best Sellers or simulator changes.

## 7. Files changed

**Shared controls/services:**
- `src/lib/apiServices.ts`
- `src/lib/verificationRules.ts`
- `src/lib/verificationDocumentMetadata.ts` (new)
- `src/lib/messagingInbox.ts` (new)
- `src/contexts/MessagingDockContext.tsx`
- `src/components/marketplace/MessageComposerInput.tsx` (new)
- `src/components/marketplace/ChatThread.tsx`
- `src/components/marketplace/FloatingMessagesButton.tsx`
- `src/components/marketplace/MessageAttachmentView.tsx`

**Affected screens:**
- `src/components/artisan/VerificationSection.tsx`
- `src/components/artisan/CustomerInquiries.tsx`
- `src/pages/admin/ArtisanDetail.tsx`
- `src/pages/admin/Messages.tsx`
- `src/pages/marketplace/Messages.tsx`
- `src/pages/marketplace/MessageThread.tsx`

**Tests and documentation:**
- `tests/artisan-verification.test.ts`
- `tests/messaging-inbox.test.ts` (new)
- `tests/playwright/admin-messaging-regression.spec.ts`
- `tests/playwright/messaging-classification.spec.ts`
- `backend-changes/05-verification-document-names.md` (new)
- `backend-changes/06-messaging-visibility-and-bulk-delete.md` (new)
- `backend-changes/README.md`
- `AGENTS.md`, `roadmap.md`, and this report.