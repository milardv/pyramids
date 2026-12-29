import * as THREE from 'three'
import type { Pyramid } from './pyramid'
import type { World } from './world'
import { clamp, lerp } from './noise'

/** Pourquoi une face ne se grimpe pas. */
export type Refus = 'lisse' | 'friable'
/** Escalade des pyramides : on monte d'assise en assise, comme sur un escalier de géant. */
export class Grimpe {
  private q: Pyramid; private k = 0; private x: boolean; private s: number; private u = 0; private t = 1; private T = .3; private a = new THREE.Vector3(); private b = new THREE.Vector3(); private dernier = false
  constructor(q: Pyramid, p: THREE.Vector3) {
    this.q = q; const dx = p.x - q.spec.x, dz = p.z - q.spec.z, [hx, hz] = q.half(Math.max(0, p.y - q.spec.y)); this.x = Math.abs(dx) - hx > Math.abs(dz) - hz; this.s = Math.sign(this.x ? dx : dz) || 1; this.u = this.x ? dz : dx; const y = p.y - q.spec.y; while (this.k < this.haut - 1 && q.rows[this.k + 1] < y + .35) this.k++; this.a.copy(p); this.vers(p)
  }
  /** Vérifie qu'une face se grimpe : à nu, et assez solide. */
  static refus(q: Pyramid, y: number): Refus | null { const s = q.state; if (q.spec.id === 'djoser') return 'friable'; return s.cased[1] > .5 && y >= s.cased[0] - 1.5 ? 'lisse' : null }
  /** Rang de la dernière assise posée. */
  private get haut() { const L = this.q.state.level; let n = 0; while (n < this.q.rows.length - 2 && this.q.rows[n + 1] < L - .3) n++; return n }
  get id() { return this.q.spec.id }
  get altitude() { return Math.max(0, this.a.y + (this.b.y - this.a.y) * this.t - this.q.spec.y) }
  /** Bord extérieur d'une assise. */
  private bord(k: number) { const r = this.q.rows, [a, b] = this.q.half(Math.min(r[k + 1], this.q.state.level) - .02); return this.x ? a : b }
  private poser(k: number, o: THREE.Vector3) { const r = this.q.rows, s = this.q.spec, d = lerp(this.bord(k), this.bord(Math.min(k + 1, r.length - 2)), .42), v = this.s * d, m = Math.max(0, (this.x ? this.q.half(r[k])[1] : this.q.half(r[k])[0]) - .7); this.u = clamp(this.u, -m, m); return this.x ? o.set(s.x + v, s.y + r[k + 1], s.z + this.u) : o.set(s.x + this.u, s.y + r[k + 1], s.z + v) }
  private vers(p: THREE.Vector3, T = .32) { this.a.copy(p); this.poser(this.k, this.b); this.t = 0; this.T = T }
  /** Direction qui s'éloigne de la face. */
  get dehors() { return this.x ? new THREE.Vector3(this.s, 0, 0) : new THREE.Vector3(0, 0, this.s) }
  get saut() { return this.t < 1 }
  /** Avance d'une image. Renvoie « sommet » ou « sol » quand on quitte la face. `mx, mz` : direction voulue, dans le monde. */
  pas(dt: number, p: THREE.Vector3, mx: number, mz: number, vite: boolean, onPas: () => void): 'sommet' | 'sol' | null {
    if (this.t < 1) { this.t = Math.min(1, this.t + dt / this.T); const k = this.t, e = k * k * (3 - 2 * k); p.lerpVectors(this.a, this.b, e); p.y = lerp(this.a.y, this.b.y, Math.min(1, k * 1.35)) + Math.sin(Math.PI * k) * .16; if (this.t === 1) { p.copy(this.b); onPas(); if (this.dernier) return 'sommet' } return null }
    const n = this.dehors, into = -(mx * n.x + mz * n.z), side = this.x ? mz : mx; if (Math.abs(side) > .3 && Math.abs(into) < .75) { this.u += side * dt * (vite ? 3.4 : 2.2); this.poser(this.k, p) }
    const y = this.q.rows[Math.min(this.k + 2, this.q.rows.length - 1)]; if (into > .4) { if (this.k >= this.haut) { const s = this.q.spec, L = s.y + this.q.state.level, [a, b] = this.q.half(this.q.state.level - .02), i = Math.max(0, (this.x ? a : b) - 1.4), m = Math.max(0, (this.x ? b : a) - 1.4); this.u = clamp(this.u, -m, m); this.a.copy(p); this.b.set(s.x + (this.x ? this.s * i : this.u), L, s.z + (this.x ? this.u : this.s * i)); this.t = 0; this.T = .4; this.dernier = true } else if (!Grimpe.refus(this.q, y)) { this.k++; this.vers(p, vite ? .25 : .34) } else this.bute = true }
    else if (into < -.4) { if (this.k === 0) return 'sol'; this.k--; this.vers(p, vite ? .2 : .28) } return null
  }
  /** On a touché une limite : la pierre lisse. */
  bute = false
}
/** Rebord à hauteur de bras devant le visiteur, s'il y en a un. */
export function rebord(w: World, p: THREE.Vector3, dx: number, dz: number): THREE.Vector3 | null {
  for (const d of [.55, .8, 1.05]) { const x = p.x + dx * d, z = p.z + dz * d, h = w.decor.rebord(x, z, p.y); if (h !== null) { const o = new THREE.Vector3(x + dx * .35, h, z + dz * .35); if (w.decor.rebord(o.x, o.z, p.y) === null) o.set(x, h, z); return o } } return null
}
