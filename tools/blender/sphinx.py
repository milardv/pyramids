"""Sphinx de Gizeh sculpté en champs de distance (dimensions réelles : 73 m de long, 20 m de haut), tête à l'est (+X)."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *
import openvdb as vdb

NEW = "neuf" in sys.argv                                            # version d'origine : peinte, nez intact, barbe
rs = np.random.RandomState(4)
_n = rs.rand(64, 64, 64).astype(np.float32)


def noise(x, y, z):
    xi, yi, zi = np.floor(x).astype(int), np.floor(y).astype(int), np.floor(z).astype(int)
    fx, fy, fz = x - xi, y - yi, z - zi; fx, fy, fz = [t * t * (3 - 2 * t) for t in (fx, fy, fz)]
    g = lambda a, b, c: _n[(xi + a) & 63, (yi + b) & 63, (zi + c) & 63]
    l = lambda a, b, t: a + (b - a) * t
    return l(l(l(g(0, 0, 0), g(1, 0, 0), fx), l(g(0, 1, 0), g(1, 1, 0), fx), fy), l(l(g(0, 0, 1), g(1, 0, 1), fx), l(g(0, 1, 1), g(1, 1, 1), fx), fy), fz) - .5


def ell(p, c, r):
    x, y, z = [(p[i] - c[i]) / r[i] for i in range(3)]; k0 = np.sqrt(x * x + y * y + z * z)
    k1 = np.sqrt((x / r[0]) ** 2 + (y / r[1]) ** 2 + (z / r[2]) ** 2); return k0 * (k0 - 1) / (k1 + 1e-6)


def rbox(p, c, b, r):
    q = [np.abs(p[i] - c[i]) - b[i] + r for i in range(3)]
    return np.sqrt(sum(np.maximum(a, 0) ** 2 for a in q)) + np.minimum(np.maximum(np.maximum(q[0], q[1]), q[2]), 0) - r


def cap(p, a, b, ra, rb):
    a, b = np.array(a, float), np.array(b, float); ba = b - a; pa = [p[i] - a[i] for i in range(3)]
    h = np.clip(sum(pa[i] * ba[i] for i in range(3)) / ba.dot(ba), 0, 1)
    return np.sqrt(sum((pa[i] - ba[i] * h) ** 2 for i in range(3))) - (ra + (rb - ra) * h)


def su(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)
def ss(a, b, k): return -su(-a, b, k)


def body(p):
    x, y, z = p; ay = np.abs(y); q = (x, ay, z)
    d = rbox(q, (-6, 0, 6.2), (27, 5.2, 6.4), 3.6)
    d = su(d, ell(q, (-27, 4.6, 5.4), (9.5, 5.0, 7.0)), 2.6)                 # cuisses
    d = su(d, cap(q, (-30, 8, 1.4), (-16, 8.4, 1.3), 1.9, 1.7), 1.2)       # pattes arrière
    d = su(d, ell(q, (13, 0, 6.2), (8.6, 6.2, 6.6)), 2.2)                    # poitrail
    d = su(d, ell(q, (12, 5.2, 5), (7, 3.2, 6)), 1.6)                      # épaules
    d = su(d, cap(q, (14.6, 0, 9.4), (15.0, 0, 12.4), 4.2, 2.7), 1.4)           # cou
    paw = rbox(q, (27, 5.1, 1.7), (13.5, 2.3, 1.9), 1.1)
    paw = su(paw, ell(q, (39, 5.1, 1.6), (3.2, 2.7, 2.1)), .8)
    for t in (-1.35, -.45, .45, 1.35): paw = ss(paw, cap(q, (38.6, 5.1 + t * 1.0 + .0, 2.6), (43, 5.1 + t * 1.15, .4), .16, .2), .25)
    d = su(d, paw, .9)
    st = z * 1.15 + 1.5 * noise(x * .1 + 9, y * .14, z * .25) + .35 * noise(x * .5, y * .5, z * .3)
    band = np.abs((st % 1.9) / 1.9 - .5) * 2                                # strates tendres et dures
    if NEW: return np.maximum(d, -z - .5)
    worn = np.clip((z - 3.4) / 2.5, 0, 1) * np.clip((40 - x) / 26 + .2, 0, 1)
    d = d + worn * (.75 * (1 - band ** .7) - .15) + worn * .8 * noise(x * .45, y * .45, z * 1.7) + .28 * noise(x * 1.3, y * 1.3, z * 3) + .1 * noise(x * 3, y * 3, z * 6)
    course = np.abs((z % .85) / .85 - .5) * 2                                # parement de blocs restauré en bas
    low = np.clip((4.2 - z) / 1.2, 0, 1); d = d + low * .07 * (course > .9)
    return np.maximum(d, -z - .5)


def head(p):
    x, y, z = p; ay = np.abs(y); q = (x, ay, z); c = 16.2                     # centre du crâne ; visage vers +X
    d = ell(q, (c - .6, 0, 16.9), (3.0, 2.35, 2.9))
    d = su(d, ell(q, (c + .7, 0, 15.6), (2.25, 2.0, 2.5)), .9)
    d = su(d, ell(q, (c + 1.5, 0, 13.75), (1.35, 1.3, .8)), .6)           # menton
    d = su(d, ell(q, (c + 1.45, 1.25, 15.2), (.95, .75, .8)), .7)            # pommettes
    d = su(d, ell(q, (c + 2.35, .55, 16.75), (.5, 1.1, .26)), .35)           # arcades
    d = ss(d, ell(q, (c + 2.72, .98, 16.2), (.55, .62, .34)), .28)           # orbites
    d = su(d, ell(q, (c + 2.18, .98, 16.18), (.42, .52, .27)), .06)          # yeux
    d = su(d, cap(q, (c + 2.35, .45, 16.45), (c + 2.2, 1.7, 16.42), .09, .05), .1)
    d = su(d, cap(q, (c + 2.5, 0, 16.6), (c + 2.75, 0, 15.75), .3, .46), .28)
    brk = np.maximum(ell(q, (c + 3.3, 0, 15.6), (.75, .85, .95)), 0 * x - 9)
    if NEW: d = su(d, cap(q, (c - .1 + 2.0, 0, 13.4), (c + 1.7, 0, 10.8), .42, .62), .15)
    else: d = np.maximum(d, -(brk + .25 * noise(x * 2, y * 2, z * 2)))       # nez brisé
    d = su(d, ell(q, (c + 2.45, 0, 14.72), (.5, .9, .2)), .14)            # lèvres
    d = su(d, ell(q, (c + 2.42, 0, 14.42), (.5, .74, .2)), .14)
    d = ss(d, cap(q, (c + 2.95, 0, 14.57), (c + 2.5, .85, 14.6), .07, .05), .08)
    d = su(d, ell(q, (c - .1, 2.45, 16.0), (.42, .4, .85)), .2)              # oreilles
    nem = ell(q, (c - .75, 0, 17.35), (3.15, 2.75, 2.75))                    # némès : coiffe
    front = x - (c + 1.35 + .35 * np.clip(z - 17.5, 0, 3)); band = 17.35 - z
    nem = np.maximum(nem, -np.maximum(-(x - (c + .2)), z - 17.55))
    flare = np.clip((18 - z) / 5.2, 0, 1); w = 2.55 + 2.35 * flare ** .8
    lap = rbox(q, (c - .95, 0, 15.4), (1.35, 1, 3.0), .5); lap = np.maximum(np.abs(x - (c - .75 + .2 * flare)) - (1.15 - .35 * flare), np.maximum(ay - w, np.maximum(z - 18.2, 12.55 - z))) * .8 - .12
    stripe = np.abs(((z + ay * .28) % .52) / .52 - .5) * 2
    nem = su(nem, lap, .5) + .055 * np.clip(stripe * 2 - .9, 0, 1)
    d = su(d, nem, .12)
    d = su(d, cap(q, (c + 1.95, 0, 17.55), (c + 1.9, 0, 18.35), .3, .22), .2)     # uraeus usé
    d = su(d, cap(q, (c - 1.0, 0, 9.0), (c - .9, 0, 13.6), 3.1, 1.75), .5)
    st = np.abs(((z + .3 * noise(x * .3, y * .3, z * .3)) % 1.05) / 1.05 - .5) * 2
    neck = 0 if NEW else np.clip((13.6 - z) / 1.2, 0, 1); d = d if NEW else d + neck * (.42 * (1 - st ** .7) - .05) + .07 * noise(x * 2.3, y * 2.3, z * 5) + .03 * noise(x * 6, y * 6, z * 9)
    return np.maximum(d, 10.6 - z)


def solid(f, lo, hi, h):
    ax = [np.arange(lo[i], hi[i], h, np.float32) for i in range(3)]; p = np.meshgrid(*ax, indexing="ij"); d = f(p).astype(np.float32)
    g = vdb.FloatGrid(); g.background = 9.0; g.copyFromArray(d)
    v, q = g.convertToQuads(isovalue=0.0); v = v * h + np.array(lo); return v, q


def make(name, f, lo, hi, h, target, dirty):
    v, q = solid(f, lo, hi, h); ob = mesh(name, v, q, "limestone")
    m = ob.modifiers.new("d", "DECIMATE"); m.ratio = min(1, target / (len(q) * 2)); bpy.context.view_layer.objects.active = ob; ob.select_set(True); bpy.ops.object.modifier_apply(modifier="d")
    me = ob.data; n = len(me.vertices); co = np.zeros(n * 3, np.float32); me.vertices.foreach_get("co", co); co = co.reshape(-1, 3)
    no = np.zeros(n * 3, np.float32); me.vertices.foreach_get("normal", no); no = no.reshape(-1, 3)
    ao = np.zeros(n)
    for s, w in ((.35, .25), (1.0, .3), (2.6, .45)):
        q = co + no * s; ao += w * np.clip(f([q[:, 0], q[:, 1], q[:, 2]]) / s, 0, 1)
    ao = np.clip(.25 + .85 * ao, 0, 1); c = np.repeat(ao[:, None], 3, 1)
    k = noise(co[:, 0] * .3, co[:, 1] * .3, co[:, 2] * .9)[:, None]; c = c * (1 + dirty * k * np.array([.5, .6, .8]))
    if NEW:
        x, y, z = co.T; ay = np.abs(y); c = np.tile([.90, .80, .62], (n, 1)) * ao[:, None]
        if name.endswith("head"):
            face = (x > 17.0) & (ay < 2.3) & (z > 12.9) & (z < 17.75) & ~((ay > 2.05) & (z < 15)); hair = ~face & (z > 11.6)
            st = ((z + ay * .28) % .52) / .52 > .5; c[hair] = np.where(st[hair][:, None], [.80, .56, .16], [.05, .13, .42]) * ao[hair][:, None]; c[face] = np.array([.56, .20, .10]) * ao[face][:, None]
            eye = (np.hypot((ay - .98) / .46, (z - 16.18) / .2) < 1) & (x > 18); c[eye] = [.9, .87, .8]; pup = (np.hypot(ay - .98, z - 16.18) < .15) & (x > 18); c[pup] = [.02, .02, .02]
        else: c *= np.array([1.0, .82, .66])
    paint(ob, c); boxuv(ob, .25)
    print(name, len(me.polygons)); return ob


reset()
a = make("sphinx_body", body, (-40, -15, -.6), (46, 15, 17), .3, 46000, .5)
b = make("sphinx_head", head, (9, -6, 10.4), (21, 6, 21.4), .085, 44000, .35)
export("sphinx_new.glb" if NEW else "sphinx.glb")
S = "_new" if NEW else ""
shot("sphinx%s.png" % S, (62, -34, 9), (12, 0, 9), 45, sun=(55, 0, 60)); shot("sphinx_face%s.png" % S, (36, -10, 15), (16, 0, 15.6), 60, sun=(50, 0, 60), color="VERTEX")
