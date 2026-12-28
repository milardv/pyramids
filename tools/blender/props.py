"""Décors : palmiers, traîneau, bateaux, maisons de brique crue, jarres, outils, rochers. Unités : mètres. Avant = -Y."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *
reset(); keep = []; R = np.random.RandomState(11)


def done(name, parts, at): o = join(name, parts); keep.append((o, at)); return o


def vary(ob, k=.18, seed=0):
    rs = np.random.RandomState(seed); n = len(ob.data.vertices); paint(ob, np.clip(1 + rs.uniform(-k, k, (n, 1)), 0, 1.3) * np.ones(3)); return ob


# ---- palmiers ----
def palm(name, h, lean, seed, hi, at):
    rs = np.random.RandomState(seed); parts = []; path = [(lean * (t ** 1.7) * h * .2, .15 * math.sin(t * 3 + seed), t * h) for t in np.linspace(0, 1, 14 if hi else 6)]
    rad = [.30 - .10 * t + (.09 if i == 0 else 0) for i, t in enumerate(np.linspace(0, 1, len(path)))]
    parts.append(tube("t", path, rad, "bark", 10 if hi else 5)); top = np.array(path[-1])
    if hi:                                                     # écailles des anciennes palmes
        V, F = [], []
        for i in range(150):
            t = .06 + .93 * i / 150; j = t * (len(path) - 1); a = int(j); p = np.array(path[a]) + (np.array(path[min(a + 1, len(path) - 1)]) - np.array(path[a])) * (j - a); w = i * 2.399; r = .27 - .10 * t
            d = np.array([math.cos(w), math.sin(w), 0]); s = np.array([-math.sin(w), math.cos(w), 0]); b = len(V)
            V += [p + d * r - s * .11, p + d * r + s * .11, p + d * (r + .10) + s * .05 + np.array([0, 0, .15]), p + d * (r + .10) - s * .05 + np.array([0, 0, .15])]; F.append((b, b + 1, b + 2, b + 3))
        parts.append(mesh("e", V, F, "bark", smooth=False)); boxuv(parts[-1])
    V, F, C = [], [], []; n = 30 if hi else 13
    for i in range(n):
        w = i * 2.399 + rs.uniform(-.2, .2); up = 1.15 - 1.75 * (i / n) + rs.uniform(-.1, .1); L = rs.uniform(3.0, 3.9) * (1 - .15 * (i / n)); seg = 11 if hi else 4
        d = np.array([math.cos(w), math.sin(w), 0]); s = np.array([-math.sin(w), math.cos(w), 0]); p = top.copy(); el = up; sp = [p.copy()]
        for k in range(seg): el -= (1.9 / seg) * (.5 + k / seg); p = p + (d * math.cos(el) + np.array([0, 0, math.sin(el)])) * L / seg; sp.append(p.copy())
        dead = i / n > .86; tint = np.array([1.35, 1.0, .55]) if dead else np.array([1, 1, 1]) * rs.uniform(.75, 1.15)
        for k in range(seg):
            a, b = sp[k], sp[k + 1]; t = (k + .5) / seg; wd = .62 * math.sin(math.pi * min(1, .12 + t * .92)) ** .7
            if hi:
                for q in range(3):
                    c = a + (b - a) * (q / 3); f = (b - a) / np.linalg.norm(b - a)
                    for sg in (1, -1):
                        o = len(V); tip = c + s * sg * wd + f * wd * .75 - np.array([0, 0, .28 * wd + .05 * rs.rand()]); V += [c, c + f * .085, tip]; F.append((o, o + 1, o + 2) if sg < 0 else (o, o + 2, o + 1)); C += [tint * .7, tint * .8, tint * 1.15]
            for sg in ((1, -1) if not hi else (1,)):
                ww = .03 if hi else wd * .75; o = len(V); dz = np.array([0, 0, -.0 if hi else -.25 * wd]); V += [a, b, b + s * sg * ww + dz, a + s * sg * ww + dz]; F.append((o, o + 3, o + 2, o + 1) if sg > 0 else (o, o + 1, o + 2, o + 3)); C += [tint * .8] * 2 + [tint] * 2
    parts.append(mesh("f", V, F, "leaf", smooth=False, colors=np.array(C)))
    done(name, parts, at)


palm("palm_a", 11, 1, 1, True, (0, 0)); palm("palm_b", 8, -1.3, 5, True, (8, 0)); palm("palm_lo", 10, .8, 3, False, (16, 0))

# ---- rochers et éclats ----
for i, (n, s) in enumerate((("rock_a", (1, .8, .6)), ("rock_b", (.8, 1.1, .75)), ("rock_c", (1.2, .7, .45)))):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=4, radius=.6); o = bpy.context.object; o.data.materials.append(mat("limestone")); me = o.data; pl = [(R.normal(size=3), R.uniform(.30, .46)) for _ in range(16)]
    for v in me.vertices:
        p = np.array(v.co)
        for q, dd in pl:
            q = q / np.linalg.norm(q); e = p.dot(q) - dd
            if e > 0: p = p - q * e * .96
        v.co = Vector(p * np.array(s) * 1.35)
    m = o.modifiers.new("d", "DECIMATE"); m.ratio = .16; bpy.ops.object.modifier_apply(modifier="d"); boxuv(o, .5); done(n, [o], (24 + i * 3, 0))


# ---- traîneau de cèdre, bloc, cordes ----
def sledge(at):
    p = []
    for s in (-1, 1):
        prof = [(-1.9, .34), (-1.75, .16), (-1.45, .07), (1.7, .07)]; V, F = [], []
        for y, z in prof:
            for dx in (-.09, .09): V += [(s * .55 + dx, y, z - .07), (s * .55 + dx, y, z + .13)]
        for i in range(3):
            b = i * 4; F += [(b, b + 4, b + 5, b + 1), (b + 2, b + 3, b + 7, b + 6), (b + 1, b + 5, b + 7, b + 3), (b, b + 2, b + 6, b + 4)]
        F += [(0, 1, 3, 2), (12, 14, 15, 13)]; r = mesh("r", V, F, "wood", smooth=False); boxuv(r); p.append(r)
    for y in (-1.35, -.45, .45, 1.35): p.append(box("c", (1.45, .16, .12), (0, y, .25), "wood"))
    done("sledge", p, at)


sledge((0, 12))
b = box("block", (1.25, 1.9, .95), (0, 0, .31 + .475), "limestone", bevel=.035, jitter=.02, seed=3); done("sledge_block", [b], (4, 12))
done("sledge_rope", [tube("l%d" % i, [(s * .5, -1.3, .3), (s * .5, -2.2, .55), (s * .42, -4, 1.02), (s * .42, -13.5, 1.05)], .022, "rope", 5) for i, s in enumerate((-1, 1))] + [tube("n%d" % i, [(-.62, y, .3), (-.655, y, .8), (-.63, y, 1.29), (.63, y, 1.29), (.655, y, .8), (.62, y, .3)], .02, "rope", 5) for i, y in enumerate((-.55, .5))], (8, 18))

# ---- poteries, paniers, outils ----
done("jar_a", [lathe("j", [(.06, 0), (.16, .08), (.235, .26), (.24, .40), (.17, .56), (.085, .64), (.08, .70), (.115, .74), (.10, .745), (.065, .70), (.06, .6)], "clay", 18)], (12, 12))
done("jar_b", [lathe("j", [(.10, 0), (.17, .05), (.21, .16), (.18, .28), (.13, .32), (.16, .36), (.14, .36), (.11, .32)], "clay", 16)], (13.5, 12))
done("basket", [lathe("j", [(.17, 0), (.24, .06), (.29, .2), (.31, .28), (.29, .285), (.26, .2), (.2, .08), (0.01, .06)], "thatch", 18)], (15, 12))
done("mallet", [lathe("h", [(.02, 0), (.022, .16), (.055, .18), (.07, .26), (.055, .33), (.01, .345)], "wood", 10)], (16.5, 12))
done("chisel", [lathe("h", [(.012, 0), (.013, .17), (.003, .23)], "copper", 6)], (17.5, 12))
done("torch", [tube("m", [(0, 0, 0), (0, 0, .46)], [.018, .026], "wood", 8), lathe("h", [(.03, .42), (.052, .46), (.058, .56), (.05, .64), (.02, .66)], "linen", 10)] + [tube("c", [(.055 * math.cos(a), .055 * math.sin(a), .47 + .012 * a / 3) for a in np.linspace(0, 12.5, 40)], .006, "rope", 4)], (18.5, 12))
done("lever", [tube("l", [(0, 0, 0), (0, 0, 2.6)], [.05, .035], "wood", 7)], (19.5, 12))
done("ladder", [tube("a", [(s * .24, 0, 0), (s * .2, 0, 4)], .035, "wood", 6) for s in (-1, 1)] + [tube("b", [(-.23, 0, .35 + i * .38), (.23, 0, .35 + i * .38)], .02, "wood", 5) for i in range(10)], (21, 12))

# ---- sarcophage de Khéops : 2,28 x 0,99 x 1,05 m, angle brisé ----
def sarco():
    bm = bmesh.new(); L, W, H, t, d = 1.14, .495, 1.05, .15, .87
    def ring(x, y, z): return [bm.verts.new(v) for v in ((-x, -y, z), (x, -y, z), (x, y, z), (-x, y, z))]
    a, b, c, e = ring(L, W, 0), ring(L, W, H), ring(L - t, W - t, H), ring(L - t, W - t, H - d)
    for r, s in ((a, b), (b, c), (c, e)):
        for i in range(4): bm.faces.new((r[i], r[(i + 1) % 4], s[(i + 1) % 4], s[i]))
    bm.faces.new(e)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=7, use_grid_fill=True)
    for v in bm.verts:
        q = (v.co - Vector((L, -W, H))).length; k = max(0, .52 - q)
        if k > 0: v.co.z -= k * 1.15 * (1 + .5 * R.rand()); v.co.x -= k * .22 * R.rand()
        v.co += Vector(R.uniform(-.004, .004, 3))
    me = bpy.data.meshes.new("s"); bm.to_mesh(me); bm.free(); me.materials.append(mat("granite")); o = bpy.data.objects.new("s", me); bpy.context.scene.collection.objects.link(o); boxuv(o); return o
done("sarcophagus", [sarco()], (24, 12))


# ---- maisons de brique crue, abris ----
def house(name, w, d, h, seed, at):
    p = []; rs = np.random.RandomState(seed)
    def wall(x0, y0, x1, y1, hh, door=False):
        L = math.hypot(x1 - x0, y1 - y0); n = max(2, int(L / .5)); ux, uy = (x1 - x0) / L, (y1 - y0) / L; nx, ny = uy, -ux; V, F = [], []; rows = 5
        for i in range(n + 1):
            for j in range(rows + 1):
                t = j / rows; bat = .16 * (1 - t); wob = .035 * math.sin(i * 1.7 + j * 2.1 + seed); top = (.09 * math.sin(i * 1.3 + seed) if j == rows else 0)
                V.append((x0 + ux * L * i / n + nx * (bat + wob), y0 + uy * L * i / n + ny * (bat + wob), hh * t + top)); V.append((x0 + ux * L * i / n - nx * .3, y0 + uy * L * i / n - ny * .3, hh * t + top))
        q = lambda i, j, s: (i * (rows + 1) + j) * 2 + s
        for i in range(n):
            for j in range(rows):
                if door and abs((i + .5) / n - .5) * L < .55 and j < rows - 1: continue
                F += [(q(i, j, 0), q(i + 1, j, 0), q(i + 1, j + 1, 0), q(i, j + 1, 0)), (q(i, j, 1), q(i, j + 1, 1), q(i + 1, j + 1, 1), q(i + 1, j, 1))]
            F.append((q(i, rows, 0), q(i + 1, rows, 0), q(i + 1, rows, 1), q(i, rows, 1)))
        o = mesh("w", V, F, "mud", smooth=False); boxuv(o, .5); p.append(o)
    a, b = w / 2, d / 2; wall(-a, -b, a, -b, h, True); wall(a, -b, a, b, h); wall(a, b, -a, b, h); wall(-a, b, -a, -b, h)
    p.append(box("roof", (w - .3, d - .3, .12), (0, 0, h - .35), "mud")); p.append(box("dark", (1.2, .05, 1.9), (0, -b + .42, .95), "eye")); p.append(box("lint", (1.5, .4, .14), (0, -b - .02, h * .8 + .05), "wood"))
    for i in range(int(w / .8)): p.append(tube("beam", [(-a + .5 + i * .8, -b - .35, h - .45), (-a + .5 + i * .8, -b + .3, h - .45)], .06, "wood", 6))
    done(name, p, at)
house("house_a", 5.5, 4.5, 2.7, 1, (0, 26)); house("house_b", 8, 5, 3.0, 2, (10, 26))

def awning(at):
    p = [tube("p", [(x, y, 0), (x * .97, y, 2.35 + (.25 if y > 0 else 0))], .05, "wood", 6) for x in (-2.4, 0, 2.4) for y in (-1.5, 1.5)]; V, F = [], []; n, m = 16, 10
    for i in range(n + 1):
        for j in range(m + 1): x, y = -2.7 + 5.4 * i / n, -1.8 + 3.6 * j / m; V.append((x, y, 2.38 + .07 * (y + 1.5) - .20 * abs(math.sin(math.pi * (x + 2.4) / 2.4)) * math.cos(y * .8) ** 2 - (.12 if j in (0, m) else 0)))
    F = [(i * (m + 1) + j, (i + 1) * (m + 1) + j, (i + 1) * (m + 1) + j + 1, i * (m + 1) + j + 1) for i in range(n) for j in range(m)]
    c = mesh("c", V, F, "linen"); boxuv(c); p.append(c); done("awning", p, at)
awning((22, 26))


# ---- bateau de charge du journal de Merer ----
def boat(name, L, W, at, load):
    p = []; n, m = 34, 12; V, F = [], []
    for i in range(n + 1):
        t = i / n * 2 - 1; hw = W / 2 * max(.02, 1 - abs(t) ** 2.6) ** .62; sheer = .10 * L * abs(t) ** 3.2; keel = -.075 * L * (1 - abs(t) ** 2.4) + sheer * .92
        for j in range(m + 1): a = math.pi * j / m; V.append((hw * math.cos(a) * (1 if True else 0), t * L / 2, sheer + (keel - sheer) * math.sin(a) ** .8 + .35))
    F = [(i * (m + 1) + j, i * (m + 1) + j + 1, (i + 1) * (m + 1) + j + 1, (i + 1) * (m + 1) + j) for i in range(n) for j in range(m)]
    h = mesh("h", V, F, "wood"); boxuv(h, .6); p.append(h); D, G = [], []
    for i in range(n + 1): t = i / n * 2 - 1; hw = W / 2 * max(.02, 1 - abs(t) ** 2.6) ** .62 * .985; z = .10 * L * abs(t) ** 3.2 + .22; D += [(-hw, t * L / 2, z), (hw, t * L / 2, z)]
    G = [(i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2) for i in range(n)]; k = mesh("d", D, G, "wood", smooth=False); boxuv(k, .6); p.append(k)
    for s in (-1, 1): p.append(tube("b", [(s * W / 2 * max(.02, 1 - abs(t) ** 2.6) ** .62, t * L / 2, .10 * L * abs(t) ** 3.2 + .37) for t in np.linspace(-1, 1, 24)], .06, "wood", 5))
    for s in (-1, 1): p.append(tube("post", [(0, s * L * .5, .10 * L + .3), (0, s * L * .535, .10 * L + 1.1), (0, s * L * .53, .10 * L + 1.9)], [.16, .13, .2], "thatch", 8))
    mh = L * .52; my = -.06 * L; p.append(tube("m", [(-.35, my, .2), (0, my, mh)], .09, "wood", 7)); p.append(tube("m", [(.35, my, .2), (0, my, mh)], .09, "wood", 7))
    y0 = my - .25; yw = W * .95; V, F = [], []; a, b = 14, 14
    for i in range(a + 1):
        for j in range(b + 1): u, v = i / a * 2 - 1, j / b; V.append((u * yw * (.82 + .18 * v), y0 - .95 * math.sin(math.pi * v) * (1 - .55 * u * u) - .1, mh * .28 + mh * .68 * v))
    F = [(i * (b + 1) + j, (i + 1) * (b + 1) + j, (i + 1) * (b + 1) + j + 1, i * (b + 1) + j + 1) for i in range(a) for j in range(b)]
    s = mesh("s", V, F, "linen"); boxuv(s, .5); p.append(s)
    for z in (.28, .96): p.append(tube("y", [(-yw * 1.06, y0, mh * z), (0, y0 - .06, mh * z + .12), (yw * 1.06, y0, mh * z)], .055, "wood", 6))
    for y in (-L * .46, L * .46): p.append(tube("st", [(0, my, mh), (0, y, .10 * L * .75 + .4)], .018, "rope", 4))
    for s in (-1, 1): p.append(tube("oar", [(s * W * .22, L * .33, 1.9), (s * W * .42, L * .5, -.5)], [.04, .06], "wood", 5)); p.append(box("blade", (.06, .34, 1.1), (s * W * .43, L * .505, -.75), "wood", rot=(.35, 0, 0)))
    if load:
        for y in (-.24, .06, .22): p.append(box("st", (1.5, 1.9, 1.05), (R.uniform(-.2, .2), y * L * .62 + 1.2, .22 + .52), "white", bevel=.04, seed=int(y * 100) + 40))
    done(name, p, at)
boat("boat_cargo", 19, 4.6, (0, 45), True); boat("boat_small", 9, 2.0, (10, 45), False)

# ---- foyer, pains, statue-colonne de la stèle ----
done("fire", [box("s%d" % i, (.24, .2, .18), (.42 * math.cos(a), .42 * math.sin(a), .07), "limestone", rot=(0, 0, a), jitter=.03, seed=i) for i, a in enumerate(np.linspace(0, 5.6, 9))] + [tube("w%d" % i, [(.3 * math.cos(a), .3 * math.sin(a), .04), (-.1 * math.cos(a), -.1 * math.sin(a), .2)], .035, "wood", 5) for i, a in enumerate((.3, 1.7, 3.2, 4.6))], (28, 12))
done("shrub", [mesh("l", *(lambda V, F: (V, F))(*[sum((x[k] for x in [([(0, 0, 0), (math.cos(a) * r + .03, math.sin(a) * r, h), (math.cos(a) * r * 1.15, math.sin(a) * r * 1.15 + .04, h * 1.08)], None) for a, r, h in zip(R.uniform(0, 6.28, 170), R.uniform(.12, .6, 170), R.uniform(.15, .55, 170))]), []) if k == 0 else [(i * 3, i * 3 + 1, i * 3 + 2) for i in range(170)] for k in (0, 1)]), "leaf", smooth=False)], (31, 12))

for o, _ in keep:
    if not o.data.color_attributes: vary(o, .10, len(o.name))
print("TRIS", {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o, _ in keep})
export("props.glb", [o for o, _ in keep])
for o, a in keep: o.location = (*a, 0)
shot("props1.png", (14, -30, 14), (13, 4, 3.5), 38, size=(1100, 600)); shot("props2.png", (12, 6, 16), (12, 34, 2), 32, size=(1100, 600))
