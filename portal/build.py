#!/usr/bin/env python3
"""Build the standalone portal as a Cloudflare Pages project rooted at portal/."""
from pathlib import Path
import shutil

PORTAL = Path(__file__).resolve().parent
REPOSITORY = PORTAL.parent
OUTPUT = PORTAL / 'dist'
FILES = {
    PORTAL / 'index.html': OUTPUT / 'index.html',
    PORTAL / 'styles.css': OUTPUT / 'styles.css',
    PORTAL / '_headers': OUTPUT / '_headers',
    REPOSITORY / 'icons' / 'logo.svg': OUTPUT / 'logo.svg',
    REPOSITORY / 'icons' / 'favicon.svg': OUTPUT / 'favicon.svg',
}

if OUTPUT.exists():
    shutil.rmtree(OUTPUT)
OUTPUT.mkdir(parents=True)
for source, destination in FILES.items():
    shutil.copy2(source, destination)
print(f'Portal siap di {OUTPUT.relative_to(REPOSITORY)}/')
