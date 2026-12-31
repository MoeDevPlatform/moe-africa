# MOE visual fidelity specification

## Brand and foundation
- Reuse the existing logo and actual HSL tokens: primary `150 100% 13%`, secondary `21 63% 52%`, accent `45 87% 63%`, background `45 60% 93%`. Dark-mode overrides remain intact.
- Surface token `45 60% 98%` provides a quieter ivory canvas; card stays white. No replacement brand palette.
- Inter for UI, product names and metadata; Playfair Display for page and editorial headings.
- Desktop page headings 40px; mobile 32px. Section headings retain 24–30px. Product titles 16px, body 16px, supporting metadata 12–14px.
- Marketplace containers max 1320px, 16px phone gutters and 32px tablet/desktop gutters. Customer accounts max 1120px.
- Standard corners 8px; dashboard-specific storefront preview retains its established cap/overlap. Shadows are restrained and token-based.

## Shared patterns
- Product cards: square, stable image frame; `object-contain` preserves the uploaded product; title, artisan attribution, optional description, genuine price and existing detail action. No invented ratings.
- Artisan cards: work image, business name, category, supplied previews, genuine rating/no-review state, location/delivery, quiet tags, profile and eligibility-controlled custom action.
- Desktop navigation: logo/search/utilities on the first row, existing discovery links and category control on the second. Tablet/phone use the existing menu and a visible search row.
- Underline tabs: horizontally scrollable, left-aligned, active primary underline, visible text labels on phones.
- Forms: readable labels, 44px shared inputs, existing validation unchanged; product form groups and sticky Save/Cancel footer. Dialogs retain viewport edge gaps.
- Buttons: forest primary; card/bordered secondary; quiet ghost. Existing focus rings, disabled states and control handlers preserved.
- Empty states are unframed, with genuine existing wording. Loading skeletons and retry states remain in place.

## Responsive behavior
- Product catalogue: two columns on phones, three on tablets, four on desktop; artisan directory retains one/two/three columns.
- Product detail: meaningful gallery beside purchasing information on desktop; stacked content and existing sticky actions on phones. Gallery tools wrap and fullscreen thumbnails scroll.
- Storefront: shorter cover followed by identity on an opaque surface, avoiding text over photography; existing Products/Reviews/About and contact actions preserved.
- Small product shelves remain content-sized rather than duplicating items; no blank filler cards. Carousels retain manual controls and their existing sources.
- Dashboard preserves responsive product table/cards and scrollable tabs; no order or verification state changes.

### Test Tools and Verification extensions (provisional presentation)

- Test Orders use the same compact Admin listing language as other management pages, with an explicit simulated/test-order label, separate payment and fulfilment status badges, a dialog for the existing creation fields and a mobile record list. Search and page controls are client-side because the current endpoint returns an array without page/total metadata; this is not a replacement for server-backed pagination.
- Document Verification uses the shared identity/status/review pattern and a structured review sheet. Missing or inaccessible stored files are presented as unavailable with an actionable explanation; no placeholder document, fabricated preview or status transition is introduced.
- These are route-scoped presentation rules only. Simulator authorization, storage/proxy behavior, review permissions, audit history and all backend contracts remain authoritative. Exact spacing and token changes beyond the existing Admin foundation remain provisional.
- Verification queues use a 10-record default with 10/20/50 controls where the assembled queue supports client pagination; summary counts and explicit file-availability labels make pending work scannable without implying that a missing stored object was reviewed successfully.
- Custom Orders and Disputes use the same compact search/filter and responsive record language as other operational pages. Case actions remain in their existing controls; the dispute detail dialog is informational and does not introduce refund or compensation policy. Category cards navigate to the existing filtered Products workspace, and detail pages expose deterministic in-app back links rather than relying only on browser history.

## Admin redesign implementation standard
- Eligible Admin lists render one responsive presentation per breakpoint: desktop tables at `min-width: 640px`, mobile record lists below that breakpoint. Empty, loading and error states belong to the active presentation only.
- Admin navigation uses a resilient branded asset with a compact initials fallback, an independently scrolling menu and active-item scroll-into-view. Account identity is shown as an avatar/initial, display name and secondary email.
- The Dashboard command-centre pattern leads with verified KPIs, actionable review queues, a data-backed marketplace pulse and compact secondary insights. It must not invent trend series, comparison rates or unavailable metrics.
- Technical endpoint/debug labels are excluded from administrator-facing copy. Operational explanations use plain language while preserving legitimate IDs, audit information and actionable errors.
- Behaviour metrics use a balanced responsive grid: two columns on small screens, three at intermediate widths and five equal cards only when the viewport supports it. This is a layout standard, not a new analytics definition.
- Orders use a scannable desktop management table and compact mobile records with the same server-backed data, while preserving separate payment and fulfilment statuses and clearly marking simulated orders. Order Details uses labelled sections for identity, fulfilment, Finance summary and activity; Finance queues use compact case records with claim ownership, stage, amount and contextual View Case navigation. These are presentation patterns only and do not grant permissions or change lifecycle transitions.
- Order status management is initiated from an explicit Order Details action and confirmed in a viewport-contained accessible dialog; the listing does not expose an overflowing mutation menu. Customer specifications use labelled fields and bounded measurement tables, with unsupported/internal metadata omitted from ordinary presentation. Terminal orders show a neutral review/completion next action rather than a stale operational action.

## Review evidence
Live preview inspected at 360×800, 390×844, 822×634 and 1440×1000, plus 1280×1800 captures. Representative catalogue, artisan directory, product detail, storefront, settings, orders and wishlist had no document-level horizontal overflow. Gallery fullscreen, product navigation, account payment tab and mobile menu were exercised. No frontend Playwright test files were created; temporary browser inspection scripts are outside the repository.

Signed-in account persistence, populated orders/messages, artisan dashboard and submission workflows remain unverified: the external authentication service has no preview session. No supplied screen recording was available. Reference research used accessible first-party Etsy search guidance, Jumia listings and Fiverr results; exact reference mobile layouts and Afrikrea's current site could not be inspected.
