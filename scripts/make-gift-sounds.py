"""Synthesizes the gift sound effects in apps/mobile/assets/sounds (our own sounds, no samples).

Run: python3 scripts/make-gift-sounds.py   (needs numpy)
"""
import os, wave
import numpy as np

SR = 22050
OUT = os.path.join(os.path.dirname(__file__), '..', 'apps', 'mobile', 'assets', 'sounds')
rng = np.random.default_rng(11)
def t(sec): return np.arange(int(SR * sec)) / SR
def bell(freq, dur=0.6, level=0.4):
    x = t(dur); e = np.minimum(1, x / 0.003) * np.exp(-x / (dur / 4))
    return level * e * (np.sin(2 * np.pi * freq * x) + 0.35 * np.sin(2 * np.pi * freq * 2.01 * x) * np.exp(-x / 0.08) + 0.15 * np.sin(2 * np.pi * freq * 3.98 * x) * np.exp(-x / 0.05))
def place(buf, clip, at):
    i = int(at * SR); end = min(len(buf), i + len(clip)); buf[i:end] += clip[:end - i]
def shimmer(dur, level=0.05):
    x = t(dur); n = rng.standard_normal(len(x))
    hp = n - np.convolve(n, np.ones(6) / 6, mode='same')
    return level * hp * np.sin(np.pi * np.minimum(1, x / dur)) ** 2
def save(name, buf):
    buf = buf / max(1e-6, np.max(np.abs(buf))) * 0.85
    fade = min(len(buf), int(0.02 * SR)); buf[-fade:] *= np.linspace(1, 0, fade)
    with wave.open(os.path.join(OUT, name + '.wav'), 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((buf * 32767).astype(np.int16).tobytes())

# Small gift: a bright three-note sparkle.
b = np.zeros(int(SR * 0.9))
for i, f in enumerate([1318.5, 1661.2, 1975.5]): place(b, bell(f, 0.55, 0.35), i * 0.07)
place(b, shimmer(0.6, 0.04), 0.05); save('gift', b)

# Flight: a soft rising whoosh that lands on a ping.
x = t(0.7); n = rng.standard_normal(len(x))
sweep = np.cumsum(n) ; sweep = sweep - np.convolve(sweep, np.ones(40) / 40, mode='same')
w = sweep * np.sin(np.pi * x / 0.7) ** 2 * 0.02
b = np.zeros(int(SR * 1.1)); place(b, w, 0); place(b, bell(2093, 0.5, 0.3), 0.62); save('gift-fly', b)

# Big gift: a short fanfare chord with rising arpeggio and shimmer.
b = np.zeros(int(SR * 2.4))
for i, f in enumerate([523.3, 659.3, 784.0, 1046.5, 1318.5, 1568.0]): place(b, bell(f, 0.9, 0.32), i * 0.085)
for f in [523.3, 659.3, 784.0, 1046.5]: place(b, bell(f, 1.6, 0.22), 0.6)
place(b, shimmer(1.8, 0.05), 0.4); save('gift-grand', b)
