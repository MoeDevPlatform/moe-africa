# Admin Customer Messages — all-pages selection verification

## Result

The master checkbox now selects every eligible record in the complete filtered inbox, not just the ten displayed rows. Selection survives pagination, individual exclusions affect only that record, category/search changes clear selection, and bulk archive dispatches the complete selected set through source-specific operations. Only confirmed successful targets leave the selection; unconfirmed targets remain for retry.

## Pagination finding

Display pagination is **client-side**. Before displaying the inbox, the existing conversation loader already traverses server pagination, while the existing Contact Us loader retrieves its paginated source. No additional directory fetch or new server endpoint was added for Select All. The isolated test supplied 25 conversations through three server response pages plus five Contact Us records, producing 30 mixed records over three display pages. Clicking Select All caused no further list requests.

The subsequently supplied server files confirm Contact Us archiving and a **200-ID conversation bulk limit**, which the frontend now respects with sequential batches. They also reveal a **500-record Contact Us cap before pagination**; the frontend refuses that capped directory rather than calling it all results. Removing that server cap or adding a server-owned all-matching contract is an external dependency.

## Scenario report

These PASS results are **frontend runtime verification against isolated, locally intercepted API responses**, not real-server/database verification. The running application was exercised through sign-in, selection, page navigation, search, archive confirmation and readback using Python Playwright's available Chromium at 822 × 634. All external requests were intercepted; no production records were accessed or modified.

| Scenario | Result | Observed result |
|---|---|---|
| Select All on page one includes pages two and three | PASS | 30 selected; later-page checkboxes checked |
| Selected count equals total eligible matches | PASS | 30 selected, then 29 after one exclusion |
| Page navigation preserves selection | PASS | Page two → three → two retained all selections/exclusion |
| Unchecking one record excludes only it | PASS | Conversation 11 unchecked; other 29 retained |
| Changing filters does not retain unrelated selections | PASS | Category change and submitted search each cleared selection; Contact Us filter selected only five |
| Master checkbox reflects all matching results | PASS | Checked for 30/30; indeterminate for 29/30 |
| Bulk archive processes records across every page | PASS | Submitted 24 conversation IDs, including ID 25, plus five Contact Us IDs |
| Mixed conversation types remain independently identified | PASS | Contact Us IDs 1–5 did not enter the conversation archive request as Contact Us targets; overlapping numeric identities stayed separate |
| Partial failures retain only unconfirmed targets | PASS | Conversation 23 and Contact Us 3 remained selected; other 27 selected records removed |
| Retry processes only failures | PASS | Retry submitted conversation 23 and Contact Us 3; successful conversation 23 then left selection |
| Unselected records remain untouched | PASS | Conversation 11 stayed visible, unchecked, and absent from archive requests |
| Real server authorization and independent filter application | NOT TESTED | No isolated server/database access; explicit-ID archive currently does not transmit filter predicates |
| Durable real-server mixed-source archive and reload | NOT TESTED | Contact Us archive contract confirmed from source, but not deployed/runtime-tested; legacy support-ticket archive is unsupported |
| All matching results above the server's Contact Us cap | NOT TESTED | Uploaded source caps at 500; frontend fails safely at that boundary pending external server correction |
| Capped-directory safety warning | PASS | Isolated runtime check returned 500 Contact Us records; warning shown, master checkbox unavailable, no archive requests issued |

## Automated checks

- `bun test tests/admin-message-selection.test.ts tests/messaging-inbox.test.ts`: **35 PASS, 0 FAIL**, including 501 conversations dispatched as 200/200/101, failed-batch preservation, strict Contact Us identity confirmation and the 500-record cap guard.
- Python Playwright isolated runtime flows: **PASS** for the three-page frontend scenarios and separate capped-directory safety check, with no uncaught page errors in the three-page flow.
- Existing Node Playwright regressions and the new all-pages spec: **runner FAIL / scenarios NOT TESTED by that runner**. The installed Node runner requires Chromium headless shell revision 1200, absent in this sandbox. Python Playwright's installed browser was used for runtime verification instead; Node launch failures are not counted as passing tests.
- The broad `test:playwright` script additionally collects the local simulator spec, which requires an unavailable external Prisma client. The narrower `test:e2e` invocation reached browser launch and confirmed the revision mismatch.
- Preview diagnostics reported `build OK`; no manual build/typecheck was run.

## Files changed

- `src/pages/admin/Messages.tsx`: complete filtered selection, all-page state/label, persistent page selection, complete bulk targets and filter clearing.
- `src/lib/adminMessageSelection.ts`: shared eligible/matching identity, selection state, selection retention and target resolution.
- `src/lib/apiServices.ts`, `src/lib/messagingInbox.ts`, `tests/messaging-inbox.test.ts`: fail-safe handling for the uploaded server's capped Contact Us directory.
- `tests/admin-message-selection.test.ts`: focused three-page, exclusion, complete deletion and retry tests.
- `tests/playwright/admin-messages-all-pages.spec.ts`: persistent isolated three-page browser scenarios with mocked sign-in and blocked external API traffic.
- `backend-changes/08-admin-messages-all-matching-selection.md`: current-prompt-only server confirmations and missing filter/authorization verification.
- `AGENTS.md`, `roadmap.md`, and this report: corrected selection architecture and task status.

## Remaining limitation

The isolated frontend correction passed, but independent server filter enforcement, Contact Us coverage above the server cap, and durable mixed-source deletion are **not claimed complete**. They require external server corrections and disposable database records described in `backend-changes/08-admin-messages-all-matching-selection.md`; Contact Us archiving itself is now confirmed from the supplied source. No support-ticket archive route was invented.

No migration, backend implementation, production mutation or deployment was performed.