import * as THREE from 'three'
import { G } from '../core/shade'
import { model } from '../core/assets'
import { dress, glowPower } from './materials'
import { clamp, lerp } from './noise'

/** Khep : vole devant, éclaire, parle, attend. */
export class Scarab {
  group = new THREE.Group(); body = new THREE.Group(); private n: Record<string, THREE.Object3D> = {}; pos = new THREE.Vector3(); vel = new THREE.Vector3(); goal = new THREE.Vector3(); look = new THREE.Vector3()
  talking = false; awake = false; flying = 1; private yaw = 0; private bank = 0; private pitch = 0; private blink = 2; private flap = 0; private open = 0; mood = 0; private hop = 0; power = 1; private base: Record<string, THREE.Euler> = {}
  async load() {
    const m = await model('scarab.glb'); dress(m); m.traverse(o => { if (o.name) this.n[o.name] = o }); for (const k in this.n) this.base[k] = this.n[k].rotation.clone()
    this.body.add(m); this.group.add(this.body); this.group.scale.setScalar(.17); this.group.traverse(o => { o.frustumCulled = false })
  }
  warp(p: THREE.Vector3) { this.pos.copy(p); this.goal.copy(p); this.vel.set(0, 0, 0) }
  joy() { this.hop = 1 }
  /** Position du soleil porté, source de lumière. */
  sun(out: THREE.Vector3) { return out.set(0, .8 * .17, .6 * .17).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw).add(this.pos) }
  update(dt: number, inside: boolean, floor: number) {
    const t = G.uTime.value, d = this.goal.clone().sub(this.pos), L = d.length(); const want = d.multiplyScalar(clamp(3.2 - L * .02, 1.4, 3.2)); const mx = inside ? 7 : 26; if (want.length() > mx) want.setLength(mx)
    this.vel.lerp(want, 1 - Math.exp(-dt * 4)); if (this.awake) this.pos.addScaledVector(this.vel, dt); if (this.awake && this.pos.y < floor + .35) this.pos.y = lerp(this.pos.y, floor + .35, .2)
    const sp = this.vel.length(), move = sp > 1.4; const to = move ? Math.atan2(this.vel.x, this.vel.z) : Math.atan2(this.look.x - this.pos.x, this.look.z - this.pos.z); let dy = ((to - this.yaw + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; this.yaw += dy * (1 - Math.exp(-dt * 6)); this.bank = lerp(this.bank, clamp(-dy * .8, -.6, .6), dt * 5)
    const flat = Math.hypot(this.look.x - this.pos.x, this.look.z - this.pos.z); this.pitch = lerp(this.pitch, move ? .28 : -.25 + clamp((this.pos.y - this.look.y) / Math.max(flat, .4), -.6, .6) * .7, dt * 5)
    this.hop = Math.max(0, this.hop - dt * 1.3); const joy = Math.sin(this.hop * Math.PI) ; const bob = this.awake ? Math.sin(t * 2.1) * .035 + Math.sin(t * 3.7) * .012 : 0
    this.group.position.set(this.pos.x + (this.awake ? Math.sin(t * 1.3) * .03 : 0), this.pos.y + bob + joy * .16, this.pos.z); this.group.rotation.set(0, this.yaw + joy * 6.28 * this.hop, 0, 'YXZ'); this.body.rotation.set(this.pitch, 0, this.bank)
    this.flying = lerp(this.flying, this.awake ? 1 : 0, dt * 3); this.open = this.flying; this.flap += dt * lerp(17, 30, clamp(sp / 8, 0, 1)); const fl = Math.sin(this.flap)
    const set = (k: string, x: number, y: number, z: number) => { const o = this.n[k], b = this.base[k]; if (o) o.rotation.set(b.x + x, b.y + y, b.z + z) }
    for (const [k, s] of [['G', 1], ['D', -1]] as const) {
      set('elytre' + k, -this.open * .55, s * this.open * .35, s * this.open * .62); set('aile' + k, 0, s * (1 - this.open) * 1.2, s * (this.open * (.18 + fl * .62) + (1 - this.open) * -.1)); const w = this.n['aile' + k]; if (w) w.scale.setScalar(Math.max(.02, this.open))
      for (let i = 0; i < 3; i++) set('patte' + i + k, Math.sin(t * 2 + i) * .06 * this.open, s * (i - 1) * .25 * this.open, -s * this.open * (.35 + .08 * Math.sin(t * 3 + i * 2)))
      set('antenne' + k, Math.sin(t * 1.9 + s) * .10 + (this.talking ? Math.sin(t * 13 + s) * .07 : 0), 0, s * .06 * Math.sin(t * 2.7))
      this.blink -= dt * .5; const cl = this.blink < .09 ? 1 : 0; if (this.blink < 0) this.blink = 1.6 + Math.random() * 3; const lid = this.awake ? (cl ? .95 : this.mood > 0 ? -.55 : -.32 + .1 * Math.sin(t * .7)) : .95; const o = this.n['paupiere' + k]; if (o) o.rotation.x = lerp(o.rotation.x, this.base['paupiere' + k].x + lid + .15, 1 - Math.exp(-dt * 22))
      set('oeil' + k, .05 * Math.sin(t * .9), .12 * Math.sin(t * .53), 0)
    }
    set('soleil', 0, t * .8, 0); const talk = this.talking ? .35 * Math.abs(Math.sin(t * 9.)) * Math.abs(Math.sin(t * 5.3 + 1)) : 0; glowPower.value = (inside ? 4.2 : 5) * this.power * (this.awake ? 1 : .35 + .3 * Math.sin(t * 2.4)) * (1 + talk + .05 * Math.sin(t * 11))
  }
}
