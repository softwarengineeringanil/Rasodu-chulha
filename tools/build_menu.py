#!/usr/bin/env python3
"""Regenerate the static menu (cards, cart attributes, prices, JSON-LD) in index.html and the Worker price list from data/menu.json.
Run from the repo root:  python3 tools/build_menu.py
Output is plain HTML, so the menu works without JavaScript and without any build step on GitHub Pages."""
import json, re, html
from urllib.parse import quote

import argparse, pathlib
ap = argparse.ArgumentParser(description='Regenerate the menu block in index.html from data/menu.json')
ap.add_argument('--root', default=str(pathlib.Path(__file__).resolve().parent.parent), help='site root (default: this repository); tests build a copy with fixture photos')
root = pathlib.Path(ap.parse_args().root).resolve()
CANON = 'https://softwarengineeringanil.github.io/Rasodu-chulha/'
data = json.loads((root / 'data/menu.json').read_text(encoding='utf-8'))
WA = data['whatsapp']
E = html.escape
WA_ICON = '<svg aria-hidden="true"><use href="#i-wa"/></svg>'

def wa(msg): return f'https://wa.me/{WA}?text={quote(msg, safe="")}'
def enquiry_msg(name, addon=False):
    return f'Hello Rasodu Chulha! I am interested in {name}{" (paratha add-on)" if addon else ""}. Please share its current availability and price.'

def rupees(paise):
    assert isinstance(paise, int) and paise > 0 and paise % 100 == 0, f'price must be whole rupees in paise: {paise!r}'
    return paise // 100

def fmt(paise): return '\u20b9' + f'{rupees(paise):,}'

def payable(it):
    ok = it.get('price') is not None
    if ok: assert it['priceStatus'] == 'confirmed' and it['order'] == 'cart', it['id']
    else: assert it['priceStatus'] == 'enquiry' and it['order'] == 'whatsapp-enquiry', it['id']
    return ok

def check_image(it):
    if it.get('image') and not (root / it['image']).is_file() and it.get('photo') != 'pending':
        raise AssertionError(f"{it['id']}: image {it['image']} is missing (mark photo as 'pending' only if the photo is genuinely still to come)")

def has_photo(it):
    # A photo is rendered only when its file exists, so pending photos never produce 404s.
    return bool(it.get('image')) and (root / it['image']).is_file()

def photo(it):
    check_image(it)
    if not has_photo(it): return ''
    stem = it['image'].rsplit('.', 1)[0]
    small = root / f'{stem}-480.webp'
    srcset = f' srcset="{E(stem)}-480.webp 480w, {E(it["image"])} 768w" sizes="(min-width:1000px) 320px, (min-width:640px) 46vw, 104px"' if small.is_file() else ''
    kind = it.get('photo', 'authentic')
    return (f'<div class="item__photo" data-kind="{E(kind)}"><img src="{E(it["image"])}"{srcset} alt="{E(it.get("alt", it["name"]))}" '
            f'width="768" height="960" loading="lazy" decoding="async"></div>')

def addon_thumb(it):
    if not has_photo(it): return ''
    return (f'<span class="addon__photo" data-kind="{E(it.get("photo", "authentic"))}"><img src="{E(it["image"])}" alt="" '
            f'width="768" height="960" loading="lazy" decoding="async"></span>')

def buy_block(it):
    n = E(it['name'])
    return f'''          <div class="item__buy js-only">
            <div class="qty qty--sm" role="group" aria-label="Quantity for {n}">
              <button type="button" data-qty="-1" aria-label="Decrease quantity" disabled>\u2212</button>
              <output aria-live="polite">1</output>
              <button type="button" data-qty="1" aria-label="Increase quantity">+</button>
            </div>
            <button type="button" class="btn btn--primary btn--sm" data-add aria-label="Add to Cart: {n}">Add to Cart</button>
          </div>
          <a class="btn btn--wa btn--sm no-js-only" href="{wa('Hi Rasodu Chulha, I would like to order 1 ' + it['name'] + '.')}" target="_blank" rel="noopener noreferrer" data-track="menu_enquiry_click" data-label="{it["id"]}">{WA_ICON}Order on WhatsApp</a>
'''

def enquiry_block(it):
    return f'''          <a class="btn btn--wa-outline btn--sm" href="{wa(enquiry_msg(it["name"]))}" target="_blank" rel="noopener noreferrer" data-track="menu_enquiry_click" data-label="{it["id"]}" aria-label="Ask About This Dish: {E(it["name"])} (opens WhatsApp)">{WA_ICON}Ask About This Dish</a>
'''

def card(it):
    img = photo(it)
    pay = payable(it)
    attrs = f' data-product data-id="{it["id"]}" data-name="{E(it["name"])}" data-price="{rupees(it["price"])}"' if pay else ''
    price = f'<span class="item__price item__price--set">{fmt(it["price"])}</span>' if pay else '<span class="item__price">Price on enquiry</span>'
    return f'''        <article class="item{" item--photo" if img else ""}" id="p-{it["id"]}"{attrs}>
          {img}<h4>{E(it["name"])}</h4>
          <p class="item__desc">{E(it["desc"])}</p>
          <div class="item__foot">
            {price}
{buy_block(it) if pay else enquiry_block(it)}          </div>
        </article>
'''

def addons_category():
    allx = [x for c in data['categories'] for x in c.get('addons', [])]
    cards = ''.join(card(dict(x, desc=x.get('desc') or 'Paratha add-on.')) for x in allx)
    return f'''    <div class="menu-cat" id="cat-addons">
      <div class="menu-cat__head"><h3>Add-ons</h3><span class="menu-cat__count">{len(allx)} extras</span></div>
      <p class="menu-cat__sub">Optional extras for your paratha.</p>
      <div class="item-grid">
{cards}      </div>
    </div>
'''

def banner(c):
    b = c.get('banner')
    if not b: return ''
    for k in ('image', 'image_small'):
        if not (root / b[k]).is_file():
            raise AssertionError(f"{c['id']}: banner file {b[k]} is missing")
    return (f'''      <figure class="combo-poster" data-kind="{E(b.get("kind", "illustrative"))}">
        <img src="{E(b["image"])}" srcset="{E(b["image_small"])} 600w, {E(b["image"])} 1080w" sizes="(min-width:760px) 520px, calc(100vw - 32px)" alt="{E(b["alt"])}" width="{b["width"]}" height="{b["height"]}" loading="lazy" decoding="async">
        <figcaption>Menu artwork. Food images are illustrative. Dish names and prices are listed below.</figcaption>
      </figure>
''')

def category(c):
    n = len(c['items'])
    out = f'''    <div class="menu-cat{" menu-cat--" + c["variant"] if c.get("variant") else ""}" id="{c["anchor"]}">
      <div class="menu-cat__head"><h3>{E(c["title"])}</h3><span class="menu-cat__count">{n} items{' &middot; price on enquiry' if any(not payable(i) for i in c['items']) else ''}</span></div>
      <p class="menu-cat__sub">{E(c["sub"])}</p>
{banner(c)}      <div class="item-grid">
'''
    out += ''.join(card(i) for i in c['items'])
    out += '      </div>\n'
    out += '    </div>\n'
    return out

menu_html = '<!-- MENU:BEGIN generated by tools/build_menu.py from data/menu.json. Edit the JSON, not this block. -->\n' + \
            ''.join(category(c) for c in data['categories']) + addons_category() + '    <!-- MENU:END -->'

trial_html = '<!-- TRIAL:BEGIN generated by tools/build_menu.py from data/menu.json -->\n        <ul class="trial__opts" aria-label="One-day trial options">\n' + ''.join(
    f'          <li><span>{E(t["name"])}</span><a href="{wa("Hello Rasodu Chulha! I am interested in the " + t["name"] + ". Please share its current availability and price.")}" target="_blank" rel="noopener noreferrer" data-track="trial_enquiry_click" data-label="{t["id"]}" aria-label="Ask on WhatsApp about {E(t["name"])}">Ask on WhatsApp</a></li>\n'
    for t in data['trials']) + '        </ul>\n        <!-- TRIAL:END -->'

def offer(it):
    return {'offers': {'@type': 'Offer', 'price': str(rupees(it['price'])), 'priceCurrency': 'INR'}} if it.get('price') else {}

p = root / 'index.html'
s = p.read_text(encoding='utf-8')

# --- menu block (first run replaces the old placeholder cards)
if '<!-- MENU:BEGIN' in s:
    s = re.sub(r'<!-- MENU:BEGIN.*?<!-- MENU:END -->', lambda m: menu_html, s, flags=re.S)
else:
    a = s.index('    <div class="menu-cat" id="cat-more">')
    b = s.index('  </div>\n</section>\n\n<!-- ========== DAILY MEAL PLANS')
    s = s[:a] + menu_html + '\n' + s[b:]

# --- the hand-written thali card must agree with data/menu.json (single source of truth)
signature = data['signature']
mm = re.search(r'<article class="product" data-product data-id="([^"]+)" data-name="([^"]+)" data-price="(\d+)"', s)
assert mm and mm.group(1) == signature['id'] and html.unescape(mm.group(2)) == signature['name'] and int(mm.group(3)) == rupees(signature['price']), 'thali card in index.html disagrees with data/menu.json signature'

# --- trial options block
if '<!-- TRIAL:BEGIN' in s:
    s = re.sub(r'<!-- TRIAL:BEGIN.*?<!-- TRIAL:END -->', lambda m: trial_html, s, flags=re.S)
else:
    marker = '        <p class="trial__price" id="trialPrice">'
    assert marker in s
    s = s.replace(marker, '        ' + trial_html + '\n' + marker)

# --- monthly plans: prices come from data/menu.json ("plans") and are written into every place they are shown
plan_prices = set()
for pl in data.get('plans', []):
    assert isinstance(pl['price'], int) and pl['price'] > 0 and pl['price'] % 100 == 0, f"plan {pl['id']}: invalid price {pl['price']!r}"
    assert pl['priceStatus'] == 'confirmed', pl['id']
    rup = pl['price'] // 100; txt = f"{rup:,}"; plan_prices.add(txt)
    nm = re.escape(pl['name'])
    for pat, rpl, what in [
        (r'(<h3>' + nm + r'</h3>\s*<p class="plan__price"><b>₹)[\d,]+(</b>)', r'\g<1>' + txt + r'\g<2>', 'plan card'),
        (nm + r' \(₹[\d,]+/month\)', f"{pl['name']} (₹{txt}/month)", 'FAQ'),
        (nm + r' at &#8377;[\d,]+', f"{pl['name']} at &#8377;{txt}", 'everyday link')]:
        s, n = re.subn(pat, rpl, s)
        assert n == 1, f"plan {pl['name']}: expected exactly one {what} price, found {n}"
if data.get('plans'):
    # no other four-digit rupee amount may exist in the page: an old plan price can never survive silently
    for m_ in re.finditer(r'(?:₹|&#8377;)\s?(\d{1,2},\d{3})\b', s):
        assert m_.group(1) in plan_prices, f"unexpected price {m_.group(0)} in index.html (not a plan in data/menu.json)"

# --- JSON-LD: restored sections with the confirmed online price as the Offer
m = re.search(r'(<script type="application/ld\+json">)(.*?)(</script>)', s, re.S)
ld = json.loads(m.group(2))
gen = {c['title'] for c in data['categories']} | {'Add-ons', 'Paratha add-ons'}
secs = [x for x in ld['hasMenu']['hasMenuSection'] if x['name'] not in gen]
new = []
for c in data['categories']:
    new.append({'@type': 'MenuSection', 'name': c['title'],
                'hasMenuItem': [dict({'@type': 'MenuItem', 'name': i['name'], 'description': i['desc']}, **({'image': CANON + i['image']} if has_photo(i) else {}), **offer(i)) for i in c['items']]})
addon_items = [dict({'@type': 'MenuItem', 'name': a['name']}, **offer(a)) for c in data['categories'] for a in c.get('addons', [])]
if addon_items:
    new.append({'@type': 'MenuSection', 'name': 'Add-ons', 'hasMenuItem': addon_items})
# keep Signature first, then restored sections, then monthly plans
sig = [x for x in secs if x['name'] == 'Rajasthani Signature']
rest = [x for x in secs if x['name'] != 'Rajasthani Signature']
for sec in rest:
    if sec['name'] == 'Monthly Meal Plans':
        for mi in sec['hasMenuItem']:
            for pl in data.get('plans', []):
                if mi['name'] == pl['name'] + ' (per month)':
                    mi['offers']['price'] = str(pl['price'] // 100)
ld['hasMenu']['hasMenuSection'] = sig + new + rest
s = s[:m.start(2)] + '\n' + json.dumps(ld, indent=2, ensure_ascii=False) + '\n' + s[m.end(2):]
p.write_text(s, encoding='utf-8')
print('products:', {c['title']: len(c['items']) for c in data['categories']}, 'add-ons:', sum(len(c.get('addons', [])) for c in data['categories']), 'trials:', len(data['trials']))

# --- server-side price list for the payments Worker (generated: never edit by hand)
wc = root / 'payments/worker/src/catalog.js'
if wc.parent.is_dir():
    items = [signature] + [x for c in data['categories'] for x in c['items'] + c.get('addons', []) if x.get('price')]
    assert len(items) <= 60, 'catalogue is larger than the Worker MAX_LINES cap: raise MAX_LINES in build_menu.py'
    lines = ',\n'.join(f"  {json.dumps(x['id'])}: {{ name: {json.dumps(x['name'], ensure_ascii=False)}, pricePaise: {x['price']} }}" for x in items)
    wc.write_text(f"""// GENERATED by tools/build_menu.py from data/menu.json. DO NOT EDIT BY HAND (edit the JSON and re-run the tool).
// AUTHORITATIVE server-side price list: the browser never supplies prices, only product ids and quantities.
// Only products with a CONFIRMED current price are listed. Enquiry-only dishes, trials and monthly plans are not.
// Prices are in paise (1 rupee = 100 paise). The Cash-on-Delivery charge is added once per order elsewhere.
export const CATALOG = {{
{lines}
}};
export const MAX_QTY_PER_LINE = 20;
export const MAX_LINES = 60;
export const CURRENCY = 'INR';
""", encoding='utf-8')
