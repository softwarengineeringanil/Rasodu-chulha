# Deployment (GitHub Pages, branch publishing)

Official URL: **https://softwarengineeringanil.github.io/Rasodu-chulha/**. The site is plain static files published by ONE workflow, `.github/workflows/jekyll-gh-pages.yml` (Settings -> Pages -> Source: **GitHub Actions**), which builds with Jekyll so the `exclude:` list in `_config.yml` keeps `payments/`, `tests/`, `tools/`, `data/`, `docs/` and `node_modules/` out of the published site. `.github/workflows/tests.yml` only runs tests and never deploys. A second deploy workflow (the old `static.yml` uploaded the whole repository root) was removed; do not add another.

## Prerequisites
- A repository named exactly `Rasodu-chulha` under the GitHub account **softwarengineeringanil** (a project site is served at `<account>.github.io/<repo>/`). A repository under another account (e.g. AnilMakhija) can never serve that URL.
- Settings -> Pages -> Build and deployment -> Source: **GitHub Actions**. `index.html` must be at the repository root. Pushes to `main` deploy automatically.

## Publish
1. Copy the project files (not `node_modules`, `.tmp`, `test-results`, `photos-inbox`) into the repository, commit and push to `main` normally. **Never force-push.**
2. Wait for the *pages build and deployment* run (Actions tab) to turn green.
3. Verify the live site (checklist below), then tick it off in `docs/TEST_REPORT.md`.

## Live checklist
Home loads; 47 prices correct (incl. the 9 Rice Combos, e.g. Matar Paneer with Rice ₹239, and the 6 ₹99 Store items) (Classic Masala Maggi ₹80); images load (31 + thali); Add to Cart, quantity, COD ₹30 once (thali x1/2/3 = ₹229/₹428/₹627); WhatsApp message; plans ₹3,770 / ₹4,550; no "Price on enquiry" on dishes; canonical/og:url/sitemap/robots on the official URL; no console errors.

## Old URL (https://anilmakhija.github.io/Rasodu-chulha/)
If that repository still exists and you control it, replace its `index.html` with `docs/old-url-redirect/index.html` (meta refresh + JS redirect + canonical to the official URL, `noindex`). Do not delete the old repository without approval. If you do not control it, nothing on this site references it.

## Online payments
Not live. `paymentApi` in `js/config.js` is empty, so "Online payment" uses the WhatsApp flow. See `payments/README.md` to deploy the Worker in Razorpay **test** mode; `ALLOWED_ORIGINS` is already set to `https://softwarengineeringanil.github.io`.
