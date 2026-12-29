import * as THREE from 'three'
import { COMMON, G, surface } from '../core/shade'
import { byName } from './materials'
import { loadParts, partsOf, single } from './props'
import type { World } from './world'
import { clamp, lerp, smooth } from './noise'

const PIV: Record<string, [number, number]> = { av_haut: [.46, 1], av_bas: [.46, .52], ar_haut: [-.56, 1.06], ar_bas: [-.71, .54], queue: [-.80, 1.30] }, AV = 2.06, RR = .493, T = Math.PI * 2
const sable = (vert: string, frag: string) => { const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: COMMON + vert, fragmentShader: COMMON + frag }); m.uniforms = G as any; return m }

/** Poussière soulevée par les roues et les sabots. */
class Sillage {
  pts: THREE.Points; private i = 0; private a: Record<'position' | 'dv' | 'born', THREE.BufferAttribute>
  constructor(readonly n = 320) {
    const g = new THREE.BufferGeometry(), at = (s: number) => new THREE.BufferAttribute(new Float32Array(n * s).fill(s > 1 ? 0 : -99), s).setUsage(THREE.DynamicDrawUsage); this.a = { position: at(3), dv: at(3), born: at(1) }; for (const k in this.a) g.setAttribute(k, this.a[k as 'dv'])
    const m = sable('attribute vec3 dv; attribute float born; varying float vA, vS; void main(){ float t=(uTime-born)/2.2; vS=fract(born*37.7); vec3 p=position+dv*t*(1.-.35*t)+vec3(.9,.3,.3)*t*t; vec4 v=viewMatrix*vec4(p,1.); vA=t<0.||t>1.?0.:smoothstep(0.,.08,t)*pow(1.-t,1.6)*smoothstep(1.2,4.5,-v.z); gl_Position=vA>0.?projectionMatrix*v:vec4(9.,9.,9.,1.); gl_PointSize=clamp((.35+2.3*sqrt(max(t,0.)))*620./max(-v.z,.5),2.,260.); }',
      'varying float vA, vS; void main(){ vec2 q=gl_PointCoord-.5; float n=texture2D(uNoise,gl_PointCoord*.32+vS).r; float a=smoothstep(.5,.08,length(q)+.22*(n-.5))*vA*.62; gl_FragColor=vec4(vec3(.86,.68,.48)*(uSunCol*.36+uHorCol*.62),a); }')
    this.pts = new THREE.Points(g, m); this.pts.frustumCulled = false; this.pts.renderOrder = 78
  }
  add(x: number, y: number, z: number, vx: number, vy: number, vz: number) { const i = this.i = (this.i + 1) % this.n; this.a.position.setXYZ(i, x, y, z); this.a.dv.setXYZ(i, vx, vy, vz); this.a.born.setX(i, G.uTime.value); for (const k in this.a) this.a[k as 'dv'].needsUpdate = true }
}
/** Traces parallèles laissées par les roues. */
class Ornieres {
  mesh: THREE.InstancedMesh; private i = 0; private m = new THREE.Matrix4()
  constructor(readonly n = 420) {
    const g = new THREE.PlaneGeometry(.13, 1.06); g.rotateX(-Math.PI / 2); g.setAttribute('born', new THREE.InstancedBufferAttribute(new Float32Array(n).fill(-99), 1)); const m = sable('attribute float born; varying vec2 vU; varying float vB; void main(){ vU=uv*2.-1.; vB=born; gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.); }', 'varying vec2 vU; varying float vB; void main(){ float d=abs(vU.x); float a=smoothstep(.62,.30,d)*.62*clamp((34.-(uTime-vB))/8.,0.,1.); float r=smoothstep(.5,.72,d)*smoothstep(1.,.8,d)*.16; gl_FragColor=vec4(mix(vec3(.10,.055,.025),vec3(1.1,.8,.5),step(.5,d)),a+r*step(.5,d)*clamp((34.-(uTime-vB))/8.,0.,1.)); }')
    Object.assign(m, { polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }); this.mesh = new THREE.InstancedMesh(g, m, n); this.mesh.frustumCulled = false; this.mesh.renderOrder = 29; this.clear()
  }
  add(p: THREE.Vector3, n: THREE.Vector3, yaw: number) { const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw)); this.mesh.setMatrixAt(this.i, this.m.compose(p, q, new THREE.Vector3(1, 1, 1))); const b = this.mesh.geometry.attributes.born as THREE.BufferAttribute; b.setX(this.i, G.uTime.value); b.needsUpdate = this.mesh.instanceMatrix.needsUpdate = true; this.i = (this.i + 1) % this.n }
  clear() { this.m.makeScale(0, 0, 0); for (let i = 0; i < this.n; i++) this.mesh.setMatrixAt(i, this.m); this.mesh.instanceMatrix.needsUpdate = true }
}

/** De quel côté une direction part, vue du cocher : 1 à droite. */
const r90 = (d: THREE.Vector3, x: number, z: number) => Math.sign(x * -d.z + z * d.x)
/** Char léger à deux chevaux, le véhicule terrestre le plus rapide de l'Égypte antique. */
export class Char {
  group = new THREE.Group(); pos = new THREE.Vector3(); yaw = 0; v = 0; on = false; there = false; coming = false; steer = 0; private vy = 0; private body = new THREE.Group(); private wheels: THREE.Group[] = []; private sets: { m: THREE.InstancedMesh; part: string }[] = []; private ph = 0; private roll = 0; private pitch = 0; private lean = 0; private goal = new THREE.Vector3(); private face = 0; private t = 0; private odo = 0; private puff = 0; dust = new Sillage(); private tracks = new Ornieres(); private reins!: THREE.Mesh; private hy = [0, 0]; hands: [THREE.Vector3, THREE.Vector3] | null = null
  onArrive = () => {}; /** Vigueur des chevaux. */ elan = 1
  constructor(readonly world: World) {}
  async load() {
    await loadParts('char.glb'); const poil = surface({ defines: { TINT: 1 }, frag: 'vec4 n=texture2D(uNoise,vUv*vec2(9.,2.)), k=texture2D(uNoise,vUv*.8); s.alb=mix(vTint.rgb*vTint.rgb,vec3(dot(vTint.rgb*vTint.rgb,vec3(.4,.4,.2))),.42)*vec3(1.35,1.12,.95)*(.78+.44*n.r)*(.85+.3*k.g); float w=smoothstep(.45,.75,vTint.b/max(vTint.r,.01)); s.rough=mix(.40,.85,w)+.14*(n.g-.5); s.trans=0.;' })
    this.body.add(single('char')); for (const s of [-1, 1]) { const w = new THREE.Group(); w.add(single('roue')); w.position.set(0, RR - .013, s * .80); this.body.add(w); this.wheels.push(w) }
    for (const [part, n] of [['cheval', 2], ['harnais', 2], ['queue', 2], ['av_haut', 4], ['av_bas', 4], ['ar_haut', 4], ['ar_bas', 4]] as [string, number][]) for (const q of partsOf(part)) { const g = q.geo.clone(), p = PIV[part]; if (p) g.translate(-p[0], -p[1], 0); const m = new THREE.InstancedMesh(g, part === 'harnais' ? byName(q.mat) : poil, n); m.frustumCulled = false; m.renderOrder = 3; m.layers.enable(1); this.sets.push({ m, part }); this.group.add(m) }
    const g = new THREE.BufferGeometry(), N = 4 * 9 * 2; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N * 3).map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(N * 2), 2)); const ix: number[] = []; for (let r = 0; r < 4; r++) for (let i = 0; i < 8; i++) { const a = r * 18 + i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) } g.setIndex(ix)
    this.reins = new THREE.Mesh(g, surface({ side: THREE.DoubleSide, frag: 's.alb=vec3(.16,.075,.03); s.rough=.6;' })); this.reins.frustumCulled = false; this.reins.renderOrder = 3; this.body.rotation.order = 'YZX'; this.group.add(this.body, this.reins); this.group.visible = false; this.world.outdoor.add(this.group, this.dust.pts, this.tracks.mesh)
  }
  get dir() { return new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)) }
  /** Plancher où se tient le conducteur. */
  seat() { const p = new THREE.Vector3(.13, .565, 0); this.body.updateMatrixWorld(); return this.body.localToWorld(p) }
  hide() { this.there = this.on = this.coming = this.group.visible = false; this.v = 0; this.tracks.clear() }
  put(x: number, z: number, yaw: number) { this.pos.set(x, this.world.ground(x, z, this.pos.y), z); this.yaw = yaw; this.v = this.vy = this.steer = 0; this.there = this.group.visible = true; this.coming = false; this.hy = [NaN, NaN]; this.pose(0) }
  /** Place libre et plane pour l'attelage. */
  private free(x: number, z: number, y: number, yaw: number, dy: number) { const dx = -Math.sin(yaw), dz = -Math.cos(yaw); for (const [k, r] of [[0, 1.1], [1.4, 1], [2.8, .9]]) { const p = new THREE.Vector3(x + dx * k, y, z + dz * k), g = this.world.ground(p.x, p.z, y + 1.5); if (Math.abs(g - y) > dy) return false; p.y = g; const q = p.clone(); this.world.collide(q, r); if (q.distanceTo(p) > .02 || this.wet(p.x, p.z)) return false } return true }
  private wet(x: number, z: number) { const w = this.world.site.water; return w !== undefined && this.world.terrain.height(x, z) < w - .25 }
  /** Accourt vers le visiteur ; faux s'il n'y a pas la place. */
  call(p: THREE.Vector3, yaw: number): boolean {
    let spot: [number, number, number] | null = null; for (const r of [3.4, 5, 7, 10]) { for (const a of [-1.2, 1.2, -1.9, 1.9, -.6, .6, 0, 2.6]) { const x = p.x - Math.sin(yaw + a) * r, z = p.z - Math.cos(yaw + a) * r; for (const f of [yaw, yaw + .8, yaw - .8, yaw + Math.PI]) if (this.free(x, z, p.y, f, 1.1)) { spot = [x, z, f]; break } if (spot) break } if (spot) break } if (!spot) return false
    const [gx, gz, f] = spot; this.goal.set(gx, p.y, gz); this.face = f; this.pos.y = p.y; if (this.there && Math.hypot(this.pos.x - p.x, this.pos.z - p.z) < 70) { this.coming = true; this.t = 0; return true }
    for (const a of [Math.PI, 2.6, -2.6, 2.1, -2.1]) for (const d of [46, 30]) { const x = p.x - Math.sin(yaw + a) * d, z = p.z - Math.cos(yaw + a) * d, y = this.world.ground(x, z, p.y + 12), h = Math.atan2(-(gx - x), -(gz - z)); if (Math.abs(y - p.y) < 9 && this.free(x, z, y, h, 2)) { this.pos.y = y; this.put(x, z, h); this.v = 14; this.coming = true; this.t = 0; return true } } this.put(gx, gz, f); this.onArrive(); return true
  }
  /** Vers le point d'attente, sans conducteur. */
  private come(dt: number) {
    this.t += dt; const dx = this.goal.x - this.pos.x, dz = this.goal.z - this.pos.z, d = Math.hypot(dx, dz); if (d < 1.3 || this.t > 5.5) { if (d > 2.5) this.put(this.goal.x, this.goal.z, this.face); this.coming = false; this.onArrive(); return } const a = Math.atan2(-dx, -dz), e = Math.atan2(Math.sin(a - this.yaw), Math.cos(a - this.yaw)); this.yaw += clamp(e, -dt * 2.6, dt * 2.6); this.v = lerp(this.v, clamp(d * 1.15, 1.5, 17) * Math.max(.25, Math.cos(e)), 1 - Math.exp(-dt * 4)); this.move(dt)
  }
  drive(dt: number, mx: number, my: number, run: boolean) {
    const want = my > .05 ? (run ? 27 * this.elan : 14.5) * my : my < -.05 ? (this.v > .5 ? 0 : -2.4) : 0, a = my < -.05 && this.v > .5 ? 19 : my > .05 ? (run ? 11 : 8) : 5; this.v += clamp(want - this.v, -a * dt, a * dt); this.steer = lerp(this.steer, mx, 1 - Math.exp(-dt * 5)); this.yaw -= this.steer * lerp(1.55, .66, smooth(0, 26, Math.abs(this.v))) * (this.v < -.2 ? -1 : 1) * dt; this.move(dt)
  }
  private move(dt: number) {
    const n = Math.max(1, Math.ceil(Math.abs(this.v) * dt / .45)), w = this.world, p = this.pos; for (let i = 0; i < n; i++) {
      const s = this.v * dt / n, x0 = p.x, z0 = p.z, d = this.dir; p.x += d.x * s; p.z += d.z * s; const ax = p.x, az = p.z; w.collide(p, 1); let bx = p.x - ax, bz = p.z - az; const N = new THREE.Vector3(p.x + d.x * 2.4, p.y, p.z + d.z * 2.4); N.y = Math.max(p.y - 1, Math.min(p.y + 1.2, w.ground(N.x, N.z, p.y + .8))); const nx = N.x, nz = N.z; w.collide(N, .85); const cx = N.x - nx, cz = N.z - nz; p.x += cx; p.z += cz; bx += cx; bz += cz
      if (cx || cz) this.yaw += clamp((cx * -Math.cos(this.yaw) + cz * Math.sin(this.yaw)) * .35, -.06, .06); const back = -(bx * d.x + bz * d.z) * Math.sign(this.v); if (back > .001) {
        const l = Math.hypot(bx, bz), u = bx / l, o = bz / l, side = Math.sign((d.x * -o + d.z * u) + (this.steer * (d.x * u + d.z * o < -.9 ? 1 : .15)) * (r90(d, -o, u))) || 1, a = Math.atan2(-(-o * side), -(u * side)), e = Math.atan2(Math.sin(a - this.yaw), Math.cos(a - this.yaw)); this.yaw += clamp(e, -dt / n * 2.6, dt / n * 2.6); const keep = Math.max(0, 1 - back / Math.max(.02, Math.abs(s)) * .30); this.v = this.v > 0 ? Math.max(this.v * keep, Math.min(this.v, 2.6)) : this.v * keep }
      const g = w.ground(p.x, p.z, p.y), gn = w.ground(p.x + d.x * 2.4, p.z + d.z * 2.4, p.y + .6); if (g - p.y > .75 || (this.v > 0 && (gn - p.y > 2.1 || this.wet(p.x + d.x * 3, p.z + d.z * 3)))) { p.x = x0; p.z = z0; this.v *= -.12; break }
      const h = dt / n; if (g >= p.y - .02 - Math.abs(s) * .5) { p.y = lerp(p.y, g, 1 - Math.exp(-h * 20)); if (g > p.y) p.y = Math.max(p.y, g - .12); this.vy = 0 } else { this.vy -= 15 * h; p.y = Math.max(g, p.y + this.vy * h) } }
  }
  update(dt: number) { if (!this.there) return; if (this.coming) this.come(dt); else if (!this.on && Math.abs(this.v) > .02) { this.v *= Math.exp(-dt * 3); this.move(dt) } this.pose(dt) }
  private pose(dt: number) {
    const w = this.world, p = this.pos, d = this.dir, r = new THREE.Vector3(-d.z, 0, d.x), at = (a: number, b: number) => w.ground(p.x + d.x * a + r.x * b, p.z + d.z * a + r.z * b, p.y + .5), k = Number.isNaN(this.hy[0]) ? 1 : 1 - Math.exp(-dt * 14), v = Math.abs(this.v); const h = [-.46, .46].map(b => clamp(at(AV, b), p.y - 1.4, p.y + 1.6)); h.forEach((y, i) => { this.hy[i] = Number.isNaN(this.hy[i]) ? y : lerp(this.hy[i], y, k) })
    const bump = v > 1 ? (Math.sin(this.odo * 1.7) + Math.sin(this.odo * 2.9 + 1)) * .008 * Math.min(1, v / 10) : 0; this.pitch = lerp(this.pitch, Math.atan2((this.hy[0] + this.hy[1]) / 2 - p.y, AV), k) + bump * .4; this.roll = lerp(this.roll, clamp(Math.atan2(at(0, -.8) - at(0, .8), 1.6), -.32, .32), k); this.lean = lerp(this.lean, this.steer * Math.min(1, v / 15) * .05, k)
    this.body.position.set(p.x, p.y + bump, p.z); this.body.rotation.set(this.roll - this.lean, this.yaw + Math.PI / 2, this.pitch); this.odo += v * dt; const turn = this.steer * (v < 1 ? .9 : 0) * dt; this.wheels.forEach((o, i) => { o.rotation.z -= (this.v * dt + (i ? -turn : turn)) / RR })
    // allures : pas et trot en diagonale, puis galop
    const go = smooth(.1, 2.2, v), gal = smooth(5.5, 9.5, v), tr = go * (1 - gal), rate = v < .1 ? 0 : Math.min(2.65, .85 + v * .115); this.ph = (this.ph + rate * dt) % 1; const M = new THREE.Matrix4(), H = new THREE.Matrix4(), B = new THREE.Matrix4(), q = (a: number, x: number, y: number, z: number) => new THREE.Matrix4().makeRotationZ(a).setPosition(x, y, z), out: Record<string, THREE.Matrix4[]> = {}; const push = (n: string, m: THREE.Matrix4) => (out[n] ??= []).push(m.clone()), time = G.uTime.value
    for (const i of [0, 1]) { const f = (this.ph + i * .17) % 1, s = i ? 1 : -1, sl = Math.atan2(at(AV + .5, s * .46) - at(AV - .6, s * .46), 1.1), up = gal * .10 * Math.sin(T * f) + tr * .035 * Math.abs(Math.sin(T * f)), pi = clamp(sl, -.5, .5) + gal * .075 * Math.sin(T * f + 1.1) + (1 - go) * .008 * Math.sin(time * .9 + i * 2)
      H.makeRotationY(this.yaw + Math.PI / 2 + (1 - go) * .03 * Math.sin(time * .37 + i)).setPosition(p.x + d.x * AV + r.x * s * .46, this.hy[i] + up, p.z + d.z * AV + r.z * s * .46); B.copy(H).multiply(q(pi, 0, 0, 0)).multiply(M.makeTranslation(0, .0, 0)); push('cheval', B); push('harnais', B); push('queue', M.copy(B).multiply(q(-.12 - gal * .75 + .10 * Math.sin(time * (1.4 + go * 6) + i * 2), PIV.queue[0], PIV.queue[1], 0)))
      for (const [front, side] of [[1, -1], [1, 1], [0, -1], [0, 1]]) { const a = front ? (side > 0 ? .5 : 0) : side > 0 ? 0 : .5, b = front ? (side > 0 ? .60 : .46) : side > 0 ? .13 : 0, u = (f + lerp(a, b, gal)) % 1, sw = Math.sin(T * u), lift = Math.max(0, Math.cos(T * u)) ** 1.3, A = tr * .34 + gal * .66, hi = front ? A * sw + gal * .10 + lift * go * .12 : A * .9 * sw - gal * .04 - lift * go * .10, lo = front ? -lift * (tr * .85 + gal * 1.45) : lift * (tr * .60 + gal * .95) - gal * .12 * Math.max(0, -sw)
        const nu = front ? 'av_haut' : 'ar_haut', nl = front ? 'av_bas' : 'ar_bas', P = PIV[nu], L = PIV[nl], z = side * (front ? .145 : .135); const U = M.copy(B).multiply(q(hi, P[0], P[1], z)).clone(); push(nu, U); push(nl, U.multiply(q(lo, L[0] - P[0], L[1] - P[1], 0))) }
      this.rein(i, B, s) }
    for (const { m, part } of this.sets) { out[part].forEach((x, i) => m.setMatrixAt(i, x)); m.instanceMatrix.needsUpdate = true } (this.reins.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true
    const sol = w.decor.floorKind(p) === 'sable'; if (dt && v > 2.2) {
      this.puff += v * dt * (sol ? 1.6 : .7); while (this.puff > 1) { this.puff -= 1; const b = Math.random() > .5 ? .8 : -.8, a = Math.random() > .4 ? -.35 : AV + Math.random() * 1.2 - .6, x = p.x + d.x * a + r.x * b * (a > 0 ? .7 : 1), z = p.z + d.z * a + r.z * b * (a > 0 ? .7 : 1), e = () => (Math.random() - .5) * 1.6; this.dust.add(x, p.y + .12, z, d.x * v * .22 + e(), .5 + Math.random() * (.5 + v * .06), d.z * v * .22 + e()) }
      if (sol && Math.floor(this.odo) !== Math.floor(this.odo - v * dt)) { const e = .4, t = w.terrain, n = new THREE.Vector3(t.height(p.x - e, p.z) - t.height(p.x + e, p.z), 2 * e, t.height(p.x, p.z - e) - t.height(p.x, p.z + e)).normalize(); for (const b of [-.8, .8]) { const x = p.x + r.x * b, z = p.z + r.z * b; this.tracks.add(new THREE.Vector3(x, t.height(x, z) + .015, z), n, this.yaw) } } }
  }
  /** Rênes souples, des mains aux mors. */
  private rein(i: number, B: THREE.Matrix4, s: number) {
    const A = this.reins.geometry.attributes.position as THREE.BufferAttribute, rest = (z: number) => this.body.localToWorld(new THREE.Vector3(.50, 1.37, z)); if (i === 0) this.body.updateMatrixWorld(); for (const j of [0, 1]) { const a = this.hands ? this.hands[i ? 1 : 0] : rest(s * .12), b = new THREE.Vector3(1.32, 1.46, j ? .075 : -.075).applyMatrix4(B), r = (i * 2 + j) * 18; for (let k = 0; k <= 8; k++) { const t = k / 8, y = lerp(a.y, b.y, t) - Math.sin(Math.PI * t) * .10, x = lerp(a.x, b.x, t), z = lerp(a.z, b.z, t); A.setXYZ(r + k * 2, x, y + .010, z); A.setXYZ(r + k * 2 + 1, x + Math.cos(this.yaw) * .008, y - .006, z - Math.sin(this.yaw) * .008) } }
  }
}
