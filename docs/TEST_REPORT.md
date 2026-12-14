# Test report — 4 Dec 2026

All numbers below come from a real run (`npm test`, 2 m 41 s, Chromium, Linux). Nothing is estimated.

## Summary

| Test category | Total | Passed | Failed | Blocked |
|---|---:|---:|---:|---:|
| Unit (pricing, cart, validation, consistency) | 39 | 39 | 0 | 0 |
| UI / E2E (homepage, menu, cart, checkout) | 57 | 57 | 0 | 0 |
| Payment: Playwright API + UI (real Worker, mocked Razorpay) | 38 | 38 | 0 | 0 |
| Payment: Worker unit/API (`payments/worker/test`) | 35 | 35 | 0 | 0 |
| Responsive (8 widths × 6 checks) | 48 | 48 | 0 | 0 |
| Accessibility (axe WCAG 2.1 A/AA + manual-style checks) | 17 | 17 | 0 | 0 |
| SEO / performance | 19 | 19 | 0 | 0 |
| Analytics (mocked gtag) | 12 | 12 | 0 | 0 |
| **Total** | **265** | **265** | **0** | **0** |

Lighthouse (run on the final local build, headless Chromium, default throttling): **mobile** performance 95, accessibility 100, best-practices 100, SEO 100 (LCP 2.9 s, CLS 0, TBT 0 ms); **desktop** 100/100/100/100 (LCP 0.8 s, CLS 0). Lighthouse is not part of `npm test`.

## Baseline (before this work)
The repository had **no site tests**. Only the 35 payments-Worker tests existed (all passing). Live site checked by fetch: still the older build (no `core.js`/`pay.js`, FSSAI number shown, old OG title).

## Defects found by the new tests and fixed
| Found by | Defect | Fix |
|---|---|---|
| axe (accessibility) | 28 "Ask About This Dish" links had an accessible name that did not contain their visible text (WCAG 2.5.3) | `tools/build_menu.py` label now starts with the visible text; menu regenerated |
| axe | Three social-media cards: same WCAG 2.5.3 problem | `aria-label` removed; "(opens in a new tab)" added as screen-reader-only text |
| analytics test (earlier audit) | `purchase` re-sent on refresh; `view_item_list` never fired on phones | one-time purchase per order ref; observer margin |
| header test (earlier audit) | duplicate "Order on WhatsApp" on desktop | CSS fix |
Test-authoring mistakes found while writing the suite (not site bugs): wrong item count (26 vs 28), a selector not scoped to its category, measuring the drawer mid-animation, an over-strict font/format assumption (fonts are self-hosted WOFF2; `og-image.jpg` must stay JPEG).

## Do the tests really catch regressions? (mutation checks, then reverted)
| Deliberate breakage | Result |
|---|---|
| COD fee multiplied per unit | 3 unit tests and 2 browser pricing tests failed |
| Signature comparison always true | 5 Worker tests and 4 browser payment tests failed |
| Purchase de-duplication removed | the "no duplicate on refresh" test failed |
Files were restored byte-for-byte and the suites re-run green.

## Menu photography run (this iteration)
| Area | Result |
|---|---|
| Unit: image mapping contract (8) | 8/8 pass: unique `<id>.webp` paths, no duplicates, valid kinds, kind matches file reality |
| Browser, real site (3) | pass: unique mapping, no 404s, thali image matches menu.json; coverage printed: **30/31 menu photos present** (the supplied AI images, all labelled illustrative); Methi Matar Mushroom pending |
| Browser, fixture site with synthetic images for all 31 (12 checks, incl. 4 viewport sizes) | pass: all load, each card shows its own file, alt text, 4:3 frames at 320/390/768/1440, lazy+dimensions, fallback, CLS<0.1, illustrative label, cart/search/WhatsApp unaffected |
| Lighthouse (final build) | mobile 95/100/100/100 (LCP 2.9 s, CLS 0); desktop 100/100/100/100 |
The fixture images are synthetic colour tiles generated at test time (`.tmp/`, never published). They prove the layout and wiring, **not** the look of real food photos.

## Failed or blocked tests
None failed. None blocked. **Not covered by automation** (needs you or external access):

| Item | Why | Impact | Action | Needs you? |
|---|---|---|---|---|
| Real Razorpay test-mode checkout, real webhook delivery | Sandbox cannot reach Razorpay; no account/keys | Payment is proven against a faithful mock only | `payments/README.md` §5 | **Yes** |
| Live-site journey after deploy | Changes are not pushed; live is the old build | Fixes not visible to customers yet | Push, wait for Pages, repeat the manual checks in `tests/README.md` | **Yes** |
| GitHub Actions `tests.yml` | Only runs on GitHub | Unverified until first push | Push and check the run | Yes |
| GA4 real data | No measurement ID | Events tested with a mock only | Add `G-…` ID; check DebugView | **Yes** |
| iOS Safari / real phones, real WhatsApp | No devices | Chromium emulation only | Quick manual test | Yes |
| Firefox / WebKit | Only Chromium installed | Cross-browser untested | `npx playwright install` and add projects if wanted | Optional |

## Verification status
- **Implemented in code:** all of the above.
- **Passed automated tests:** 334/334 (local build: 55 unit, 36 Worker, 243 browser).
- **Passed manual testing:** visual review of hero, plans, menu, drawer and payment panels in screenshots at 320–1440 px.
- **Verified on the deployed website:** **No.** Live page fetched: older build still deployed.
- **Pending external:** Razorpay account/keys/webhook, GA4 ID, FSSAI confirmation, real photos, deploy.


## Supplied-image integration run
10-width sweep (320-1440) on the real site: 0 horizontal overflow, 31 images each, 0 broken, every frame exactly 4:5, 0 console errors, 0 failed local requests. Lighthouse mobile 95/100/100/100 (LCP 2.9 s, CLS 0, 621 KB), desktop 100/100/100/100. The image-weight test was changed from 'assets under 1 MB' to 'each menu photo under 80 KB, assets under 4 MB' because the photos are lazy-loaded.


## Price correction run
Regular prices for all 32 products were applied from the owner's list (typed independently into `tests/fixtures/products.js`, not read from the site) and every product is now cart-orderable. Executed: unit (55/55), Worker (36/36, incl. all 32 products priced server-side), browser (243/243, incl. `prices.spec.js`: each product through card -> cart -> online/COD totals, a mixed cart with quantity change/removal/refresh/payment switch/WhatsApp message amounts, and all 32 in one cart). 10-width sweep 320-1440: no overflow, no broken images, 0 console errors, 0 failed local requests. Lighthouse: mobile 94/100/100/100 (LCP 3.1 s, CLS 0), desktop 100/100/100/100.
Not verified: the printed flyer itself (the photograph was not attached, so prices come from the owner's message tables); the live site; real Razorpay.


## Official-URL / deployment-prep run (5 Dec 2026)
All absolute URLs now use https://softwarengineeringanil.github.io/Rasodu-chulha/ (canonical, og:url/image, twitter:image, JSON-LD, sitemap, robots, Worker CORS origin). Executed locally: unit 57/57 (incl. an old-URL scan and a build-fails-on-missing-image check), Worker 36/36, browser 243/243 = 336/336. NOT done: publishing (no GitHub access from this session), live-site verification, live Lighthouse, deployed payment server.

## Rice Combos update (13 Dec 2026)
Added the **Rice Combos** category (9 dishes from the owner's artwork) to `data/menu.json`; cards, structured data and the Worker catalogue are generated from it. The poster is a banner only (1080 px / 600 px WebP, 196 KB / 81 KB; original kept in `photos-source/`); individual dish photos stay `pending` because no per-dish photographs exist. Catalogue is now 41 entries (1 signature + 17 + 5 + 6 + 9 + 3 add-ons).
Prices: eight combos at ₹199 and Matar Paneer with Rice at ₹239, as given by the owner. The existing Sabzi Specials items are unchanged (Matar Paneer Gharwala ₹219, Methi Matar Mushroom ₹199). The artwork's "Methi Matar Mushroom" is stored as **Methi Matar Mushroom Rice Combo** so that no two entries share a name; the owner should confirm the name.
Executed on the final tree (Chromium only; no Safari/WebKit, iOS or Android device was available): unit 69/69, Worker 36/36, browser 268/268 = **373/373**, 0 failed, 0 skipped. New: 7 unit tests, 16 browser tests (incl. all ten widths 320-1440) and 9 per-product price tests via the fixture.
Existing assertions were updated only where the catalogue legitimately grew (32→41 entries, 31→40 cards, 5→6 categories); the all-names test was tightened so a longer dish name is never counted as a shorter one. Stepper buttons on photo-less cards are now 44x44 px. The Worker `MAX_LINES` cap is raised from 40 to 60 and the build fails if the catalogue ever exceeds it.

## ₹99 Store + new plan prices (13 Dec 2026)
- **Plans:** `data/menu.json` now has a `plans` block (Daily Roti Meal ₹3,770, Complete Ghar Ka Khana ₹4,550). `tools/build_menu.py` writes those prices into the plan cards, the FAQ, the "everyday" link and the JSON-LD, and **fails the build** if any other four-digit rupee amount is found in `index.html`, so an old price cannot survive. Old ₹3,700 / ₹4,800 are now listed as obsolete in the tests. The brief's name "Complete Thali" differs from the existing plan "Complete Ghar Ka Khana"; the existing name is kept and no duplicate plan was created. **Owner to confirm the name.** Inclusions are unchanged. Plans remain WhatsApp enquiries (not in the cart or the Worker catalogue).
- **₹99 Store:** six products at ₹99 (Veg Rava Bites and Veg Rava Appe are ONE product, named "Veg Rava Appe (Veg Rava Bites)"; "(4 pcs)" kept on Gulab Jamun and Plain Bread Pakoda). Descriptions only restate the dish names. **No photographs exist for these six items** (nor for the 9 Rice Combos or Methi Matar Mushroom): all are `pending`, shown as text cards; nothing was fabricated or reused. Catalogue is now 47 entries.
- **Executed on the final tree (Chromium only; no Safari/WebKit, iOS or Android device):** unit 80/80, Worker 36/36, browser 291/291 = **407/407**, 0 failed, 0 skipped. New: 11 unit tests (`store99.test.js`), 17 browser tests (`store99.spec.js`: store content, six-item cart with quantity/remove/COD/WhatsApp message incl. parentheses, mixed carts, empty cart, double-click = one handoff, chip + search, plan prices everywhere, Instagram utm/fbclid URL keeps a clean canonical, ten widths 320-1440) and 6 per-product price tests.
- Assertions changed only where the catalogue legitimately grew (41→47 entries, 40→46 cards, 6→7 categories) or the approved plan prices changed.

## Complete Thali rename, image manifest, ₹527 example (14 Dec 2026)
- Owner confirmed the plan name **Complete Thali** (previously "Complete Ghar Ka Khana"). Treated as a **rename of the same package**: inclusions (2 roti, rice, dal, sabzi, salad or curd) and price basis unchanged apart from the new ₹4,550. Renamed in `data/menu.json` (plan id `complete-thali`, trial "Complete Thali — One Day Trial"), the plan card, FAQ, enquiry links and tests. "Everyday Ghar Ka Khana" (a section label, not a plan) is untouched. Owner to confirm that "Complete Thali" is not meant to be a *new* package alongside the old one.
- No image-generation tool was available, so no images were created. `docs/IMAGE_MANIFEST.md` lists the 7 required images with prompts, the 9 Rice Combo entries still lacking photos, and the ingest steps.
- Added the owner's cart example (Thali ×2 + Corn Pakoda = ₹497, COD ₹30 once = ₹527) as a unit test and a browser test that also checks the WhatsApp message.
- Executed (Chromium only; no Safari/WebKit, iOS or Android device): unit 81/81, Worker 36/36, browser 292/292 = **409/409**, 0 failed, 0 skipped.
