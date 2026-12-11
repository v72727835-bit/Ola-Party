"""Downloads the licensed gift artwork used by the app.

- Google Noto Animated Emoji (CC BY 4.0): Lottie animations -> apps/api/gift-cdn/builtin/lottie/<codepoint>.json (served to the app, not bundled),
  and a still PNG per gift -> apps/mobile/assets/gifts/<id>.png
- Microsoft Fluent Emoji 3D (MIT): still 3D renders -> apps/mobile/assets/gifts/<id>.png
  (scripts/build-gift-motion.py then animates these into apps/api/gift-cdn/builtin/webp/<id>.webp)

Maps live in scripts/gift-sources/. Credits: apps/mobile/assets/gifts/CREDITS.md. Run: python3 scripts/fetch-gift-art.py
"""
import io, json, os, subprocess, urllib.parse
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GIFTS = os.path.join(ROOT, 'apps/mobile/assets/gifts'); LOTTIE = os.path.join(ROOT, 'apps/api/gift-cdn/builtin/lottie')
SRC = os.path.join(ROOT, 'scripts/gift-sources')

def get(url):
    r = subprocess.run(['curl', '-sf', '-m', '40', url], capture_output=True)
    if r.returncode: raise RuntimeError('download failed: ' + url)
    return r.stdout

def save_png(data, gid):
    im = Image.open(io.BytesIO(data)).convert('RGBA'); im.thumbnail((384, 384), Image.LANCZOS)
    canvas = Image.new('RGBA', (384, 384), (0, 0, 0, 0)); canvas.alpha_composite(im, ((384 - im.width) // 2, (384 - im.height) // 2))
    canvas.save(os.path.join(GIFTS, gid + '.png'), optimize=True)

if __name__ == '__main__':
    os.makedirs(LOTTIE, exist_ok=True)
    noto = json.load(open(os.path.join(SRC, 'noto-map.json'))); fluent = json.load(open(os.path.join(SRC, 'fluent-map.json')))
    cache = {}
    for gid, e in noto.items():
        cp = e['codepoint']; base = f'https://fonts.gstatic.com/s/e/notoemoji/latest/{cp}/'
        path = os.path.join(LOTTIE, cp + '.json')
        if not os.path.exists(path): open(path, 'wb').write(get(base + 'lottie.json'))
        if cp not in cache: cache[cp] = get(base + '512.png')
        save_png(cache[cp], gid)
    for gid, name in fluent.items():
        f = name.lower().replace(' ', '_') + '_3d.png'
        key = 'fluent:' + name
        if key not in cache: cache[key] = get('https://raw.githubusercontent.com/microsoft/fluentui-emoji/main/assets/' + urllib.parse.quote(name) + '/3D/' + f)
        save_png(cache[key], gid)
    print(len(noto), 'Noto gifts,', len(fluent), 'Fluent 3D gifts')
