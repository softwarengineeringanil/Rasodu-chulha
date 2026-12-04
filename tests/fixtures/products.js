'use strict';
/* Deterministic test data. Confirmed business facts only: one product has a confirmed price. */
const CATALOGUE = { 'royal-thali': { name: 'Dal Baati Royal Thali', pricePaise: 19900 } };
const WITH_UNPRICED = Object.assign({}, CATALOGUE, { 'classic-masala-maggi': { name: 'Classic Masala Maggi', pricePaise: null } });

/* Mandatory pricing table from the brief: [qty, payment, expected paise] */
const PRICING_TABLE = [
  [1, 'online', 19900], [1, 'cod', 22900],
  [2, 'online', 39800], [2, 'cod', 42800],
  [3, 'online', 59700], [3, 'cod', 62700]
];

const MENU = {
  signature: ['Dal Baati Royal Thali'],
  'Maggi & Indo-Chinese': ['Classic Masala Maggi', 'Veggie Masala Maggi', 'Korean Fire Maggi', 'Desi Chilli Paneer', 'Chilli Mushroom Magic', 'Crispy Soya Chilli', 'Soya Seekh Kebabs', 'Dry Manchurian Bites', 'Manchurian Gravy Delight', 'Gobi Manchurian Crunch', 'Paneer Manchurian', 'Crispy Corn Crunch', 'Classic Veg Fried Rice', 'Schezwan Fire Fried Rice', 'Bharwa Mirchi Pakoda', 'Paneer Pakoda', 'Bharwa Bread Pakoda'],
  'Paratha & Curd': ['Amritsari Aloo Paratha', 'Royal Paneer Paratha', 'Masaledar Gobi Paratha', 'Garden Fresh Mix Veg Paratha', 'Methi Thepla'],
  'Add-ons': ['Extra Onion', 'Cheese', 'Garlic Chutney'],
  'Sabzi Specials': ['Dum Aloo Royal', 'Paneer Lababdar Delight', 'Paneer Do Pyaza', 'Matar Paneer Gharwala', 'Matar Mushroom Masala', 'Methi Matar Mushroom']
};
const ALL_NAMES = [].concat(...Object.values(MENU));            // 32
const OBSOLETE = [/CHULHA15/i, /opening offer/i, /up to 25/i, /25% ?off/i, /₹ ?4,?200\b/, /₹ ?160\b/, /₹ ?180\b/];

module.exports = { CATALOGUE, WITH_UNPRICED, PRICING_TABLE, MENU, ALL_NAMES, OBSOLETE };
