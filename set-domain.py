#!/usr/bin/env python3
"""Switch the site to a new address everywhere it appears (canonical, Open Graph, JSON-LD, sitemap, robots, privacy page,
menu generator, payment-server allowed origin). Usage: python3 set-domain.py https://your-real-domain.in[/path]
Re-run `python3 tools/build_menu.py` afterwards. The current official URL is below; do NOT point it at anilmakhija.github.io."""
import sys, pathlib
OLD = "https://softwarengineeringanil.github.io/Rasodu-chulha"
if len(sys.argv) != 2 or not sys.argv[1].startswith("https://"):
    sys.exit("Usage: python3 set-domain.py https://your-real-domain.in")
url = sys.argv[1].rstrip("/")
root = pathlib.Path(__file__).parent
changed = []
for name in ("index.html", "privacy.html", "robots.txt", "sitemap.xml", "tools/build_menu.py", "README.md"):
    f = root / name
    if not f.exists(): continue
    text = f.read_text(encoding="utf-8")
    if OLD in text:
        f.write_text(text.replace(OLD, url), encoding="utf-8"); changed.append(name)
w = root / "payments/worker/wrangler.toml"      # CORS allow-list uses the ORIGIN only (no path)
if w.exists():
    o_old, o_new = OLD.split("/", 3)[:3], url.split("/", 3)[:3]
    t = w.read_text(encoding="utf-8"); old_origin, new_origin = "/".join(o_old), "/".join(o_new)
    if old_origin in t: w.write_text(t.replace(old_origin, new_origin), encoding="utf-8"); changed.append("payments/worker/wrangler.toml")
print("Address set to", url, "| updated:", ", ".join(changed) or "nothing (already set?)")
print("Next: python3 tools/build_menu.py, update tests/e2e/seo.spec.js + tests/unit/consistency.test.js expectations, then npm test.")
if not (root / "assets" / "og-image.jpg").exists():
    print("REMINDER: add assets/og-image.jpg (1200x630) or link previews will be blank.")
