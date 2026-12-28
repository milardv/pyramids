"""Le visiteur : corps MakeHuman (CC0), tenue d'expédition, animations calculées. Sortie : public/models/hero<k>.json + .bin
Pièces : 0 peau, 1 chemise, 2 cheveux, 3 gilet, 4 yeux, 5 pantalon, 6 bottes, 7 cuir, 8 chapeau, 9 foulard, 10 métal, 11 ruban."""
import sys, os, json; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *
import workers as Wk
from workers import BONES, IDX, Body, Rig, rot, unit, outline

KINDS = [dict(gender=1, age=.55, muscle=.66, weight=.46, height=.52, proportions=.66, race=dict(african=.15, caucasian=.65, asian=.20), cupsize=.5, firmness=.5),
         dict(gender=0, age=.52, muscle=.60, weight=.42, height=.56, proportions=.66, race=dict(african=.20, caucasian=.60, asian=.20), cupsize=.42, firmness=.6)]
one = lambda n, b: np.tile(np.eye(len(BONES))[IDX[b]], (n, 1))


def noise3(P, f, seed):
    r = np.random.RandomState(seed); o = np.zeros(len(P))
    for k in range(7): d = unit(r.randn(3)); o += np.sin(P @ d * f * (1 + .5 * k) + r.rand() * 6.3) / (1 + .45 * k)
    return o / 3


def hullr(q, dirs, m=240):
    """Rayon de l'enveloppe convexe de points 2D (autour de l'origine) dans chaque direction."""
    A = np.linspace(0, 2 * math.pi, m, endpoint=False); E = np.stack([np.cos(A), np.sin(A)], 1); H = (q @ E.T).max(0); D = dirs @ E.T
    return np.where(D > .05, H / np.maximum(D, .05), 1e9).min(1)


def shell(b, sel, off, smooth=6, fold=0, freq=30, seed=1, z=()):
    """Vêtement : zone du corps lissée puis écartée de la peau, avec des plis."""
    fs = [f for f in b.faces if all(sel[i] for i in f)]; ids = sorted({i for f in fs for i in f}); m = {i: k for k, i in enumerate(ids)}; F = [tuple(m[i] for i in f) for f in fs]
    V = b.co[ids].copy(); W = b.w[ids].copy(); n = len(V); e = set()
    for f in F:
        for a, c in zip(f, f[1:] + f[:1]): e.add((min(a, c), max(a, c)))
    e = np.array(sorted(e)); deg = np.bincount(e.ravel(), minlength=n)[:, None].astype(float); cnt = {}
    for f in F:
        for a, c in zip(f, f[1:] + f[:1]): k = (min(a, c), max(a, c)); cnt[k] = cnt.get(k, 0) + 1
    rim = np.zeros(n, bool)
    for (a, c), k in cnt.items():
        if k == 1: rim[a] = rim[c] = True
    def avg(X): Y = np.zeros_like(X); np.add.at(Y, e[:, 0], X[e[:, 1]]); np.add.at(Y, e[:, 1], X[e[:, 0]]); return Y / np.maximum(deg, 1)
    re = np.array([k for k, v in cnt.items() if v == 1]); rd = np.bincount(re.ravel(), minlength=n)[:, None].astype(float)
    for _ in range(14):                                                          # bords nets : lissés le long de la couture
        Y = np.zeros_like(V); np.add.at(Y, re[:, 0], V[re[:, 1]]); np.add.at(Y, re[:, 1], V[re[:, 0]]); V = np.where(rim[:, None], V * .5 + Y / np.maximum(rd, 1) * .5, V)
    for zz in z: k = rim & (np.abs(V[:, 2] - zz) < .05); V[k, 2] = zz
    for _ in range(smooth): V = np.where(rim[:, None], V, V * .45 + avg(V) * .55); W = W * .6 + avg(W) * .4
    N = np.zeros_like(V)
    for f in F:
        q = np.cross(V[f[1]] - V[f[0]], V[f[2]] - V[f[0]])
        for i in f: N[i] += q
    N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12; o = np.full(n, off, float) if np.isscalar(off) else off(V)
    if fold: o = o + fold * np.maximum(-.6, noise3(V * [1, 1, .55], freq, seed))
    return V + N * o[:, None], F, W / W.sum(1, keepdims=True)


def thick(V, F, W, t):
    """Donne une épaisseur visible aux bords d'une étoffe : une lèvre rentrante."""
    cnt = {}
    for f in F:
        for a, c in zip(f, f[1:] + f[:1]): cnt[(a, c)] = 1
    N = np.zeros_like(V)
    for f in F:
        q = np.cross(V[f[1]] - V[f[0]], V[f[2]] - V[f[0]])
        for i in f: N[i] += q
    N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12; m = {}; V2, W2, F2 = list(V), list(W), list(F)
    def inner(i):
        if i not in m: m[i] = len(V2); V2.append(V[i] - N[i] * t); W2.append(W[i])
        return m[i]
    for a, c in list(cnt):
        if (c, a) not in cnt: F2.append((c, a, inner(a), inner(c)))
    return np.array(V2), F2, np.array(W2)


def rings(R, cap=(False, False)):
    V = np.concatenate(R); n = len(R[0]); F = [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for i in range(len(R) - 1) for k in range(n)]
    if cap[0]: F.append(tuple(range(n - 1, -1, -1)))
    if cap[1]: F.append(tuple((len(R) - 1) * n + k for k in range(n)))
    return V, F


def near(b, V, lim=None):
    ids = np.nonzero(b.isbody)[0]
    if lim is not None: ids = ids[lim[ids]]
    C = b.co[ids]; return np.array([b.w[ids[((C - v) ** 2).sum(1).argsort()[:6]]].mean(0) for v in V])


def dress(b, kind):
    c, w = b.co, b.w; hd, hl = b.head, b.tail; body = b.isbody; parts = []; Z = c[:, 2]; g = lambda *n: sum(w[:, IDX[k]] for k in n); H = b.height
    legs = g("thigh_l", "thigh_r", "calf_l", "calf_r"); arm = g("upperarm_l", "upperarm_r"); fore = g("lowerarm_l", "lowerarm_r"); hand = g("hand_l", "hand_r"); hip = hd["thigh_l"][2]; waist = hip + .115; neck = hd["neck_01"][2]; knee = hd["calf_l"][2]; bt = knee - .13
    head = g("head"); ear = np.abs(c[:, 0])
    al = {s: (hd["lowerarm" + s], hd["hand" + s]) for s in ("_l", "_r")}
    def along(s): a, e = al[s]; d = e - a; return ((c - a) @ d) / d.dot(d)
    cuff = np.where(c[:, 0] > 0, along("_l"), along("_r")); limb = (fore + hand + arm) > .5
    sh = body & (Z > waist - .045) & (Z < neck + .045) & (head < .3) & ~(limb & (cuff > .16)) & (legs < .75) | body & limb & (cuff <= .16) & (Z > waist - .2) & (head < .3)
    tr = body & (Z < waist + .015) & (Z > bt - .03) & (hand < .1) & (fore < .1); bo = body & (Z < bt + .05)
    covered = (sh & (Z < neck + .012) & ~(limb & (cuff > .11))) | (tr & (Z < waist - .02)) | (Z < bt)
    fs = [k for k, f in enumerate(b.faces) if not all(covered[i] for i in f)]; ids = sorted({i for k in fs for i in b.faces[k]}); m = {i: k for k, i in enumerate(ids)}
    parts.append((c[ids], [tuple(m[i] for i in b.faces[k]) for k in fs], w[ids], [b.uvs[k] for k in fs], 0, 9000))
    for e in b.eyes:
        V = np.array([e + .0125 * np.array([math.sin(math.pi * j / 8) * math.cos(2 * math.pi * i / 14), -math.cos(math.pi * j / 8), math.sin(math.pi * j / 8) * math.sin(2 * math.pi * i / 14)]) for j in range(9) for i in range(14)])
        F = [(j * 14 + i, j * 14 + (i + 1) % 14, (j + 1) * 14 + (i + 1) % 14, (j + 1) * 14 + i) for j in range(8) for i in range(14)]; parts.append((V, F, one(len(V), "head"), [[(.5, (k // 14) / 8) for k in f] for f in F], 4, 400))
    add = lambda VFW, pid, tris: parts.append((VFW[0], VFW[1], VFW[2], None, pid, tris))
    # chemise ample, manches retroussées
    add(thick(*shell(b, sh, lambda V: .004 + .007 * np.clip((V[:, 2] - waist) / .03, 0, 1) + .003 * np.exp(-((V[:, 2] - waist - .085) / .05) ** 2) * (np.abs(V[:, 0]) < .24), 7, .0042, 34, 3), .010), 1, 6500)
    for s in ("_l", "_r"):
        a, e = al[s]; d = unit(e - a); sel = body & limb & ((c[:, 0] > 0) == (s == "_l")); R = []
        for t, o in ((.085, .010), (.09, .019), (.115, .022), (.15, .021), (.178, .019), (.183, .009)):
            o0 = a + (e - a) * t; q = c[sel & (np.abs((c - o0) @ d) < .016)]; u = unit(np.cross(d, (0, 1, .1))); v = np.cross(d, u); q = q - o0; R.append(np.array([o0 + (u * math.cos(k) + v * math.sin(k)) * (max(q @ (u * math.cos(k) + v * math.sin(k))) + o + .0015 * math.sin(k * 5 + t * 90)) for k in np.linspace(0, 2 * math.pi, 21)[:-1]]))
        V, F = rings(R); add((V, F, near(b, V, limb)), 1, 700)
    # pantalon ample, rentré dans les bottes
    add(shell(b, tr, lambda V: .010 + (.022 * np.exp(-((V[:, 2] - (bt + .085)) / .06) ** 2) + .012 * np.clip((hip - V[:, 2]) / .1, 0, 1)) * np.clip((V[:, 2] - bt + .01) / .05, 0, 1), 9, .006, 27, 8, z=(bt - .03, waist + .02)), 5, 5200)
    # bottes : volume lisse monté par tranches horizontales, semelle épaisse, revers
    A0 = np.linspace(0, 2 * math.pi, 37)[:-1]; DR = np.stack([np.cos(A0), np.sin(A0)], 1)
    for s in (1, -1):
        sd = "_l" if s > 0 else "_r"; P = c[body & (Z < bt + .09) & (c[:, 0] * s > 0) & (legs + g("foot" + sd, "ball" + sd) > .5)]; zs = [bt + .045 - (bt + .045 - .022) * (j / 21) ** .8 for j in range(22)]; ce, ra = [], []
        for z in zs:
            e = .008
            while ((P[:, 2] > z - e) & (P[:, 2] < z + e + .014)).sum() < 9: e += .004
            q = P[(P[:, 2] > z - e) & (P[:, 2] < z + e + .014), :2]; m0 = (q.min(0) + q.max(0)) / 2; ce.append(m0); ra.append(hullr(q - m0, DR))
        ce, ra = np.array(ce), np.array(ra)
        for _ in range(2): ce[1:-1] = ce[1:-1] * .5 + (ce[2:] + ce[:-2]) * .25; ra[1:-1] = ra[1:-1] * .5 + (ra[2:] + ra[:-2]) * .25
        up_ = np.array(zs) > .13; ra = np.where(up_[:, None], np.maximum(ra, ra[1] * .80), ra)
        ra = ra * .6 + (np.roll(ra, 1, 1) + np.roll(ra, -1, 1)) * .2
        def lay(j, z, o): return np.concatenate([ce[j] + DR * (ra[j] + o)[:, None], np.full((36, 1), z)], 1)
        R = [lay(0, zs[0] - .03, .012), lay(0, zs[0], .016)] + [lay(j, z, .010 + .012 * min(1, max(0, (z - .10) / (bt - .10))) + .003 * math.sin(z * 95) * (.10 < z < .24) + .0015 * math.sin(z * 40)) for j, z in enumerate(zs)]; V, F = rings(R)
        W = near(b, V, legs + g("foot" + sd, "ball" + sd) > .5); add((V, F, W), 6, 2600)
        V, F = rings([lay(-1, .026, .008), lay(-1, .025, .016), lay(-1, .004, .016), lay(-1, -.004, .010)], (False, True)); k = np.clip((hd["ball" + sd][1] + .02 - V[:, 1]) / .04, 0, 1)[:, None]; add((V, F, one(len(V), "foot" + sd) * (1 - k) + one(len(V), "ball" + sd) * k), 7, 500)
        V, F = rings([lay(1, zs[0] - .034, .021), lay(1, zs[0] - .032, .027), lay(0, zs[0] + .001, .028), lay(0, zs[0] + .004, .020)]); add((V, F, near(b, V, legs > .5)), 7, 500)
        for z in (.115, .20): V, F = rings([lay(int(np.argmin(np.abs(np.array(zs) - z))), z + dz, o) for dz, o in ((-.011, .012), (-.009, .019), (.009, .019), (.011, .012))]); add((V, F, near(b, V, legs + g("foot" + sd) > .5)), 7, 400)
    # gilet de cuir, ouvert devant
    front = c[:, 1] < (hd["spine_03"][1] - .02); vz = sh & (Z > waist - .055) & (Z < neck + .004) & (arm + fore < .40) & ~(front & (np.abs(c[:, 0]) < .028 + .050 * np.clip((Z - (neck - .20)) / .16, 0, 1.2)))
    add(thick(*shell(b, vz, lambda V: .021 + .012 * np.clip((waist + .14 - V[:, 2]) / .14, 0, 1), 10, .0025, 22, 5, z=(waist - .055,)), .012), 3, 3400)
    # ceinture, boucle, bandoulière, sacoche
    def band(z, h, o, pid, n=44):
        q = outline(b, z, n, o, .30); R = [np.array([[x, y, z + dz] for x, y in q * k]) for dz, k in ((-h, .97), (-h, 1.0), (h, 1.0), (h, .97))]; V, F = rings(R); add((V, F, near(b, V, body & (arm + fore + hand < .2))), pid, 900); return q
    q = band(waist - .012, .021, .024, 7); y0 = q[:, 1].min(); bx = lambda cx, cy, cz, sx, sy, sz: (np.array([[cx + a * sx, cy + d * sy, cz + e * sz] for a in (-1, 1) for d in (-1, 1) for e in (-1, 1)]), [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)])
    V, F = bx(0, y0 - .004, waist - .012, .026, .006, .022); add((V, F, one(8, "pelvis") * .5 + one(8, "spine_01") * .5), 10, 40)
    A, B = np.array([-.105, hd["spine_03"][1], neck + .01]), np.array([.185, hd["pelvis"][1], hip + .02]); up = unit(A - B); nr = unit(np.cross(up, (0, 1, 0))); fw = np.array([0, 1.0, 0]); O = (A + B) / 2; tor = c[body & (arm + fore + hand < .55) & (legs < .6) & (head < .2)]; q = tor[np.abs((tor - O) @ nr) < .016] - O; R = [[], [], [], []]
    KA = np.linspace(0, 2 * math.pi, 61)[:-1]; HR = hullr(np.stack([q @ up, q @ fw], 1), np.stack([np.cos(KA), np.sin(KA)], 1))
    for k, r in zip(KA, HR):
        d = up * math.cos(k) + fw * math.sin(k)
        for j, (s, o) in enumerate(((-.021, .030), (-.021, .037), (.021, .037), (.021, .030))): R[j].append(d * (r + o) + nr * s + O)
    R = [np.array(r) for r in R]
    for r in R:                                                                  # tend la sangle : enveloppe lissée
        for _ in range(3): r[:] = r * .5 + (np.roll(r, 1, 0) + np.roll(r, -1, 0)) * .25
    V, F = rings(R); add((V, F, near(b, V, body & (arm + fore + hand < .3) & (legs < .8))), 7, 900)
    sx = outline(b, hip + .02, 44, .03, .30)[:, 0].max(); cen = np.array([sx + .035, hd["pelvis"][1] + .03, hip - .045]); R = []
    for x, k in ((-.045, .86), (-.040, 1), (.030, 1), (.045, .90), (.048, .6)): R.append(np.array([cen + [x, .135 * k * np.sign(math.cos(a)) * abs(math.cos(a)) ** .32, .105 * k * np.sign(math.sin(a)) * abs(math.sin(a)) ** .32] for a in np.linspace(0, 2 * math.pi, 33)[:-1]]))
    V, F = rings(R, (True, True)); sw = one(len(V), "pelvis") * .8 + one(len(V), "thigh_l") * .2; add((V, F, sw), 7, 900)
    R = [np.array([cen + [x, .141 * np.sign(math.cos(a)) * abs(math.cos(a)) ** .3 * k, .030 + .083 * np.sign(math.sin(a)) * abs(math.sin(a)) ** .3 * k] for a in np.linspace(0, 2 * math.pi, 33)[:-1]]) for x, k in ((.030, 1), (.046, 1), (.055, .93), (.056, .5))]
    V, F = rings(R, (False, True)); add((V, F, one(len(V), "pelvis") * .8 + one(len(V), "thigh_l") * .2), 3, 600); V, F = bx(cen[0] + .058, cen[1], cen[2] - .045, .004, .014, .017); add((V, F, one(8, "pelvis") * .8 + one(8, "thigh_l") * .2), 10, 40)
    # foulard noué
    nc = c[body & (np.abs(Z - (neck + .02)) < .03) & (np.abs(c[:, 0]) < .1)]; ctr = nc.mean(0); rr = np.array([.066, .068]) if kind == 0 else np.array([.058, .060]); R = []
    for j in range(13):
        t = 2 * math.pi * j / 12; L = []
        for k in np.linspace(0, 2 * math.pi, 49)[:-1]:
            fr = max(0, -math.sin(k)); th = .021 + .009 * fr + .004 * math.sin(k * 7 + j * 1.3) + .003 * math.sin(k * 13 - j * 2); rad = 1 + (.016 + th * math.cos(t)) / rr[0]; L.append([ctr[0] + rr[0] * rad * math.cos(k), ctr[1] + rr[1] * rad * math.sin(k) + .004, neck + .008 + th * 1.05 * math.sin(t) - .040 * fr ** 2 + .012 * max(0, math.sin(k))])
        R.append(np.array(L))
    V, F = rings(R); wt = one(len(V), "neck_01") * .45 + one(len(V), "spine_03") * .55; add((V, F, wt), 9, 2200)
    for sgn, ln in ((-1, .17), (1, .13)):
        st = np.array([ctr[0] + sgn * .012, ctr[1] - rr[1] - .045, neck - .040]); R = []
        for j in range(8): t = j / 7; wd = .016 + .030 * t; ce = st + np.array([sgn * .035 * t, -.012 * math.sin(t * 3) - .004, -ln * t]); R.append(np.array([ce + [wd * math.cos(a), .007 * math.sin(a) + .006 * math.sin(math.cos(a) * 5 + t * 4) * t, 0] for a in np.linspace(0, 2 * math.pi, 13)[:-1]]))
        V, F = rings(R, (True, True)); add((V, F, one(len(V), "spine_03")), 9, 300)
    # cheveux et chapeau à large bord
    ec = np.mean(b.eyes, 0); back = c[:, 1] - ec[1]; hs = body & (head > .55); lim = (.062, 1.5) if kind == 0 else (.066, 1.75)
    hair = hs & (Z > ec[2] + lim[0] - np.clip(back - .035, 0, .075) * lim[1]) & (back > .010) & ~((ear > .064) & (Z < ec[2] + .020)); add(shell(b, hair, .011 if kind == 0 else .016, 3, .003, 90, 4), 2, 1500)
    if kind == 1:                                                                # natte dans le dos
        st = np.array([0, c[hs][:, 1].max() - .004, ec[2] - .055]); R = []
        for j in range(26): t = j / 25; r = .023 * (1 - .45 * t) * (1 + .22 * abs(math.sin(t * 25))); ce = st + np.array([.006 * math.sin(t * 25), .028 * math.sin(min(1, t * 3) * 1.57) + .006 - .012 * t, -.30 * t]); R.append(np.array([ce + [r * 1.15 * math.cos(a), r * .8 * math.sin(a), 0] for a in np.linspace(0, 2 * math.pi, 13)[:-1]]))
        V, F = rings(R, (True, True)); t = np.clip((st[2] - V[:, 2]) / .16, 0, 1)[:, None]; add((V, F, one(len(V), "head") * (1 - t) + one(len(V), "spine_03") * t), 2, 900)
    hz = ec[2] + .066; q = c[hs & (np.abs(Z - hz) < .012)]; cy = (q[:, 1].min() + q[:, 1].max()) / 2; ax = np.abs(q[:, 0]).max() + .013; ay = (q[:, 1].max() - q[:, 1].min()) / 2 + .013; top = H - hz + .022; n = 56; A = np.linspace(0, 2 * math.pi, n + 1)[:-1]
    def ring(k, z, f=None): return np.array([[ax * (k if np.isscalar(k) else k[i]) * math.cos(a), cy + ay * (k if np.isscalar(k) else k[i]) * math.sin(a), hz + z + (f(a, i) if f else 0)] for i, a in enumerate(A)])
    brim = lambda t: (lambda a, i: t * (.020 * abs(math.cos(a)) ** 2.2 - .020 * max(0, -math.sin(a)) ** 2 - .012 * max(0, math.sin(a)) ** 2 + .003 * math.sin(a * 3 + 1)))
    pinch = lambda t: (lambda a, i: -t * (.030 * math.exp(-(math.cos(a) / .42) ** 2) * (1 if math.sin(a) < 0 else .55)))
    kf = lambda t: np.array([1 - t * (.10 + .10 * max(0, -math.sin(a)) * abs(math.cos(a))) for a in A])
    R = [ring(.97, .012), ring(.985, -.002), ring(1.02, -.004, brim(.05)), ring(1.22, -.005, brim(.35)), ring(1.46, -.004, brim(.75)), ring(1.66, -.002, brim(1)), ring(1.675, .002, brim(1)), ring(1.66, .005, brim(1)), ring(1.46, .003, brim(.75)), ring(1.20, .002, brim(.32)), ring(1.045, .004), ring(1.02, .010), ring(1.01, .034), ring(kf(.35), top * .55), ring(kf(.7), top * .80, pinch(.15)), ring(kf(1.1), top * .95, pinch(.5)), ring(kf(1.5) * .93, top * 1.0, pinch(.85)), ring(kf(1.8) * .78, top * .985, pinch(1)), ring(.45, top * .93, pinch(.75)), ring(.15, top * .90, pinch(.6))]
    V, F = rings(R, (False, True)); add((V, F, one(len(V), "head")), 8, 5000)
    V, F = rings([ring(1.022, .006), ring(1.036, .008), ring(1.028, .031), ring(1.012, .033)]); add((V, F, one(len(V), "head")), 11, 500)
    return parts


def pack(parts):
    out = {k: [] for k in ("p", "n", "uv", "j", "w", "part")}; index = []; base = 0
    for V, F, W, U, pid, budget in parts:
        me = bpy.data.meshes.new("x"); me.from_pydata([tuple(v) for v in V], [], F); me.update(); o = bpy.data.objects.new("x", me); bpy.context.scene.collection.objects.link(o); uv = me.uv_layers.new(name="u")
        for p, f in zip(me.polygons, U if U else [None] * len(F)):
            n = p.normal; a = max(range(3), key=lambda i: abs(n[i]))
            for q, li in enumerate(p.loop_indices): v = V[me.loops[li].vertex_index]; uv.data[li].uv = f[q] if f else ((v[1] * 3, v[2] * 3) if a == 0 else (v[0] * 3, v[2] * 3) if a == 1 else (v[0] * 3, v[1] * 3))
        for bn in BONES: o.vertex_groups.new(name=bn)
        for i, row in enumerate(W):
            for j in np.nonzero(row > .02)[0]: o.vertex_groups[int(j)].add([i], float(row[j]), "REPLACE")
        for x in bpy.context.view_layer.objects: x.select_set(False)
        bpy.context.view_layer.objects.active = o; o.select_set(True); nt = sum(len(f) - 2 for f in F)
        if nt > budget: d = o.modifiers.new("d", "DECIMATE"); d.ratio = budget / nt; bpy.ops.object.modifier_apply(modifier="d")
        me = o.data; me.polygons.foreach_set("use_smooth", [True] * len(me.polygons)); me.calc_loop_triangles(); seen = {}; nw = [np.zeros(len(BONES)) for _ in me.vertices]; flat = pid == 10
        for v in me.vertices:
            for g in v.groups: nw[v.index][g.group] = g.weight
        for t in me.loop_triangles:
            for li, vi in zip(t.loops, t.vertices):
                u = me.uv_layers[0].data[li].uv; key = (vi, round(u[0], 4), round(u[1], 4), t.polygon_index if flat else 0)
                if key not in seen:
                    seen[key] = base + len(seen); v = me.vertices[vi]; no = me.polygons[t.polygon_index].normal if flat else v.normal; row = nw[vi]; o4 = np.argsort(-row)[:4]; w4 = row[o4]; w4 = w4 / max(w4.sum(), 1e-9)
                    out["p"].append((v.co.x, v.co.z, -v.co.y)); out["n"].append((no.x, no.z, -no.y)); out["uv"].append((u[0], u[1])); out["j"].append(o4); out["w"].append(w4); out["part"].append(pid)
                index.append(seen[key])
        base += len(seen); bpy.data.objects.remove(o)
    return {k: np.array(v) for k, v in out.items()}, np.array(index)


N = 24
def clips(rg):
    h = rg.h; hip = h["thigh_l"][2]; sx = abs(h["thigh_l"][0]) * .9; an = rg.ankle; sh = h["upperarm_l"]; X = sh[0]; S, C, T = math.sin, math.cos, 2 * math.pi; out = {}; k0 = hip / .92
    chest = lambda x, y, z: np.array([x * X / .185, y, sh[2] + z * k0])
    def gait(t, stride, lift, duty, x, heel=.55, back=0):
        f, toe = [], []
        for k in (0, 1):
            p = (t + .5 * k) % 1
            if p < duty: q = p / duty; y = -stride * duty * (.5 - q); a = max(0, (q - .70) / .30) * heel; z = a * .10
            else: q = (p - duty) / (1 - duty); e = q * q * (3 - 2 * q); y = stride * duty * (.5 - e); z = lift * S(math.pi * q ** .8) + .10 * heel * (1 - q); a = heel * (1 - q) - .25 * S(math.pi * q) * q
            f.append(np.array([(1 if k == 0 else -1) * x, y + .02 + back, an + z])); toe.append(a)
        return f, toe
    def add(name, fn, stride, secs):
        for torch in (0, 1): out[name + ("_t" if torch else "")] = (np.array([fn(i / N, torch) for i in range(N)]), stride, secs)
    def right(tr, free, pos, pole=(-.9, .5, -.6)):                                 # bras droit : libre, ou tenant la torche devant
        return (dict(r=(pos, pole), hr=(.25, -.95, .15), grab=(.10, -.22, 1)) if tr else dict(r=free, hr=None, grab=None))
    def pose(q, left, hl=None, **k): return rg.solve(arms=[left, q["r"]], hands=[hl, q["hr"]], grab=q["grab"], **k)
    def idle(t, tr):
        w = S(T * t); f = [np.array([sx * 1.2, -.05, an]), np.array([-sx * 1.25, .06, an])]; q = right(tr, (chest(-.255, .02 - .008 * w, -.52), (-.4, 1, 0)), chest(-.24, -.40, -.12 + .006 * w))
        return pose(q, (chest(.255, .01 + .008 * w, -.52), (.4, 1, 0)), pel=(.012 * w, 0, -.012 - .003 * w), spine=(-.02 + .008 * w, .015, .02), yaw=.02 * w, head=.02, headyaw=.10 * w, feet=f)
    add("idle", idle, 0, 4.2)
    def walk(t, tr):
        f, toe = gait(t, 1.42, .11, .6, sx * .9); w = S(T * t); c = C(T * t); q = right(tr, (chest(-.27, -.06 - .26 * c, -.50 + .05 * abs(c)), (-.3, 1, -.2)), chest(-.24, -.40 - .02 * c, -.12 + .014 * C(2 * T * t)))
        return pose(q, (chest(.27, -.06 + .26 * c, -.50 + .05 * abs(c)), (.3, 1, -.2)), pel=(.012 * w, 0, -.036 - .018 * C(2 * T * t)), tilt=.06, spine=(.02, .02, .02), yaw=.13 * c, roll=.03 * w, neck=-.05, head=-.02, feet=f, toe=toe)
    add("walk", walk, 1.42, 1.0)
    def run(t, tr):
        f, toe = gait(t, 2.5, .30, .34, sx * .7, .75, .06); c = C(T * t); b = C(2 * T * t + .9); q = right(tr, (chest(-.21, -.12 - .24 * c, -.27 - .10 * c * -1), (-.45, 1, -.25)), chest(-.25, -.40 - .05 * c, -.08 + .03 * b))
        return pose(q, (chest(.21, -.12 + .24 * c, -.27 - .10 * c), (.45, 1, -.25)), pel=(0, 0, -.070 - .040 * b), tilt=.20, spine=(.06, .05, .04), yaw=.20 * c, roll=.03 * S(T * t), neck=-.12, head=-.12, feet=f, toe=toe)
    add("run", run, 2.5, .72)
    def low(w=0, c=0, tr=0, b=0):                                                  # dos plié, genoux fléchis : on passe sous 1,15 m
        q = right(tr, (np.array([-.24, -.50 - .10 * c, .50 * k0]), (-1, .4, .1)), np.array([-.25, -.70 - .02 * c, .74 * k0 + .010 * b]), (-1, .5, -.2))
        return q, (np.array([.24, -.50 + .10 * c, .50 * k0]), (1, .4, .1)), dict(pel=(.010 * w, .20, -hip + .56 * k0 - .012 * b), tilt=.62, spine=(.22, .20, .16), neck=-.30, head=-.42, yaw=.07 * c, roll=.02 * w)
    def cidle(t, tr): w = S(T * t); q, l, k = low(w, 0, tr); return pose(q, l, feet=[np.array([sx * 1.4, -.17, an]), np.array([-sx * 1.4, .16, an + .02])], toe=(0, .25), knees=(.25, .25), **k)
    add("crouch", cidle, 0, 4.0)
    def cwalk(t, tr): f, toe = gait(t, .92, .08, .62, sx * 1.25, .45, .02); q, l, k = low(S(T * t), C(T * t), tr, C(2 * T * t)); return pose(q, l, feet=f, toe=toe, knees=(.22, .22), **k)
    add("creep", cwalk, .92, 1.0)
    def jump(t, tr):
        w = S(T * t); q = right(tr, (chest(-.36, -.20, -.12), (-1, .4, -.4)), chest(-.28, -.38, .02)); return pose(q, (chest(.38, -.16, -.10), (1, .4, -.4)), pel=(0, 0, .02), tilt=.12, spine=(.03, .02, 0), neck=-.05, feet=[np.array([sx, -.26, an + .32]), np.array([-sx * 1.1, .26, an + .16])], toe=(.2, .8))
    add("jump", jump, 0, 1)
    def fall(t, tr):
        w = S(T * t); q = right(tr, (chest(-.44, -.10, .02 + .03 * w), (-1, .5, -.3)), chest(-.32, -.34, .10)); return pose(q, (chest(.46, -.08, .04 - .03 * w), (1, .5, -.3)), pel=(0, 0, .02), tilt=.06, spine=(.02, .02, .02), neck=.06, head=.10, feet=[np.array([sx * 1.2, -.12, an + .10]), np.array([-sx * 1.2, .10, an + .14])], toe=(.45, .5))
    add("fall", fall, 0, 1)
    def land(t, tr):
        q = right(tr, (chest(-.34, -.22, -.62), (-1, .5, 0)), chest(-.26, -.42, -.42)); return pose(q, (chest(.34, -.22, -.62), (1, .5, 0)), pel=(0, .07, -.26), tilt=.34, spine=(.10, .08, .06), neck=-.16, head=-.10, feet=[np.array([sx * 1.3, -.10, an]), np.array([-sx * 1.3, .08, an])], knees=(.12, .12))
    add("land", land, 0, 1)
    def haul(t, tr):
        f, toe = gait(t, .72, .07, .66, sx); f = [q + np.array([0, .30, 0]) for q in f]; b = .5 + .5 * C(2 * T * t)
        return rg.solve((0, .02, -.13 - .02 * b), tilt=.46, spine=(.14, .12, .10), yaw=.06 * C(T * t), neck=-.28, head=-.28, feet=f, toe=toe, arms=[(chest(.10, -.62, -.36 + .02 * b), (.9, .3, -.8)), (chest(-.13, -.42, -.34 + .02 * b), (-.9, .5, -.7))], hands=[(-.5, -.6, .4), (.5, -.6, .4)], shoulder=(.08, .08))
    add("haul", haul, .72, 1.5)
    def ride(t, tr):                                                               # debout dans le char, genoux souples, rênes en mains
        w = S(T * t); b = C(2 * T * t)
        return rg.solve((.008 * w, .01, -.065 - .012 * b), tilt=.10, spine=(.05, .04, .03), yaw=.02 * w, neck=-.05, head=-.06, feet=[np.array([sx * 1.35, -.16, an]), np.array([-sx * 1.35, .10, an])], knees=(.12, .12), arms=[(chest(.115, -.40, -.30 + .012 * b), (.8, .6, -.7)), (chest(-.115, -.40, -.30 + .012 * b), (-.8, .6, -.7))], hands=[(-.25, -.95, .10), (.25, -.95, .10)])
    add("ride", ride, 0, 1.1)
    return out


if __name__ == "__main__":
    kind = int(sys.argv[sys.argv.index("--") + 1]) if "--" in sys.argv else 0; b = Body(KINDS[kind]); rg = Rig(b); cl = clips(rg); o, idx = pack(dress(b, kind)); print("SOMMETS", len(o["p"]), "TRIANGLES", len(idx) // 3)
    blob = bytearray(); conv = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]], float)
    def put(a): a = np.ascontiguousarray(a); k = len(blob); blob.extend(a.tobytes()); blob.extend(b"\0" * (-len(blob) % 4)); return [k, int(a.size)]
    ar = unit(b.head["index_01_r"] - b.head["pinky_01_r"]); meta = dict(bones=len(BONES), frames=N, names=BONES, clips=[], height=float(b.height), eye=float(np.mean(b.eyes, 0)[2]), grip=[float(x) for x in conv @ b.grip["_r"]], axis=[float(x) for x in conv @ ar]); mats = []
    for n, (M, stride, secs) in cl.items(): meta["clips"].append(dict(name=n, stride=stride, secs=secs, start=len(mats) * N)); Q = np.zeros_like(M); Q[..., :3] = conv @ M[..., :3] @ conv.T; Q[..., 3] = M[..., 3] @ conv.T; mats.append(Q)
    meta["mats"] = put(np.array(mats, np.float32)); meta["mesh"] = dict(verts=len(o["p"]), p=put(o["p"].astype(np.float32)), n=put((np.clip(o["n"], -1, 1) * 127).round().astype(np.int8)), uv=put(o["uv"].astype(np.float32)), j=put(o["j"].astype(np.uint8)), w=put((o["w"] * 255).round().astype(np.uint8)), part=put(o["part"].astype(np.uint8)), index=put(idx.astype(np.uint32)))
    out = os.path.join(ROOT, "public", "models"); open(os.path.join(out, "hero%d.bin" % kind), "wb").write(blob); json.dump(meta, open(os.path.join(out, "hero%d.json" % kind), "w")); print("OCTETS", len(blob))
    reset(); x = 0; MT = {0: "skin", 1: "linen", 2: "hair", 3: "bark", 4: "white", 5: "clay", 6: "wood", 7: "bark", 8: "wood", 9: "red", 10: "gold", 11: "hair"}
    def show(M, x, a=0):
        p = np.stack([o["p"][:, 0], -o["p"][:, 2], o["p"][:, 1]], 1); q = np.zeros_like(p)
        for k in range(4): m = M[o["j"][:, k]]; q += o["w"][:, k:k + 1] * (np.einsum("nij,nj->ni", m[:, :, :3], p) + m[:, :, 3])
        q = q @ rot((0, 0, 1), a).T
        for pid, mt in MT.items(): tr = idx.reshape(-1, 3); tr = tr[o["part"][tr[:, 0]] == pid]; mesh("m", q + np.array([x, 0, 0]), tr, mt)
        return q[:, 2].max(), q[:, 2].min()
    for n in ("idle", "walk", "run", "crouch_t", "creep", "jump", "fall", "land", "idle_t"): print(n, "haut/bas %.2f %.2f" % show(cl[n][0][5], x, -.9)); x += 1.05
    show(cl["idle"][0][0], x + .3, 0); show(cl["idle_t"][0][0], x + 1.5, math.pi); show(cl["walk_t"][0][0], x + 2.7, math.pi - .6)
    shot("hero%d.png" % kind, (x / 2 - .5, -15, 1.6), (x / 2 - .5, 0, .85), 38, size=(1700, 420)); shot("hero%d_b.png" % kind, (x + 1.5, -5.2, 1.35), (x + 1.5, 0, .9), 62, size=(1500, 900))
