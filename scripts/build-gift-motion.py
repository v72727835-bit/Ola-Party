"""Builds looping animated WebP versions of the 3D gift renders (gifts that have no Noto Lottie animation).

Every gift keeps its own artwork; this adds movement (float, heartbeat, wing flap,
royal rays, shake-and-glow, squash) plus light sweeps and sparkles. Output goes to
apps/api/gift-cdn/builtin/webp/<id>.webp (the API serves these; the app downloads and caches them).
Also writes apps/api/gift-cdn/builtin/index.json and apps/mobile/giftMotion.ts. Run: python3 scripts/build-gift-motion.py
"""
import json, math, os, sys
from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'apps/mobile/assets/gifts')
OUT = os.path.join(ROOT, 'apps/api/gift-cdn/builtin/webp')
INDEX = os.path.join(ROOT, 'apps/api/gift-cdn/builtin/index.json')
SIZE, ART, FRAMES, MS = 192, 148, 22, 60

def motion_for(gid, category):
    if category == 'Flying' or gid in ('rocket', 'paper-plane-bouquet', 'flying-cupid-arrow', 'phoenix', 'desert-hawk', 'love-pigeon', 'pink-birds'):
        return 'fly'
    if category == 'Privilege' or category in ('Ultra Star', 'Fame') or gid in ('star-crown', 'golden-pinnacle', 'golden-superior', 'the-holy-grail', 'gold-trophy', 'crown'):
        return 'royal'
    if category == 'Surprise Gift':
        return 'rattle'
    if category == 'Filters':
        return 'squash'
    if category == 'Relationship' or gid in ('heart', 'rose', 'kiss', 'red-lips', 'cupid-arrow', 'marry-me', 'love-castle'):
        return 'pulse'
    return 'float'

def star(draw, cx, cy, r, alpha, color=(255, 236, 190)):
    if r < .5 or alpha <= 0: return
    pts = []
    for k in range(8):
        a = k * math.pi / 4
        rr = r if k % 2 == 0 else r * .28
        pts.append((cx + rr * math.cos(a), cy + rr * math.sin(a)))
    draw.polygon(pts, fill=color + (int(alpha),))

def heart(draw, cx, cy, r, alpha):
    if alpha <= 0: return
    col = (255, 120, 160, int(alpha))
    draw.ellipse([cx - r, cy - r * .9, cx, cy + r * .1], fill=col)
    draw.ellipse([cx, cy - r * .9, cx + r, cy + r * .1], fill=col)
    draw.polygon([(cx - r * .98, cy - r * .25), (cx + r * .98, cy - r * .25), (cx, cy + r * 1.05)], fill=col)

def glow_of(art, color, blur):
    a = art.split()[3].filter(ImageFilter.GaussianBlur(blur))
    g = Image.new('RGBA', art.size, color + (0,)); g.putalpha(a)
    return g

def frame(art, mode, i, glow):
    t = i / FRAMES; w = 2 * math.pi * t
    canvas = Image.new('RGBA', (SIZE, SIZE), (255, 228, 190, 0))
    over = Image.new('RGBA', (SIZE, SIZE), (0, 0, 0, 0)); d = ImageDraw.Draw(over)
    scale, dx, dy, rot, sx, sy = 1.0, 0.0, 0.0, 0.0, 1.0, 1.0
    glow_alpha = .35
    if mode == 'float':
        dy = -7 * math.sin(w); scale = 1 + .025 * math.sin(w + 1)
    elif mode == 'pulse':
        beat = max(0, math.sin(w * 2)) ** 6 * (1 if t < .5 else .6)
        scale = 1 + .1 * beat; glow_alpha = .25 + .6 * beat; dy = -3 * math.sin(w)
    elif mode == 'fly':
        dy = -12 * math.sin(w); dx = 6 * math.sin(w * 2) * .5; rot = 7 * math.sin(w + .6)
        sy = 1 + .05 * math.sin(w * 4)
    elif mode == 'royal':
        dy = -5 * math.sin(w); scale = 1 + .03 * math.sin(w)
        glow_alpha = .3
    elif mode == 'rattle':
        phase = t * 2 % 1
        if phase < .35:
            rot = 6 * math.sin(phase / .35 * math.pi * 6) * (1 - phase / .35)
        burst = max(0, 1 - abs(phase - .45) / .2) if phase > .3 else 0
        scale = 1 + .06 * burst; glow_alpha = .25 + .7 * burst; dy = -4 * math.sin(w)
    elif mode == 'squash':
        sx = 1 + .06 * math.sin(w * 2); sy = 1 - .06 * math.sin(w * 2); dy = -6 * abs(math.sin(w))
    # 3D sway: the object turns a little left and right (width squeeze) and tilts, like it is floating in the air.
    turn = math.sin(w)
    sx *= 1 - .12 * (1 - math.cos(w * 2)) / 2; rot += 5 * turn if mode not in ('rattle',) else 0
    a = art
    if sx != 1 or sy != 1 or scale != 1:
        a = art.resize((max(1, round(ART * scale * sx)), max(1, round(ART * scale * sy))), Image.LANCZOS)
    g = glow.resize(a.size, Image.LANCZOS)
    if rot: a = a.rotate(rot, Image.BICUBIC, expand=True); g = g.rotate(rot, Image.BICUBIC, expand=True)
    x = round((SIZE - a.width) / 2 + dx); y = round((SIZE - a.height) / 2 + dy + 4)
    if mode == 'fly':
        for k in range(3):
            tx = x + a.width * .2 - k * 14; ty = y + a.height * .72 + k * 6 + 4 * math.sin(w * 2 + k)
            star(d, tx, ty, 5 - k, 200 - k * 55)
    # Soft glows and rays are drawn live by the app; low-alpha haze does not survive lossy WebP alpha.
    if glow_alpha > .5:
        gl = g.copy(); gl.putalpha(g.split()[3].point(lambda v: 255 if v > 150 * (1.6 - glow_alpha) else 0).filter(ImageFilter.GaussianBlur(1.2)))
        canvas.alpha_composite(gl, (x, y))
    # light sweep: a soft diagonal band that crosses once per loop, clipped to the art
    band = Image.new('L', a.size, 0); bd = ImageDraw.Draw(band)
    pos = (t * 1.6 - .3) * (a.width + a.height)
    bd.polygon([(pos - 26, 0), (pos, 0), (pos - a.height, a.height), (pos - a.height - 26, a.height)], fill=120)
    band = ImageChops.multiply(band.filter(ImageFilter.GaussianBlur(6)), a.split()[3])
    shine = Image.new('RGBA', a.size, (255, 250, 236, 0)); shine.putalpha(band)
    a = a.copy(); a.alpha_composite(shine)
    canvas.alpha_composite(a, (x, y))
    # sparkles around the gift
    for k, (px, py) in enumerate([(.17, .2), (.84, .26), (.13, .74), (.88, .7), (.5, .08)]):
        ph = (t + k * .21) % 1
        r = 7 * math.sin(ph * math.pi) ** 2
        star(d, px * SIZE, py * SIZE, r, 235 * math.sin(ph * math.pi))
    if mode == 'pulse':
        for k in range(3):
            ph = (t + k / 3) % 1
            heart(d, SIZE * (.24 + .26 * k) + 8 * math.sin(ph * 6 + k), SIZE * (.9 - .8 * ph), 7 + 3 * k % 2, 200 * math.sin(ph * math.pi))
    canvas.alpha_composite(over)
    return canvas

def build(gid, category):
    src = os.path.join(SRC, gid + '.png')
    if not os.path.exists(src): return None
    art = Image.open(src).convert('RGBA').resize((ART, ART), Image.LANCZOS)
    mode = motion_for(gid, category)
    tint = {'pulse': (255, 120, 170), 'royal': (255, 210, 120), 'fly': (170, 220, 255), 'rattle': (255, 230, 150)}.get(mode, (255, 236, 200))
    glow = glow_of(art, tint, 10)
    frames = [frame(art, mode, i, glow) for i in range(FRAMES)]
    out = os.path.join(OUT, gid + '.webp')
    frames[0].save(out, save_all=True, append_images=frames[1:], duration=MS, loop=0, quality=60, alpha_quality=45, kmax=22, method=6, minimize_size=True, exact=True, lossless=False, allow_mixed=False)
    return mode

def write_outputs(catalog, noto, modes):
    """The animation files live on the API (gift CDN), not in the APK. index.json tells the API which file each gift uses."""
    files = {'lottie': {g: f'lottie/{e["codepoint"]}.json' for g, e in noto.items()}, 'webp': {g: f'webp/{g}.webp' for g in modes}}
    old = json.load(open(INDEX)) if os.path.exists(INDEX) else {}
    files['mp4'] = old.get('mp4', {})  # full-screen alpha MP4s from scripts/build-alpha-mp4.py
    json.dump(files, open(INDEX, 'w'), indent=1, sort_keys=True)
    lines = ['// Generated by scripts/build-gift-motion.py. Animation files are downloaded from the API (see src/gifts/giftFiles.ts).',
             'export const giftNotoCodepoint: Record<string, string> = ' + json.dumps({g: e['codepoint'] for g, e in noto.items()}) + ';',
             "export type GiftMotionKind = 'float' | 'fly' | 'pulse' | 'rattle' | 'royal' | 'squash';",
             'export const giftMotionKind: Record<string, GiftMotionKind> = ' + json.dumps({**{g: motion_for(g, c) for g, c in ((x['id'], x['category']) for x in catalog)}, **modes}) + ';', '']
    open(os.path.join(ROOT, 'apps/mobile/giftMotion.ts'), 'w').write('\n'.join(lines))

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    catalog = json.loads(sys.stdin.read()) if not sys.stdin.isatty() else []
    fluent = json.load(open(os.path.join(ROOT, 'scripts/gift-sources/fluent-map.json')))
    noto = json.load(open(os.path.join(ROOT, 'scripts/gift-sources/noto-map.json')))
    only = set(sys.argv[1:])
    for f in os.listdir(OUT):
        if f[:-5] not in fluent: os.remove(os.path.join(OUT, f))
    modes = {}
    for g in catalog:
        if g['id'] not in fluent or (only and g['id'] not in only): continue
        m = build(g['id'], g['category'])
        if m: modes[g['id']] = m
    if not only:
        write_outputs(catalog, noto, modes)
    print(json.dumps(modes))
