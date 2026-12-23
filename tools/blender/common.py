"""
Royale Casino — outils Blender communs (bpy).

Bibliothèque d'aide pour fabriquer les modèles du casino avec Blender :
primitives bmesh, opérateurs, modificateurs (biseau, subdivision, miroir,
réseau), UV, matériaux PBR (Principled BSDF) et export GLB.

Coordonnées Blender : X = droite, Y = profondeur (l'avant est vers -Y),
Z = hauteur. L'export glTF convertit en Y-haut : l'avant -Y devient +Z
dans Three.js, ce qui correspond au sens des modèles du jeu.
"""

from __future__ import annotations

import math
import os

import bpy  # à importer en premier : bpy ajoute bmesh et mathutils au chemin
import bmesh
from mathutils import Euler, Matrix, Vector

# --------------------------------------------------------------------------- scène


def reset() -> None:
    """Vide complètement la scène (objets, maillages, matériaux, images)."""
    MATERIALS.clear()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for coll in (
        bpy.data.meshes,
        bpy.data.materials,
        bpy.data.images,
        bpy.data.curves,
        bpy.data.node_groups,
    ):
        for item in list(coll):
            try:
                coll.remove(item)
            except Exception:
                pass


def root(name: str) -> bpy.types.Object:
    """Crée l'objet racine (Empty) du modèle exporté."""
    empty = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(empty)
    return empty


# --------------------------------------------------------------------------- couleurs / matériaux


def _srgb_to_linear(c: float) -> float:
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def rgb(value) -> tuple[float, float, float]:
    """Convertit '#rrggbb', 0xRRGGBB ou (r, g, b) en triplet linéaire."""
    if isinstance(value, str):
        h = value.lstrip("#")
        value = tuple(int(h[i : i + 2], 16) / 255.0 for i in (0, 2, 4))
    elif isinstance(value, int):
        value = (((value >> 16) & 255) / 255.0, ((value >> 8) & 255) / 255.0, (value & 255) / 255.0)
    return tuple(_srgb_to_linear(float(c)) for c in value)  # type: ignore[return-value]


def _rgba(value) -> tuple[float, float, float, float]:
    r, g, b = rgb(value)
    return (r, g, b, 1.0)


MATERIALS: dict[str, bpy.types.Material] = {}
# Images générées (nom -> chemin PNG), remplies par textures.py.
IMAGES: dict[str, str] = {}


def material(
    name: str,
    color="#ffffff",
    metallic: float = 0.0,
    roughness: float = 0.5,
    emission=None,
    strength: float = 1.0,
    alpha: float = 1.0,
    tex: str | None = None,
    tex_normal: str | None = None,
    normal_strength: float = 1.0,
    tex_repeat: float = 1.0,
    coat: float = 0.0,
    ior: float = 1.45,
    transmission: float = 0.0,
    cache: bool = True,
) -> bpy.types.Material:
    """Crée (ou réemploie) un matériau PBR Principled BSDF exportable en glTF."""
    if cache and name in MATERIALS:
        return MATERIALS[name]
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    assert bsdf is not None
    bsdf.inputs["Base Color"].default_value = _rgba(color)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if isinstance(emission, (str, int, tuple)):
        bsdf.inputs["Emission Color"].default_value = _rgba(emission)
        bsdf.inputs["Emission Strength"].default_value = strength
    if alpha < 1.0 or transmission > 0.0:
        if transmission > 0.0:
            bsdf.inputs["Transmission Weight"].default_value = transmission
            mat.blend_method = "BLEND"
        else:
            bsdf.inputs["Alpha"].default_value = alpha
            try:
                mat.surface_render_method = "BLENDED"
            except Exception:
                mat.blend_method = "BLEND"
    if coat > 0.0:
        bsdf.inputs["Coat Weight"].default_value = coat
        bsdf.inputs["Coat Roughness"].default_value = 0.05
    if ior != 1.45 and "IOR" in bsdf.inputs:
        bsdf.inputs["IOR"].default_value = ior
    if tex and tex in IMAGES:
        img = bpy.data.images.load(IMAGES[tex], check_existing=True)
        node = nt.nodes.new("ShaderNodeTexImage")
        node.image = img
        node.location = (-380, 240)
        mapping = nt.nodes.new("ShaderNodeMapping")
        mapping.location = (-620, 240)
        coord = nt.nodes.new("ShaderNodeTexCoord")
        coord.location = (-820, 240)
        mapping.inputs["Scale"].default_value = (tex_repeat, tex_repeat, tex_repeat)
        nt.links.new(coord.outputs["UV"], mapping.inputs["Vector"])
        nt.links.new(node.outputs["Color"], bsdf.inputs["Base Color"])
    if tex_normal and tex_normal in IMAGES:
        nimg = bpy.data.images.load(IMAGES[tex_normal], check_existing=True)
        try:
            nimg.colorspace_settings.name = "Non-Color"
        except Exception:
            pass
        ntex = nt.nodes.new("ShaderNodeTexImage")
        ntex.image = nimg
        ntex.location = (-380, -220)
        nmap = nt.nodes.new("ShaderNodeNormalMap")
        nmap.location = (-140, -220)
        nmap.inputs["Strength"].default_value = normal_strength
        nt.links.new(ntex.outputs["Color"], nmap.inputs["Color"])
        nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])
    if cache:
        MATERIALS[name] = mat
    return mat


def hex_to_rgb_str(value) -> tuple[float, float, float]:
    """Renvoie le triplet sRGB (0..1) à partir d'une couleur."""
    if isinstance(value, str):
        h = value.lstrip("#")
        return tuple(int(h[i : i + 2], 16) / 255.0 for i in (0, 2, 4))  # type: ignore[return-value]
    if isinstance(value, int):
        return (((value >> 16) & 255) / 255.0, ((value >> 8) & 255) / 255.0, (value & 255) / 255.0)
    return tuple(value)  # type: ignore[return-value]


def mix(a, b, t: float) -> str:
    """Mélange deux couleurs (sRGB) et renvoie un '#rrggbb'."""
    ca = hex_to_rgb_str(a)
    cb = hex_to_rgb_str(b)
    m = [round((ca[i] + (cb[i] - ca[i]) * t) * 255) for i in range(3)]
    return "#{:02x}{:02x}{:02x}".format(*m)


# --------------------------------------------------------------------------- objets / maillages


def _finish(
    name: str,
    bm: bmesh.types.BMesh,
    mat: bpy.types.Material | str | None,
    parent: bpy.types.Object | None,
    smooth: bool,
    loc,
    rot,
    bevel: float,
    bevel_segments: int,
    subsurf: int,
    solidify: float,
    mirror=None,
    array=None,
):
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    if parent is not None:
        obj.parent = parent
    if isinstance(mat, str):
        mat = MATERIALS[mat]
    if mat is not None:
        mesh.materials.append(mat)
    if smooth:
        for poly in mesh.polygons:
            poly.use_smooth = True
    if bevel > 0.0:
        mod = obj.modifiers.new("Biseau", "BEVEL")
        mod.width = bevel
        # Un seul segment suffit pour un chanfrein lisible tout en gardant le
        # budget de triangles et le poids des GLB sous contrôle (Phase 17).
        mod.segments = 1 if bevel_segments > 1 else max(1, bevel_segments)
        mod.limit_method = "ANGLE"
        mod.angle_limit = math.radians(40)
        mod.harden_normals = False
    if solidify > 0.0:
        mod = obj.modifiers.new("Épaisseur", "SOLIDIFY")
        mod.thickness = solidify
        mod.offset = 0.0
    if mirror is not None:
        mod = obj.modifiers.new("Miroir", "MIRROR")
        mod.use_axis = mirror
        mod.use_bisect_axis = mirror
    if array is not None:
        count, offset = array
        mod = obj.modifiers.new("Réseau", "ARRAY")
        mod.count = count
        mod.use_relative_offset = False
        mod.use_constant_offset = True
        mod.constant_offset_displace = offset
    if subsurf > 0:
        mod = obj.modifiers.new("Subdivision", "SUBSURF")
        mod.levels = subsurf
        mod.render_levels = subsurf
    obj.location = loc
    if rot is not None:
        if isinstance(rot, (int, float)):
            obj.rotation_euler = Euler((0.0, 0.0, rot))
        else:
            obj.rotation_euler = Euler(rot)
    return obj


def _box_bm(size, bevel: float = 0.0) -> bmesh.types.BMesh:
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    sx, sy, sz = size
    for v in bm.verts:
        v.co.x *= sx
        v.co.y *= sy
        v.co.z *= sz
    if bevel > 0.0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=1, affect="EDGES")
    return bm


def box(
    name: str,
    size,
    mat,
    loc=(0, 0, 0),
    rot=None,
    parent=None,
    bevel: float = 0.0,
    bevel_segments: int = 2,
    subsurf: int = 0,
    bmesh_bevel: float = 0.0,
    solidify: float = 0.0,
    mirror=None,
    array=None,
    smooth: bool = False,
):
    """Pavé (centre = loc) avec biseau par modificateur."""
    bm = _box_bm(size, bmesh_bevel)
    return _finish(name, bm, mat, parent, smooth, loc, rot, bevel, bevel_segments, subsurf, solidify, mirror, array)


def cylinder(
    name: str,
    r1: float,
    r2: float,
    depth: float,
    mat,
    loc=(0, 0, 0),
    rot=None,
    parent=None,
    segments: int = 24,
    bevel: float = 0.0,
    bevel_segments: int = 2,
    subsurf: int = 0,
    cap: bool = True,
    smooth: bool = True,
    bmesh_bevel: float = 0.0,
    mirror=None,
    array=None,
):
    """Cylindre / cône tronqué centré sur loc (axe Z local)."""
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm,
        cap_ends=cap,
        cap_tris=False,
        segments=segments,
        radius1=r1,
        radius2=r2,
        depth=depth,
    )
    if bmesh_bevel > 0.0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bmesh_bevel, segments=1, affect="EDGES")
    return _finish(name, bm, mat, parent, smooth, loc, rot, bevel, bevel_segments, subsurf, 0.0, mirror, array)


def sphere(
    name: str,
    radius: float,
    mat,
    loc=(0, 0, 0),
    rot=None,
    parent=None,
    segments: int = 20,
    rings: int = 12,
    scale=None,
    smooth: bool = True,
    mirror=None,
):
    """Sphère UV (ou ellipsoïde si scale est fourni)."""
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segments, v_segments=rings, radius=radius)
    if scale is not None:
        sx, sy, sz = scale
        for v in bm.verts:
            v.co.x *= sx
            v.co.y *= sy
            v.co.z *= sz
    return _finish(name, bm, mat, parent, smooth, loc, rot, 0.0, 2, 0, 0.0, mirror, None)


def torus(
    name: str,
    major: float,
    minor: float,
    mat,
    loc=(0, 0, 0),
    rot=None,
    parent=None,
    major_segments: int = 32,
    minor_segments: int = 10,
    smooth: bool = True,
    mirror=None,
):
    """Anneau (tore) dans le plan XY local."""
    bm = bmesh.new()
    rings = []
    for i in range(major_segments):
        a = (i / major_segments) * math.tau
        cx, cy = math.cos(a) * major, math.sin(a) * major
        ring = []
        for j in range(minor_segments):
            b = (j / minor_segments) * math.tau
            r = major + math.cos(b) * minor
            ring.append(bm.verts.new((math.cos(a) * r, math.sin(a) * r, math.sin(b) * minor)))
        rings.append(ring)
    for i in range(major_segments):
        r0 = rings[i]
        r1 = rings[(i + 1) % major_segments]
        for j in range(minor_segments):
            bm.faces.new((r0[j], r1[j], r1[(j + 1) % minor_segments], r0[(j + 1) % minor_segments]))
    bm.normal_update()
    return _finish(name, bm, mat, parent, smooth, loc, rot, 0.0, 2, 0, 0.0, mirror, None)


def lathe(
    name: str,
    profile,
    mat,
    loc=(0, 0, 0),
    rot=None,
    parent=None,
    segments: int = 24,
    smooth: bool = True,
    bevel: float = 0.0,
    subsurf: int = 0,
    scale=None,
    closed: bool = True,
    mirror=None,
):
    """Tourne une silhouette [(rayon, hauteur), ...] autour de l'axe Z."""
    bm = bmesh.new()
    rings = []
    for r, z in profile:
        if r <= 1e-6:
            rings.append([bm.verts.new((0.0, 0.0, z))])
        else:
            rings.append(
                [bm.verts.new((math.cos(i / segments * math.tau) * r, math.sin(i / segments * math.tau) * r, z)) for i in range(segments)]
            )
    for k in range(len(rings) - 1):
        a = rings[k]
        b = rings[k + 1]
        if len(a) == 1 and len(b) == 1:
            continue
        for i in range(segments):
            j = (i + 1) % segments
            if len(a) == 1:
                bm.faces.new((a[0], b[j], b[i]))
            elif len(b) == 1:
                bm.faces.new((a[i], a[j], b[0]))
            else:
                bm.faces.new((a[i], a[j], b[j], b[i]))
    if closed:
        if len(rings[0]) > 1:
            bm.faces.new(list(reversed(rings[0])))
        if len(rings[-1]) > 1:
            bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    if scale is not None:
        sx, sy, sz = scale
        for v in bm.verts:
            v.co.x *= sx
            v.co.y *= sy
            v.co.z *= sz
    return _finish(name, bm, mat, parent, smooth, loc, rot, bevel, 2, subsurf, 0.0, mirror, None)


def prism(
    name: str,
    points2d,
    height: float,
    mat,
    loc=(0, 0, 0),
    rot=None,
    parent=None,
    bevel: float = 0.0,
    bevel_segments: int = 2,
    subsurf: int = 0,
    smooth: bool = False,
    bmesh_bevel: float = 0.0,
    mirror=None,
):
    """Prisme extrudé : polygone (x, y) dans le plan XY, épaisseur selon Z."""
    bm = bmesh.new()
    bottom = [bm.verts.new((x, y, -height / 2)) for x, y in points2d]
    top = [bm.verts.new((x, y, height / 2)) for x, y in points2d]
    n = len(points2d)
    bm.faces.new(list(reversed(bottom)))
    bm.faces.new(top)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((bottom[i], bottom[j], top[j], top[i]))
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    if bmesh_bevel > 0.0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bmesh_bevel, segments=1, affect="EDGES")
    return _finish(name, bm, mat, parent, smooth, loc, rot, bevel, bevel_segments, subsurf, 0.0, mirror, None)


def tube(
    name: str,
    points,
    radius: float,
    mat,
    parent=None,
    segments: int = 8,
    cyclic: bool = False,
    loc=(0, 0, 0),
    rot=None,
):
    """Tube le long d'une polyligne 3D (raccords par sphères aux extrémités)."""
    objs = []
    pts = [Vector(p) for p in points]
    for i in range(len(pts) - 1):
        a, b = pts[i], pts[i + 1]
        d = b - a
        length = d.length
        if length < 1e-6:
            continue
        mid = (a + b) / 2
        quat = d.normalized().to_track_quat("Z", "Y")
        o = cylinder(
            f"{name}_{i}",
            radius,
            radius,
            length,
            mat,
            loc=tuple(mid),
            parent=parent,
            segments=segments,
            smooth=True,
        )
        o.rotation_mode = "QUATERNION"
        o.rotation_quaternion = quat
        objs.append(o)
    if cyclic and len(pts) > 2:
        a, b = pts[-1], pts[0]
        d = b - a
        mid = (a + b) / 2
        o = cylinder(f"{name}_end", radius, radius, d.length, mat, loc=tuple(mid), parent=parent, segments=segments)
        o.rotation_mode = "QUATERNION"
        o.rotation_quaternion = d.normalized().to_track_quat("Z", "Y")
        objs.append(o)
    return objs


def noise(obj, strength: float = 0.01, size: float = 0.25, seed: int = 1):
    """Ajoute un modificateur Displace (texture Clouds procédurale, sans image)
    pour donner un léger relief organique (bois, tissu, pierre, métal martelé).
    Le modificateur est appliqué à l'export (export_apply=True)."""
    if obj is None or strength <= 0.0:
        return obj
    tex = bpy.data.textures.new(f"{obj.name}_clouds_{seed}", "CLOUDS")
    tex.noise_scale = max(0.01, size)
    tex.noise_depth = 2
    mod = obj.modifiers.new("Bruit", "DISPLACE")
    mod.texture = tex
    mod.texture_coords = "GLOBAL"
    mod.strength = strength
    mod.mid_level = 0.5
    return obj


def weighted_normals(obj, keep_sharp: bool = True):
    """Ajoute un modificateur WeightedNormal (normales par face plus propres
    sur les biseaux) sans casser les arêtes vives."""
    if obj is None:
        return obj
    mod = obj.modifiers.new("Normales", "WEIGHTED_NORMAL")
    mod.keep_sharp = keep_sharp
    mod.weight = 50
    return obj


def spiral_points(turns: float, r0: float, r1: float, z0: float, z1: float, count: int = 48):
    """Points d'une spirale (rayon r0 -> r1, hauteur z0 -> z1) pour tube()."""
    pts = []
    n = max(2, count)
    for i in range(n):
        t = i / (n - 1)
        a = t * turns * math.tau
        r = r0 + (r1 - r0) * t
        pts.append((math.cos(a) * r, math.sin(a) * r, z0 + (z1 - z0) * t))
    return pts


def text_mesh(name: str, body: str, mat, size: float, loc=(0, 0, 0), rot=(math.radians(90), 0, 0), parent=None, extrude: float = 0.01, align: str = "CENTER"):
    """Texte 3D converti en maillage (enseignes, logos)."""
    curve = bpy.data.curves.new(name, "FONT")
    curve.body = body
    curve.size = size
    curve.align_x = align
    curve.align_y = "CENTER"
    curve.extrude = extrude
    obj = bpy.data.objects.new(name, curve)
    bpy.context.scene.collection.objects.link(obj)
    if parent is not None:
        obj.parent = parent
    obj.location = loc
    obj.rotation_euler = Euler(rot)
    if isinstance(mat, str):
        mat = MATERIALS[mat]
    curve.materials.append(mat)
    return obj


# --------------------------------------------------------------------------- opérations globales


def join(objs, name: str, parent=None):
    """Fusionne plusieurs objets en un seul maillage (moins de nœuds, plus propre)."""
    objs = [o for o in objs if o is not None]
    if not objs:
        return None
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    merged = bpy.context.view_layer.objects.active
    merged.name = name
    if parent is not None:
        merged.parent = parent
    return merged


def join_children(node, name: str):
    """Fusionne tous les maillages enfants directs d'un nœud en un seul (même origine)."""
    kids = [o for o in node.children if o.type == "MESH"]
    if len(kids) <= 1:
        if kids:
            kids[0].name = name
        return kids[0] if kids else None
    merged = join(kids, name, parent=node)
    return merged


def _needs_uv(obj) -> bool:
    """Vrai si un matériau de l'objet utilise une texture image (sinon les UV sont inutiles)."""
    for slot in obj.material_slots:
        mat = slot.material
        if mat is not None and mat.use_nodes:
            for node in mat.node_tree.nodes:
                if node.type == "TEX_IMAGE":
                    return True
    return False


def smart_uv(objs=None) -> None:
    """Déploie des UV (projection intelligente) sur les maillages texturés uniquement
    (les matériaux unis n'ont pas besoin de coordonnées UV : GLB plus léger)."""
    if objs is None:
        objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        if o.type != "MESH":
            continue
        if not _needs_uv(o):
            continue
        bpy.context.view_layer.objects.active = o
        o.select_set(True)
        try:
            bpy.ops.object.mode_set(mode="EDIT")
            bpy.ops.mesh.select_all(action="SELECT")
            bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.02)
            bpy.ops.object.mode_set(mode="OBJECT")
        except Exception:
            try:
                bpy.ops.object.mode_set(mode="OBJECT")
            except Exception:
                pass
        o.select_set(False)


def triangle_count() -> int:
    """Nombre de triangles de la scène (modificateurs appliqués, estimé)."""
    depsgraph = bpy.context.evaluated_depsgraph_get()
    total = 0
    for obj in bpy.context.scene.objects:
        if obj.type != "MESH":
            continue
        evaluated = obj.evaluated_get(depsgraph)
        mesh = evaluated.to_mesh()
        mesh.calc_loop_triangles()
        total += len(mesh.loop_triangles)
        evaluated.to_mesh_clear()
    return total


def export(name: str, out_dir: str, uv: bool = True) -> dict:
    """Exporte toute la scène en GLB (modificateurs appliqués, textures incluses)."""
    if uv:
        smart_uv()
    os.makedirs(out_dir, exist_ok=True)
    path = os.path.join(out_dir, f"{name}.glb")
    tris = triangle_count()
    bpy.ops.object.select_all(action="DESELECT")
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=False,
        export_apply=True,
        export_yup=True,
        export_texcoords=True,
        export_normals=True,
        export_tangents=False,
        export_materials="EXPORT",
        export_image_format="AUTO",
        export_animations=False,
        export_cameras=False,
        export_lights=False,
        export_extras=False,
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=7,
        export_draco_position_quantization=11,
        export_draco_normal_quantization=8,
        export_draco_texcoord_quantization=9,
    )
    size = os.path.getsize(path)
    print(f"[GLB] {name}.glb  {tris} triangles  {size / 1024:.1f} Ko")
    return {"name": name, "triangles": tris, "bytes": size}
