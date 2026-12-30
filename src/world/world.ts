import * as THREE from 'three'
import { G } from '../core/shade'
import { T } from '../core/assets'
import type { View } from '../core/view'
import { Terrain } from './terrain'
import { makeSky, ciel, epoque, MOODS, applyMood, currentMood, mixMood, type Mood } from './sky'
import { SITES, stateOf, type Site, type SiteId, type Stop, type PyrState } from './sites'
import { Pyramid } from './pyramid'
import { Crowd } from './crowd'
import { Works } from './works'
import { Decor } from './decor'
import { lerp, smooth } from './noise'

/** Un site et une époque : relief, pyramides, chantier, décor, lumière. */
export class World {
  terrain = new Terrain(); sky = makeSky(); crowd = new Crowd(); works: Works; decor: Decor
  site: Site = SITES.gizeh; stop: Stop = SITES.gizeh.stops[6]; pyramids: Pyramid[] = []
  private all = new Map<SiteId, Pyramid[]>(); outdoor = new THREE.Group()
  constructor(readonly view: View) {
    G.uNoise.value = T.noise; this.works = new Works(this); this.decor = new Decor(this)
    this.outdoor.add(this.terrain.mesh, this.sky, this.crowd.group, this.works.group, this.decor.group); view.scene.add(this.outdoor); view.avant = () => ciel.capter(view.renderer, this.sky)
  }
  build(id: SiteId) { let l = this.all.get(id); if (!l) { l = SITES[id].pyramids.map(p => new Pyramid(p)); this.all.set(id, l) } return l }
  /** Installe un site à une époque, sans transition. */
  set(id: SiteId, stop: Stop, mood?: Mood) {
    const change = this.site.id !== id || !this.pyramids.length; const site = this.site = SITES[id]
    if (change) { this.pyramids.forEach(p => this.outdoor.remove(p.group)); this.pyramids = this.build(id); this.pyramids.forEach(p => this.outdoor.add(p.group)) }
    this.stop = stop; epoque.value = stop.past ? 1 : 0; this.terrain.set(site, stop.past); this.pyramids.forEach(p => p.set(stateOf(p.spec, stop))); applyMood(mood ?? MOODS[stop.mood], this.view); this.shadows(); this.decor.set(site, stop); this.works.set(site, stop)
  }
  shadows() {
    let n = 0; for (const p of this.pyramids) { if (p.state.level < 1 || n >= 8) continue; const s = p.spec, bas = s.shadow && p.state.level < 11, h = bas ? { half: s.halfZ, H: s.halfZ * 3.4 } : s.shadow?.[0] ?? { half: s.halfX, H: s.H }; G.uPyrA.value[n].set(s.x, s.y, s.z, h.half - 1.4); G.uPyrB.value[n].set(h.H / h.half, p.state.level, 0, 0); n++ } G.uPyrN.value = n
  }
  /** Voyage dans le temps : le chantier défile sous les yeux du visiteur. */
  async travel(to: Stop, secs: number, tick: (t: number) => void, step: () => Promise<number>) {
    const from = this.stop, a = this.pyramids.map(p => ({ ...p.state })), b = this.pyramids.map(p => stateOf(p.spec, to)), ma = currentMood(), mb = MOODS[to.mood]; this.works.clear(); this.decor.hideAll(); this.terrain.prepare(this.site, to.past)
    const turns = 3 + Math.min(3, Math.abs(to.year - from.year) / 30); let t = 0; this.pyramids.forEach(p => p.falling(true))
    while (t < 1) {
      t = Math.min(1, t + (await step()) / secs); const e = smooth(0, 1, t); const m = mixMood(ma, mb, e); const w = Math.sin(Math.PI * smooth(.04, .96, t))
      m.az = lerp(ma.az, mb.az + 360 * turns, e); const day = Math.sin((m.az - 90) * Math.PI / 180 * 1 + Math.PI / 2); m.el = lerp(m.el, 6 + 40 * Math.abs(Math.cos((m.az - 180) * Math.PI / 360)), w); m.cloud = lerp(m.cloud, .9, w); m.sun = m.sun.map(v => v * lerp(1, .55 + .45 * Math.abs(day), w)) as Mood['sun']
      epoque.value = lerp(from.past ? 1 : 0, to.past ? 1 : 0, e); applyMood(m, this.view); if (from.past !== to.past) this.terrain.blend(this.site, to.past, e)
      this.pyramids.forEach((p, i) => { const A = a[i], B = b[i], g = smooth(.08, .92, t); const s: PyrState = { level: lerp(A.level, B.level, g), cased: [lerp(A.cased[0], B.cased[0], g), lerp(A.cased[1], B.cased[1], g)], age: lerp(A.age, B.age, g) }; if (A.age !== B.age) { const thr = g < .5; s.cased = thr ? [...A.cased] as [number, number] : [...B.cased] as [number, number]; s.level = thr ? lerp(A.level, 0, smooth(0, .5, g)) : lerp(0, B.level, smooth(.5, 1, g)); s.cased = [thr ? A.cased[0] : B.cased[0], Math.min(thr ? A.cased[1] : B.cased[1], s.level)] } p.set(s) })
      this.shadows(); tick(t)
    }
    this.pyramids.forEach(p => p.falling(false)); this.set(this.site.id, to)
  }
  /** Sol praticable sous un point (dehors). */
  ground(x: number, z: number, y: number): number {
    let h = this.terrain.height(x, z)
    for (const p of this.pyramids) { const s = p.spec, L = p.state.level; if (L < .5) continue; const [hx, hz] = s.profile(Math.max(0, L - .01)); if (Math.abs(x - s.x) < hx && Math.abs(z - s.z) < hz && y > s.y + L - 1.6) h = Math.max(h, s.y + L) }
    return Math.max(h, this.works.ground(x, z, y), this.decor.ground(x, z, y))
  }
  /** Repousse hors des masses solides. Renvoie vrai si on touche une pyramide. */
  collide(p: THREE.Vector3, r: number): Pyramid | null {
    let hit: Pyramid | null = null
    for (const q of this.pyramids) { const s = q.spec, L = q.state.level, y = p.y - s.y; if (L < .5 || y > L - .7) continue; const [hx, hz] = q.half(Math.max(0, y)); const dx = p.x - s.x, dz = p.z - s.z, ox = hx + r - Math.abs(dx), oz = hz + r - Math.abs(dz)
      if (ox > 0 && oz > 0) { hit = q; if (this.hole(p)) continue; if (ox < oz) p.x = s.x + Math.sign(dx) * (hx + r); else p.z = s.z + Math.sign(dz) * (hz + r) } }
    this.works.collide(p, r); this.decor.collide(p, r); this.gene(p, r); return hit
  }
  /** Vrai là où une entrée traverse la maçonnerie. */
  hole: (p: THREE.Vector3) => boolean = () => false
  /** Autres obstacles : les écriteaux. */
  gene: (p: THREE.Vector3, r: number) => void = () => {}
  update(dt: number, cam: THREE.PerspectiveCamera) {
    this.terrain.update(cam); let best = 1e9; for (const p of this.pyramids) { p.update(cam.position); const d = Math.hypot(cam.position.x - p.spec.x, cam.position.z - p.spec.z) - p.spec.halfX; if (d < best) { best = d; G.uFocus.value.copy(p.nearFocus) } }
    this.works.update(dt); this.crowd.update(dt, cam); this.decor.update(dt, cam)
  }
}
