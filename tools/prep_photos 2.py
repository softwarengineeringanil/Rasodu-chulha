#!/usr/bin/env python3
"""Turn raw food photos into the website's consistent menu images.

  1. Put one photo per dish in  photos-inbox/<product-id>.jpg  (or .jpeg/.png/.webp). Ids are in data/menu.json
     (e.g. classic-masala-maggi.jpg). Portrait (3:4 or 4:5), at least 700x875 px, shot to docs/PHOTOGRAPHY.md.
  2. python3 tools/prep_photos.py --kind authentic        # photos of Rasodu Chulha's real dishes
     python3 tools/prep_photos.py --kind illustrative     # AI-generated / stock images (shown with an "Illustrative image" label)
  3. python3 tools/build_menu.py                          # puts the new photos into index.html

What it does for EVERY image, so the collection stays uniform: fix phone rotation, centre-crop to 4:5 (or --focus X,Y to
move the crop), resize to 768x960 plus a 480x600 version for small screens, light sharpening, WebP. It does NOT recolour the
food. It warns about photos whose brightness or warmth differs a lot from the rest, so you can reshoot or re-edit them.
Requires Pillow (pip install pillow)."""
import argparse, json, statistics, sys
from pathlib import Path
from PIL import Image, ImageFilter, ImageOps

ROOT = Path(__file__).resolve().parent.parent
ASPECT = 4 / 5                                  # portrait frame: matches the supplied 3:4 portrait photos with minimal cropping
SIZES = {'': (768, 960), '-480': (480, 600)}
EXTS = ('.jpg', '.jpeg', '.png', '.webp')

def catalogue_ids(data):
    ids = [data['signature']['id']] if data.get('signature') else []
    for c in data['categories']:
        ids += [i['id'] for i in c['items']] + [a['id'] for a in c.get('addons', [])]
    return ids

def find_source(inbox, pid):
    for e in EXTS:
        p = inbox / (pid + e)
        if p.is_file(): return p
    return None

def crop_frame(im, focus):
    w, h = im.size
    target = ASPECT
    if w / h > target:                         # too wide: crop the sides
        nw = round(h * target); x = round((w - nw) * focus[0]); return im.crop((x, 0, x + nw, h))
    nh = round(w / target); y = round((h - nh) * focus[1]); return im.crop((0, y, w, y + nh))

def stats(im):
    raw = im.resize((64, 80)).convert('RGB').tobytes(); n = len(raw) // 3
    r = sum(raw[0::3]) / n; g = sum(raw[1::3]) / n; b = sum(raw[2::3]) / n
    return {'lum': 0.2126 * r + 0.7152 * g + 0.0722 * b, 'warmth': r / max(b, 1)}

def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--inbox', default=str(ROOT / 'photos-inbox'))
    ap.add_argument('--out', default=str(ROOT / 'assets/images/menu'))
    ap.add_argument('--root', default=str(ROOT), help='site root holding data/menu.json')
    ap.add_argument('--kind', choices=['authentic', 'illustrative'], required=True, help='what the photos are: be honest, the site labels illustrative images')
    ap.add_argument('--focus', default='0.5,0.55', help='crop centre as X,Y between 0 and 1 (default: centred, slightly low because the dish sits in the lower part of the frame)')
    ap.add_argument('--quality', type=int, default=80)
    ap.add_argument('--allow-small', action='store_true', help='accept sources below 700x875 px (not recommended)')
    ap.add_argument('--dry-run', action='store_true')
    a = ap.parse_args()
    root, inbox, out = Path(a.root), Path(a.inbox), Path(a.out)
    focus = tuple(float(v) for v in a.focus.split(','))
    menu_path = root / 'data/menu.json'
    data = json.loads(menu_path.read_text(encoding='utf-8'))
    ids = catalogue_ids(data)

    unknown = sorted(p.stem for p in inbox.glob('*') if p.suffix.lower() in EXTS and p.stem not in ids) if inbox.is_dir() else []
    if unknown: print('IGNORED (not a product id):', ', '.join(unknown))
    done, problems, st = [], [], {}
    if not a.dry_run: out.mkdir(parents=True, exist_ok=True)
    for pid in ids:
        src = find_source(inbox, pid)
        if not src: continue
        im = ImageOps.exif_transpose(Image.open(src)).convert('RGB')
        w, h = im.size
        if (w < 700 or h < 875) and not a.allow_small: problems.append(f'{pid}: only {w}x{h}px, need at least 700x875'); continue
        c = crop_frame(im, focus); st[pid] = stats(c); sizes = []
        for suffix, size in SIZES.items():
            r = c.resize(size, Image.LANCZOS).filter(ImageFilter.UnsharpMask(radius=0.8, percent=40, threshold=3))
            dest = out / f'{pid}{suffix}.webp'
            if not a.dry_run: r.save(dest, 'WEBP', quality=a.quality, method=6)
            sizes.append(f'{dest.name} {dest.stat().st_size / 1024:.1f}KB' if dest.exists() else dest.name)
        done.append(pid); print('OK', pid, '|', ', '.join(sizes))
    if len(st) >= 4:                           # flag outliers against the collection median
        ml = statistics.median(v['lum'] for v in st.values()); mw = statistics.median(v['warmth'] for v in st.values())
        for pid, v in st.items():
            if abs(v['lum'] - ml) > 45: problems.append(f'{pid}: brightness {v["lum"]:.0f} is far from the collection median {ml:.0f} (reshoot / re-edit for consistency)')
            if abs(v['warmth'] - mw) > 0.45: problems.append(f'{pid}: colour warmth differs from the collection (check white balance)')
    if done and not a.dry_run:
        alld = [data['signature']] if data.get('signature') else []
        for c in data['categories']: alld += c['items'] + c.get('addons', [])
        for it in alld:
            if it['id'] in done and it['id'] != 'royal-thali': it['photo'] = a.kind
        menu_path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    alle = ([data['signature']] if data.get('signature') else []) + [x for c in data['categories'] for x in c['items'] + c.get('addons', [])]
    have = [x['id'] for x in alle if (root / x['image']).is_file()]
    print(f'\n{len(done)} processed. Photos present for {len(have)} of {len(alle)} entries; still missing: {len(alle) - len(have)}')
    for p in problems: print('PROBLEM', p)
    if done and not a.dry_run: print('Next: python3 tools/build_menu.py')
    return 1 if problems else 0

if __name__ == '__main__':
    sys.exit(main())
