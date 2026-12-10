#!/usr/bin/env python
"""
Paints the black hole.

    python tools/black-hole-art.py             writes images/space/hole-disc.png, hole-rim.png, hole-halo.png
    python tools/black-hole-art.py --preview   and renders promo/space/black-hole-*.png: a software mock-up
                                               of how src/client/blackHole.ts puts them together

The scene has no shaders, so the hole is three pictures on five flat planes around a black ball:

    hole-disc.png   the accretion disc seen from straight above: streaks wound into a spiral, white hot
                    at the inner edge, cooling through gold and pink to violet, fading to nothing
    hole-rim.png    the hottest inner band on its own, so it can turn faster than the rest
    hole-halo.png   what gravity does to the light: the thin photon ring hugging the shadow and the far
                    side of the disc bent up over the top and under the bottom. Always faces the viewer.

The numbers below are the same ones in src/client/blackHoleShape.ts (tests/black-hole.cjs compares them).
Needs numpy and Pillow.
"""
import math
import os
import sys

import numpy as np
from PIL import Image, ImageFilter

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

HORIZON = 3.5   # radius of the black ball, metres at size 1
DISC = 10.5     # outer radius of the disc
RIM = 6.6       # where the fast inner band has faded out (it is painted at the disc's scale, on a plane the same size)
HALO = 9.45     # half the width of the halo picture
ART = 0.35      # the disc pictures keep inside this radius of their texture (0.5 = the edge), so the
                # square the planes cut out of them can turn through any angle without leaving the picture
TILT = 18       # degrees between the disc and the line of sight
FAR = 0.12      # how far back the far half leans, per metre out (the star wall is close behind)
INNER = 4.2     # where the disc starts: a dark gap between it and the photon ring

STOPS = [
    (0.00, (0.16, 0.04, 0.42)),
    (0.22, (0.42, 0.12, 0.86)),
    (0.45, (0.92, 0.28, 0.82)),
    (0.65, (1.00, 0.52, 0.42)),
    (0.82, (1.00, 0.80, 0.52)),
    (1.00, (1.00, 0.96, 0.88)),
]


def ramp(t):
    """Heat to colour: violet, pink, gold, white."""
    t = np.clip(t, 0, 1)
    xs = [s[0] for s in STOPS]
    return np.stack([np.interp(t, xs, [s[1][i] for s in STOPS]) for i in range(3)], axis=-1)


def smooth(lo, hi, x):
    t = np.clip((x - lo) / (hi - lo), 0, 1)
    return t * t * (3 - 2 * t)


def noise(rng, turn, r, across, along):
    """Value noise that joins up round the circle: `turn` is 0..1 round it, `r` 0..1 outward."""
    grid = rng.random((along + 2, across))
    x = (turn % 1.0) * across
    y = np.clip(r, 0, 1) * along
    x0 = np.floor(x).astype(int) % across
    x1 = (x0 + 1) % across
    y0 = np.floor(y).astype(int)
    y1 = y0 + 1
    fx = x - np.floor(x)
    fy = y - y0
    fx = fx * fx * (3 - 2 * fx)
    fy = fy * fy * (3 - 2 * fy)
    return (grid[y0, x0] * (1 - fx) + grid[y0, x1] * fx) * (1 - fy) + (grid[y1, x0] * (1 - fx) + grid[y1, x1] * fx) * fy


def polar(size, edge):
    """Radius (reaching `edge` at the side of the picture) and angle of every pixel."""
    c = (np.arange(size) + 0.5) / size - 0.5
    x, y = np.meshgrid(c, -c)
    return np.hypot(x, y) / 0.5 * edge, np.arctan2(y, x)


def save(name, rgb, alpha):
    out = (np.concatenate([np.clip(rgb, 0, 1), np.clip(alpha, 0, 1)[..., None]], axis=-1) * 255 + 0.5).astype(np.uint8)
    path = os.path.join(REPO, 'images', 'space', name)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    Image.fromarray(out, 'RGBA').save(path, optimize=True)
    print(f'wrote images/space/{name}: {out.shape[1]}x{out.shape[0]}, {os.path.getsize(path) // 1024} KB')
    return out / 255.0


def paint_disc(size=1024):
    rng = np.random.default_rng(1947)
    r, a = polar(size, 0.5 / ART * DISC)             # metres from the centre
    out = r / DISC                                    # 0..1 across the disc
    inner = INNER / DISC
    wound = (a + 3.4 * np.log(np.maximum(out, 0.1) / inner)) / math.tau   # trailing spiral
    lanes = 0.50 * noise(rng, wound, out, 5, 30) + 0.30 * noise(rng, wound, out, 13, 80) + 0.20 * noise(rng, wound, out, 31, 150)
    lanes = smooth(0.34, 0.70, lanes)
    arms = noise(rng, (a + 1.6 * np.log(np.maximum(out, 0.1) / inner)) / math.tau, out, 3, 4)   # a few big arms
    clumps = noise(rng, (a + 2.2 * np.log(np.maximum(out, 0.1) / inner)) / math.tau, out, 7, 9)
    rise = smooth(inner - 0.015, inner + 0.03, out)
    fall = (inner / np.maximum(out, inner)) ** 1.25
    fade = 1 - smooth(0.50 + 0.30 * arms, 0.80 + 0.20 * arms, out)   # a ragged outer edge, not a ring's
    heat = rise * fall * fade * (0.10 + 1.25 * lanes) * (0.55 + 0.9 * clumps)
    heat += 0.9 * np.exp(-(((out - inner - 0.012) / 0.016) ** 2))      # the bright inner lip
    alpha = np.clip(heat * 1.9, 0, 1) ** 0.9 * (1 - smooth(0.9, 1.0, out))
    return save('hole-disc.png', ramp(np.clip(heat, 0, 1) ** 0.62), alpha)


def paint_rim(size=1024):
    rng = np.random.default_rng(51)
    r, a = polar(size, 0.5 / ART * DISC)
    out = r / RIM
    inner = INNER / RIM
    wound = (a + 0.8 * np.log(np.maximum(out, 0.1) / inner)) / math.tau
    lanes = 0.6 * noise(rng, wound, out, 9, 70) + 0.4 * noise(rng, wound, out, 37, 140)
    lanes = smooth(0.35, 0.8, lanes)
    band = smooth(inner - 0.02, inner + 0.03, out) * (1 - smooth(inner + 0.05, 0.97, out))
    heat = band * (0.10 + 1.1 * lanes)
    alpha = np.clip(heat * 1.5, 0, 1) * 0.9
    return save('hole-rim.png', ramp(0.55 + 0.45 * np.clip(heat, 0, 1)), alpha)


def paint_halo(size=1024):
    rng = np.random.default_rng(7)
    r, a = polar(size, HALO)
    q = r / HORIZON                                   # 1 = the edge of the shadow
    up = np.sin(a)
    # the far side of the disc, bent into an arch: thick over the top, thinner underneath
    arch = 0.42 + 0.58 * np.maximum(up, 0) ** 0.7 + 0.30 * np.maximum(-up, 0) ** 0.9
    beam = 1 + 0.22 * np.cos(a - math.pi)             # the side turning towards the viewer is brighter
    rings = 0.55 + 0.45 * smooth(0.25, 0.8, 0.6 * noise(rng, a / math.tau, q / 2.7, 3, 60) + 0.4 * noise(rng, a / math.tau, q / 2.7, 11, 130))
    width = 0.12 + 0.66 * np.maximum(up, 0) ** 0.8 + 0.24 * np.maximum(-up, 0) ** 0.9   # how far out the arch reaches
    across = np.clip((q - 1.06) / width, 0, 1)
    lens = (1 - across) ** 1.4 * (1 - smooth(0.7, 1.0, across)) * (0.55 + 0.45 * arch) * rings * beam * smooth(1.0, 1.07, q)
    ring = np.exp(-(((q - 1.05) / 0.03) ** 2)) * (0.85 + 0.15 * beam)
    haze = 0.30 * np.exp(-np.maximum(q - 1, 0) / 0.62) * smooth(0.97, 1.05, q)
    edge = 1 - smooth(2.1, 2.68, q)
    heat = np.clip(ring + 0.85 * lens, 0, 1)
    alpha = np.clip(ring + 0.9 * lens + haze, 0, 1) * edge
    glow = ramp(heat ** 0.7)
    violet = np.array([0.45, 0.16, 0.95])
    mix = np.clip(heat * 2.2, 0, 1)[..., None]
    return save('hole-halo.png', glow * mix + violet * (1 - mix), alpha)


# ---- the mock-up ---------------------------------------------------------------------------------

def sample(tex, u, v):
    """Bilinear, clear outside the picture. `v` runs up, as it does on a plane in the scene."""
    h, w = tex.shape[:2]
    x = u * w - 0.5
    y = (1 - v) * h - 0.5
    inside = (u >= 0) & (u <= 1) & (v >= 0) & (v <= 1)
    x0 = np.clip(np.floor(x).astype(int), 0, w - 2)
    y0 = np.clip(np.floor(y).astype(int), 0, h - 2)
    fx = np.clip(x - x0, 0, 1)[..., None]
    fy = np.clip(y - y0, 0, 1)[..., None]
    out = (tex[y0, x0] * (1 - fx) + tex[y0, x0 + 1] * fx) * (1 - fy) + (tex[y0 + 1, x0] * (1 - fx) + tex[y0 + 1, x0 + 1] * fx) * fy
    return out * inside[..., None]


def render(disc, rim, halo, name, distance, spin=0.0, size=1.0, width=1280, height=720, fov=60, glow=(1.5, 1.3, 1.4), look=(0.0, 0.0)):
    """
    The picture a camera `distance` metres away gets. The planes are the ones blackHole.ts builds: the
    ball, the halo square through its middle, and each disc as two halves hinged on the line across the
    middle: the near half real (tilted TILT off the line of sight, coming at the camera), the far half
    leaning back only a little.
    """
    rng = np.random.default_rng(3)
    tan = math.tan(math.radians(fov) / 2)
    px = ((np.arange(width) + 0.5) / width * 2 - 1) * tan * width / height + look[0]
    py = (1 - (np.arange(height) + 0.5) / height * 2) * tan + look[1]
    dx, dy = np.meshgrid(px, py)
    d = distance / size                               # work at size 1, camera proportionally nearer
    sy, cz = math.sin(math.radians(TILT)), math.cos(math.radians(TILT))

    # space: a few thousand stars on near-black
    img = np.zeros((height, width, 3)) + np.array([0.012, 0.012, 0.03])
    n = 2600
    sx_, sy_ = rng.integers(0, width, n), rng.integers(0, height, n)
    img[sy_, sx_] += (rng.random(n) ** 3)[:, None] * np.array([0.9, 0.9, 1.0])
    img = np.asarray(Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.6))) / 255.0 * 1.6

    # the ball
    b = -2 * d
    c = d * d - HORIZON * HORIZON
    a2 = dx * dx + dy * dy + 1
    disc_ = b * b - 4 * a2 * c
    hit = disc_ > 0
    ts = np.where(hit, (-b - np.sqrt(np.maximum(disc_, 0))) / (2 * a2), np.inf)
    img[hit] = 0

    def lay(rgba, t, strength):
        nonlocal img
        seen = (t > 0) & (t < ts)
        al = (rgba[..., 3] * seen)[..., None]
        img = img * (1 - al) + rgba[..., :3] * strength * al

    def half(tex, radius, turn, near, strength):
        sgn = -1 if near else 1
        # solve  d + t*(-1) = z,  t*dy = y  on the plane  y = sgn*b*sy,  z = (cz if near else -FAR)*b
        zb = cz if near else -FAR
        t = d / (1 + dy * zb / (sgn * sy))
        bb = t * dy / (sgn * sy)
        aa = t * dx
        ok = (bb >= 0) & (bb <= radius) & (np.abs(aa) <= radius)
        da, db = aa / radius, (bb if near else -bb) / radius
        co, si = math.cos(turn), math.sin(turn)
        u = 0.5 + ART * (da * co - db * si)
        v = 0.5 + ART * (da * si + db * co)
        lay(sample(tex, u, v) * ok[..., None], t, strength)

    turn_disc, turn_rim = spin, spin * 3.0 + 1.0
    half(disc, DISC, turn_disc, False, glow[0])
    half(rim, DISC, turn_rim, False, glow[1])
    lay(sample(halo, 0.5 + dx * d / (2 * HALO), 0.5 + dy * d / (2 * HALO)), np.full_like(dx, d), glow[2])
    half(disc, DISC, turn_disc, True, glow[0])
    half(rim, DISC, turn_rim, True, glow[1])

    # what the client's bloom does to anything brighter than white
    bright = Image.fromarray((np.clip(img - 0.75, 0, 1) * 255).astype(np.uint8))
    for radius, gain in ((6, 0.5), (24, 0.45)):
        img = img + np.asarray(bright.filter(ImageFilter.GaussianBlur(radius * width / 1280))) / 255.0 * gain
    path = os.path.join(REPO, 'promo', 'space', name)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    Image.fromarray((np.clip(img, 0, 1) * 255 + 0.5).astype(np.uint8)).save(path)
    print(f'wrote promo/space/{name}')


def main():
    disc, rim, halo = paint_disc(), paint_rim(), paint_halo()
    if '--preview' in sys.argv:
        render(disc, rim, halo, 'black-hole-feeding.png', 22)              # the feeding shot
        render(disc, rim, halo, 'black-hole-close.png', 15, 0.8)          # close enough to judge the paint
        render(disc, rim, halo, 'black-hole-feeding-later.png', 22, 1.3)   # the same, a few seconds on
        render(disc, rim, halo, 'black-hole-deck.png', 62, 0.5)            # from the deck, through the glass
        render(disc, rim, halo, 'black-hole-grown.png', 24, 2.1, 1.8)      # the feeding shot once the crew has fed it 300 cows


if __name__ == '__main__':
    main()
