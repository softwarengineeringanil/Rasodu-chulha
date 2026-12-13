// Rice Combos section: poster banner + nine dishes from data/menu.json. Prices typed independently (owner's artwork/brief).
const { test, expect, helpers } = require('./fixtures');

const COMBOS = [['Rajma Chawal', 199], ['Jeera Rice Dal Fry', 199], ['Punjabi Chole Rice', 199], ['Pakoda Kadi Rice', 199], ['Sindhi Kadi Rice', 199],
  ['Veg Khichadi', 199], ['Matar Paneer with Rice', 239], ['Methi Matar Mushroom Rice Combo', 199], ['Dal Makhani with Jeera Rice', 199]];
const rs = (n) => '₹' + n.toLocaleString('en-IN');
const WIDTHS = [320, 360, 375, 390, 414, 430, 768, 1024, 1280, 1440];

test.describe('Rice Combos - content and ordering', () => {
  test('RC01 section renders: heading, nine dishes with visible text prices and Add to Cart', async ({ openSite }) => {
    const page = await openSite();
    const sec = page.locator('#cat-rice-combos');
    await expect(sec.locator('h3')).toHaveText('Rice Combos');
    await expect(sec.locator('.menu-cat__count')).toHaveText('9 items');
    await expect(sec.locator('.item')).toHaveCount(9);
    for (const [name, price] of COMBOS) {
      const c = sec.locator('.item', { has: page.locator('h4', { hasText: new RegExp('^' + name + '$') }) });
      await expect(c, name).toHaveCount(1);
      await expect(c.locator('.item__price--set')).toHaveText(rs(price));
      await expect(c.locator('[data-add]')).toBeVisible();
      await expect(c.locator('.item__desc')).not.toBeEmpty();
    }
    await expect(sec).not.toContainText(/price on enquiry/i);
  });

  test('RC02 poster loads, keeps its 1:1 shape and has alt text and an honest caption', async ({ openSite }) => {
    const page = await openSite();
    const img = page.locator('#cat-rice-combos .combo-poster img');
    await img.scrollIntoViewIfNeeded();
    await expect.poll(() => img.evaluate((i) => i.complete && i.naturalWidth)).toBeGreaterThan(0);
    const [w, h] = await img.evaluate((i) => { const r = i.getBoundingClientRect(); return [r.width, r.height]; });
    expect(Math.abs(w / h - 1)).toBeLessThan(0.02);
    expect(((await img.getAttribute('alt')) || '').length).toBeGreaterThan(20);
    expect(await img.getAttribute('loading')).toBe('lazy');
    await expect(page.locator('#cat-rice-combos .combo-poster figcaption')).toContainText('illustrative');
  });

  test('RC03 mixed order: combos + add-on use the catalogue prices; COD once; WhatsApp message matches the cart', async ({ openSite }) => {
    const page = await openSite();
    const add = async (name, times = 1) => { const c = page.locator('#cat-rice-combos .item, #cat-addons .item', { has: page.locator('h4', { hasText: new RegExp('^' + name + '$') }) }); for (let i = 0; i < times; i++) await c.locator('[data-add]').click(); await page.keyboard.press('Escape'); };
    await add('Matar Paneer with Rice', 2); await add('Rajma Chawal'); await add('Extra Onion');
    await helpers.openDrawer(page);
    await expect(page.locator('.cart-item')).toHaveCount(3);
    const sub = 2 * 239 + 199 + 10;                                  // 687
    await expect(page.locator('#tSub')).toHaveText(rs(sub));
    await page.check('input[value="online"]'); await expect(page.locator('#tTotal')).toHaveText(rs(sub));
    await page.check('input[value="cod"]'); await expect(page.locator('#tTotal')).toHaveText(rs(sub + 30));
    await helpers.fillCustomer(page);
    await page.locator('#submitBtn').click();
    await expect.poll(() => page.evaluate(() => window.__opened.length)).toBeGreaterThan(0);
    const msg = decodeURIComponent(String(await page.evaluate(() => window.__opened[0])).split('text=')[1]);
    expect(msg).toContain('Matar Paneer with Rice × 2 — ₹239 each = ₹478');
    expect(msg).toContain('Rajma Chawal × 1 — ₹199 each = ₹199');
    expect(msg).toContain('Subtotal: ₹687'); expect(msg).toContain('COD charge: ₹30'); expect(msg).toContain('Total payable: ₹717');
  });

  test('RC04 category chip jumps to the section and search finds combos without disturbing other categories', async ({ openSite }) => {
    const page = await openSite();
    await page.locator('.chips a[href="#cat-rice-combos"]').click();
    await expect(page).toHaveURL(/#cat-rice-combos$/);
    await expect(page.locator('#cat-rice-combos h3')).toBeInViewport();
    await page.fill('#menuQ', 'kadi');
    await expect(page.locator('#cat-rice-combos .item:visible')).toHaveCount(2);
    await expect(page.locator('#cat-maggi .item:visible')).toHaveCount(0);
    await page.fill('#menuQ', 'methi matar mushroom');
    await expect(page.locator('.item:visible h4')).toHaveText(['Methi Matar Mushroom', 'Methi Matar Mushroom Rice Combo']);
    await page.fill('#menuQ', '');
    await expect(page.locator('.item:visible')).toHaveCount(46);
  });

  test('RC05 existing dishes are unchanged: Matar Paneer Gharwala stays ₹219 and Methi Matar Mushroom stays ₹199 in Sabzi Specials', async ({ openSite }) => {
    const page = await openSite();
    await expect(page.locator('#cat-sabzi [data-id="matar-paneer-gharwala"] .item__price--set')).toHaveText('₹219');
    await expect(page.locator('#cat-sabzi [data-id="methi-matar-mushroom"] .item__price--set')).toHaveText('₹199');
  });

  test('RC06 if the poster fails to load, the section degrades to the text menu with no broken image', async ({ page, openSite }) => {
    await page.route('**/assets/images/rice-combos-poster*.webp', (r) => r.abort());
    await openSite({});
    await page.locator('#cat-rice-combos').scrollIntoViewIfNeeded();
    await expect(page.locator('#cat-rice-combos .combo-poster')).toHaveCount(0);
    await expect(page.locator('#cat-rice-combos .item')).toHaveCount(9);
  });
});

test.describe('Rice Combos - responsive layout (320-1440)', () => {
  for (const w of WIDTHS) {
    test(`RC07 ${w}px: no overflow or clipping, poster fits, cards aligned, tap targets >= 44px`, async ({ openSite, page }) => {
      await page.setViewportSize({ width: w, height: 900 });
      await openSite();
      const sec = page.locator('#cat-rice-combos');
      await sec.scrollIntoViewIfNeeded();
      await sec.locator('.combo-poster img').scrollIntoViewIfNeeded();
      await expect.poll(() => sec.locator('.combo-poster img').evaluate((i) => i.complete && i.naturalWidth)).toBeGreaterThan(0);
      const r = await page.evaluate(() => {
        const s = document.querySelector('#cat-rice-combos'), vw = window.innerWidth;
        const cards = [...s.querySelectorAll('.item')].map((c) => {
          const b = c.getBoundingClientRect(), h = c.querySelector('h4'), p = c.querySelector('.item__price');
          const btn = [...c.querySelectorAll('[data-add], [data-qty]')].map((x) => { const q = x.getBoundingClientRect(); return [q.width, q.height]; });
          return { right: b.right, left: b.left, hClip: h.scrollWidth > h.clientWidth + 1, pClip: p.scrollWidth > p.clientWidth + 1, btn, w: b.width };
        });
        const img = s.querySelector('.combo-poster img').getBoundingClientRect();
        return { overflow: document.documentElement.scrollWidth > vw, cards, imgRight: img.right, imgW: img.width, vw };
      });
      expect(r.overflow).toBe(false);
      expect(r.imgRight).toBeLessThanOrEqual(r.vw); expect(r.imgW).toBeGreaterThan(200);
      for (const c of r.cards) {
        expect(c.left).toBeGreaterThanOrEqual(0); expect(c.right).toBeLessThanOrEqual(r.vw);
        expect(c.hClip).toBe(false); expect(c.pClip).toBe(false);
        for (const [bw, bh] of c.btn) { expect(bw).toBeGreaterThanOrEqual(44); expect(bh).toBeGreaterThanOrEqual(44); }
      }
    });
  }
});
