"""Khep, le scarabée-guide : bijou d'or cloisonné qui porte un disque solaire. Avant = -Y (devient +Z dans le jeu)."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *
reset()


def dome(name, c, r, material, u=(0, 1), v=(0, 1), nu=28, nv=16, f=None, thick=.0):
    """Calotte d'ellipsoïde : u = tour (0..1), v = du bord (0) au sommet (1) ; f déforme (p, u, v)."""
    V, F = [], []
    for j in range(nv + 1):
        for i in range(nu + 1):
            a = 2 * math.pi * (u[0] + (u[1] - u[0]) * i / nu); b = math.pi / 2 * (v[0] + (v[1] - v[0]) * j / nv)
            p = np.array([math.cos(a) * math.cos(b), math.sin(a) * math.cos(b), math.sin(b)])
            if f: p = f(p, i / nu, j / nv)
            V.append(np.array(c) + p * np.array(r))
    for j in range(nv):
        for i in range(nu): k = j * (nu + 1) + i; F.append((k, k + 1, k + nu + 2, k + nu + 1))
    return mesh(name, V, F, material)


def empty(name, at):
    e = bpy.data.objects.new(name, None); bpy.context.scene.collection.objects.link(e); e.location = at; return e


def put(ob, parent):
    """Rattache en gardant la place dans le monde (parents non tournés)."""
    ob.parent = parent; ob.location = Vector(ob.location) - Vector(parent.location); return ob


body = []
body.append(dome("ventre", (0, .08, 0), (.50, .66, .22), "gold", f=lambda p, u, v: p * np.array([1, 1, -1])))
# corselet : écu d'or à bourrelet, incrusté de turquoise
body.append(dome("corselet", (0, -.36, .0), (.50, .34, .42), "gold", f=lambda p, u, v: p * (1 + .05 * math.exp(-((v - .06) / .05) ** 2))))
body.append(dome("corselet_t", (0, -.36, .012), (.47, .315, .43), "turq", v=(.16, .62), u=(.54, .96)))
body.append(dome("corselet_c", (0, -.36, .016), (.47, .315, .435), "carn", v=(.70, 1), nv=6))
# tête : chaperon à six pointes, comme les rayons du soleil
V = [(0, -.62, .1)]; F = []; n = 72
for i in range(n + 1):
    a = math.pi * (1.0 + i / n); s = .5 + .5 * math.cos(6 * 2 * math.pi * (i / n) + math.pi); r = .25 + .075 * s ** 2.5
    V += [(1.25 * r * math.cos(a), -.62 + r * 1.05 * math.sin(a), .03), (1.05 * r * .82 * math.cos(a), -.62 + r * .85 * math.sin(a), .13)]
for i in range(n): b = 1 + i * 2; F += [(b, b + 2, b + 3, b + 1), (0, b + 1, b + 3)]
h = mesh("chaperon", V, F, "gold"); m = h.modifiers.new("s", "SOLIDIFY"); m.thickness = .05; body.append(h)
body.append(dome("crane", (0, -.63, .07), (.27, .2, .17), "gold"))
for o in body:
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    for mo in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=mo.name)
    o.select_set(False)
root = join("corps", body)

# yeux expressifs : globe sombre, iris émissif, paupière d'or
for s, tag in ((1, "G"), (-1, "D")):
    e = empty("oeil" + tag, (s * .175, -.735, .195)); e.parent = root
    put(dome("globe" + tag, (0, 0, 0), (.115, .115, .115), "eye", v=(-1, 1), nu=24, nv=20), root).location = e.location
    # iris sur l'avant du globe
    V, F = [(0, -.119, 0)], []
    for j, rr in enumerate((.03, .058, .076)):
        for i in range(24): a = 2 * math.pi * i / 24; x, z = rr * math.cos(a), rr * math.sin(a); V.append((x, -math.sqrt(max(.1165 ** 2 - x * x - z * z, 0)) - .001, z))
    F += [(0, 1 + (i + 1) % 24, 1 + i) for i in range(24)]
    for j in range(2): F += [(1 + j * 24 + i, 1 + j * 24 + (i + 1) % 24, 1 + (j + 1) * 24 + (i + 1) % 24, 1 + (j + 1) * 24 + i) for i in range(24)]
    iris = mesh("iris" + tag, V, F, "glow", colors=np.array([(.02, .02, .02)] * 25 + [(1, .85, .45)] * 48)); iris.parent = e; iris.rotation_euler = (0, 0, s * .22)
    lid = dome("paupiere" + tag, (0, 0, 0), (.128, .128, .128), "gold", v=(0, 1), nu=24, nv=10); lid.parent = e; lid.rotation_euler = (-.5, 0, 0)
    # antennes en massue
    a = [(s * .1, -.72, .24), (s * .17, -.8, .36), (s * .27, -.86, .43), (s * .36, -.88, .45)]
    an = tube("antenne" + tag, a, [.014, .012, .012, .014], "gold", 8); ball = [dome("m%d%s" % (i, tag), (s * (.37 + .035 * i), -.885, .455 + .012 * i), (.024, .05, .045), "carn" if i == 1 else "gold", v=(-1, 1), nu=12, nv=8) for i in range(3)]
    an = join("antenne" + tag, [an] + ball); an.parent = root

# élytres : lapis cannelé, cerné d'or, charnière en haut
for s, tag in ((1, "G"), (-1, "D")):
    hinge = empty("elytre" + tag, (s * .10, -.08, .30)); hinge.parent = root
    def shape(p, u, v, s=s):
        x = abs(p[0]); rib = .5 + .5 * math.cos(x * 34); return np.array([s * (x + .012), p[1], p[2] * (1 + .035 * rib)])
    def quarter(name, c, r, material, v, grow=0):
        V, F = [], []; nu, nv = 40, 26
        for j in range(nv + 1):
            for i in range(nu + 1):
                a = -math.pi / 2 + math.pi * i / nu; b = math.pi / 2 * (v[0] + (v[1] - v[0]) * j / nv)
                p = shape(np.array([math.cos(a) * math.cos(b), math.sin(a) * math.cos(b), math.sin(b)]), 0, 0)
                q = np.array(c) + p * np.array(r); q[1] = max(q[1], -.10 + grow); V.append(q)
        for j in range(nv):
            for i in range(nu): k = j * (nu + 1) + i; f = (k, k + 1, k + nu + 2, k + nu + 1); F.append(f if s > 0 else f[::-1])
        return mesh(name, V, F, material)
    g = quarter("cerne" + tag, (0, .1, .02), (.545, .72, .475), "gold", (0, 1)); l = quarter("lapis" + tag, (s * .018, .1, .035), (.52, .69, .478), "lapis", (.13, .97), .03)
    pts = [(s * .02, -.09 + .8 * t, .045 + .475 * math.sqrt(max(0, 1 - ((-.19 + .8 * t) / .72) ** 2)) * 1.0) for t in np.linspace(0, 1, 18)]
    seam = tube("couture" + tag, pts, .016, "gold", 6)
    band = [dome("perle%d%s" % (i, tag), (s * (.08 + .1 * i), -.07, .46 - .035 * i * i * .55), (.026, .026, .026), "turq" if i % 2 else "carn", v=(-1, 1), nu=10, nv=8) for i in range(4)]
    e = join("coque" + tag, [g, l, seam] + band); put(e, hinge)

# ailes déployées : trois rangs de plumes cloisonnées
for s, tag in ((1, "G"), (-1, "D")):
    hinge = empty("aile" + tag, (s * .16, .0, .30)); hinge.parent = root; parts = []
    for row, (r0, r1, cnt, cols) in enumerate(((.10, .55, 9, ("lapis", "turq")), (.45, .98, 13, ("turq", "carn")), (.85, 1.5, 17, ("lapis", "turq")))):
        for i in range(cnt):
            a = math.radians(-24 + 96 * i / (cnt - 1)); w = .9 * math.radians(96 / (cnt - 1)); k = 1 - .30 * (i / (cnt - 1)) ** 1.4
            def leaf(c0, c1, sc, z, m):
                V, F = [], []; N = 8
                for j in range(N + 1):
                    t = j / N; rr = (c0 + (c1 - c0) * t) * k; ww = w * sc * (.55 if t == 0 else min(1, .6 + t)) * math.sqrt(max(0, 1 - max(0, (t - .78) / .22) ** 2)) * rr / 2
                    for q in (-1, 0, 1):
                        x = rr * math.cos(a) - q * ww * math.sin(a); y = rr * math.sin(a) + q * ww * math.cos(a); V.append((s * x, y, z + .10 * rr * rr * .35 + (.012 if q == 0 else 0)))
                for j in range(N):
                    for q in range(2): b = j * 3 + q; f = (b, b + 3, b + 4, b + 1); F.append(f if s > 0 else f[::-1])
                parts.append(mesh("p", V, F, m))
            leaf(r0, r1, 1.0, .02 - row * .012, "gold"); leaf(r0 + .03, r1 - .035, .72, .03 - row * .012, cols[i % 2])
    w = join("plumes" + tag, parts); put(w, hinge)

# pattes articulées
for s, tag in ((1, "G"), (-1, "D")):
    for i, (y, ang, ln) in enumerate(((-.42, -52, .42), (-.05, 8, .46), (.28, 48, .54))):
        a = math.radians(ang); hip = empty("patte%d%s" % (i, tag), (s * .40, y, .02)); hip.parent = root; d = np.array([s * math.cos(a), math.sin(a), 0])
        k = d * ln * .55 + np.array([0, 0, .13]); f = d * ln * 1.05 + np.array([0, 0, -.22]); t = f + d * .12 + np.array([0, 0, -.015])
        leg = tube("j", [(0, 0, 0), k * .5 + np.array([0, 0, .02]), k, (k + f) / 2, f, t], [.05, .058, .036, .042, .026, .010], "gold", 10)
        sp = [tube("e", [k + (f - k) * q, k + (f - k) * q + d * .055 + np.array([0, 0, .01])], [.014, .002], "gold", 5) for q in (.35, .55, .75)]
        put(join("jambe%d%s" % (i, tag), [leg] + sp), hip); bpy.data.objects["jambe%d%s" % (i, tag)].location = (0, 0, 0)

# disque solaire tenu au-dessus du front
d = empty("soleil", (0, -.60, .80)); d.parent = root
g = dome("astre", (0, 0, 0), (.20, .20, .20), "glow", v=(-1, 1), nu=28, nv=20); paint(g, np.tile([1, .78, .38], (len(g.data.vertices), 1))); g.parent = d
ring = tube("cercle", [(.245 * math.cos(a), 0, .245 * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 41)], .022, "gold", 8, caps=False); ring.parent = d

print("TRIS", sum(len(p.vertices) - 2 for o in bpy.data.objects if o.type == "MESH" for p in o.data.polygons))
export("scarab.glb")
shot("scarab.png", (1.5, -2.6, 1.5), (0, -.05, .25), 50, size=(900, 600)); shot("scarab_top.png", (0, -.7, 4.2), (0, .1, 0), 45, size=(700, 500))
