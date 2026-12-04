const { test, expect, helpers, cartOf } = require('./fixtures');

const WIDTHS = [[320, 'small mobile'], [360, 'mobile'], [375, 'mobile'], [390, 'mobile'], [414, 'large mobile'], [768, 'tablet'], [1024, 'small desktop'], [1440, 'desktop']];

for (const [w, label] of WIDTHS) {
  test.describe(`${w}px (${label})`, () => {
    test.use({ viewport: { width: w, height: w >= 768 ? 900 : 800 } });

    test('page layout: no horizontal overflow, no clipped text, undistorted images, cards fit', async ({ openSite }) => {
      const page = await openSite();
      await helpers.scrollAll(page);
      await page.waitForTimeout(400);
      const r = await page.evaluate(() => {
        const vw = document.documentElement.clientWidth;
        const overflow = document.documentElement.scrollWidth - vw;
        const wide = [...document.querySelectorAll('body *')].filter((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && getComputedStyle(e).position !== 'fixed' && !e.closest('.drawer,.scrim,.toast,.sr-only') && b.right > vw + 1; }).map((e) => e.tagName + '.' + e.className).slice(0, 5);
        const clipped = [...document.querySelectorAll('h1,h2,h3,h4,p,li,a,button,label,span')].filter((e) => {
          if (e.closest('.drawer,.sr-only,[hidden]') || !e.offsetParent) return false;
          const cs = getComputedStyle(e); return (cs.overflow === 'hidden' || cs.overflowX === 'hidden') && cs.textOverflow !== 'ellipsis' && e.scrollWidth > e.clientWidth + 2 && e.clientWidth > 0;
        }).map((e) => (e.textContent || '').trim().slice(0, 30)).slice(0, 5);
        const distorted = [...document.images].filter((i) => {
          if (!i.naturalWidth || !i.width || !i.height) return false;
          const fit = getComputedStyle(i).objectFit; if (fit === 'cover' || fit === 'contain') return false;
          const a = i.naturalWidth / i.naturalHeight, b = i.width / i.height; return Math.abs(a - b) / a > 0.03;
        }).map((i) => i.getAttribute('src'));
        const cardsOut = [...document.querySelectorAll('.item,.product,.plan,.addon')].filter((c) => { const b = c.getBoundingClientRect(); return b.left < -1 || b.right > vw + 1; }).length;
        return { overflow, wide, clipped, distorted, cardsOut };
      });
      expect(r.overflow, 'horizontal overflow px ' + JSON.stringify(r.wide)).toBeLessThanOrEqual(0);
      expect(r.clipped, 'clipped text').toEqual([]);
      expect(r.distorted, 'distorted images').toEqual([]);
      expect(r.cardsOut, 'cards outside viewport').toBe(0);
    });

    test('navigation is usable (menu button on small screens, links on desktop) and hero buttons do not overlap', async ({ openSite }) => {
      const page = await openSite();
      if (w < 1100) {
        const toggle = page.locator('#navToggle');
        await expect(toggle).toBeVisible();
        await toggle.click();
        await expect(page.locator('#siteNav a[href="#menu"]')).toBeVisible();
        await page.locator('#siteNav a[href="#menu"]').click();
        await expect(page.locator('#menu')).toBeInViewport({ timeout: 4000 });
      } else {
        await expect(page.locator('#siteNav a[href="#menu"]')).toBeVisible();
      }
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
      const overlaps = await page.evaluate(() => {
        const b = [...document.querySelectorAll('.hero .btn')].filter((e) => e.offsetParent).map((e) => e.getBoundingClientRect());
        let n = 0; for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) { const a = b[i], c = b[j]; if (a.left < c.right && c.left < a.right && a.top < c.bottom && c.top < a.bottom) n++; } return n;
      });
      expect(overlaps).toBe(0);
    });

    test('touch controls: visible buttons and form-less links are at least 44px tall', async ({ openSite }) => {
      const page = await openSite();
      const small = await page.evaluate(() => [...document.querySelectorAll('button,.btn,summary,.chips a,.nav a')].filter((e) => {
        if (e.closest('.drawer,.sr-only,[hidden]') || !e.offsetParent) return false;
        const cs = getComputedStyle(e); if (cs.visibility === 'hidden') return false;
        return e.getBoundingClientRect().height < 43.5;
      }).map((e) => (e.textContent || e.getAttribute('aria-label') || e.className).trim().slice(0, 25) + ' ' + Math.round(e.getBoundingClientRect().height)));
      expect(small).toEqual([]);
    });

    test('cart and checkout drawer: fits the screen, inputs are readable (≥16px), submit button reachable', async ({ openSite }) => {
      const page = await openSite({ cart: cartOf(2) });
      await helpers.openDrawer(page);
      await page.waitForTimeout(600);                    // the drawer slides in; measure once it has settled
      const m = await page.evaluate(() => {
        const d = document.querySelector('#drawer').getBoundingClientRect(), vw = document.documentElement.clientWidth;
        const inputs = [...document.querySelectorAll('#checkoutForm input[type=text],#checkoutForm input[type=tel],#checkoutForm input[type=date],#checkoutForm textarea,#checkoutForm select')].map((e) => parseFloat(getComputedStyle(e).fontSize));
        return { fits: d.right <= vw + 1 && d.left >= -1, minFont: Math.min(...inputs), docOverflow: document.documentElement.scrollWidth - vw };
      });
      expect(m.fits).toBe(true); expect(m.minFont).toBeGreaterThanOrEqual(16); expect(m.docOverflow).toBeLessThanOrEqual(0);
      await page.locator('#submitBtn').scrollIntoViewIfNeeded();
      await expect(page.locator('#submitBtn')).toBeVisible();
      const h = await page.locator('#submitBtn').evaluate((e) => e.getBoundingClientRect().height);
      expect(h).toBeGreaterThanOrEqual(44);
      const inView = await page.locator('#submitBtn').evaluate((e) => { const b = e.getBoundingClientRect(); return b.bottom <= window.innerHeight + 1; });
      expect(inView, 'submit button must not sit under the sticky bar').toBe(true);
    });

    test('payment panel (success) fits the drawer', async ({ openSite }) => {
      const page = await openSite({ payments: true, cart: cartOf(1) });
      await helpers.openDrawer(page);
      await helpers.fillCustomer(page);
      await page.locator('#submitBtn').click();
      await helpers.waitPanel(page, 'Payment successful!');
      const o = await page.evaluate(() => ({ ov: document.documentElement.scrollWidth - document.documentElement.clientWidth, panel: (() => { const p = document.querySelector('#payPanel').getBoundingClientRect(); return p.right <= document.documentElement.clientWidth + 1 && p.left >= -1; })() }));
      expect(o.ov).toBeLessThanOrEqual(0); expect(o.panel).toBe(true);
    });

    test('footer is laid out inside the viewport with usable links', async ({ openSite }) => {
      const page = await openSite();
      const footer = page.locator('footer.site-footer').last();
      await footer.scrollIntoViewIfNeeded();
      await expect(footer).toBeVisible();
      const r = await footer.evaluate((f) => { const vw = document.documentElement.clientWidth; return [...f.querySelectorAll('a')].filter((a) => a.offsetParent).filter((a) => { const b = a.getBoundingClientRect(); return b.right > vw + 1 || b.left < -1; }).length; });
      expect(r).toBe(0);
      const tiny = await footer.evaluate((f) => [...f.querySelectorAll('a')].filter((a) => a.offsetParent && a.getBoundingClientRect().height < 43.5).map((a) => a.textContent.trim().slice(0, 20)));
      expect(tiny).toEqual([]);
    });
  });
}
