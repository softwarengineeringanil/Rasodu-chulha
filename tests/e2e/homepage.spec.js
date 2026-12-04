const { test, expect, helpers } = require('./fixtures');

test.use({ viewport: { width: 1280, height: 800 } });

test.describe('Homepage & navigation', () => {
  test('homepage loads successfully with the brand headline', async ({ openSite }) => {
    const page = await openSite();
    await expect(page).toHaveTitle(/Rasodu Chulha/);
    await expect(page.locator('h1')).toHaveText('Some Flavours Feel Like Home.');
    await expect(page.getByText('Har bite mein ghar ka pyaar.').first()).toBeVisible();
  });

  test('logo and brand name are visible and link home', async ({ openSite }) => {
    const page = await openSite();
    const brand = page.locator('header a.brand');
    await expect(brand).toBeVisible();
    await expect(brand).toHaveAttribute('aria-label', /Rasodu Chulha/);          // accessible name (the wordmark is an image)
    await expect(brand.locator('img')).toHaveAttribute('alt', 'Rasodu Chulha');
    await expect(brand.locator('img')).toBeVisible();
    await expect(brand).toHaveAttribute('href', '#home');
  });

  test('every main-navigation link scrolls to an existing section, below the sticky header', async ({ openSite }) => {
    const page = await openSite();
    const links = await page.locator('#siteNav a[href^="#"]').evaluateAll((a) => a.map((x) => x.getAttribute('href')));
    expect(links.length).toBeGreaterThanOrEqual(4);
    for (const href of links) {
      await page.locator(`#siteNav a[href="${href}"]`).click();
      await expect(page.locator(href)).toHaveCount(1);
      await expect.poll(() => page.locator(href).evaluate((e) => Math.round(e.getBoundingClientRect().top)), { timeout: 5000, message: href + ' should scroll into view' }).toBeLessThan(400);   // smooth scrolling takes a moment
      const top = await page.locator(href).evaluate((e) => e.getBoundingClientRect().top);
      const headerH = await page.locator('header').evaluate((e) => e.getBoundingClientRect().height);
      expect(top, href + ' should not hide under the sticky header').toBeGreaterThanOrEqual(headerH - 30);
      expect(top, href + ' should be near the top of the viewport').toBeLessThan(400);
    }
  });

  test('hero primary CTA goes to the menu', async ({ openSite }) => {
    const page = await openSite();
    await page.locator('a[data-track="hero_menu_click"]').click();
    await expect(page).toHaveURL(/#menu$/);
    await expect(page.locator('#menu')).toBeInViewport();
  });

  test('hero secondary CTA is a WhatsApp link to the confirmed number', async ({ openSite }) => {
    const page = await openSite();
    const cta = page.locator('.hero a[href*="wa.me"]').first();
    await expect(cta).toBeVisible();
    expect(await cta.getAttribute('href')).toMatch(/^https:\/\/wa\.me\/916355538898\?text=/);
    await expect(cta).toHaveAttribute('target', '_blank');
    expect(await cta.getAttribute('rel')).toContain('noopener');
  });

  test('desktop header shows exactly one WhatsApp order button (regression)', async ({ openSite }) => {
    const page = await openSite();
    const visible = await page.locator('header a[href*="wa.me"]').evaluateAll((a) => a.filter((x) => x.offsetParent !== null).length);
    expect(visible).toBe(1);
  });

  test('footer: contact, social, privacy links are present and correct', async ({ openSite, request }) => {
    const page = await openSite();
    const footer = page.locator('footer.site-footer').last();
    await footer.scrollIntoViewIfNeeded();
    await expect(footer.locator('a[href="tel:+916355538898"]')).toBeVisible();
    await expect(footer.locator('a[href*="instagram.com/rasoduchulha"]')).toBeVisible();
    await expect(footer.locator('a[href*="youtube.com/@RasoduChulhaKitchen"]')).toBeVisible();
    await expect(footer.locator('a[href*="facebook.com/profile.php?id=61596913507420"]')).toBeVisible();
    await expect(footer.locator('a[href="privacy.html"]')).toBeVisible();
    expect((await request.get('/privacy.html')).status()).toBe(200);
  });

  test('no broken internal navigation: every #anchor has a target, privacy page links back', async ({ openSite }) => {
    const page = await openSite();
    const bad = await page.evaluate(() => {
      const ids = new Set([...document.querySelectorAll('[id]')].map((e) => e.id));
      return [...document.querySelectorAll('a[href^="#"]')].map((a) => a.getAttribute('href')).filter((h) => h.length > 1 && !ids.has(h.slice(1)));
    });
    expect(bad).toEqual([]);
    await page.goto('/privacy.html');
    await page.locator('a[href="./"]').first().click();
    await expect(page.locator('h1')).toHaveText('Some Flavours Feel Like Home.');
  });

  test('unverified FSSAI number is not displayed (owner must confirm first)', async ({ openSite }) => {
    const page = await openSite();
    expect(await page.locator('body').innerText()).not.toContain('30260927127358306');
  });

  test('no obsolete promotions are rendered', async ({ openSite }) => {
    const page = await openSite();
    const text = await page.locator('body').evaluate((b) => b.textContent);
    for (const re of [/CHULHA15/i, /opening offer/i, /up to 25/i, /25% ?off/i]) expect(text).not.toMatch(re);
  });

  test('no console errors or page errors on load', async ({ page, openSite }) => {
    const errs = [];
    page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
    page.on('pageerror', (e) => errs.push(String(e)));
    await openSite();
    await helpers.scrollAll(page);
    expect(errs).toEqual([]);
  });
});
