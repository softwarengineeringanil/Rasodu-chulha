// ₹99 Store + monthly plan prices through the real UI. Expected values typed independently from the owner's brief. WhatsApp is captured, never opened.
const { test, expect, helpers } = require('./fixtures');

const STORE = ['Chatpata Kanda Batata Poha', 'Veg Rava Appe (Veg Rava Bites)', 'Veg Masala Vermicelli', 'Gulab Jamun (4 pcs)', 'Plain Bread Pakoda (4 pcs)', 'Corn Pakoda'];
const rs = (n) => '₹' + n.toLocaleString('en-IN');
const WIDTHS = [320, 360, 375, 390, 414, 430, 768, 1024, 1280, 1440];
const card = (page, name) => page.locator('#cat-store-99 .item', { has: page.locator('h4', { hasText: new RegExp('^' + name.replace(/[()]/g, '\\$&') + '$') }) });
const TRACK = '/index.html?utm_source=ig&utm_medium=social&utm_content=link_in_bio&fbclid=PAZXh0bgNhZW0CMTEAcGRvZgJzcnRjBmFwcF9pZA85MzY2MTk3NDMzOTI0NTkAAadCRXsbHfOMIFLOMBQTwySVZ4kYXrvsTLxEC7fPRQNfsUOVEXpzN4hznxwHlA_aem_TuB5eYJfzXNJgPjKNkt9LA';

test.describe('₹99 Store', () => {
  test('S01 section renders: heading, 6 items, ₹99 each, Add to Cart, no enquiry label', async ({ openSite }) => {
    const page = await openSite();
    const sec = page.locator('#cat-store-99');
    await expect(sec.locator('h3')).toHaveText('₹99 Store');
    await expect(sec.locator('.menu-cat__count')).toHaveText('6 items');
    await expect(sec.locator('.menu-cat__sub')).not.toBeEmpty();
    await expect(sec.locator('.item')).toHaveCount(6);
    for (const n of STORE) {
      const c = card(page, n);
      await expect(c, n).toHaveCount(1);
      await expect(c.locator('.item__price--set')).toHaveText('₹99');
      await expect(c.locator('[data-add]')).toBeVisible();
      await expect(c.locator('.item__desc')).not.toBeEmpty();
    }
    await expect(sec).not.toContainText(/price on enquiry|swiggy/i);
  });

  test('S02 all six in one cart: quantities, remove, COD once, exact totals and WhatsApp message', async ({ openSite }) => {
    const page = await openSite();
    for (const n of STORE) { await card(page, n).locator('[data-add]').click(); await page.keyboard.press('Escape'); }
    await helpers.openDrawer(page);
    await expect(page.locator('.cart-item')).toHaveCount(6);
    await expect(page.locator('#tSub')).toHaveText(rs(6 * 99));                         // 594
    const row = page.locator('.cart-item', { hasText: 'Gulab Jamun (4 pcs)' });
    await row.locator('[data-line-qty="1"]').click(); await row.locator('[data-line-qty="1"]').click();   // x3
    await expect(page.locator('#tSub')).toHaveText(rs(8 * 99));                         // 792
    await row.locator('[data-line-qty="-1"]').click();                                       // x2
    await expect(page.locator('#tSub')).toHaveText(rs(7 * 99));                         // 693
    await page.locator('.cart-item', { hasText: 'Corn Pakoda' }).locator('[data-line-remove]').click();
    await expect(page.locator('.cart-item')).toHaveCount(5);
    await expect(page.locator('#tSub')).toHaveText(rs(6 * 99));                         // 594
    await page.check('input[value="cod"]');
    await expect(page.locator('#tCod')).toHaveText('₹30');
    await expect(page.locator('#tTotal')).toHaveText(rs(6 * 99 + 30));                  // 624
    await helpers.fillCustomer(page);
    await page.locator('#submitBtn').click();
    await expect.poll(() => page.evaluate(() => window.__opened.length)).toBe(1);        // one handoff, not two
    const msg = decodeURIComponent(String(await page.evaluate(() => window.__opened[0])).split('text=')[1]);
    expect(msg).toContain('Gulab Jamun (4 pcs) × 2 — ₹99 each = ₹198');                // special characters survive encoding
    expect(msg).toContain('Veg Rava Appe (Veg Rava Bites) × 1 — ₹99 each = ₹99');
    expect(msg).not.toContain('Corn Pakoda');
    expect(msg).toContain('Subtotal: ₹594'); expect(msg).toContain('COD charge: ₹30'); expect(msg).toContain('Total payable: ₹624');
  });

  test('S03 store items combine with other categories and plans never enter the cart', async ({ openSite }) => {
    const page = await openSite();
    await card(page, 'Corn Pakoda').locator('[data-add]').click(); await page.keyboard.press('Escape');
    await page.locator('#cat-rice-combos .item', { has: page.locator('h4', { hasText: /^Matar Paneer with Rice$/ }) }).locator('[data-add]').click(); await page.keyboard.press('Escape');
    await page.locator('[data-product][data-id="royal-thali"] [data-add]').click(); await page.keyboard.press('Escape');
    await helpers.openDrawer(page);
    await expect(page.locator('#tSub')).toHaveText(rs(99 + 239 + 199));                 // 537
    await page.check('input[value="online"]'); await expect(page.locator('#tTotal')).toHaveText(rs(537));
    await page.check('input[value="cod"]'); await expect(page.locator('#tTotal')).toHaveText(rs(567));
    await expect(page.locator('#plans [data-add]')).toHaveCount(0);
  });

  test('S03b owner example: Dal Baati Royal Thali x2 + Corn Pakoda = ₹497; COD ₹30 once = ₹527; WhatsApp message agrees', async ({ openSite }) => {
    const page = await openSite();
    const thali = page.locator('[data-product][data-id="royal-thali"]');
    await thali.locator('[data-qty="1"]').click(); await thali.locator('[data-add]').click(); await page.keyboard.press('Escape');
    await card(page, 'Corn Pakoda').locator('[data-add]').click(); await page.keyboard.press('Escape');
    await helpers.openDrawer(page);
    await expect(page.locator('.cart-item', { hasText: 'Dal Baati Royal Thali' }).locator('output')).toHaveText('2');
    await expect(page.locator('#tSub')).toHaveText('₹497');
    await page.check('input[value="cod"]');
    await expect(page.locator('#tCod')).toHaveText('₹30');
    await expect(page.locator('#tTotal')).toHaveText('₹527');
    await helpers.fillCustomer(page);
    await page.locator('#submitBtn').click();
    await expect.poll(() => page.evaluate(() => window.__opened.length)).toBe(1);
    const msg = decodeURIComponent(String(await page.evaluate(() => window.__opened[0])).split('text=')[1]);
    expect(msg).toContain('Dal Baati Royal Thali × 2 — ₹199 each = ₹398'); expect(msg).toContain('Corn Pakoda × 1 — ₹99 each = ₹99');
    expect(msg).toContain('Subtotal: ₹497'); expect(msg).toContain('COD charge: ₹30'); expect(msg).toContain('Total payable: ₹527');
  });

  test('S04 empty cart cannot be submitted and a double click creates one handoff', async ({ openSite }) => {
    const page = await openSite();
    await helpers.openDrawer(page);
    await expect(page.locator('.cart-item')).toHaveCount(0);
    await expect(page.locator('#cartEmpty h3')).toHaveText('Your cart is empty');
    await expect(page.locator('#cartEmpty')).toBeVisible();
    expect(await page.evaluate(() => window.__opened.length)).toBe(0);
    await page.keyboard.press('Escape');
    await card(page, 'Corn Pakoda').locator('[data-add]').click(); await page.keyboard.press('Escape');
    await helpers.openDrawer(page); await helpers.fillCustomer(page);
    await page.locator('#submitBtn').dblclick();
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => window.__opened.length)).toBe(1);
  });

  test('S05 chip jumps to the store; search finds store items and counts stay right', async ({ openSite }) => {
    const page = await openSite();
    await page.locator('.chips a[href="#cat-store-99"]').click();
    await expect(page).toHaveURL(/#cat-store-99$/);
    await expect(page.locator('#cat-store-99 h3')).toBeInViewport();
    await page.fill('#menuQ', 'gulab');
    await expect(page.locator('.item:visible h4')).toHaveText(['Gulab Jamun (4 pcs)']);
    await page.fill('#menuQ', 'pakoda');
    const names = await page.locator('.item:visible h4').allInnerTexts();
    for (const n of ['Corn Pakoda', 'Plain Bread Pakoda (4 pcs)', 'Paneer Pakoda', 'Bharwa Bread Pakoda', 'Bharwa Mirchi Pakoda', 'Pakoda Kadi Rice']) expect(names).toContain(n);
    await page.fill('#menuQ', '');
    await expect(page.locator('.item:visible')).toHaveCount(46);
  });
});

test.describe('Monthly plans and tracking URL', () => {
  test('P01 new plan prices everywhere on the page; old ones nowhere; plans stay WhatsApp enquiries', async ({ openSite }) => {
    const page = await openSite();
    const plans = await page.locator('#plans').innerText();
    expect(plans).toContain('₹3,770'); expect(plans).toContain('₹4,550');
    const body = await page.locator('body').innerText();
    expect(body).not.toMatch(/3,700|4,800/);
    const faq = await page.locator('details', { hasText: 'monthly meal plans' }).first().textContent();
    expect(faq).toContain('₹3,770/month'); expect(faq).toContain('₹4,550/month');
    const ld = (await page.locator('script[type="application/ld+json"]').allTextContents()).join('');
    expect(ld).toMatch(/"price": ?"3770"/); expect(ld).toMatch(/"price": ?"4550"/); expect(ld).not.toMatch(/"price": ?"(3700|4800)"/);
    for (const a of await page.locator('#plans a.btn--wa').all()) expect(await a.getAttribute('href')).toMatch(/^https:\/\/wa\.me\/916355538898\?text=/);
    await expect(page.locator('#plans .plan', { hasText: 'Complete Thali' })).toHaveCount(1);
  });

  test('P02 Instagram link with utm/fbclid: canonical and og:url stay clean, no console errors, ordering works', async ({ openSite, page }) => {
    const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await openSite({ path: TRACK });
    const canon = await page.locator('link[rel="canonical"]').getAttribute('href');
    expect(canon).toBe('https://softwarengineeringanil.github.io/Rasodu-chulha/');
    expect(await page.locator('meta[property="og:url"]').getAttribute('content')).toBe('https://softwarengineeringanil.github.io/Rasodu-chulha/');
    expect(canon).not.toMatch(/utm_|fbclid|\?/);
    await card(page, 'Corn Pakoda').locator('[data-add]').click();
    await helpers.openDrawer(page);
    await expect(page.locator('#tSub')).toHaveText('₹99');
    expect(errors.filter((e) => !/fonts\.|googletagmanager|ERR_FAILED|net::/i.test(e))).toEqual([]);
  });
});

test.describe('₹99 Store - responsive', () => {
  for (const w of WIDTHS) {
    test(`S06 ${w}px: no overflow, nothing clipped, buttons >= 44px`, async ({ openSite, page }) => {
      await page.setViewportSize({ width: w, height: 900 });
      await openSite();
      await page.locator('#cat-store-99').scrollIntoViewIfNeeded();
      const r = await page.evaluate(() => {
        const vw = window.innerWidth;
        return {
          overflow: document.documentElement.scrollWidth > vw,
          cards: [...document.querySelectorAll('#cat-store-99 .item')].map((c) => {
            const b = c.getBoundingClientRect(), h = c.querySelector('h4'), p = c.querySelector('.item__price');
            return { l: b.left, r: b.right, h: h.scrollWidth > h.clientWidth + 1, p: p.scrollWidth > p.clientWidth + 1,
              btn: [...c.querySelectorAll('[data-add],[data-qty]')].map((x) => { const q = x.getBoundingClientRect(); return [q.width, q.height]; }) };
          }), vw };
      });
      expect(r.overflow).toBe(false);
      for (const c of r.cards) { expect(c.l).toBeGreaterThanOrEqual(0); expect(c.r).toBeLessThanOrEqual(r.vw); expect(c.h).toBe(false); expect(c.p).toBe(false);
        for (const [bw, bh] of c.btn) { expect(bw).toBeGreaterThanOrEqual(44); expect(bh).toBeGreaterThanOrEqual(44); } }
    });
  }
});
