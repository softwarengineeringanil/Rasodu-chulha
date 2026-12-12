# Menu photography guide

**Status:** 31 of 32 entries (30 menu dishes + the thali) use the supplied AI-generated images, shown as portrait 4:5 (768x960, plus 480x600) and labelled **Illustrative image**. **Methi Matar Mushroom has no image** (none was supplied that shows it). The supplied files 24-32 were shifted by one dish; the correction is recorded in `photos-source/image-map-verified.csv` and the originals are kept in `photos-source/`. Replace any of them with real kitchen photos using the workflow below and mark them `authentic`.

## Rules (non-negotiable)
1. **Real photos first.** Photograph the actual dish from the Rasodu Chulha kitchen. This is what customers will receive.
2. Licensed photos second (keep the licence/receipt; no watermarks, no stock-search images).
3. AI-generated images last, and only if the owner accepts them: they must be marked `"photo": "illustrative"` in `data/menu.json`, which shows an **"Illustrative image"** badge on the site. Never mark an AI image `authentic`.
4. One unique image per dish. Never reuse an image across dishes. No cartoons, clipart, or copyrighted images.

## Art direction (all 32 dishes)
Warm Indian homemade food photography, premium editorial. 4:5 portrait, camera ~45 degrees above the dish, warm soft window daylight (no flash, no harsh shadows), cream / light-wood / earthy surface, consistent plain ceramic or brass serveware, natural (not over-saturated) food colour, dish fills ~60-70% of the frame with a little breathing room, shallow but readable depth of field, no text, no people, no logos, no hands holding phones.

## How to add photos
1. Put the raw photos in `photos-inbox/` named `<id>.jpg` (ids below).
2. `python3 tools/prep_photos.py --kind authentic` (or `--kind illustrative`). It crops to 4:5, writes `assets/images/menu/<id>.webp` (768x960) and `<id>-480.webp` (480x600), flags too-small, wrong-orientation and off-colour outliers, and prints coverage.
3. `python3 tools/build_menu.py` regenerates the menu HTML and structured data.
4. `npm test` (the photography tests then check mapping, alt text, 4:3 frames, lazy-loading, fallback and CLS). `REQUIRE_ALL_PHOTOS=1 npx playwright test tests/e2e/photography.spec.js` fails until all 31 exist.
5. Commit `assets/images/menu/` and `data/menu.json`. Do not commit `photos-inbox/`.

## Shot list
Descriptions are deliberately conservative. Items marked **CHECK** are ones where the owner should confirm how the dish is actually made/plated before shooting.

| id | Dish | Category | Shot note |
|---|---|---|---|
| `classic-masala-maggi` | Classic Masala Maggi | Maggi & Indo-Chinese | Simple, spicy & comforting. |
| `veggie-masala-maggi` | Veggie Masala Maggi | Maggi & Indo-Chinese | Maggi loaded with fresh vegetables. |
| `korean-fire-maggi` | Korean Fire Maggi | Maggi & Indo-Chinese | Spicy Korean-style flavour. **CHECK** |
| `desi-chilli-paneer` | Desi Chilli Paneer | Maggi & Indo-Chinese | Crispy paneer tossed in desi chilli sauce. |
| `chilli-mushroom-magic` | Chilli Mushroom Magic | Maggi & Indo-Chinese | Mushroom tossed with peppers & sauces. **CHECK** |
| `crispy-soya-chilli` | Crispy Soya Chilli | Maggi & Indo-Chinese | Crunchy soya with spicy chilli flavours. |
| `soya-seekh-kebabs` | Soya Seekh Kebabs | Maggi & Indo-Chinese | 6 pcs • Spiced & grilled soya kebabs. **CHECK** |
| `dry-manchurian-bites` | Dry Manchurian Bites | Maggi & Indo-Chinese | Crispy vegetable Manchurian. |
| `manchurian-gravy-delight` | Manchurian Gravy Delight | Maggi & Indo-Chinese | Manchurian served in rich spicy gravy. |
| `gobi-manchurian-crunch` | Gobi Manchurian Crunch | Maggi & Indo-Chinese | Crispy cauliflower in Indo-Chinese sauce. |
| `paneer-manchurian` | Paneer Manchurian | Maggi & Indo-Chinese | Soft paneer with spicy Manchurian sauce. |
| `crispy-corn-crunch` | Crispy Corn Crunch | Maggi & Indo-Chinese | Golden crispy corn with masala. **CHECK** |
| `classic-veg-fried-rice` | Classic Veg Fried Rice | Maggi & Indo-Chinese | Fragrant rice with fresh vegetables. |
| `schezwan-fire-fried-rice` | Schezwan Fire Fried Rice | Maggi & Indo-Chinese | Spicy Schezwan-style fried rice. |
| `bharwa-mirchi-pakoda` | Bharwa Mirchi Pakoda | Maggi & Indo-Chinese | Stuffed green chilli fritters. |
| `paneer-pakoda` | Paneer Pakoda | Maggi & Indo-Chinese | Crispy spiced paneer fritters. |
| `bharwa-bread-pakoda` | Bharwa Bread Pakoda | Maggi & Indo-Chinese | Stuffed & crispy bread pakoda. **CHECK** |
| `amritsari-aloo-paratha` | Amritsari Aloo Paratha | Paratha & Curd | 2 paratha with curd • Potato-stuffed Punjabi favourite. |
| `royal-paneer-paratha` | Royal Paneer Paratha | Paratha & Curd | Generously stuffed paneer paratha. |
| `masaledar-gobi-paratha` | Masaledar Gobi Paratha | Paratha & Curd | Spiced cauliflower stuffing. |
| `garden-fresh-mix-veg-paratha` | Garden Fresh Mix Veg Paratha | Paratha & Curd | Mixed vegetable stuffed paratha. **CHECK** |
| `methi-thepla` | Methi Thepla | Paratha & Curd | 4 pcs with curd • Soft, flavourful methi thepla. |
| `extra-onion` | Extra Onion | Paratha & Curd |  |
| `cheese` | Cheese | Paratha & Curd |  |
| `garlic-chutney` | Garlic Chutney | Paratha & Curd |  |
| `dum-aloo-royal` | Dum Aloo Royal | Sabzi Specials | Kashmiri-style baby potatoes in rich gravy. |
| `paneer-lababdar-delight` | Paneer Lababdar Delight | Sabzi Specials | Creamy tomato-based paneer curry. |
| `paneer-do-pyaza` | Paneer Do Pyaza | Sabzi Specials | Paneer cooked with onions & aromatic spices. |
| `matar-paneer-gharwala` | Matar Paneer Gharwala | Sabzi Specials | Classic homestyle peas & paneer curry. |
| `matar-mushroom-masala` | Matar Mushroom Masala | Sabzi Specials | Peas & mushroom in desi masala. |
| `methi-matar-mushroom` | Methi Matar Mushroom | Sabzi Specials | Creamy methi, peas & mushroom curry. |

Plus the signature `royal-thali` (dal, baati, garlic chutney, pickle and salad; **no churma** unless the owner adds it to the offer).

## Do not
Publish the generation prompt on the customer-facing site; label AI images as photos of the kitchen; show items that are not in the Whitefield delivery offer; add price or offer text to images.
