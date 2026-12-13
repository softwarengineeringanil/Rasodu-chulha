'use strict';
/* Deterministic test data. EXPECTED_PRICES is typed in independently from the owner's price list (regular prices, in rupees);
   it is deliberately NOT read from data/menu.json, so a wrong catalogue price fails the tests. Red promotional prices from the old flyer
   (60, 79, 89, 149...) must never appear. */
const EXPECTED_PRICES = {
  'Dal Baati Royal Thali': 199,
  'Classic Masala Maggi': 80, 'Veggie Masala Maggi': 109, 'Korean Fire Maggi': 119, 'Desi Chilli Paneer': 249, 'Chilli Mushroom Magic': 219,
  'Crispy Soya Chilli': 199, 'Soya Seekh Kebabs': 199, 'Dry Manchurian Bites': 199, 'Manchurian Gravy Delight': 199, 'Gobi Manchurian Crunch': 199,
  'Paneer Manchurian': 249, 'Crispy Corn Crunch': 199, 'Classic Veg Fried Rice': 199, 'Schezwan Fire Fried Rice': 219, 'Bharwa Mirchi Pakoda': 189,
  'Paneer Pakoda': 199, 'Bharwa Bread Pakoda': 189,
  'Amritsari Aloo Paratha': 119, 'Royal Paneer Paratha': 129, 'Masaledar Gobi Paratha': 119, 'Garden Fresh Mix Veg Paratha': 119, 'Methi Thepla': 119,
  'Extra Onion': 10, 'Cheese': 20, 'Garlic Chutney': 30,
  'Dum Aloo Royal': 199, 'Paneer Lababdar Delight': 219, 'Paneer Do Pyaza': 219, 'Matar Paneer Gharwala': 219, 'Matar Mushroom Masala': 219, 'Methi Matar Mushroom': 199,
  'Rajma Chawal': 199, 'Jeera Rice Dal Fry': 199, 'Punjabi Chole Rice': 199, 'Pakoda Kadi Rice': 199, 'Sindhi Kadi Rice': 199, 'Veg Khichadi': 199,
  'Matar Paneer with Rice': 239, 'Methi Matar Mushroom Rice Combo': 199, 'Dal Makhani with Jeera Rice': 199,
  'Chatpata Kanda Batata Poha': 99, 'Veg Rava Appe (Veg Rava Bites)': 99, 'Veg Masala Vermicelli': 99, 'Gulab Jamun (4 pcs)': 99, 'Plain Bread Pakoda (4 pcs)': 99, 'Corn Pakoda': 99
};
const slug = (n) => n.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const ID_OF = { 'Dal Baati Royal Thali': 'royal-thali', 'Veg Rava Appe (Veg Rava Bites)': 'veg-rava-appe' };
const idOf = (n) => ID_OF[n] || slug(n);
const CATALOGUE = Object.fromEntries(Object.entries(EXPECTED_PRICES).map(([n, r]) => [idOf(n), { name: n, pricePaise: r * 100 }]));
const WITH_UNPRICED = Object.assign({}, CATALOGUE, { 'trial-roti-meal': { name: 'Roti Meal — One Day Trial', pricePaise: null } });
const MEAL_PLANS = { 'Daily Roti Meal': 3770, 'Complete Ghar Ka Khana': 4550 };
const FORBIDDEN_PROMO_PRICES = { 'Classic Masala Maggi': [60], 'Veggie Masala Maggi': [79], 'Korean Fire Maggi': [89] };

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
  'Sabzi Specials': ['Dum Aloo Royal', 'Paneer Lababdar Delight', 'Paneer Do Pyaza', 'Matar Paneer Gharwala', 'Matar Mushroom Masala', 'Methi Matar Mushroom'],
  'Rice Combos': ['Rajma Chawal', 'Jeera Rice Dal Fry', 'Punjabi Chole Rice', 'Pakoda Kadi Rice', 'Sindhi Kadi Rice', 'Veg Khichadi', 'Matar Paneer with Rice', 'Methi Matar Mushroom Rice Combo', 'Dal Makhani with Jeera Rice'],
  '₹99 Store': ['Chatpata Kanda Batata Poha', 'Veg Rava Appe (Veg Rava Bites)', 'Veg Masala Vermicelli', 'Gulab Jamun (4 pcs)', 'Plain Bread Pakoda (4 pcs)', 'Corn Pakoda']
};
const ALL_NAMES = [].concat(...Object.values(MENU));            // 47
const OBSOLETE = [/₹ ?3,?700\b/, /₹ ?4,?800\b/, /&#8377;3,?700\b/, /&#8377;4,?800\b/, /CHULHA15/i, /opening offer/i, /up to 25/i, /25% ?off/i, /₹ ?4,?200\b/, /₹ ?160\b/, /₹ ?180\b/];

module.exports = { EXPECTED_PRICES, idOf, MEAL_PLANS, FORBIDDEN_PROMO_PRICES, CATALOGUE, WITH_UNPRICED, PRICING_TABLE, MENU, ALL_NAMES, OBSOLETE };
