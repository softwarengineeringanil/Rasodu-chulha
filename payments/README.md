# Rasodu Chulha — Secure online payments (Razorpay Standard Checkout)

How it works, in one paragraph: the website (GitHub Pages) never handles money or secrets. When a customer presses **Pay Securely**, the site sends the cart and delivery details to a small **Cloudflare Worker** (`payments/worker`). The Worker recalculates the price from its own catalogue (₹199 per Dal Baati Royal Thali online), creates the Razorpay order with the secret key, and returns only the order id and the public Key ID. The site opens Razorpay's own payment window. After payment the Worker verifies Razorpay's signature **and** asks Razorpay for the payment, and a Razorpay **webhook** independently confirms it. An order counts as paid only when the Worker says so.

```
Browser (GitHub Pages) ──POST /api/orders──────────▶ Worker ──create order──▶ Razorpay
        ◀── orderRef, token, razorpayOrderId, keyId ──┘
Browser ──opens Razorpay Checkout (card/UPI/netbanking/wallet entered ONLY there)
Browser ──POST /api/payments/verify (signature)──▶ Worker ──fetch payment──▶ Razorpay  ⇒ paid
Razorpay ──POST /api/razorpay/webhook (signed)───▶ Worker                                ⇒ paid (independent)
```

All 47 menu products (the thali, dishes, Rice Combos, ₹99 Store items and paratha add-ons) have confirmed regular prices and can be paid online; the server prices every order from `payments/worker/src/catalog.js`, which is **generated** from `data/menu.json` by `python3 tools/build_menu.py` (never edit it by hand). Cash on Delivery (₹30 once per order) stays on the WhatsApp flow. Monthly plans, one-day trials and the double meal plan are not payable here: they remain WhatsApp enquiries.

## 1. Razorpay account (you must do this)
1. Sign up at <https://razorpay.com> with the business details.
2. Complete **KYC / activation** (business type, PAN, bank account, website URL `https://softwarengineeringanil.github.io/Rasodu-chulha/`, and the privacy/contact pages). Live payments need Razorpay's approval; **test mode works immediately**.
3. Dashboard → **Settings → Payment Methods**: enable the methods you want (UPI, cards, netbanking, wallets). Razorpay shows only enabled methods. Then edit `onlineMethodsLabel` in `js/config.js` so the label on the site lists only what is enabled.
4. Dashboard → **Settings → Payment Capture**: set **automatic capture** (the Worker also captures an "authorized" payment as a safety net).
5. Switch the dashboard to **Test Mode**, then **Settings → API Keys → Generate Test Key**. Copy the **Key Id** (`rzp_test_…`) and **Key Secret** (shown once).

## 2. Deploy the Worker (test mode first)
```bash
cd payments/worker
npm install
npx wrangler login
npx wrangler kv namespace create ORDERS        # paste the printed id into wrangler.toml
npx wrangler secret put RAZORPAY_KEY_ID        # rzp_test_...
npx wrangler secret put RAZORPAY_KEY_SECRET
npx wrangler secret put RAZORPAY_WEBHOOK_SECRET   # make up a long random string; reuse it in step 3
npx wrangler secret put ORDER_TOKEN_SECRET        # another long random string (e.g. `openssl rand -hex 32`)
npx wrangler deploy
```
`wrangler.toml` holds only non-secret values: `ENVIRONMENT` (`test`/`production`) and `ALLOWED_ORIGINS` (the site origin). The Worker refuses to run if a live key is used in `test`, or a test key in `production`. Names are listed in `worker/.dev.vars.example` (placeholders only; copy to `.dev.vars` for local `wrangler dev`, never commit it).

Check: open `https://<your-worker>.workers.dev/api/health` → `{"ok":true,"configured":true,"mode":"test"}`.

## 3. Webhook
Razorpay Dashboard → **Settings → Webhooks → Add**:
- URL: `https://<your-worker>.workers.dev/api/razorpay/webhook`
- Secret: the same value you stored as `RAZORPAY_WEBHOOK_SECRET`
- Events: **payment.captured**, **payment.failed**, **order.paid**

The Worker checks the signature on the raw body, ignores repeated deliveries (event id), and ignores events for unknown orders. Razorpay retries failed deliveries for a while; the Worker also reconciles with Razorpay whenever the customer's page checks status.

## 4. Point the website at the Worker
In `js/config.js` set `paymentApi: 'https://<your-worker>.workers.dev'` and publish the site. While `paymentApi` is empty the site keeps its old WhatsApp-arranged flow and says it takes no payments.

## 5. Test in test mode
Use Razorpay's test cards/UPI (<https://razorpay.com/docs/payments/payments/test-card-details/>). Check: success, failure, closing the window, double-clicking Pay, refreshing after paying, and that the order shows **Paid** in Razorpay and the webhook shows as delivered.

## 6. Go live (production checklist)
- [ ] Razorpay KYC/activation approved; live payment methods enabled; settlement bank verified
- [ ] Dashboard in Live Mode → generate **Live** keys (`rzp_live_…`)
- [ ] `wrangler.toml`: `ENVIRONMENT = "production"`; re-run `wrangler secret put RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` with the live keys
- [ ] Create a **new live webhook** (live mode has its own list) with a **new** secret; `wrangler secret put RAZORPAY_WEBHOOK_SECRET`; same 3 events
- [ ] `ALLOWED_ORIGINS` = exactly the production site origin; `wrangler deploy`
- [ ] `/api/health` shows `"mode":"production"`
- [ ] One real ₹199 order end to end, then refund it from the Razorpay dashboard
- [ ] Add a Cloudflare rate-limiting rule on `/api/*` (the built-in limit is best-effort) and enable email alerts for webhook failures in Razorpay
- [ ] Decide who watches new paid orders (see "Seeing paid orders" below) and who issues refunds
- [ ] Confirm the FSSAI number on the site, and review `privacy.html`

## Seeing paid orders (kitchen)
Each Razorpay order carries the order reference, items, customer name, phone, address, landmark, preferences and instructions in its **notes**, visible in Dashboard → Transactions → the payment → Notes. After paying, the customer can also tap an optional "Send order details on WhatsApp" button. There is no public order dashboard or unauthenticated order API. Recommended follow-up: add an email/WhatsApp notification for paid orders.

## Data kept
Orders are stored in Cloudflare KV: paid for 400 days, unpaid for 30 days, webhook event ids for 3 days. No card/UPI/bank data ever reaches the site or Worker. Logs contain only order refs and status words (no secrets, signatures or customer details).

## Tests
`cd payments/worker && npm test` runs 35 tests with a fake KV and a mocked Razorpay API (pricing, tampering, signatures, webhooks, idempotency, CORS, rate limit, config guards, logging, catalogue ↔ website price match).

## Changing a price
Edit the price (in paise) in `data/menu.json`, run `python3 tools/build_menu.py` (it regenerates the menu cards and the Worker catalogue together), update `tests/fixtures/products.js`, then redeploy the Worker. The test suite fails if any of them disagree.

## Known limits
- Cloudflare KV is not atomic, so rate limiting and duplicate-click protection are best-effort. For high volume use Durable Objects/D1 and a Cloudflare WAF rule.
- Refunds, including a customer who somehow pays twice (flagged `duplicate_payment_needs_refund`), are done manually in the Razorpay dashboard.
- Monthly plans are not recurring billing.
