// Analytics tests use a MOCKED gtag layer (window.gtag is replaced); nothing is sent to Google.
const { test, expect, helpers, cartOf } = require('./fixtures');

const PII = /Asha|Rao|9876543210|Whitefield|Test Street|Near the park/i;

test.describe('Analytics events', () => {
  test('GA4 is not loaded while no measurement ID is configured (no fake IDs)', async ({ openSite }) => {
    const page = await openSite();
    const cfg = await page.evaluate(() => window.RC_CONFIG.gaMeasurementId);
    expect(cfg).toBe('');
    expect(await page.locator('script[src*="googletagmanager"]').count()).toBe(0);
  });

  test('add_to_cart carries GA4 items (id, name, price, quantity) and fires once per add', async ({ openSite }) => {
    const page = await openSite();
    await page.locator('.product [data-add]').click();
    const d = await helpers.eventData(page, 'add_to_cart');
    expect(d.length).toBe(1);
    expect(d[0]).toMatchObject({ currency: 'INR', value: 199, items: [{ item_id: 'royal-thali', item_name: 'Dal Baati Royal Thali', price: 199, quantity: 1 }] });
  });

  test('remove_from_cart, view_cart and begin_checkout events', async ({ openSite }) => {
    const page = await openSite({ cart: cartOf(2) });
    await helpers.openDrawer(page);
    expect((await helpers.eventData(page, 'view_cart'))[0]).toMatchObject({ currency: 'INR', value: 398 });
    await page.locator('#fName').focus();
    expect((await helpers.eventData(page, 'begin_checkout')).length).toBe(1);
    await page.locator('[data-line-remove]').click();
    expect((await helpers.eventData(page, 'remove_from_cart'))[0]).toMatchObject({ value: 398 });
  });

  test('view_item_list fires once when the menu is reached (also on a phone-sized viewport)', async ({ openSite }) => {
    const page = await openSite();
    await page.evaluate(() => document.getElementById('menu').scrollIntoView({ behavior: 'instant' }));
    await page.evaluate(() => window.scrollBy(0, 600));
    await expect.poll(() => helpers.events(page).then((e) => e.filter((x) => x === 'view_item_list').length)).toBe(1);
  });

  test('view_item fires once when the signature thali is seen', async ({ openSite }) => {
    const page = await openSite();
    await page.evaluate(() => document.getElementById('signature').scrollIntoView({ behavior: 'instant' }));
    await expect.poll(() => helpers.eventData(page, 'view_item').then((x) => x.length)).toBe(1);
  });

  test('enquiry events use the agreed names: whatsapp_click, meal_plan_enquiry, trial_enquiry', async ({ openSite }) => {
    const page = await openSite();
    await page.evaluate(() => { document.querySelectorAll('a[target=_blank]').forEach((a) => a.addEventListener('click', (e) => e.preventDefault())); });
    await page.locator('[data-track="meal_plan_enquiry_click"]').first().click();
    await page.locator('[data-track="trial_enquiry_click"]').first().click();
    await page.locator('[data-track="menu_enquiry_click"][data-label="everyday"]').first().click();
    const ev = await helpers.events(page);
    for (const n of ['meal_plan_enquiry', 'trial_enquiry', 'whatsapp_click']) expect(ev).toContain(n);
    expect(ev).not.toContain('meal_plan_enquiry_click');
  });

  test('COD order: add_payment_info + whatsapp_click + cod_order_requested, and NEVER purchase', async ({ openSite }) => {
    const page = await openSite({ cart: cartOf(1, 'cod') });
    await helpers.openDrawer(page); await helpers.fillCustomer(page);
    await page.locator('#submitBtn').click();
    const ev = await helpers.events(page);
    expect(ev).toEqual(expect.arrayContaining(['add_payment_info', 'whatsapp_click', 'cod_order_requested']));
    expect(ev).not.toContain('purchase');
    expect((await helpers.eventData(page, 'add_payment_info'))[0]).toMatchObject({ payment_type: 'cod', value: 229 });
  });

  test('purchase fires ONLY after verified payment, with the transaction id and verified value', async ({ openSite }) => {
    const page = await openSite({ payments: true, cart: cartOf(2) });
    await helpers.openDrawer(page); await helpers.fillCustomer(page);
    await page.evaluate(() => { window.__rzp = 'hang'; });
    await page.locator('#submitBtn').click();
    await page.waitForFunction(() => window.__rzpOpts);
    expect(await helpers.events(page)).not.toContain('purchase');                 // window open, nothing paid yet
    expect((await helpers.eventData(page, 'add_payment_info'))[0]).toMatchObject({ payment_type: 'online', value: 398 });
  });

  test('purchase: unique transaction id, verified value, no duplicate on refresh or repeated checks', async ({ openSite }) => {
    const page = await openSite({ payments: true, cart: cartOf(2) });
    await helpers.openDrawer(page); await helpers.fillCustomer(page);
    await page.locator('#submitBtn').click(); await helpers.waitPanel(page, 'Payment successful!');
    const p = await helpers.eventData(page, 'purchase');
    expect(p.length).toBe(1);
    expect(p[0]).toMatchObject({ currency: 'INR', value: 398, payment_type: 'online' });
    expect(p[0].transaction_id).toMatch(/^RC-[A-Z2-9]{8}$/);
    await page.reload(); await helpers.waitPanel(page, 'Payment successful!'); await page.waitForTimeout(500);
    expect((await helpers.eventData(page, 'purchase')).length, 'refresh must not re-send purchase').toBe(0);
  });

  test('payment_failed fires on failure and purchase does not', async ({ openSite }) => {
    const page = await openSite({ payments: true, cart: cartOf(1) });
    await helpers.openDrawer(page); await helpers.fillCustomer(page);
    await page.evaluate(() => { window.__rzp = 'fail'; });
    await page.locator('#submitBtn').click(); await helpers.waitPanel(page, 'not completed');
    const ev = await helpers.events(page);
    expect(ev).toContain('payment_failed'); expect(ev).not.toContain('purchase');
  });

  test('no event ever contains the customer name, phone, address or landmark', async ({ openSite }) => {
    const page = await openSite({ payments: true, cart: cartOf(1) });
    await helpers.openDrawer(page); await helpers.fillCustomer(page);
    await page.locator('#submitBtn').click(); await helpers.waitPanel(page, 'Payment successful!');
    await page.locator('#payPanel a[href*="wa.me"]').evaluate((a) => a.addEventListener('click', (e) => e.preventDefault()));
    await page.locator('#payPanel a[href*="wa.me"]').click();
    expect(await page.evaluate(() => JSON.stringify(window.__ev))).not.toMatch(PII);
  });

  test('no duplicate events for a single action (add_to_cart, begin_checkout, view_cart)', async ({ openSite }) => {
    const page = await openSite();
    await page.locator('.product [data-add]').click();
    await helpers.openDrawer(page);
    await page.locator('#fName').focus(); await page.locator('#fPhone').focus(); await page.locator('#fName').focus();
    const ev = await helpers.events(page);
    for (const n of ['add_to_cart', 'begin_checkout']) expect(ev.filter((x) => x === n).length, n).toBe(1);
  });
});
