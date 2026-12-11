"""Builds full-screen gift effects as "alpha MP4" videos from our own licensed gift art.

An alpha MP4 is a normal H.264 video, twice as wide as the effect: the left half holds
the colour, the right half holds the transparency (white = visible, black = see-through).
The app draws it over the room with a small shader (src/gifts/AlphaVideo*.tsx), so a
big gift can have real glow, light rays and particles without a dark box around it.

Art comes from apps/mobile/assets/gifts/<id>.png (Google Noto Emoji, CC BY 4.0, and
Microsoft Fluent Emoji 3D, MIT; see apps/api/gift-cdn/CREDITS.md). Output goes to
apps/api/gift-cdn/builtin/mp4/<id>.mp4 and is listed in apps/api/gift-cdn/builtin/index.json.

Run: python3 scripts/build-alpha-mp4.py   (needs Pillow and ffmpeg)
"""
import json, math, os, random, subprocess, sys
from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ART = os.path.join(ROOT, 'apps/mobile/assets/gifts')
CDN = os.path.join(ROOT, 'apps/api/gift-cdn/builtin')
OUT = os.path.join(CDN, 'mp4')
W, H, FPS, SECONDS = 480, 854, 30, 4.2
N = int(FPS * SECONDS)

# gift id -> (style, glow colour)
EFFECTS = {
    'rocket': ('launch', (120, 200, 255)),
    'crowning-king': ('royal', (255, 205, 110)),
    'super-sports-car': ('drive', (255, 120, 90)),
    'skyfire-dragon': ('royal', (255, 120, 60)),
}

def ease_out(t): return 1 - (1 - t) ** 3
def ease_in_out(t): return 3 * t * t - 2 * t * t * t
def clamp(x, a=0.0, b=1.0): return max(a, min(b, x))

def rays(size, color, angle, strength):
    """Soft spinning light rays, drawn as a separate RGBA layer."""
    layer = Image.new('RGBA', (size, size), (0, 0, 0, 0)); d = ImageDraw.Draw(layer)
    c = size / 2; count = 16
    for i in range(count):
        a = math.radians(angle + i * 360 / count); w = math.radians(4 if i % 2 else 7)
        pts = [(c, c), (c + math.cos(a - w) * c, c + math.sin(a - w) * c), (c + math.cos(a + w) * c, c + math.sin(a + w) * c)]
        d.polygon(pts, fill=color + (int(110 * strength),))
    fade = Image.radial_gradient('L').resize((size, size)).point(lambda v: 255 - min(255, v))
    layer.putalpha(ImageChops.multiply(layer.getchannel('A'), fade))
    return layer.filter(ImageFilter.GaussianBlur(3))

def glow(size, color, strength):
    g = Image.radial_gradient('L').resize((size, size)).point(lambda v: int(clamp(1 - v / 255) ** 2 * 230 * strength))
    layer = Image.new('RGBA', (size, size), color + (0,)); layer.putalpha(g); return layer

def build(gid, style, color):
    src = Image.open(os.path.join(ART, gid + '.png')).convert('RGBA')
    rng = random.Random(gid)
    sparks = [(rng.uniform(0, 2 * math.pi), rng.uniform(140, 420), rng.uniform(2, 6), rng.uniform(0, .25)) for _ in range(70)]
    stars = [(rng.uniform(0, W), rng.uniform(0, H), rng.uniform(.5, 1.5), rng.uniform(0, 1)) for _ in range(40)]
    os.makedirs(OUT, exist_ok=True)
    out = os.path.join(OUT, gid + '.mp4')
    enc = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W * 2}x{H}', '-r', str(FPS), '-i', '-',
                            '-c:v', 'libx264', '-preset', 'slow', '-crf', '24', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], stdin=subprocess.PIPE)
    for f in range(N):
        t = f / (N - 1)
        frame = Image.new('RGBA', (W, H), (0, 0, 0, 0))
        cx, cy = W / 2, H * .44
        appear = ease_out(clamp(t / .18)); leave = clamp((t - .85) / .15)
        # Background light: rays and a glow behind the gift.
        if style in ('royal', 'launch'):
            r = rays(int(W * 1.6), color, t * 90, appear * (1 - leave))
            frame.alpha_composite(r, (int(cx - r.width / 2), int(cy - r.height / 2)))
        g = glow(int(W * 1.1), color, appear * (1 - leave) * .9)
        frame.alpha_composite(g, (int(cx - g.width / 2), int(cy - g.height / 2)))
        # Twinkling background stars.
        d = ImageDraw.Draw(frame)
        for x, y, s, ph in stars:
            a = (math.sin((t * 6 + ph) * math.pi * 2) * .5 + .5) * appear * (1 - leave)
            r_ = s * 2.2
            d.ellipse((x - r_, y - r_, x + r_, y + r_), fill=(255, 245, 220, int(200 * a)))
        # The gift itself.
        size = 300
        if style == 'launch':
            y = H * 1.1 - (H * .66) * ease_out(clamp(t / .3)) - (H * .9) * (clamp((t - .78) / .22) ** 2)
            x = cx + math.sin(t * 22) * 3 * clamp((t - .3) / .1)
            scale = .7 + .3 * appear; rot = -45 + 45 * appear
            # exhaust trail
            for k in range(14):
                ty = y + 120 + k * 22; a = (1 - k / 14) * clamp(t / .1)
                rr = 16 + k * 3
                d.ellipse((x - rr, ty - rr, x + rr, ty + rr), fill=(255, 190 - k * 8, 90, int(160 * a)))
        elif style == 'drive':
            x = -W * .6 + (W * 1.1) * ease_out(clamp(t / .3)) + (W * 1.2) * (clamp((t - .8) / .2) ** 2)
            y = cy + math.sin(t * 40) * 2; scale = 1.0; rot = 0
            for k in range(10):
                lx = x - 170 - k * 26; a = (1 - k / 10) * clamp((.32 - abs(t - .2)) / .2)
                d.line((lx, y + 60 + (k % 3) * 18, lx - 60, y + 60 + (k % 3) * 18), fill=color + (int(200 * a),), width=5)
        else:  # royal: drop in, bounce, breathe, rise away
            x = cx; y = cy - 300 * (1 - ease_out(clamp(t / .2))) - H * .7 * (clamp((t - .86) / .14) ** 2)
            bounce = math.sin(clamp((t - .18) / .15) * math.pi) * .12 * (1 - clamp((t - .18) / .15))
            scale = (.4 + .6 * appear) + bounce + .03 * math.sin(t * 12); rot = 0
        art = src.resize((int(size * scale), int(size * scale)), Image.LANCZOS).rotate(rot, resample=Image.BICUBIC, expand=True)
        frame.alpha_composite(art, (int(x - art.width / 2), int(y - art.height / 2)))
        # Burst of sparks when the gift lands.
        burst = clamp((t - .16) / .5)
        if 0 < burst < 1:
            for a, dist, s, delay in sparks:
                p = clamp((burst - delay) / (1 - delay))
                if p <= 0: continue
                px = cx + math.cos(a) * dist * ease_out(p); py = cy + math.sin(a) * dist * ease_out(p) + 60 * p * p
                al = int(255 * (1 - p)); r_ = s * (1 - p * .5)
                d.ellipse((px - r_, py - r_, px + r_, py + r_), fill=(255, 240, 200, al))
        fade = 1 - leave
        rgb = Image.new('RGB', (W, H), (0, 0, 0)); rgb.paste(frame.convert('RGB'), mask=frame.getchannel('A'))
        alpha = frame.getchannel('A').point(lambda v: int(v * fade))
        packed = Image.new('RGB', (W * 2, H)); packed.paste(rgb, (0, 0)); packed.paste(Image.merge('RGB', [alpha] * 3), (W, 0))
        enc.stdin.write(packed.tobytes())
    enc.stdin.close(); enc.wait()
    if enc.returncode: raise RuntimeError('ffmpeg failed for ' + gid)
    return f'mp4/{gid}.mp4'

if __name__ == '__main__':
    only = set(sys.argv[1:])
    index_path = os.path.join(CDN, 'index.json')
    index = json.load(open(index_path))
    index.setdefault('mp4', {})
    for gid, (style, color) in EFFECTS.items():
        if only and gid not in only: continue
        index['mp4'][gid] = build(gid, style, color)
        print(gid, os.path.getsize(os.path.join(CDN, index['mp4'][gid])) // 1024, 'KB')
    json.dump(index, open(index_path, 'w'), indent=1, sort_keys=True)
