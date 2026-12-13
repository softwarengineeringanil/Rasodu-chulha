const { test, expect, helpers } = require('./fixtures');
const { MENU, ALL_NAMES, EXPECTED_PRICES } = require('../fixtures/products.js');

const NAME_SEL = '.item h4, .product h4, .addon';
const inCat = (id) => NAME_SEL.split(',').map((x) => `#${id} ${x.trim()}`).join(', ');   // scope EVERY alternative

test.describe('Menu', () => {
  test('menu section loads with the intro and search', async ({ openSite }) => {
    const page = await openSite();
    await expect(page.locator('#menu h2')).toHaveText('Explore Our Menu');
    await expect(page.locator('#menuQ')).toBeVisible();
  });

  test('all seven categories are present in the category navigation and as sections', async ({ openSite }) => {
    const page = await openSite();
    const chips = await page.locator('nav.chips a').allInnerTexts();
    expect(chips.map((s) => s.trim())).toEqual(['Rajasthani Signature', 'Maggi & Indo-Chinese', 'Paratha & Curd', 'Sabzi Specials', 'Rice Combos', '₹99 Store', 'Add-ons']);
    for (const id of ['cat-rajasthani', 'cat-maggi', 'cat-paratha', 'cat-sabzi', 'cat-rice-combos', 'cat-store-99', 'cat-addons']) await expect(page.locator('#' + id)).toHaveCount(1);
  });

  test('all 47 catalogue entries are present exactly once', async ({ openSite }) => {
    const page = await openSite();
    expect(ALL_NAMES.length).toBe(47);
    const texts = await page.locator(NAME_SEL).evaluateAll((els) => els.map((e) => e.textContent.replace(/\s+/g, ' ').trim()));
    for (const name of ALL_NAMES) {
      const n = texts.filter((t) => t === name || (t.startsWith(name + ' ') && !ALL_NAMES.includes(t))).length;   // a text that is itself another dish's name never counts for a shorter name
      expect(n, name).toBe(1);
    }
    expect(texts.length).toBe(47);
  });

  test('category sizes: 1 + 17 + 5 + 6 + 9 + 6 + 3', async ({ openSite }) => {
    const page = await openSite();
    const count = (id) => page.locator(inCat(id)).count();
    expect(await count('cat-rajasthani')).toBe(MENU.signature.length);
    expect(await count('cat-maggi')).toBe(17);
    expect(await count('cat-paratha')).toBe(5);
    expect(await count('cat-sabzi')).toBe(6);
    expect(await count('cat-rice-combos')).toBe(9);
    expect(await count('cat-store-99')).toBe(6);
    expect(await count('cat-addons')).toBe(3);
  });

  test('product descriptions render (no empty cards)', async ({ openSite }) => {
    const page = await openSite();
    const empty = await page.locator('.item').evaluateAll((els) => els.filter((e) => !(e.querySelector('.item__desc') || {}).textContent?.trim()).map((e) => e.id));
    expect(empty).toEqual([]);
    await expect(page.locator('.product')).toContainText(/dal/i);
  });

  test('Dal Baati Royal Thali: ₹199 online, ₹229 COD, inclusions, no churma, ~2 hours', async ({ openSite }) => {
    const page = await openSite();
    const t = (await page.locator('#signature').innerText()).replace(/\s+/g, ' ');
    expect(t).toContain('₹199');
    expect(t).toContain('₹229');
    expect(t).toMatch(/₹30/);
    for (const inc of [/dal/i, /baati/i, /garlic chutney/i, /pickle/i, /salad/i]) expect(t).toMatch(inc);
    expect(t).toMatch(/churma/i);
    expect(t).toMatch(/not included|no churma|without churma/i);
    expect(t).toMatch(/2 hours/i);
  });

  test('monthly plans: confirmed prices and inclusions', async ({ openSite }) => {
    const page = await openSite();
    const t = (await page.locator('#plans').innerText()).replace(/\s+/g, ' ');
    expect(t).toContain('₹3,770'); expect(t).toContain('₹4,550'); expect(t).not.toMatch(/3,700|4,800/);
    const daily = (await page.locator('#plans .plan', { hasText: 'Daily Roti Meal' }).first().innerText()).replace(/\s+/g, ' ');
    expect(daily).toMatch(/Roti\s*3/); expect(daily).toMatch(/Sabzi/i); expect(daily).toMatch(/salad|curd/i); expect(daily).toMatch(/Rice\s*—?\s*Not included/i);
    const full = (await page.locator('#plans .plan', { hasText: 'Complete Ghar Ka Khana' }).first().innerText()).replace(/\s+/g, ' ');
    expect(full).toMatch(/Roti\s*2/); for (const w of [/Rice/i, /Dal/i, /Sabzi/i, /salad|curd/i]) expect(full).toMatch(w);
  });

  test('every dish card shows its regular price and an Add to Cart control; no "Price on enquiry", strikethrough or discount', async ({ openSite }) => {
    const page = await openSite();
    const items = await page.locator('.item').evaluateAll((els) => els.map((e) => ({ name: e.querySelector('h4').textContent.trim(), price: e.querySelector('.item__price')?.textContent.trim(), add: !!e.querySelector('[data-add]'), struck: !!e.querySelector('s,del,strike') })));
    expect(items.length).toBe(46);          // 17 + 5 + 6 + 9 rice combos + 6 ₹99 Store + 3 add-ons (the thali is the signature product card)
    for (const i of items) {
      expect(i.price, i.name).toBe('₹' + EXPECTED_PRICES[i.name].toLocaleString('en-IN'));
      expect(i.add, i.name).toBe(true); expect(i.struck, i.name).toBe(false);
    }
    const menuText = await page.locator('#menu').innerText();
    expect(menuText).not.toMatch(/price on enquiry/i);
    expect(menuText).not.toMatch(/% ?off|discount|opening offer|CHULHA15/i);
  });

  test('every product (47) can be added to the cart', async ({ openSite }) => {
    const page = await openSite();
    await expect(page.locator('[data-add]')).toHaveCount(47);
    await expect(page.locator('[data-product]')).toHaveCount(47);
  });

  test('trial section keeps the price unconfirmed (WhatsApp enquiry only)', async ({ openSite }) => {
    const page = await openSite();
    const t = await page.locator('#trial').innerText();
    expect(t).not.toMatch(/₹\s?\d/);
    expect(t).toMatch(/WhatsApp/i);
  });

  test('every card has a no-JavaScript WhatsApp order link mentioning its dish', async ({ openSite }) => {
    const page = await openSite();
    const rows = await page.locator('.item').evaluateAll((els) => els.map((e) => ({ name: e.querySelector('h4').textContent.trim(), href: e.querySelector('a.no-js-only[href*="wa.me"]')?.getAttribute('href') })));
    for (const r of rows) {
      expect(r.href, r.name).toMatch(/^https:\/\/wa\.me\/916355538898\?text=/);
      expect(decodeURIComponent(r.href), r.name).toContain(r.name);
    }
  });

  test('product images load, have alt text and are not distorted', async ({ openSite, page: _p }) => {
    const page = await openSite();
    await helpers.scrollAll(page);
    await page.waitForTimeout(500);
    const bad = await page.evaluate(() => [...document.images].map((i) => ({ src: i.getAttribute('src'), ok: i.complete && i.naturalWidth > 0, alt: i.hasAttribute('alt') })).filter((i) => !i.ok || !i.alt));
    expect(bad).toEqual([]);
  });

  test('menu search filters by name and description, and recovers', async ({ openSite }) => {
    const page = await openSite();
    const visible = () => page.locator('.item:visible, .product:visible, .addon:visible').count();
    const all = await visible();
    await page.fill('#menuQ', 'paneer');
    await page.waitForTimeout(250);
    const some = await visible();
    expect(some).toBeGreaterThan(0); expect(some).toBeLessThan(all);
    await page.fill('#menuQ', 'zzzxxqq');
    await page.waitForTimeout(250);
    expect(await visible()).toBe(0);
    await expect(page.locator('#menuEmpty')).toBeVisible();
    await page.fill('#menuQ', '');
    await page.waitForTimeout(250);
    expect(await visible()).toBe(all);
  });

  test('FAQ answers use native disclosure and open on click', async ({ openSite }) => {
    const page = await openSite();
    const first = page.locator('#faq details').first();
    await first.locator('summary').click();
    await expect(first).toHaveAttribute('open', '');
  });
});
