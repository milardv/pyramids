import * as THREE from 'three'
import { G } from '../core/shade'
import { model } from '../core/assets'
import { dress, byName } from './materials'
import { single } from './props'
import { flame, Footprints } from './fx'
import { Hero } from './hero'
import type { World } from './world'
import { Char } from './char'
import type { Interior } from './interior'
import type { Input } from '../core/input'
import { clamp, lerp, smooth } from './noise'

const R = .32
/** Vues : par les yeux, par-dessus l'épaule, en retrait. */
export type Vue = 'yeux' | 'epaule' | 'recul'
export const VUES: Vue[] = ['epaule', 'recul', 'yeux']
/** Le visiteur, à hauteur d'œil : 1,68 m. */
export class Player {
  pos = new THREE.Vector3(); yaw = 0; pitch = 0; vel = new THREE.Vector3(); eye = 1.68; crouch = 0; inside = false; place = ''; frozen = false; still = false; frozenBy = false; private bob = 0; speed = 0; hand = new THREE.Group(); torch = new THREE.Vector3(); torchOn = 0; prints = new Footprints(); private flame!: THREE.Mesh; private side = 1; onStep: (kind: 'sable' | 'pierre' | 'bois', run: boolean) => void = () => {}; onInside: (v: boolean) => void = () => {}; sens = 1; touching: string | null = null; private sway = new THREE.Vector2(); slope = 0
  char: Char; private look = 0; private calm = 0; private seatY = NaN
  vue: Vue = 'epaule'; hero = new Hero(); want = false; hop = 0; private hv = 0; air = false; low = 9; private zoom = 1; private dist = 0; private side3 = 1; private blend = 0; private from = { p: new THREE.Vector3(), q: new THREE.Quaternion() }; private smY = 0; get outside() { return this.vue !== 'yeux' }
  constructor(readonly world: World, readonly inner: Interior, readonly input: Input, readonly cam: THREE.PerspectiveCamera) { this.char = new Char(world) }
  async load() {
    await Promise.all([this.hero.load(), this.char.load()]); this.world.view.scene.add(this.hero.group)
    const a = await model('arm.glb'); dress(a, false); this.bras = a.clone(); const t = single('torch', { x: 0, y: -.17, z: 0 }); t.traverse(o => { o.layers.disable(1); o.frustumCulled = false; o.renderOrder = 60 }); a.traverse(o => { o.frustumCulled = false; o.renderOrder = 60 })
    const arm = new THREE.Group(); arm.add(a); a.rotation.set(-.25, Math.PI - .15, 0, 'YXZ'); this.flame = flame(1.15); (this.flame.material as THREE.Material).depthTest = false; this.flame.position.set(0, .50, 0); t.add(this.flame); t.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh && m !== this.flame && (m.material as THREE.Material) === byName('linen')) m.material = byName('ember') }); const w = new THREE.Group(); w.add(arm, t); w.rotation.set(-.16, .0, .06); this.hand.add(w); this.hand.scale.setScalar(.56); this.cam.add(this.hand); this.hand.position.set(.23, -.24, -.42); this.world.view.scene.add(this.cam, this.prints.mesh); this.hand.visible = false
  }
  put(x: number, z: number, yaw: number, y?: number) { this.unseat(); this.rest(yaw);  this.pos.set(x, y ?? this.world.ground(x, z, 1e9), z); this.yaw = yaw; this.pitch = 0; this.vel.set(0, 0, 0); this.setInside(false); this.prints.clear() }
  /** Remet le corps au repos après un déplacement forcé. */
  private rest(yaw: number) { this.hop = this.hv = this.vy = 0; this.air = this.want = false; this.low = 9; this.dist = 0; this.hero.snap(yaw); this.smY = NaN }
  /** Reprend la main après une scène filmée, sans à-coup. */
  resume(secs = .9) { this.from.p.copy(this.cam.position); this.from.q.copy(this.cam.quaternion); this.blend = secs }
  /** Hauteur libre au-dessus de la tête, dehors comme dedans. */
  jump() { if (this.char.on || this.frozen || this.still || this.air) return; if (this.want && this.low > 1.75) { this.want = false; return } if (this.inside) { if (this.low < 1.75) return; this.hv = 4.1; this.air = true } else { this.vy = 4.9; this.air = true; this.pos.y += .02 } this.onStep(this.inside ? 'pierre' : this.world.decor.floorKind(this.pos), false) }
  duck() { if (!this.char.on && !this.frozen && !this.still && !this.air) this.want = !this.want }
  putInside(x: number, y: number, z: number, yaw: number) { this.rest(yaw);  this.pos.set(x, y, z); if (this.inside) this.setInside(false); this.inner.locate(this.pos); this.yaw = yaw; this.pitch = 0; this.vel.set(0, 0, 0); this.setInside(true) }
  setInside(v: boolean) {
    if (this.inside === v && (G.uInside.value > .5) === v) return; this.inside = v; G.uInside.value = v ? 1 : 0; this.inner.inside(v); this.world.outdoor.visible = !v; this.prints.mesh.visible = !v; this.onInside(v)
  }
  get dir() { return new THREE.Vector3(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch)) }
  /** Monte dans le char. */
  mount() { const c = this.char; this.resume(.8); c.on = true; c.coming = false; this.want = false; this.crouch = 0; this.air = false; this.look = this.yaw - c.yaw; this.look = Math.atan2(Math.sin(this.look), Math.cos(this.look)); this.pitch = -.12; this.hero.act = 'ride'; this.hero.snap(c.yaw); this.seatY = NaN }
  private unseat() { if (!this.char.on) return; this.char.on = false; this.char.hands = null; this.hero.act = null }
  /** Descend du côté dégagé. */
  dismount() {
    const c = this.char; if (!c.on) return; const d = c.dir; let to = c.pos.clone(); for (const [a, b] of [[-.6, 1.7], [-.6, -1.7], [-2, 0], [.8, 2.2], [.8, -2.2]]) { const p = new THREE.Vector3(c.pos.x + d.x * a - d.z * b, c.pos.y, c.pos.z + d.z * a + d.x * b), q = p.clone(); this.world.collide(q, R); const g = this.world.ground(p.x, p.z, p.y + .5); if (q.distanceTo(p) < .05 && Math.abs(g - p.y) < .9) { to = p.setY(g); break } }
    this.unseat(); c.v = Math.min(c.v, 2); const y = this.yaw; this.pos.copy(to); this.vel.set(0, 0, 0); this.rest(c.yaw); this.yaw = y; this.resume(.7)
  }
  /** Conduite : Q et D dirigent, la souris regarde autour. */
  private ride(dt: number) {
    const i = this.input, c = this.char; let [mx, my, run] = i.axis(); if (this.frozen || this.still) mx = my = 0; if (!this.frozen) { const s = .0021 * this.sens; this.look -= i.dx * s; this.pitch = clamp(this.pitch - i.dy * s, -1.1, .6); this.calm = i.dx || i.dy ? 0 : this.calm + dt } if (this.calm > 1.1 && Math.abs(c.v) > 2) { this.look *= Math.exp(-dt * 2.2); this.pitch = lerp(this.pitch, -.12, 1 - Math.exp(-dt * 1.2)) }
    c.drive(dt, mx, my, run); c.update(0); const d = c.dir, st = c.seat(); this.pos.set(c.pos.x, c.pos.y, c.pos.z); this.vel.set(d.x * c.v, 0, d.z * c.v); this.speed = Math.abs(c.v); this.place = ''; this.yaw = c.yaw + this.look; this.air = false; this.hop = 0; this.torchOn = 0; this.hand.visible = false
    this.hero.actRate = lerp(.5, 2.2, smooth(1, 15, c.v)); this.hero.snap(c.yaw); this.hero.update(dt, { x: st.x, y: st.y, z: st.z, face: c.yaw, speed: 0, crouch: 0, air: false, vy: 0, slope: 0, torch: 0, pitch: 0 }); this.hero.group.updateMatrixWorld(); c.hands = [this.hero.palm(-1), this.hero.palm(1)]; c.update(dt)
    this.zoom = clamp(this.zoom * (1 + i.wheel * .10), .55, 1.8); this.seatY = Number.isNaN(this.seatY) ? c.pos.y : lerp(this.seatY, c.pos.y, 1 - Math.exp(-dt * 9)); const D = this.dir; this.hero.near = !this.outside
    if (!this.outside) this.cam.position.set(st.x + d.x * .06, st.y + 1.62, st.z + d.z * .06); else {
      const L = ((this.vue === 'recul' ? 8.6 : 5.0) + c.v * .05) * this.zoom, O = new THREE.Vector3(c.pos.x + d.x * .7, this.seatY + 2.0, c.pos.z + d.z * .7), P = new THREE.Vector3(); let ok = 0; const N = Math.ceil(L / .5); for (let k = 1; k <= N; k++) { const t = k / N * L; P.copy(O).addScaledVector(D, -t); const g = this.world.ground(P.x, P.z, Math.max(P.y, c.pos.y)); if (P.y < g + .4) P.y = g + .4; const q = P.clone(); this.world.collide(q, .25); if (Math.hypot(q.x - P.x, q.z - P.z) > .02) break; ok = t; this.tmp.copy(P) } this.dist = lerp(this.dist, ok, 1 - Math.exp(-dt * (ok < this.dist ? 16 : 3))); this.cam.position.lerpVectors(O, ok ? this.tmp : O, ok ? Math.min(1, this.dist / ok) : 0) }
    this.cam.rotation.set(this.pitch, this.yaw, clamp(c.steer * c.v * .0016, -.05, .05), 'YXZ'); this.lens(dt, 68 + 13 * smooth(6, 27, c.v)); if (this.blend > 0) { this.blend = Math.max(0, this.blend - dt); const k = smooth(0, .9, this.blend); this.cam.position.lerp(this.from.p, k); this.cam.quaternion.slerp(this.from.q, k) } this.cam.updateMatrixWorld()
  }
  bras!: THREE.Object3D; private tmp = new THREE.Vector3()
  private lens(dt: number, f: number) { if (Math.abs(this.cam.fov - f) < .02) return; this.cam.fov = lerp(this.cam.fov, f, 1 - Math.exp(-dt * 3)); this.cam.updateProjectionMatrix() }
  update(dt: number) {
    if (this.char.on) { this.ride(dt); return } this.lens(dt, 68)
    const i = this.input; let [mx, my, run] = i.axis(); if (this.frozen || this.still) mx = my = 0
    if (!this.frozen) { const s = .0021 * this.sens; this.yaw -= i.dx * s; this.pitch = clamp(this.pitch - i.dy * s, -1.45, 1.5) }
    this.sway.lerp(new THREE.Vector2(clamp(i.dx * .0012, -.05, .05), clamp(i.dy * .0012, -.05, .05)), 1 - Math.exp(-dt * 9))
    const sp = (run && !this.want ? (this.inside ? 4.2 : 7.6) : this.inside ? 2.4 : 3.4) * lerp(1, .60, this.crouch), s = Math.sin(this.yaw), c = Math.cos(this.yaw); const tx = (mx * c - my * s) * sp, tz = (-mx * s - my * c) * sp; const k = 1 - Math.exp(-dt * (this.air ? 2.2 : 9)); this.vel.x += (tx - this.vel.x) * k; this.vel.z += (tz - this.vel.z) * k
    const y0 = this.pos.y, x0 = this.pos.x, z0 = this.pos.z; const n = Math.max(1, Math.ceil(Math.hypot(this.vel.x, this.vel.z) * dt / .12)); this.touching = null
    for (let q = 0; q < n; q++) { const dx = this.vel.x * dt / n, dz = this.vel.z * dt / n
      if (this.inside) { const r = .16; const f = this.inner.at(this.pos.x + dx, this.pos.y, this.pos.z + dz, r) ? [dx, dz] : this.inner.at(this.pos.x, this.pos.y, this.pos.z + dz, r) ? [0, dz] : this.inner.at(this.pos.x + dx, this.pos.y, this.pos.z, r) ? [dx, 0] : [0, 0]; this.pos.x += f[0]; this.pos.z += f[1]; const a = this.inner.at(this.pos.x, this.pos.y, this.pos.z, r); if (a) { this.pos.y += clamp(a.y - this.pos.y, -.12, .12); this.place = a.name; this.crouch = lerp(this.crouch, a.h < 1.75 || this.want ? 1 : 0, 1 - Math.exp(-dt / n * 8)); this.low = a.h } else { const g = this.inner.at(this.pos.x, this.pos.y, this.pos.z, 0); if (g) this.pos.y = lerp(this.pos.y, g.y, .3) }
        if (this.inner.cur.leave(this.pos)) { this.setInside(false); break } }
      else { this.pos.x += dx; this.pos.z += dz; const h = this.world.collide(this.pos, R); this.skirt(); if (h) this.touching = h.spec.id; const g = this.world.ground(this.pos.x, this.pos.z, this.pos.y); if (g - this.pos.y > .62 && g - this.pos.y < 40) { this.pos.x -= dx; this.pos.z -= dz } else if (g > this.pos.y) { if (this.vy <= 0) this.air = false; this.pos.y = lerp(this.pos.y, g, 1 - Math.exp(-dt / n * 18)) } else { this.vy -= 14 * dt / n; this.pos.y = Math.max(g, this.pos.y + this.vy * dt / n) } if (this.pos.y <= g + .001 && this.vy <= 0) { this.vy = 0; this.air = false } if (!this.air && this.pos.y - g < .3 && this.vy > -3) this.pos.y = lerp(this.pos.y, g, 1 - Math.exp(-dt / n * 14)); this.low = 9; this.crouch = lerp(this.crouch, this.want ? 1 : 0, 1 - Math.exp(-dt / n * 8)); this.place = ''
        const e = this.inner.entry(this.world.site.id, this.world.stop.past, this.pos); if (e) { this.inner.cur = e; this.setInside(true); break } } }
    if (this.inside && this.air) { this.hv -= 12 * dt; this.hop += this.hv * dt; const top = Math.max(0, this.low - 1.86); if (this.hop > top) { this.hop = top; this.hv = Math.min(this.hv, 0) } if (this.hop <= 0) { this.hop = 0; this.air = false; this.onStep('pierre', true) } } else if (!this.inside) this.hop = 0
    if (this.wasAir && !this.air && !this.inside) this.onStep(this.world.decor.floorKind(this.pos), true); this.wasAir = this.air
    const moved = Math.hypot(this.pos.x - x0, this.pos.z - z0); this.speed = lerp(this.speed, dt > 0 ? moved / dt : 0, .2); this.slope = moved > .001 ? (this.pos.y - y0) / moved : 0; const b0 = this.bob; this.bob += moved * (run ? 1.05 : 1.75) * (1 + this.crouch * .5)
    if (Math.floor(this.bob / Math.PI) !== Math.floor(b0 / Math.PI) && moved > .001 && !this.air) { this.side *= -1; const sand = !this.inside && this.world.decor.floorKind(this.pos) === 'sable'; this.onStep(this.inside ? 'pierre' : this.world.decor.floorKind(this.pos), run); if (sand) { const e = .4, t = this.world.terrain; const nn = new THREE.Vector3(t.height(this.pos.x - e, this.pos.z) - t.height(this.pos.x + e, this.pos.z), 2 * e, t.height(this.pos.x, this.pos.z - e) - t.height(this.pos.x, this.pos.z + e)).normalize(); this.prints.add(new THREE.Vector3(this.pos.x + c * .12 * this.side, this.pos.y + .012, this.pos.z - s * .12 * this.side), nn, Math.atan2(-this.vel.x, -this.vel.z)) } }
    const amp = this.outside || this.air ? 0 : smooth(.2, 3, this.speed) * (this.inside ? .6 : 1); const by = -Math.abs(Math.sin(this.bob)) * .045 * amp, bx = Math.cos(this.bob) * .022 * amp; const eye = lerp(1.68, Math.min(1.02, this.low - .16), this.crouch) + Math.sin(G.uTime.value * 1.3) * .004 + this.hop
    this.body(dt); const E = new THREE.Vector3(this.pos.x + c * bx, this.pos.y + eye + by, this.pos.z - s * bx); this.zoom = clamp(this.zoom * (1 + i.wheel * .10), .55, 1.8); if (this.outside) this.behind(dt, E); else { this.dist = 0; this.cam.position.copy(E) }
    this.cam.rotation.set(this.pitch, this.yaw, Math.cos(this.bob) * .0022 * amp, 'YXZ'); if (this.blend > 0) { this.blend = Math.max(0, this.blend - dt); const k = smooth(0, .9, this.blend); this.cam.position.lerp(this.from.p, k); this.cam.quaternion.slerp(this.from.q, k) } this.cam.updateMatrixWorld()
    const own = !this.outside || this.dist < .5; this.hero.near = own; this.torchOn = lerp(this.torchOn, this.inside ? 1 : 0, 1 - Math.exp(-dt * 3)); this.hand.visible = own && this.torchOn > .02; this.hand.position.set(.30 - this.sway.x + bx * .5, -.30 - (1 - this.torchOn) * .5 + this.sway.y + by * .5 - this.crouch * .02, -.50); this.hand.rotation.set(this.sway.y * 2, -this.sway.x * 2, 0)
    if (this.hand.visible) { this.hand.updateMatrixWorld(true); this.flame.getWorldPosition(this.torch); this.torch.y += .06 } else { this.torch.copy(this.hero.flamePos); this.torch.y += .06 }
  }
  /** Anime le corps : il se tourne vers où il marche, ou vers le regard en vue subjective. */
  body(dt: number) {
    const sp = Math.hypot(this.vel.x, this.vel.z), go = this.speed > .25 && sp > .25; const face = this.hero.act || !this.outside ? this.yaw : go ? Math.atan2(-this.vel.x, -this.vel.z) : this.hero.facingYaw; const up = go ? this.slope : 0
    this.hero.update(dt, { x: this.pos.x, y: this.pos.y + this.hop, z: this.pos.z, face, speed: this.speed, crouch: this.crouch, air: this.air, vy: this.inside ? this.hv : this.vy, slope: up, torch: this.inside ? 1 : 0, pitch: this.pitch })
  }
  /** Contourne l'attelage à l'arrêt. */
  private skirt() { const c = this.char; if (!c.there || c.on || Math.abs(c.pos.y - this.pos.y) > 1.5) return; const d = c.dir, x = this.pos.x - c.pos.x, z = this.pos.z - c.pos.z, t = clamp(x * d.x + z * d.z, -.1, 3), a = x - d.x * t, b = z - d.z * t, l = Math.hypot(a, b); if (l < 1.05 && l > .01) { this.pos.x += a / l * (1.05 - l); this.pos.z += b / l * (1.05 - l) } }
  /** Caméra extérieure : recule tant que la place est libre, glisse le long des parois. */
  private behind(dt: number, E: THREE.Vector3) {
    const far = this.vue === 'recul', D = (far ? 4.8 : this.inside ? 2.1 : 2.5) * this.zoom, sh = (far ? 0 : .46) * this.side3, c = Math.cos(this.yaw), s = Math.sin(this.yaw), d = this.dir; this.smY = Number.isNaN(this.smY) ? E.y : lerp(this.smY, E.y, 1 - Math.exp(-dt * 14)); const by = this.smY + (far ? .42 : .12) * (1 - this.crouch * .6), P = new THREE.Vector3(), q = new THREE.Vector3(E.x, by, E.z); let ok = 0; const N = Math.ceil(D / .1); let floor = this.pos.y, dy = 0
    for (let i = 1; i <= N; i++) { const t = i / N * D, k = Math.min(1, t / .8); P.set(E.x - d.x * t + c * sh * k, by - d.y * t + dy, E.z - d.z * t - s * sh * k)
      if (this.inside) { let a = this.inner.at(P.x, floor, P.z, .13, true); if (!a && sh) { P.x -= c * sh * k; P.z += s * sh * k; a = this.inner.at(P.x, floor, P.z, .10, true) } if (!a) break; dy += (a.y - floor) * .9; floor = a.y; P.y = clamp(P.y, floor + .16, Math.max(floor + .2, floor + a.h - .13)) }
      else { const g = this.world.ground(P.x, P.z, Math.max(P.y, this.pos.y)); if (P.y < g + .22) P.y = g + .22; const T = P.clone(); this.world.collide(T, .18); if (Math.hypot(T.x - P.x, T.z - P.z) > .02) break }
      q.copy(P); ok = t }
    if (ok < this.dist) this.dist = lerp(this.dist, ok, 1 - Math.exp(-dt * 22)); else this.dist = lerp(this.dist, ok, 1 - Math.exp(-dt * 5)); const O = new THREE.Vector3(E.x, by, E.z), f = ok > .01 ? Math.min(1, this.dist / ok) : 0; this.cam.position.lerpVectors(O, q, f)
  }
  private wasAir = false
  private vy = 0
  dispose() {}
}
