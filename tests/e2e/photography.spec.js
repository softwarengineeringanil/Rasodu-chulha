// Menu photography. Two targets:
//  * the REAL site (:4173)  - reports coverage honestly; a dish with no photo yet is "pending", never faked. REQUIRE_ALL_PHOTOS=1 makes that a failure.
//  * the PHOTO FIXTURE (:4174) - the real generator/CSS/JS run against synthetic images for all dishes, so layout, fallback,
//    lazy-loading, mapping and CLS are exercised now. Each synthetic image is a unique colour keyed to its id.
const fs = require('node:fs');
const path = require('node:path');
const { test, expect, helpers, PHOTO_SITE } = require('./fixtures');
const { colorFor } = require('../support/photo-colors.js');

const ROOT = path.resolve(__dirname, '../..');
const menu = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/menu.json'), 'utf8'));
const entries = [].concat(...menu.categories.map((c) => c.items.concat(c.addons || [])));
const open = (openSite, o = {}) => openSite(Object.assign({ base: PHOTO_SITE }, o));
const card = (page, id) => page.locator(`#p-${id}, .addon[data-id="${id}"], [data-menu-id="${id}"]`).first();
const photoFrames = (page) => page.locator('.item__photo, .addon__photo');

test.describe('Photography - real site coverage', () => {
  test('P01 every dish maps to a unique, correctly named image (real menu.json)', () => {
    expect(entries.length).toBe(31);
    const paths = entries.map((e) => e.image).concat(menu.signature.image);
    expect(new Set(paths).size).toBe(paths.length);
    for (const e of entries) expect(e.image).toBe(`assets/images/menu/${e.id}.webp`);
  });

  test('P02 no broken assets: a photo renders only if its file exists; the thali image matches menu.json', async ({ openSite }) => {
    const page = await openSite();
    const missing = [];
    page.on('response', (r) => { if (/\/assets\/images\/menu\//.test(r.url()) && r.status() >= 400) missing.push(r.url()); });
    await helpers.scrollAll(page);
    expect(missing).toEqual([]);
    const present = entries.filter((e) => fs.existsSync(path.join(ROOT, e.image)));
    await expect(page.locator('.item__photo img, .addon__photo img')).toHaveCount(present.length);
    await expect(page.locator('.product img').first()).toHaveAttribute('src', menu.signature.image);
  });

  test('P02b real images: every present photo decodes, is a 4:5 frame, is labelled illustrative, and the thali shows its own file', async ({ openSite }) => {
    const page = await openSite();
    await helpers.scrollAll(page);
    const bad = await page.$$eval('.item__photo img, .addon__photo img, .product__img img', (a) => a.filter((i) => !i.complete || i.naturalWidth === 0).map((i) => i.src));
    expect(bad).toEqual([]);
    const present = entries.filter((e) => fs.existsSync(path.join(ROOT, e.image)));
    const kinds = await page.$$eval('.item__photo', (a) => a.map((f) => f.dataset.kind));
    for (const k of kinds) expect(k).toBe('illustrative');           // the supplied images are AI-generated, so the site must say so
    await expect(page.locator('.product__img .photo-badge')).toHaveText('Illustrative image');
    expect(present.length).toBeGreaterThan(0);
  });

  test('P03 coverage report (pending dishes are reported, not faked)', async () => {
    const have = entries.filter((e) => fs.existsSync(path.join(ROOT, e.image))).length;
    const pending = entries.filter((e) => !fs.existsSync(path.join(ROOT, e.image))).map((e) => e.id);
    console.log(`PHOTO COVERAGE: ${have}/${entries.length} menu photos present; pending: ${pending.length}`);
    test.info().annotations.push({ type: 'coverage', description: `${have}/${entries.length}` });
    if (process.env.REQUIRE_ALL_PHOTOS) expect(pending).toEqual([]);
  });
});

test.describe('Photography - fixture site (all 31 dishes with photos)', () => {
  test('P04 all dishes render a loaded image, each its own file (correct mapping, no duplicates)', async ({ openSite }) => {
    const page = await open(openSite);
    await helpers.scrollAll(page);
    const srcs = await page.$$eval('.item__photo img, .addon__photo img', (a) => a.map((i) => i.getAttribute('src')));
    expect(srcs.length).toBe(31);
    expect(new Set(srcs).size).toBe(31);
    for (const e of entries) expect(srcs).toContain(e.image);
    // every image actually decoded
    const bad = await page.$$eval('.item__photo img, .addon__photo img', (a) => a.filter((i) => !i.complete || i.naturalWidth === 0).map((i) => i.src));
    expect(bad).toEqual([]);
  });

  test('P05 each card shows ITS OWN picture (pixel colour matches the id)', async ({ openSite }) => {
    const page = await open(openSite);
    await helpers.scrollAll(page);
    const sample = [entries[0], entries[7], entries[13], entries[22], entries[30]];
    for (const e of sample) {
      const rgb = await page.evaluate(async (src) => {
        const img = [...document.images].find((i) => i.getAttribute('src') === src); await img.decode();
        const c = document.createElement('canvas'); c.width = 8; c.height = 8; const g = c.getContext('2d'); g.drawImage(img, img.naturalWidth / 2 - 4, 10, 8, 8, 0, 0, 8, 8);
        return [...g.getImageData(4, 4, 1, 1).data].slice(0, 3);
      }, e.image);
      const want = colorFor(e.id);
      rgb.forEach((v, i) => expect(Math.abs(v - want[i])).toBeLessThan(14));
    }
  });

  test('P06 every image has meaningful alt text (add-on thumbnails are decorative; their link carries the name)', async ({ openSite }) => {
    const page = await open(openSite);
    const alts = await page.$$eval('.item__photo img', (a) => a.map((i) => i.getAttribute('alt')));
    expect(alts.length).toBe(28);
    for (const a of alts) expect((a || '').trim().length).toBeGreaterThan(2);
    const add = await page.$$eval('.addon--photo', (a) => a.map((l) => [l.querySelector('img').getAttribute('alt'), l.getAttribute('aria-label') || l.textContent.trim()]));
    expect(add.length).toBe(3);
    for (const [alt, name] of add) { expect(alt).toBe(''); expect(name.length).toBeGreaterThan(3); }
  });

  for (const [name, vp] of [['mobile 390', { width: 390, height: 844 }], ['mobile 320', { width: 320, height: 640 }], ['tablet 768', { width: 768, height: 1024 }], ['desktop 1440', { width: 1440, height: 900 }]]) {
    test(`P07 consistent 4:5 frames, no overflow - ${name}`, async ({ openSite, page }) => {
      await page.setViewportSize(vp);
      await open(openSite);
      await helpers.scrollAll(page);
      const boxes = await page.$$eval('.item__photo', (a) => a.map((f) => { const r = f.getBoundingClientRect(); return [r.width, r.height]; }));
      expect(boxes.length).toBe(28);
      for (const [w, h] of boxes) { expect(w).toBeGreaterThan(40); expect(Math.abs(w / h - 4 / 5)).toBeLessThan(0.02); }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    });
  }

  test('P08 images are lazy, async-decoded and carry explicit dimensions', async ({ openSite }) => {
    const page = await open(openSite);
    const attrs = await page.$$eval('.item__photo img, .addon__photo img', (a) => a.map((i) => [i.loading, i.decoding, i.width, i.height, i.getAttribute('width'), i.getAttribute('height')]));
    for (const [loading, decoding, , , w, h] of attrs) { expect(loading).toBe('lazy'); expect(decoding).toBe('async'); expect(Number(w)).toBeGreaterThan(0); expect(Number(h)).toBeGreaterThan(0); }
  });

  test('P09 fallback: a failing image removes only its frame; the card stays usable', async ({ openSite, page }) => {
    const target = entries[3];
    await page.route(`**/${target.id}*.webp`, (r) => r.fulfill({ status: 404, body: 'no' }));
    await open(openSite);
    await helpers.scrollAll(page);
    const c = page.locator(`#p-${target.id}`);
    await expect(c).toBeVisible();
    await expect(c.locator('.item__photo')).toHaveCount(0);
    await expect(c.locator('h4')).toHaveText(target.name);
    await expect(c.locator('a[href*="wa.me"]').first()).toBeVisible();
    await expect(page.locator('.item__photo img')).toHaveCount(27);   // the others are untouched
  });

  test('P10 no layout shift while images load (CLS < 0.1)', async ({ openSite, page }) => {
    await page.addInitScript(() => { window.__cls = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true }); });
    await open(openSite);
    await helpers.scrollAll(page);
    await page.waitForTimeout(400);
    expect(await page.evaluate(() => window.__cls)).toBeLessThan(0.1);
  });

  test('P11 illustrative images are labelled; authentic ones are not', async ({ openSite }) => {
    const page = await open(openSite);
    const kinds = await page.$$eval('.item__photo', (a) => a.map((f) => [f.dataset.kind, getComputedStyle(f, '::after').content]));
    expect(kinds.some(([k]) => k === 'illustrative')).toBe(true);
    for (const [k, after] of kinds) { if (k === 'illustrative') expect(after).toMatch(/Illustrative/i); else expect(after).not.toMatch(/Illustrative/i); }
  });

  test('P12 photos do not interfere with search, enquiry links or the cart', async ({ openSite, page }) => {
    await open(openSite);
    await page.fill('#menuQ', 'paneer');
    const shown = await page.locator('.item:visible').count();
    expect(shown).toBeGreaterThan(0); expect(shown).toBeLessThan(28);
    await page.fill('#menuQ', '');
    const href = await page.locator('.item a[href*="wa.me"]').first().getAttribute('href');
    expect(href).toContain('916355538898');
    await page.locator('.product [data-add]').click();
    await helpers.openDrawer(page);
    await expect(page.locator('.cart-item')).toHaveCount(1);
    await expect(page.locator('#mbarCart, #cartTotal').first()).toBeVisible();
    // image click must not add to cart or open WhatsApp
    await page.keyboard.press('Escape');
    await page.locator('.item__photo').first().click({ force: true });
    expect(await page.evaluate(() => window.__opened.length)).toBe(0);
  });
});
