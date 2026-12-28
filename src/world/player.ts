import * as THREE from 'three'
import { G, surface } from '../core/shade'
import { model } from '../core/assets'
import { dress, byName } from './materials'
import { single } from './props'
import { flame, Footprints } from './fx'
import type { World } from './world'
import type { Interior } from './interior'
import type { Input } from '../core/input'
import { clamp, lerp, smooth } from './noise'

const R = .32
const EMBER = surface({ defines: { TINT: 1 }, frag: 'vec4 n=texture2D(uNoise,vUv*2.2); s.alb=vec3(.030,.020,.014); s.emi=vec3(1.9,.42,.05)*smoothstep(.55,.85,n.r+.15*sin(uTime*2.+n.g*9.)); s.rough=.95;' })
/** Le visiteur, à hauteur d'œil : 1,68 m. */
export class Player {
  pos = new THREE.Vector3(); yaw = 0; pitch = 0; vel = new THREE.Vector3(); eye = 1.68; crouch = 0; inside = false; place = ''; frozen = false; still = false; frozenBy = false; private bob = 0; speed = 0; hand = new THREE.Group(); torch = new THREE.Vector3(); torchOn = 0; prints = new Footprints(); private flame!: THREE.Mesh; private side = 1; onStep: (kind: 'sable' | 'pierre' | 'bois', run: boolean) => void = () => {}; onInside: (v: boolean) => void = () => {}; sens = 1; touching: string | null = null; private sway = new THREE.Vector2(); slope = 0
  constructor(readonly world: World, readonly inner: Interior, readonly input: Input, readonly cam: THREE.PerspectiveCamera) {}
  async load() {
    const a = await model('arm.glb'); dress(a, false); const t = single('torch', { x: 0, y: -.17, z: 0 }); t.traverse(o => { o.layers.disable(1); o.frustumCulled = false; o.renderOrder = 60 }); a.traverse(o => { o.frustumCulled = false; o.renderOrder = 60 })
    const arm = new THREE.Group(); arm.add(a); a.rotation.set(-.25, Math.PI - .15, 0, 'YXZ'); this.flame = flame(1.15); (this.flame.material as THREE.Material).depthTest = false; this.flame.position.set(0, .50, 0); t.add(this.flame); t.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh && m !== this.flame && (m.material as THREE.Material) === byName('linen')) m.material = EMBER }); const w = new THREE.Group(); w.add(arm, t); w.rotation.set(-.16, .0, .06); this.hand.add(w); this.hand.scale.setScalar(.56); this.cam.add(this.hand); this.hand.position.set(.23, -.24, -.42); this.world.view.scene.add(this.cam, this.prints.mesh); this.hand.visible = false
  }
  put(x: number, z: number, yaw: number, y?: number) { this.pos.set(x, y ?? this.world.ground(x, z, 1e9), z); this.yaw = yaw; this.pitch = 0; this.vel.set(0, 0, 0); this.setInside(false); this.prints.clear() }
  putInside(x: number, y: number, z: number, yaw: number) { this.pos.set(x, y, z); this.yaw = yaw; this.pitch = 0; this.vel.set(0, 0, 0); this.setInside(true) }
  setInside(v: boolean) {
    if (this.inside === v && (G.uInside.value > .5) === v) return; this.inside = v; G.uInside.value = v ? 1 : 0; this.inner.inside(v); this.world.outdoor.visible = !v; this.prints.mesh.visible = !v; this.onInside(v)
  }
  get dir() { return new THREE.Vector3(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch)) }
  update(dt: number) {
    const i = this.input; let [mx, my, run] = i.axis(); if (this.frozen || this.still) mx = my = 0
    if (!this.frozen) { const s = .0021 * this.sens; this.yaw -= i.dx * s; this.pitch = clamp(this.pitch - i.dy * s, -1.45, 1.5) }
    this.sway.lerp(new THREE.Vector2(clamp(i.dx * .0012, -.05, .05), clamp(i.dy * .0012, -.05, .05)), 1 - Math.exp(-dt * 9))
    const sp = (run ? (this.inside ? 4.2 : 8.2) : this.inside ? 2.4 : 3.4) * lerp(1, .62, this.crouch), s = Math.sin(this.yaw), c = Math.cos(this.yaw); const tx = (mx * c - my * s) * sp, tz = (-mx * s - my * c) * sp; const k = 1 - Math.exp(-dt * 9); this.vel.x += (tx - this.vel.x) * k; this.vel.z += (tz - this.vel.z) * k
    const y0 = this.pos.y, x0 = this.pos.x, z0 = this.pos.z; const n = Math.max(1, Math.ceil(Math.hypot(this.vel.x, this.vel.z) * dt / .12)); this.touching = null
    for (let q = 0; q < n; q++) { const dx = this.vel.x * dt / n, dz = this.vel.z * dt / n
      if (this.inside) { const r = .16; const f = this.inner.at(this.pos.x + dx, this.pos.y, this.pos.z + dz, r) ? [dx, dz] : this.inner.at(this.pos.x, this.pos.y, this.pos.z + dz, r) ? [0, dz] : this.inner.at(this.pos.x + dx, this.pos.y, this.pos.z, r) ? [dx, 0] : [0, 0]; this.pos.x += f[0]; this.pos.z += f[1]; const a = this.inner.at(this.pos.x, this.pos.y, this.pos.z, r); if (a) { this.pos.y += clamp(a.y - this.pos.y, -.12, .12); this.place = a.name; this.crouch = lerp(this.crouch, a.h < 1.75 ? 1 : 0, 1 - Math.exp(-dt / n * 8)); this.low = a.h } else { const g = this.inner.at(this.pos.x, this.pos.y, this.pos.z, 0); if (g) this.pos.y = lerp(this.pos.y, g.y, .3) }
        if (this.pos.z < -108.9 && this.pos.y < 9) { this.setInside(false); break } }
      else { this.pos.x += dx; this.pos.z += dz; const h = this.world.collide(this.pos, R); if (h) this.touching = h.spec.id; const g = this.world.ground(this.pos.x, this.pos.z, this.pos.y); if (g - this.pos.y > .62 && g - this.pos.y < 40) { this.pos.x -= dx; this.pos.z -= dz } else if (g > this.pos.y) this.pos.y = lerp(this.pos.y, g, 1 - Math.exp(-dt / n * 18)); else { this.vy -= 14 * dt / n; this.pos.y = Math.max(g, this.pos.y + this.vy * dt / n) } if (this.pos.y <= g + .001) this.vy = 0; if (this.pos.y - g < .3 && this.vy > -3) this.pos.y = lerp(this.pos.y, g, 1 - Math.exp(-dt / n * 14)); this.crouch = lerp(this.crouch, 0, dt * 6 / n); this.place = ''
        if (this.world.site.id === 'gizeh' && !this.world.stop.past && Math.abs(this.pos.x) < 1.2 && this.pos.z > -108.2 && this.pos.z < -104 && this.pos.y > 6 && this.pos.y < 9) { this.setInside(true); break } } }
    const moved = Math.hypot(this.pos.x - x0, this.pos.z - z0); this.speed = lerp(this.speed, dt > 0 ? moved / dt : 0, .2); this.slope = moved > .001 ? (this.pos.y - y0) / moved : 0; const b0 = this.bob; this.bob += moved * (run ? 1.05 : 1.75) * (1 + this.crouch * .5)
    if (Math.floor(this.bob / Math.PI) !== Math.floor(b0 / Math.PI) && moved > .001) { this.side *= -1; const sand = !this.inside && this.world.decor.floorKind(this.pos) === 'sable'; this.onStep(this.inside ? 'pierre' : this.world.decor.floorKind(this.pos), run); if (sand) { const e = .4, t = this.world.terrain; const nn = new THREE.Vector3(t.height(this.pos.x - e, this.pos.z) - t.height(this.pos.x + e, this.pos.z), 2 * e, t.height(this.pos.x, this.pos.z - e) - t.height(this.pos.x, this.pos.z + e)).normalize(); this.prints.add(new THREE.Vector3(this.pos.x + c * .12 * this.side, this.pos.y + .012, this.pos.z - s * .12 * this.side), nn, Math.atan2(-this.vel.x, -this.vel.z)) } }
    const amp = smooth(.2, 3, this.speed) * (this.inside ? .6 : 1); const by = -Math.abs(Math.sin(this.bob)) * .045 * amp, bx = Math.cos(this.bob) * .022 * amp; const eye = lerp(1.68, Math.min(1.02, this.low - .16), this.crouch) + Math.sin(G.uTime.value * 1.3) * .004
    this.cam.position.set(this.pos.x + c * bx, this.pos.y + eye + by, this.pos.z - s * bx); this.cam.rotation.set(this.pitch, this.yaw, Math.cos(this.bob) * .0022 * amp, 'YXZ'); this.cam.updateMatrixWorld()
    this.torchOn = lerp(this.torchOn, this.inside ? 1 : 0, 1 - Math.exp(-dt * 3)); this.hand.visible = this.torchOn > .02; this.hand.position.set(.30 - this.sway.x + bx * .5, -.30 - (1 - this.torchOn) * .5 + this.sway.y + by * .5 - this.crouch * .02, -.50); this.hand.rotation.set(this.sway.y * 2, -this.sway.x * 2, 0)
    if (this.hand.visible) { this.hand.updateMatrixWorld(true); this.flame.getWorldPosition(this.torch); this.torch.y += .06 }
  }
  private vy = 0; private low = 2
  dispose() {}
}
