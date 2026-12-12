# Deploy checklist (current)

Publishing: GitHub Pages via the single workflow `.github/workflows/jekyll-gh-pages.yml` (Settings -> Pages -> Source = **GitHub Actions**). It builds with Jekyll, so `_config.yml` `exclude:` keeps `payments/`, `tests/`, `tools/`, `data/`, `docs/`, `node_modules/` and these checklists out of the published site. Do not add a second deploy workflow, and never upload the repository root as the artifact. Full steps: `docs/DEPLOYMENT.md`.

## 1. Address
Official URL: `https://softwarengineeringanil.github.io/Rasodu-chulha/` (canonical, `og:url`, `og:image`, `twitter:image`, JSON-LD, robots.txt, sitemap.xml, Worker CORS origin). To move to a custom domain use `python3 set-domain.py https://your-real-domain.in`, then `python3 tools/build_menu.py`.

## 2. Social preview image
`assets/og-image.jpg` (1200x630) is a plain brand card. Replace it with a photo-based card when you have a real kitchen photo.

## 3. Photos
Menu photos are the supplied AI images, labelled "Illustrative image". Replace them with real kitchen photos using `docs/PHOTOGRAPHY.md`. Methi Matar Mushroom still needs an image.

## 4. Prices and offers
Prices live only in `data/menu.json` (paise). There is no active offer: the old opening offer and CHULHA15 are gone. Do not add promotional or crossed-out prices without an approved offer. Double Meal Plan and the one-day trial stay enquiry-only until their prices are confirmed.

## 5. Google Analytics 4 (optional)
Set `gaMeasurementId` in `js/config.js` (e.g. `G-XXXXXXXXXX`). Events and rules: README "Analytics". No personal data is sent; `cod_order_requested` and `whatsapp_click` are not purchases.

## 6. Online payment
Not configured: `paymentApi` in `js/config.js` is empty, so "Online payment" uses the WhatsApp flow. Deploy the Worker (`payments/README.md`) in Razorpay **test** mode first. Never put keys in the repository or in front-end files.

## 7. Facts only the owner can supply
Address, opening hours, delivery fee, cancellation rules, the FSSAI number (hidden until confirmed against the licence). None are on the site or in structured data, and nothing was invented.

## 8. Before going live
- Run `npm test` (unit, Worker, browser) and confirm all pass.
- Test the order flow and WhatsApp message on a real phone (Android and iPhone).
- Check the live site at 320, 375, 414, 768 and 1280 px and run Lighthouse on the live URL.
- Read `privacy.html` and confirm it matches how WhatsApp chats and any payment data are handled.
