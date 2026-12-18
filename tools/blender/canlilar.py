"""The living things of Yazıt Yolu, built with beden.py (see yazit.py).

  tulpar  the winged horse: a dapple grey (ak boz) with feathered wings
  kurt    Bozkurt, the grey wolf of Ergenekon
  huma    Hüma, the bird of fortune that never lands
  geyik   Ak geyik, the white stag of the steppe tales
  tepegoz Tepegöz, the one-eyed giant of the Book of Dede Korkut

Each is a `<name>_rig` armature with a skinned `<name>` mesh, modelled in
metres in creature space (x side, f forward, z up; see beden.P) and posed
standing, legs straight and wings spread, so the page can bend every joint.
Bone names end in _r / _l for the +x / -x side.
"""

import math
import random

import bpy
from mathutils import Vector, noise

import beden
from beden import Creature, D, P, Part, feathered_wing, hexrgb, mix, smooth, tilt

SIDES = ((1, "r"), (-1, "l"))


def materials():
    """Shared slots: `deri` skin, fur and coat (vertex colours), `tuy` hair
    and feathers (double-sided on the page), `goz` eyes, `isik` things that
    glow."""
    out = {}
    for name, color, rough in (
        ("deri", (0.8, 0.8, 0.8), 0.75),
        ("tuy", (0.9, 0.9, 0.9), 0.85),
        ("goz", (0.02, 0.02, 0.02), 0.1),
        ("isik", (1.0, 0.8, 0.4), 0.4),
    ):
        mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
        mat.diffuse_color = (*color, 1)
        mat.roughness = rough
        out[name] = mat
    return out


def strand_color(rng, root, tip, spread=0.06):
    k = (rng.random() - 0.5) * 2 * spread
    root = tuple(max(0.0, min(1.0, c + k)) for c in root)
    tip = tuple(max(0.0, min(1.0, c + k)) for c in tip)
    return lambda u: mix(root, tip, smooth(0.0, 0.7, u))


# --- Tulpar ------------------------------------------------------------------


def tulpar_paint(p, n, group):
    x, f, z = p
    c = hexrgb("#dedad2")
    # Dapples: pale rounds in a darker net over the barrel, quarters and
    # shoulders, fading towards the neck and legs.
    v = noise.voronoi(Vector((x * 8.5, f * 8.5, z * 8.5)))[0][0]
    net = smooth(0.2, 0.46, v)
    region = smooth(0.82, 1.0, z) * (1 - smooth(0.7, 0.95, f)) * (1 - smooth(-0.82, -0.98, f))
    c = mix(c, hexrgb("#9c9993"), net * 0.6 * region)
    # Belly a shade lighter; legs darken towards the hooves.
    c = mix(c, hexrgb("#ebe8e2"), smooth(-0.3, -0.8, n.z) * smooth(1.05, 0.85, z) * 0.6)
    legs = smooth(0.78, 0.22, z) if abs(f) < 1.2 else 0.0
    c = mix(c, hexrgb("#57544f"), 0.9 * legs)
    if z < 0.085:
        c = mix(hexrgb("#2b2723"), c, smooth(0.06, 0.085, z))
    # Dark skin round the muzzle and the eyes.
    if f > 1.0:
        c = mix(c, hexrgb("#4a4542"), smooth(1.38, 1.46, f) * smooth(1.68, 1.58, z))
        eye = math.hypot(f - 1.175, z - 1.845)
        c = mix(c, hexrgb("#7d7974"), smooth(0.07, 0.03, eye) * smooth(0.05, 0.09, abs(x)))
    return c


def _tulpar_warp(x, f, z):
    # Longer legs and a shorter back than the numbers below were first
    # typed with: the body rises, the quarters move in.
    return x, f + 0.07 * smooth(-0.2, -0.55, f), z + 0.08 * smooth(0.15, 0.95, z)


def _tulpar_unwarp(p):
    # The inverse of _tulpar_warp, so tulpar_paint keeps the first numbers.
    x, f, z = p
    f0, z0 = f, z
    for _ in range(4):
        f0 = f - 0.07 * smooth(-0.2, -0.55, f0)
        z0 = z - 0.08 * smooth(0.15, 0.95, z0)
    return Vector((x, f0, z0))


def tulpar():
    beden.WARP = _tulpar_warp
    try:
        return _tulpar()
    finally:
        beden.WARP = None


def _tulpar():
    c = Creature("tulpar", 0.016, {"body": 11000}, lambda p, n, g: tulpar_paint(_tulpar_unwarp(p), n, g))

    c.bone("hip", (0, -0.40, 1.22), (0, 0.05, 1.26))
    c.bone("chest", (0, 0.05, 1.26), (0, 0.55, 1.30), "hip")
    c.bone("neck_1", (0, 0.66, 1.32), (0, 0.86, 1.60), "chest")
    c.bone("neck_2", (0, 0.86, 1.60), (0, 1.03, 1.86), "neck_1")
    c.bone("head", (0, 1.06, 1.92), (0, 1.42, 1.56), "neck_2")
    c.bone("tail_1", (0, -0.74, 1.40), (0, -0.90, 1.30), "hip")
    c.bone("tail_2", (0, -0.90, 1.30), (0, -0.99, 1.07), "tail_1")
    c.bone("tail_3", (0, -0.99, 1.07), (0, -1.03, 0.82), "tail_2")
    c.bone("tail_4", (0, -1.03, 0.82), (0, -1.04, 0.52), "tail_3")
    for s, n in SIDES:
        c.bone(f"ear_{n}", (s * 0.052, 1.07, 1.99), (s * 0.075, 1.11, 2.14), "head")
        c.bone(f"fl_upper_{n}", (s * 0.16, 0.70, 1.10), (s * 0.16, 0.55, 0.86), "chest")
        c.bone(f"fl_fore_{n}", (s * 0.16, 0.55, 0.86), (s * 0.16, 0.61, 0.50), f"fl_upper_{n}")
        c.bone(f"fl_cannon_{n}", (s * 0.16, 0.61, 0.50), (s * 0.16, 0.61, 0.17), f"fl_fore_{n}")
        c.bone(f"fl_hoof_{n}", (s * 0.16, 0.61, 0.17), (s * 0.16, 0.66, 0.03), f"fl_cannon_{n}")
        c.bone(f"hl_thigh_{n}", (s * 0.15, -0.45, 1.15), (s * 0.16, -0.27, 0.80), "hip")
        c.bone(f"hl_gaskin_{n}", (s * 0.16, -0.27, 0.80), (s * 0.16, -0.62, 0.52), f"hl_thigh_{n}")
        c.bone(f"hl_cannon_{n}", (s * 0.16, -0.62, 0.52), (s * 0.16, -0.58, 0.17), f"hl_gaskin_{n}")
        c.bone(f"hl_hoof_{n}", (s * 0.16, -0.58, 0.17), (s * 0.16, -0.54, 0.03), f"hl_cannon_{n}")
        c.bone(f"wing_1_{n}", (s * 0.13, 0.42, 1.50), (s * 0.62, 0.30, 1.62), "chest")
        c.bone(f"wing_2_{n}", (s * 0.62, 0.30, 1.62), (s * 1.22, 0.50, 1.66), f"wing_1_{n}")
        c.bone(f"wing_3_{n}", (s * 1.22, 0.50, 1.66), (s * 1.85, 0.36, 1.64), f"wing_2_{n}")

    # Trunk: barrel, chest and withers, the quarters behind.
    c.blob("hip", (0, -0.20, 1.18), (0.27, 0.38, 0.27))
    c.blob("chest", (0, 0.24, 1.13), (0.28, 0.40, 0.33))
    c.blob("hip", (0, 0.16, 0.97), (0.22, 0.36, 0.16))
    c.blob("chest", (0, 0.57, 1.11), (0.24, 0.22, 0.32), tilt(pitch=0.3))
    c.blob("chest", (0, 0.74, 1.02), (0.19, 0.12, 0.19))
    c.blob("chest", (0, 0.42, 1.40), (0.11, 0.26, 0.12), tilt(pitch=0.12))
    c.blob("hip", (0, -0.52, 1.37), (0.17, 0.29, 0.12))
    c.tube("hip", [(0, 0.15, 1.31), (0, -0.30, 1.36)], [(0.17, 0.12), (0.17, 0.12)])
    for s, n in SIDES:
        c.blob("chest", (s * 0.14, 0.60, 1.14), (0.10, 0.16, 0.27), tilt(pitch=0.45))
        c.blob(f"fl_upper_{n}", (s * 0.10, 0.69, 0.92), (0.10, 0.12, 0.14))
        c.blob("hip", (s * 0.11, -0.52, 1.19), (0.13, 0.27, 0.30), tilt(pitch=-0.2))
        c.blob("hip", (s * 0.10, -0.74, 1.20), (0.11, 0.10, 0.15))
        # Front leg.
        c.tube(f"fl_upper_{n}", [(s * 0.16, 0.70, 1.08), (s * 0.16, 0.56, 0.88)], [(0.10, 0.12), (0.08, 0.09)])
        c.blob(f"fl_upper_{n}", (s * 0.16, 0.53, 0.88), (0.07, 0.07, 0.08))
        c.tube(f"fl_fore_{n}", [(s * 0.16, 0.57, 0.86), (s * 0.16, 0.61, 0.52)], [(0.072, 0.085), (0.05, 0.055)])
        c.blob(f"fl_fore_{n}", (s * 0.16, 0.60, 0.74), (0.066, 0.075, 0.12))
        c.blob(f"fl_cannon_{n}", (s * 0.16, 0.615, 0.50), (0.052, 0.058, 0.06))
        c.tube(f"fl_cannon_{n}", [(s * 0.16, 0.61, 0.48), (s * 0.16, 0.61, 0.19)], [(0.038, 0.048), (0.036, 0.046)])
        c.blob(f"fl_hoof_{n}", (s * 0.16, 0.605, 0.17), (0.046, 0.056, 0.048))
        c.tube(f"fl_hoof_{n}", [(s * 0.16, 0.615, 0.16), (s * 0.16, 0.65, 0.07)], [(0.036, 0.038), (0.04, 0.042)])
        c.blob(f"fl_hoof_{n}", (s * 0.16, 0.665, 0.04), (0.056, 0.066, 0.042))
        # Hind leg.
        c.tube(f"hl_thigh_{n}", [(s * 0.15, -0.45, 1.12), (s * 0.16, -0.29, 0.82)], [(0.12, 0.17), (0.09, 0.12)])
        c.blob(f"hl_thigh_{n}", (s * 0.15, -0.40, 0.94), (0.12, 0.20, 0.22), tilt(pitch=0.35))
        c.tube(f"hl_gaskin_{n}", [(s * 0.16, -0.29, 0.80), (s * 0.16, -0.61, 0.54)], [(0.08, 0.11), (0.045, 0.07)])
        c.blob(f"hl_gaskin_{n}", (s * 0.16, -0.43, 0.70), (0.065, 0.10, 0.12), tilt(pitch=-0.7))
        c.blob(f"hl_gaskin_{n}", (s * 0.16, -0.63, 0.53), (0.048, 0.085, 0.07))
        c.blob(f"hl_gaskin_{n}", (s * 0.16, -0.69, 0.56), (0.03, 0.035, 0.05))
        c.tube(f"hl_cannon_{n}", [(s * 0.16, -0.62, 0.50), (s * 0.16, -0.58, 0.19)], [(0.04, 0.055), (0.037, 0.05)])
        c.blob(f"hl_hoof_{n}", (s * 0.16, -0.585, 0.17), (0.046, 0.058, 0.048))
        c.tube(f"hl_hoof_{n}", [(s * 0.16, -0.575, 0.16), (s * 0.16, -0.55, 0.07)], [(0.036, 0.038), (0.04, 0.042)])
        c.blob(f"hl_hoof_{n}", (s * 0.16, -0.535, 0.04), (0.056, 0.066, 0.042))
        # The wing's arm, growing out of the shoulders.
        c.blob("chest", (s * 0.12, 0.42, 1.45), (0.10, 0.13, 0.08))
        c.tube(
            [f"wing_1_{n}", f"wing_2_{n}", f"wing_3_{n}"],
            [(s * 0.13, 0.42, 1.50), (s * 0.62, 0.30, 1.62), (s * 1.22, 0.50, 1.66), (s * 1.80, 0.38, 1.64)],
            [(0.05, 0.09), (0.032, 0.06), (0.022, 0.045), (0.012, 0.022)],
            side=(0, 0, 1),
        )

    # Neck and its crest; head, jowls, face and muzzle.
    c.tube(
        ["neck_1", "neck_1", "neck_2", "neck_2"],
        [(0, 0.64, 1.28), (0, 0.78, 1.47), (0, 0.90, 1.65), (0, 1.00, 1.80), (0, 1.07, 1.91)],
        [(0.15, 0.34), (0.13, 0.25), (0.11, 0.19), (0.095, 0.15), (0.085, 0.12)],
    )
    c.tube(
        ["chest", "neck_1", "neck_2"],
        [(0, 0.48, 1.47), (0, 0.70, 1.68), (0, 0.88, 1.87), (0, 1.0, 1.98)],
        [(0.07, 0.07), (0.065, 0.065), (0.055, 0.055), (0.045, 0.045)],
    )
    c.blob("head", (0, 1.10, 1.87), (0.095, 0.12, 0.115))
    for s, _ in SIDES:
        c.blob("head", (s * 0.06, 1.12, 1.76), (0.06, 0.13, 0.12))
        c.blob("head", (s * 0.075, 1.17, 1.87), (0.03, 0.05, 0.028))
        c.blob("head", (s * 0.033, 1.455, 1.575), (0.026, 0.032, 0.028))
    c.tube("head", [(0, 1.14, 1.85), (0, 1.28, 1.71), (0, 1.40, 1.59)], [(0.08, 0.10), (0.066, 0.085), (0.058, 0.074)])
    c.blob("head", (0, 1.42, 1.565), (0.057, 0.066, 0.062))
    c.blob("head", (0, 1.385, 1.505), (0.042, 0.055, 0.034))
    # The dock of the tail.
    c.tube("tail_1", [(0, -0.70, 1.41), (0, -0.90, 1.29)], [(0.06, 0.06), (0.042, 0.042)])

    mats = materials()
    for s, n in SIDES:
        eye = Part("goz", {"head": 1.0})
        c.ellipsoid(eye, (s * 0.09, 1.175, 1.845), (0.022, 0.03, 0.025), (0.03, 0.03, 0.03))
        c.parts.append(eye)
        ear = Part("deri", {f"ear_{n}": 1.0})
        c.cone(ear, P(s * 0.05, 1.07, 1.975), P(s * 0.085, 1.10, 2.15), 0.046, hexrgb("#bfbab2"), flat=0.6, color_tip=hexrgb("#55514c"))
        c.parts.append(ear)

    rng = random.Random(7)
    # Mane: strands along the crest, falling to the +x side of the neck.
    neck_chain = ["chest", "neck_1", "neck_2", "head"]
    crest = [P(0, 0.50, 1.53), P(0, 0.70, 1.73), P(0, 0.86, 1.88), P(0, 0.98, 1.99), P(0, 1.05, 2.03)]
    for k in range(44):
        u = k / 43
        seg = min(int(u * 4), 3)
        root = crest[seg].lerp(crest[seg + 1], u * 4 - seg) + Vector((rng.uniform(0.0, 0.035), 0, -0.02))
        length = 0.22 + 0.16 * math.sin(math.pi * min(1, u * 1.2)) + rng.uniform(-0.03, 0.03)
        d = D(0.7, -0.15, 0.05).normalized()
        pts = [root]
        for i in range(6):
            g = (i + 1) / 6
            step = d.lerp(D(0.22, -0.2, -1.0).normalized(), smooth(0, 0.45, g)).normalized()
            pts.append(pts[-1] + step * (length / 6) + Vector((0, 0, 0.004 * math.sin(g * 6 + k))))
        part = Part("tuy")
        c.ribbon(part, pts, [0.06 - 0.04 * (i / 6) for i in range(7)], D(1, 0, 0.15), strand_color(rng, hexrgb("#8d8a84"), hexrgb("#d8d4cc")), weights=lambda p: c.chain_weights(neck_chain, p))
        c.parts.append(part)
    for k in range(7):  # forelock
        root = P(rng.uniform(-0.035, 0.035), 1.06, 2.01)
        pts = [root]
        for i in range(5):
            g = (i + 1) / 5
            pts.append(pts[-1] + D(rng.uniform(-0.01, 0.01), 0.05 - 0.01 * g, -0.03 - 0.02 * g))
        part = Part("tuy", {"head": 1.0})
        c.ribbon(part, pts, [0.04 - 0.03 * i / 5 for i in range(6)], D(0, 0.7, 0.7), strand_color(rng, hexrgb("#8d8a84"), hexrgb("#d8d4cc")))
        c.parts.append(part)

    # Tail: strands from the dock, hanging along the tail bones.
    tail_chain = ["tail_1", "tail_2", "tail_3", "tail_4"]
    spine = [P(0, -0.74, 1.40), P(0, -0.90, 1.30), P(0, -0.99, 1.07), P(0, -1.03, 0.82), P(0, -1.04, 0.55), P(0, -1.04, 0.40)]

    def on_spine(u):
        s = u * (len(spine) - 1)
        i = min(int(s), len(spine) - 2)
        return spine[i].lerp(spine[i + 1], s - i)

    for k in range(90):
        a = rng.uniform(-math.pi * 0.85, math.pi * 0.85)  # around the dock, mostly not underneath
        out = D(math.sin(a), 0, math.cos(a))
        start = rng.uniform(0.0, 0.2)
        end = rng.uniform(0.82, 1.0)
        phase = rng.uniform(0, 6.3)
        spread0 = rng.uniform(0.55, 1.0)
        pts = []
        for i in range(10):
            u = start + (end - start) * i / 9
            spread = spread0 * (0.035 + 0.13 * smooth(0.1, 0.8, u))
            p = on_spine(u) + out * spread + D(0.018 * math.sin(u * 9 + phase), 0, 0)
            pts.append(p)
        part = Part("tuy")
        c.ribbon(part, pts, [0.05 - 0.035 * i / 9 for i in range(10)], out, strand_color(rng, hexrgb("#9a968f"), hexrgb("#dedad3")), weights=lambda p: c.chain_weights(tail_chain, p))
        c.parts.append(part)

    # Wings.
    white = hexrgb("#f1f0ec")

    def flight(tip):
        return lambda u, t: mix(white, tip, smooth(0.45, 1.0, u))

    def covert(u, t):
        return mix(hexrgb("#e4e2dc"), white, u)

    def flight_angle(t):  # along elbow, wrist, tip
        return 0.06 + 0.4 * t if t < 0.5 else 0.26 + (t - 0.5) * 2.0

    def edge_angle(t):  # along shoulder, elbow, wrist, tip
        if t < 0.28:
            return -0.1
        return flight_angle((t - 0.28) / 0.72)

    edge = [(0.13, 0.42, 1.50), (0.62, 0.30, 1.62), (1.22, 0.50, 1.66), (1.85, 0.36, 1.64)]
    rows = [
        (2, 3, 10, lambda t: 0.8 + 0.2 * t - 0.35 * max(0.0, (t - 0.7) / 0.3) ** 2, 0.17, lambda t: 0.3 + 0.95 * t, -0.012, flight(hexrgb("#a9b3b8")), 8),
        (1, 2, 13, lambda t: 0.64 + 0.12 * t, 0.16, lambda t: 0.05 + 0.2 * t, -0.006, flight(hexrgb("#c9cdd0")), 8),
        (0, 1, 5, lambda t: 0.36 + 0.24 * t, 0.15, lambda t: -0.15 + 0.15 * t, 0.0, flight(hexrgb("#d6d8d8")), 6),
        (1, 3, 24, lambda t: 0.34 - 0.1 * t, 0.13, flight_angle, 0.016, covert, 5),
        (0, 3, 28, lambda t: 0.2 - 0.05 * t, 0.10, edge_angle, 0.03, covert, 4),
        (0, 3, 32, lambda t: 0.13, 0.08, edge_angle, 0.04, covert, 3),
    ]
    for s, n in SIDES:
        feathered_wing(c, s, [f"wing_1_{n}", f"wing_2_{n}", f"wing_3_{n}"], edge, (0, 0, 1), rows)

    return c.build(mats)


# --- Bozkurt -------------------------------------------------------------------


def kurt_paint(p, n, group):
    x, f, z = p
    grain = noise.noise(Vector((x * 22, f * 22, z * 22))) * 0.05
    c = hexrgb("#8f877b")
    # A dark saddle along the back, cream underneath, tan on the legs.
    c = mix(c, hexrgb("#4b4743"), smooth(0.25, 0.85, n.z) * smooth(0.55, 0.72, z) * (1 - smooth(0.5, 0.62, f)))
    c = mix(c, hexrgb("#dcd3c3"), smooth(-0.15, -0.75, n.z) * (1 - smooth(0.55, 0.3, z) * 0.6))
    c = mix(c, hexrgb("#a48d6c"), smooth(0.42, 0.18, z) * 0.7)
    if f > 0.5:
        # Pale cheeks and throat, a tan muzzle, a black nose; dark lips.
        c = mix(c, hexrgb("#e2d9c9"), smooth(0.25, -0.4, n.z) * smooth(0.55, 0.65, f) * smooth(0.0, 0.03, abs(x)))
        c = mix(c, hexrgb("#9c8466"), smooth(0.68, 0.76, f) * smooth(0.2, 0.7, n.z))
        c = mix(c, hexrgb("#151313"), smooth(0.815, 0.835, f) * smooth(0.77, 0.79, z))
        if group == "jaw":
            c = mix(c, hexrgb("#3a2424"), smooth(0.2, 0.6, n.z))
        elif z < 0.81:
            c = mix(c, hexrgb("#3a2424"), smooth(-0.2, -0.6, n.z) * smooth(0.62, 0.66, f))
    if f < -0.55:
        c = mix(c, hexrgb("#2c2927"), smooth(0.32, 0.22, z))
    return tuple(max(0.0, min(1.0, v + grain)) for v in c)


def kurt():
    c = Creature("kurt", 0.011, {"body": 7000, "jaw": 500}, kurt_paint)
    c.fuzz["body"] = (0.005, 34)

    c.bone("hip", (0, -0.30, 0.66), (0, 0.05, 0.67))
    c.bone("chest", (0, 0.05, 0.67), (0, 0.36, 0.70), "hip")
    c.bone("neck", (0, 0.40, 0.72), (0, 0.55, 0.84), "chest")
    c.bone("head", (0, 0.57, 0.86), (0, 0.84, 0.79), "neck")
    c.bone("jaw", (0, 0.62, 0.80), (0, 0.83, 0.755), "head")
    c.bone("tail_1", (0, -0.40, 0.66), (0, -0.50, 0.55), "hip")
    c.bone("tail_2", (0, -0.50, 0.55), (0, -0.58, 0.40), "tail_1")
    c.bone("tail_3", (0, -0.58, 0.40), (0, -0.62, 0.22), "tail_2")
    for s, n in SIDES:
        c.bone(f"ear_{n}", (s * 0.05, 0.585, 0.92), (s * 0.068, 0.60, 1.01), "head")
        c.bone(f"fl_upper_{n}", (s * 0.09, 0.33, 0.58), (s * 0.085, 0.25, 0.40), "chest")
        c.bone(f"fl_fore_{n}", (s * 0.085, 0.25, 0.40), (s * 0.085, 0.28, 0.12), f"fl_upper_{n}")
        c.bone(f"fl_paw_{n}", (s * 0.085, 0.28, 0.12), (s * 0.085, 0.33, 0.02), f"fl_fore_{n}")
        c.bone(f"hl_thigh_{n}", (s * 0.09, -0.33, 0.62), (s * 0.095, -0.22, 0.40), "hip")
        c.bone(f"hl_shin_{n}", (s * 0.095, -0.22, 0.40), (s * 0.095, -0.38, 0.19), f"hl_thigh_{n}")
        c.bone(f"hl_foot_{n}", (s * 0.095, -0.38, 0.19), (s * 0.095, -0.35, 0.04), f"hl_shin_{n}")
        c.bone(f"hl_paw_{n}", (s * 0.095, -0.35, 0.04), (s * 0.095, -0.30, 0.01), f"hl_foot_{n}")

    c.blob("chest", (0, 0.27, 0.61), (0.135, 0.20, 0.19))
    c.blob("chest", (0, 0.08, 0.63), (0.125, 0.20, 0.155))
    c.blob("hip", (0, -0.13, 0.665), (0.098, 0.17, 0.115))
    c.blob("hip", (0, -0.30, 0.67), (0.115, 0.14, 0.125))
    c.blob("neck", (0, 0.44, 0.73), (0.145, 0.15, 0.175))
    c.blob("chest", (0, 0.40, 0.56), (0.105, 0.11, 0.12))
    c.tube("neck", [(0, 0.38, 0.70), (0, 0.55, 0.83)], [(0.10, 0.14), (0.08, 0.10)])
    c.blob("head", (0, 0.61, 0.865), (0.085, 0.10, 0.075))
    c.tube("head", [(0, 0.66, 0.845), (0, 0.83, 0.797)], [(0.047, 0.05), (0.029, 0.031)])
    c.blob("head", (0, 0.835, 0.80), (0.022, 0.022, 0.018))
    c.tube("jaw", [(0, 0.62, 0.79), (0, 0.815, 0.772)], [(0.044, 0.03), (0.022, 0.014)], group="jaw")
    for s, n in SIDES:
        c.blob("head", (s * 0.055, 0.62, 0.81), (0.055, 0.07, 0.058))
        c.blob("head", (s * 0.032, 0.67, 0.885), (0.03, 0.04, 0.02))
        c.blob("chest", (s * 0.08, 0.30, 0.66), (0.065, 0.11, 0.15), tilt(pitch=0.4))
        c.blob("hip", (s * 0.07, -0.32, 0.60), (0.072, 0.14, 0.14), tilt(pitch=-0.3))
        c.tube(f"fl_upper_{n}", [(s * 0.088, 0.33, 0.58), (s * 0.085, 0.25, 0.40)], [(0.048, 0.06), (0.034, 0.04)])
        c.tube(f"fl_fore_{n}", [(s * 0.085, 0.25, 0.40), (s * 0.085, 0.28, 0.13)], [(0.03, 0.035), (0.02, 0.022)])
        c.blob(f"fl_paw_{n}", (s * 0.085, 0.28, 0.12), (0.022, 0.026, 0.026))
        c.tube(f"fl_paw_{n}", [(s * 0.085, 0.28, 0.12), (s * 0.085, 0.31, 0.035)], [(0.019, 0.021), (0.024, 0.028)])
        c.blob(f"fl_paw_{n}", (s * 0.085, 0.325, 0.022), (0.03, 0.045, 0.022))
        c.blob(f"hl_thigh_{n}", (s * 0.09, -0.29, 0.52), (0.058, 0.11, 0.12), tilt(pitch=0.3))
        c.tube(f"hl_thigh_{n}", [(s * 0.09, -0.33, 0.62), (s * 0.095, -0.22, 0.40)], [(0.06, 0.08), (0.04, 0.05)])
        c.tube(f"hl_shin_{n}", [(s * 0.095, -0.22, 0.40), (s * 0.095, -0.38, 0.19)], [(0.034, 0.05), (0.02, 0.03)])
        c.blob(f"hl_shin_{n}", (s * 0.095, -0.395, 0.19), (0.02, 0.03, 0.025))
        c.tube(f"hl_foot_{n}", [(s * 0.095, -0.38, 0.19), (s * 0.095, -0.35, 0.04)], [(0.019, 0.023), (0.021, 0.025)])
        c.blob(f"hl_paw_{n}", (s * 0.095, -0.335, 0.022), (0.029, 0.044, 0.022))
    c.tube(
        ["tail_1", "tail_2", "tail_3"],
        [(0, -0.39, 0.665), (0, -0.50, 0.55), (0, -0.58, 0.40), (0, -0.625, 0.21)],
        [(0.04, 0.045), (0.06, 0.065), (0.064, 0.07), (0.025, 0.025)],
    )

    mats = materials()
    for s, n in SIDES:
        eye = Part("isik", {"head": 1.0})
        c.ellipsoid(eye, (s * 0.042, 0.70, 0.872), (0.011, 0.014, 0.011), hexrgb("#e8a33a"), rot=tilt(yaw=s * 0.5))
        c.parts.append(eye)
        ear = Part("deri", {f"ear_{n}": 1.0})
        c.cone(ear, P(s * 0.047, 0.585, 0.905), P(s * 0.07, 0.6, 1.015), 0.036, hexrgb("#6e675f"), flat=0.5, color_tip=hexrgb("#2d2a27"))
        c.parts.append(ear)
    return c.build(mats)


# --- Hüma ----------------------------------------------------------------------

GOLD = hexrgb("#e0a83e")
FIRUZE = hexrgb("#33b3a2")
KOKBOYA = hexrgb("#b23a2e")


def huma_paint(p, n, group):
    x, f, z = p
    c = mix(hexrgb("#f1d488"), GOLD, smooth(-0.3, 0.6, n.z))
    c = mix(c, FIRUZE, smooth(0.5, 0.95, n.z) * 0.45 * (1 - smooth(0.25, 0.4, f)))
    if f > 0.3:
        c = mix(c, hexrgb("#f6e2a8"), smooth(0.3, 0.42, f) * 0.6)
    return c


def huma():
    c = Creature("huma", 0.008, {"body": 2600}, huma_paint)
    c.bone("body", (0, -0.15, 1.0), (0, 0.2, 1.0))
    c.bone("neck", (0, 0.2, 1.02), (0, 0.33, 1.09), "body")
    c.bone("head", (0, 0.34, 1.11), (0, 0.46, 1.11), "neck")
    c.bone("crest", (0, 0.36, 1.16), (0, 0.24, 1.30), "head")
    c.bone("tail_1", (0, -0.18, 1.0), (0, -0.5, 0.99), "body")
    c.bone("tail_2", (0, -0.5, 0.99), (0, -0.9, 0.97), "tail_1")
    c.bone("tail_3", (0, -0.9, 0.97), (0, -1.4, 0.95), "tail_2")
    for s, n in SIDES:
        c.bone(f"wing_1_{n}", (s * 0.08, 0.12, 1.05), (s * 0.42, 0.06, 1.09), "body")
        c.bone(f"wing_2_{n}", (s * 0.42, 0.06, 1.09), (s * 0.86, 0.16, 1.11), f"wing_1_{n}")
        c.bone(f"wing_3_{n}", (s * 0.86, 0.16, 1.11), (s * 1.32, 0.04, 1.11), f"wing_2_{n}")
        c.bone(f"leg_{n}", (s * 0.05, -0.02, 0.92), (s * 0.05, -0.14, 0.86), "body")

    c.blob("body", (0, -0.02, 1.0), (0.115, 0.25, 0.115))
    c.blob("body", (0, 0.12, 0.98), (0.105, 0.13, 0.12))
    c.tube("neck", [(0, 0.17, 1.02), (0, 0.34, 1.10)], [(0.06, 0.06), (0.044, 0.044)])
    c.blob("head", (0, 0.37, 1.115), (0.052, 0.062, 0.052))
    c.blob("tail_1", (0, -0.22, 0.995), (0.06, 0.1, 0.045))
    for s, n in SIDES:
        c.blob("body", (s * 0.07, 0.1, 1.04), (0.06, 0.09, 0.05))
        c.tube(
            [f"wing_1_{n}", f"wing_2_{n}", f"wing_3_{n}"],
            [(s * 0.08, 0.12, 1.05), (s * 0.42, 0.06, 1.09), (s * 0.86, 0.16, 1.11), (s * 1.28, 0.05, 1.11)],
            [(0.035, 0.06), (0.024, 0.04), (0.016, 0.03), (0.008, 0.014)],
            side=(0, 0, 1),
        )
        c.tube(f"leg_{n}", [(s * 0.05, -0.02, 0.93), (s * 0.05, -0.13, 0.87)], [(0.02, 0.02), (0.012, 0.012)])

    mats = materials()
    for s, n in SIDES:
        eye = Part("goz", {"head": 1.0})
        c.ellipsoid(eye, (s * 0.038, 0.395, 1.125), (0.011, 0.013, 0.011), (0.03, 0.02, 0.01))
        c.parts.append(eye)
    beak = Part("deri", {"head": 1.0})
    c.cone(beak, P(0, 0.41, 1.112), P(0, 0.505, 1.09), 0.022, hexrgb("#e9d9a6"), flat=0.75, color_tip=hexrgb("#7a5a2a"))
    c.parts.append(beak)

    rng = random.Random(11)
    # Crest: three plumes sweeping back from the crown.
    for k in range(3):
        root = P((k - 1) * 0.012, 0.37, 1.16)
        pts = [root]
        for i in range(8):
            g = (i + 1) / 8
            pts.append(pts[-1] + D((k - 1) * 0.006, -0.03 - 0.01 * g, 0.03 - 0.035 * g))
        part = Part("isik", {"crest": 1.0})
        c.ribbon(part, pts, [0.012 + 0.03 * math.sin(math.pi * i / 8) for i in range(9)], D(0, 0, 1), lambda u: mix(GOLD, KOKBOYA, smooth(0.5, 1, u)))
        c.parts.append(part)

    # Tail: long ribbon plumes over a fan of short feathers.
    tail_chain = ["tail_1", "tail_2", "tail_3"]
    for k in range(7):
        a = (k - 3) / 3
        pts = []
        for i in range(14):
            u = i / 13
            pts.append(P(a * 0.05 + a * 0.16 * u + 0.03 * math.sin(u * 5 + k), -0.2 - 1.3 * u, 1.0 - 0.06 * u + 0.05 * math.sin(u * 4 + k * 0.7)))
        part = Part("isik")
        widths = [0.02 + 0.06 * smooth(0.0, 0.5, i / 13) - 0.05 * smooth(0.85, 1.0, i / 13) for i in range(14)]
        c.ribbon(part, pts, widths, D(0, 0, 1), lambda u: mix(mix(GOLD, FIRUZE, smooth(0.35, 0.7, u)), KOKBOYA, smooth(0.82, 1.0, u)), weights=lambda p: c.chain_weights(tail_chain, p))
        c.parts.append(part)
    for k in range(9):
        a = (k - 4) / 4 * 0.6
        base = P(0, -0.2, 0.99)
        part = Part("tuy", c.chain_weights(tail_chain, base))
        c.feather(part, base, D(math.sin(a), -math.cos(a), 0), D(0, 0, 1), 0.42, 0.1, lambda u: mix(GOLD, KOKBOYA, smooth(0.6, 1, u)))
        c.parts.append(part)

    def flight(u, t):
        return mix(mix(GOLD, KOKBOYA, smooth(0.45, 1.0, u)), FIRUZE, 0.15 * t)

    def covert(u, t):
        return mix(FIRUZE, GOLD, 0.35 * u)

    def flight_angle(t):
        return 0.08 + 0.4 * t if t < 0.5 else 0.28 + (t - 0.5) * 2.0

    def edge_angle(t):
        return -0.1 if t < 0.27 else flight_angle((t - 0.27) / 0.73)

    edge = [(0.08, 0.12, 1.05), (0.42, 0.06, 1.09), (0.86, 0.16, 1.11), (1.32, 0.04, 1.11)]
    rows = [
        (2, 3, 10, lambda t: 0.58 + 0.12 * t - 0.25 * max(0.0, (t - 0.7) / 0.3) ** 2, 0.12, lambda t: 0.3 + 0.95 * t, -0.008, flight, 8),
        (1, 2, 12, lambda t: 0.44 + 0.06 * t, 0.11, lambda t: 0.06 + 0.22 * t, -0.004, flight, 8),
        (1, 3, 20, lambda t: 0.24 - 0.06 * t, 0.09, flight_angle, 0.012, covert, 5),
        (0, 3, 26, lambda t: 0.13, 0.07, edge_angle, 0.024, covert, 4),
    ]
    for s, n in SIDES:
        feathered_wing(c, s, [f"wing_1_{n}", f"wing_2_{n}", f"wing_3_{n}"], edge, (0, 0, 1), rows, mat="isik")
    return c.build(mats)


# --- Ak geyik ----------------------------------------------------------------------


def geyik_paint(p, n, group):
    x, f, z = p
    c = hexrgb("#e9e5dc")
    c = mix(c, hexrgb("#f7f5f0"), smooth(-0.2, -0.8, n.z))
    c = mix(c, hexrgb("#b9b2a6"), smooth(0.35, 0.1, z) * 0.6)
    if z < 0.05:
        c = hexrgb("#35302c")
    if f > 0.85:
        c = mix(c, hexrgb("#2f2a27"), smooth(0.93, 0.97, f))
    if f > 0.6:
        eye = math.hypot(f - 0.79, z - 1.5)
        c = mix(c, hexrgb("#9a9388"), smooth(0.05, 0.02, eye) * smooth(0.03, 0.06, abs(x)))
    return c


def geyik():
    c = Creature("geyik", 0.011, {"body": 7500}, geyik_paint)
    c.bone("hip", (0, -0.32, 0.98), (0, 0.05, 1.0))
    c.bone("chest", (0, 0.05, 1.0), (0, 0.40, 1.05), "hip")
    c.bone("neck_1", (0, 0.46, 1.08), (0, 0.58, 1.28), "chest")
    c.bone("neck_2", (0, 0.58, 1.28), (0, 0.68, 1.45), "neck_1")
    c.bone("head", (0, 0.70, 1.50), (0, 0.96, 1.38), "neck_2")
    c.bone("tail", (0, -0.47, 1.03), (0, -0.55, 0.93), "hip")
    for s, n in SIDES:
        c.bone(f"ear_{n}", (s * 0.055, 0.71, 1.56), (s * 0.17, 0.68, 1.62), "head")
        c.bone(f"fl_upper_{n}", (s * 0.11, 0.48, 0.88), (s * 0.11, 0.40, 0.66), "chest")
        c.bone(f"fl_fore_{n}", (s * 0.11, 0.40, 0.66), (s * 0.11, 0.44, 0.38), f"fl_upper_{n}")
        c.bone(f"fl_cannon_{n}", (s * 0.11, 0.44, 0.38), (s * 0.11, 0.44, 0.11), f"fl_fore_{n}")
        c.bone(f"fl_hoof_{n}", (s * 0.11, 0.44, 0.11), (s * 0.11, 0.47, 0.02), f"fl_cannon_{n}")
        c.bone(f"hl_thigh_{n}", (s * 0.11, -0.36, 0.92), (s * 0.11, -0.22, 0.64), "hip")
        c.bone(f"hl_gaskin_{n}", (s * 0.11, -0.22, 0.64), (s * 0.11, -0.46, 0.40), f"hl_thigh_{n}")
        c.bone(f"hl_cannon_{n}", (s * 0.11, -0.46, 0.40), (s * 0.11, -0.44, 0.11), f"hl_gaskin_{n}")
        c.bone(f"hl_hoof_{n}", (s * 0.11, -0.44, 0.11), (s * 0.11, -0.41, 0.02), f"hl_cannon_{n}")

    c.blob("chest", (0, 0.17, 0.93), (0.18, 0.30, 0.21))
    c.blob("hip", (0, -0.2, 0.97), (0.17, 0.25, 0.18))
    c.blob("chest", (0, 0.43, 0.91), (0.145, 0.12, 0.17), tilt(pitch=0.3))
    c.blob("chest", (0, 0.32, 1.12), (0.08, 0.16, 0.08))
    c.tube(
        ["neck_1", "neck_1", "neck_2"],
        [(0, 0.42, 0.98), (0, 0.52, 1.17), (0, 0.61, 1.33), (0, 0.69, 1.47)],
        [(0.10, 0.18), (0.08, 0.12), (0.065, 0.09), (0.058, 0.075)],
    )
    c.blob("head", (0, 0.735, 1.49), (0.068, 0.085, 0.072))
    c.tube("head", [(0, 0.76, 1.47), (0, 0.95, 1.38)], [(0.056, 0.058), (0.03, 0.034)])
    c.blob("head", (0, 0.955, 1.37), (0.033, 0.038, 0.034))
    for s, n in SIDES:
        c.blob("head", (s * 0.045, 0.76, 1.44), (0.04, 0.08, 0.05))
        c.blob("hip", (s * 0.08, -0.34, 0.97), (0.095, 0.18, 0.2), tilt(pitch=-0.2))
        c.blob("chest", (s * 0.1, 0.40, 0.96), (0.07, 0.12, 0.17), tilt(pitch=0.4))
        c.tube(f"fl_upper_{n}", [(s * 0.11, 0.48, 0.88), (s * 0.11, 0.40, 0.66)], [(0.06, 0.075), (0.045, 0.05)])
        c.tube(f"fl_fore_{n}", [(s * 0.11, 0.40, 0.66), (s * 0.11, 0.44, 0.40)], [(0.04, 0.045), (0.025, 0.028)])
        c.blob(f"fl_cannon_{n}", (s * 0.11, 0.443, 0.38), (0.026, 0.03, 0.035))
        c.tube(f"fl_cannon_{n}", [(s * 0.11, 0.44, 0.37), (s * 0.11, 0.44, 0.12)], [(0.019, 0.025), (0.018, 0.023)])
        c.tube(f"fl_hoof_{n}", [(s * 0.11, 0.44, 0.11), (s * 0.11, 0.465, 0.04)], [(0.022, 0.024), (0.026, 0.03)])
        c.blob(f"fl_hoof_{n}", (s * 0.11, 0.47, 0.025), (0.03, 0.042, 0.026))
        c.blob(f"hl_thigh_{n}", (s * 0.11, -0.3, 0.8), (0.075, 0.13, 0.16), tilt(pitch=0.35))
        c.tube(f"hl_gaskin_{n}", [(s * 0.11, -0.22, 0.64), (s * 0.11, -0.46, 0.41)], [(0.05, 0.07), (0.025, 0.04)])
        c.blob(f"hl_gaskin_{n}", (s * 0.11, -0.48, 0.41), (0.024, 0.04, 0.03))
        c.tube(f"hl_cannon_{n}", [(s * 0.11, -0.46, 0.39), (s * 0.11, -0.44, 0.12)], [(0.019, 0.026), (0.018, 0.023)])
        c.tube(f"hl_hoof_{n}", [(s * 0.11, -0.44, 0.11), (s * 0.11, -0.415, 0.04)], [(0.022, 0.024), (0.026, 0.03)])
        c.blob(f"hl_hoof_{n}", (s * 0.11, -0.41, 0.025), (0.03, 0.042, 0.026))
    c.tube("tail", [(0, -0.46, 1.04), (0, -0.55, 0.93)], [(0.04, 0.03), (0.03, 0.02)])

    mats = materials()
    for s, n in SIDES:
        eye = Part("goz", {"head": 1.0})
        c.ellipsoid(eye, (s * 0.058, 0.79, 1.50), (0.016, 0.02, 0.017), (0.03, 0.03, 0.03))
        c.parts.append(eye)
        ear = Part("deri", {f"ear_{n}": 1.0})
        c.cone(ear, P(s * 0.05, 0.71, 1.555), P(s * 0.19, 0.67, 1.63), 0.05, hexrgb("#ddd7cc"), flat=0.42, color_tip=hexrgb("#8a8278"))
        c.parts.append(ear)
        # Antlers: a beam sweeping up and out, with tines forward.
        bone_w = {"head": 1.0}
        pale = lambda u: mix(hexrgb("#d8c8a0"), hexrgb("#fff1c8"), u)  # noqa: E731
        beam = [P(s * 0.04, 0.725, 1.57), P(s * 0.1, 0.70, 1.70), P(s * 0.17, 0.65, 1.86), P(s * 0.21, 0.62, 2.0), P(s * 0.2, 0.65, 2.13), P(s * 0.16, 0.70, 2.2)]
        part = Part("isik", bone_w)
        c.tube_piece(part, beam, [0.022, 0.019, 0.016, 0.013, 0.01, 0.005], pale, sides=6)
        c.parts.append(part)
        for a, b in (
            ((0.07, 0.72, 1.63), (0.09, 0.84, 1.70)),
            ((0.13, 0.68, 1.77), (0.16, 0.80, 1.90)),
            ((0.19, 0.635, 1.94), (0.27, 0.70, 2.06)),
            ((0.21, 0.625, 2.04), (0.29, 0.58, 2.16)),
        ):
            part = Part("isik", bone_w)
            a, b = P(s * a[0], a[1], a[2]), P(s * b[0], b[1], b[2])
            c.tube_piece(part, [a, a.lerp(b, 0.5) + Vector((0, 0, 0.015)), b], [0.012, 0.009, 0.004], pale, sides=5)
            c.parts.append(part)
    return c.build(mats)


# --- Tepegöz -------------------------------------------------------------------------


def tepegoz_paint(p, n, group):
    x, f, z = p
    grain = noise.noise(Vector((x * 9, f * 9, z * 9))) * 0.04
    c = mix(hexrgb("#8a7f68"), hexrgb("#5f5a4b"), smooth(-0.2, 0.8, n.z) * 0.6)
    if group == "kilt":
        stripe = 0.5 + 0.5 * math.sin(z * 60 + noise.noise(Vector((x * 6, f * 6, 0))) * 4)
        c = mix(hexrgb("#4a3626"), hexrgb("#6b5038"), stripe)
    if group == "jaw":
        c = mix(c, hexrgb("#4b2a24"), smooth(0.3, 0.7, n.z))
    elif z > 1.65 and f > 0.1:
        c = mix(c, hexrgb("#4b2a24"), smooth(-0.3, -0.7, n.z) * smooth(1.74, 1.77, z) * smooth(0.13, 0.17, f))
    if z > 1.83 and f > 0.12:
        # The socket round the one eye.
        d = math.hypot(x, z - 1.89)
        c = mix(c, hexrgb("#3a3128"), smooth(0.08, 0.05, d))
    if z < 0.09:
        c = mix(c, hexrgb("#4d463a"), 0.6)
    return tuple(max(0.0, min(1.0, v + grain)) for v in c)


def tepegoz():
    c = Creature("tepegoz", 0.014, {"body": 9000, "jaw": 600, "kilt": 1600}, tepegoz_paint)
    c.fuzz["body"] = (0.007, 9)
    c.bone("pelvis", (0, 0, 0.98), (0, 0, 1.15))
    c.bone("spine", (0, 0, 1.15), (0, 0.02, 1.42), "pelvis")
    c.bone("chest", (0, 0.02, 1.42), (0, 0.02, 1.62), "spine")
    c.bone("neck", (0, 0.04, 1.64), (0, 0.07, 1.74), "chest")
    c.bone("head", (0, 0.07, 1.74), (0, 0.09, 1.98), "neck")
    c.bone("jaw", (0, 0.06, 1.76), (0, 0.17, 1.70), "head")
    for s, n in SIDES:
        c.bone(f"arm_{n}", (s * 0.28, 0, 1.56), (s * 0.36, -0.02, 1.20), "chest")
        c.bone(f"fore_{n}", (s * 0.36, -0.02, 1.20), (s * 0.40, 0.05, 0.88), f"arm_{n}")
        c.bone(f"hand_{n}", (s * 0.40, 0.05, 0.88), (s * 0.41, 0.07, 0.74), f"fore_{n}")
        c.bone(f"thigh_{n}", (s * 0.12, 0, 0.98), (s * 0.14, 0.03, 0.54), "pelvis")
        c.bone(f"shin_{n}", (s * 0.14, 0.03, 0.54), (s * 0.14, -0.01, 0.10), f"thigh_{n}")
        c.bone(f"foot_{n}", (s * 0.14, -0.01, 0.10), (s * 0.14, 0.16, 0.03), f"shin_{n}")
    c.bone("club", (0.41, 0.07, 0.80), (0.45, 0.24, 0.10), "hand_r")

    c.blob("pelvis", (0, 0, 1.0), (0.19, 0.13, 0.13))
    c.blob("spine", (0, 0.07, 1.2), (0.21, 0.18, 0.21))
    c.blob("chest", (0, 0.02, 1.46), (0.25, 0.16, 0.19))
    c.blob("chest", (0, -0.04, 1.60), (0.19, 0.11, 0.09))
    c.tube("neck", [(0, 0.03, 1.60), (0, 0.07, 1.77)], [(0.1, 0.09), (0.085, 0.08)])
    c.blob("head", (0, 0.07, 1.86), (0.12, 0.13, 0.14))
    c.blob("head", (0, 0.165, 1.935), (0.1, 0.045, 0.035))
    c.blob("head", (0, 0.2, 1.81), (0.035, 0.035, 0.03))
    c.tube("jaw", [(0, 0.08, 1.755), (0, 0.17, 1.725)], [(0.1, 0.05), (0.068, 0.04)], group="jaw")
    c.blob("jaw", (0, 0.16, 1.72), (0.06, 0.04, 0.04), group="jaw")
    c.blob("pelvis", (0, 0.01, 0.88), (0.235, 0.175, 0.16), group="kilt")
    c.blob("pelvis", (0, 0.14, 0.76), (0.12, 0.045, 0.14), group="kilt")
    c.blob("pelvis", (0, -0.13, 0.78), (0.14, 0.045, 0.14), group="kilt")
    for s, n in SIDES:
        c.blob("chest", (s * 0.11, 0.1, 1.48), (0.11, 0.07, 0.09))
        c.blob("head", (s * 0.075, 0.13, 1.80), (0.05, 0.05, 0.05))
        c.blob("head", (s * 0.125, 0.05, 1.84), (0.02, 0.035, 0.045))
        c.blob(f"arm_{n}", (s * 0.29, 0, 1.54), (0.1, 0.1, 0.11))
        c.tube(f"arm_{n}", [(s * 0.29, 0, 1.54), (s * 0.36, -0.02, 1.20)], [(0.085, 0.09), (0.065, 0.07)])
        c.blob(f"arm_{n}", (s * 0.33, 0.04, 1.38), (0.06, 0.065, 0.11))
        c.tube(f"fore_{n}", [(s * 0.36, -0.02, 1.20), (s * 0.40, 0.05, 0.88)], [(0.07, 0.065), (0.045, 0.04)])
        c.blob(f"fore_{n}", (s * 0.375, 0.02, 1.1), (0.065, 0.06, 0.1))
        c.blob(f"hand_{n}", (s * 0.41, 0.07, 0.80), (0.065, 0.075, 0.09))
        c.tube(f"thigh_{n}", [(s * 0.12, 0, 0.98), (s * 0.14, 0.03, 0.54)], [(0.12, 0.13), (0.075, 0.08)])
        c.blob(f"shin_{n}", (s * 0.14, 0.05, 0.53), (0.075, 0.07, 0.07))
        c.tube(f"shin_{n}", [(s * 0.14, 0.03, 0.54), (s * 0.14, -0.01, 0.12)], [(0.07, 0.08), (0.05, 0.055)])
        c.blob(f"shin_{n}", (s * 0.14, -0.04, 0.4), (0.06, 0.07, 0.11))
        c.blob(f"foot_{n}", (s * 0.14, 0.06, 0.05), (0.07, 0.14, 0.05))

    mats = materials()
    eye = Part("isik", {"head": 1.0})
    c.ellipsoid(eye, (0, 0.185, 1.89), (0.048, 0.03, 0.042), hexrgb("#ffb347"))
    c.parts.append(eye)
    pupil = Part("goz", {"head": 1.0})
    c.ellipsoid(pupil, (0, 0.212, 1.89), (0.012, 0.006, 0.03), (0.02, 0.01, 0.01))
    c.parts.append(pupil)
    for s, _ in SIDES:
        tusk = Part("deri", {"jaw": 1.0})
        c.cone(tusk, P(s * 0.05, 0.165, 1.735), P(s * 0.06, 0.18, 1.8), 0.013, hexrgb("#d9cfb2"))
        c.parts.append(tusk)
    club = Part("deri", {"club": 1.0})
    wood = lambda u: mix(hexrgb("#5a4028"), hexrgb("#3e2b1a"), u)  # noqa: E731
    c.tube_piece(club, [P(0.41, 0.06, 0.95), P(0.42, 0.1, 0.80), P(0.43, 0.16, 0.55), P(0.445, 0.21, 0.30), P(0.45, 0.24, 0.10)], [0.03, 0.035, 0.055, 0.085, 0.07], wood, sides=8)
    c.parts.append(club)
    return c.build(mats)


def cast():
    """The four who share karakterler.glb."""
    for build in (kurt, huma, geyik, tepegoz):
        build()
