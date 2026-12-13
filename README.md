# Rasodu Chulha website

Static HTML/CSS/JS site for GitHub Pages. No build step, no dependencies.

Live (official URL): https://softwarengineeringanil.github.io/Rasodu-chulha/

## Structure
```
index.html        Homepage (menu and plans are plain HTML, so they never load empty)
privacy.html      Privacy policy
css/styles.css    All styles
js/config.js      Business settings (edit here)
js/app.js         Cart, checkout, WhatsApp message, analytics hook
assets/logo/      Vector logos (primary, light, compact, symbol, simplified symbol, single-colour)
assets/icons/     Favicon (svg/png/ico), apple-touch-icon, 192/512 icons, social-icon (YouTube/Facebook profile picture)
assets/img/       Food photos (WebP)
assets/fonts/     Self-hosted Lora + DM Sans (woff2)
assets/og-image.jpg  1200x630 social sharing image
robots.txt, sitemap.xml
.github/workflows Pages deployment (Jekyll workflow, runs on push to main)
```
All asset paths are relative, so the site works from the `/Rasodu-chulha/` project path.

## Business settings (js/config.js)
- `whatsapp` — 916355538898 (country code 91 is required for wa.me links to work).
- `deliveryArea` — Whitefield, Bengaluru (used in checkout and the WhatsApp message). The visible homepage wording is in `index.html`.
- `codCharge` — ₹30, added once per order, only for Cash on Delivery.
- `trialPrice` — one-day trial price. `null` (unconfirmed) shows "Ask us on WhatsApp for the current one-day trial price." Set a number once confirmed.
- `gaMeasurementId` — optional Google Analytics ID (empty = no tracking; no personal data is ever sent).

There are no promotions or discount codes in the code. Do not add any without the business's approval.

## Prices to keep consistent
Dal Baati Royal Thali ₹199 online / ₹229 COD (₹30 COD charge once per order, from `js/config.js`). Double Meal Plans are not published until the owner confirms their prices.
Daily Roti Meal and Complete Ghar Ka Khana prices live in `data/menu.json` (`plans`); `python3 tools/build_menu.py` writes them into the plan cards, FAQ, the "everyday" link and the JSON-LD block, and fails if any other plan-sized price appears in the page. Edit the JSON only.

## Add a product
Copy the `<article class="product" data-product ...>` card into the right menu category and set `data-id` (unique), `data-name`, `data-price` (online price in ₹), image, description and COD text.
The cart, totals and WhatsApp message pick it up automatically. When a category gets a product, remove its "Ask on WhatsApp" enquiry card.

## Add a real customer review
Replace the `.reviews-empty` block inside `#reviewList` with the customer's exact words and the name they approved. Never add reviews without permission.

## Deploy / branch / rollback
```
git checkout -b final-update
git add -A && git commit -m "Update site"
git push -u origin final-update      # review, then merge to main (Pages deploys on push to main)
# rollback:
git revert <commit> && git push
```
If a `CNAME` file exists in the repo, GitHub Pages treats that domain as the site address. It was removed because the custom domain isn't set up. Only add it back once the domain is verified.

## Tests

`npm install && npx playwright install chromium && npm test` runs 265 automated tests (unit, payments Worker, browser). Details: `tests/README.md`, `docs/TEST_CASES.md`, `docs/TEST_REPORT.md`.

## Online payments (Razorpay)

Secure online payment lives in `payments/` (Cloudflare Worker) and `js/pay.js`. It is **switched off** until `paymentApi` in `js/config.js` is set. Follow `payments/README.md` (account, test keys, deploy, webhook, go-live checklist). Never put keys in this repository.

## Analytics (GA4)

Set `gaMeasurementId` in `js/config.js` (empty = nothing is loaded or sent). Events: `view_item_list`, `view_item`, `select_item`, `add_to_cart`, `remove_from_cart`, `view_cart`, `begin_checkout`, `add_payment_info` (`payment_type` online/cod), `purchase` (only after the payments service confirms payment, once per order reference), `payment_failed`, `whatsapp_click` (`source`), `meal_plan_enquiry`, `trial_enquiry`, plus `cod_order_requested` (a COD order *request*, deliberately not a purchase). No name, phone or address is ever sent.

## Production address
The official website URL is **https://softwarengineeringanil.github.io/Rasodu-chulha/** (owner decision, 5 Dec 2026). Canonical link, Open Graph, Twitter image, JSON-LD, sitemap and robots.txt all use it, and a test fails if any file mentions the old `anilmakhija.github.io` address. No `CNAME` file is used. The site is published by the single Jekyll Pages workflow (`.github/workflows/jekyll-gh-pages.yml`); the repository must live under the `softwarengineeringanil` account for that URL to serve it. Do not use the old URL as canonical.

If the address ever changes, update every absolute URL with:

    sed -i 's#softwarengineeringanil.github.io#NEWUSER.github.io#g' index.html privacy.html sitemap.xml robots.txt README.md tools/build_menu.py

## Photos still needed

The existing photos show Dal Baati, dal, salad, chutney and the chulha. There is no photograph of roti, rice or sabzi, so the monthly-plan and everyday sections only use photos of items that really are in those plans (dal, salad). To show real roti/sabzi/rice, add photos as `assets/img/daily-roti-meal.webp` and `assets/img/complete-ghar-ka-khana.webp` (720 px wide, WebP) and point the plan images in `index.html` at them.

## Editing the menu

The whole catalogue (Maggi & Indo-Chinese, Paratha & Curd, paratha add-ons, Sabzi Specials, plus the signature thali) with its **regular prices (in paise)**, and the two one-day trial options, live in `data/menu.json`. Never store promotional, crossed-out or historical prices. After editing it, run

    python3 tools/build_menu.py

from the repo root. It rewrites the marked blocks in `index.html` (cards with prices and Add to Cart, JSON-LD offers) and `payments/worker/src/catalog.js` as plain static HTML, so nothing needs building on GitHub Pages and the menu works without JavaScript. Old/historical prices are deliberately not stored. An entry with `price: null` and `priceStatus: "enquiry"` is rendered as a WhatsApp enquiry card and can never be paid for; give it a confirmed price to turn it into a cart item. The thali card in `index.html` is hand-written and the build fails if its `data-price` disagrees with `signature.price`.

## Menu photography
Every dish has a slot at `assets/images/menu/<id>.webp` (4:3). Add photos with `tools/prep_photos.py`, then `tools/build_menu.py`. See `docs/PHOTOGRAPHY.md`.
