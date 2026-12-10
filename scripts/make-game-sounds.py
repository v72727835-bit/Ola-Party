"""Synthesizes the game sound effects in apps/mobile/assets/sounds (our own sounds, no samples).

Run: python3 scripts/make-game-sounds.py   (needs numpy)
"""
import os, wave
import numpy as np

SR = 22050
OUT = os.path.join(os.path.dirname(__file__), '..', 'apps', 'mobile', 'assets', 'sounds')
rng = np.random.default_rng(7)

def t(sec): return np.arange(int(SR * sec)) / SR
def env(n, attack=0.002, decay=0.08):
    x = np.arange(n) / SR
    return np.minimum(1, x / attack) * np.exp(-x / decay)
def place(buf, clip, at):
    i = int(at * SR); end = min(len(buf), i + len(clip)); buf[i:end] += clip[:end - i]
def lowpass(x, a):  # one-pole, a in (0,1]: smaller = darker
    y = np.zeros_like(x); acc = 0.0
    for i, v in enumerate(x): acc += a * (v - acc); y[i] = acc
    return y
def bandish(x, lo, hi): return lowpass(x, hi) - lowpass(x, lo)

def wood(freq=620, dur=0.09, bright=0.5):
    """A short knock on wood: two damped partials plus a click."""
    x = t(dur); e = env(len(x), 0.001, dur / 4)
    tone = np.sin(2 * np.pi * freq * x) + 0.45 * np.sin(2 * np.pi * freq * 2.76 * x) * np.exp(-x / (dur / 8))
    click = bandish(rng.standard_normal(len(x)), 0.05, 0.6) * np.exp(-x / 0.004) * bright
    return (tone * e + click) * 0.6

def marimba(freq, dur=0.5):
    x = t(dur); e = env(len(x), 0.002, dur / 4)
    return (np.sin(2 * np.pi * freq * x) + 0.25 * np.sin(2 * np.pi * freq * 4 * x) * np.exp(-x / 0.05)) * e * 0.5

def save(name, buf, gain=0.8):
    buf = buf / (np.max(np.abs(buf)) + 1e-9) * gain
    fade = min(len(buf), int(SR * 0.01)); buf[-fade:] *= np.linspace(1, 0, fade)
    data = (buf * 32767).astype('<i2').tobytes()
    with wave.open(os.path.join(OUT, name), 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(data)

# Dice: a few uneven clacks as the cube tumbles and settles.
b = np.zeros(int(SR * 0.42))
for at, f, g in [(0.0, 1500, 1), (0.07, 1250, .8), (0.13, 1650, .9), (0.21, 1400, .6), (0.27, 1550, .45), (0.32, 1450, .3)]:
    place(b, wood(f, 0.05, 1.2) * g, at)
save('dice.wav', b)

# Pawn step: one soft wooden tok.
save('move.wav', wood(520, 0.11, 0.35), 0.7)

# Capture: a sharp knock and a pawn sliding back to its yard.
b = np.zeros(int(SR * 0.45)); place(b, wood(380, 0.12, 1.0), 0)
x = t(0.3); sweep = np.sin(2 * np.pi * np.cumsum(np.linspace(900, 260, len(x))) / SR) * env(len(x), 0.01, 0.12) * 0.35
place(b, sweep, 0.08); save('capture.wav', b)

# Reaching home: three rising marimba notes.
b = np.zeros(int(SR * 0.7))
for i, f in enumerate([523.25, 659.25, 783.99]): place(b, marimba(f, 0.4), i * 0.09)
save('home.wav', b)

# Win: a short marimba run that lands on a held chord.
b = np.zeros(int(SR * 1.4))
for i, f in enumerate([523.25, 587.33, 659.25, 783.99, 1046.5]): place(b, marimba(f, 0.45), i * 0.08)
for f in [523.25, 659.25, 783.99, 1046.5]: place(b, marimba(f, 1.0) * 0.6, 0.42)
save('win.wav', b)

# Lose: two falling soft notes.
b = np.zeros(int(SR * 0.8))
for i, f in enumerate([392.0, 311.13]): place(b, marimba(f, 0.55), i * 0.18)
save('lose.wav', b, 0.6)

# Your turn: a gentle two-note chime.
b = np.zeros(int(SR * 0.6))
for i, f in enumerate([659.25, 880.0]): place(b, marimba(f, 0.45) * (1 - i * .1), i * 0.11)
save('turn.wav', b, 0.55)

# Game opens: board set on the table, then pieces dropping into place.
b = np.zeros(int(SR * 0.9)); place(b, wood(180, 0.25, 0.6), 0)
for i in range(6): place(b, wood(700 + rng.integers(-150, 250), 0.06, 0.8) * (0.6 - i * 0.06), 0.18 + i * 0.07 + rng.random() * 0.02)
save('open.wav', b)

# Card: a quick paper swish (UNO and other card games).
x = t(0.16); n = bandish(rng.standard_normal(len(x)), 0.08, 0.5) * np.sin(np.pi * x / 0.16) ** 2
save('card.wav', n, 0.6)
print('wrote', sorted(os.listdir(OUT)))

# Hop: a light tick for each square a token steps over.
save('hop.wav', wood(760, 0.06, 0.5), 0.55)

# Back to the yard: a captured token runs back home, quick falling ticks ending in a soft thud.
b = np.zeros(int(SR * 0.75))
for i in range(9): place(b, wood(980 - i * 60, 0.045, 0.7) * (0.9 - i * 0.05), i * 0.055)
place(b, wood(240, 0.16, 0.5), 0.52)
save('back.wav', b, 0.7)
