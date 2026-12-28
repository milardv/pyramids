"""Char égyptien léger (XVIIIe dynastie : caisse ajourée, roues à six rayons, joug) et ses chevaux, découpés aux articulations."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *
import openvdb as vdb
F = np.float32


def ell(p, c, r):
    x, y, z = [(p[i] - c[i]) / r[i] for i in range(3)]; k = np.sqrt(x * x + y * y + z * z); return k * (k - 1) / (np.sqrt((x / r[0]) ** 2 + (y / r[1]) ** 2 + (z / r[2]) ** 2) + 1e-6)


def cap(p, a, b, ra, rb, fl=1.):
    a, b = np.array(a, F), np.array(b, F); s = (1, 1 / fl, 1); ba = (b - a) * s; pa = [(p[i] - a[i]) * s[i] for i in range(3)]; h = np.clip(sum(pa[i] * ba[i] for i in range(3)) / ba.dot(ba), 0, 1)
    return np.sqrt(sum((pa[i] - ba[i] * h) ** 2 for i in range(3))) - (ra + (rb - ra) * h)


def su(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)


def corps(p):
    x, y, z = p; q = (x, np.abs(y), z)
    d = ell(p, (0, 0, 1.05), (.66, .27, .325)); d = su(d, ell(q, (.42, .06, 1.08), (.36, .20, .37)), .12); d = su(d, ell(q, (-.50, .07, 1.14), (.36, .20, .33)), .12); d = su(d, ell(p, (.36, 0, 1.38), (.30, .07, .10)), .08)
    d = su(d, cap(p, (.60, 0, 1.18), (.86, 0, 1.50), .235, .165, .66), .12); d = su(d, cap(p, (.86, 0, 1.50), (1.02, 0, 1.76), .165, .118, .66), .06)
    d = su(d, cap(p, (1.04, 0, 1.79), (1.36, 0, 1.46), .108, .070, .82), .05); d = su(d, ell(q, (1.12, .035, 1.66), (.13, .055, .12)), .04); d = su(d, ell(p, (1.385, 0, 1.425), (.085, .066, .07)), .04)
    d = su(d, ell(q, (1.155, .075, 1.735), (.035, .02, .03)), .02); d = np.maximum(d, -ell(q, (1.445, .036, 1.44), (.02, .014, .022)))
    d = su(d, cap(q, (1.00, .055, 1.87), (1.01, .075, 2.01), .034, .006), .02)
    crin = cap(p, (.42, 0, 1.44), (.70, 0, 1.62), .035, .04, .5); crin = np.minimum(crin, cap(p, (.70, 0, 1.62), (.93, 0, 1.90), .045, .05, .5)); d = su(d, crin, .02); return su(d, cap(p, (1.02, 0, 1.93), (1.13, 0, 1.80), .035, .02), .02)


def av_haut(p): return su(cap(p, (0, 0, .02), (0, 0, -.25), .115, .075, .85), su(cap(p, (0, 0, -.25), (0, 0, -.48), .072, .048), ell(p, (.008, 0, -.48), (.055, .05, .06)), .03), .05)
def bas(p, h): d = cap(p, (0, 0, 0), (0, 0, -h + .14), .046, .032); d = su(d, ell(p, (-.005, 0, -h + .14), (.045, .04, .045)), .03); d = su(d, cap(p, (0, 0, -h + .12), (.045, 0, -h + .06), .034, .04), .02); s = cap(p, (.04, 0, -h + .075), (.058, 0, -h + .01), .045, .062); return su(d, np.maximum(s, -h - p[2]), .012)
def ar_haut(p): return su(su(ell(p, (.02, 0, -.10), (.20, .105, .27)), cap(p, (.02, 0, -.2), (-.12, 0, -.50), .11, .055, .8), .07), ell(p, (-.15, 0, -.52), (.06, .045, .065)), .04)
def queue(p): d = cap(p, (0, 0, 0), (-.10, 0, -.10), .035, .045); d = su(d, cap(p, (-.10, 0, -.10), (-.17, 0, -.45), .055, .07), .04); return su(d, cap(p, (-.17, 0, -.45), (-.16, 0, -.80), .065, .012), .04)


def piece(name, f, lo, hi, h, target, col, at):
    ax = [np.arange(lo[i], hi[i], h, dtype=F) for i in range(3)]; g = vdb.FloatGrid(); g.background = 9.; g.copyFromArray(f(np.meshgrid(*ax, indexing="ij")).astype(F)); v, q = g.convertToQuads(isovalue=0.); v = v * h + np.array(lo)
    ob = mesh(name, v, q, "hair"); bpy.context.view_layer.objects.active = ob; m = ob.modifiers.new("d", "DECIMATE"); m.ratio = min(1, target / len(q) / 2); bpy.ops.object.modifier_apply(modifier="d"); n = len(ob.data.vertices); co = np.zeros(n * 3, F); ob.data.vertices.foreach_get("co", co); co = co.reshape(-1, 3)
    paint(ob, col(co)); boxuv(ob, 1.); ob.location = at; return ob


BAI, NOIR = np.array([.30, .125, .05], F), np.array([.035, .022, .016], F)
def c_corps(c):
    x, y, z = c.T; o = np.tile(BAI, (len(c), 1)); o *= (.72 + .5 * np.clip((z - .75) / .7, 0, 1))[:, None]; k = np.clip((x - 1.27) / .1, 0, 1)[:, None]; o = o * (1 - k) + NOIR * k
    ligne = np.where(x < .7, 1.445 + (x - .42) * .6, 1.62 + (x - .7) * 1.22) ; o[(x > .3) & (x < 1.0) & (z > ligne - .015) & (np.abs(y) < .035)] = NOIR; o[(z > 1.9)] = NOIR; o[(np.hypot(x - 1.165, z - 1.738) < .027) & (np.abs(y) > .066)] = [.01, .008, .006]
    housse = (x > -.42) & (x < .34) & (z > 1.02); o[housse] = [.80, .74, .60]; b = housse & ((x < -.34) | (x > .26) | (z < 1.09)); o[b] = [.55, .10, .05]; o[housse & (np.abs(((x + .04) / .19) % 1 - .5) < .12) & ~b] = [.05, .16, .42]; return o
def c_bas(c): z = c[:, 2]; k = np.clip((-.06 - z) / .14, 0, 1)[:, None]; o = BAI * .8 * (1 - k) + NOIR * k; return o
def c_haut(c): return np.tile(BAI * .88, (len(c), 1))


reset()
piece("cheval", corps, (-.95, -.36, .6), (1.6, .36, 2.1), .016, 9000, c_corps, (0, 0, 0))
piece("av_haut", av_haut, (-.2, -.16, -.62), (.2, .16, .2), .012, 700, c_haut, (.46, 0, 1.0)); piece("av_bas", lambda p: bas(p, .52), (-.12, -.1, -.56), (.16, .1, .1), .009, 900, c_bas, (.46, 0, .52))
piece("ar_haut", ar_haut, (-.3, -.16, -.66), (.3, .16, .24), .012, 800, c_haut, (-.56, 0, 1.06)); piece("ar_bas", lambda p: bas(p, .54), (-.12, -.1, -.58), (.16, .1, .1), .009, 900, c_bas, (-.71, 0, .54))
piece("queue", queue, (-.32, -.12, -.9), (.1, .12, .1), .014, 500, lambda c: np.tile(NOIR, (len(c), 1)), (-.80, 0, 1.30))
# harnais et plumet, solidaires du corps
P = []; ring = lambda c, a, b, n=22: [(c[0] + a[0] * math.cos(t) + b[0] * math.sin(t), c[1] + a[1] * math.cos(t) + b[1] * math.sin(t), c[2] + a[2] * math.cos(t) + b[2] * math.sin(t)) for t in np.linspace(0, 6.2832, n + 1)]
P.append(tube("h1", ring((.52, 0, 1.13), (0, .285, 0), (-.05, 0, .37)), .016, "red", 6)); P.append(tube("h2", ring((.50, 0, 1.13), (0, .29, 0), (-.05, 0, .375)), .008, "gold", 5)); P.append(tube("h3", ring((1.25, 0, 1.575), (0, .086, 0), (.06, 0, .075), 14), .009, "gold", 5)); P.append(tube("h4", ring((1.075, 0, 1.76), (0, .105, 0), (-.10, 0, .115), 14), .010, "red", 5))
P.append(lathe("pl0", [(.0, 1.90), (.045, 1.905), (.05, 1.95), (.03, 1.99), (0, 2.0)], "gold", 10, (1.03, 0, 0)))
for i, a in enumerate(np.linspace(-.75, .75, 7)):
    L = .40 - .07 * abs(a); pts = [(1.03 - .10 * (t ** 2), math.sin(a) * L * t * .75, 1.97 + math.cos(a) * L * t) for t in np.linspace(0, 1, 7)]; P.append(tube("pl%d" % i, pts, [.010, .022, .034, .042, .044, .036, .006], ("red", "white", "lapis", "white")[i % 4], 6))
join("harnais", P)

# le char : origine sous l'essieu, timon vers +x
C = []; ZE, RR = .48, .48; pl = [(-.10, .46), (.18, .47), (.38, .40), (.50, .24), (.54, 0), (.50, -.24), (.38, -.40), (.18, -.47), (-.10, -.46)]
floor = [(x, y, .56) for x, y in pl]; n = len(pl); vs = floor + [(x, y, .52) for x, y in pl]; C.append(mesh("sol", vs, [list(range(n))[::-1], list(range(n, 2 * n))] + [[i, (i + 1) % n, n + (i + 1) % n, n + i] for i in range(n)], "wood", False)); boxuv(C[-1])
sm = lambda pts, k=5: [tuple(np.array(a) * (1 - t) + np.array(b) * t) for a, b in zip(pts, pts[1:]) for t in np.linspace(0, 1, k, endpoint=False)] + [pts[-1]]
haut = [(-.14, .47, .58), (-.17, .47, .95), (-.06, .47, 1.24), (.18, .47, 1.33)] + [(x, y, 1.36) for x, y in pl[2:-2]] + [(.18, -.47, 1.33), (-.06, -.47, 1.24), (-.17, -.47, .95), (-.14, -.47, .58)]
C.append(tube("rampe", sm(haut), .021, "wood", 8)); C.append(tube("rampe_or", sm([(x, y, 1.385) for x, y in pl[2:-2]]), .012, "gold", 6)); C.append(tube("lisse", sm([(x, y, .57) for x, y in pl]), .022, "gold", 6))
for x, y in (pl[1], pl[2], pl[4], pl[6], pl[7]): C.append(tube("m", [(x, y, .56), (x, y, 1.34)], .014, "wood", 6))
# caisse : panneaux de cuir peints, bordés d'or
arc = sm(pl[1:-1], 3); V = [(x * 1.005, y * 1.005, z) for z in (.58, 1.02) for x, y in arc]; k = len(arc); C.append(mesh("cuir", V, [[i, i + 1, k + i + 1, k + i] for i in range(k - 1)] + [[k + i, k + i + 1, i + 1, i] for i in range(k - 1)], "red")); boxuv(C[-1]); C.append(tube("bord", [(x * 1.01, y * 1.01, 1.02) for x, y in arc], .015, "gold", 6))
for i in range(1, k - 1, 2): x, y = arc[i]; C.append(lathe("ros%d" % i, [(0, -.012), (.05, -.010), (.055, .0), (.02, .012), (0, .012)], ("gold", "turq")[i % 4 // 2], 12)); o = C[-1]; o.rotation_euler = (0, math.pi / 2, math.atan2(y, x + .25)); o.location = (x * 1.03, y * 1.03, .80)
C.append(tube("essieu", [(0, -.92, ZE), (0, .92, ZE)], .030, "wood", 10)); C.append(tube("timon", [(-.05, 0, .50), (.6, 0, .47), (1.1, 0, .62), (1.7, 0, .98), (2.55, 0, 1.44)], .030, "wood", 8)); C.append(tube("joug", [(2.5, -.74, 1.40), (2.5, -.62, 1.52), (2.5, -.45, 1.54), (2.5, -.2, 1.46), (2.5, 0, 1.46), (2.5, .2, 1.46), (2.5, .45, 1.54), (2.5, .62, 1.52), (2.5, .74, 1.40)], .026, "wood", 8))
for s in (-1, 1):
    C.append(tube("bout", [(2.5, s * .74, 1.40), (2.5, s * .78, 1.36)], .032, "gold", 8)); C.append(tube("etai", [(.50, s * .20, 1.34), (1.15, 0, .66)], .010, "rope", 5)); C.append(tube("fourche", [(2.44, s * .45, 1.52), (2.50, s * .62, 1.28), (2.52, s * .68, 1.05)], .016, "gold", 6)); C.append(tube("fourche", [(2.44, s * .45, 1.52), (2.50, s * .28, 1.28), (2.52, s * .22, 1.05)], .016, "gold", 6))
C.append(tube("carquois", [(-.05, -.52, 1.22), (.34, -.53, .62)], [.075, .055], "gold", 10)); C.append(tube("carq2", [(-.055, -.52, 1.23), (-.03, -.52, 1.19)], .08, "lapis", 10))
for i in range(5): C.append(tube("fl", [(-.05 + .012 * i, -.50 - .015 * (i % 3), 1.2), (-.15 + .02 * i, -.51 - .02 * (i % 3), 1.40)], .006, "wood", 4)); C.append(tube("emp", [(-.13 + .02 * i, -.508 - .02 * (i % 3), 1.36), (-.15 + .02 * i, -.51 - .02 * (i % 3), 1.41)], .014, "white", 4))
join("char", C)
R = []; circ = [(RR * math.cos(t), 0, RR * math.sin(t)) for t in np.linspace(0, 6.2832, 41)]; R.append(tube("jante", [(x * .96, 0, z * .96) for x, _, z in circ], .024, "wood", 8)); R.append(tube("bandage", circ, .013, "rope", 6))
for i in range(6): a = i * math.pi / 3; R.append(tube("rai", [(.05 * math.cos(a), 0, .05 * math.sin(a)), (.22 * math.cos(a), 0, .22 * math.sin(a)), (.45 * math.cos(a), 0, .45 * math.sin(a))], [.028, .017, .020], "wood", 8)); R.append(tube("bague", [(.085 * math.cos(a), 0, .085 * math.sin(a)), (.12 * math.cos(a), 0, .12 * math.sin(a))], .027, "gold", 8))
R.append(tube("moyeu", [(0, -.13, 0), (0, -.07, 0), (0, 0, 0), (0, .07, 0), (0, .13, 0)], [.038, .05, .07, .05, .038], "wood", 12)); R.append(tube("cap", [(0, -.15, 0), (0, -.12, 0)], .043, "gold", 10)); R.append(tube("cap", [(0, .12, 0), (0, .15, 0)], .043, "gold", 10)); join("roue", R)
export("char.glb"); shot("char.png", (4.5, -4.6, 2.3), (1.0, 0, 1.0), 45)
