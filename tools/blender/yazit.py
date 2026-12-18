"""Yazıt Yolu: build the 3D inscription stone and Orkhon letters.

Run headless from the repository root:

    blender --background --factory-startup --python tools/blender/yazit.py

Writes public/yazit/yazit.glb with these nodes:
  - stele:   a hewn stone slab, front face towards +Z (three.js axes),
             standing on its base, 3 units tall;
  - base:    the low stone block it stands on;
  - rune_<hex>: one bevelled letter per Orkhon code point the site uses,
             centred on its origin, facing +Z, about 1 unit tall;
  - sep:     the two-dot word separator of the inscriptions;
  - tulpar_rig: the winged horse's skeleton, with the skinned mesh
             `tulpar` under it (canlilar.py): standing on the origin,
             facing +Z, about 2.6 m nose to tail, wings spread.

and public/yazit/karakterler.glb with kurt_rig, huma_rig, geyik_rig and
tepegoz_rig (canlilar.py): Bozkurt, Hüma, Ak geyik and Tepegöz.

Run it with `npm run yazit:3d`, which also compresses both files with
meshopt (gltf-transform); the page decodes them with three's MeshoptDecoder.

Letter shapes come from Noto Sans Old Turkic (SIL Open Font License); the
code points match src/scripts/runes/orkhon.ts.
"""

import math
import os
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector, noise

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import canlilar  # noqa: E402  (beside this file)

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "public", "yazit", "yazit.glb")
CAST = os.path.join(ROOT, "public", "yazit", "karakterler.glb")
FONT_CANDIDATES = [
    os.environ.get("YAZIT_FONT", ""),
    "/usr/share/fonts/noto/NotoSansOldTurkic-Regular.ttf",
    "/usr/share/fonts/truetype/noto/NotoSansOldTurkic-Regular.ttf",
    "/Library/Fonts/NotoSansOldTurkic-Regular.ttf",
]

# Every Orkhon letter src/scripts/runes/orkhon.ts can produce.
CODEPOINTS = [
    0x10C00, 0x10C03, 0x10C06, 0x10C07, 0x10C09, 0x10C0B, 0x10C0D, 0x10C0F,
    0x10C11, 0x10C13, 0x10C14, 0x10C16, 0x10C18, 0x10C1A, 0x10C1E, 0x10C20,
    0x10C22, 0x10C23, 0x10C24, 0x10C2F, 0x10C31, 0x10C34, 0x10C3A, 0x10C3C,
    0x10C3D, 0x10C3E, 0x10C3F, 0x10C41, 0x10C43, 0x10C45,
]


def fail(msg):
    print(f"yazit.py: {msg}", file=sys.stderr)
    sys.exit(1)


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def material(name, color, roughness, metallic=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    return mat


def hewn(bm, amount, scale, seed):
    """Push every vertex along its normal by fractal noise: chisel marks."""
    bm.normal_update()
    offset = Vector((seed * 7.1, seed * 3.3, seed * 5.7))
    for v in bm.verts:
        p = v.co * scale + offset
        n = noise.fractal(p, 0.6, 2.2, 4)
        v.co += v.normal * n * amount


def block(name, size, z0, bevel, cuts, rough, seed, arch=0.0):
    """A bevelled, subdivided box from z0 upwards, roughened like hewn stone."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x *= size[0]
        v.co.y *= size[1]
        v.co.z = (v.co.z + 0.5) * size[2] + z0
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=3, affect="EDGES", profile=0.5)
    bmesh.ops.subdivide_edges(bm, edges=list(bm.edges), cuts=cuts, use_grid_fill=True)
    bmesh.ops.triangulate(bm, faces=list(bm.faces))
    if arch:
        # Orkhon steles end in a gently rounded crown.
        top = z0 + size[2]
        half = size[0] / 2
        for v in bm.verts:
            if v.co.z > top - size[2] * 0.25:
                t = (v.co.z - (top - size[2] * 0.25)) / (size[2] * 0.25)
                v.co.z -= arch * t * (v.co.x / half) ** 2
    hewn(bm, rough, 3.2, seed)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for poly in mesh.polygons:
        poly.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj


def letter(font, cp, mat):
    curve = bpy.data.curves.new(f"c_{cp:x}", type="FONT")
    curve.body = chr(cp)
    curve.font = font
    curve.size = 1.0
    curve.align_x = "CENTER"
    curve.align_y = "CENTER"
    curve.extrude = 0.07
    curve.bevel_depth = 0.018
    curve.bevel_resolution = 1
    curve.resolution_u = 3
    tmp = bpy.data.objects.new("tmp", curve)
    bpy.context.collection.objects.link(tmp)
    depsgraph = bpy.context.evaluated_depsgraph_get()
    mesh = bpy.data.meshes.new_from_object(tmp.evaluated_get(depsgraph))
    bpy.data.objects.remove(tmp)
    bpy.data.curves.remove(curve)
    if not mesh.vertices:
        fail(f"the font has no glyph for U+{cp:X}")
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0005)
    # Centre on the glyph's own box, then stand it up facing Blender -Y
    # (three.js +Z after the glTF axis conversion).
    lo = Vector((min(v.co.x for v in bm.verts), min(v.co.y for v in bm.verts), min(v.co.z for v in bm.verts)))
    hi = Vector((max(v.co.x for v in bm.verts), max(v.co.y for v in bm.verts), max(v.co.z for v in bm.verts)))
    centre = (lo + hi) / 2
    height = hi.y - lo.y or 1.0
    for v in bm.verts:
        p = (v.co - centre) / height  # 1 unit tall
        v.co = Vector((p.x, -p.z, p.y))
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat)
    obj = bpy.data.objects.new(f"rune_{cp:x}", mesh)
    bpy.context.collection.objects.link(obj)
    return obj


def separator(mat):
    bm = bmesh.new()
    for z in (0.22, -0.22):
        geom = bmesh.ops.create_icosphere(bm, subdivisions=2, radius=0.09)
        bmesh.ops.translate(bm, verts=geom["verts"], vec=Vector((0, 0, z)))
    mesh = bpy.data.meshes.new("sep")
    bm.to_mesh(mesh)
    bm.free()
    for poly in mesh.polygons:
        poly.use_smooth = True
    mesh.materials.append(mat)
    obj = bpy.data.objects.new("sep", mesh)
    bpy.context.collection.objects.link(obj)
    return obj


def main():
    path = next((p for p in FONT_CANDIDATES if p and os.path.exists(p)), None)
    if not path:
        fail("Noto Sans Old Turkic not found; set YAZIT_FONT to its .ttf")
    reset()
    font = bpy.data.fonts.load(path)
    stone = material("stone", (0.36, 0.37, 0.40), 0.92)
    rune = material("rune", (0.83, 0.66, 0.36), 0.38, 0.6)

    base = block("base", (1.5, 0.8, 0.3), 0.0, 0.05, 3, 0.035, 2)
    stele = block("stele", (1.1, 0.36, 3.0), 0.3, 0.07, 5, 0.022, 1, arch=0.22)
    base.data.materials.append(stone)
    stele.data.materials.append(stone)
    for cp in CODEPOINTS:
        letter(font, cp, rune)
    separator(rune)

    canlilar.tulpar()

    export(OUT)

    # The other creatures go in a file of their own, which the page loads
    # once the road is up.
    reset()
    canlilar.cast()
    export(CAST)


def export(path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT",
        export_texcoords=False,
        export_normals=True,
        export_vertex_color="ACTIVE",
        export_skins=True,
        export_animations=False,
    )
    tris = sum(len(o.data.polygons) for o in bpy.data.objects if o.type == "MESH")
    print(f"yazit.py: wrote {path} ({os.path.getsize(path) // 1024} KiB, {tris} faces)")

main()
