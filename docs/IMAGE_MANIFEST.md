# Image manifest and generation prompts

No image-generation tool was available in the build session, so **no image files were created or faked**. These dishes show as text-only cards (price and Add to Cart work normally) until real images are added.

## Visual standard (use with every prompt)

Premium Indian restaurant food photography, realistic ingredients and food textures, warm natural window light, elegant terracotta or ceramic serveware, soft shadows, appetising presentation, consistent 45-degree camera angle, portrait 4:5 framing (min 1200x1500 px), clean warm neutral background. No text, no prices, no logo, no watermark, no hands, no collage: ONE dish per image.

## The seven required images

| # | Dish | Repo file (must match `image` in `data/menu.json`) | Suggested name from the brief |
|---|---|---|---|
| 1 | Methi Matar Mushroom | `assets/images/menu/methi-matar-mushroom.webp` | methi-matar-mushroom.webp |
| 2 | Chatpata Kanda Batata Poha | `assets/images/menu/chatpata-kanda-batata-poha.webp` | chatpata-kanda-batata-poha.webp |
| 3 | Veg Rava Appe (Veg Rava Bites) | `assets/images/menu/veg-rava-appe.webp` | veg-rava-appe.webp |
| 4 | Veg Masala Vermicelli | `assets/images/menu/veg-masala-vermicelli.webp` | veg-masala-vermicelli.webp |
| 5 | Gulab Jamun (4 pcs) | `assets/images/menu/gulab-jamun-4-pcs.webp` | gulab-jamun-four-pieces.webp |
| 6 | Plain Bread Pakoda (4 pcs) | `assets/images/menu/plain-bread-pakoda-4-pcs.webp` | plain-bread-pakoda-four-pieces.webp |
| 7 | Corn Pakoda | `assets/images/menu/corn-pakoda.webp` | corn-pakoda.webp |

### Prompts

**Methi Matar Mushroom** (`methi-matar-mushroom`)

> Creamy Indian methi matar mushroom curry in a terracotta bowl: clearly visible fresh green fenugreek (methi) leaves, bright green peas and whole sliced button mushrooms in a rich, golden-brown onion-tomato masala gravy with a light swirl of cream; the greens must be obvious. Not a plain red mushroom curry. Premium Indian restaurant food photography, realistic ingredients and food textures, warm natural window light, elegant terracotta or ceramic serveware, soft shadows, appetising presentation, consistent 45-degree camera angle, portrait 4:5 framing (min 1200x1500 px), clean warm neutral background. No text, no prices, no logo, no watermark, no hands, no collage: ONE dish per image.

**Chatpata Kanda Batata Poha** (`chatpata-kanda-batata-poha`)

> Maharashtrian-style kanda batata poha in a ceramic plate: soft turmeric-yellow flattened rice with small diced potato and sautéed onion, green chilli, curry leaves, a sprinkle of fresh coriander and a lemon wedge on the side. Premium Indian restaurant food photography, realistic ingredients and food textures, warm natural window light, elegant terracotta or ceramic serveware, soft shadows, appetising presentation, consistent 45-degree camera angle, portrait 4:5 framing (min 1200x1500 px), clean warm neutral background. No text, no prices, no logo, no watermark, no hands, no collage: ONE dish per image.

**Veg Rava Appe (Veg Rava Bites)** (`veg-rava-appe`)

> About eight small round semolina (rava) appe with a lightly golden crisp exterior and soft inside, flecks of finely chopped carrot and green vegetables visible, served in a terracotta plate. They must look like round appe balls, not idli, not dosa. Premium Indian restaurant food photography, realistic ingredients and food textures, warm natural window light, elegant terracotta or ceramic serveware, soft shadows, appetising presentation, consistent 45-degree camera angle, portrait 4:5 framing (min 1200x1500 px), clean warm neutral background. No text, no prices, no logo, no watermark, no hands, no collage: ONE dish per image.

**Veg Masala Vermicelli** (`veg-masala-vermicelli`)

> Indian-style masala vermicelli (semiya upma style): short roasted vermicelli strands tossed with visible carrot, green peas, onion and curry leaves, lightly spiced and golden; served in a ceramic bowl. Not Italian pasta, not noodles. Premium Indian restaurant food photography, realistic ingredients and food textures, warm natural window light, elegant terracotta or ceramic serveware, soft shadows, appetising presentation, consistent 45-degree camera angle, portrait 4:5 framing (min 1200x1500 px), clean warm neutral background. No text, no prices, no logo, no watermark, no hands, no collage: ONE dish per image.

**Gulab Jamun (4 pcs)** (`gulab-jamun-4-pcs`)

> Exactly four glossy, deep-brown, syrup-soaked gulab jamun in a small terracotta or ceramic bowl with a little sugar syrup; four pieces, clearly countable. Premium Indian restaurant food photography, realistic ingredients and food textures, warm natural window light, elegant terracotta or ceramic serveware, soft shadows, appetising presentation, consistent 45-degree camera angle, portrait 4:5 framing (min 1200x1500 px), clean warm neutral background. No text, no prices, no logo, no watermark, no hands, no collage: ONE dish per image.

**Plain Bread Pakoda (4 pcs)** (`plain-bread-pakoda-4-pcs`)

> Exactly four golden, crisp, besan-battered plain bread pakoda triangles (bread slices cut and fried, no stuffing visible) on a terracotta plate, with a small bowl of green chutney. Four pieces, clearly countable. Premium Indian restaurant food photography, realistic ingredients and food textures, warm natural window light, elegant terracotta or ceramic serveware, soft shadows, appetising presentation, consistent 45-degree camera angle, portrait 4:5 framing (min 1200x1500 px), clean warm neutral background. No text, no prices, no logo, no watermark, no hands, no collage: ONE dish per image.

**Corn Pakoda** (`corn-pakoda`)

> Golden, crisp corn pakoda fritters with visible sweet-corn kernels throughout, stacked on a terracotta plate with a small bowl of chutney. Premium Indian restaurant food photography, realistic ingredients and food textures, warm natural window light, elegant terracotta or ceramic serveware, soft shadows, appetising presentation, consistent 45-degree camera angle, portrait 4:5 framing (min 1200x1500 px), clean warm neutral background. No text, no prices, no logo, no watermark, no hands, no collage: ONE dish per image.

## How to add them (about two minutes)

1. Save each generated image as `photos-inbox/<id>.png` (or .jpg/.webp) using the ids in the table above.
2. `python3 tools/prep_photos.py --kind illustrative` (AI images are labelled "Illustrative image" on the site; use `--kind authentic` only for real kitchen photos).
3. `python3 tools/build_menu.py`, then `npm test`. The photography tests check that every path exists, no image is reused and alt text is present.

The repo keeps one naming rule (`<product id>.webp`) that the data and the tests depend on, so the brief's longer suggested names are mapped to ids rather than used as filenames.

## Other entries still without a photo

| Category | Dish | id |
|---|---|---|
| Rice Combos | Rajma Chawal | `rajma-chawal` |
| Rice Combos | Jeera Rice Dal Fry | `jeera-rice-dal-fry` |
| Rice Combos | Punjabi Chole Rice | `punjabi-chole-rice` |
| Rice Combos | Pakoda Kadi Rice | `pakoda-kadi-rice` |
| Rice Combos | Sindhi Kadi Rice | `sindhi-kadi-rice` |
| Rice Combos | Veg Khichadi | `veg-khichadi` |
| Rice Combos | Matar Paneer with Rice | `matar-paneer-with-rice` |
| Rice Combos | Methi Matar Mushroom Rice Combo | `methi-matar-mushroom-rice-combo` |
| Rice Combos | Dal Makhani with Jeera Rice | `dal-makhani-with-jeera-rice` |

Note: *Methi Matar Mushroom Rice Combo* is a different entry from *Methi Matar Mushroom* (sabzi). Each entry needs its own image file; the site's tests reject one file shared by two dishes.
