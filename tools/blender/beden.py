"""Skinned bodies for the creatures of Yazıt Yolu (see yazit.py).

A body is sculpted from metaball ellipsoids, each owned by one bone of the
creature's skeleton. The metaballs are polygonised, decimated and skinned:
a vertex takes its bone weights from the field strength of the ellipsoids
around it, so a joint bends as smoothly as its flesh blends. Hair, feathers,
ears and eyes are separate pieces with weights of their own.

Everything is modelled in "creature space", in metres: x to the side, f
forward, z up, standing on z = 0. P() turns that into Blender axes
(x, -f, z); the glTF export turns Blender -Y into three.js +Z, so every
creature faces +Z on the page.
"""

import math

import bmesh
import bpy
from mathutils import Matrix, Quaternion, Vector, noise

# Blender's metaball field is s * (1 - d^2/r^2)^3 for each element, and the
# surface sits where the fields add up to the threshold.
STIFF = 2.0
THRESH = 0.6
# How far out a lone element's surface lies, as a share of its radius.
ISO = math.sqrt(1 - (THRESH / STIFF) ** (1 / 3))
# Tubes are rows of elements this far apart (a share of their along-axis
# half-length); neighbouring fields add up, which swells the row.
SPACING = 0.4


def _row_reach(delta, offset):
    """Iso distance of an endless row of unit elements `delta` apart."""

    def field(rho):
        return sum(STIFF * max(0.0, 1 - rho * rho - (k * delta + offset) ** 2) ** 3 for k in range(-80, 81))

    lo, hi = 0.0, 1.0
    for _ in range(60):
        mid = (lo + hi) / 2
        lo, hi = (mid, hi) if field(mid) > THRESH else (lo, mid)
    return lo


def _row_gain():
    """How much a row swells compared with one element alone."""
    g = 1.0
    for _ in range(50):
        delta = SPACING * ISO * g
        g = (_row_reach(delta, 0) + _row_reach(delta, delta / 2)) / 2 / ISO
    return g


GAIN = _row_gain()


# An optional reshaping of creature space, (x, f, z) -> (x, f, z), applied
# to every point (not to directions): a quick way to lengthen legs or
# shorten a back without retyping every coordinate.
WARP = None


def P(x, f, z):
    """A point in creature space (side, forward, up), in Blender axes."""
    if WARP:
        x, f, z = WARP(x, f, z)
    return Vector((x, -f, z))


def D(x, f, z):
    """A direction in creature space, in Blender axes."""
    return Vector((x, -f, z))


def tilt(pitch=0.0, yaw=0.0, roll=0.0):
    """A rotation in creature terms: pitch lifts the front, yaw turns it
    towards +x, roll lowers the +x side."""
    return Quaternion((0, 0, 1), yaw) @ Quaternion((1, 0, 0), -pitch) @ Quaternion((0, 1, 0), roll)


def smooth(e0, e1, x):
    t = max(0.0, min(1.0, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    return tuple(x + (y - x) * t for x, y in zip(a, b))


def hexrgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i : i + 2], 16) / 255 for i in (0, 2, 4))


def _linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


class Elem:
    """One metaball ellipsoid: `semis` are the half-axes it would have alone."""

    __slots__ = ("co", "rot", "owner", "neg", "r", "size", "imat", "reach2")

    def __init__(self, co, semis, rot, owner, neg=False):
        self.co = co
        self.rot = rot
        self.owner = owner
        self.neg = neg
        self.r = max(semis) / ISO
        self.size = Vector([s / (ISO * self.r) for s in semis])
        self.imat = rot.to_matrix().inverted()
        self.reach2 = (self.r * max(self.size)) ** 2

    def field(self, p):
        d = p - self.co
        if d.length_squared >= self.reach2:
            return 0.0
        d = self.imat @ d
        k = 1 - ((d.x / self.size.x) ** 2 + (d.y / self.size.y) ** 2 + (d.z / self.size.z) ** 2) / (self.r * self.r)
        return STIFF * k * k * k if k > 0 else 0.0


class Part:
    """A piece outside the metaballs: verts, faces, colours and weights."""

    def __init__(self, mat, weights=None):
        self.mat = mat
        self.verts = []
        self.faces = []
        self.colors = []
        # A {bone: weight} for every vertex, or None to use `per_vertex`.
        self.weights = weights
        self.per_vertex = []

    def vert(self, co, color, weights=None):
        self.verts.append(co)
        self.colors.append(color)
        if weights is not None:
            self.per_vertex.append(weights)
        return len(self.verts) - 1


class Creature:
    def __init__(self, name, resolution, faces, paint, sharp=2.0):
        self.name = name
        self.resolution = resolution
        self.faces = faces  # target triangles per metaball group
        self.paint = paint  # (p, n, group) -> sRGB, in creature space
        self.sharp = sharp  # >1 narrows the blend between bones at joints
        self.bones = {}
        self.groups = {}
        self.fuzz = {}
        self.parts = []

    # --- skeleton ---------------------------------------------------------

    def bone(self, name, head, tail, parent=None):
        self.bones[name] = (P(*head), P(*tail), parent)

    def chain_weights(self, names, p, blend=0.3):
        """Weights for point `p` (Blender) along a chain of bones."""
        best = None
        for i, n in enumerate(names):
            a, b, _ = self.bones[n]
            ab = b - a
            t = max(0.0, min(1.0, (p - a).dot(ab) / ab.length_squared))
            d = (a + ab * t - p).length
            if best is None or d < best[0]:
                best = (d, i, t)
        _, i, t = best
        if t < blend and i > 0:
            k = 0.5 + 0.5 * smooth(0, 1, t / blend)
            return {names[i]: k, names[i - 1]: 1 - k}
        if t > 1 - blend and i < len(names) - 1:
            k = 0.5 + 0.5 * smooth(0, 1, (1 - t) / blend)
            return {names[i]: k, names[i + 1]: 1 - k}
        return {names[i]: 1.0}

    # --- sculpting ----------------------------------------------------------

    def blob(self, owner, c, semis, rot=None, group="body", neg=False):
        """An ellipsoid at `c` with half-axes `semis` (side, forward, up)."""
        self.groups.setdefault(group, []).append(Elem(P(*c), semis, rot or Quaternion(), owner, neg))

    def tube(self, owner, pts, semis, group="body", side=(1, 0, 0)):
        """A tapering limb through `pts`. `semis` gives two half-widths per
        point: along `side`, and across both the limb and `side`. `owner`
        is one bone, or one per segment."""
        pts = [P(*p) for p in pts]
        side = D(*side)
        owners = list(owner) if isinstance(owner, (list, tuple)) else [owner] * (len(pts) - 1)
        lengths = [(b - a).length for a, b in zip(pts, pts[1:])]
        total = sum(lengths)
        s = 0.0
        while True:
            acc = 0.0
            i = 0
            while i < len(lengths) - 1 and s > acc + lengths[i]:
                acc += lengths[i]
                i += 1
            t = min(1.0, (s - acc) / lengths[i]) if lengths[i] else 0.0
            pos = pts[i].lerp(pts[i + 1], t)
            a = semis[i][0] + (semis[i + 1][0] - semis[i][0]) * t
            c = semis[i][1] + (semis[i + 1][1] - semis[i][1]) * t
            y = (pts[i + 1] - pts[i]).normalized()
            x = side - y * side.dot(y)
            if x.length < 1e-6:
                x = y.orthogonal()
            x.normalize()
            z = x.cross(y)
            rot = Matrix((x, y, z)).transposed().to_quaternion()
            b = 0.7 * min(a, c)
            self.groups.setdefault(group, []).append(Elem(pos, (a / GAIN, b / GAIN, c / GAIN), rot, owners[i]))
            if s >= total:
                break
            s = min(total, s + SPACING * b)

    # --- pieces -----------------------------------------------------------

    def ribbon(self, part, pts, widths, up, color, weights=None, ridge=0.25):
        """A flat strand (hair, plume) through `pts` (Blender), facing `up`."""
        rows = []
        for i, p in enumerate(pts):
            t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
            s = t.cross(up)
            if s.length < 1e-6:
                s = t.orthogonal()
            s = s.normalized() * widths[i] / 2
            n = s.cross(t).normalized()
            w = weights(p) if weights else None
            c = color(i / (len(pts) - 1))
            rows.append(
                (
                    part.vert(p - s, c, w),
                    part.vert(p + n * widths[i] * ridge, c, w),
                    part.vert(p + s, c, w),
                )
            )
        for r0, r1 in zip(rows, rows[1:]):
            part.faces.append((r0[0], r0[1], r1[1], r1[0]))
            part.faces.append((r0[1], r0[2], r1[2], r1[1]))

    def feather(self, part, base, d, up, length, width, color, asym=0.5, curl=0.05, rows=10):
        """A vane: narrow at the quill, full in the middle, round at the tip."""
        d = d.normalized()
        lat = d.cross(up).normalized()
        up = lat.cross(d).normalized()
        grid = []
        for i in range(rows + 1):
            u = i / rows
            c = base + d * (length * u) - up * (curl * length * u * u)
            if u < 0.18:
                w = 0.3 + 0.7 * smooth(0, 0.18, u)
            elif u < 0.68:
                w = 1.0
            else:
                w = math.sqrt(max(0.0, 1 - ((u - 0.68) / 0.32) ** 2)) ** 0.8
            hw = width * 0.5 * w
            col = color(u)
            grid.append(
                (
                    part.vert(c - lat * hw * 2 * asym - up * hw * 0.15, col),
                    part.vert(c + up * width * 0.015, col),
                    part.vert(c + lat * hw * 2 * (1 - asym) - up * hw * 0.15, col),
                )
            )
        for r0, r1 in zip(grid, grid[1:]):
            part.faces.append((r0[0], r0[1], r1[1], r1[0]))
            part.faces.append((r0[1], r0[2], r1[2], r1[1]))

    def ellipsoid(self, part, c, semis, color, rot=None, segments=12, rings=8):
        """A closed ellipsoid piece (eyes, beads), centre `c` (creature space)."""
        rot = (rot or Quaternion()).to_matrix()
        centre = P(*c)
        top = part.vert(centre + rot @ Vector((0, 0, semis[2])), color)
        ring_ids = []
        for j in range(1, rings):
            v = math.pi * j / rings
            ring = []
            for i in range(segments):
                u = 2 * math.pi * i / segments
                local = Vector((math.sin(v) * math.cos(u) * semis[0], math.sin(v) * math.sin(u) * semis[1], math.cos(v) * semis[2]))
                ring.append(part.vert(centre + rot @ local, color))
            ring_ids.append(ring)
        bottom = part.vert(centre + rot @ Vector((0, 0, -semis[2])), color)
        for i in range(segments):
            j = (i + 1) % segments
            part.faces.append((top, ring_ids[0][i], ring_ids[0][j]))
            part.faces.append((bottom, ring_ids[-1][j], ring_ids[-1][i]))
        for r0, r1 in zip(ring_ids, ring_ids[1:]):
            for i in range(segments):
                j = (i + 1) % segments
                part.faces.append((r0[i], r1[i], r1[j], r0[j]))

    def cone(self, part, base, tip, radius, color, flat=1.0, segments=8, color_tip=None):
        """A pointed cone (ears, horns, beaks), Blender coordinates; `flat`
        squashes it across its sideways axis."""
        axis = (tip - base).normalized()
        side = axis.orthogonal().normalized()
        if abs(axis.x) < 0.9:
            side = Vector((1, 0, 0)) - axis * axis.x
            side.normalize()
        other = axis.cross(side)
        ring = []
        for i in range(segments):
            u = 2 * math.pi * i / segments
            ring.append(part.vert(base + side * math.cos(u) * radius * flat + other * math.sin(u) * radius, color))
        apex = part.vert(tip, color_tip or color)
        centre = part.vert(base - axis * radius * 0.3, color)
        for i in range(segments):
            j = (i + 1) % segments
            part.faces.append((ring[i], ring[j], apex))
            part.faces.append((ring[j], ring[i], centre))

    def tube_piece(self, part, pts, radii, color, sides=6, cap=True):
        """A closed tube through `pts` (Blender): branches, clubs, antlers."""
        rings = []
        prev_side = None
        for i, p in enumerate(pts):
            t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
            side = prev_side - t * prev_side.dot(t) if prev_side is not None else t.orthogonal()
            if side.length < 1e-6:
                side = t.orthogonal()
            side.normalize()
            prev_side = side
            other = t.cross(side)
            col = color(i / (len(pts) - 1))
            rings.append(
                [part.vert(p + (side * math.cos(2 * math.pi * k / sides) + other * math.sin(2 * math.pi * k / sides)) * radii[i], col) for k in range(sides)]
            )
        for r0, r1 in zip(rings, rings[1:]):
            for k in range(sides):
                j = (k + 1) % sides
                part.faces.append((r0[k], r0[j], r1[j], r1[k]))
        if cap:
            part.faces.append(tuple(reversed(rings[0])))
            part.faces.append(tuple(rings[-1]))

    # --- building -----------------------------------------------------------

    def _polygonise(self, group, elems):
        name = f"{self.name}{group}mb".replace(".", "").replace("_", "")
        mb = bpy.data.metaballs.new(name)
        mb.resolution = self.resolution
        mb.render_resolution = self.resolution
        mb.threshold = THRESH
        for e in elems:
            el = mb.elements.new(type="ELLIPSOID")
            el.co = e.co
            el.radius = e.r
            el.stiffness = STIFF
            el.size_x, el.size_y, el.size_z = e.size
            el.rotation = e.rot
            el.use_negative = e.neg
        obj = bpy.data.objects.new(name, mb)
        bpy.context.collection.objects.link(obj)
        dg = bpy.context.evaluated_depsgraph_get()
        mesh = bpy.data.meshes.new_from_object(obj.evaluated_get(dg))
        bpy.data.objects.remove(obj)
        bpy.data.metaballs.remove(mb)

        tris = sum(len(p.vertices) - 2 for p in mesh.polygons)
        target = self.faces.get(group, 6000)
        if tris > target:
            tmp = bpy.data.objects.new(name + "d", mesh)
            bpy.context.collection.objects.link(tmp)
            dec = tmp.modifiers.new("dec", "DECIMATE")
            dec.ratio = target / tris
            dec.use_collapse_triangulate = True
            dg = bpy.context.evaluated_depsgraph_get()
            out = bpy.data.meshes.new_from_object(tmp.evaluated_get(dg))
            bpy.data.objects.remove(tmp)
            bpy.data.meshes.remove(mesh)
            mesh = out
        return mesh

    def _field_weights(self, p, elems):
        acc = {}
        for e in elems:
            if e.neg:
                continue
            f = e.field(p)
            if f > 0:
                acc[e.owner] = acc.get(e.owner, 0.0) + f ** self.sharp
        if not acc:
            e = min((e for e in elems if not e.neg), key=lambda e: (e.co - p).length)
            return {e.owner: 1.0}
        top = sorted(acc.items(), key=lambda kv: -kv[1])[:3]
        total = sum(w for _, w in top)
        out = {n: w / total for n, w in top if w / total > 0.02}
        total = sum(out.values())
        return {n: w / total for n, w in out.items()}

    def build(self, mats):
        """Make `<name>_rig` (armature) with the skinned mesh `<name>` under
        it; `mats` is an ordered {slot name: material}."""
        slots = list(mats)
        arm_data = bpy.data.armatures.new(self.name + "_rig")
        arm = bpy.data.objects.new(self.name + "_rig", arm_data)
        bpy.context.collection.objects.link(arm)
        bpy.context.view_layer.objects.active = arm
        bpy.ops.object.mode_set(mode="EDIT")
        for n, (h, t, parent) in self.bones.items():
            eb = arm_data.edit_bones.new(n)
            eb.head = h
            eb.tail = t
            if parent:
                eb.parent = arm_data.edit_bones[parent]
        bpy.ops.object.mode_set(mode="OBJECT")
        index = {n: i for i, n in enumerate(self.bones)}

        bm = bmesh.new()
        deform = bm.verts.layers.deform.verify()
        color = bm.verts.layers.float_color.new("Col")

        def creature(v):
            return Vector((v.x, -v.y, v.z))

        def set_vert(v, weights, rgb):
            for n, w in weights.items():
                v[deform][index[n]] = w
            v[color] = (_linear(rgb[0]), _linear(rgb[1]), _linear(rgb[2]), 1.0)

        for group, elems in self.groups.items():
            mesh = self._polygonise(group, elems)
            if group in self.fuzz:
                amp, scale = self.fuzz[group]
                mesh.calc_loop_triangles()
                for v in mesh.vertices:
                    v.co += v.normal * amp * noise.noise(v.co * scale)
            first_v = len(bm.verts)
            first_f = len(bm.faces)
            bm.from_mesh(mesh)
            bpy.data.meshes.remove(mesh)
            bm.verts.ensure_lookup_table()
            bm.faces.ensure_lookup_table()
            bm.normal_update()
            slot = slots.index("deri")
            for f in bm.faces[first_f:]:
                f.material_index = slot
                f.smooth = True
            for v in bm.verts[first_v:]:
                set_vert(v, self._field_weights(v.co, elems), self.paint(creature(v.co), creature(v.normal), group))

        for part in self.parts:
            verts = []
            for i, co in enumerate(part.verts):
                v = bm.verts.new(co)
                set_vert(v, part.weights if part.weights is not None else part.per_vertex[i], part.colors[i])
                verts.append(v)
            slot = slots.index(part.mat)
            for face in part.faces:
                try:
                    f = bm.faces.new([verts[i] for i in face])
                except ValueError:
                    continue  # a duplicate face where a strand tapers to a point
                f.material_index = slot
                f.smooth = True

        mesh = bpy.data.meshes.new(self.name)
        bm.to_mesh(mesh)
        bm.free()
        for n in slots:
            mesh.materials.append(mats[n])
        attr = mesh.color_attributes.get("Col")
        if attr is not None:
            mesh.color_attributes.active_color = attr
            mesh.color_attributes.render_color_index = list(mesh.color_attributes).index(attr)
        obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.collection.objects.link(obj)
        for n in self.bones:
            obj.vertex_groups.new(name=n)
        obj.parent = arm
        mod = obj.modifiers.new("rig", "ARMATURE")
        mod.object = arm
        tris = sum(len(p.vertices) - 2 for p in mesh.polygons)
        print(f"beden.py: {self.name}: {len(mesh.vertices)} vertices, {tris} triangles, {len(self.bones)} bones")
        return arm, obj


def feathered_wing(c, side, bones, edge, up, rows, mat="tuy"):
    """Feathers along a wing's leading edge `edge` (shoulder, elbow, wrist,
    tip; creature space, right wing) for `side` = 1 (right) or -1 (left).
    `rows` lists (from, to, count, length(t), width, angle(t), lift,
    color(u, t), segments): feathers from edge point `from` to `to`; an
    angle of 0 points a feather backwards, pi/2 straight out."""
    pts = [P(x * side, f, z) for x, f, z in edge]

    def along(a, b, t):
        # Arc-length position between edge points a and b.
        seg = [(pts[i], pts[i + 1]) for i in range(a, b)]
        lengths = [(q - p).length for p, q in seg]
        s = t * sum(lengths)
        for (p, q), L in zip(seg, lengths):
            if s <= L:
                return p.lerp(q, s / L if L else 0)
            s -= L
        return seg[-1][1].copy()

    up = D(up[0] * side, up[1], up[2]).normalized()
    stack = 0.0
    for first, last, count, length, width, angle, lift, color, segs in rows:
        for k in range(count):
            t = k / max(1, count - 1)
            base = along(first, last, t) + up * (lift + stack)
            stack += 0.0004
            a = angle(t)
            d = D(math.sin(a) * side, -math.cos(a), 0)
            part = Part(mat, c.chain_weights(bones, base))
            c.feather(part, base, d, up, length(t), width, lambda u, t=t: color(u, t), asym=0.42, rows=segs)
            c.parts.append(part)
