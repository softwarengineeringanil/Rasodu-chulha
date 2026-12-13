const { test, expect, helpers, cartOf } = require('./fixtures');
const { PRICING_TABLE } = require('../fixtures/products.js');

test.describe('Checkout (WhatsApp / COD flow, payments service not configured)', () => {
  test('checkout opens with the order form', async ({ openSite }) => {
    const page = await openSite({ cart: cartOf(1) });
    await helpers.openDrawer(page);
    await expect(page.locator('#checkoutForm')).toBeVisible();
    await expect(page.locator('#fName')).toBeVisible();
  });

  test('empty submit shows every required-field error, marks fields invalid and focuses the first', async ({ openSite }) => {
    const page = await openSite({ cart: cartOf(1) });
    await helpers.openDrawer(page);
    await page.locator('#submitBtn').click();
    await expect(page.locator('#eName')).toHaveText('Please enter your name.');
    await expect(page.locator('#ePhone')).toContainText('valid 10-digit');
    await expect(page.locator('#eAddress')).toContainText('delivery address');
    await expect(page.locator('#eArea')).toContainText('Whitefield');
    await expect(page.locator('#fName')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('#fName')).toBeFocused();
    await expect(page.locator('#formMsg')).toContainText('fix the highlighted fields');
    expect(await page.evaluate(() => window.__opened.length)).toBe(0);
  });

  test('phone validation rejects bad numbers and accepts +91 / 0 / spaced forms', async ({ openSite }) => {
    const page = await openSite({ cart: cartOf(1) });
    await helpers.openDrawer(page);
    await helpers.fillCustomer(page);
    for (const bad of ['12345', '5876543210', 'abcdefghij']) {
      await page.fill('#fPhone', bad); await page.locator('#submitBtn').click();
      await expect(page.locator('#ePhone')).toBeVisible();
    }
    for (const good of ['+91 98765 43210', '09876543210', '9876543210']) {
      await page.fill('#fPhone', good);
      await page.locator('#submitBtn').click();
      await expect(page.locator('#ePhone')).toBeHidden();
      await page.evaluate(() => { window.__opened.length = 0; });
      await page.waitForTimeout(2700);                 // double-submit guard window
    }
  });

  test('errors clear as the customer fixes the fields', async ({ openSite }) => {
    const page = await openSite({ cart: cartOf(1) });
    await helpers.openDrawer(page);
    await page.locator('#submitBtn').click();
    await page.fill('#fName', 'Asha');
    await expect(page.locator('#eName')).toBeHidden();
  });

  test('payment method: online is the default, COD can be chosen, selection persists', async ({ openSite }) => {
    const page = await openSite({ cart: cartOf(1) });
    await helpers.openDrawer(page);
    await expect(page.locator('input[name="payment"]:checked')).toHaveValue('online');
    await page.check('input[value="cod"]');
    await expect(page.locator('input[name="payment"]:checked')).toHaveValue('cod');
    await page.reload(); await helpers.openDrawer(page);
    await expect(page.locator('input[name="payment"]:checked')).toHaveValue('cod');
  });

  for (const [qty, payment, paise] of PRICING_TABLE) {
    test(`pricing in the UI: ${qty} thali(s) – ${payment} = ₹${paise / 100}`, async ({ openSite }) => {
      const page = await openSite({ cart: cartOf(qty) });
      await helpers.openDrawer(page);
      await page.check(`input[value="${payment}"]`);
      await expect(page.locator('#tTotal')).toHaveText('₹' + paise / 100);
      await expect(page.locator('#tSub')).toHaveText('₹' + (199 * qty));
      if (payment === 'cod') { await expect(page.locator('#tCodRow')).toBeVisible(); await expect(page.locator('#tCod')).toHaveText('₹30'); }
      else await expect(page.locator('#tCodRow')).toBeHidden();
    });
  }

  test('checkout summary matches the cart line', async ({ openSite }) => {
    const page = await openSite({ cart: cartOf(3) });
    await helpers.openDrawer(page);
    await expect(page.locator('.cart-item__name')).toHaveText('Dal Baati Royal Thali');
    await expect(page.locator('.cart-item__unit')).toHaveText('₹199 each');
    await expect(page.locator('.cart-item__total')).toHaveText('₹597');
    await expect(page.locator('.cart-item output')).toHaveText('3');
  });

  test('COD order builds the correct WhatsApp URL and message', async ({ openSite }) => {
    const page = await openSite({ cart: cartOf(2) });
    await helpers.openDrawer(page);
    await page.check('input[value="cod"]');
    await helpers.fillCustomer(page);
    await page.locator('#submitBtn').click();
    const opened = await page.evaluate(() => window.__opened);
    expect(opened.length).toBe(1);
    expect(opened[0]).toMatch(/^https:\/\/wa\.me\/916355538898\?text=/);
    const msg = decodeURIComponent(opened[0].split('text=')[1]);
    expect(msg).toContain('1. Dal Baati Royal Thali × 2 — ₹199 each = ₹398');
    expect(msg).toContain('Subtotal: ₹398');
    expect(msg).toContain('COD charge: ₹30 (added once per order)');
    expect(msg).toContain('*Total payable: ₹428*');
    expect(msg).toContain('Cash on Delivery');
    expect(msg).toContain('Name: Asha Rao');
    expect(msg).toContain('Mobile: 9876543210');
    expect(msg).toContain('12 Test Street, Whitefield');
    expect(msg).toContain('confirmed only after you reply');
    expect(msg).not.toMatch(/Paid/i);
  });

  test('online order (payment service not configured) is an honest WhatsApp request, not a payment', async ({ openSite }) => {
    const page = await openSite({ cart: cartOf(2) });
    await helpers.openDrawer(page);
    await helpers.fillCustomer(page);
    await expect(page.locator('#submitBtn')).toContainText('Send Order on WhatsApp');
    await expect(page.locator('input[value="online"] ~ span')).toContainText('does not take payments');
    await page.locator('#submitBtn').click();
    const msg = decodeURIComponent((await page.evaluate(() => window.__opened))[0].split('text=')[1]);
    expect(msg).toContain('*Total payable: ₹398*');
    expect(msg).toContain('Online payment (no COD charge)');
    expect(msg).not.toContain('COD charge:');
    await expect(page.locator('#sent')).toContainText('not confirmed until we reply');
  });

  test('rapid repeated submits open WhatsApp only once', async ({ openSite }) => {
    const page = await openSite({ cart: cartOf(1) });
    await helpers.openDrawer(page);
    await helpers.fillCustomer(page);
    await page.evaluate(() => { const f = document.querySelector('#checkoutForm'); for (let i = 0; i < 5; i++) f.requestSubmit(); });
    expect((await page.evaluate(() => window.__opened)).length).toBe(1);
    await expect(page.locator('#submitBtn')).toBeDisabled();
  });

  test('cart is NOT cleared by the WhatsApp handoff', async ({ openSite }) => {
    const page = await openSite({ cart: cartOf(1, 'cod') });
    await helpers.openDrawer(page);
    await helpers.fillCustomer(page);
    await page.locator('#submitBtn').click();
    await expect(page.locator('.cart-item')).toHaveCount(1);
    expect(JSON.parse(await page.evaluate(() => localStorage.getItem('rc_cart_v1'))).items.length).toBe(1);
  });

  test('fallback link and copy button appear after submit', async ({ openSite }) => {
    const page = await openSite({ cart: cartOf(1) });
    await helpers.openDrawer(page);
    await helpers.fillCustomer(page);
    await page.locator('#submitBtn').click();
    await expect(page.locator('#sentLink')).toHaveAttribute('href', /^https:\/\/wa\.me\/916355538898\?text=/);
    await expect(page.locator('#copyBtn')).toBeVisible();
  });

  test('form fields use mobile-friendly input types and autocomplete', async ({ openSite }) => {
    const page = await openSite({ cart: cartOf(1) });
    await helpers.openDrawer(page);
    await expect(page.locator('#fPhone')).toHaveAttribute('type', 'tel');
    await expect(page.locator('#fPhone')).toHaveAttribute('inputmode', 'numeric');
    await expect(page.locator('#fName')).toHaveAttribute('autocomplete', 'name');
    await expect(page.locator('#fAddress')).toHaveAttribute('autocomplete', 'street-address');
  });

  test('delivery area is stated and must be confirmed (Whitefield only)', async ({ openSite }) => {
    const page = await openSite({ cart: cartOf(1) });
    await helpers.openDrawer(page);
    await expect(page.locator('.area-note')).toContainText('Whitefield');
    await expect(page.locator('#fArea')).not.toBeChecked();
  });
});
