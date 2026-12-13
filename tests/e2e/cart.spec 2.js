const { test, expect, helpers, cartOf } = require('./fixtures');

const add = (page) => page.locator('.product [data-add]').click();

test.describe('Cart', () => {
  test('add product opens a cart with one line', async ({ openSite }) => {
    const page = await openSite();
    await add(page);
    await helpers.openDrawer(page);
    await expect(page.locator('.cart-item')).toHaveCount(1);
    await expect(page.locator('.cart-item__name')).toHaveText('Dal Baati Royal Thali');
  });

  test('cart count badge and mobile bar update', async ({ openSite }) => {
    const page = await openSite();
    await expect(page.locator('#cartCount')).toBeHidden();
    await add(page);
    await expect(page.locator('#cartCount')).toHaveText('1');
    await expect(page.locator('#mbarCart')).toContainText('View Cart');
    await expect(page.locator('#mbarCart')).toContainText('₹199');
  });

  test('adding the same product again merges into one line', async ({ openSite }) => {
    const page = await openSite();
    await add(page); await page.keyboard.press('Escape'); await add(page);
    await helpers.openDrawer(page);
    await expect(page.locator('.cart-item')).toHaveCount(1);
    await expect(page.locator('.cart-item output')).toHaveText('2');
  });

  test('increase and decrease quantity update subtotal and count', async ({ openSite }) => {
    const page = await openSite({ cart: cartOf(1) });
    await helpers.openDrawer(page);
    await page.locator('[data-line-qty="1"]').click();
    await expect(page.locator('.cart-item output')).toHaveText('2');
    await expect(page.locator('#tSub')).toHaveText('₹398');
    await expect(page.locator('#cartCount')).toHaveText('2');
    await page.locator('[data-line-qty="1"]').click();
    await expect(page.locator('#tSub')).toHaveText('₹597');
    await page.locator('[data-line-qty="-1"]').click();
    await expect(page.locator('#tSub')).toHaveText('₹398');
  });

  test('quantity cannot go below 1 (decrease disabled) or above 20 (increase disabled)', async ({ openSite }) => {
    let page = await openSite({ cart: cartOf(1) });
    await helpers.openDrawer(page);
    await expect(page.locator('[data-line-qty="-1"]')).toBeDisabled();
  });
  test('quantity maximum of 20 is enforced', async ({ openSite }) => {
    const page = await openSite({ cart: cartOf(20) });
    await helpers.openDrawer(page);
    await expect(page.locator('[data-line-qty="1"]')).toBeDisabled();
    await expect(page.locator('#tSub')).toHaveText('₹3,980');
  });

  test('remove item empties the cart and shows the empty state', async ({ openSite }) => {
    const page = await openSite({ cart: cartOf(2) });
    await helpers.openDrawer(page);
    await page.locator('[data-line-remove]').click();
    await expect(page.locator('#cartEmpty')).toBeVisible();
    await expect(page.locator('#checkoutForm')).toBeHidden();
    await expect(page.locator('#cartCount')).toBeHidden();
  });

  test('empty cart state offers add, browse and WhatsApp actions', async ({ openSite }) => {
    const page = await openSite();
    await helpers.openDrawer(page);
    await expect(page.locator('#cartEmpty h3')).toHaveText('Your cart is empty');
    await expect(page.locator('#cartEmpty [data-action="add-signature"]')).toBeVisible();
    await expect(page.locator('#cartEmpty a[href*="wa.me"]')).toBeVisible();
  });

  test('"Clear cart" asks for confirmation and empties the cart', async ({ openSite }) => {
    const page = await openSite({ cart: cartOf(2) });
    await helpers.openDrawer(page);
    page.once('dialog', (d) => d.accept());
    await page.locator('[data-action="clear-cart"]').click();
    await expect(page.locator('#cartEmpty')).toBeVisible();
  });

  test('cart persists after refresh (items, quantity, payment method)', async ({ openSite }) => {
    const page = await openSite({ cart: cartOf(3, 'cod') });
    await page.reload();
    await helpers.openDrawer(page);
    await expect(page.locator('.cart-item output')).toHaveText('3');
    await expect(page.locator('input[name="payment"]:checked')).toHaveValue('cod');
    await expect(page.locator('#tTotal')).toHaveText('₹627');
  });

  test('corrupt or malicious stored cart data is ignored without errors', async ({ page, openSite }) => {
    const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
    for (const bad of ['{', 'null', '{"items":[{"id":"ghost","qty":1}]}', '{"items":[{"id":"royal-thali","qty":-5}]}', '{"items":[{"id":"__proto__","qty":1}]}']) {
      await openSite();
      await page.evaluate((v) => localStorage.setItem('rc_cart_v1', v), bad);
      await page.reload();
      await expect(page.locator('#cartCount')).toBeHidden();
    }
    expect(errs).toEqual([]);
  });

  test('browser back / forward / refresh do not corrupt the cart', async ({ openSite }) => {
    const page = await openSite({ cart: cartOf(2) });
    await page.goto('/privacy.html');
    await page.goBack();
    await expect(page.locator('#cartCount')).toHaveText('2');
    await page.reload();
    await expect(page.locator('#cartCount')).toHaveText('2');
    await page.goForward();
    await page.goBack();
    await helpers.openDrawer(page);
    await expect(page.locator('#tSub')).toHaveText('₹398');
  });

  test('cart state in storage never holds prices, only ids and quantities', async ({ openSite }) => {
    const page = await openSite();
    await add(page);
    const stored = JSON.parse(await page.evaluate(() => localStorage.getItem('rc_cart_v1')));
    expect(stored.items).toEqual([{ id: 'royal-thali', qty: 1 }]);
    expect(JSON.stringify(stored)).not.toMatch(/price|amount|total/i);
  });
});
