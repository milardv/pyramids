"""Outils communs aux modèles : maillages depuis numpy, UV en mètres, couleurs, export GLB, rendu de contrôle."""
import bpy, bmesh, math, os, sys
import numpy as np
from mathutils import Matrix, Vector

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "raw", "models")
SHOT = os.path.join(ROOT, "raw", "shots")
os.makedirs(OUT, exist_ok=True); os.makedirs(SHOT, exist_ok=True)

COLORS = {"gold": (.95, .62, .2), "lapis": (.03, .08, .42), "turq": (.05, .55, .5), "carn": (.7, .1, .03), "eye": (.02, .02, .03),
          "glow": (1, .7, .25), "wood": (.42, .26, .14), "linen": (.86, .8, .68), "mud": (.5, .37, .24), "bark": (.33, .25, .18),
          "leaf": (.2, .3, .1), "rope": (.55, .43, .27), "clay": (.6, .32, .18), "copper": (.72, .38, .2), "limestone": (.78, .66, .48),
          "thatch": (.6, .48, .28), "granite": (.5, .32, .28), "skin": (.4, .22, .13), "hair": (.03, .02, .02), "white": (.93, .9, .82), "red": (.6, .14, .06)}


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def mat(name):
    m = bpy.data.materials.get(name)
    if not m:
        m = bpy.data.materials.new(name); m.use_nodes = True; m.diffuse_color = (*COLORS.get(name, (.6, .5, .4)), 1)
        b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        b.inputs[0].default_value = (*COLORS.get(name, (.6, .5, .4)), 1)
        b.inputs["Roughness"].default_value = .3 if name in ("gold", "lapis", "turq", "carn", "eye", "copper") else .85
        b.inputs["Metallic"].default_value = 1 if name in ("gold", "copper") else 0
    return m


def mesh(name, verts, faces, material, smooth=True, colors=None, parent=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(map(float, v)) for v in verts], [], [tuple(map(int, f)) for f in faces]); me.update()
    me.materials.append(mat(material))
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    if smooth: me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    if colors is not None: paint(ob, colors)
    if parent: ob.parent = parent
    return ob


def paint(ob, colors):
    me = ob.data
    a = me.color_attributes.get("Color") or me.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
    c = np.ones((len(me.vertices), 4), np.float32); c[:, :3] = colors
    a.data.foreach_set("color", c.ravel())
    me.color_attributes.active_color = a


def boxuv(ob, scale=1.0):
    """UV en mètres, projetées selon l'axe dominant de chaque face."""
    me = ob.data; uv = me.uv_layers.new(name="UVMap") if not me.uv_layers else me.uv_layers[0]
    for p in me.polygons:
        n = p.normal; a = max(range(3), key=lambda i: abs(n[i]))
        for li in p.loop_indices:
            v = me.vertices[me.loops[li].vertex_index].co
            uv.data[li].uv = ((v.y, v.z) if a == 0 else (v.x, v.z) if a == 1 else (v.x, v.y)); uv.data[li].uv *= scale


def box(name, size, at, material, rot=(0, 0, 0), bevel=.0, jitter=0, seed=0):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    rs = np.random.RandomState(seed)
    for v in bm.verts:
        v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2])) + Vector(rs.uniform(-jitter, jitter, 3))
    if bevel: bmesh.ops.bevel(bm, geom=bm.edges[:] , offset=bevel, segments=1, affect="EDGES")
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); me.materials.append(mat(material))
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    ob.location = at; ob.rotation_euler = rot
    boxuv(ob); return ob


def tube(name, path, radius, material, sides=8, caps=True, colors=None, uvs=True):
    """Tube le long d'une suite de points ; radius : nombre ou liste."""
    P = np.array(path, float); n = len(P); R = np.full(n, radius) if np.isscalar(radius) else np.array(radius, float)
    V, F = [], []; up = np.array([0, 0, 1.0]); prev = None
    for i in range(n):
        t = P[min(i + 1, n - 1)] - P[max(i - 1, 0)]; t /= np.linalg.norm(t) + 1e-9
        a = prev - t * prev.dot(t) if prev is not None else np.cross(t, up if abs(t[2]) < .95 else np.array([1.0, 0, 0]))
        a /= np.linalg.norm(a) + 1e-9; prev = a; b = np.cross(t, a)
        for k in range(sides):
            w = 2 * math.pi * k / sides; V.append(P[i] + R[i] * (a * math.cos(w) + b * math.sin(w)))
    for i in range(n - 1):
        for k in range(sides): F.append((i * sides + k, i * sides + (k + 1) % sides, (i + 1) * sides + (k + 1) % sides, (i + 1) * sides + k))
    if caps: F.append(tuple(range(sides - 1, -1, -1))); F.append(tuple((n - 1) * sides + k for k in range(sides)))
    ob = mesh(name, V, F, material, colors=colors)
    if uvs: boxuv(ob)
    return ob


def lathe(name, profile, material, sides=20, at=(0, 0, 0), colors=None):
    V, F = [], []; n = len(profile)
    for r, z in profile:
        for k in range(sides): w = 2 * math.pi * k / sides; V.append((at[0] + r * math.cos(w), at[1] + r * math.sin(w), at[2] + z))
    for i in range(n - 1):
        for k in range(sides): F.append((i * sides + k, i * sides + (k + 1) % sides, (i + 1) * sides + (k + 1) % sides, (i + 1) * sides + k))
    F.append(tuple(range(sides - 1, -1, -1)))
    ob = mesh(name, V, F, material, colors=colors); boxuv(ob); return ob


def join(name, obs, origin=(0, 0, 0)):
    for o in bpy.context.view_layer.objects: o.select_set(False)
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if len(obs) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; o.name = name; o.data.name = name
    return o


def export(file, obs=None):
    bpy.context.view_layer.update()
    for o in bpy.data.objects: o.select_set(obs is None or o in obs)
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, file), export_format="GLB", use_selection=True, export_yup=True, export_apply=True,
                              export_materials="EXPORT", export_image_format="NONE", export_vertex_color="ACTIVE", export_all_vertex_colors=False,
                              export_animations=False, export_skins=False, export_tangents=False)
    print("EXPORT", file, os.path.getsize(os.path.join(OUT, file)) // 1024, "ko")


def shot(file, cam, look, lens=50, size=(960, 640), sun=(50, 0, 40), strength=3.5, color="MATERIAL"):
    sc = bpy.context.scene
    c = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); sc.collection.objects.link(c); c.data.lens = lens; c.data.clip_end = 5000
    c.location = cam; c.rotation_euler = (Vector(look) - Vector(cam)).to_track_quat("-Z", "Y").to_euler(); sc.camera = c
    s = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN")); sc.collection.objects.link(s); s.data.energy = strength; s.data.angle = .02
    s.rotation_euler = [math.radians(a) for a in sun]
    w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True
    next(n for n in w.node_tree.nodes if n.type == "BACKGROUND").inputs[0].default_value = (.35, .42, .55, 1)
    sc.render.engine = "BLENDER_WORKBENCH"; sh = sc.display.shading; sh.light = "STUDIO"; sh.show_cavity = True; sh.cavity_type = "BOTH"; sh.show_shadows = True
    sh.color_type = color; sc.display.light_direction = (-.5, .55, .65)
    sc.render.resolution_x, sc.render.resolution_y = size
    sc.render.filepath = os.path.join(SHOT, file); sc.view_settings.view_transform = "AgX"
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(c); bpy.data.objects.remove(s)
