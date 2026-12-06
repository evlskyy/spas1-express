#!/usr/bin/env python3
"""Build spas1 exPress.
  python3 tools/build.py            -> dist/        (situs siap deploy: Cloudflare Pages / GitHub Pages)
  python3 tools/build.py --single   -> dist-single/index.html  (SATU file HTML portabel, aset ter-inline)
"""
import os, re, sys, shutil, base64

SITE = ['index.html', 'maintenance.html', 'styles.css', 'manifest.webmanifest', 'sw.js',
        'js', 'data', 'icons', 'assets', '_headers', '_redirects']
MIME = {'.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png',
        '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json'}

def datauri(path):
    ext = os.path.splitext(path)[1]
    with open(path, 'rb') as f:
        return 'data:' + MIME.get(ext, 'application/octet-stream') + ';base64,' + base64.b64encode(f.read()).decode()

def copy_site(dest='dist'):
    if os.path.exists(dest):
        shutil.rmtree(dest)
    os.makedirs(dest)
    for p in SITE:
        d = os.path.join(dest, p)
        if os.path.isfile(p):
            shutil.copy2(p, d)
        else:
            shutil.copytree(p, d, dirs_exist_ok=True)
    # file verifikasi domain Apple (bila ada) wajib ter-host di root situs
    if os.path.isfile('apple-developer-domain-association.txt'):
        shutil.copy2('apple-developer-domain-association.txt',
                     os.path.join(dest, 'apple-developer-domain-association.txt'))
    total = sum(os.path.getsize(os.path.join(r, f)) for r, _, fs in os.walk(dest) for f in fs)
    print(f'dist/ siap: {total/1024:.0f} KB')

def single(dest='dist-single'):
    html = open('index.html', encoding='utf-8').read()
    css = open('styles.css', encoding='utf-8').read()
    html = re.sub(r'<link rel="stylesheet" href="styles\.css(?:\?[^"]*)?">',
                  '<style>\n' + css + '\n</style>', html)
    hero = datauri('assets/hero.jpg')
    hacker = datauri('assets/hacker-vector.jpg')

    def inline(m):
        src = m.group(1).split('?', 1)[0]
        code = open(src, encoding='utf-8').read()
        code = code.replace('assets/hero.jpg', hero)
        code = code.replace('assets/hacker-vector.jpg', hacker)
        return '<script>\n' + code + '\n</script>'

    html = re.sub(r'<script defer src="([^"]+)"></script>', inline, html)
    for href in ['icons/favicon.svg', 'icons/favicon-32.png', 'icons/apple-touch-icon.png']:
        html = re.sub(r'href="' + re.escape(href) + r'(?:\?[^"]*)?"',
                      'href="' + datauri(href) + '"', html)
    html = re.sub(r'<link rel="manifest" href="manifest\.webmanifest(?:\?[^"]*)?">',
                  '<!-- mode single-file: manifest & service worker tidak disertakan -->', html)
    os.makedirs(dest, exist_ok=True)
    out = os.path.join(dest, 'index.html')
    open(out, 'w', encoding='utf-8').write(html)
    print(f'{out} siap: {os.path.getsize(out)/1024:.0f} KB (satu file, buka langsung di browser)')

if __name__ == '__main__':
    if '--single' in sys.argv:
        single()
    else:
        copy_site()
