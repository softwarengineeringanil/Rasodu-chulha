const { test, expect, helpers } = require('./fixtures');
const fs = require('node:fs');
const path = require('node:path');
const { EXPECTED_PRICES } = require('../fixtures/products.js');

const ROOT = path.join(__dirname, '../..');
const CANON = 'https://softwarengineeringanil.github.io/Rasodu-chulha/';

test.describe('SEO', () => {
  test('page title exists and names the business', async ({ openSite }) => {
    const page = await openSite();
    const t = await page.title(); expect(t).toMatch(/Rasodu Chulha/); expect(t.length).toBeGreaterThan(15);
  });
  test('meta description exists', async ({ openSite }) => {
    const page = await openSite();
    const d = await page.locator('meta[name="description"]').getAttribute('content');
    expect(d.length).toBeGreaterThan(70);
    expect(d).toMatch(/Whitefield/);
  });
  test('canonical URL is the verified GitHub Pages address', async ({ openSite }) => {
    const page = await openSite();
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', CANON);
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', CANON);
  });
  test('Open Graph and Twitter metadata exist; titles carry the confirmed tagline, not an old one', async ({ openSite }) => {
    const page = await openSite();
    for (const p of ['og:title', 'og:description', 'og:image', 'og:type', 'og:url']) await expect(page.locator(`meta[property="${p}"]`)).toHaveCount(1);
    expect(await page.locator('meta[property="og:image"]').getAttribute('content')).toMatch(/^https:\/\/softwarengineeringanil\.github\.io\/Rasodu-chulha\/assets\//);
    expect(await page.locator('meta[property="og:title"]').getAttribute('content')).toContain('Har bite mein ghar ka pyaar');
    expect(await page.content()).not.toContain('Ghar Jaisa Swad');
  });
  test('og:image file exists', async ({ openSite, request }) => {
    const page = await openSite();
    const url = await page.locator('meta[property="og:image"]').getAttribute('content');
    expect((await request.get('/' + url.replace(CANON, ''))).status()).toBe(200);
  });
  test('sitemap.xml is reachable and lists the canonical page', async ({ request }) => {
    const r = await request.get('/sitemap.xml'); expect(r.status()).toBe(200);
    expect(await r.text()).toContain(CANON);
  });
  test('robots.txt is reachable, allows crawling and points to the sitemap', async ({ request }) => {
    const r = await request.get('/robots.txt'); expect(r.status()).toBe(200);
    const t = await r.text(); expect(t).toMatch(/Sitemap:\s*https:\/\/softwarengineeringanil\.github\.io\/Rasodu-chulha\/sitemap\.xml/); expect(t).not.toMatch(/Disallow:\s*\/\s*$/m);
  });
  test('structured data: valid JSON-LD for the local business with no fabricated ratings or reviews', async ({ openSite }) => {
    const page = await openSite();
    const blocks = await page.locator('script[type="application/ld+json"]').allTextContents();
    expect(blocks.length).toBeGreaterThan(0);
    const all = blocks.map((b) => JSON.parse(b));                  // throws if invalid
    const biz = all.find((j) => /FoodEstablishment|Restaurant|LocalBusiness/.test(JSON.stringify(j['@type'])));
    expect(biz).toBeTruthy();
    expect(biz.name).toBe('Rasodu Chulha'); expect(biz.telephone).toMatch(/6355538898/);
    expect(JSON.stringify(all)).not.toMatch(/aggregateRating|"review"|ratingValue/);
    expect(JSON.stringify(all)).not.toContain('30260927127358306');
    const items = JSON.stringify(all).match(/"@type":"MenuItem"/g) || [];
    expect(items.length).toBeGreaterThanOrEqual(30);
  });
  test('structured data: every menu offer equals the confirmed regular price; no promotional or plan-double prices', async ({ openSite }) => {
    const page = await openSite();
    const blocks = (await page.locator('script[type="application/ld+json"]').allTextContents()).map((t) => JSON.parse(t));
    const text = JSON.stringify(blocks);
    const prices = [...text.matchAll(/"price":"?(\d+)/g)].map((m) => m[1]);
    const allowed = new Set([...Object.values(EXPECTED_PRICES).map(String), '229', '3700', '4800']);
    for (const p of prices) expect(allowed.has(p), p).toBe(true);
    const items = [];
    (function walk(o) { if (o && typeof o === 'object') { if (o['@type'] === 'MenuItem') items.push(o); Object.values(o).forEach(walk); } })(blocks);
    const priced = items.filter((i) => i.offers && i.name in EXPECTED_PRICES);   // the two monthly plans carry their own (confirmed) offers
    expect(priced.length).toBe(32);
    for (const i of priced) expect(String(EXPECTED_PRICES[i.name]), i.name).toBe(i.offers.price);
    expect(text).not.toMatch(/"price":"?(7200|8200|4200)\b/);
  });
  test('html lang and viewport are set', async ({ openSite }) => {
    const page = await openSite();
    await expect(page.locator('html')).toHaveAttribute('lang', /^en/);
    await expect(page.locator('meta[name="viewport"]')).toHaveAttribute('content', /width=device-width/);
  });
});

test.describe('Site integrity & performance', () => {
  test('no missing local assets: every src/href/url() on the page returns 200', async ({ openSite, request }) => {
    const page = await openSite();
    const urls = await page.evaluate(() => {
      const out = new Set();
      document.querySelectorAll('[src],link[href],a[href],source[srcset]').forEach((e) => {
        const u = e.getAttribute('src') || e.getAttribute('href') || '';
        if (u && !u.startsWith('#') && !/^(https?:|mailto:|tel:|data:)/.test(u)) out.add(u.split('#')[0]);
      });
      return [...out];
    });
    const bad = [];
    for (const u of urls) { const r = await request.get('/' + u.replace(/^\.\//, '')); if (r.status() !== 200) bad.push(u + ' → ' + r.status()); }
    expect(bad).toEqual([]);
    const css = fs.readFileSync(path.join(ROOT, 'css/styles.css'), 'utf8');
    for (const m of css.matchAll(/url\(["']?(?!data:|https?:)([^"')]+)["']?\)/g)) expect(fs.existsSync(path.join(ROOT, 'css', m[1])) || fs.existsSync(path.join(ROOT, m[1])), m[1]).toBe(true);
  });

  test('no root-relative URLs (GitHub Pages project path safe)', async () => {
    for (const f of ['index.html', 'privacy.html']) expect(fs.readFileSync(path.join(ROOT, f), 'utf8')).not.toMatch(/(src|href)="\/(?!\/)/);
  });

  test('no unexpected console errors and no failed critical requests', async ({ page, openSite }) => {
    const errs = [], failed = [];
    page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
    page.on('pageerror', (e) => errs.push(String(e)));
    page.on('response', (r) => { if (r.status() >= 400 && r.url().startsWith('http://localhost')) failed.push(r.status() + ' ' + r.url()); });
    await openSite(); await helpers.scrollAll(page);
    await page.goto('/privacy.html');
    expect(errs).toEqual([]); expect(failed).toEqual([]);
  });

  test('images are optimised: modern formats / SVG, each under 200 KB (menu photos under 80 KB), site assets under 4 MB on disk (menu photos are lazy-loaded)', async () => {
    const dir = path.join(ROOT, 'assets'); const big = []; let total = 0; const odd = [];
    // og-image stays JPEG: social crawlers do not all support WebP.
    (function walk(d) {
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        const f = path.join(d, e.name);
        if (e.isDirectory()) { walk(f); continue; }
        const sz = fs.statSync(f).size; total += sz;
        if (f.includes('images/menu') && sz > 80 * 1024) big.push(e.name + ' ' + Math.round(sz / 1024) + 'KB (menu photo >80KB)');
        if (sz > 200 * 1024) big.push(e.name + ' ' + Math.round(sz / 1024) + 'KB');
        if (/\.(png|jpe?g)$/i.test(e.name) && sz > 60 * 1024 && e.name !== 'og-image.jpg') odd.push(e.name);
      }
    })(dir);
    expect(big).toEqual([]); expect(odd, 'large PNG/JPEG should be WebP').toEqual([]); expect(total).toBeLessThan(4 * 1024 * 1024);
  });

  test('lazy loading: below-the-fold images are lazy, the hero image is not', async ({ openSite }) => {
    const page = await openSite();
    const r = await page.evaluate(() => {
      const hero = document.querySelector('.hero img'); const below = [...document.images].filter((i) => !i.closest('.hero') && !i.closest('header') && i.getBoundingClientRect().top > innerHeight * 1.5);
      return { heroLazy: hero ? hero.loading === 'lazy' : null, belowTotal: below.length, belowLazy: below.filter((i) => i.loading === 'lazy').length };
    });
    expect(r.heroLazy).not.toBe(true);
    expect(r.belowTotal).toBeGreaterThan(0); expect(r.belowLazy).toBe(r.belowTotal);
  });

  test('layout stability: every image reserves space (width/height) and CLS stays under 0.1', async ({ page, openSite }) => {
    await page.addInitScript(() => { window.__cls = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true }); });
    await openSite(); await helpers.scrollAll(page); await page.waitForTimeout(500);
    const noDims = await page.evaluate(() => [...document.images].filter((i) => !(i.getAttribute('width') && i.getAttribute('height')) && !/\.svg$/.test(i.getAttribute('src'))).map((i) => i.getAttribute('src')));
    expect(noDims).toEqual([]);
    expect(await page.evaluate(() => window.__cls)).toBeLessThan(0.1);
  });

  test('fonts: Lora and DM Sans are self-hosted WOFF2 with font-display: swap (no third-party font request)', async ({ request }) => {
    const css = fs.readFileSync(path.join(ROOT, 'css/styles.css'), 'utf8');
    for (const fam of ['Lora', 'DM Sans']) expect(css).toMatch(new RegExp(`@font-face\\{font-family:"${fam}";[^}]*font-display:swap`));
    for (const f of ['lora-var.woff2', 'dmsans-var.woff2']) expect((await request.get('/assets/fonts/' + f)).status()).toBe(200);
    expect(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')).not.toMatch(/fonts\.(googleapis|gstatic)\.com/);
    expect(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')).toMatch(/rel="preload"[^>]*woff2/);
  });

  test('scripts are deferred and the page needs no jQuery or large library', async ({ openSite }) => {
    const page = await openSite();
    const s = await page.evaluate(() => [...document.scripts].filter((x) => x.src).map((x) => ({ src: x.getAttribute('src'), defer: x.defer })));
    for (const x of s) expect(x.defer, x.src).toBe(true);
    expect(s.map((x) => x.src).join()).not.toMatch(/jquery|react|bootstrap/i);
  });

  test('JS and CSS stay small (budget: JS < 60 KB, CSS < 120 KB, uncompressed)', async () => {
    const sz = (f) => fs.statSync(path.join(ROOT, f)).size / 1024;
    expect(sz('js/app.js') + sz('js/core.js') + sz('js/pay.js') + sz('js/config.js')).toBeLessThan(60);
    expect(sz('css/styles.css')).toBeLessThan(120);
  });
});
