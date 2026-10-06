#!/usr/bin/env python3
"""Switch the site to a new domain everywhere (canonical, Open Graph, schema, sitemap, robots, privacy page).
Usage: python3 set-domain.py https://your-real-domain.in"""
import sys, pathlib
OLD = "https://softwarengineeringanil.github.io/Rasodu-chulha"
if len(sys.argv) != 2 or not sys.argv[1].startswith("http"):
    sys.exit("Usage: python3 set-domain.py https://your-real-domain.in")
url = sys.argv[1].rstrip("/")
root = pathlib.Path(__file__).parent
changed = []
for name in ("index.html", "privacy.html", "robots.txt", "sitemap.xml"):
    f = root / name
    text = f.read_text(encoding="utf-8")
    if OLD in text:
        f.write_text(text.replace(OLD, url), encoding="utf-8")
        changed.append(name)
print("Domain set to", url, "| updated:", ", ".join(changed) or "nothing (already set?)")
if not (root / "assets" / "og-image.jpg").exists():
    print("REMINDER: add assets/og-image.jpg (1200x630) or link previews will be blank.")
