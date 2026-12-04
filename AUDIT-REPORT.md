# Rasodu Chulha — Website Audit Report (3 Dec 2026)

**Legend:** Implemented = code written · Tested = exercised in a real browser/test runner against the *local build* · Verified on live = checked on https://anilmakhija.github.io/Rasodu-chulha/ · Pending external = needs your account/approval · **Not verified** = could not be checked from here.

## A. Executive summary
- **Overall:** a solid, fast, accessible static site (Lighthouse mobile 95/100/100/100, desktop 100 across; no console errors; no horizontal overflow at 8 widths; WCAG-style checks clean). Main risks were not visual: **analytics could not measure the funnel** (no GA4 ID, non-standard events, one event that never fired on phones), **a purchase event would double-count on refresh**, **an unverified FSSAI number was public**, and **two small consistency/regression bugs**.
- **Live site (fetched):** is the *older* build — no payments, no privacy payments section, FSSAI number shown, OG title with a non-confirmed tagline. Everything fixed below exists only in the delivered zip until you push it.
- **Data accuracy:** prices, inclusions, 32-item catalogue and enquiry-only rules are correct and consistent. No old offers/coupons/prices found anywhere in source.
- **Ordering/payment:** COD/WhatsApp flow works (₹199/₹229/₹398/₹428). Razorpay is **implemented and tested against mocks only**; needs your Razorpay account and deployment. **Not verified** against real Razorpay.
- **Biggest customer problems:** (1) duplicate header "Order on WhatsApp" button on desktop (fixed); (2) monthly-plan photos don't show roti/rice/sabzi (needs your photos); (3) nothing tells a customer a paid order reached the kitchen except Razorpay's dashboard (needs a notification channel).

## B. Previous change verification
| Requested change | Status | Evidence | Action |
|---|---|---|---|
| Production domain | **Done** | Live HTML canonical/OG = anilmakhija URL; sitemap/robots/JSON-LD match; no CNAME | none |
| Menu restoration (32 entries) | **Done** | Browser test: 0 of 32 names missing, 0 duplicates; live page reports 29 dishes + 3 add-ons | none |
| Pricing consistency | **Done** | Only ₹199, ₹229, ₹30, ₹3,700, ₹4,800 in source; Worker catalogue test fails if prices diverge | none |
| Obsolete offers (CHULHA15, 25%, ₹4,200 etc.) | **Done** | grep across all source: none | none |
| Cart & checkout | **Done** | Add/qty/remove/persist/validation/double-submit/empty state all pass (₹199/398/229/428) | none |
| Monthly plans & trial as enquiry | **Done** | Plans ₹3,700/₹4,800; trial price null → "ask on WhatsApp" | owner to confirm trial price |
| Reviews not fabricated | **Done** | Section only invites feedback | none |
| Responsive design | **Done** | 320/360/375/390/414/768/1024/1440: 0px overflow, no <44px targets | none |
| SEO | **Mostly done** | Canonical, OG, Twitter, JSON-LD valid, sitemap, robots OK. Fixed OG/Twitter title tagline. Title 63 chars and description 174 chars may truncate in Google (Low) | optionally shorten |
| Accessibility | **Done** | Labels, landmarks, skip link, focus-visible, reduced motion, drawer Esc + focus return; Lighthouse 100 | none |
| FSSAI claim | **Was a defect** | Number displayed on live page and privacy page, never verified | hidden; you confirm → re-enable |
| Analytics | **Missing → implemented** | `gaMeasurementId` empty; events non-standard; `menu_view` never fired on phones | add your GA4 ID |
| Razorpay | **Implemented, Tested (mocks), Pending external** | 35 Worker tests + 44 browser tests pass; no real Razorpay run possible here | follow `payments/README.md` |
| Real food photography | **Partial** | Plans show dal and salad photos only; no roti/rice/sabzi photo; hero photo provenance **not verified** (looks stylised; confirm it is a real photo of your food) | owner photos |

## C. UI/UX findings
| # | Where | Problem → customer impact | Fix | Priority |
|---|---|---|---|---|
| 1 | Header, desktop ≥1100px | Two "Order on WhatsApp" buttons (one in nav, one right). My earlier 44px nav-link rule overrode the hide rule. Looks like a bug, wastes space | **Fixed** (verified 1 CTA at 1100/1440; mobile menu keeps its CTA) | High |
| 2 | Monthly plans | Photos (salad, dal) don't show the plan's roti/sabzi/rice → weaker trust | Provide real photos named in README; **needs you** | Medium |
| 3 | Hero image | Cannot confirm it is a real photo of your food; if AI/stock it undermines "authentic homemade" | Replace with own photo if not real; **needs you** | Medium |
| 4 | Mobile fold | Sticky bottom bar covers the hero's secondary WhatsApp button at first view (still reachable, bar duplicates the action) | Acceptable; optional: hide hero secondary CTA <400px | Low |
| 5 | Title/description | 63/174 chars; Google may truncate | Optional trim | Low |
| 6 | Checkout (new) | Pay Securely, lock note, clear states, details kept on failure | Implemented, tested | — |

## D. Data audit
- **Incorrect prices:** none. **Missing products:** none (32/32). **Duplicates:** none. **Wrong inclusions:** none found (Royal Thali: dal, baati, garlic chutney, pickle, salad; churma excluded).
- **Outdated offers:** none. **Conflicting info:** OG/Twitter title used "Ghar Jaisa Swad, Dil Se Bana" instead of the confirmed tagline → **fixed**.
- **Unverified claims:** FSSAI number → **hidden pending your confirmation**. Hero photo provenance (see C3). JSON-LD lists 34 MenuItems (32 + 2 trial options) — correct, no prices for enquiry items.
- **Missing business details:** trial price (intentionally absent), opening hours/delivery cut-off times (not provided; not invented).
- **Single source of truth:** menu = `data/menu.json` → generator; cart product ids/prices mirrored in `payments/worker/src/catalog.js` and **checked by a test**.

## E. Analytics findings
- **Observed metrics:** none. GA4 ID is empty and no analytics access was available. **No traffic, conversion or revenue figures can be reported.**
- **Before:** events `cart_open`, `checkout_start`, `product_click`, `whatsapp_order_click`, `menu_view`, `*_click` — non-standard; `menu_view` **never fired on phones** (needed 20% of a section taller than the screen).
- **Bugs fixed:** (a) `purchase` fired again on every refresh of the success screen (duplicate revenue) → now once per order reference; (b) `menu_view` threshold.
- **Now implemented & tested (no PII sent, verified):** `view_item_list, view_item, select_item, add_to_cart, remove_from_cart, view_cart, begin_checkout, add_payment_info, purchase, payment_failed, whatsapp_click(source), meal_plan_enquiry, trial_enquiry`, plus `cod_order_requested`. COD is **not** reported as a purchase.
- **Pending external:** create a GA4 property and put its `G-…` ID in `js/config.js`. Add a consent/notice decision if you want (current privacy page describes measurement).
- **Funnel drop-offs:** cannot be assessed without data. Suggested funnel: view_item_list → add_to_cart → view_cart → begin_checkout → add_payment_info → purchase / cod_order_requested.

## F. Technical & security findings
- **Payment (Tested vs mocks):** server-side amount; signature + Razorpay fetch; signed, idempotent webhooks; duplicate-payment flag; no secrets in repo/frontend (tested); no QR/UPI ID/phone in checkout; paid only after backend confirmation; refresh-after-payment and interrupted payment recovered from backend. **Not verified:** real Razorpay account, real webhooks, real UPI/card flows, live-mode switch.
- **Found & fixed:** payment record in the browser held a digest of customer details → now only a short digest, so no readable personal data is stored (tested).
- **Limits:** KV rate limiting is best-effort (add Cloudflare rate-limit rule); refunds manual; no kitchen notification besides Razorpay dashboard notes and the optional WhatsApp message.
- **Deployment:** `_config.yml` excludes `payments/`, `tools/`, `data/` from Pages. I could not read the GitHub repo or Actions workflow (rate-limited/not allow-listed): **Not verified**. Relative paths preserved; no CNAME.
- **Performance:** Lighthouse mobile 95 (LCP 2.9 s on throttled mobile, CLS 0, TBT 60 ms), desktop 100. Assets 681 KB total, none >150 KB. 9 unused logo/icon variants in `assets/` (brand kit; harmless).
- **Accessibility:** no unlabeled controls, one h1, no heading skips, drawer inert + Esc + focus return.

## G. Prioritised plan
1. **Critical (done in code):** duplicate purchase event; unverified FSSAI hidden; payment storage privacy. **Needs you:** Razorpay account/keys/webhook, then set `paymentApi`.
2. **High:** desktop duplicate CTA (**done**); GA4 events (**done**, needs your ID); paid-order notification channel (**needs decision**: email or WhatsApp automation).
3. **Medium:** real plan photos; confirm hero photo is yours; confirm FSSAI, trial price; OG tagline (**done**).
4. **Low:** trim title/description; consider smaller mobile hero CTA stack; optional unused-asset cleanup.

## Outstanding for you
Push the zip to GitHub (Pages redeploys) · confirm FSSAI number · create GA4 ID · Razorpay KYC/test keys/deploy Worker/webhook · real photos · trial price · decide order-notification channel.
