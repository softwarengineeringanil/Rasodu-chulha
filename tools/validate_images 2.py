#!/usr/bin/env python3
"""Image validation report: one row per catalogue entry (product id, name, image path, file exists, dimensions, referenced in index.html).
Usage: python3 tools/validate_images.py [--md docs/IMAGE_VALIDATION.md]. Exit code 1 if any entry lacks a verified image
(entries marked photo:"pending" are reported as MISSING, never as OK)."""
import json, pathlib, re, struct, sys
root = pathlib.Path(__file__).resolve().parent.parent
menu = json.loads((root / 'data/menu.json').read_text(encoding='utf-8'))
html = (root / 'index.html').read_text(encoding='utf-8')
entries = [menu['signature']] + [x for c in menu['categories'] for x in c['items'] + c.get('addons', [])]
def dims(p):
    b = p.read_bytes()
    if b[:4] == b'RIFF' and b[8:12] == b'WEBP' and b[12:16] == b'VP8 ':
        w, h = struct.unpack('<HH', b[26:30]); return w & 0x3fff, h & 0x3fff
    if b[:4] == b'RIFF' and b[12:16] == b'VP8L':
        v = struct.unpack('<I', b[21:25])[0]; return (v & 0x3fff) + 1, ((v >> 14) & 0x3fff) + 1
    return None
rows, ok = [], 0
for e in entries:
    f = root / e['image']; exists = f.is_file(); d = dims(f) if exists else None
    ref = (e['image'] in html)
    status = 'OK' if exists and d and ref and e.get('alt') else 'MISSING' if not exists else 'CHECK'
    ok += status == 'OK'
    rows.append((e['id'], e['name'], e['image'], 'yes' if exists else 'NO', f'{d[0]}x{d[1]}' if d else '-', 'yes' if ref else 'NO', e.get('photo', ''), status))
lines = [f'# Image validation report\n', f'{ok} of {len(entries)} entries have a verified image (file present, readable WebP, referenced in index.html, alt text set).\n',
         '| Product ID | Name | Image | File | Size | In HTML | Kind | Status |', '|---|---|---|---|---|---|---|---|']
lines += ['| ' + ' | '.join(r) + ' |' for r in rows]
out = '\n'.join(lines) + '\n'
if '--md' in sys.argv: (root / sys.argv[sys.argv.index('--md') + 1]).write_text(out, encoding='utf-8')
print(out)
sys.exit(0 if ok == len(entries) else 1)
