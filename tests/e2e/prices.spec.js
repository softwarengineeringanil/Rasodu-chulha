// Every catalogue product, driven through the real UI: card price -> Add to Cart -> drawer -> online/COD total -> WhatsApp message.
// Expected prices come from tests/fixtures/products.js (typed from the owner's list), not from the site's own data.
const { test, expect, helpers } = require('./fixtures');
const { EXPECTED_PRICES, idOf } = require('../fixtures/products.js');

const rs = (n) => '₹' + n.toLocaleString('en-IN');
const cardOf = (page, name) => page.locator(`[data-product][data-id="${idOf(name)}"]`);

test.describe('Prices - all 32 products through the UI', () => {
  for (const [name, price] of Object.entries(EXPECTED_PRICES)) {
    test(`${name}: card ${rs(price)}, cart, online ${rs(price)}, COD ${rs(price + 30)}`, async ({ openSite }) => {
      const page = await openSite();
      const card = cardOf(page, name);
      await expect(card).toHaveCount(1);
      await expect(card.locator('.item__price--set, .product__prices b').first()).toHaveText(rs(price));
      await card.locator('[data-add]').click();
      await helpers.openDrawer(page);
      await expect(page.locator('.cart-item')).toHaveCount(1);
      await expect(page.locator('.cart-item__name')).toHaveText(name);
      await expect(page.locator('.cart-item__unit')).toHaveText(rs(price) + ' each');
      await expect(page.locator('#tSub')).toHaveText(rs(price));
      await page.check('input[value="online"]');
      await expect(page.locator('#tTotal')).toHaveText(rs(price));
      await expect(page.locator('#tCodRow')).toBeHidden();
      await page.check('input[value="cod"]');
      await expect(page.locator('#tTotal')).toHaveText(rs(price + 30));
      await expect(page.locator('#tCod')).toHaveText('₹30');
    });
  }

  test('no wrong promotional price appears on the menu cards (₹60/₹79/₹89 for the Maggis)', async ({ openSite }) => {
    const page = await openSite();
    for (const [n, bad] of [['Classic Masala Maggi', '₹60'], ['Veggie Masala Maggi', '₹79'], ['Korean Fire Maggi', '₹89']]) {
      const t = await cardOf(page, n).innerText();
      expect(t, n).not.toContain(bad);
    }
  });

  test('multi-item cart: add, update quantity, remove, refresh, switch payment, WhatsApp message amounts', async ({ openSite, page: _p }) => {
    const page = await openSite();
    const add = async (name, extra = 0) => {
      const c = cardOf(page, name);
      for (let i = 0; i < extra; i++) await c.locator('[data-qty="1"]').click();
      await c.locator('[data-add]').click();
      await page.keyboard.press('Escape');
    };
    await add('Dal Baati Royal Thali', 1);        // x2
    await add('Classic Masala Maggi');
    await add('Cheese', 2);                       // x3
    await add('Paneer Do Pyaza');
    await helpers.openDrawer(page);
    await expect(page.locator('.cart-item')).toHaveCount(4);
    const sub = 2 * 199 + 80 + 3 * 20 + 219;      // 757
    await expect(page.locator('#tSub')).toHaveText(rs(sub));
    // update a quantity
    await page.locator('[data-line="classic-masala-maggi"] [data-line-qty="1"]').click();
    await expect(page.locator('#tSub')).toHaveText(rs(sub + 80));
    // remove a line
    await page.locator('[data-line="paneer-do-pyaza"] [data-line-remove]').click();
    await expect(page.locator('.cart-item')).toHaveCount(3);
    const sub2 = 2 * 199 + 2 * 80 + 3 * 20;       // 618
    await expect(page.locator('#tSub')).toHaveText(rs(sub2));
    // the saved cart survives a refresh
    await page.reload();
    await helpers.openDrawer(page);
    await expect(page.locator('.cart-item')).toHaveCount(3);
    await expect(page.locator('#tSub')).toHaveText(rs(sub2));
    // payment switch: COD fee once, regardless of quantities / lines
    await page.check('input[value="cod"]');
    await expect(page.locator('#tTotal')).toHaveText(rs(sub2 + 30));
    await page.check('input[value="online"]');
    await expect(page.locator('#tTotal')).toHaveText(rs(sub2));
    await page.check('input[value="cod"]');
    // WhatsApp message carries the same amounts
    await helpers.fillCustomer(page);
    await page.locator('#submitBtn').click();
    await expect.poll(() => page.evaluate(() => window.__opened.length)).toBeGreaterThan(0);
    const url = await page.evaluate(() => window.__opened[0]);
    const msg = decodeURIComponent(String(url).split('text=')[1]);
    expect(msg).toContain('Dal Baati Royal Thali × 2 — ₹199 each = ₹398');
    expect(msg).toContain('Classic Masala Maggi × 2 — ₹80 each = ₹160');
    expect(msg).toContain('Cheese × 3 — ₹20 each = ₹60');
    expect(msg).toContain('Subtotal: ₹618');
    expect(msg).toContain('COD charge: ₹30');
    expect(msg).toContain('Total payable: ₹648');
  });

  test('the entire menu in one cart (32 lines): subtotal and COD total are exact', async ({ openSite }) => {
    const page = await openSite();
    for (const name of Object.keys(EXPECTED_PRICES)) { await cardOf(page, name).locator('[data-add]').click(); await page.keyboard.press('Escape'); }
    const sum = Object.values(EXPECTED_PRICES).reduce((a, b) => a + b, 0);
    await helpers.openDrawer(page);
    await expect(page.locator('.cart-item')).toHaveCount(32);
    await expect(page.locator('#tSub')).toHaveText(rs(sum));
    await page.check('input[value="cod"]');
    await expect(page.locator('#tTotal')).toHaveText(rs(sum + 30));
  });
});
