#!/usr/bin/env python
"""
Paints the pasture: the ground the cow game is played over, and the hills round it.

    python tools/pasture-art.py             writes images/pasture/field.jpg, land.jpg, horizon.png,
                                            shadow.png and pool.png
    python tools/pasture-art.py --preview   and promo/pasture/map.jpg: the land and the field laid
                                            together, with every landmark's footprint drawn on it

    field.jpg     the 44 m field inside the fence, 2 cm a pixel: grazed grass, the paths the herd has
                  worn between the gate and the trough, bare earth where it stands about, the rings
                  the beam has pressed into the grass on other nights
    land.jpg      the 144 m of farmland round it, 7 cm a pixel: the road and its verges, the plough
                  beyond it, the wheat with the formation in it, the hay meadow, the lane, the yard,
                  each lamp's pool of light and the shadow under everything that stands on it,
                  going dark towards the hills
    horizon.png   the hills, as a strip that goes twice round the horizon: the plain running out to
                  the mist, three ridges past it, and the dark trees that hide where the picture
                  meets the ground. Clear above the ridges, where the sky is.
    shadow.png    the soft dark under a cow
    pool.png      the light the beam throws on the grass

Where everything is comes from src/client/pastureLayout.ts (read through tools/pasture-layout.cjs),
so the paint is under the models. The grass, earth and straw are photographs from Poly Haven (CC0),
kept in tools/art/ground/ and fetched if they are missing. Needs numpy and Pillow.

A picture's left is west and its top is north: that is how the client lays a plane's default
texture coordinates on a plane turned face up (PlaneFactory.cs: u runs along +x, v along +y).
"""
import json
import math
import os
import subprocess
import sys
import urllib.request

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GROUND = os.path.join(REPO, 'tools', 'art', 'ground')
OUT = os.path.join(REPO, 'images', 'pasture')
N = 2048

LAYOUT = json.loads(subprocess.run(['node', os.path.join(REPO, 'tools', 'pasture-layout.cjs')], capture_output=True, text=True, check=True).stdout)
P = LAYOUT['pasture']
FIELD = P['field']
LAND = P['land']
HALF = FIELD / 2

rng = np.random.default_rng(4271)


# ---------------------------------------------------------------------------------------------
# tools

def photo(name):
    """A Poly Haven colour map, 0..1, fetched once."""
    path = os.path.join(GROUND, name + '.jpg')
    if not os.path.exists(path):
        os.makedirs(GROUND, exist_ok=True)
        request = urllib.request.Request('https://api.polyhaven.com/files/' + name, headers={'User-Agent': 'abducted-dome-tools'})
        files = json.load(urllib.request.urlopen(request))
        url = (files.get('Diffuse') or files.get('diffuse'))['1k']['jpg']['url']
        with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'abducted-dome-tools'})) as response, open(path, 'wb') as out:
            out.write(response.read())
    return np.asarray(Image.open(path).convert('RGB'), dtype=np.float32) / 255


def smooth(lo, hi, x):
    t = np.clip((x - lo) / (hi - lo), 0, 1)
    return t * t * (3 - 2 * t)


def noise(shape, cells, octaves=4, seed=0, wrap=False):
    """Fractal value noise, 0..1. `cells` is how many lumps across at the coarsest octave."""
    local = np.random.default_rng(seed)
    total = np.zeros(shape, dtype=np.float32)
    weight = 0
    for octave in range(octaves):
        n = max(2, int(cells * 2 ** octave))
        grid = local.random((n, n)).astype(np.float32)
        if wrap:
            # closes on itself left to right: two cells of the far side on each end, drawn wide and cut back to the middle
            wide = int(round(shape[1] * (n + 4) / n))
            image = Image.fromarray(np.concatenate([grid[:, -2:], grid, grid[:, :2]], axis=1)).resize((wide, shape[0]), Image.BICUBIC)
            start = (wide - shape[1]) // 2
            image = image.crop((start, 0, start + shape[1], shape[0]))
        else:
            image = Image.fromarray(grid).resize((shape[1], shape[0]), Image.BICUBIC)
        amplitude = 0.5 ** octave
        total += np.asarray(image, dtype=np.float32) * amplitude
        weight += amplitude
    return np.clip(total / weight, 0, 1)


def grid(span, n=N):
    """World metres for every pixel of a picture `span` metres square: x east, z north."""
    axis = (np.arange(n, dtype=np.float32) + 0.5) / n * span - span / 2
    return np.meshgrid(axis, -axis)


def tile(texture, X, Z, metres, angle=0.0, ox=0.0, oz=0.0):
    """The photograph laid over the ground, `metres` to a repeat, turned `angle` radians."""
    span = float(X.max() - X.min())
    density = X.shape[1] / span  # pixels a metre in the picture being painted
    want = max(16, min(texture.shape[0], int(round(metres * density))))
    small = np.asarray(Image.fromarray((texture * 255).astype(np.uint8)).resize((want, want), Image.LANCZOS), dtype=np.float32) / 255
    co, si = math.cos(angle), math.sin(angle)
    u = ((X * co - Z * si) / metres + ox) % 1.0 * want
    v = ((X * si + Z * co) / metres + oz) % 1.0 * want
    u0 = np.floor(u).astype(np.int32) % want
    v0 = np.floor(v).astype(np.int32) % want
    u1 = (u0 + 1) % want
    v1 = (v0 + 1) % want
    fu = (u - np.floor(u))[..., None]
    fv = (v - np.floor(v))[..., None]
    return (small[v0, u0] * (1 - fu) + small[v0, u1] * fu) * (1 - fv) + (small[v1, u0] * (1 - fu) + small[v1, u1] * fu) * fv


def untiled(texture, X, Z, metres, seed):
    """Two layings of the same photograph at different sizes and angles, mixed by a slow noise, so the repeat cannot be found."""
    a = tile(texture, X, Z, metres, 0.31, 0.13, 0.57)
    b = tile(texture, X, Z, metres * 1.43, 1.92, 0.71, 0.29)
    mix = smooth(0.38, 0.62, noise(X.shape, 9, 3, seed))[..., None]
    return a * (1 - mix) + b * mix


def graded(image, colour, detail=1.0):
    """Keep the photograph's light and dark, take its colour from `colour` (0..255)."""
    grey = image.mean(axis=-1, keepdims=True)
    relief = grey / max(float(grey.mean()), 1e-6)
    return np.asarray(colour, dtype=np.float32) / 255 * (1 + (relief - 1) * detail)


def over(base, top, mask):
    m = np.clip(mask, 0, 1)[..., None]
    return base * (1 - m) + top * m


def path_mask(X, Z, points, width, wobble=None):
    """How far inside a path of straight runs through `points` each pixel is: 1 on its middle, 0 at `width`/2."""
    nearest = np.full(X.shape, 1e9, dtype=np.float32)
    px, pz = X, Z
    if wobble is not None:
        px = X + wobble[0]
        pz = Z + wobble[1]
    for (ax, az), (bx, bz) in zip(points[:-1], points[1:]):
        dx, dz = bx - ax, bz - az
        t = np.clip(((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz), 0, 1)
        nearest = np.minimum(nearest, np.hypot(px - (ax + t * dx), pz - (az + t * dz)))
    return 1 - smooth(width * 0.25, width * 0.5, nearest), nearest


def save_rgb(image, name, quality=90):
    os.makedirs(OUT, exist_ok=True)
    out = Image.fromarray((np.clip(image, 0, 1) * 255 + 0.5).astype(np.uint8))
    path = os.path.join(OUT, name)
    out.save(path, quality=quality, optimize=True)
    print(f'{name}: {out.size[0]}x{out.size[1]}, {os.path.getsize(path) // 1024} KB, mean {tuple(int(c) for c in np.asarray(out).reshape(-1, 3).mean(axis=0))}')
    return out


# ---------------------------------------------------------------------------------------------
# the colours of the place, as they would be by day: the scene's night does the rest

GRASS = (66, 96, 46)
LUSH = (48, 86, 40)
DRY = (104, 112, 58)
ROUGH = (52, 74, 40)
EARTH = (112, 92, 64)
MUD = (84, 68, 50)
ROAD = (128, 112, 86)
WHEAT = (168, 142, 78)
PRESSED = (206, 186, 122)
PLOUGH = (78, 58, 44)
CORN = (40, 70, 38)
HAY = (124, 124, 62)
SWATH = (156, 146, 82)
GRAVEL = (118, 110, 98)
LAWN = (58, 92, 44)


def stroke(span, lines, blur, n=N):
    """Lines drawn on the ground and softened: each is (points in metres, width in metres, strength 0..1)."""
    image = Image.new('L', (n, n), 0)
    draw = ImageDraw.Draw(image)
    for points, width, strength in lines:
        draw.line([((x + span / 2) / span * n, (span / 2 - z) / span * n) for x, z in points], fill=int(255 * strength), width=max(1, int(round(width / span * n))), joint='curve')
    if blur:
        image = image.filter(ImageFilter.GaussianBlur(blur / span * n))
    return np.asarray(image, dtype=np.float32) / 255


def wander(points, seed, sway=0.9, step=0.35):
    """A path through `points` the way an animal walks it: a smooth curve that never quite goes straight."""
    local = np.random.default_rng(seed)
    p = [points[0]] + list(points) + [points[-1]]
    out = []
    for i in range(1, len(p) - 2):
        a, b, c, d = (np.array(q, dtype=np.float32) for q in p[i - 1:i + 3])
        count = max(2, int(np.hypot(*(c - b)) / step))
        for k in range(count):
            t = k / count
            out.append(0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t ** 3))
    out.append(np.array(points[-1], dtype=np.float32))
    out = np.array(out)
    along = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(out, axis=0).T))])
    side = np.zeros(len(out), dtype=np.float32)
    for wave in (7.0, 3.1, 1.6):
        side += np.sin(along * math.tau / wave + local.random() * math.tau) * sway * wave / 12
    # no sway at the two ends, so paths still meet where they are meant to
    side *= np.minimum(1, np.minimum(along, along[-1] - along) / 2.5)
    tangent = np.gradient(out, axis=0)
    tangent /= np.maximum(np.hypot(tangent[:, 0], tangent[:, 1]), 1e-6)[:, None]
    out[:, 0] += -tangent[:, 1] * side
    out[:, 1] += tangent[:, 0] * side
    return [tuple(q) for q in out]


def lamps(X, Z):
    """What the valley's lamps add to the ground, as colour: each pole's pool, and the truck's headlights reaching for the fence."""
    glow = np.zeros(X.shape + (3,), dtype=np.float32)
    warm = np.array([1.0, 0.74, 0.42], dtype=np.float32)
    for pool in LAYOUT['pools']:
        d = np.hypot(X - pool['x'], Z - pool['z'])
        glow += (np.exp(-(d / (pool['radius'] * 0.55)) ** 2) * 0.9)[..., None] * warm
    for light in LAYOUT['lights']:
        if not light.get('spot'):
            continue
        yaw = math.radians(light['spot']['yaw'])
        fx, fz = math.sin(yaw), math.cos(yaw)
        along = (X - light['x']) * fx + (Z - light['z']) * fz
        across = (X - light['x']) * fz - (Z - light['z']) * fx
        cone = np.exp(-(across / (0.8 + np.maximum(along, 0) * 0.33)) ** 2) * smooth(0.1, 2.0, along) * (1 - smooth(9, light['range'] * 0.85, along)) / (1 + np.maximum(along, 0) * 0.09)
        glow += (cone * 1.5)[..., None] * np.array([1.0, 0.9, 0.7], dtype=np.float32)
    return glow


def lit(image, X, Z):
    glow = lamps(X, Z)
    return image * (1 + glow * 1.5) + glow * 0.035


def paint_field():
    """The 44 m inside the fence."""
    X, Z = grid(FIELD)
    grass = untiled(photo('sparse_grass'), X, Z, 3.2, 1)
    leafy = untiled(photo('leafy_grass'), X, Z, 2.6, 2)
    mud = untiled(photo('brown_mud_02'), X, Z, 3.4, 3)

    # grazed grass: lush where the ground holds water, dry on the rises, never one green for long
    slow = noise(X.shape, 4, 4, 11)
    patch = noise(X.shape, 13, 3, 12)
    image = graded(grass, GRASS, 0.9)
    image = over(image, graded(leafy, LUSH, 1.0), smooth(0.46, 0.74, slow) * 0.85)
    image = over(image, graded(grass, DRY, 0.8), smooth(0.5, 0.8, 1 - slow) * smooth(0.3, 0.7, patch) * 0.8)
    # clover and dock the herd leaves alone: darker, and soft at the edges
    clumps = noise(X.shape, 38, 3, 13)
    image = over(image, graded(leafy, (40, 78, 38), 1.1), smooth(0.6, 0.82, clumps) * 0.45)
    # the faint stripes of the last time it was topped, north to south
    stripe = 0.5 + 0.5 * np.sin((X + noise(X.shape, 6, 2, 14) * 1.6) * math.tau / 3.4)
    image *= (0.96 + 0.08 * stripe)[..., None]

    # the rings the beam has pressed on other nights: pale flattened grass, as wide as the beam
    for cx, cz, r, strength in [(-12.5, 9.5, 2.0, 1.0), (-9.6, 11.2, 2.0, 0.6), (5.5, 14.5, 2.0, 0.8), (14.0, -9.0, 4.0, 0.9), (-4.0, -13.5, 2.0, 0.5), (-16.5, -6.5, 2.0, 0.7)]:
        d = np.hypot(X - cx, Z - cz) + (noise(X.shape, 30, 2, 500 + int(abs(cx * 7 + cz))) - 0.5) * 0.22
        swirl = 0.5 + 0.5 * np.sin(np.arctan2(Z - cz, X - cx) * 9 + d * 5.5)
        ring = (smooth(r - 0.55, r - 0.2, d) - smooth(r - 0.1, r + 0.25, d)) * 0.38 + (1 - smooth(r - 0.6, r - 0.25, d)) * (0.09 + 0.07 * swirl)
        image = over(image, graded(grass, (128, 136, 78), 0.6), ring * strength)

    # the herd's paths: a hand wide, never straight, from the gate to the trough and round the places it lies up
    gate = (P['gate']['x'], -HALF + 0.5)
    trough = (HALF - 0.8, 4.0)
    routes = [
        [gate, (9.5, -15), (13.5, -5), (18.5, 2), trough],
        [(9.5, -15), (2, -7), (-7, 0.5), (-13, 8), (-11, 16)],
        [(-7, 0.5), (-15.5, -8), (-12, -17), (2, -19.5), gate],
        [(13.5, -5), (10, 8), (2, 15), (-11, 16)],
        [(18.5, 2), (16, 13), (8, 18.5), (2, 15)],
    ]
    walked = [wander(route, 100 + i) for i, route in enumerate(routes)]
    # a second strand beside the busiest two, where the herd walks two abreast
    braid = [wander([(x + 0.5, z + 0.35) for x, z in routes[i][:4]], 200 + i, 1.2) for i in (0, 2)]
    breakup = noise(X.shape, 70, 3, 25)
    trodden = stroke(FIELD, [(w, 1.5, 1.0) for w in walked], 0.5) * (0.6 + 0.6 * breakup)
    bare = stroke(FIELD, [(w, 0.42, 1.0) for w in walked] + [(w, 0.3, 0.7) for w in braid], 0.1) * (0.45 + 0.9 * breakup)
    image = over(image, graded(grass, (98, 104, 58), 0.9), np.clip(trodden, 0, 1) * 0.55)
    image = over(image, graded(mud, EARTH, 1.0), np.clip(bare, 0, 1) * 0.9)

    # bare earth where it stands about: the gate, and the fence by the trough
    worn = np.zeros(X.shape, dtype=np.float32)
    for spot in P['worn']:
        d = np.hypot(X - spot['x'], Z - spot['z']) + (noise(X.shape, 16, 3, 23) - 0.5) * 3.4
        worn = np.maximum(worn, 1 - smooth(spot['radius'] * 0.35, spot['radius'], d))
    worn = np.clip(worn * (0.6 + 0.7 * breakup), 0, 1)
    image = over(image, graded(grass, (98, 104, 58), 0.9), smooth(0.05, 0.4, worn) * 0.6)
    image = over(image, graded(mud, EARTH, 1.0), smooth(0.3, 0.75, worn) * 0.92)
    image = over(image, graded(mud, MUD, 1.1), smooth(0.7, 0.95, worn) * 0.6)

    # a little colour: dandelion and daisy, thick where the grass is lush, none where it is worn
    inside = HALF - np.maximum(np.abs(X), np.abs(Z))
    local = np.random.default_rng(31)
    flowers = Image.new('RGBA', (N, N), (0, 0, 0, 0))
    draw = ImageDraw.Draw(flowers)
    want = smooth(0.4, 0.75, noise(X.shape, 9, 3, 32)) * (1 - np.clip(trodden + worn, 0, 1))
    for _ in range(26000):
        i, j = int(local.integers(0, N)), int(local.integers(0, N))
        if local.random() > want[i, j] * 0.3:
            continue
        r = 0.7 + local.random() * 0.9
        colour = (226, 216, 118, 170) if local.random() < 0.6 else (222, 226, 214, 170)
        draw.ellipse([j - r, i - r, j + r, i + r], fill=colour)
    dots = np.asarray(flowers, dtype=np.float32) / 255
    image = over(image, dots[..., :3], dots[..., 3])

    # long grass under the fence, where nothing grazes, and the line the herd wears just inside it
    image = over(image, graded(mud, EARTH, 1.0), (1 - smooth(0.3, 0.8, np.abs(inside - 1.5 + (noise(X.shape, 10, 2, 24) - 0.5) * 1.4))) * smooth(0.45, 0.7, noise(X.shape, 5, 2, 26)) * 0.45)
    image = over(image, graded(leafy, ROUGH, 1.2), (1 - smooth(0.15, 0.75, inside + (noise(X.shape, 50, 2, 27) - 0.5) * 0.4)) * 0.85)
    image = lit(image, X, Z)
    # and a little darker towards the corners, so the middle is where the eye goes
    image *= (1 - 0.16 * smooth(HALF * 0.7, HALF * 1.4, np.hypot(X, Z)))[..., None]
    return np.clip(image, 0, 1)


def formation(X, Z):
    """The formation in the wheat: 1 where the crop is pressed flat, and the way the stalks lie."""
    f = P['formation']
    d = np.hypot(X - f['x'], Z - f['z'])
    flat = smooth(f['radius'] - 1.5, f['radius'] - 1.3, d) - smooth(f['radius'] - 0.05, f['radius'] + 0.15, d)
    flat = np.maximum(flat, 1 - smooth(f['inner'] - 0.15, f['inner'] + 0.05, d))
    lay = np.arctan2(Z - f['z'], X - f['x']) * 7 + d * 4
    for k in range(3):
        angle = math.radians(90 + k * 120)
        mx, mz = f['x'] + math.sin(angle) * f['reach'], f['z'] + math.cos(angle) * f['reach']
        md = np.hypot(X - mx, Z - mz)
        flat = np.maximum(flat, 1 - smooth(f['moons'] - 0.15, f['moons'] + 0.05, md))
        # and the thin line from the ring out to each small one
        line, _ = path_mask(X, Z, [(f['x'] + math.sin(angle) * f['radius'], f['z'] + math.cos(angle) * f['radius']), (mx, mz)], 0.9)
        flat = np.maximum(flat, line)
    return np.clip(flat, 0, 1), 0.5 + 0.5 * np.sin(lay)


def footprint(X, Z, mark, grow, soft):
    """How far under a landmark each pixel is: 1 under it, 0 `soft` metres clear of its sides (which are `grow` wider than it is)."""
    yaw = math.radians(mark['yaw'])
    dx, dz = X - mark['x'], Z - mark['z']
    # into the landmark's own frame: its width lies along its x, its depth along the way it faces
    along = dx * math.sin(yaw) + dz * math.cos(yaw)
    across = dx * math.cos(yaw) - dz * math.sin(yaw)
    out = np.maximum(np.abs(across) - mark['wide'] / 2 - grow, np.abs(along) - mark['deep'] / 2 - grow)
    return 1 - smooth(0, soft, out)


def paint_land(field):
    """The 144 m round the field."""
    X, Z = grid(LAND)
    grass = untiled(photo('sparse_grass'), X, Z, 4.5, 31)
    leafy = untiled(photo('leafy_grass'), X, Z, 4.0, 32)
    mud = untiled(photo('brown_mud_02'), X, Z, 5.0, 33)
    soil = untiled(photo('farm_soil'), X, Z, 5.0, 34)
    straw = untiled(photo('withered_grass'), X, Z, 4.0, 35)
    track = untiled(photo('dry_mud_field_001'), X, Z, 5.0, 36)
    wob = (noise(X.shape, 10, 3, 41) - 0.5) * 2.4
    wob2 = (noise(X.shape, 10, 3, 42) - 0.5) * 2.4
    slow = noise(X.shape, 6, 4, 43)

    # rough grass everywhere to begin with: the verges, the windbreak, the corners
    image = graded(grass, ROUGH, 1.0)
    image = over(image, graded(leafy, (44, 66, 36), 1.1), smooth(0.45, 0.7, slow) * 0.7)
    image = over(image, graded(grass, (84, 92, 50), 0.9), smooth(0.55, 0.8, noise(X.shape, 17, 3, 49)) * 0.5)

    road = P['road']
    lane = P['lane']
    yard = P['yard']
    south = road['z'] - road['width'] / 2
    north = road['z'] + road['width'] / 2

    # west: the wheat, with the tramlines the sprayer leaves, and the formation pressed into it
    wheat = smooth(0.4, -0.4, X - P['wheat']['east'] + wob) * smooth(-0.4, 0.4, X - P['wheat']['west'] + wob2) * smooth(-0.4, 0.4, Z - north - 2.2 + wob2) * smooth(0.4, -0.4, Z - 49 + wob)
    crop = graded(straw, WHEAT, 0.9) * (0.9 + 0.2 * noise(X.shape, 5, 3, 44))[..., None]
    # the wind has laid it in places
    crop = over(crop, graded(straw, (186, 164, 100), 0.7), smooth(0.62, 0.8, noise(X.shape, 12, 3, 50)) * 0.5)
    rows = 0.5 + 0.5 * np.sin(X * math.tau / 0.42)
    crop *= (0.94 + 0.06 * rows)[..., None]
    tram = np.abs(((X + 3) % 12.0) - 6.0)
    crop = over(crop, graded(soil, (120, 100, 66), 0.8), ((1 - smooth(0.12, 0.3, np.abs(tram - 0.9))) * 0.8))
    flat, lay = formation(X, Z)
    crop = over(crop, graded(straw, PRESSED, 0.5) * (0.86 + 0.2 * lay)[..., None], flat)
    # the standing crop throws a thin dark edge round what is pressed
    edge = np.clip(np.asarray(Image.fromarray((flat * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(3)), dtype=np.float32) / 255 - flat, 0, 1)
    crop *= (1 - 0.5 * edge)[..., None]
    image = over(image, crop, wheat)

    # east: the hay meadow, cut, the swaths lying north and south; past the lane, maize
    meadow = smooth(-0.6, 0.6, X - P['meadow']['west'] + wob * 1.4) * smooth(0.6, -0.6, X - (lane['x'] - lane['width'] / 2 - 1.2) + wob2) * smooth(-0.6, 0.6, Z - north - 2.2 + wob * 1.4) * smooth(0.6, -0.6, Z - 25 + wob2 * 1.4)
    hay = over(graded(grass, HAY, 0.8), graded(grass, (96, 112, 56), 0.9), smooth(0.4, 0.7, noise(X.shape, 11, 3, 51)) * 0.6)
    swath = 0.5 + 0.5 * np.sin((X + noise(X.shape, 8, 3, 45) * 1.5) * math.tau / 2.6)
    hay = over(hay, graded(straw, SWATH, 0.7), smooth(0.7, 0.95, swath) * (0.3 + 0.35 * noise(X.shape, 30, 2, 52)))
    image = over(image, hay, meadow)
    maize = smooth(-0.4, 0.4, X - (lane['x'] + lane['width'] / 2 + 1.4) + wob) * smooth(-0.4, 0.4, Z - north - 2.2 + wob2)
    stalks = 0.5 + 0.5 * np.sin(X * math.tau / 0.9)
    image = over(image, over(graded(soil, (70, 56, 42), 0.9), graded(leafy, CORN, 1.2), smooth(0.3, 0.6, stalks)), maize)

    # south of the road: the plough, its furrows a few degrees off the road
    plough = smooth(0.4, -0.4, Z - (south - 4.6) + wob)
    furrow = 0.5 + 0.5 * np.sin((Z + X * 0.05) * math.tau / 0.75)
    image = over(image, graded(soil, PLOUGH, 1.0) * (0.84 + 0.3 * furrow)[..., None], plough)

    # north: past the yard, more maize up to the trees
    back = smooth(-0.4, 0.4, Z - 56.5 + wob) * smooth(0.4, -0.4, np.abs(X) - 60 + wob2)
    image = over(image, over(graded(soil, (70, 56, 42), 0.9), graded(leafy, CORN, 1.2), smooth(0.3, 0.6, 0.5 + 0.5 * np.sin(Z * math.tau / 0.9))), back)

    # the yard: packed earth and gravel, a lawn in front of the house
    in_yard = smooth(0.6, -0.6, np.abs(X - yard['x']) - yard['halfX'] + wob * 1.3) * smooth(0.6, -0.6, np.abs(Z - yard['z']) - yard['halfZ'] + wob2 * 1.3)
    ground = over(graded(track, EARTH, 1.0), graded(mud, GRAVEL, 0.9), smooth(0.4, 0.7, noise(X.shape, 14, 3, 46)) * 0.7)
    image = over(image, ground, in_yard)
    lawn = smooth(0.5, -0.5, np.abs(X + 15) - 8.5 + wob) * smooth(0.5, -0.5, np.abs(Z - 30.5) - 3.2 + wob2)
    image = over(image, graded(leafy, LAWN, 1.0), lawn * 0.9)

    # the road, the lane up to the yard, and the track from the gate: two ruts and a strip of grass between them
    def way(points, width, colour=ROAD):
        nonlocal image
        mask, d = path_mask(X, Z, points, width, (wob * 0.25, wob2 * 0.25))
        surface = graded(track, colour, 1.0)
        ruts = 1 - smooth(0.18, 0.5, np.abs(d - width * 0.24))
        surface = over(surface, graded(mud, MUD, 1.0), ruts * 0.75)
        crown = (1 - smooth(0.1, 0.42, d)) * smooth(0.35, 0.6, noise(X.shape, 40, 2, 47))
        surface = over(surface, graded(grass, (70, 86, 46), 1.0), crown * 0.8)
        image = over(image, surface, mask)

    way([(-LAND, road['z']), (LAND, road['z'])], road['width'])
    way([(lane['x'], road['z']), (lane['x'], yard['z'] - 2), (lane['x'] - 3, yard['z']), (yard['x'] + yard['halfX'] - 4, yard['z'])], lane['width'])
    way([(P['gate']['x'], -HALF - 0.5), (P['gate']['x'] + 0.6, north - 0.4)], 3.2, EARTH)

    # worn to earth outside the gate and round the trough, as inside
    for spot in P['worn']:
        d = np.hypot(X - spot['x'], Z - spot['z']) + (noise(X.shape, 16, 3, 48) - 0.5) * 3.0
        image = over(image, graded(mud, EARTH, 1.0), (1 - smooth(spot['radius'] * 0.5, spot['radius'] * 1.15, d)) * 0.85)

    # long grass along the outside of the fence
    outside = np.maximum(np.abs(X), np.abs(Z)) - HALF
    image = over(image, graded(leafy, ROUGH, 1.2), (smooth(-0.1, 0.2, outside) - smooth(0.9, 2.2, outside + wob * 0.3)) * 0.75)
    image = lit(image, X, Z)

    # the field itself, so that the two pictures are one where they meet
    span = int(round(N * FIELD / LAND))
    small = np.asarray(Image.fromarray((field * 255).astype(np.uint8)).resize((span, span), Image.LANCZOS), dtype=np.float32) / 255
    at = (N - span) // 2
    image[at:at + span, at:at + span] = small

    # the shadow under everything that stands on it: its own shape for what is built, a round one under a tree
    shade = np.zeros(X.shape, dtype=np.float32)
    for mark in LAYOUT['landmarks']:
        model = mark['model']
        d = np.hypot(X - mark['x'], Z - mark['z'])
        if model in ('oak', 'poplar'):
            shade = np.maximum(shade, (1 - smooth(mark['reach'] * 0.3, mark['reach'] * 1.1, d)) * 0.6)
        elif model in ('power-pole', 'windmill', 'scarecrow'):
            shade = np.maximum(shade, (1 - smooth(0.3, 1.8, d)) * 0.5)
        else:
            shade = np.maximum(shade, footprint(X, Z, mark, 0.1, 1.6 if model in ('farmhouse', 'barn') else 0.8) * 0.72)
    image *= (1 - shade)[..., None]

    # and the night closes in towards the hills: darker and bluer the further out
    far = smooth(HALF * 1.9, LAND * 0.5, np.hypot(X, Z))
    night = np.array([0.5, 0.62, 0.78], dtype=np.float32)
    image = image * (1 - far[..., None] * (1 - night * 0.62))
    return np.clip(image, 0, 1)


def paint_horizon():
    """The hills: a strip `W` wide that goes round the horizon `repeat` times, clear above the ridges."""
    h = P['horizon']
    W, H = 2048, 512
    length = math.tau * h['radius'] / h['repeat']  # metres of horizon the strip covers
    height = h['height']
    ground = h['sink']  # metres up the strip the land meets it
    eye = ground + 11  # and where a pilot's eye level is
    x = (np.arange(W, dtype=np.float32) + 0.5) / W
    y = height - (np.arange(H, dtype=np.float32) + 0.5) / H * height
    Xs, Ys = np.meshgrid(x, y)

    def ridge(seed, base, relief, lumps, rough=0.85):
        """A skyline that closes on itself: sines of whole numbers of waves round the strip."""
        local = np.random.default_rng(seed)
        line = np.zeros(W, dtype=np.float32)
        for k in range(1, lumps):
            line += np.sin(x * math.tau * k + local.random() * math.tau) * local.random() / k ** rough
        line = (line - line.min()) / (line.max() - line.min())
        return base + line * relief

    def crowns(seed, count, low, high, narrow=2.5, wide=7.0):
        """A line of trees: each a rounded head, some taller, a few gaps."""
        local = np.random.default_rng(seed)
        line = np.zeros(W, dtype=np.float32)
        at = 0.0
        while at < 1:
            width = (narrow + local.random() * (wide - narrow)) / length
            tall = low + local.random() ** 1.6 * (high - low)
            if local.random() < 0.12:
                tall = low * 0.4
            for shift in (-1, 0, 1):
                u = (x - (at + width / 2) - shift) / (width / 2 * 1.25)
                line = np.maximum(line, tall * np.sqrt(np.clip(1 - u * u, 0, 1)) ** 0.8)
            at += width * (0.55 + local.random() * 0.5)
        return line

    colour = np.zeros((H, W, 3), dtype=np.float32)
    alpha = np.zeros((H, W), dtype=np.float32)
    grain = noise((H, W), 24, 4, 61, wrap=True)
    fine = noise((H, W), 120, 3, 63, wrap=True)

    # three ridges, the furthest palest: the air between here and there. Woods darken their slopes, and trees stand along the nearest skyline
    for seed, base, relief, lumps, tint, trees in [(71, eye + 3.4, 7.2, 9, (88, 102, 134), 0.0), (72, eye + 1.6, 5.0, 14, (64, 78, 106), 0.35), (73, eye + 0.3, 3.2, 22, (46, 60, 80), 0.8)]:
        top = ridge(seed, base, relief, lumps)
        if trees:
            top = top + crowns(seed + 100, 0, 0.1, trees) * 0.9
        inside = smooth(-0.05, 0.05, top[None, :] - Ys)
        shade = np.asarray(tint, dtype=np.float32) / 255 * (0.88 + 0.24 * grain[..., None])
        woods = smooth(0.5, 0.68, noise((H, W), 9, 4, seed + 7, wrap=True)) * (0.25 + 0.2 * fine)
        shade = shade * (1 - woods[..., None])
        # paler towards its foot, where the mist lies in the valley in front of it
        shade = shade * (1 + 0.5 * smooth(top[None, :] - 0.8, top[None, :] - 5.5, Ys)[..., None])
        colour = over(colour, shade, inside)
        alpha = np.maximum(alpha, inside)

    # the plain, running out from the foot of the picture to the mist at eye level
    plain = smooth(0.04, -0.04, Ys - (eye + 0.5))
    depth = smooth(ground, eye + 0.4, Ys)  # 0 at the land's edge, 1 at the horizon
    near = np.array([40, 58, 48], dtype=np.float32) / 255
    mist = np.array([98, 114, 140], dtype=np.float32) / 255
    floor = near[None, None, :] * (1 - depth[..., None]) ** 1.4 + mist[None, None, :] * (1 - (1 - depth[..., None]) ** 1.4)
    # fields of different crops, in a few strips that close up with distance: at night and this far off
    # they are a difference of tone and no more, or the plain is ruled like a page
    local = np.random.default_rng(81)
    strips = 7
    levels = [ground + (eye + 0.3 - ground) * (1 - (1 - (k + 1) / (strips + 1.0)) ** 2.0) for k in range(strips)]
    waves = []
    for k in range(strips):
        wave = np.zeros(W, dtype=np.float32)
        for j in range(1, 7):
            wave += np.sin(x * math.tau * j + local.random() * math.tau) * local.random() / j
        waves.append(wave * 1.1 * (1 - (k + 1) / (strips + 1.0)))
    band = np.zeros((H, W), dtype=np.int32)
    for k in range(strips):
        band += (Ys > levels[k] + waves[k][None, :]).astype(np.int32)
    tones = local.random(16).astype(np.float32)
    # each strip is cut along its length into fields of its own tone
    cut = (np.floor(Xs * (4 + band * 2) + tones[band % 16] * 7)).astype(np.int32)
    tone = ((cut * 37 + band * 11) % 17) / 16.0
    floor = floor * (0.93 + 0.12 * tone[..., None] * (1 - depth[..., None] * 0.8)) * (0.9 + 0.2 * grain[..., None])
    # and a hedge along the far side of each, with gaps in it and a tree here and there
    hedge = np.zeros((H, W), dtype=np.float32)
    for k in range(strips):
        t = (k + 1) / (strips + 1.0)
        thick = 0.42 * (1 - t) + 0.06
        row = levels[k] + waves[k][None, :]
        there = smooth(0.38, 0.55, noise((1, W), 14 + k * 5, 3, 83 + k, wrap=True)[0])
        tall = thick * (1 + 2.2 * smooth(0.66, 0.8, noise((1, W), 60 + k * 20, 2, 93 + k, wrap=True)[0]))
        hedge = np.maximum(hedge, (1 - smooth(tall[None, :] * 0.4, tall[None, :], np.abs(Ys - row - tall[None, :] * 0.5))) * there[None, :] * (0.6 * (1 - t) + 0.1))
    floor = floor * (1 - 0.55 * np.clip(hedge, 0, 1)[..., None])
    colour = over(colour, floor, plain)
    alpha = np.maximum(alpha, plain)
    # the mist itself, lying on the plain just under the ridges
    lying = np.exp(-((Ys - (eye + 0.3)) / 1.2) ** 2) * (0.3 + 0.35 * noise((H, W), 10, 3, 62, wrap=True))
    colour = over(colour, mist[None, None, :] * 1.08, lying * alpha)

    # the trees along the land's edge: dark, uneven, and in front of everything, so the join is never seen
    # each head is a big shape with smaller ones on it: a tree, not a dome
    front = ground + 1.6 + crowns(91, 0, 2.2, 7.0) + crowns(94, 0, 0.25, 0.8, 0.9, 2.2) + (noise((1, W), 200, 2, 92, wrap=True)[0] - 0.5) * 0.5
    behind = ground + 2.8 + crowns(93, 0, 2.0, 5.6) + crowns(95, 0, 0.2, 0.7, 0.9, 2.2)
    for line, tint in ((behind, (30, 44, 40)), (front, (18, 28, 24))):
        wood = smooth(-0.07, 0.07, line[None, :] - Ys)
        leaf = np.asarray(tint, dtype=np.float32) / 255 * (0.75 + 0.6 * fine[..., None]) * (1 + 0.55 * smooth(line[None, :] - 2.2, line[None, :], Ys)[..., None])
        colour = over(colour, leaf, wood)
        alpha = np.maximum(alpha, wood)

    rgba = np.concatenate([np.clip(colour, 0, 1), alpha[..., None]], axis=-1)
    # the colour runs on under the clear part, so the edge of a ridge is not drawn with a dark fringe
    opaque = alpha >= 0.02
    for column in range(W):
        rows = np.nonzero(opaque[:, column])[0]
        if len(rows):
            rgba[:rows[0], column, :3] = rgba[rows[0], column, :3]
    out = Image.fromarray((rgba * 255 + 0.5).astype(np.uint8), 'RGBA')
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, 'horizon.png')
    out.save(path, optimize=True)
    tops = height - (alpha > 0.5).argmax(axis=0) / H * height
    print(f'horizon.png: {W}x{H}, {os.path.getsize(path) // 1024} KB, {length:.0f} m of horizon, skyline from {float(tops.min()):.1f} to {float(tops.max()):.1f} m (eye level {eye:.1f})')
    return out


def paint_shadow():
    """The dark under a cow: soft, and darkest in the middle."""
    n = 128
    axis = (np.arange(n, dtype=np.float32) + 0.5) / n * 2 - 1
    X, Y = np.meshgrid(axis, axis)
    d = np.hypot(X, Y)
    alpha = (1 - smooth(0.25, 1.0, d)) * 0.62
    rgba = np.zeros((n, n, 4), dtype=np.float32)
    rgba[..., 3] = alpha
    Image.fromarray((rgba * 255 + 0.5).astype(np.uint8), 'RGBA').save(os.path.join(OUT, 'shadow.png'), optimize=True)
    print('shadow.png: 128x128')


def paint_pool():
    """What the beam does to the grass under it: a soft pool of its light, brightest at the rim, with the blades laid round."""
    n = 256
    axis = (np.arange(n, dtype=np.float32) + 0.5) / n * 2 - 1
    X, Y = np.meshgrid(axis, axis)
    d = np.hypot(X, Y) / 0.8  # the beam's edge is at 0.8 of the picture, the rest is spill
    swirl = 0.5 + 0.5 * np.sin(np.arctan2(Y, X) * 11 + d * 9)
    alpha = (1 - smooth(0.0, 1.0, d)) * (0.2 + 0.1 * swirl) + np.exp(-((d - 0.96) / 0.07) ** 2) * 0.5 + (1 - smooth(1.0, 1.25, d)) * 0.12
    alpha *= 1 - smooth(1.18, 1.25, d)
    rgba = np.ones((n, n, 4), dtype=np.float32)
    rgba[..., 0] = 0.72
    rgba[..., 1] = 1.0
    rgba[..., 2] = 0.86
    rgba[..., 3] = np.clip(alpha, 0, 1)
    Image.fromarray((rgba * 255 + 0.5).astype(np.uint8), 'RGBA').save(os.path.join(OUT, 'pool.png'), optimize=True)
    print('pool.png: 256x256')


def preview(field, land):
    """The land with the field laid on it and every landmark's footprint drawn, north up."""
    size = 1600
    sheet = Image.fromarray((land * 255).astype(np.uint8)).resize((size, size), Image.LANCZOS)
    span = int(round(size * FIELD / LAND))
    sheet.paste(Image.fromarray((field * 255).astype(np.uint8)).resize((span, span), Image.LANCZOS), ((size - span) // 2, (size - span) // 2))
    draw = ImageDraw.Draw(sheet)
    to = lambda x, z: ((x + LAND / 2) / LAND * size, (LAND / 2 - z) / LAND * size)
    a, b = to(-HALF, HALF), to(HALF, -HALF)
    draw.rectangle([a, b], outline=(230, 220, 190), width=2)
    for mark in LAYOUT['landmarks']:
        cx, cy = to(mark['x'], mark['z'])
        r = mark['reach'] / LAND * size
        draw.ellipse([cx - r, cy - r, cx + r, cy + r], outline=(255, 210, 120), width=2)
        yaw = math.radians(mark['yaw'])
        draw.line([cx, cy, cx + math.sin(yaw) * r, cy - math.cos(yaw) * r], fill=(255, 210, 120), width=2)
        if not mark['name'].startswith(('poplar', 'bale', 'pole')):
            draw.text((cx + r + 3, cy - 6), mark['name'], fill=(255, 255, 255))
    r = P['horizon']['radius'] / LAND * size
    draw.ellipse([size / 2 - r, size / 2 - r, size / 2 + r, size / 2 + r], outline=(120, 150, 220), width=1)
    target = os.path.join(REPO, 'promo', 'pasture', 'map.jpg')
    sheet.save(target, quality=88)
    print('promo/pasture/map.jpg')


if __name__ == '__main__':
    field = paint_field()
    save_rgb(field, 'field.jpg', 88)
    land = paint_land(field)
    save_rgb(land, 'land.jpg', 86)
    paint_horizon()
    paint_shadow()
    paint_pool()
    if '--preview' in sys.argv:
        preview(field, land)
