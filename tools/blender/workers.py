"""Ouvriers égyptiens : corps MakeHuman (CC0), pagne, coiffe, animations calculées, le tout rangé pour l'affichage en foule.
Sortie : public/models/workers.json + workers.bin (maillages, poids) et anims dans le même fichier. Avant = -Y, converti en +Z."""
import sys, os, json; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *
from bl_ext.blender_org.mpfb.services.humanservice import HumanService
from bl_ext.blender_org.mpfb.services.targetservice import TargetService

SIDE = ("clavicle", "upperarm", "lowerarm", "hand", "thigh", "calf", "foot", "ball")
BONES = ["pelvis", "spine_01", "spine_02", "spine_03", "neck_01", "head"] + [b + s for s in ("_l", "_r") for b in SIDE]
IDX = {b: i for i, b in enumerate(BONES)}
PARENT = {"pelvis": None, "spine_01": "pelvis", "spine_02": "spine_01", "spine_03": "spine_02", "neck_01": "spine_03", "head": "neck_01"}
for s in ("_l", "_r"):
    PARENT.update({"clavicle" + s: "spine_03", "upperarm" + s: "clavicle" + s, "lowerarm" + s: "upperarm" + s, "hand" + s: "lowerarm" + s,
                   "thigh" + s: "pelvis", "calf" + s: "thigh" + s, "foot" + s: "calf" + s, "ball" + s: "foot" + s})
unit = lambda v: np.asarray(v, float) / (np.linalg.norm(v) + 1e-12)


def align(a, b):
    a, b = unit(a), unit(b); v = np.cross(a, b); c = a.dot(b)
    if c < -.9999: return np.eye(3) - 2 * np.outer(a, a)
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]]); return np.eye(3) + K + K @ K / (1 + c)


def rot(axis, a):
    x = unit(axis); K = np.array([[0, -x[2], x[1]], [x[2], 0, -x[0]], [-x[1], x[0], 0]]); return np.eye(3) + math.sin(a) * K + (1 - math.cos(a)) * K @ K


class Body:
    def __init__(self, macro):
        reset(); m = TargetService.get_default_macro_info_dict(); m.update({k: v for k, v in macro.items() if k != "race"}); m["race"] = macro["race"]
        self.ob = HumanService.create_human(mask_helpers=False, detailed_helpers=True, extra_vertex_groups=False, scale=.1, macro_detail_dict=m)
        rig = HumanService.add_builtin_rig(self.ob, "game_engine")
        bpy.context.view_layer.update()
        self.head = {b.name: np.array(rig.matrix_world @ b.head_local) for b in rig.data.bones}; self.tail = {b.name: np.array(rig.matrix_world @ b.tail_local) for b in rig.data.bones}
        self.kids = {b.name: [c.name for c in b.children] for b in rig.data.bones}
        dg = bpy.context.evaluated_depsgraph_get()
        for mo in self.ob.modifiers:
            if mo.type == "ARMATURE": mo.show_viewport = False
        ev = self.ob.evaluated_get(bpy.context.evaluated_depsgraph_get()); me = ev.to_mesh(); src = self.ob.data
        n = len(me.vertices); co = np.zeros(n * 3); me.vertices.foreach_get("co", co); co = co.reshape(-1, 3); W = self.ob.matrix_world; co = co @ np.array(W)[:3, :3].T + np.array(W)[:3, 3]
        names = [g.name for g in self.ob.vertex_groups]; bones = list(self.head); self.bones = bones; bi = {b: i for i, b in enumerate(bones)}
        w = np.zeros((n, len(bones))); isbody = np.zeros(n, bool)
        for v in src.vertices:
            for g in v.groups:
                nm = names[g.group]
                if nm in bi: w[v.index, bi[nm]] = g.weight
                elif nm == "body": isbody[v.index] = True
        uvl = src.uv_layers.active.data
        faces, uvs = [], []
        for p in src.polygons:
            if all(isbody[i] for i in p.vertices): faces.append(tuple(p.vertices)); uvs.append([tuple(uvl[l].uv) for l in p.loop_indices])
        eye = []
        for s in ("l", "r"):
            g = "joint-%s-eye" % s
            if g in names: k = names.index(g); eye.append(co[[v.index for v in src.vertices if any(q.group == k for q in v.groups)]].mean(0))
        self.co, self.w, self.faces, self.uvs, self.eyes = co, w / np.maximum(w.sum(1, keepdims=True), 1e-9), faces, uvs, eye
        self.isbody = isbody; self.height = co[isbody][:, 2].max(); print("taille", self.height, "yeux", eye, "os", len(bones))
        self.curl()

    def curl(self):
        """Referme les doigts puis fond leurs poids dans la main."""
        for s in ("_l", "_r"):
            pn = unit(np.cross(self.head["index_01" + s] - self.head["pinky_01" + s], self.tail["hand" + s] - self.head["hand" + s]))
            th = self.head["thumb_02" + s] - self.head["hand" + s]; pn = pn if pn.dot(th) > 0 else -pn
            M = {}
            for f in ("index", "middle", "ring", "pinky", "thumb"):
                R, t = np.eye(3), np.zeros(3)
                for k in ("_01", "_02", "_03"):
                    b = f + k + s; d = unit(self.tail[b] - self.head[b]); a = np.cross(d, pn)
                    ang = {"thumb": (.25, .45, .5)}.get(f, (1.05, 1.35, .9))["_01 _02 _03".split().index(k)]
                    h = R @ self.head[b] + t; R = rot(R @ a, ang) @ R if True else R; t = h - R @ self.head[b]; M[b] = (R.copy(), t.copy())
            new = self.co.copy(); acc = np.zeros_like(new); tot = np.zeros(len(new))
            for b, (R, t) in M.items():
                k = self.bones.index(b); q = self.w[:, k]; acc += q[:, None] * (self.co @ R.T + t); tot += q
            self.co = acc + (1 - tot)[:, None] * new
            self.grip = getattr(self, "grip", {}); a, b = M["middle_02" + s]; self.grip[s] = (a @ self.head["middle_02" + s] + b + self.head["middle_01" + s]) / 2 + pn * .012
        nw = np.zeros((len(self.co), len(BONES)))
        for i, b in enumerate(self.bones):
            s = b[-2:]
            t = b if b in IDX else "hand" + s if any(b.startswith(f) for f in ("index", "middle", "ring", "pinky", "thumb")) else "pelvis"
            nw[:, IDX[t]] += self.w[:, i]
        self.w = nw


# ---------------- tenue ----------------
def cross(b, z, half=.03, lim=None):
    c = b.co[b.isbody]; q = c[np.abs(c[:, 2] - z) < half]; q = q[np.abs(q[:, 0]) < (lim or .32)]; return q


def outline(b, z, n, margin, lim):
    q = cross(b, z, lim=lim); cy = (q[:, 1].max() + q[:, 1].min()) / 2; R = []
    for i in range(n):
        a = 2 * math.pi * i / n; d = np.array([math.cos(a), math.sin(a)]); R.append(max((q[:, 0] * d[0] + (q[:, 1] - cy) * d[1]).max(), .02) + margin)
    # enveloppe : point d'appui des plans tangents, lissé
    P = np.array([[R[i] * math.cos(2 * math.pi * i / n), R[i] * math.sin(2 * math.pi * i / n) + cy] for i in range(n)]); return P * [.97, 1] + [0, 0]


def kilt(b, length):
    hip = b.head["thigh_l"][2]; top = hip + .13; bot = hip - length; rows, n = 9, 36; V, F, W = [], [], []
    for r in range(rows + 1):
        t = r / rows; z = top + (bot - top) * t; P = outline(b, max(z, hip - .02) if t < .4 else z, n, .012 + .016 * t, .30)
        if t >= .4: P0 = outline(b, hip - .05, n, .014, .30); P = np.maximum(np.abs(P), np.abs(P0) * (1 + .10 * (t - .4))) * np.sign(P0)
        for i in range(n):
            a = 2 * math.pi * i / n; fold = .007 * math.sin(a * 13 + 1) * t; k = 1 + fold / .16; x, y = P[i]; V.append((x * k, y * k, z + .012 * math.cos(a * 2) * t))
            s = max(0, min(1, .5 + x / .16)); d = max(0, min(1, (hip + .02 - z) / .20)) * .92; w = np.zeros(len(BONES)); w[IDX["pelvis"]] = 1 - d; w[IDX["thigh_l"]] = d * s; w[IDX["thigh_r"]] = d * (1 - s); W.append(w)
    for r in range(rows):
        for i in range(n): j = (i + 1) % n; F.append((r * n + i, (r + 1) * n + i, (r + 1) * n + j, r * n + j))
    base = len(V)                                                                # pan avant et ceinture
    for r in range(7):
        t = r / 6; z = top - .01 - (length + .05) * t; y = min(v[1] for v in V[:base] if abs(v[2] - max(z, bot)) < .06 and abs(v[0]) < .09) - .012 - .015 * t
        for x in (-1, 0, 1): V.append((x * (.05 + .035 * t), y - (.008 if x == 0 else 0), z)); w = np.zeros(len(BONES)); d = .35 * t; w[IDX["pelvis"]] = 1 - d; w[IDX["thigh_l"]] = d / 2; w[IDX["thigh_r"]] = d / 2; W.append(w)
    for r in range(6):
        for x in range(2): a = base + r * 3 + x; F.append((a, a + 3, a + 4, a + 1))
    return np.array(V), F, np.array(W)


def shell(b, sel, off, bone):
    """Coque au-dessus d'une zone du corps (cheveux, étoffe, collier)."""
    fs = [f for f in b.faces if all(sel[i] for i in f)]; ids = sorted({i for f in fs for i in f}); m = {i: k for k, i in enumerate(ids)}
    nrm = np.zeros_like(b.co)
    for f in fs:
        n = np.cross(b.co[f[1]] - b.co[f[0]], b.co[f[2]] - b.co[f[0]])
        for i in f: nrm[i] += n
    nrm /= np.linalg.norm(nrm, axis=1, keepdims=True) + 1e-12; V = np.array([b.co[i] + nrm[i] * off for i in ids]); W = np.array([b.w[i] for i in ids]); return V, [tuple(m[i] for i in f) for f in fs], W


def assemble(b, tris):
    """Une seule géométrie : corps, yeux, pagne, cheveux, étoffe de tête, collier ; numéro de pièce par sommet."""
    parts = []; body_v = b.co; ids = sorted({i for f in b.faces for i in f}); m = {i: k for k, i in enumerate(ids)}
    # la peau cachée par le pagne est retirée : elle traverserait l'étoffe pendant la marche
    hip = b.head["thigh_l"][2]; under = (body_v[:, 2] < hip + .10) & (body_v[:, 2] > hip - .235) & ((b.w[:, IDX["pelvis"]] + b.w[:, IDX["thigh_l"]] + b.w[:, IDX["thigh_r"]]) > .6)
    vis = [k for k, f in enumerate(b.faces) if not all(under[i] for i in f)]
    parts.append((body_v[ids], [tuple(m[i] for i in b.faces[k]) for k in vis], b.w[ids], [b.uvs[k] for k in vis], 0, tris))
    ec = np.mean(b.eyes, 0) if b.eyes else np.array([0, -.1, b.height - .11]); hz = b.height
    if tris > 1000:
        for e in b.eyes:
            V, F = [], []; r = .0125
            for j in range(9):
                for i in range(12): a, t = 2 * math.pi * i / 12, math.pi * j / 8; V.append(e + r * np.array([math.sin(t) * math.cos(a), -math.cos(t), math.sin(t) * math.sin(a)]))
            for j in range(8):
                for i in range(12): F.append((j * 12 + i, j * 12 + (i + 1) % 12, (j + 1) * 12 + (i + 1) % 12, (j + 1) * 12 + i))
            w = np.zeros((len(V), len(BONES))); w[:, IDX["head"]] = 1; U = [[(.5 + .5 * math.sin(math.pi * (k // 12) / 8) * math.cos(2 * math.pi * k / 12), (k // 12) / 8) for k in f] for f in F]; parts.append((np.array(V), F, w, U, 4, 60 if tris > 4000 else 24))
    c = b.co; hd = b.w[:, IDX["head"]] > .6
    line = ec[2] + .045 + np.clip((c[:, 1] - ec[1] - .02) * -.0, 0, 1); back = c[:, 1] - ec[1]
    hair = hd & b.isbody & ((c[:, 2] > ec[2] + .062 - np.clip(back - .035, 0, .06) * 1.55) & (back > .012)) & ~((np.abs(c[:, 0]) > .066) & (c[:, 2] < ec[2] + .022))
    parts.append((*shell(b, hair, .010, "head"), None, 2, int(tris * .085)))
    cloth = hd & b.isbody & ((c[:, 2] > ec[2] + .048 - np.clip(back - .02, 0, .10) * 1.35) & (back > .004))
    parts.append((*shell(b, cloth, .017, "head"), None, 3, int(tris * .07)))
    nz = b.head["neck_01"][2]; col = b.isbody & (c[:, 2] > nz - .115) & (c[:, 2] < nz + .035) & (np.abs(c[:, 0]) < .155) & (b.w[:, IDX["head"]] < .2) & ((b.w[:, IDX["upperarm_l"]] + b.w[:, IDX["upperarm_r"]]) < .25)
    if tris > 1000: parts.append((*shell(b, col, .010, "spine"), None, 5, int(tris * .06)))
    parts.append((*kilt(b, .33), None, 1, int(tris * .13)))
    if tris > 1000:                                                             # outils tenus, affichés selon le geste
        def tool(rings, bone, pid, sides=8):
            V, F = [], []; n = len(rings)
            for i, (c, r, ax) in enumerate(rings):
                u = unit(np.cross(ax, (.3, .8, .5))); v = np.cross(ax, u)
                for k in range(sides): a = 2 * math.pi * k / sides; V.append(np.array(c) + r * (u * math.cos(a) + v * math.sin(a)))
            for i in range(n - 1):
                for k in range(sides): F.append((i * sides + k, i * sides + (k + 1) % sides, (i + 1) * sides + (k + 1) % sides, (i + 1) * sides + k))
            F += [tuple(range(sides - 1, -1, -1)), tuple((n - 1) * sides + k for k in range(sides))]
            w = np.zeros((len(V), len(BONES))); w[:, IDX[bone]] = 1; parts.append((np.array(V), F, w, None, pid, 400))
        ar = unit(b.head["index_01_r"] - b.head["pinky_01_r"]); al = unit(b.head["index_01_l"] - b.head["pinky_01_l"]); gr, gl = b.grip["_r"], b.grip["_l"]
        tool([(gr + ar * t, r, ar) for t, r in ((-.07, .016), (.10, .017), (.11, .045), (.16, .058), (.24, .05), (.25, .02))], "hand_r", 6)
        tool([(gl + al * t, r, al) for t, r in ((.06, .014), (-.02, .013), (-.19, .004))], "hand_l", 6)
        top = np.array([0, ec[1] + .085, b.height]); Z = np.array([0, 0, 1.0]); jar = ((0, .07), (.05, .14), (.16, .185), (.27, .18), (.36, .10), (.40, .065), (.43, .09), (.42, .05))
        tool([(top + Z * z, r, Z) for z, r in jar], "head", 7, 12)
        mid = gr + np.array([.10, -.06, -.16]); ax = unit((.25, -.35, .9)); tool([(mid + ax * z * .75, r * .72, ax) for z, r in jar], "hand_r", 8, 10)
    out = {k: [] for k in ("p", "n", "uv", "j", "w", "part", "ao")}; index = []; base = 0
    for V, F, W, U, pid, budget in parts:
        me = bpy.data.meshes.new("x"); me.from_pydata([tuple(v) for v in V], [], F); me.update(); o = bpy.data.objects.new("x", me); bpy.context.scene.collection.objects.link(o)
        uv = me.uv_layers.new(name="u"); k = 0
        for p, f in zip(me.polygons, U if U else [None] * len(F)):
            for q, li in enumerate(p.loop_indices): uv.data[li].uv = f[q] if f else (V[me.loops[li].vertex_index][0] * 3 + .5, V[me.loops[li].vertex_index][2] * 3)
        for bn in BONES: o.vertex_groups.new(name=bn)
        for i, row in enumerate(W):
            for j in np.nonzero(row > .02)[0]: o.vertex_groups[int(j)].add([i], float(row[j]), "REPLACE")
        for ob2 in bpy.context.view_layer.objects: ob2.select_set(False)
        bpy.context.view_layer.objects.active = o; o.select_set(True); nt = sum(len(f) - 2 for f in F)
        if pid == 0 and tris < 6000: pass
        if nt > budget: d = o.modifiers.new("d", "DECIMATE"); d.ratio = budget / nt; bpy.ops.object.modifier_apply(modifier="d")
        if pid in (1, 2, 3, 5): s = o.modifiers.new("s", "SOLIDIFY"); s.thickness = .006 if pid != 1 else .003; s.offset = -1; s.use_rim = True; bpy.ops.object.modifier_apply(modifier="s")
        me = o.data; me.polygons.foreach_set("use_smooth", [True] * len(me.polygons)); me.calc_loop_triangles(); seen = {}; nw = [np.zeros(len(BONES)) for _ in me.vertices]
        for v in me.vertices:
            for g in v.groups: nw[v.index][g.group] = g.weight
        for t in me.loop_triangles:
            for li, vi in zip(t.loops, t.vertices):
                u = me.uv_layers[0].data[li].uv; key = (vi, round(u[0], 4), round(u[1], 4))
                if key not in seen:
                    seen[key] = base + len(seen); v = me.vertices[vi]; row = nw[vi]; o4 = np.argsort(-row)[:4]; w4 = row[o4]; w4 = w4 / max(w4.sum(), 1e-9)
                    out["p"].append((v.co.x, v.co.z, -v.co.y)); out["n"].append((v.normal.x, v.normal.z, -v.normal.y)); out["uv"].append((u[0], u[1])); out["j"].append(o4); out["w"].append(w4); out["part"].append(pid)
                index.append(seen[key])
        base += len(seen); bpy.data.objects.remove(o)
    return {k: np.array(v) for k, v in out.items() if v}, np.array(index)


# ---------------- poses ----------------
class Rig:
    def __init__(self, b):
        self.b = b; self.h, self.t = b.head, b.tail
        self.L = {s: (np.linalg.norm(b.head["calf" + s] - b.head["thigh" + s]), np.linalg.norm(b.head["foot" + s] - b.head["calf" + s])) for s in ("_l", "_r")}
        self.ankle = b.head["foot_l"][2]

    def solve(self, pel, tilt=0, spine=(0, 0, 0), yaw=0, roll=0, neck=0, head=0, headyaw=0, feet=None, arms=None, hands=None, knees=(0, 0), toe=(0, 0), shoulder=(0, 0), grab=None):
        """pel : décalage du bassin ; feet : positions des chevilles ; arms : positions des poignets. Repère Blender, avant = -Y."""
        h = self.h; R, P = {}, {}; X = np.array([1.0, 0, 0]); Z = np.array([0, 0, 1.0]); Y = np.array([0, 1.0, 0])
        def link(b, r): p = PARENT[b]; R[b] = r @ R[p]; P[b] = P[p] + R[p] @ (h[b] - h[p])
        R["pelvis"] = rot(Z, yaw) @ rot(Y, roll) @ rot(X, tilt); P["pelvis"] = h["pelvis"] + np.array(pel, float)
        for i, a in enumerate(spine): b = "spine_0%d" % (i + 1); link(b, rot(R[PARENT[b]] @ X, a) @ rot(Z, -yaw * .55))
        link("neck_01", rot(R["spine_03"] @ X, neck)); link("head", rot(Z, headyaw) @ rot(R["neck_01"] @ X, head))
        for k, s in enumerate(("_l", "_r")):
            sg = 1 if s == "_l" else -1
            def ik(a, m, e, target, pole, root):
                link(a, np.eye(3)); o = P[a]; l1, l2 = np.linalg.norm(h[m] - h[a]), np.linalg.norm(h[e] - h[m]); d = np.array(target, float) - o; D = np.linalg.norm(d); D2 = min(D, (l1 + l2) * .998); u = d / D
                pl = np.array(pole, float); pl = unit(pl - u * pl.dot(u)); c = (l1 * l1 + D2 * D2 - l2 * l2) / (2 * l1 * D2); c = max(-1, min(1, c)); kn = o + u * l1 * c + pl * l1 * math.sqrt(1 - c * c); en = o + u * D2
                R[a] = align(R[a] @ (h[m] - h[a]), kn - o) @ R[a]; P[m] = kn; R[m] = align(R[a] @ (h[e] - h[m]), en - kn) @ R[a]; P[e] = en
            ft = feet[k]; ik("thigh" + s, "calf" + s, "foot" + s, ft, (sg * (.12 + knees[k]), -1, 0.05), None)
            R["foot" + s] = rot(Z, sg * .12) @ rot(X, toe[k]); P["ball" + s] = P["foot" + s] + R["foot" + s] @ (h["ball" + s] - h["foot" + s]); R["ball" + s] = R["foot" + s] if toe[k] < 0 else rot(X, 0) @ rot(Z, sg * .12)
            link("clavicle" + s, rot(Y, -sg * shoulder[k])); tgt, pole = arms[k]; ik("upperarm" + s, "lowerarm" + s, "hand" + s, tgt, pole, None)
            R["hand" + s] = R["lowerarm" + s].copy()
            if hands and hands[k] is not None: R["hand" + s] = align(R["hand" + s] @ (self.t["hand" + s] - h["hand" + s]), hands[k]) @ R["hand" + s]
            if grab is not None and s == "_r":                                  # tourne la paume pour tenir le manche dans la direction voulue
                ax = unit(R["hand_r"] @ (self.t["hand_r"] - h["hand_r"])); a0 = unit(R["hand_r"] @ (h["index_01_r"] - h["pinky_01_r"])); g = unit(np.array(grab, float) - ax * np.dot(grab, ax)); a0 = unit(a0 - ax * a0.dot(ax)); an = math.atan2(np.cross(a0, g).dot(ax), a0.dot(g))
                R["hand_r"] = rot(ax, an) @ R["hand_r"]; R["lowerarm_r"] = rot(ax, an * .45) @ R["lowerarm_r"]
        M = np.zeros((len(BONES), 3, 4))
        for b, i in IDX.items(): M[i, :, :3] = R[b]; M[i, :, 3] = P[b] - R[b] @ h[b]
        self.P, self.R = P, R; return M


N = 24
def clips(rg):
    h = rg.h; hip = h["thigh_l"][2]; sx = abs(h["thigh_l"][0]) * .9; an = rg.ankle; sh = h["upperarm_l"]; S = math.sin; C = math.cos; T = 2 * math.pi; out = {}
    chest = lambda x, y, z: np.array([x, y, sh[2] + z])
    def gait(t, stride, lift, duty=.6, x=sx):
        f, toe = [], []
        for k in (0, 1):
            p = (t + .5 * k) % 1
            if p < duty: q = p / duty; y = -stride * duty * (.5 - q); z = 0; a = max(0, (q - .78) / .22) * .55; z = a * .10
            else: q = (p - duty) / (1 - duty); e = q * q * (3 - 2 * q); y = stride * duty * (.5 - e); z = lift * S(math.pi * q) + .055 * (1 - q); a = .55 * (1 - q) - .22 * S(math.pi * q) * q
            f.append(np.array([(1 if k == 0 else -1) * x, y + .02, an + z])); toe.append(a)
        return f, toe
    def add(name, fn, stride=0, secs=1.0, n=N): out[name] = (np.array([fn(i / n) for i in range(n)]), stride, secs)
    def walk(t):
        f, toe = gait(t, 1.35, .10); w = S(T * t); return rg.solve((0, .0, -.035 - .018 * C(2 * T * t)), tilt=.05, spine=(.02, .02, .02), yaw=.12 * C(T * t), roll=.03 * w, neck=-.05, feet=f, toe=toe,
            arms=[(chest(.29, -.05 + .27 * C(T * t), -.52 + .05 * abs(C(T * t))), (.3, 1, -.2)), (chest(-.29, -.05 - .27 * C(T * t), -.52 + .05 * abs(C(T * t))), (-.3, 1, -.2))])
    add("walk", walk, 1.35, 1.12)
    def haul(t):
        f, toe = gait(t, .72, .07, .66); b = .5 + .5 * C(2 * T * t); f = [q + np.array([0, .30, 0]) for q in f]; return rg.solve((0, .02, -.13 - .02 * b), tilt=.46, spine=(.14, .12, .10), yaw=.06 * C(T * t), neck=-.28, head=-.28, feet=f, toe=toe,
            arms=[(chest(.10, -.62, -.36 + .02 * b), (.9, .3, -.8)), (chest(-.13, -.42, -.34 + .02 * b), (-.9, .5, -.7))], hands=[(-.5, -.6, .4), (.5, -.6, .4)], shoulder=(.08, .08))
    add("haul", haul, .72, 1.5)
    def chisel(t):
        k = (S(T * t - 1.2) * .5 + .5) ** 2; f = [np.array([sx * 1.3, -.20, an]), np.array([-sx * 1.2, .42, an + .06])]; return rg.solve((0, .10, -hip + .50), tilt=.16, spine=(.16, .14, .12), neck=.08, head=.16, feet=f, toe=(0, .9),
            arms=[(np.array([.08, -.52, .60]), (.9, .2, -.5)), (np.array([-.16 - .10 * k, -.42 + .10 * k, .74 + .36 * k]), (-1, .3, -.3))], hands=[(-.4, -.8, -.4), (.4, -.8, .1 + .8 * k)])
    add("chisel", chisel, 0, .95)
    def idle(t):
        w = S(T * t); f = [np.array([sx * 1.25, -.04, an]), np.array([-sx * 1.3, .06, an])]; return rg.solve((.018 * w, 0, -.012 - .003 * w), tilt=.0, spine=(-.02 + .008 * w, .02, .02), yaw=.03 * w, neck=.0, head=.04, headyaw=.28 * w, feet=f,
            arms=[(chest(.27, .02 + .01 * w, -.50), (.3, 1, 0)), (chest(-.245, .03, -.40), (-1, .6, 0))], hands=[None, (.7, -.3, -.5)])
    add("idle", idle, 0, 4.5)
    def carry(t):
        f, toe = gait(t, 1.1, .09); b = C(2 * T * t); return rg.solve((0, 0, -.05 - .014 * b), tilt=.04, spine=(0, 0, 0), yaw=.08 * C(T * t), neck=-.02, feet=f, toe=toe,
            arms=[(chest(.15, -.03, .46), (1, -.1, 0)), (chest(-.15, -.03, .46), (-1, -.1, 0))], hands=[(-.4, 0, .9), (.4, 0, .9)], shoulder=(.25, .25))
    add("carry", carry, 1.1, 1.15)
    def lever(t):
        k = .5 - .5 * C(T * t); f = [np.array([sx * 1.2, -.24, an]), np.array([-sx * 1.2, .24, an])]; return rg.solve((0, .04, -.10 - .11 * k), tilt=.20 + .22 * k, spine=(.08 + .1 * k,) * 3, neck=-.1, head=-.1, feet=f, toe=(0, .25),
            arms=[(np.array([.12, -.56, 1.22 - .42 * k]), (1, .3, -.3)), (np.array([-.12, -.46, 1.20 - .42 * k]), (-1, .3, -.3))], hands=[(0, -.9, .1), (0, -.9, .1)])
    add("lever", lever, 0, 2.6)
    def pour(t):
        f, toe = gait(t, .5, .05, .66); w = S(T * t); return rg.solve((0, 0, -.05), tilt=.14, spine=(.08, .08, .06), yaw=.04 * w, neck=.05, head=.2, headyaw=0, feet=f, toe=toe,
            arms=[(chest(.17, -.42, -.24 + .015 * w), (1, .3, -.6)), (chest(-.17, -.40, -.18 + .015 * w), (-1, .3, -.6))], hands=[(-.3, -.8, 0), (.3, -.8, 0)])
    add("pour", pour, .5, 1.5)
    def clap(t):
        k = abs(C(T * t)) ** 1.5; f = [np.array([sx * 1.4, -.10, an]), np.array([-sx * 1.4, .06, an])]; return rg.solve((0, 0, -.03 - .02 * k), tilt=.03, spine=(.02, .0, -.03), neck=-.06, head=-.10 - .06 * k, headyaw=.15 * S(T * t), feet=f,
            arms=[(chest(.05 + .24 * k, -.40, -.02 + .10 * k), (1, .2, -.7)), (chest(-.05 - .24 * k, -.40, -.02 + .10 * k), (-1, .2, -.7))], hands=[(-.2, -.8, .6), (.2, -.8, .6)])
    add("clap", clap, 0, 1.5)
    def sit(t):
        w = S(T * t); f = [np.array([.17, -.40, an + .01]), np.array([-.20, -.36, an + .01])]; k = max(0, S(T * t)) ** 2; return rg.solve((0, .16, -hip + .13), tilt=.02, spine=(.16, .16, .12), neck=.02, head=.05 + .08 * w, headyaw=.2 * S(T * t + 1), feet=f, knees=(.5, .5),
            arms=[(np.array([.20, -.24, .50]), (1, .3, -.2)), (np.array([-.12, -.22 - .06 * k, .52 + .34 * k]), (-1, .2, -.5))], hands=[(-.2, -.8, -.4), (.5, -.5, .3)])
    add("sit", sit, 0, 5.0)
    return out


KINDS = [dict(gender=1, age=.5, muscle=.86, weight=.42, height=.44, proportions=.62, race=dict(african=.55, caucasian=.35, asian=.10)),
         dict(gender=1, age=.62, muscle=.62, weight=.36, height=.40, proportions=.5, race=dict(african=.42, caucasian=.45, asian=.13)),
         dict(gender=1, age=.74, muscle=.60, weight=.66, height=.46, proportions=.42, race=dict(african=.34, caucasian=.52, asian=.14))]
LODS = (6500, 1700, 330)
if __name__ == "__main__":
    only = int(sys.argv[sys.argv.index("--") + 1]) if "--" in sys.argv else 0
    macro = KINDS[only]; macro.update(cupsize=.5, firmness=.5); b = Body(macro); rg = Rig(b); cl = clips(rg); blob = bytearray(); meta = dict(bones=len(BONES), frames=N, clips=[], lods=[], height=float(b.height))
    def put(a): a = np.ascontiguousarray(a); o = len(blob); blob.extend(a.tobytes()); blob.extend(b"\0" * (-len(blob) % 4)); return [o, int(a.size)]
    conv = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]], float); mats = []
    for n, (M, stride, secs) in cl.items():
        meta["clips"].append(dict(name=n, stride=stride, secs=secs, start=len(mats) * N)); Q = np.zeros_like(M); Q[..., :3] = conv @ M[..., :3] @ conv.T; Q[..., 3] = M[..., 3] @ conv.T; mats.append(Q)
    meta["mats"] = put(np.array(mats, np.float32)); preview = None
    for t in LODS:
        o, idx = assemble(b, t); preview = preview or (o, idx)
        meta["lods"].append(dict(verts=len(o["p"]), p=put(o["p"].astype(np.float32)), n=put((np.clip(o["n"], -1, 1) * 127).round().astype(np.int8).reshape(-1, 3)), uv=put(o["uv"].astype(np.float32)), j=put(o["j"].astype(np.uint8)), w=put((o["w"] * 255).round().astype(np.uint8)), part=put(o["part"].astype(np.uint8)), index=put(idx.astype(np.uint32))))
        print("LOD", t, len(o["p"]), len(idx) // 3)
    out = os.path.join(ROOT, "public", "models"); open(os.path.join(out, "worker%d.bin" % only), "wb").write(blob); json.dump(meta, open(os.path.join(out, "worker%d.json" % only), "w")); print("OCTETS", len(blob))
    if only == 0:                                                               # avant-bras droit pour la vue à la première personne
        sel = (b.w[:, IDX["lowerarm_r"]] + b.w[:, IDX["hand_r"]]) > .5; fs = [(f, u) for f, u in zip(b.faces, b.uvs) if all(sel[i] for i in f)]; ids = sorted({i for f, _ in fs for i in f}); m = {i: k for k, i in enumerate(ids)}
        g = b.grip["_r"]; d = unit(b.head["hand_r"] - b.head["lowerarm_r"]); Rm = align(d, (0, -1, 0)); V = (b.co[ids] - g) @ Rm.T
        for o in list(bpy.data.objects): bpy.data.objects.remove(o)
        bpy.context.view_layer.update()
        a = mesh("arm", V, [tuple(m[i] for i in f) for f, _ in fs], "skin"); uv = a.data.uv_layers.new(name="UVMap")
        for p, (_, u) in zip(a.data.polygons, fs):
            for li, q in zip(p.loop_indices, u): uv.data[li].uv = q
        el = (b.head["lowerarm_r"] - g) @ Rm.T; wr = (b.head["hand_r"] - g) @ Rm.T; path = [wr + (el - wr) * t for t in np.linspace(.42, 1.5, 9)]
        sl = tube("sleeve", path, [.052, .055, .053, .054, .057, .058, .061, .064, .07], "linen", 20); print("BRAS", el, wr); export("arm.glb", [a, sl])
    # planche de contrôle
    reset(); o, idx = preview; x = 0
    for n, (M, _, _) in cl.items():
        for fr in (0, 8):
            p = np.stack([o["p"][:, 0], -o["p"][:, 2], o["p"][:, 1]], 1); q = np.zeros_like(p)
            for k in range(4): m = M[fr][o["j"][:, k]]; q += o["w"][:, k:k + 1] * (np.einsum("nij,nj->ni", m[:, :, :3], p) + m[:, :, 3])
            for pid, mt in ((0, "skin"), (1, "linen"), (2, "hair"), (4, "white"), (5, "gold")):
                if pid == 5 and x > 1: continue
                tr = idx.reshape(-1, 3); tr = tr[o["part"][tr[:, 0]] == pid]; mesh("m", q + np.array([x, 0, 0]), tr, mt)
            x += .95
    shot("worker%d.png" % only, (x / 2 - 4, -17, 3.2), (x / 2 - .4, 0, .85), 38, size=(1700, 420)); shot("worker%d_b.png" % only, (-1.2, -2.0, 1.55), (.3, 0, 1.15), 38, size=(700, 700))
