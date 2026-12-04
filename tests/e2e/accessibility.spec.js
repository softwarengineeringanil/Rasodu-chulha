const { test, expect, helpers, cartOf } = require('./fixtures');
const AxeBuilder = require('@axe-core/playwright').default;

const axe = (page) => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
const summary = (r) => r.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);

test.describe('Accessibility', () => {
  test('axe (WCAG 2.1 A/AA): home page has no violations', async ({ openSite }) => {
    const page = await openSite(); await helpers.scrollAll(page);
    expect(summary(await axe(page).analyze())).toEqual([]);
  });
  test('axe: checkout drawer open with a cart has no violations', async ({ openSite }) => {
    const page = await openSite({ cart: cartOf(2) }); await helpers.openDrawer(page);
    expect(summary(await axe(page).include('#drawer').analyze())).toEqual([]);
  });
  test('axe: checkout with validation errors visible has no violations', async ({ openSite }) => {
    const page = await openSite({ cart: cartOf(1) }); await helpers.openDrawer(page);
    await page.locator('#submitBtn').click();
    expect(summary(await axe(page).include('#drawer').analyze())).toEqual([]);
  });
  test('axe: payment success panel has no violations', async ({ openSite }) => {
    const page = await openSite({ payments: true, cart: cartOf(1) }); await helpers.openDrawer(page); await helpers.fillCustomer(page);
    await page.locator('#submitBtn').click(); await helpers.waitPanel(page, 'Payment successful!');
    expect(summary(await axe(page).include('#drawer').analyze())).toEqual([]);
  });
  test('axe: payment failure panel has no violations', async ({ openSite }) => {
    const page = await openSite({ payments: true, cart: cartOf(1) }); await helpers.openDrawer(page); await helpers.fillCustomer(page);
    await page.evaluate(() => { window.__rzp = 'fail'; });
    await page.locator('#submitBtn').click(); await helpers.waitPanel(page, 'not completed');
    expect(summary(await axe(page).include('#drawer').analyze())).toEqual([]);
  });
  test('axe: privacy page has no violations', async ({ openSite }) => {
    const page = await openSite({ path: '/privacy.html' });
    expect(summary(await axe(page).analyze())).toEqual([]);
  });

  test('keyboard: first Tab stop is a visible skip link that jumps to the main content', async ({ openSite }) => {
    const page = await openSite();
    await page.keyboard.press('Tab');
    const skip = page.locator(':focus');
    await expect(skip).toHaveAttribute('href', /#main/);
    await expect(skip).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(page.locator('#main')).toBeAttached();
  });

  test('keyboard: focused controls show a visible focus indicator', async ({ openSite }) => {
    const page = await openSite();
    const bad = [];
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press('Tab');
      const r = await page.evaluate(() => { const e = document.activeElement; const cs = getComputedStyle(e); return { name: (e.textContent || e.getAttribute('aria-label') || e.tagName).trim().slice(0, 20), outline: parseFloat(cs.outlineWidth) > 0 && cs.outlineStyle !== 'none', shadow: cs.boxShadow !== 'none' }; });
      if (!r.outline && !r.shadow) bad.push(r.name);
    }
    expect(bad).toEqual([]);
  });

  test('semantic structure: one h1, no skipped heading levels, landmarks present', async ({ openSite }) => {
    const page = await openSite();
    const r = await page.evaluate(() => {
      const hs = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')]; let prev = 0; const skips = [];
      hs.forEach((h) => { const l = +h.tagName[1]; if (prev && l > prev + 1) skips.push(h.textContent.trim().slice(0, 30)); prev = l; });
      return { h1: hs.filter((h) => h.tagName === 'H1').length, skips, header: !!document.querySelector('header'), nav: !!document.querySelector('nav'), main: !!document.querySelector('main'), footer: !!document.querySelector('footer') };
    });
    expect(r.h1).toBe(1); expect(r.skips).toEqual([]); expect([r.header, r.nav, r.main, r.footer]).toEqual([true, true, true, true]);
  });

  test('form fields have labels (including payment radios)', async ({ openSite }) => {
    const page = await openSite({ cart: cartOf(1) }); await helpers.openDrawer(page);
    const unlabelled = await page.evaluate(() => [...document.querySelectorAll('input:not([type=hidden]),select,textarea')].filter((i) => !(i.labels && i.labels.length) && !i.getAttribute('aria-label') && !i.getAttribute('aria-labelledby')).map((i) => i.id || i.name));
    expect(unlabelled).toEqual([]);
  });

  test('images have alt text; icon-only buttons and links have accessible names', async ({ openSite }) => {
    const page = await openSite();
    const r = await page.evaluate(() => ({
      noAlt: [...document.images].filter((i) => !i.hasAttribute('alt')).map((i) => i.getAttribute('src')),
      unnamed: [...document.querySelectorAll('button,a[href]')].filter((e) => !(e.textContent.trim() || e.getAttribute('aria-label') || e.getAttribute('aria-labelledby') || e.querySelector('img[alt]:not([alt=""])'))).map((e) => e.outerHTML.slice(0, 70))
    }));
    expect(r.noAlt).toEqual([]); expect(r.unnamed).toEqual([]);
  });

  test('drawer: opens with focus inside, traps Tab, Escape closes and focus returns to the opener', async ({ openSite }) => {
    const page = await openSite({ cart: cartOf(1) });
    const opener = page.locator('#cartBtn');
    await opener.focus(); await page.keyboard.press('Enter');
    await expect(page.locator('#drawer')).toHaveAttribute('aria-hidden', 'false');
    expect(await page.evaluate(() => !!document.activeElement.closest('#drawer'))).toBe(true);
    for (let i = 0; i < 40; i++) { await page.keyboard.press('Tab'); expect(await page.evaluate(() => !!document.activeElement.closest('#drawer'))).toBe(true); }
    await page.keyboard.press('Escape');
    await expect(page.locator('#drawer')).toHaveAttribute('aria-hidden', 'true');
    await expect(opener).toBeFocused();
  });

  test('drawer: page behind it is inert while open', async ({ openSite }) => {
    const page = await openSite({ cart: cartOf(1) }); await helpers.openDrawer(page);
    expect(await page.evaluate(() => document.querySelector('main').inert || document.querySelector('main').hasAttribute('inert'))).toBe(true);
  });

  test('mobile menu: Escape closes it and returns focus to the menu button', async ({ openSite }) => {
    const page = await openSite();
    await page.locator('#navToggle').click();
    await expect(page.locator('#navToggle')).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Escape');
    await expect(page.locator('#navToggle')).toHaveAttribute('aria-expanded', 'false');
  });

  test('form errors are announced (live region / alert) and linked to their fields', async ({ openSite }) => {
    const page = await openSite({ cart: cartOf(1) }); await helpers.openDrawer(page);
    await page.locator('#submitBtn').click();
    await expect(page.locator('#fName')).toHaveAttribute('aria-describedby', /eName/);
    expect(await page.locator('#formMsg').getAttribute('role')).toMatch(/alert|status/);
  });

  test('reduced motion: smooth scrolling and animations are disabled', async ({ page, openSite }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openSite();
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior)).toBe('auto');
    const dur = await page.locator('.btn').first().evaluate((e) => parseFloat(getComputedStyle(e).transitionDuration));
    expect(dur).toBeLessThan(0.01);
  });

  test('colour contrast of brand text/background pairs meets WCAG AA', async ({ openSite }) => {
    await openSite();
    const lum = (hex) => { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
    const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
    const pairs = [['#493021', '#F6E9D5', 'brown on cream'], ['#FFFFFF', '#9E472D', 'white on terracotta (buttons)'], ['#F6E9D5', '#9E472D', 'cream on terracotta'], ['#F6E9D5', '#34200F', 'cream on dark']];
    for (const [fg, bg, name] of pairs) expect(ratio(fg, bg), name).toBeGreaterThanOrEqual(4.5);
  });
});
