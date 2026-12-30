import * as THREE from 'three'
import { surface, type Surface } from '../core/shade'
import { T } from '../core/assets'
import { fbm, clamp, lerp } from './noise'

export type P3 = [number, number, number]
export interface Room { name: string; x0: number; x1: number; z0: number; z1: number; y(x: number, z: number): number; h: number | ((x: number, z: number) => number); /** Marge laissée à la caméra autour du passage. */ wide?: number }
export interface Tube { name: string; pts: P3[]; r: number; h: number }
/** Porte dans une paroi : début, fin, bas, haut. */
export type Door = [number, number, number, number]
export interface Lamp { p: THREE.Vector3; c: P3; r: number; lit: boolean }
/** Matières des parois, relevées sur photos. */
export const K = { calcaire: 0, granite: 1, roche: 2, planche: 3, trou: 4, plafondGranite: 5, peint: 6, rampe: 7, tube: 8, solGranite: 9, rouge: 10, enduit: 11, plafondBlanc: 12, solCalcaire: 13, projo: 14, metal: 15, texte: 16, suie: 17 } as const
const STONE = new Set<number>([0, 1, 2, 9, 10, 11, 13, 17])
const WHITE: P3 = [1, .95, .92], COLD: P3 = [.96, 1, 1.09], WARM: P3 = [1, .74, .46]
export const TEINTE = { blanc: WHITE, froid: COLD, chaud: WARM }

/** Assemble des parois éclairées par des lampes fixes, dont la lumière est calculée une fois par sommet. */
export class Mason {
  V: number[] = []; N: number[] = []; U: number[] = []; C: number[] = []; I: number[] = []; lamps: Lamp[] = []; private occ: { a: THREE.Vector3; b: THREE.Vector3; c: THREE.Vector3; d: THREE.Vector3; n: THREE.Vector3; lo: THREE.Vector3; hi: THREE.Vector3 }[] = []; private sd = 0; grain = .55; wob = .035
  private rnd() { this.sd = (this.sd * 16807 + 11) % 2147483647; return (this.sd % 9973) / 9973 }
  /** a, b, c, d dans le sens direct vu de l'intérieur ; u le long de ab, v le long de ad. */
  quad(a: P3, b: P3, c: P3, d: P3, kind: number, both = false, sd = this.rnd()) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), Cc = new THREE.Vector3(...c), D = new THREE.Vector3(...d), n = B.clone().sub(A).cross(D.clone().sub(A)).normalize(), w = Math.max(A.distanceTo(B), D.distanceTo(Cc)), h = Math.max(A.distanceTo(D), B.distanceTo(Cc)), st = STONE.has(kind), g = this.grain, nx = st || kind === 12 || kind === 5 || kind === 3 ? Math.max(1, Math.ceil(w / g)) : 1, ny = st || kind === 12 || kind === 5 ? Math.max(1, Math.ceil(h / g)) : 1, base = this.V.length / 3, p = new THREE.Vector3(), q = new THREE.Vector3()
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const u = i / nx, v = j / ny; p.lerpVectors(A, B, u); q.lerpVectors(D, Cc, u); p.lerp(q, v); if (st && this.wob) { const k = this.wob, f = 1.7; p.set(p.x + (fbm(p.y * f + p.z * .9, p.z * f + 3, 2) - .5) * k, p.y + (fbm(p.x * f + 7, p.z * f, 2) - .5) * k * .5, p.z + (fbm(p.x * f, p.y * f + 5, 2) - .5) * k) } this.V.push(p.x, p.y, p.z); this.N.push(n.x, n.y, n.z); this.U.push(u * w, v * h); this.C.push(kind + (both ? 20 : 0), w, h, sd) }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = base + j * (nx + 1) + i; this.I.push(k, k + 1, k + nx + 2, k, k + nx + 2, k + nx + 1) }
    if (w * h > .12 && Math.min(w, h) > .12) { const lo = A.clone().min(B).min(Cc).min(D), hi = A.clone().max(B).max(Cc).max(D); this.occ.push({ a: A, b: B, c: Cc, d: D, n, lo, hi }) }
  }
  /** Couloir le long de z, section rectangulaire. */
  hall(x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, h: number, kind: number, o: { floor?: number | false; ceil?: number | false } = {}) {
    if (o.floor !== false) this.quad([x0, y0, z0], [x0, y1, z1], [x1, y1, z1], [x1, y0, z0], o.floor ?? kind); if (o.ceil !== false) this.quad([x1, y0 + h, z0], [x1, y1 + h, z1], [x0, y1 + h, z1], [x0, y0 + h, z0], o.ceil ?? kind)
    this.quad([x0, y1, z1], [x0, y0, z0], [x0, y0 + h, z0], [x0, y1 + h, z1], kind); this.quad([x1, y0, z0], [x1, y1, z1], [x1, y1 + h, z1], [x1, y0 + h, z0], kind)
  }
  /** Paroi en z constant, percée d'une porte [x0, x1, y0, y1]. */
  wallZ(x0: number, x1: number, y0: number, y1: number, z: number, face: number, kind: number, door?: [number, number, number, number]) {
    const q = (a: number, b: number, c: number, d: number) => { if (b - a < .01 || d - c < .01) return; face > 0 ? this.quad([a, c, z], [b, c, z], [b, d, z], [a, d, z], kind) : this.quad([b, c, z], [a, c, z], [a, d, z], [b, d, z], kind) }
    if (!door) return q(x0, x1, y0, y1); const [dx0, dx1, dy0, dy1] = door; q(x0, dx0, y0, y1); q(dx1, x1, y0, y1); q(dx0, dx1, dy1, y1); q(dx0, dx1, y0, dy0)
  }
  /** Comme quad, mais tourné vers le point donné. */
  face(a: P3, b: P3, c: P3, d: P3, kind: number, inn: P3, sd?: number) { const A = new THREE.Vector3(...a), n = new THREE.Vector3(...b).sub(A).cross(new THREE.Vector3(...d).sub(A)); if (n.dot(new THREE.Vector3(...inn).sub(A)) >= 0) this.quad(a, b, c, d, kind, false, sd); else this.quad(b, a, d, c, kind, false, sd) }
  /** Chambre en encorbellement. L'axe long est z, ou x si `turn` ; les portes sont dans les murs de bout, ou dans le long mur bas. */
  corbel(o: { x0: number; x1: number; z0: number; z1: number; y: number; h: number; start: number; n: number; step: number; kind: number; floor: number | false; turn?: boolean; ends?: [Door?, Door?]; low?: [Door?, Door?] }) {
    const t = !!o.turn, [a0, a1, b0, b1] = t ? [o.z0, o.z1, o.x0, o.x1] : [o.x0, o.x1, o.z0, o.z1], P = (a: number, y: number, b: number): P3 => t ? [b, y, a] : [a, y, b], mid = P((a0 + a1) / 2, o.y + o.h * .4, (b0 + b1) / 2), rise = (o.h - o.start) / o.n, k = o.kind
    const pan = (f: (u: number, y: number) => P3, u0: number, u1: number, y0: number, y1: number, d?: Door) => { const q = (p: number, r: number, s: number, v: number) => { if (r - p > .01 && v - s > .01) this.face(f(p, s), f(r, s), f(r, v), f(p, v), k, mid) }; if (!d || d[3] <= y0 || d[2] >= y1) return q(u0, u1, y0, y1); const lo = Math.max(d[2], y0), hi = Math.min(d[3], y1); q(u0, d[0], y0, y1); q(d[1], u1, y0, y1); q(d[0], d[1], hi, y1); q(d[0], d[1], y0, lo) }
    if (o.floor !== false) this.face(P(a0, o.y, b0), P(a0, o.y, b1), P(a1, o.y, b1), P(a1, o.y, b0), o.floor, mid)
    for (const s of [0, 1]) { const sg = s ? -1 : 1, base = s ? a1 : a0; pan((u, y) => P(base, y, u), b0, b1, o.y, o.y + o.start, o.low?.[s]); for (let i = 0; i < o.n; i++) { const xa = base + sg * o.step * i, xb = xa + sg * o.step, y = o.y + o.start + i * rise; this.face(P(xa, y, b0), P(xa, y, b1), P(xb, y, b1), P(xb, y, b0), k, mid); pan((u, v) => P(xb, v, u), b0, b1, y, y + rise) } }
    for (const s of [0, 1]) { const b = s ? b1 : b0, f = (u: number, y: number) => P(u, y, b); pan(f, a0, a1, o.y, o.y + o.start, o.ends?.[s]); for (let i = 0; i < o.n; i++) { const d = o.step * (i + 1), y = o.y + o.start + i * rise; pan(f, a0 + d, a1 - d, y, y + rise, o.ends?.[s]) } }
    const d = o.step * o.n; this.face(P(a0 + d, o.y + o.h, b0), P(a0 + d, o.y + o.h, b1), P(a1 - d, o.y + o.h, b1), P(a1 - d, o.y + o.h, b0), k, mid)
  }
  wallX(z0: number, z1: number, y0: number, y1: number, x: number, face: number, kind: number) { face > 0 ? this.quad([x, y0, z1], [x, y0, z0], [x, y1, z0], [x, y1, z1], kind) : this.quad([x, y0, z0], [x, y0, z1], [x, y1, z1], [x, y1, z0], kind) }
  /** Bloc orienté : centre, demi-tailles, rotation. */
  slab(c: P3, h: P3, kind: number, rot: P3 = [0, 0, 0]) {
    const M = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot, 'YXZ')).setPosition(...c), v = (x: number, y: number, z: number): P3 => new THREE.Vector3(x * h[0], y * h[1], z * h[2]).applyMatrix4(M).toArray() as P3, s = this.rnd()
    const F: [P3, P3, P3, P3][] = [[v(-1, -1, 1), v(1, -1, 1), v(1, 1, 1), v(-1, 1, 1)], [v(1, -1, -1), v(-1, -1, -1), v(-1, 1, -1), v(1, 1, -1)], [v(1, -1, 1), v(1, -1, -1), v(1, 1, -1), v(1, 1, 1)], [v(-1, -1, -1), v(-1, -1, 1), v(-1, 1, 1), v(-1, 1, -1)], [v(-1, 1, 1), v(1, 1, 1), v(1, 1, -1), v(-1, 1, -1)], [v(-1, -1, -1), v(1, -1, -1), v(1, -1, 1), v(-1, -1, 1)]]
    for (const f of F) this.quad(...f, kind, true, s)
  }
  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, kind: number) { this.slab([(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2], kind) }
  /** Barre ronde entre deux points. */
  bar(a: P3, b: P3, r: number, kind: number, sides = 6) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length(); d.normalize(); const u = new THREE.Vector3(.31, .77, .55).cross(d).normalize(), v = d.clone().cross(u), n = Math.max(1, Math.ceil(L / 2)), base = this.V.length / 3
    for (let i = 0; i <= n; i++) for (let k = 0; k <= sides; k++) { const t = k / sides * Math.PI * 2, m = u.clone().multiplyScalar(Math.cos(t)).addScaledVector(v, Math.sin(t)), p = A.clone().addScaledVector(d, L * i / n).addScaledVector(m, r); this.V.push(p.x, p.y, p.z); this.N.push(m.x, m.y, m.z); this.U.push(L * i / n, k / sides * r * 6.3); this.C.push(kind, L, r * 6.3, .5) }
    for (let i = 0; i < n; i++) for (let k = 0; k < sides; k++) { const q = base + i * (sides + 1) + k; this.I.push(q, q + 1, q + sides + 2, q, q + sides + 2, q + sides + 1) }
  }
  /** Couloir aux angles usés et arrondis, le long de z. */
  worn(x: number, w: number, z0: number, z1: number, y0: number, y1: number, h: number, kind: number, corner = .30) {
    const S: [number, number][] = [[-w, 0]]; for (let i = 0; i <= 5; i++) { const a = i / 5 * Math.PI / 2; S.push([-w + corner - corner * Math.cos(a), h - corner + corner * Math.sin(a)]) } for (let i = 5; i >= 0; i--) { const a = i / 5 * Math.PI / 2; S.push([w - corner + corner * Math.cos(a), h - corner + corner * Math.sin(a)]) } S.push([w, 0])
    for (let i = 0; i < S.length - 1; i++) { const [xa, ya] = S[i], [xb, yb] = S[i + 1]; this.quad([x + xa, y1 + ya, z1], [x + xa, y0 + ya, z0], [x + xb, y0 + yb, z0], [x + xb, y1 + yb, z1], kind, false, .37) }
  }
  /** Encadrement de pierre d'une entrée percée dans la face nord. */
  porch(x: number, y: number, z: number, w: number, h: number, kind: number) { for (const s of [-1, 1]) this.box(Math.min(x + s * w, x + s * 1.9), Math.max(x + s * w, x + s * 1.9), y - .6, y + h, z, z + 2.4, kind); this.box(x - 1.9, x + 1.9, y + h, y + h + .75, z + .1, z + 2.9, kind); this.box(x - 1.3, x + 1.3, y + h + .75, y + h + 1.35, z + .8, z + 3.4, kind) }
  /** Éboulis : rochers irréguliers. */
  rock(c: P3, s: number, kind: number = K.roche) {
    const g = new THREE.IcosahedronGeometry(1, 1), a = g.attributes.position, sd = this.rnd() * 50, base = this.V.length / 3, v = new THREE.Vector3(), k = [.75 + this.rnd() * .6, .55 + this.rnd() * .5, .75 + this.rnd() * .6], R = new THREE.Euler(this.rnd() * 6, this.rnd() * 6, this.rnd() * 6)
    for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i); const f = .72 + .6 * fbm(v.x * 1.4 + sd, v.y * 1.4 + v.z * 1.1, 2); v.set(Math.round(v.x * f * 2.2) / 2.2 * .5 + v.x * f * .5, v.y * f, Math.round(v.z * f * 2.2) / 2.2 * .5 + v.z * f * .5).multiply(new THREE.Vector3(...k)).applyEuler(R).multiplyScalar(s); a.setXYZ(i, v.x, v.y, v.z) } g.computeVertexNormals()
    for (let i = 0; i < a.count; i++) { this.V.push(a.getX(i) + c[0], a.getY(i) + c[1], a.getZ(i) + c[2]); this.N.push(g.attributes.normal.getX(i), g.attributes.normal.getY(i), g.attributes.normal.getZ(i)); this.U.push(a.getX(i), a.getY(i)); this.C.push(kind, 2, 2, sd % 1); this.I.push(base + i) }
  }
  /** Passerelle de bois à tasseaux ; y(z) donne le sol. */
  ramp(x0: number, x1: number, z0: number, z1: number, y: (z: number) => number, step = .34) {
    const n = Math.max(2, Math.round((x1 - x0) / .17)); for (let i = 0; i < n; i++) { const a = lerp(x0, x1, i / n) + .003, b = lerp(x0, x1, (i + 1) / n) - .003; this.quad([a, y(z0) + .028, z0], [a, y(z1) + .028, z1], [b, y(z1) + .028, z1], [b, y(z0) + .028, z0], K.planche) }
    this.quad([x0, y(z1), z1], [x0, y(z0), z0], [x0, y(z0) + .03, z0], [x0, y(z1) + .03, z1], K.planche); this.quad([x1, y(z0), z0], [x1, y(z1), z1], [x1, y(z1) + .03, z1], [x1, y(z0) + .03, z0], K.planche); const m = Math.floor(Math.abs(z1 - z0) / step), sl = Math.atan2(y(z1) - y(z0), z1 - z0); for (let i = 0; i < m; i++) { const z = lerp(z0, z1, (i + .5) / m); this.slab([(x0 + x1) / 2, y(z) + .045, z], [(x1 - x0) / 2 - .02, .018, .024], K.planche, [-sl, 0, 0]) }
  }
  /** Main courante de bois sur montants peints. */
  rail(x: number, z0: number, z1: number, y: (z: number) => number, h = .92, every = 1.7, foot?: (z: number) => P3) {
    const n = Math.max(1, Math.round(Math.abs(z1 - z0) / every)); this.bar([x, y(z0) + h, z0], [x, y(z1) + h, z1], .034, K.rampe, 8); for (let i = 0; i <= n; i++) { const z = lerp(z0, z1, i / n); this.bar(foot ? foot(z) : [x, y(z), z], [x, y(z) + h, z], .017, K.peint) }
  }
  lamp(p: P3, power: number, r: number, c: P3 = WHITE, lit = false) { this.lamps.push({ p: new THREE.Vector3(...p), c: c.map(v => v * power) as P3, r, lit }) }
  /** Projecteur posé au sol, tourné vers une paroi. */
  flood(p: P3, power = 5, r = 11, yaw = 0, lit = false, c: P3 = WHITE) { this.slab([p[0], p[1] + .07, p[2]], [.10, .065, .055], K.metal, [0, yaw, 0]); this.slab([p[0], p[1] + .145, p[2]], [.085, .010, .045], lit ? K.projo : K.tube, [0, yaw, 0]); this.lamp([p[0], p[1] + .24, p[2]], power, r, c, lit) }
  /** Tube fluorescent sur sa réglette. */
  neon(a: P3, b: P3, power = 5, r = 11, c: P3 = COLD, back: P3 = [0, .045, 0]) { this.bar(a, b, .019, K.tube); const m = [0, 1, 2].map(i => (a[i] + b[i]) / 2) as P3, A = a.map((v, i) => v + back[i]) as P3, B = b.map((v, i) => v + back[i]) as P3; this.bar(A, B, .028, K.peint); this.lamp([m[0] - back[0] * 2.4, m[1] - back[1] * 2.4, m[2] - back[2] * 2.4], power, r, c) }

  /** Lumière des lampes en chaque sommet : directe avec ombres, puis rebond doux. */
  bake(V: ArrayLike<number>, N: ArrayLike<number>) {
    const n = V.length / 3, E = new Float32Array(n * 4), D = new Float32Array(n * 3), lx = new Float32Array(n)
    for (const l of this.lamps) {
      const L = l.p, r2 = l.r * l.r, cand = this.occ.filter(q => Math.max(q.lo.x - L.x, L.x - q.hi.x, 0) ** 2 + Math.max(q.lo.y - L.y, L.y - q.hi.y, 0) ** 2 + Math.max(q.lo.z - L.z, L.z - q.hi.z, 0) ** 2 < r2).map(q => { const e = (a: THREE.Vector3, b: THREE.Vector3) => { const m = q.n.clone().cross(b.clone().sub(a)); return [m.x, m.y, m.z, -m.dot(a)] }; return { n: q.n, k: q.n.dot(q.a), s: q.n.dot(L) - q.n.dot(q.a), e: [e(q.a, q.b), e(q.b, q.c), e(q.c, q.d), e(q.d, q.a)] } })
      const lum = l.c[0] * .3 + l.c[1] * .6 + l.c[2] * .1
      for (let i = 0; i < n; i++) {
        const nx = N[i * 3], ny = N[i * 3 + 1], nz = N[i * 3 + 2], x = V[i * 3] + nx * .06, y = V[i * 3 + 1] + ny * .06, z = V[i * 3 + 2] + nz * .06, dx = L.x - x, dy = L.y - y, dz = L.z - z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > r2) continue
        const d = Math.sqrt(d2), win = clamp(1 - (d2 / r2) ** 2, 0, 1) ** 2; let vis = 1
        for (const q of cand) { const t0 = q.n.x * x + q.n.y * y + q.n.z * z - q.k; if (t0 * q.s >= 0 || Math.abs(t0) < .02 || Math.abs(q.s) < .02) continue; const t = t0 / (t0 - q.s), px = x + dx * t, py = y + dy * t, pz = z + dz * t; let inn = true; for (const e of q.e) if (e[0] * px + e[1] * py + e[2] * pz + e[3] < 0) { inn = false; break } if (inn) { vis = 0; break } }
        const nl = (nx * dx + ny * dy + nz * dz) / d, dir = vis * Math.max(0, nl) * win / (d2 + .35), amb = (vis ? .16 : .035) * win / (d2 * .12 + 1.6), e = dir + amb
        if (l.lit) E[i * 4 + 3] += e * lum; else { E[i * 4] += e * l.c[0]; E[i * 4 + 1] += e * l.c[1]; E[i * 4 + 2] += e * l.c[2] } const w = dir * lum; D[i * 3] += dx / d * w; D[i * 3 + 1] += dy / d * w; D[i * 3 + 2] += dz / d * w; lx[i] += e * lum
      }
    }
    for (let i = 0; i < n; i++) { const k = 1 / Math.max(lx[i], 1e-5); D[i * 3] *= k; D[i * 3 + 1] *= k; D[i * 3 + 2] *= k } return { E, D }
  }
  static geometry(v: ArrayLike<number>, n: ArrayLike<number>, u: number[], c: number[], i: number[], b: { E: Float32Array; D: Float32Array }) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(v), 3)); g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(n), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(u), 2)); g.setAttribute('tint', new THREE.BufferAttribute(new Float32Array(c), 4)); g.setAttribute('bk', new THREE.BufferAttribute(b.E, 4)); g.setAttribute('bd', new THREE.BufferAttribute(b.D, 3)); g.setIndex(i); return g
  }
  mesh(mat: Surface) { const m = new THREE.Mesh(Mason.geometry(this.V, this.N, this.U, this.C, this.I, this.bake(this.V, this.N)), mat); m.frustumCulled = false; m.layers.enable(1); return m }
}

/** Inscriptions peintes, une par ligne de la planche. */
function writings() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d')!; g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 512); g.fillStyle = g.strokeStyle = '#fff'; g.textBaseline = 'middle'; g.textAlign = 'center'
  g.font = '62px "IM Fell DW Pica"'; g.fillText('Scoperta da G. Belzoni. 2. Mar. 1818.', 512, 66); g.lineWidth = 4; g.strokeRect(14, 10, 996, 108); g.font = '96px "IM Fell DW Pica SC"'; g.fillText('GLIDDON', 512, 196); g.fillText('PERRING  1839', 512, 324); g.font = '54px "IM Fell DW Pica"'; g.fillText('MOORE  1826      TUCKER', 512, 450)
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t
}
let shared: { lim: Surface; lit: { value: number }; door: { value: THREE.Vector3 } } | null = null
const HEAD = 'uniform sampler2D limM, limN, graM, graN, wooM, insT; uniform float uLit; varying vec4 vBk; varying vec3 vBd;'
export const BAKED = {
  vertHead: 'attribute vec4 bk; attribute vec3 bd; varying vec4 vBk; varying vec3 vBd;', vert: 'vBk=bk; vBd=bd;', head: HEAD,
  /** Applique la lumière cuite, avec le relief de la matière. */
  end: `{ float on=smoothstep(vP.z-5.,vP.z+1.5,uLit); vec3 E=vBk.rgb+vec3(1.02,.96,.92)*vBk.a*on; float dl=length(vBd); vec3 L=vBd/max(dl,1e-4); float f=dot(N,L), k=clamp(max(dot(s.N,L),0.)/max(f,.14),0.,2.6); s.emi+=s.alb*E*mix(1.,k,clamp(dl,0.,1.)*.85)*mix(.5,1.,s.ao); vec3 Vv=normalize(cameraPosition-vP), Hh=normalize(L+Vv); s.emi+=E*dl*pow(max(dot(s.N,Hh),0.),mix(60.,6.,s.rough))*(1.-s.rough)*.16; }`,
}
/** Matière unique des intérieurs. */
export function masonry(cut: { head: string; test: string }) {
  if (shared) return shared; const lit = { value: 9 }, door = { value: new THREE.Vector3() }
  const uniforms = { limM: { value: T.limestone.map }, limN: { value: T.limestone.nrm }, graM: { value: T.granite.map }, graN: { value: T.granite.nrm }, wooM: { value: T.wood.map }, insT: { value: writings() }, uLit: lit, uDoor: door }
  const lim = surface({ defines: { TINT: 1, BAKED: 1 }, side: THREE.DoubleSide, uniforms, vertHead: BAKED.vertHead, vert: BAKED.vert, fragHead: HEAD + 'uniform vec3 uDoor;' + cut.head + `bool cutTube(vec3 p, vec3 n){ return ${cut.test}; }`, frag: `
    int kd=int(mod(vTint.x+.5,20.)); bool both=vTint.x>19.5; vec2 q=vUv; float W0=vTint.y, H0=vTint.z, sd=vTint.w, D=length(vP-cameraPosition); vec3 wp=vP; if(cutTube(vP,N)) discard;
    vec2 tuv=abs(N.y)>.75?wp.xz:abs(N.x)>abs(N.z)?wp.zy:wp.xy; vec4 nz=texture2D(uNoise,tuv*.13), n2=texture2D(uNoise,tuv*.031+.3), n3=texture2D(uNoise,tuv*.62+.7);
    float e=min(q.y,H0-q.y); if(both) e=min(e,min(q.x,W0-q.x)); s.ao=mix(mix(1.,.42,smoothstep(.16,.6,H0)),1.,smoothstep(-.02,min(.45,H0*.42),e)); float pat=nz.r*.55+n3.g*.28+n2.b*.35;
    if(kd==4){ s.alb=vec3(.006); s.rough=1.; }
    else if(kd==8||kd==14){ float on=kd==14?smoothstep(vP.z-5.,vP.z+1.5,uLit):1.; s.alb=vec3(.7); s.emi=vec3(8.,7.6,6.8)*on; }
    else if(kd==6){ s.alb=vec3(.56,.52,.43)*(.72+.45*n3.r); s.rough=.5; }
    else if(kd==15){ s.alb=vec3(.05,.05,.05); s.rough=.5; }
    else if(kd==7){ vec3 t=texture2D(wooM,q.yx*vec2(3.,.7)).rgb; float l=dot(t,vec3(.33)); s.alb=l*vec3(1.0,.55,.30)*(.7+.5*nz.r); s.rough=.36; }
    else if(kd==3){ vec3 t=texture2D(wooM,(W0>H0?q.yx:q.xy)*vec2(1.3,.8)+sd).rgb; float l=dot(t,vec3(.33)); vec3 du=vec3(.43,.395,.35); s.alb=mix(l*vec3(1.22,1.02,.82)*(.75+.45*sd),du*(.75+.4*n3.r),smoothstep(.28,.72,nz.g*.55+n3.b*.45)*.8); s.rough=.85; s.ao=1.; }
    else if(kd==2){ vec3 t=texture2D(limM,tuv*.42).rgb; vec4 b=texture2D(limN,tuv*.42), b2=texture2D(limN,tuv*.12); float l=dot(t,vec3(.3,.6,.1)); s.alb=l*mix(vec3(1.05,.93,.76),vec3(.60,.58,.56),smoothstep(.45,.70,n2.r*.6+nz.b*.4))*(.72+.5*nz.r); s.N=bump(N,tuv,((b.xy*2.-1.)*1.2+(b2.xy*2.-1.)*1.2)); s.rough=.95; s.ao*=mix(.6,1.,nz.g); }
    else if(kd==1||kd==5||kd==9){ bool fl=kd==9; float rh=kd==5?99.:fl?1.25:1.168, row=floor(q.y/rh+.001), len=kd==5?99.:fl?1.9+1.3*hash1(row+sd*3.):2.4+2.2*hash1(row+sd*7.), ox=hash1(row*3.+sd*11.)*3., cx=floor((q.x+ox)/len); vec2 f=vec2(fract((q.x+ox)/len)*len,fract(q.y/rh)*rh), dd=min(f,vec2(len,rh)-f); if(kd==5||both) dd=min(q,vec2(W0,H0)-q); float g=min(dd.x,dd.y)+(n3.r-.5)*.012, bh=hash1(cx*3.1+row*17.+sd*41.);
      float j=smoothstep(.0,(fl?.013:.005)+D*.0009,g); vec3 t=texture2D(graM,tuv*2.9+bh).rgb; vec4 b=texture2D(graN,tuv*2.9+bh); float gl=dot(t,vec3(.33)); gl=gl*.62+.20; vec3 c=fl?vec3(.62,.55,.50):vec3(.40,.325,.285); s.alb=gl*c*(.78+.36*bh)*(.62+.62*nz.r); if(!fl) s.alb*=mix(1.,.62,smoothstep(.45,.72,n2.r)); s.alb=mix(mix(vec3(.36,.32,.28),vec3(.52,.48,.42),n3.r)*(fl?1.:.45),s.alb,mix(1.,j,smoothstep(.25,.55,n3.g+(fl?.25:.1)))); if(fl) s.alb=mix(s.alb,vec3(.40,.36,.31),smoothstep(.42,.68,pat)*.6); s.N=bump(N,q,(b.xy*2.-1.)*.30+(nz.gb-.5)*.16); s.rough=mix(.42,.66,nz.g)+(fl?.2:0.); }
    else if(kd==12){ float g=min(fract(q.x/1.35)*1.35,1.35-fract(q.x/1.35)*1.35); vec4 b=texture2D(limN,tuv*.3); s.alb=vec3(.60,.585,.55)*(.86+.2*nz.r)*mix(.72,1.,smoothstep(.0,.012+D*.001,g)); s.alb=mix(s.alb,vec3(.42,.36,.27),smoothstep(.62,.80,pat)*.6); s.N=bump(N,q,(b.xy*2.-1.)*.22); s.rough=.9; }
    else if(kd==11||kd==16){ vec3 t=texture2D(limM,tuv*.25+sd).rgb; vec4 b=texture2D(limN,tuv*.25+sd), b2=texture2D(limN,tuv*.9); float l=dot(t,vec3(.3,.6,.1)); float band=texture2D(uNoise,vec2(tuv.x*.018,tuv.y*.17)).r; s.alb=(l*.55+.22)*mix(vec3(.92,.79,.60),vec3(.74,.60,.42),smoothstep(.35,.65,band*.6+nz.g*.4))*(.78+.38*nz.r); s.alb=mix(s.alb,vec3(.56,.50,.41),smoothstep(.50,.68,pat+(n3.r-.5)*.2)*.4); s.N=bump(N,tuv,(b.xy*2.-1.)*.5+(b2.xy*2.-1.)*.28); s.rough=.9; if(kd==16){ float r0=floor(sd*4.); float ink=texture2D(insT,vec2(q.x/W0,1.-(r0+1.-q.y/H0)/4.)).r; ink*=smoothstep(.18,.42,n3.r+nz.g*.35); if(ink<.04) discard; s.alb=mix(s.alb,vec3(.055,.045,.04),ink*.9); } else s.ao=1.-(1.-s.ao)*.6; }
    else { bool rg=kd==10, fl=kd==13; float rh=H0<2.?H0*1.001:fl?1.1:rg?.92:1.05, row=floor(q.y/rh+.001), len=(rg?1.5:1.25)+1.0*hash1(row+sd*5.), ox=hash1(row*3.+sd*11.)*3., cx=floor((q.x+ox)/len); vec2 f=vec2(fract((q.x+ox)/len)*len,fract(q.y/rh)*rh), dd=min(f,vec2(len,rh)-f); if(both) dd=min(q,vec2(W0,H0)-q); if(H0<.3&&!both) dd.y=9.; float g=min(dd.x,dd.y)+(n3.r-.5)*.022, bh=hash1(cx*3.1+row*17.+sd*41.);
      float j=smoothstep(.003,.013+D*.0016,g), chip=(1.-smoothstep(.0,.07,g))*smoothstep(.5,.64,n3.b); vec4 t4=texture2D(limM,tuv*.33+bh); vec3 t=t4.rgb; s.ao*=mix(1.,t4.a,.7); vec4 b=texture2D(limN,tuv*.33+bh), b2=texture2D(limN,tuv*1.3); float l=dot(t,vec3(.3,.6,.1));
      if(rg){ float str=texture2D(uNoise,vec2(tuv.x*.05,tuv.y*1.4)).g; vec3 c=mix(vec3(.86,.67,.56),vec3(.56,.465,.41),smoothstep(.34,.66,n2.r*.5+nz.b*.5)); if(N.y<-.7) c=vec3(1.02,.84,.66); s.alb=(l*.7+.12)*c*(.70+.45*str)*(.84+.22*bh)*mix(1.,.55,smoothstep(4.,13.,mod(vP.y+200.,200.))*smoothstep(.3,.6,nz.r)); s.alb=mix(s.alb,vec3(.52,.455,.40),smoothstep(.52,.70,pat+(n3.r-.5)*.24)*.5); }
      else { float salt=smoothstep(.50,.60,pat+(n3.r-.5)*.26+(n3.b-.5)*.12)*(.6+.4*n3.g), soot=smoothstep(.44,.66,n2.r*.62+nz.b*.38); if(kd==17) soot=mix(soot,1.25,.8); vec3 c=mix(vec3(.95,.84,.71),vec3(.52,.415,.325),soot*(fl?.35:.85)); s.alb=(l*.7+.12)*c*(.80+.26*bh)*(.76+.42*nz.r); s.alb=mix(s.alb,vec3(.60,.565,.515)*(.80+.34*n3.r),salt*(fl?.55:.88)); }
      s.alb=mix(s.alb,vec3(.56,.50,.42),chip*.7); s.alb*=mix(.36,1.,j); s.N=bump(N,q,(b.xy*2.-1.)*(fl?.8:.62)+(b2.xy*2.-1.)*.35+(nz.gb-.5)*.22+(D<9.?ciseau(q+cx*3.,sd)*.14*(1.-smoothstep(4.,9.,D)):vec2(0.))); s.rough=.9; if(both) s.ao=1.; }
    if(uInside<.5) s.ao*=exp(-max(vP.z-uDoor.z-.3,0.)*.45);
    ` + BAKED.end })
  shared = { lim, lit, door }; return shared
}
