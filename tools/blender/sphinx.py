"""Sphinx de Gizeh, sculpté en champs de distance d'après le relevé de M. Lehner (1991) et des photos.
Repère : x vers l'est (le regard), y vers le nord, z = 0 au sol de l'enclos. Usage : sphinx.py -- tete|corps [neuf] [vite]"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *
import openvdb as vdb

NEW, FAST = "neuf" in sys.argv, "vite" in sys.argv
PART = "tete" if "tete" in sys.argv else "corps"
F = np.float32
_n = np.random.RandomState(4).rand(64, 64, 64).astype(F)
XM = 20.2                                                         # x de la bouche
FOLD = XM - 3.77                                                  # pli du némès, plan des pans latéraux


def noise(x, y, z):
    o = [np.floor(t) for t in (x, y, z)]; f = [(t - a).astype(F) for t, a in zip((x, y, z), o)]; f = [t * t * (3 - 2 * t) for t in f]
    a = [(t.astype(np.int32) & 63, (t.astype(np.int32) + 1) & 63) for t in o]; r = 0
    for i in (0, 1):
        for j in (0, 1):
            for k in (0, 1): r = r + _n[a[0][i], a[1][j], a[2][k]] * (f[0] if i else 1 - f[0]) * (f[1] if j else 1 - f[1]) * (f[2] if k else 1 - f[2])
    return r - .5


def fbm(x, y, z, n=3): return sum(noise(x * 2 ** i + 7 * i, y * 2 ** i, z * 2 ** i) / 2 ** i for i in range(n))
def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def lerp(a, b, t): return a + (b - a) * t
def tab(x, *p): return np.interp(x, [q[0] for q in p], [q[1] for q in p]).astype(F)
def su(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)
def ss(a, b, k): return -su(-a, -b, k)                             # intersection adoucie
def cut(a, b, k): return ss(a, -b, k)                              # a privé de b
def bump(x, y, c, r): return np.exp(-((x - c[0]) / r[0]) ** 2 - ((y - c[1]) / r[1]) ** 2)


def ell(p, c, r):
    x, y, z = [(p[i] - c[i]) / r[i] for i in range(3)]; k0 = np.sqrt(x * x + y * y + z * z)
    return k0 * (k0 - 1) / (np.sqrt((x / r[0]) ** 2 + (y / r[1]) ** 2 + (z / r[2]) ** 2) + 1e-6)


def rbox(p, c, b, r):
    q = [np.abs(p[i] - c[i]) - b[i] + r for i in range(3)]
    return np.sqrt(sum(np.maximum(a, 0) ** 2 for a in q)) + np.minimum(np.maximum(np.maximum(q[0], q[1]), q[2]), 0) - r


def cap(p, a, b, ra, rb):
    a, b = np.array(a, F), np.array(b, F); ba = b - a; pa = [p[i] - a[i] for i in range(3)]
    h = np.clip(sum(pa[i] * ba[i] for i in range(3)) / ba.dot(ba), 0, 1)
    return np.sqrt(sum((pa[i] - ba[i] * h) ** 2 for i in range(3))) - (ra + (rb - ra) * h)


# ---------------------------------------------------------------- corps
_X = np.linspace(-34, 24, 400)
_G = np.exp(-(np.arange(-18, 19) / 7.) ** 2); _G /= _G.sum()
def row(*p): v = np.interp(_X, [q[0] for q in p], [q[1] for q in p]); return np.convolve(np.pad(v, 18, "edge"), _G, "valid")
HW = [(0, row((-31, 5), (-26, 6.6), (-17, 6.4), (-6.3, 5.1), (0, 5.3), (6, 6.0), (11, 7.4), (17, 7.3), (23, 7.0))),
      (3, row((-31, 4.6), (-26, 6.5), (-17, 6.3), (-6.3, 5.0), (0, 5.2), (6, 5.9), (10, 6.9), (17, 7.1), (23, 6.8))),
      (6, row((-30, 3.6), (-24, 6.0), (-17, 6.1), (-6.3, 4.7), (0, 5.0), (6, 5.6), (10, 6.6), (17, 6.6), (22, 6.3))),
      (9, row((-29, 2.4), (-22, 5.3), (-15, 5.5), (-6.3, 3.9), (0, 4.6), (6, 5.2), (9.5, 6.1), (13, 6.35), (20, 6.2))),
      (11, row((-27, 1.6), (-20, 4.6), (-14, 4.8), (-6.3, 3.0), (0, 4.0), (6, 4.8), (10, 5.7), (13, 6.0), (18, 5.8))),
      (12.4, row((-24, 1.0), (-18, 3.6), (-13, 3.9), (-6.3, 1.9), (0, 3.2), (6, 4.1), (11, 4.9), (13, 5.2), (18, 4.6)))]
if NEW: HW = [(z, r * (1.03 if z < 10 else 1.05)) for z, r in HW]


def hull(x, ay, z):
    w = np.interp(x, _X, HW[0][1]).astype(F)
    for (z0, _), (z1, r) in zip(HW, HW[1:]): w = lerp(w, np.interp(x, _X, r).astype(F), np.clip((z - z0) / (z1 - z0), 0, 1))
    chest = (x - tab(z, (0, 23.1), (3.4, 22.5), (6, 21.5), (9.9, 19.9), (11.2, 19.1), (12.2, 18.4), (13, 17.8))) * .93
    rump = (tab(z, (0, -30.4), (3, -30.1), (6, -28.4), (9, -25.2), (11, -21.6), (12.6, -17)) - x) * .75
    top = z - tab(x, (-20, 12.3), (-14, 12.48), (-6.3, 11.95), (2.3, 11.98), (10, 12.35), (20, 12.3))
    return ss(ss(ss((ay - w) * .93, rump, 3.4), chest, .8 if not NEW else 1.6), top, .7)


def paw(p):
    x, y, z = p; q = (x, y, z); h = tab(x, (22, 3.45), (30, 3.05), (36, 2.8), (38.4, 2.62), (40, 2.1))
    t = (y - 4.45); toe = np.abs((t + 2.8) / 1.4 - np.floor((t + 2.8) / 1.4) - .5) * 1.4; tip = 40 - .55 * (toe / .7) ** 2 - .35 * (np.abs(t) / 2.8) ** 3
    d = ss(ss(np.abs(t) - 2.78, z - h, .75), (x - tip) * .95, .8); g = smooth(35.4, 37.6, x)
    d = d + .42 * g * np.exp(-((.7 - toe) / .17) ** 2) * (np.abs(t) < 2.4)
    d = d - .16 * np.exp(-((x - 37.9) / 1.0) ** 2 - ((z - 1.9) / .9) ** 2)       # phalanges
    if NEW:
        for i in range(4): d = su(d, cap(q, (39.4, 2.35 + i * 1.4, .75), (40.28, 2.35 + i * 1.4, .28), .34, .12), .12)
    return np.maximum(d, 9 - x)


BEDS = [(4.35, .5, 1.05), (5.05, .32, .35), (5.75, .5, 1.0), (6.35, .2, .3), (7.05, .55, .95), (7.75, .28, .45), (8.4, .48, .85), (9.0, .2, .25), (9.6, .5, .72), (10.25, .3, .4), (10.9, .42, .55), (11.6, .26, .34)]


def strata(x, y, z, side=1):
    """Creux laissés par les bancs tendres (m), à l'altitude z ; le pendage descend vers le sud et l'est."""
    s = z - .035 * y + .012 * (x - 5) + .30 * fbm(x * .09 + 3, y * .09, z * .05, 2); e = 0
    for c, t, a in BEDS: e = np.maximum(e, a * np.exp(-np.abs((s - c) / t / 1.12) ** 1.8))
    e = e * (.62 + 1.15 * np.clip(noise(x * .16 + 11, y * .16, z * .35) + .38, 0, 1))
    fin = np.abs((s / .27 + noise(x * .2, y * .2, z * .3)) % 1 - .5) * 2
    return e + .075 * (1 - fin ** 2) + .24 * fbm(x * .45, y * .45, z * 1.1, 3) + .06 * noise(x * 2.6, y * 2.6, z * 4)


def cover(x, y, z):
    """Hauteur du parement de restauration : deux tiers au sud, un tiers au nord, bas du poitrail. Bord en marches d'assises."""
    qx = np.floor(x / .62) * .62 + .31; j = 1.15 * noise(qx * .55, y * 0 + 3.3, z * 0 + 1.5) + .7 * noise(qx * .16, y * 0 + 9.3, z * 0)
    s = tab(qx, (-31, 7.8), (-20, 8.7), (-6, 8.5), (3, 8.3), (7.6, 7.6), (9.2, 4.4), (14, 3.7), (30, 3.7)); n = tab(qx, (-31, 7.8), (-18, 8.3), (-13.5, 7.6), (-11.5, 4.7), (9, 4.5), (12, 5.0), (16, 4.1), (30, 3.7))
    c = np.where(y < 0, s, n) + j; return np.where(x > 18.5, np.minimum(c, 4.35 + .5 * noise(y * .8, z * 0 + 2, z * 0)), c)


def corps(p):
    x, y, z = p; ay = np.abs(y); q = (x, ay, z)
    d = hull(x, ay, z)
    if NEW: d = su(d, ell(q, (12.6, 4.3, 7.4), (5.6, 3.1, 5.0)), 1.6)          # épaule musclée
    d = su(d, ell(q, (13.2, 5.4, 2.0), (6.6, 3.95, 3.5)), 1.5)                 # coude
    d = su(d, ell(q, (-20.6, 4.2, 3.6), (8.9, 5.3, 7.9)), 2.2)               # cuisse
    hind = ss(ss(np.abs(ay - 7.7) - 1.55, z - tab(x, (-16, 2.6), (-6, 2.1), (-3.6, 1.5)), .5), np.maximum(x + 3.7, -18 - x), .7)
    ht = np.abs(((ay - 6.15) / .78) % 1 - .5); hind = hind + .3 * smooth(-7, -5, x) * np.exp(-((.5 - ht) / .14) ** 2)
    d = su(d, hind, .35)
    south = np.where(y < 0, 1, 0)
    t = 9.
    for a, b, r in (((-30.4, 1, .9), (-29.6, -4.2, .9), 1.35), ((-29.6, -4.2, .9), (-25.8, -7.9, .95), 1.3), ((-25.8, -7.9, .95), (-20.4, -9.5, 1.0), 1.15), ((-20.4, -9.5, 1.0), (-15.8, -9.75, 1.15), 1.0),
                    ((-15.8, -9.75, 1.15), (-13.5, -9.4, 2.1), .92), ((-13.5, -9.4, 2.1), (-12.6, -8.8, 3.6), .84), ((-12.6, -8.8, 3.6), (-13.1, -8.4, 5.2), .76), ((-13.1, -8.4, 5.2), (-14.8, -7.9, 6.6), .68), ((-14.8, -7.9, 6.6), (-17.4, -7.2, 7.5), .56)): t = np.minimum(t, cap(p, a, b, r, r))
    d = su(d, t, .5)
    d = su(d, rbox((x, y, z), (-30, 0, .6), (1.2, 5.2, 1.3), .7), .8)
    if not NEW:
        m = smooth(-.03, .03, cover(x, y, z) - z); e = strata(x, y, z)
        d = d + (1 - m) * (.30 + e * tab(z, (3.5, 1), (8, .9), (11.2, .62), (12.2, .22))) + m * (.045 * noise(x * .9, y * .9, z * 1.3) + .12 * noise(x * .22, y * .22, z * .25))
        d = d + (1 - m) * .3 * smooth(11.7, 12.4, z) * fbm(x * .6, y * .6, z * .6, 3)
        crack = lambda c, w, dep: dep * np.exp(-((x - c - .7 * noise(x * 0 + c, y * .25, z * .35) - .05 * (z - 6)) / w) ** 2) * (1 - m)
        d = d + crack(-6.3, .34, .7) + crack(1.4, .16, .4) + crack(10.6, .16, .45)
        d = cut(d, rbox(p, (8.6, 0, 12.4), (1.55, 1.0, 1.0), .3), .2)             # trou de Perring
        boss = ell(p, (21.3, 0, 6.2), (1.35, 1.2, 2.2)); boss = boss + .26 * np.exp(-((z - 6.7) / .22) ** 2) + .16 * np.exp(-((z - 4.9) / .3) ** 2) + .16 * fbm(x * .8, y * .8, z * .8)
        d = su(d, boss, .35)
        d = np.minimum(d, neck(p))
        for c, b in (((11.0 - 6.3, -8.4, 1.6), (2.7, 2.3, 1.65)), ((11.0 - 13.6, -6.2, .7), (1.15, 1.35, .75)), ((-1.2, 6.3, .75), (1.25, 1.2, .8)), ((-13.2, 10.2, 1.3), (2.0, 1.55, 1.4))): d = np.minimum(d, rbox(p, c, b, .09) + .03 * noise(x, y, z))
        d = cut(d, rbox(p, (4.7, -8.7, 3.3), (2.0, 1.5, .55), .06), .05)
        pw = paw(q) + .035 * noise(x * 1.1, y * 1.1, z * 1.1) + .07 * noise(x * .3, y * .3, z * .3)
    else:
        d = d - .045 * np.exp(-((ay - 5.2) / 1.6) ** 2) * np.sin((x + z * .45) * 2.3) * smooth(-9, -5, x) * smooth(8, 5, x) * smooth(3, 5, z) * smooth(11, 8, z)   # côtes
        d = su(d, neck(p), .5); d = lappets(p, d); pw = paw(q)
    d = su(d, pw, .5)
    return np.maximum(d, -z - .35)


# ---------------------------------------------------------------- cou et némès
def nem_w(z): return tab(z, (12, 4.75), (13.6, 4.7), (15.0, 4.85), (15.62, 5.05), (16.0, 5.15), (16.5, 4.95), (17.2, 4.6), (18.2, 3.98), (18.9, 3.45), (19.3, 3.02), (19.6, 2.6), (19.85, 2.1), (20.0, 1.7))
def nem_b(z): return tab(z, (12, 11.3), (14, 11.35), (15.6, 11.33), (16.2, 11.23), (17.0, 11.55), (17.65, 11.94), (18.3, 12.45), (18.6, 12.7), (19.37, 13.85), (19.75, 15.2), (19.94, 16.43))


def scarf(x, ay, z):
    w, b = nem_w(z), nem_b(z); u = np.clip((FOLD - x) / (FOLD - b), 0, 1.6)
    ell_ = ((ay / w) ** 2.5 + u ** 2.5) ** .4 - 1
    fold = FOLD - .34 * np.sin(np.clip((ay - 2.2) / 3, 0, 1) * 3.14) - .10 * ay * .4
    return np.maximum(ell_ * np.clip(np.minimum(w, FOLD - b), 1, 9) * .8, (x - fold))


def neck(p):
    """Cou naturel, étroit et rongé, et l'appui en ciment de 1925 sous la coiffe."""
    x, y, z = p; ay = np.abs(y)
    a = tab(z, (10.8, 5.6), (11.8, 4.4), (12.6, 3.3), (13.3, 2.72), (14.0, 2.45), (15.4, 2.35)); f = tab(z, (10.8, 19.3), (11.8, 18.75), (12.6, 18.45), (13.3, 18.35), (14.0, 18.5), (14.6, 18.9))
    n = (((ay / a) ** 2.4 + (np.clip(x - 14.5, 0, 9) / (f - 14.5)) ** 2.4) ** (1 / 2.4) - 1) * np.minimum(a, 4) * .85
    n = np.maximum(np.maximum(n, 12.5 - x), np.maximum(10.6 - z, z - 15.6))
    if NEW: return n - .12
    n = np.maximum(n, 11.7 - z) + .7 * np.clip(12.5 - z, 0, 1)
    n = n + .13 * fbm(x * .7, y * .7, z * 1.5) + .05 * noise(x * 3, y * 3, z * 5) + .24 * np.exp(-((z - 13.9) / .3) ** 2) + .14 * np.exp(-((z - 12.7) / .25) ** 2)
    c = scarf(x + .16, np.maximum(ay + .34 - .55 * smooth(12.9, 11.8, z), 0), z * 0 + 14.4) + .10 * noise(x * .5, y * .5, z * .9) + .05 * noise(x * 4.5, y * 4.5, z * 4.5)
    c = np.maximum(c, np.maximum(11.2 - z, z - 15.75)); c = np.maximum(c, 2.55 + .22 * noise(z * 1.3, y * 0, x * .5) - ay * 1.0 - .55 * np.clip(FOLD - 1 - x, 0, 9))
    return np.minimum(n, c)


def pleat(t):
    """Plissé triple : une bande large entre deux bandes fines (0,18 et 0,15 m)."""
    u = (t / .48) % 1 * .48; return np.clip(np.minimum(np.abs(u), np.abs(u - .18)) / .022, 0, 1) * np.clip(np.minimum(np.abs(u - .33), np.abs(u - .48)) / .022, 0, 1), u < .18


def pleat_t(x, ay, z):
    back = np.clip((FOLD - x) / 5.3, 0, .97) ** 1.7 * .93; t = (z - 16.1 * back) / (1 - back)
    t = np.where(x > FOLD - .25, np.where(ay > 2.25, z + .16 * (ay - 5), ay * (1 + .10 * (z - 19))), t); return t


# ---------------------------------------------------------------- visage : relief en hauteur sur une boîte arrondie
def visage(x, y, z):
    ay = np.abs(y); fx = x - XM
    w = tab(z, (14.3, 1.45), (14.55, 1.72), (15.0, 1.95), (15.6, 2.07), (16.6, 2.2), (17.6, 2.24), (18.6, 2.2), (19.3, 2.08), (19.7, 1.9), (20.0, 1.6))
    f = tab(z, (14.3, -.32), (14.5, -.15), (14.8, -.06), (15.1, -.16), (15.35, -.18), (15.9, -.22), (16.4, -.36), (17.0, -.50), (17.7, -.70), (18.3, -.74), (18.7, -.84), (19.1, -1.06), (19.45, -1.42), (19.75, -1.95), (19.95, -2.6))
    s = ((ay / w) ** 2.7 + (np.clip(fx + 3.1, 0, 9) / (f + 3.1)) ** 2.7) ** (1 / 2.7); d = (s - 1) * 2.05
    front = smooth(-2.5, -1.3, fx); h = 0
    ey, ez = 1.07, 17.80
    h = h - .30 * np.exp(-np.abs((ay - 1.02) / .95) ** 3 - np.abs((z - 17.86) / .46) ** 3) - .20 * bump(ay, z, (.42, 17.95), (.28, .34))           # orbites
    lid = np.where(ay < ey, .30, .27) * np.sqrt(np.clip(1 - ((ay - ey) / .78) ** 2, 0, 1)); up = z - ez - .03 * (ey - ay); r = (np.abs(up) - lid * np.where(up > 0, 1, .82))
    in_ = np.clip(1 - (np.abs(ay - ey) / .8) ** 2, 0, 1); ball = np.sqrt(np.clip(1 - ((ay - ey) / .84) ** 2 - ((z - ez) / .46) ** 2, 0, 1))
    h = h + .27 * ball * smooth(.05, -.03, r) + .15 * np.exp(-((r - .05) / .055) ** 2) * in_                                                                 # globe, paupières
    iris = np.hypot(ay - ey, z - ez); h = h - .035 * smooth(.27, .24, iris) - (.05 if not NEW else 0) * smooth(.12, .06, iris)
    side = smooth(1.62, 1.8, ay); h = h + .055 * side * np.exp(-np.abs((z - 17.76 + .02 * ay) / .10) ** 6) * smooth(-2.75, -2.6, fx)                       # trait de fard
    bz = 18.36 + .16 * np.exp(-((ay - 1.15) / .75) ** 2) - .06 * smooth(1.8, 2.3, ay); h = h + .085 * np.exp(-np.abs((z - bz) / .135) ** 6) * smooth(.3, .45, ay) * smooth(-2.75, -2.6, fx)
    h = h + .16 * bump(ay, z, (1.32, 16.95), (.62, .46)) + .05 * bump(ay, z, (.9, 14.9), (.7, .4))                                                      # pommettes
    h = h - .10 * bump(ay, z, (1.12, 15.45), (.22, .30)) - .07 * bump(ay, z, (.78, 16.05), (.18, .40))
    # nez : arête, bout, ailes
    k = np.clip((18.25 - z) / 2.0, 0, 1); nw = lerp(.25, .47, k ** 1.4); pro = tab(z, (16.10, .50), (16.24, .80), (16.45, .90), (16.7, .84), (17.3, .62), (17.9, .44), (18.35, .20), (18.7, 0))
    nose = pro * np.exp(-np.abs(ay / nw) ** 2.1) * smooth(16.04, 16.18, z) + .30 * bump(ay, z, (.45, 16.36), (.17, .22))
    if NEW: h = h + nose
    else:
        keep = smooth(17.45, 17.75, z + .5 * noise(y * 1.5, z * 1.5, x * 0)); scar = np.exp(-np.abs((ay - .02) / (.36 + .26 * k)) ** 4) * smooth(15.98, 16.15, z) * smooth(17.95, 17.6, z)
        h = h + nose * keep * .8 + scar * (.16 + .26 * fbm(y * 1.7, z * 1.7, z * 0, 3)) - .30 * np.exp(-((y + .02) / .08) ** 2) * smooth(17.1, 17.3, z) * smooth(18.1, 17.9, z)
        h = h - .12 * np.exp(-((y - .42 + (z - 16.7) * .35) / .10) ** 2) * smooth(16.1, 16.25, z) * smooth(17.25, 16.95, z)
    # bouche : 1,90 m de large
    lz = 15.36 + .075 * (ay / .95) ** 2; cn = np.sqrt(np.clip(1 - (ay / .99) ** 2, 0, 1)); cb = 1 - .18 * np.exp(-(ay / .16) ** 2)
    up_ = np.exp(-np.abs((z - lz - .17 * cn * cb) / (.17 * cn + .03)) ** 3.2) * smooth(1.0, .55, ay); lo = np.exp(-np.abs((z - lz + .17 * cn) / (.18 * cn + .03)) ** 3) * smooth(.95, .5, ay)
    h = h + .15 * up_ + .15 * lo - .11 * np.exp(-((z - lz) / .028) ** 2) * smooth(1.06, .9, ay) - .06 * np.exp(-(ay / .14) ** 2) * smooth(15.7, 15.8, z) * smooth(16.2, 16.0, z)
    h = h - .13 * bump(ay, z, (0, 14.93), (.75, .10)) * .7 + .10 * bump(ay, z, (0, 14.66), (.8, .24))
    if not NEW: h = h - .17 * bump(y, z, (-.18, 15.72), (.34, .15))                                                                                          # lèvre ébréchée
    band = np.exp(-np.abs((z - 18.93) / .15) ** 8); h = h + .075 * band                                                                          # bandeau
    pt, _ = pleat(pleat_t(x, ay, z)); h = h + smooth(19.06, 19.12, z) * (.05 + .035 * pt * (1 if NEW else smooth(-.12, .2, noise(x * .5, y * .5, z * .5))))
    h = h + .05 * smooth(-2.9, -2.82, fx) * smooth(-2.42, -2.5, fx) * smooth(17.35, 17.42, z) * smooth(18.9, 18.8, z)                                 # patte devant l'oreille
    d = d - h * (.25 + .75 * front if False else 1)
    jaw = 14.36 + .20 * np.clip(-fx - 1.2, 0, 2) - z; d = ss(ss(d, jaw, .16 if NEW else .07), z - 19.98, .25)
    return np.maximum(d, -(fx + 3.95)) * .9


def oreille(x, ay, z):
    ox, oy, oz = x - (XM - 3.18), ay - 2.52, z - 17.62; u = -.42 * ox + .907 * oy; n = .907 * ox + .42 * oy
    e = np.sqrt((u / (.44 + .05 * np.clip(oz, -1, 1))) ** 2 + (np.where(oz < 0, oz / 1.03, oz / .97)) ** 2); plate = np.maximum((e - 1) * .42, np.abs(n) - .15)
    plate = plate - .10 * np.exp(-((e - .86) / .13) ** 2) * (n > -.1) ; hol = ell((n, u, oz), (.24, -.04, -.12), (.22, .23, .44))
    d = cut(plate, hol, .06); d = su(d, cap((n, u, oz), (.12, -.2, -.05), (.14, -.12, -.5), .10, .12), .06)
    root = rbox((ox, oy, oz), (-.30, -.30, 0), (.42, .45, .8), .25); d = su(d, root, .12)
    if not NEW: d = np.maximum(d, -(z - 16.85 - .3 * (ay - 2.5) + .25 * noise(x * 3, ay * 3, z * 3)))
    return d


def uraeus(p):
    x, y, z = p; q = (x, np.abs(y), z)
    lx = tab(z, (18.75, XM - .86), (19.1, XM - 1.04), (19.45, XM - 1.36), (19.75, XM - 1.82), (20.1, XM - 2.25))
    w = tab(z, (18.75, .16), (19.1, .30), (19.6, .44), (20.1, .44)); d = np.maximum(np.maximum(((np.abs(y) / w) ** 2 + ((x - lx) / .22) ** 2) ** .5 - 1, 0 * x - 1) * .2, np.maximum(18.75 - z, z - 20.12))
    if not NEW: return np.maximum(d, z - 20.02 + .2 * noise(x * 3, y * 3, z)) + .03 * noise(x * 5, y * 5, z * 5)
    hood = ell(q, (XM - 1.28, 0, 19.92), (.24, .47, .86)); hood = hood - .02 * (np.abs((z / .16) % 1 - .5) < .3); d = su(d, hood, .1)
    d = su(d, cap(q, (XM - 1.35, 0, 20.62), (XM - .78, 0, 20.72), .24, .17), .1)
    return su(d, cap(q, (XM - 1.5, 0, 20.2), (XM - 3.6, 0, 20.0), .2, .13), .1)


def barbe(p):
    """Barbe divine tressée, recourbée au bout, avec sa plaque de liaison (d'après les fragments de Londres et du Caire)."""
    x, y, z = p; q = (x, np.abs(y), z); P = [(XM - .55, 14.5), (XM - .42, 13.3), (XM - .15, 12.0), (XM + .28, 10.9), (XM + .82, 10.45), (XM + 1.2, 10.75)]; R = [.50, .52, .46, .38, .30, .20]
    d = 9.
    for (a, b, r, s) in zip(P, P[1:], R, R[1:]): d = np.minimum(d, cap(q, (a[0], 0, a[1]), (b[0], 0, b[1]), r, s)) if np.isscalar(d) else su(d, cap(q, (a[0], 0, a[1]), (b[0], 0, b[1]), r, s), .05)
    t = np.abs(((z + .55 * np.abs(np.abs(y) - .2)) / .26) % 1 - .5) * 2; d = d - .035 * smooth(.1, .4, t) * (z < 14.2)
    br = np.maximum(np.maximum(np.abs(y) - .16, z - 14.5), np.maximum(10.9 + .4 * np.clip(XM - x, 0, 9) * 0 - z, np.maximum(x - (XM - .3), 16 - x)))
    return np.minimum(d, br)


def lappets(p, d):
    """Pans du némès sur les épaules et le poitrail."""
    x, y, z = p; ay = np.abs(y); l = np.abs(ay - tab(z, (8.2, 3.0), (12.4, 3.35), (16, 3.7))) - tab(z, (8.2, .95), (12.4, 1.25), (16, 1.35))
    sh = hull(x, ay, z); slab = np.maximum(np.maximum(sh - .34, l), np.maximum(8.2 - z, 16.4 - x)); t = np.abs((z / .32) % 1 - .5) * 2; slab = slab - .03 * smooth(.2, .4, t)
    f = tab(z, (11.4, 19.3), (12.2, 18.6), (13.2, 17.7), (15.7, 16.75)); drop = np.maximum(np.maximum(l, x - f), np.maximum(FOLD - .75 - x, np.maximum(11.5 - z, z - 15.75))) - .02 * smooth(.2, .4, t)
    knot = np.maximum(np.maximum(ay - tab(z, (12, .75), (16.6, 1.3)), z - tab(x, (6.5, 12.75), (9.5, 13.6), (11.3, 16.6), (13, 16.6))), 6.6 - x); knot = np.maximum(knot, x - 13)
    return su(su(np.minimum(d, slab), drop, .15), knot, .2)


def tete(p):
    x, y, z = p; ay = np.abs(y)
    s = scarf(x, ay, z); t, _ = pleat(pleat_t(x, ay, z)); ok = 1 if NEW else smooth(-.22, .12, noise(x * .42 + 5, y * .42, z * .42))
    s = s - .045 * t * ok
    if NEW: s = np.maximum(s, 15.6 - z)
    else:
        rag = 15.62 + .30 * noise(x * 1.1, y * 1.1, z * 0) + .16 * noise(x * 3.3, y * 3.3, z * 0); s = np.maximum(s, rag - z)
        for c, a, w in ((19.42, .20, .10), (18.55, .07, .04), (17.62, .06, .035), (16.75, .08, .05), (16.2, .05, .04)): s = s + a * np.exp(-((z - c - .012 * y - .10 * noise(x * .3, y * .3, z * 0 + c)) / w) ** 2) * np.clip(noise(x * .35, y * .35, z * 0 + c * 3) + .7, 0, 1.2)
        s = s + .22 * smooth(3.2, 5.2, ay) * smooth(17, 15.7, z) * np.clip(noise(x * .9, y * .9, z * .9) + .2, 0, 1) + .035 * fbm(x * 1.6, y * 1.6, z * 2.2, 3)
        s = cut(s, ell(p, (11.0, 0, 16.3), (.75, 1.0, .75)), .1)                         # arrachement du nœud
    s = np.maximum(s, z - 19.97 + (0 if NEW else .05 * noise(x, y, z * 0)))
    v = visage(x, y, z)
    if not NEW:
        for c, a, w in ((15.37, .035, .022), (16.05, .06, .03), (16.62, .03, .022), (17.28, .028, .02), (18.62, .03, .022), (19.38, .13, .08)):
            v = v + a * np.exp(-((z - c - .03 * noise(x * .8, y * .8, z * 0 + c)) / w) ** 2) * np.clip(noise(x * .6 + c, y * .6, z * 0) + .62, 0, 1.2) * smooth(.2, .9, ay if c < 16.5 else ay + 1)
        pit = np.clip(fbm(x * 3.2, y * 3.2, z * 3.2, 2) - .28, 0, 1) * .35; v = v + pit * smooth(16.6, 15.6, z) + .022 * fbm(x * 2.2, y * 2.2, z * 2.2, 3)
        v = v + .22 * np.exp(-((y - .75 - .1 * (z - 19)) / .20) ** 2) * smooth(19.0, 19.35, z)     # balafre au nord de l'uraeus
    d = np.minimum(s, v); d = np.minimum(d, oreille(x, ay, z)); d = su(d, uraeus(p), .05)
    n = neck(p) - (.06 if NEW else 0); d = su(d, np.maximum(n, 13.6 - z), .12)
    if NEW: d = np.minimum(d, barbe(p))
    return np.maximum(d, (10.2 if NEW else 13.6) - z)


# ---------------------------------------------------------------- maillage et couleurs
def solid(f, lo, hi, h):
    B = 16; n = [int(np.ceil((hi[i] - lo[i]) / h / B)) for i in range(3)]; out = np.empty([k * B for k in n], F)      # par cubes : seuls ceux qui touchent la surface sont calculés
    c = np.meshgrid(*[lo[i] + (np.arange(n[i], dtype=F) + .5) * B * h for i in range(3)], indexing="ij"); dc = f(c); near = np.argwhere(~(np.abs(dc) > B * h * .87 * 1.3 + .7)); o = np.meshgrid(*[np.arange(B, dtype=F) * h] * 3, indexing="ij")
    for a, b_, e in np.argwhere(np.abs(dc) > B * h * .87 * 1.3 + .7): out[a * B:a * B + B, b_ * B:b_ * B + B, e * B:e * B + B] = np.sign(dc[a, b_, e]) * 4 * h
    for m in range(0, len(near), 64):
        L = near[m:m + 64].astype(F); v = f([lo[i] + L[:, i, None, None, None] * B * h + o[i][None] for i in range(3)])
        if np.isnan(v).any(): print("Error : valeurs indéfinies", int(np.isnan(v).sum()))
        for (a, b_, e), w in zip(near[m:m + 64], v): out[a * B:a * B + B, b_ * B:b_ * B + B, e * B:e * B + B] = w
    g = vdb.FloatGrid(); g.background = 9.0; g.copyFromArray(np.clip(out, -4 * h, 4 * h)); v, q = g.convertToQuads(isovalue=0.0); return v * h + np.array(lo), q


def make(name, f, lo, hi, h, target, teinte):
    v, q = solid(f, lo, hi, h); ob = mesh(name, v, q, "limestone"); bpy.context.view_layer.objects.active = ob; ob.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT"); bpy.ops.mesh.quads_convert_to_tris(); bpy.ops.object.mode_set(mode="OBJECT")
    m = ob.modifiers.new("d", "DECIMATE"); m.ratio = min(1, target / (len(q) * 2)); bpy.ops.object.modifier_apply(modifier="d")
    me = ob.data; n = len(me.vertices); co = np.zeros(n * 3, F); me.vertices.foreach_get("co", co); co = co.reshape(-1, 3); no = np.zeros(n * 3, F); me.vertices.foreach_get("normal", no); no = no.reshape(-1, 3)
    ao = np.zeros(n, F)
    for s, w in ((.12, .2), (.4, .25), (1.1, .25), (2.8, .3)): k = co + no * s; ao += w * np.clip(f([k[:, 0], k[:, 1], k[:, 2]]) / s / .85, 0, 1)
    ao = np.clip(.12 + .95 * ao, 0, 1); c, a = teinte(co, no, ao); paint(ob, c * ao[:, None]); at = me.color_attributes["Color"]; b = np.zeros(n * 4, F); at.data.foreach_get("color", b); b[3::4] = a; at.data.foreach_set("color", b)
    boxuv(ob, .25); print(name, len(q) * 2, "->", len(me.polygons)); return ob


def mix(c, d, k): return c * (1 - k[:, None]) + np.array(d, F) * k[:, None]


def t_corps(co, no, ao):
    x, y, z = co.T; n = len(x); ay = np.abs(y)
    if NEW:
        c = np.tile(np.array([.84, .66, .42], F), (n, 1)); c *= (1 + .10 * fbm(x * .2, y * .2, z * .2)[:, None]); hem = lappets((x, y, z), 9. + 0 * x) < .06
        c[hem] = [.80, .56, .17]; claw = (x > 39.72) & (z < .95); c[claw] = [.30, .12, .06]; return c, hem.astype(F)
    box = (z < 3.4) & (ay > 6.4) & (x < 8.2); m = np.where((x > 23.2) | (z < cover(x, y, z)) | ((x > 17) & (z < 3.4)), 1., 0.).astype(F); m[(z > 12.6)] = 0
    s = z - .035 * y + .012 * (x - 5); bed = noise(s * 1.1, 0 * s + 3, 0 * s); c = np.tile(np.array([.90, .77, .55], F), (n, 1)) * (1 + .30 * bed[:, None] + .16 * fbm(x * .3, y * .3, z * .8)[:, None])
    c = mix(c, [.66, .50, .33], np.clip(smooth(11.4, 12.2, z) * .7 * (.5 + noise(x * .4, y * .4, z)) * (no[:, 2] > .2), 0, 1)); c = mix(c, np.array([.86, .71, .49]), m * .75)
    ce = (z > 12.0) & (x < FOLD + .25) & (x > 10.9) & (neck((x, y, z)) < .07) & (ay + .55 * np.clip(FOLD - 1 - x, 0, 9) > 2.5); c = mix(c, [.56, .44, .30], ce.astype(F) * .85); void = box; return c, m


def t_tete(co, no, ao):
    x, y, z = co.T; n = len(x); ay = np.abs(y); fx = x - XM; v = visage(x, y, z); s = scarf(x, ay, z); face = (v < s + .05) & (z < 18.79) & (z > 14.2) | (oreille(x, ay, z) < .05); a = np.zeros(n, F)
    if NEW:
        c = np.tile(np.array([.80, .56, .17], F), (n, 1)); a[:] = 1; b = barbe((x, y, z)) < .07; b &= z < 14.5; u = uraeus((x, y, z)) < .05; skin = (face | (z < 15.55)) & ~b
        c[skin] = [.50, .175, .085]; a[skin] = np.where((x > XM - 2.9) & (z > 14.4) & face, .6, 0)[skin]; bd = (z > 18.79) & (z < 19.08) & (x > FOLD) & ~u; a[bd] = 0
        c[b] = [.05, .15, .38]; c[b & (x < XM - 1.05)] = [.84, .66, .42]; a[b] = 0; c[u] = [.84, .58, .15]; a[u] = 0; r = u & (np.abs((z / .32) % 1 - .5) < .2) & (ay < .3) & (z < 20.4) & (x > XM - 1.4); c[r] = [.42, .10, .05]
        return c * (1 + .10 * fbm(x * .9, y * .9, z * .9)[:, None]), a
    c = np.tile(np.array([.74, .53, .33], F), (n, 1)); st = noise(z * 1.35 + .06 * y, 0 * z + 5, 0 * z); c *= (1 + .34 * st[:, None] + .22 * fbm(x * .5, y * .5, z * 1.2)[:, None])
    c = mix(c, [.80, .42, .26], np.clip(.55 * np.exp(-((z - 18.75) / .22) ** 2) + .45 * np.exp(-((z - 17.75) / .18) ** 2), 0, 1) * (~face)); c = mix(c, [.80, .60, .38], face.astype(F) * .75)
    run = np.clip(noise(y * 1.9 + x * .6, z * .12, 0 * z) * 2, 0, 1) * smooth(16.8, 18.6, z) * face; c = mix(c, [.55, .33, .19], run * .55)                                         # coulures
    red = face & (fx < -1.6) & (fx > -2.7); c = mix(c, [.62, .30, .19], red * np.clip(noise(x * 1.2, y, z * .9) + .25, 0, .7))
    nk = z < 15.75; ce = nk & (x < FOLD + .25) & (ay + .55 * np.clip(FOLD - 1 - x, 0, 9) > 2.5) & (v > .1); c = mix(c, [.56, .44, .30], ce * .85); c = mix(c, [.88, .73, .50], (nk & ~ce & (v > .1) & (s > .12)) * .9)
    return c, a


reset(); S = "_neuf" if NEW else ""; k = 2 if FAST else 1
if PART == "tete": make("tete", tete, (10.6, -5.7, 10.0 if NEW else 13.5), (22, 5.7, 21.2), .045 * k, 95000 // (k * k), t_tete)
else: make("corps", corps, (-33, -12.6, -.4), (41, 12.6, 17 if NEW else 15.9), .13 * k, 105000 // (k * k), t_corps)
export("sphinx_%s%s.glb" % (PART, S))
if PART == "tete": shot("sph_t%s_f.png" % S, (46, -3, 17), (16, 0, 17), 70, sun=(50, 0, 60), color="VERTEX"); shot("sph_t%s_c.png" % S, (32, -28, 17), (16, 0, 17), 75, sun=(50, 0, 60), color="VERTEX")
else: shot("sph_c%s_f.png" % S, (66, -42, 12), (8, 0, 6), 38, sun=(50, 0, 60), color="VERTEX"); shot("sph_c%s_c.png" % S, (-48, -46, 24), (0, 0, 5), 38, sun=(50, 0, 60), color="VERTEX")
