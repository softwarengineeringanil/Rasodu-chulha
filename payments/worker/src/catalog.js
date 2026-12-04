// AUTHORITATIVE product catalogue. The browser never supplies prices: it only sends product ids and quantities.
// Only products with a CONFIRMED current price may appear here. Enquiry-only dishes, trials and monthly plans
// must NOT be added (they stay WhatsApp enquiries). Prices are in paise (₹1 = 100 paise).
// tools/check_catalog.mjs checks these against the data-price attributes in index.html.
export const CATALOG = {
  'royal-thali': { name: 'Dal Baati Royal Thali', pricePaise: 19900 }
};
export const MAX_QTY_PER_LINE = 20;
export const MAX_LINES = 10;
export const CURRENCY = 'INR';
