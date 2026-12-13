# Tests

Repeatable tests for the website and the payments service. Test tooling lives in the repository root (`package.json`, `playwright.config.js`) and `tests/`; none of it is published to GitHub Pages (`_config.yml` excludes it).

**Nothing here places a real order, opens real WhatsApp, calls Razorpay, or sends data to Google.** Razorpay is replaced by a mock, the Checkout window by a stub, `window.open` is captured, and `window.gtag` is a recording fake.

## Run

```bash
npm install
npx playwright install chromium      # once; downloads the browser
npm test                             # everything: unit + worker + browser
npm run test:unit                    # js/core.js pricing, cart, validation + catalogue consistency (node:test, ~1 s)
npm run test:worker                  # payments Worker: signatures, webhooks, idempotency, CORS, limits (node:test, ~2 s)
npm run test:e2e                     # Playwright browser tests (~3 min)
npx playwright test payment          # one file / one group
npx playwright test -g "pricing"     # by title
npm run test:report                  # open the HTML trace viewer data after a failure (test-results/)
```

`npm run test:e2e` starts two local servers itself (see `playwright.config.js`): the static site on `:4173` and the payments mock on `:4787` (the real Worker code from `payments/worker/src` with an in-memory KV and a mocked Razorpay). Failures keep a screenshot and a trace in `test-results/`.

## Layout

| Path | What |
|---|---|
| `tests/unit/pricing.test.js` | integer-paise pricing, COD once per order, invalid ids/quantities/prices |
| `tests/unit/cart.test.js` | add/merge/remove/increase/decrease, min/max, persistence, corrupt storage |
| `tests/unit/validation.test.js` | name, phone, address, area, payment selection, enquiry-only items, amounts |
| `tests/unit/consistency.test.js` | HTML products == Worker catalogue == fixtures; no old offers/prices; no secrets/UPI ids; canonical URL |
| `payments/worker/test/worker.test.mjs` | Worker API tests (fake KV + mocked Razorpay) |
| `tests/e2e/homepage.spec.js` | brand, navigation, CTAs, footer, links, console errors |
| `tests/unit/store99.test.js` | ₹99 Store (six items, names, quantities, no invented claims) and the monthly plan prices in every place they appear, old prices gone, build fails on a stray price |
| `tests/e2e/ricecombos.spec.js` | Rice Combos section: nine dishes and prices, poster, mixed order + WhatsApp message, chip/search, poster-failure fallback, ten widths 320-1440 |
| `tests/unit/ricecombos.test.js` | Rice Combos data: names, prices, unique ids, pending photos, poster files, rendered cards, no invented claims |
| `tests/e2e/menu.spec.js` | categories, all 47 entries, prices, images, search, FAQ |
| `tests/e2e/prices.spec.js` | every one of the 47 products through the UI (card price, cart, online/COD totals), mixed/47-line carts, quantity change, removal, refresh, WhatsApp message amounts |
| `tests/e2e/cart.spec.js` | cart behaviour, persistence, refresh/back, corrupt storage |
| `tests/e2e/checkout.spec.js` | validation, payment choice, pricing table, WhatsApp message, duplicate submit |
| `tests/e2e/payment.spec.js` | the 20 payment cases (API + UI states) |
| `tests/e2e/responsive.spec.js` | 8 widths × 6 checks |
| `tests/e2e/accessibility.spec.js` | axe (WCAG 2.1 A/AA), keyboard, focus, drawer, reduced motion, contrast |
| `tests/e2e/seo.spec.js` | metadata, sitemap/robots, JSON-LD, assets, lazy loading, CLS, budgets |
| `tests/e2e/analytics.spec.js` | GA4 event names/params, purchase rules, no PII (mocked gtag) |
| `tests/e2e/fixtures.js` | page wired to the mock service, checkout stub, helpers |
| `tests/fixtures/*.js` | deterministic products, pricing table, 47-name menu, customers |
| `tests/support/*.mjs` | static server and payments mock server |

## Changing a price or product
Edit `data/menu.json`, run `python3 tools/build_menu.py`, and update `tests/fixtures/products.js` (the independently typed expected prices). `consistency.test.js` fails if they disagree.

## Not covered by automation (manual / needs your accounts)
- **Real Razorpay test-mode checkout** (needs your Razorpay account): follow `payments/README.md` §5 with Razorpay's official test cards/UPI, and confirm the webhook shows "delivered" in the dashboard.
- **Live site after deploy**: open https://softwarengineeringanil.github.io/Rasodu-chulha/, add the thali, check the totals, send a COD order to WhatsApp (this one is real: stop at the WhatsApp screen), check Pay Securely only once `paymentApi` is set.
- **GA4 data**: requires your measurement ID; DebugView in Google Analytics shows live events.
- **Lighthouse / Core Web Vitals**: run on the deployed URL (the suite checks budgets and layout shift, not Lighthouse scores).
- **Real phones**: iOS Safari keyboard and WhatsApp hand-off.

## CI
`.github/workflows/tests.yml` runs `npm ci`, installs Chromium and runs `npm test` on every push/PR. It has not been run on GitHub yet (it only runs after you push), so treat it as unverified until the first green run.

## Photography tests
`tests/e2e/photography.spec.js` runs against the real site (:4173, coverage report) and a generated fixture site (:4174, built by `tests/support/build-photo-fixture.js` in global setup, with a synthetic image for every dish). `REQUIRE_ALL_PHOTOS=1` makes missing real photos a failure. Workflow for adding photos: see `docs/PHOTOGRAPHY.md`.
