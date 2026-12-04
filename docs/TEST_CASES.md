# Test cases

Generated from the last full run (`test-results/results.json`) plus the node:test suites. Re-run `npm test` to refresh the status. Status here is the real result of that run.

## Unit (`tests/unit/*.test.js`) — 39 tests
Pricing (10): confirmed price table (1/2/3 thalis online + COD), online price, COD once per order, quantity multiplication and multi-product subtotal, integer paise, zero/negative/fractional/string/oversize quantities rejected, invalid and inherited product ids rejected, unknown/unconfirmed prices never payable, empty order and unknown payment method rejected, currency formatting.

Cart (13): add, merge same item, quantity cap, unknown product ignored, remove, increase/decrease, minimum 1, no mutation, empty cart, persistence round-trip, corrupt stored data (14 variants), duplicate stored lines collapse.

Validation (9): complete customer, empty name, invalid phone (and valid forms), missing address, delivery area, missing payment selection, invalid quantity, enquiry-only product blocked, client amount ignored, multiple errors.

Consistency (7): HTML products == fixture, Worker catalogue == fixture, menu.json has the catalogue with no prices, no obsolete offers, confirmed facts present, canonical + relative assets, no secrets/UPI ids.

## Payments Worker (`payments/worker/test/worker.test.mjs`) — 35 tests
Pricing and tampering, validation, order creation and idempotency, Razorpay outage, signature verification (valid/invalid/wrong token/other order/amount mismatch/authorized capture/failed/unreachable/repeat), webhooks (invalid signature, raw-body signature, captured, duplicate, delayed, failed-then-captured, order.paid, mismatches, unknown order, second payment), status endpoint and PII gating, CORS, rate limit, config guards, log hygiene, catalogue and secrets scans.

## Browser tests (Playwright) — 191 tests

### accessibility.spec.js (17)

| # | Test | Result |
|---:|---|---|
| 1 | axe (WCAG 2.1 A/AA): home page has no violations | PASS |
| 2 | axe: checkout drawer open with a cart has no violations | PASS |
| 3 | axe: checkout with validation errors visible has no violations | PASS |
| 4 | axe: payment success panel has no violations | PASS |
| 5 | axe: payment failure panel has no violations | PASS |
| 6 | axe: privacy page has no violations | PASS |
| 7 | keyboard: first Tab stop is a visible skip link that jumps to the main content | PASS |
| 8 | keyboard: focused controls show a visible focus indicator | PASS |
| 9 | semantic structure: one h1, no skipped heading levels, landmarks present | PASS |
| 10 | form fields have labels (including payment radios) | PASS |
| 11 | images have alt text; icon-only buttons and links have accessible names | PASS |
| 12 | drawer: opens with focus inside, traps Tab, Escape closes and focus returns to the opener | PASS |
| 13 | drawer: page behind it is inert while open | PASS |
| 14 | mobile menu: Escape closes it and returns focus to the menu button | PASS |
| 15 | form errors are announced (live region / alert) and linked to their fields | PASS |
| 16 | reduced motion: smooth scrolling and animations are disabled | PASS |
| 17 | colour contrast of brand text/background pairs meets WCAG AA | PASS |

### analytics.spec.js (12)

| # | Test | Result |
|---:|---|---|
| 1 | GA4 is not loaded while no measurement ID is configured (no fake IDs) | PASS |
| 2 | add_to_cart carries GA4 items (id, name, price, quantity) and fires once per add | PASS |
| 3 | remove_from_cart, view_cart and begin_checkout events | PASS |
| 4 | view_item_list fires once when the menu is reached (also on a phone-sized viewport) | PASS |
| 5 | view_item fires once when the signature thali is seen | PASS |
| 6 | enquiry events use the agreed names: whatsapp_click, meal_plan_enquiry, trial_enquiry | PASS |
| 7 | COD order: add_payment_info + whatsapp_click + cod_order_requested, and NEVER purchase | PASS |
| 8 | purchase fires ONLY after verified payment, with the transaction id and verified value | PASS |
| 9 | purchase: unique transaction id, verified value, no duplicate on refresh or repeated checks | PASS |
| 10 | payment_failed fires on failure and purchase does not | PASS |
| 11 | no event ever contains the customer name, phone, address or landmark | PASS |
| 12 | no duplicate events for a single action (add_to_cart, begin_checkout, view_cart) | PASS |

### cart.spec.js (13)

| # | Test | Result |
|---:|---|---|
| 1 | add product opens a cart with one line | PASS |
| 2 | cart count badge and mobile bar update | PASS |
| 3 | adding the same product again merges into one line | PASS |
| 4 | increase and decrease quantity update subtotal and count | PASS |
| 5 | quantity cannot go below 1 (decrease disabled) or above 20 (increase disabled) | PASS |
| 6 | quantity maximum of 20 is enforced | PASS |
| 7 | remove item empties the cart and shows the empty state | PASS |
| 8 | empty cart state offers add, browse and WhatsApp actions | PASS |
| 9 | "Clear cart" asks for confirmation and empties the cart | PASS |
| 10 | cart persists after refresh (items, quantity, payment method) | PASS |
| 11 | corrupt or malicious stored cart data is ignored without errors | PASS |
| 12 | browser back / forward / refresh do not corrupt the cart | PASS |
| 13 | cart state in storage never holds prices, only ids and quantities | PASS |

### checkout.spec.js (19)

| # | Test | Result |
|---:|---|---|
| 1 | checkout opens with the order form | PASS |
| 2 | empty submit shows every required-field error, marks fields invalid and focuses the first | PASS |
| 3 | phone validation rejects bad numbers and accepts +91 / 0 / spaced forms | PASS |
| 4 | errors clear as the customer fixes the fields | PASS |
| 5 | payment method: online is the default, COD can be chosen, selection persists | PASS |
| 6 | pricing in the UI: 1 thali(s) – online = ₹199 | PASS |
| 7 | pricing in the UI: 1 thali(s) – cod = ₹229 | PASS |
| 8 | pricing in the UI: 2 thali(s) – online = ₹398 | PASS |
| 9 | pricing in the UI: 2 thali(s) – cod = ₹428 | PASS |
| 10 | pricing in the UI: 3 thali(s) – online = ₹597 | PASS |
| 11 | pricing in the UI: 3 thali(s) – cod = ₹627 | PASS |
| 12 | checkout summary matches the cart line | PASS |
| 13 | COD order builds the correct WhatsApp URL and message | PASS |
| 14 | online order (payment service not configured) is an honest WhatsApp request, not a payment | PASS |
| 15 | rapid repeated submits open WhatsApp only once | PASS |
| 16 | cart is NOT cleared by the WhatsApp handoff | PASS |
| 17 | fallback link and copy button appear after submit | PASS |
| 18 | form fields use mobile-friendly input types and autocomplete | PASS |
| 19 | delivery area is stated and must be confirmed (Whitefield only) | PASS |

### homepage.spec.js (11)

| # | Test | Result |
|---:|---|---|
| 1 | homepage loads successfully with the brand headline | PASS |
| 2 | logo and brand name are visible and link home | PASS |
| 3 | every main-navigation link scrolls to an existing section, below the sticky header | PASS |
| 4 | hero primary CTA goes to the menu | PASS |
| 5 | hero secondary CTA is a WhatsApp link to the confirmed number | PASS |
| 6 | desktop header shows exactly one WhatsApp order button (regression) | PASS |
| 7 | footer: contact, social, privacy links are present and correct | PASS |
| 8 | no broken internal navigation: every #anchor has a target, privacy page links back | PASS |
| 9 | unverified FSSAI number is not displayed (owner must confirm first) | PASS |
| 10 | no obsolete promotions are rendered | PASS |
| 11 | no console errors or page errors on load | PASS |

### menu.spec.js (14)

| # | Test | Result |
|---:|---|---|
| 1 | menu section loads with the intro and search | PASS |
| 2 | all five categories are present in the category navigation and as sections | PASS |
| 3 | all 32 catalogue entries are present exactly once | PASS |
| 4 | category sizes: 1 + 17 + 5 + 6 + 3 | PASS |
| 5 | product descriptions render (no empty cards) | PASS |
| 6 | Dal Baati Royal Thali: ₹199 online, ₹229 COD, inclusions, no churma, ~2 hours | PASS |
| 7 | monthly plans: confirmed prices and inclusions | PASS |
| 8 | enquiry-only dishes show "Price on enquiry" and no fabricated price or cart button | PASS |
| 9 | only the Royal Thali can be added to the cart | PASS |
| 10 | trial section keeps the price unconfirmed (WhatsApp enquiry only) | PASS |
| 11 | every enquiry link is a WhatsApp link mentioning its dish | PASS |
| 12 | product images load, have alt text and are not distorted | PASS |
| 13 | menu search filters by name and description, and recovers | PASS |
| 14 | FAQ answers use native disclosure and open on click | PASS |

### payment.spec.js (38)

| # | Test | Result |
|---:|---|---|
| 1 | 1. backend creates a valid payment order | PASS |
| 2 | 2. correct amount reaches the backend: 1/2/3 thalis = 19900/39800/59700 paise | PASS |
| 3 | 3. backend ignores a manipulated frontend amount, price, discount and status | PASS |
| 4 | 4. invalid / enquiry-only product ids are rejected and Razorpay is never called | PASS |
| 5 | 5. invalid quantities are rejected | PASS |
| 6 | COD is refused by the payment service (COD stays on the WhatsApp flow) | PASS |
| 7 | 6. valid payment signature is accepted → paid, verified with Razorpay | PASS |
| 8 | 7. invalid payment signature is rejected and the order stays unpaid | PASS |
| 9 | 8. valid webhook signature is accepted and confirms the payment independently of the browser | PASS |
| 10 | 9. invalid webhook signature is rejected (401) and changes nothing | PASS |
| 11 | 10. a duplicate webhook is processed only once | PASS |
| 12 | 11. payment success updates the CORRECT order only | PASS |
| 13 | 12. payment failure does not mark the order paid (and a later retry can succeed) | PASS |
| 14 | 14. pending: if Razorpay cannot be reached the order stays pending (HTTP 202), never paid | PASS |
| 15 | 17. payment amount must equal the order amount (mismatch is NOT marked paid) | PASS |
| 16 | a payment belonging to another order cannot pay this order | PASS |
| 17 | 18. secrets are never returned by any endpoint | PASS |
| 18 | 19. customer details are not exposed in public responses | PASS |
| 19 | 20. payment status is decided by the backend: an unknown or forged order reference is rejected | PASS |
| 20 | CORS: a foreign origin cannot use the API | PASS |
| 21 | Online Payment shows Pay Securely, the lock note and the method labels; no QR / UPI ID / phone | PASS |
| 22 | COD stays on the WhatsApp flow even when payments are enabled (₹229, no Razorpay order) | PASS |
| 23 | success: order ref, amount, payment ref; cart cleared only after backend confirmation; server order is paid | PASS |
| 24 | optional WhatsApp message after payment contains the required fields | PASS |
| 25 | success never depends on WhatsApp opening (window.open blocked) | PASS |
| 26 | failure: message shown, cart and details kept, nothing marked paid | PASS |
| 27 | 13. cancelled checkout preserves the cart, offers retry or COD, and retry reuses the same order | PASS |
| 28 | 14. pending payment stays pending: not marked paid, cart kept, tells the customer not to pay again, then resolves | PASS |
| 29 | 15. refresh after payment shows the confirmed result from the backend and creates no duplicate order | PASS |
| 30 | refresh while the payment window is open: backend is asked, never assumed paid | PASS |
| 31 | 16. repeated clicks create ONE order and open ONE payment window | PASS |
| 32 | invalid signature from the browser: shown as not completed, order NOT paid | PASS |
| 33 | 20. a forged success record in browser storage is not believed (backend decides) | PASS |
| 34 | Razorpay amount comes from the server even if the page prices are tampered | PASS |
| 35 | payment service unreachable at checkout: clear message, nothing charged, cart kept | PASS |
| 36 | Razorpay Checkout script fails to load: clear message, nothing charged | PASS |
| 37 | browser storage holds no secrets, signatures or personal data for payments | PASS |
| 38 | payments disabled by default: site behaves as the honest WhatsApp flow (no Razorpay loaded) | PASS |

### responsive.spec.js (48)

| # | Test | Result |
|---:|---|---|
| 1 | page layout: no horizontal overflow, no clipped text, undistorted images, cards fit | PASS |
| 2 | navigation is usable (menu button on small screens, links on desktop) and hero buttons do not overlap | PASS |
| 3 | touch controls: visible buttons and form-less links are at least 44px tall | PASS |
| 4 | cart and checkout drawer: fits the screen, inputs are readable (≥16px), submit button reachable | PASS |
| 5 | payment panel (success) fits the drawer | PASS |
| 6 | footer is laid out inside the viewport with usable links | PASS |
| 7 | page layout: no horizontal overflow, no clipped text, undistorted images, cards fit | PASS |
| 8 | navigation is usable (menu button on small screens, links on desktop) and hero buttons do not overlap | PASS |
| 9 | touch controls: visible buttons and form-less links are at least 44px tall | PASS |
| 10 | cart and checkout drawer: fits the screen, inputs are readable (≥16px), submit button reachable | PASS |
| 11 | payment panel (success) fits the drawer | PASS |
| 12 | footer is laid out inside the viewport with usable links | PASS |
| 13 | page layout: no horizontal overflow, no clipped text, undistorted images, cards fit | PASS |
| 14 | navigation is usable (menu button on small screens, links on desktop) and hero buttons do not overlap | PASS |
| 15 | touch controls: visible buttons and form-less links are at least 44px tall | PASS |
| 16 | cart and checkout drawer: fits the screen, inputs are readable (≥16px), submit button reachable | PASS |
| 17 | payment panel (success) fits the drawer | PASS |
| 18 | footer is laid out inside the viewport with usable links | PASS |
| 19 | page layout: no horizontal overflow, no clipped text, undistorted images, cards fit | PASS |
| 20 | navigation is usable (menu button on small screens, links on desktop) and hero buttons do not overlap | PASS |
| 21 | touch controls: visible buttons and form-less links are at least 44px tall | PASS |
| 22 | cart and checkout drawer: fits the screen, inputs are readable (≥16px), submit button reachable | PASS |
| 23 | payment panel (success) fits the drawer | PASS |
| 24 | footer is laid out inside the viewport with usable links | PASS |
| 25 | page layout: no horizontal overflow, no clipped text, undistorted images, cards fit | PASS |
| 26 | navigation is usable (menu button on small screens, links on desktop) and hero buttons do not overlap | PASS |
| 27 | touch controls: visible buttons and form-less links are at least 44px tall | PASS |
| 28 | cart and checkout drawer: fits the screen, inputs are readable (≥16px), submit button reachable | PASS |
| 29 | payment panel (success) fits the drawer | PASS |
| 30 | footer is laid out inside the viewport with usable links | PASS |
| 31 | page layout: no horizontal overflow, no clipped text, undistorted images, cards fit | PASS |
| 32 | navigation is usable (menu button on small screens, links on desktop) and hero buttons do not overlap | PASS |
| 33 | touch controls: visible buttons and form-less links are at least 44px tall | PASS |
| 34 | cart and checkout drawer: fits the screen, inputs are readable (≥16px), submit button reachable | PASS |
| 35 | payment panel (success) fits the drawer | PASS |
| 36 | footer is laid out inside the viewport with usable links | PASS |
| 37 | page layout: no horizontal overflow, no clipped text, undistorted images, cards fit | PASS |
| 38 | navigation is usable (menu button on small screens, links on desktop) and hero buttons do not overlap | PASS |
| 39 | touch controls: visible buttons and form-less links are at least 44px tall | PASS |
| 40 | cart and checkout drawer: fits the screen, inputs are readable (≥16px), submit button reachable | PASS |
| 41 | payment panel (success) fits the drawer | PASS |
| 42 | footer is laid out inside the viewport with usable links | PASS |
| 43 | page layout: no horizontal overflow, no clipped text, undistorted images, cards fit | PASS |
| 44 | navigation is usable (menu button on small screens, links on desktop) and hero buttons do not overlap | PASS |
| 45 | touch controls: visible buttons and form-less links are at least 44px tall | PASS |
| 46 | cart and checkout drawer: fits the screen, inputs are readable (≥16px), submit button reachable | PASS |
| 47 | payment panel (success) fits the drawer | PASS |
| 48 | footer is laid out inside the viewport with usable links | PASS |

### seo.spec.js (19)

| # | Test | Result |
|---:|---|---|
| 1 | page title exists and names the business | PASS |
| 2 | meta description exists | PASS |
| 3 | canonical URL is the verified GitHub Pages address | PASS |
| 4 | Open Graph and Twitter metadata exist; titles carry the confirmed tagline, not an old one | PASS |
| 5 | og:image file exists | PASS |
| 6 | sitemap.xml is reachable and lists the canonical page | PASS |
| 7 | robots.txt is reachable, allows crawling and points to the sitemap | PASS |
| 8 | structured data: valid JSON-LD for the local business with no fabricated ratings or reviews | PASS |
| 9 | structured data prices only the Royal Thali (confirmed) — never enquiry-only dishes | PASS |
| 10 | html lang and viewport are set | PASS |
| 11 | no missing local assets: every src/href/url() on the page returns 200 | PASS |
| 12 | no root-relative URLs (GitHub Pages project path safe) | PASS |
| 13 | no unexpected console errors and no failed critical requests | PASS |
| 14 | images are optimised: modern formats / SVG, each under 200 KB, total under 1 MB | PASS |
| 15 | lazy loading: below-the-fold images are lazy, the hero image is not | PASS |
| 16 | layout stability: every image reserves space (width/height) and CLS stays under 0.1 | PASS |
| 17 | fonts: Lora and DM Sans are self-hosted WOFF2 with font-display: swap (no third-party font request) | PASS |
| 18 | scripts are deferred and the page needs no jQuery or large library | PASS |
| 19 | JS and CSS stay small (budget: JS < 60 KB, CSS < 120 KB, uncompressed) | PASS |
