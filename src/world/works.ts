import * as THREE from 'three'
import type { World } from './world'
import type { Site, Stop } from './sites'
import type { Agent, Clip } from './crowd'
import { surface, casts, G } from '../core/shade'
import { T } from '../core/assets'
import { scatter, single, type Place } from './props'
import { byName } from './materials'
import { flame } from './fx'
import { clamp, lerp, rng } from './noise'

interface Ramp { a: THREE.Vector3; b: THREE.Vector3; w: number; toe: number }
interface Team { path: THREE.Vector3[]; len: number[]; s: number; v: number; g: THREE.Group; block: THREE.Object3D; rope: THREE.Object3D; wet: THREE.Object3D; men: { a: Agent; x: number; z: number }[]; hold: boolean; loop: boolean }

const rampMat = () => surface({ side: THREE.DoubleSide, uniforms: { map: { value: T.gravel.map }, nrm: { value: T.gravel.nrm }, mud: { value: T.mud.map } }, fragHead: 'uniform sampler2D map, nrm, mud;', frag: `vec2 q=N.y>.8?vP.xz:abs(N.x)>abs(N.z)?vP.zy:vP.xy; vec3 t=texture2D(map,q*.35).rgb; vec4 b=texture2D(nrm,q*.35); vec4 n=texture2D(uNoise,q*.03), n2=texture2D(uNoise,q*.21); float brick=N.y>.8?1.:mix(.72,1.,smoothstep(.0,.05,min(abs(fract(q.y/.34)-.5)*.34*2.,.2)*1.))*(.85+.3*hash1(floor(q.y/.34)*7.+floor(q.x/.8+hash1(floor(q.y/.34))))); s.alb=mix(t*vec3(.98,.80,.58),vec3(.40,.27,.155),.35+.4*n.r)*brick*(.8+.4*n2.g); s.N=bump(N,q,(b.xy*2.-1.)*.9); s.rough=.95;` })

/** Chantiers : rampes, attelages, tailleurs, port, campement. */
export class Works {
  group = new THREE.Group(); ramps: Ramp[] = []; teams: Team[] = []; private mat?: THREE.ShaderMaterial; key = ''; hero: Team | null = null; private lights: THREE.Vector3[] = []; private bobs: { o: THREE.Object3D; k: number; vx: number; x0: number; x1: number }[] = []; solids: { x0: number; x1: number; z0: number; z1: number; y: number; b: number }[] = []
  constructor(readonly w: World) {}
  clear() { for (const c of [...this.group.children]) this.group.remove(c); this.ramps = []; this.teams = []; this.w.crowd.clear(); this.hero = null; this.lights = []; this.bobs = []; this.solids = []; this.key = '' }
  set(site: Site, stop: Stop) {
    this.clear(); if (!stop.works) return; this.key = stop.works; const R = rng(Math.abs(stop.year))
    if (site.id === 'gizeh') { if (stop.works === 'chantier' || stop.works === 'socle') this.kheops(stop, R); else if (stop.works === 'arpentage') this.survey(R); else this.feast(R) }
    else this.generic(site, stop, R)
  }
  private h(x: number, z: number) { return this.w.terrain.height(x, z) }

  /** Remblai incliné de a vers b. */
  ramp(a: THREE.Vector3, b: THREE.Vector3, w: number, batter = .55) {
    const n = 36, V: number[] = [], N: number[] = [], I: number[] = [], d = b.clone().sub(a).setY(0).normalize(), sx = new THREE.Vector3(-d.z, 0, d.x)
    const cols = (t: number) => { const c = a.clone().lerp(b, t), out: THREE.Vector3[] = []; for (const s of [-1, 1]) { const top = c.clone().addScaledVector(sx, s * w / 2), g = Math.min(this.h(top.x, top.z), top.y) - 1.5, toe = top.clone().addScaledVector(sx, s * (top.y - g) * batter); toe.y = g; out.push(...(s < 0 ? [toe, top] : [top, toe])) } return out }
    for (let i = 0; i < n; i++) { const p = cols(i / n), q = cols((i + 1) / n); for (let k = 0; k < 3; k++) { const v = [p[k], p[k + 1], q[k + 1], q[k]], nn = v[1].clone().sub(v[0]).cross(v[3].clone().sub(v[0])).normalize(); if (k === 1 ? nn.y < 0 : nn.dot(sx) * (k ? 1 : -1) < 0) nn.negate(); const o = V.length / 3; for (const e of v) { V.push(e.x, e.y, e.z); N.push(nn.x, nn.y, nn.z) } I.push(o, o + 1, o + 2, o, o + 2, o + 3) } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(V.length / 3 * 2), 2)); g.setIndex(I)
    const m = casts(new THREE.Mesh(g, this.mat ??= rampMat())); m.renderOrder = 4; this.group.add(m); this.ramps.push({ a, b, w, toe: batter })
    // traverses de bois, comme sur les voies de halage retrouvées à Licht
    const L = a.distanceTo(b), k = Math.floor(L / 1.7), yaw = Math.atan2(d.x, d.z), sl = -Math.atan2(b.y - a.y, Math.hypot(b.x - a.x, b.z - a.z)); const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, .16, .2), byName('wood'), k); const at = new Float32Array(24 * 4).fill(1); im.geometry.setAttribute('tint', new THREE.BufferAttribute(at, 4)); const M = new THREE.Matrix4(), E = new THREE.Euler(sl, yaw, 0, 'YXZ'), Q = new THREE.Quaternion().setFromEuler(E)
    for (let i = 0; i < k; i++) { const c = a.clone().lerp(b, (i + .5) / k); c.y += -.02; im.setMatrixAt(i, M.compose(c, Q, new THREE.Vector3(w * .82, 1, 1))) } im.computeBoundingSphere(); im.renderOrder = 4; this.group.add(im)
  }
  /** Rampe étroite enroulée autour des faces, au-delà de la grande rampe : une hypothèse parmi d'autres. */
  private wrap(y0: number, y1: number) {
    const p = this.w.pyramids[0].spec, V: number[] = [], N: number[] = [], I: number[] = [], W = 5.5; let y = y0, f = 0; const quad = (a: number[], b: number[], c: number[], d: number[], n: number[]) => { const o = V.length / 3; V.push(...a, ...b, ...c, ...d); for (let i = 0; i < 4; i++) N.push(...n); I.push(o, o + 1, o + 2, o, o + 2, o + 3) }
    while (y < y1 - 1 && f < 14) { const n = 14, half = p.profile(y)[0], rise = Math.min(y1 - y, half * 2 * .085); for (let i = 0; i < n; i++) { const P = (t: number, o: number, low = false) => { const yy = y + rise * t, h = p.profile(yy)[0], u = -half - W + (2 * half + 2 * W) * t, v = h + o, Y = low ? yy - 6 : yy; const k = f % 4; const vv = low ? p.profile(yy - 6)[0] + .4 : v; return k === 0 ? [u, Y, vv] : k === 1 ? [vv, Y, -u] : k === 2 ? [-u, Y, -vv] : [-vv, Y, u] }
        const nn = [[0, 0, 1], [1, 0, 0], [0, 0, -1], [-1, 0, 0]][f % 4]; const a = i / n, b = (i + 1) / n; quad(P(a, W), P(b, W), P(b, -.5), P(a, -.5), [0, 1, 0]); quad(P(a, 0, true), P(b, 0, true), P(b, W), P(a, W), nn) } y += rise; f++ }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(V.length / 3 * 2), 2)); g.setIndex(I); const m = casts(new THREE.Mesh(g, this.mat ??= rampMat())); this.group.add(m)
  }
  private put(name: string, l: Place[], o = {}) { const g = scatter(name, l, o); this.group.add(g); return g }
  private man(x: number, z: number, clip: Clip, yaw: number, o: Partial<Agent> = {}, y?: number) { return this.w.crowd.add({ x, z, y: y ?? this.h(x, z), clip, yaw, ...o }) }

  team(path: THREE.Vector3[], s: number, v: number, o: { block?: boolean; hold?: boolean; loop?: boolean } = {}) {
    const g = new THREE.Group(), sl = single('sledge'), block = single('sledge_block'), rope = single('sledge_rope'); const wet = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 5).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x1a0d04, transparent: true, opacity: .42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); wet.position.set(0, .05, 3.6); wet.renderOrder = 31
    g.add(sl, block, rope, wet); this.group.add(g); const len = [0]; for (let i = 1; i < path.length; i++) len.push(len[i - 1] + path[i].distanceTo(path[i - 1])); const men: Team['men'] = []
    if (o.block !== false) { for (let r = 0; r < 7; r++) for (const c of [-1, 1]) men.push({ a: this.man(0, 0, 'haul', 0, { t: (r * .13 + (c > 0 ? .5 : 0)) % 1, rate: 1 }), x: c * .62, z: 4.0 + r * 1.35 }); men.push({ a: this.man(0, 0, 'pour', 0), x: 0, z: 2.35 }, { a: this.man(0, 0, 'clap', 0, { collar: true }), x: 1.5, z: .4 }, { a: this.man(0, 0, 'haul', 0), x: -.35, z: -1.9 }, { a: this.man(0, 0, 'haul', 0), x: .4, z: -1.95 }) }
    else { block.visible = false; for (let r = 0; r < 2; r++) for (const c of [-1, 1]) men.push({ a: this.man(0, 0, 'walk', 0), x: c * .55, z: 4.5 + r * 1.5 }); wet.visible = false }
    const t: Team = { path, len, s, v, g, block, rope, wet, men, hold: !!o.hold, loop: o.loop !== false }; this.teams.push(t); this.seat(t); return t
  }
  private pt(t: Team, s: number, out: THREE.Vector3) { const L = t.len[t.len.length - 1]; s = clamp(s, 0, L); let i = 1; while (i < t.len.length - 1 && t.len[i] < s) i++; return out.copy(t.path[i - 1]).lerp(t.path[i], (s - t.len[i - 1]) / Math.max(.001, t.len[i] - t.len[i - 1])) }
  private A = new THREE.Vector3(); private B = new THREE.Vector3()
  seat(t: Team) {
    const a = this.pt(t, t.s + 1.7, this.A), b = this.pt(t, t.s - 1.7, this.B); const yaw = Math.atan2(a.x - b.x, a.z - b.z), pitch = -Math.atan2(a.y - b.y, Math.hypot(a.x - b.x, a.z - b.z)); t.g.position.set((a.x + b.x) / 2, (a.y + b.y) / 2 + .04, (a.z + b.z) / 2); t.g.rotation.set(pitch, yaw, 0, 'YXZ')
    for (const m of t.men) { const p = this.pt(t, t.s + m.z, this.A), q = this.pt(t, t.s + m.z + .5, this.B); const y = m.z + .5 + t.s >= t.len[t.len.length - 1] ? yaw : Math.atan2(q.x - p.x, q.z - p.z); m.a.x = p.x + Math.cos(y) * m.x; m.a.z = p.z - Math.sin(y) * m.x; m.a.y = p.y; m.a.yaw = y + (m.a.clip === 'clap' ? -.7 : 0) }
  }
  /** Avance l'attelage du visiteur. */
  pull(d: number) { const t = this.hero; if (!t) return; t.s += d; this.seat(t) }

  private kheops(stop: Stop, R: () => number) {
    const py = this.w.pyramids[0], L = py.state.level, top = Math.min(L, 43), half = py.spec.profile(top)[0], X = -30, z0 = 432, low = stop.works === 'socle'
    const a = new THREE.Vector3(X, this.h(X, z0) + .12, z0), b = new THREE.Vector3(X, top + .02, half - .5); this.ramp(a, b, 17); if (L > 46) this.wrap(43, L - 2)
    const on = (z: number, dx: number) => { const t = clamp((z0 - z) / (z0 - half), 0, 1); return new THREE.Vector3(X + dx, lerp(a.y, b.y, t), z) }
    const upLane = -4.4, dn = 4.6, quarry = (x: number, z: number) => new THREE.Vector3(x, this.h(x, z), z), lvl = L > 46 ? 43 : L
    const N = low ? 4 : 6; for (let i = 0; i < N; i++) { const ex = low ? -60 + i * 40 : -52 + i * 17; const end: THREE.Vector3[] = L > 46 ? [on(half + 6, upLane)] : [on(half, upLane), new THREE.Vector3(X + upLane, lvl, half - 14), new THREE.Vector3(ex, lvl, half - 30 - i * 5), new THREE.Vector3(ex, lvl, -10 - i * 4)]; const path = [quarry(X + upLane + 2, z0 + 34), on(z0, upLane), ...end]; const t = this.team(path, 0, .46); t.s = (i + .35) / N * t.len[t.len.length - 1] * .92; this.seat(t) }
    for (let i = 0; i < 3; i++) { const t = this.team([on(half + 2, dn), on(z0, dn), quarry(X + dn, z0 + 34)], 0, .95, { block: false }); t.s = (i + .4) / 3 * t.len[t.len.length - 1]; this.seat(t) }
    // l'attelage qui attend le visiteur
    if (!low && L < 46) { const p = [quarry(X + 26, z0 + 20), quarry(X + 26, z0 - 40), quarry(X + 26, z0 - 120)]; const t = this.hero = this.team(p, 9, 0, { hold: true, loop: false }); t.men.forEach(m => { m.a.clip = m.a.clip === 'clap' ? 'clap' : 'idle' }) }
    for (let i = 0; i < 16; i++) { const z = lerp(half + 12, z0 - 10, R()); const p = on(z, (R() - .5) * 15); this.walker(p.x, p.z, X + (R() - .5) * 14, half + 14, R() > .5 ? 'carry' : 'walk', p.y) }

    // plateforme : poseurs, tailleurs, leviers, chambre du roi à ciel ouvert
    if (L < 46) {
      const blocks: Place[] = [], y = L, H = half - 6; for (let i = 0; i < 175; i++) { const x = (R() * 2 - 1) * H, z = (R() * 2 - 1) * H; if (Math.abs(x - X) < 13 && z > 0 || Math.abs(x) < 20 && Math.abs(z - 2) < 22) continue; blocks.push({ x, y: y - .33, z, yaw: Math.round(R() * 4) * Math.PI / 2 + (R() - .5) * .12, s: 1.02 }); this.solid(x, z, .95, .95, y + .95, y - 1) } this.put('sledge_block', blocks)
      if (!low) { // herses de granite, sarcophage déjà en place : il est trop large pour les couloirs
        const beams = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), byName('granite'), 22); beams.geometry.setAttribute('tint', new THREE.BufferAttribute(new Float32Array(96).fill(1), 4)); const M = new THREE.Matrix4(); let k = 0; const bx = (x: number, z: number, w: number, d: number, h: number, yy = 0) => { beams.setMatrixAt(k++, M.compose(new THREE.Vector3(x, y + yy + h / 2, z), new THREE.Quaternion(), new THREE.Vector3(w, h, d))); this.solid(x, z, w / 2, d / 2, y + yy + h, y + yy) }
        bx(3, 8.4, 10.5, 1.2, 1.17); bx(3, 14.9, 10.5, 1.2, 2.34); bx(-2.9, 11.6, 1.2, 7.6, 1.17); bx(8.9, 12.95, 1.2, 4.7, 1.17); for (let i = 0; i < 7; i++) bx(-16 - (i % 2) * 2.2, -14 + i * 2.6, 6.2, 1.35, 1.5); beams.count = k; beams.computeBoundingSphere(); beams.layers.enable(1); this.group.add(beams)
        this.group.add(single('sarcophagus', { x: -.86, y, z: 11.55, yaw: Math.PI / 2 })); this.solid(-.86, 11.55, .55, 1.2, y + 1.05, y) }
      for (let i = 0; i < 84; i++) { const b = blocks[Math.floor(R() * blocks.length)], yaw = R() * 6.28, kind = R(); const d = 1.35; this.man(b.x - Math.sin(yaw) * d, b.z - Math.cos(yaw) * d, kind < .55 ? 'chisel' : kind < .8 ? 'lever' : 'idle', yaw, { collar: kind > .95 }, y) }
      this.put('lever', blocks.slice(0, 12).map(b => ({ x: b.x + 1, y, z: b.z + .2, rz: -1.1, yaw: R() * 6 }))); this.put('awning', [{ x: -46, y, z: 30, yaw: .3 }, { x: 44, y, z: -34, yaw: 1.4 }]); this.put('jar_a', Array.from({ length: 14 }, () => ({ x: -46 + (R() - .5) * 4, y, z: 30 + (R() - .5) * 2.5, s: .9 + R() * .3 })))
    }
    // carrière : gradins, blocs dégagés, tailleurs
    const qb: Place[] = []; for (let i = 0; i < 90; i++) { const x = 30 + R() * 130, z = 270 + R() * 120; qb.push({ x, y: this.h(x, z) - .33, z, yaw: Math.round(R() * 2) * Math.PI / 2 + (R() - .5) * .1, s: 1 + R() * .15 }) } this.put('sledge_block', qb); for (const b of qb.slice(0, 46)) { const yaw = R() * 6.28; this.man(b.x - Math.sin(yaw) * 1.4, b.z - Math.cos(yaw) * 1.4, R() < .75 ? 'chisel' : 'lever', yaw) }
    // campement au pied de la rampe
    const cx = X + 62, cz = z0 + 6; this.camp(cx, cz, R, 5); this.camp(X - 60, z0 - 60, R, 4)
    for (let i = 0; i < 18; i++) this.walker(cx + (R() - .5) * 40, cz + (R() - .5) * 26, X + 20 + (R() - .5) * 30, z0 - 40 + (R() - .5) * 60, R() > .45 ? 'carry' : 'walk')
    this.harbour(R)
  }
  private solid(x: number, z: number, hx: number, hz: number, y: number, b: number) { this.solids.push({ x0: x - hx, x1: x + hx, z0: z - hz, z1: z + hz, y, b }) }
  private walks: { a: Agent; p: [number, number]; q: [number, number]; y?: number }[] = []
  private walker(x0: number, z0: number, x1: number, z1: number, clip: Clip, _y?: number) { const a = this.man(x0, z0, clip, 0, {}, this.surface(x0, z0)); this.walks.push({ a, p: [x0, z0], q: [x1, z1] }) }
  private surface(x: number, z: number) { return Math.max(this.h(x, z), this.ground(x, z, 1e9)) }
  private camp(cx: number, cz: number, R: () => number, n: number) {
    const aw: Place[] = [], ja: Place[] = [], ba: Place[] = [], fi: Place[] = [], jb: Place[] = []
    for (let i = 0; i < n; i++) { const a = i / n * 6.28 + .4, r = 9 + R() * 4, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r, y = this.h(x, z); aw.push({ x, y, z, yaw: R() * 6 }); for (let k = 0; k < 6; k++) { const u = x + (R() - .5) * 4.4, v = z + (R() - .5) * 3; (k % 3 ? ja : ba).push({ x: u, y: this.h(u, v), z: v, s: .85 + R() * .35, yaw: R() * 6 }) } for (let k = 0; k < 3; k++) { const u = x + (R() - .5) * 3.6, v = z + (R() - .5) * 2.2; this.man(u, v, R() > .3 ? 'sit' : 'idle', R() * 6.28) } }
    for (let i = 0; i < 2; i++) { const x = cx + (i - .5) * 6, z = cz + (R() - .5) * 4, y = this.h(x, z); fi.push({ x, y, z }); const f = flame(2.6); f.position.set(x, y + .12, z); this.group.add(f); this.lights.push(new THREE.Vector3(x, y + .7, z)); for (let k = 0; k < 4; k++) { const a = k / 4 * 6.28 + R(); this.man(x + Math.cos(a) * 1.5, z + Math.sin(a) * 1.5, 'sit', Math.atan2(-Math.cos(a), -Math.sin(a))); jb.push({ x: x + Math.cos(a + .5) * 1.2, y, z: z + Math.sin(a + .5) * 1.2 }) } }
    this.put('awning', aw); this.put('jar_a', ja); this.put('basket', ba); this.put('fire', fi); this.put('jar_b', jb)
  }
  private harbour(R: () => number) {
    const wl = this.w.site.water!, boats: Place[] = [[590, 170, 1.4], [566, 236, 0], [570, 300, .1], [640, 330, 1.7], [690, 210, 2.2]].map(([x, z, yaw]) => ({ x, z, y: wl - .15, yaw })); boats.forEach((b, i) => { const g = single('boat_cargo', b); this.group.add(g); this.bobs.push({ o: g, k: i, vx: 0, x0: 0, x1: 0 }) })
    for (let i = 0; i < 6; i++) { const g = single(i % 2 ? 'boat_small' : 'boat_cargo', { x: 760 + i * 90, y: wl - .1, z: 240 + (i % 2) * 18, yaw: i % 2 ? Math.PI / 2 : -Math.PI / 2 }); this.group.add(g); this.bobs.push({ o: g, k: i + 9, vx: i % 2 ? 1.4 : -1.1, x0: 700, x1: 1400 }) }
    const st: Place[] = []; for (let i = 0; i < 40; i++) { const x = 505 + R() * 18, z = 170 + R() * 160; st.push({ x, y: this.h(x, z) - .33, z, yaw: R() * .3 }) } this.put('sledge_block', st, { shadow: false }); for (let i = 0; i < 26; i++) this.walker(500 + R() * 22, 160 + R() * 170, 500 + R() * 22, 160 + R() * 170, R() > .5 ? 'carry' : 'walk')
    const ho: Place[] = []; for (let i = 0; i < 46; i++) { const x = 470 + R() * 380, z = R() > .4 ? 410 + R() * 260 : -60 - R() * 220; const y = this.h(x, z); if (y > -38 || y < -43) continue; ho.push({ x, y, z, yaw: Math.round(R() * 4) * Math.PI / 2, s: .9 + R() * .3 }) } this.put('house_b', ho.filter((_, i) => i % 2 === 0)); this.put('house_a', ho.filter((_, i) => i % 2 === 1))
  }
  private survey(R: () => number) {
    this.camp(60, -70, R, 3); const c: [number, number][] = [[115, -115], [115, 115], [-115, 115], [-115, -115]]; const poles: Place[] = []
    for (let i = 0; i < 4; i++) for (let k = 0; k <= 8; k++) { const a = c[i], b = c[(i + 1) % 4], x = lerp(a[0], b[0], k / 8), z = lerp(a[1], b[1], k / 8); poles.push({ x, y: this.h(x, z), z, s: .75 }) } this.put('lever', poles)
    for (const [x, z] of c) for (let k = 0; k < 3; k++) this.man(x + (R() - .5) * 4, z + (R() - .5) * 4, k ? 'idle' : 'clap', R() * 6, { collar: k === 1 }); for (let i = 0; i < 26; i++) this.man((R() - .5) * 210, (R() - .5) * 210, 'chisel', R() * 6); for (let i = 0; i < 12; i++) this.walker((R() - .5) * 220, (R() - .5) * 220, (R() - .5) * 220, (R() - .5) * 220, R() > .5 ? 'carry' : 'walk')
    this.harbour(R)
  }
  private feast(R: () => number) {
    this.camp(-20, -165, R, 5); this.camp(170, -150, R, 4); for (let i = 0; i < 130; i++) { const x = 90 - R() * 190, z = -128 - R() * 34; this.man(x, z, R() > .5 ? 'clap' : 'idle', Math.atan2(-x * .3, -z) + (R() - .5) * .5, { collar: R() > .7 }) } for (let i = 0; i < 14; i++) this.walker(-90 + R() * 200, -190 + R() * 30, -90 + R() * 200, -150 + R() * 20, 'carry'); this.harbour(R)
  }
  private generic(site: Site, stop: Stop, R: () => number) {
    const id = stop.works === 'rouge' ? 'rouge' : stop.works === 'rhomb' ? 'rhomb' : 'djoser', p = this.w.pyramids.find(q => q.spec.id === id)!, s = p.spec, L = p.state.level, half = s.profile(Math.max(0, L - .5))[1], X = s.x - 10, z1 = s.z + half, z0 = z1 + Math.max(55, L * 4.1)
    const a = new THREE.Vector3(X, this.h(X, z0) + .1, z0), b = new THREE.Vector3(X, s.y + L + .02, z1 - .5); this.ramp(a, b, 12); const on = (z: number, dx: number) => new THREE.Vector3(X + dx, lerp(a.y, b.y, clamp((z0 - z) / (z0 - z1), 0, 1)), z)
    for (let i = 0; i < 4; i++) { const t = this.team([new THREE.Vector3(X - 3, this.h(X - 3, z0 + 30), z0 + 30), on(z0, -3), on(z1, -3), new THREE.Vector3(X - 3 + i * 5, s.y + L, z1 - half * .8)], 0, .45); t.s = (i + .3) / 4 * t.len[t.len.length - 1] * .9; this.seat(t) }
    for (let i = 0; i < 2; i++) { const t = this.team([on(z1 + 1, 3), on(z0, 3), new THREE.Vector3(X + 3, this.h(X + 3, z0 + 30), z0 + 30)], 0, .9, { block: false }); t.s = (i + .4) / 2 * t.len[t.len.length - 1]; this.seat(t) }
    const [hx, hz] = s.profile(Math.max(0, L - .5)), bl: Place[] = []; for (let i = 0; i < 40; i++) { const x = s.x + (R() * 2 - 1) * (hx - 4), z = s.z + (R() * 2 - 1) * (hz - 5); if (Math.abs(x - X) < 9) continue; bl.push({ x, y: s.y + L - .33, z, yaw: Math.round(R() * 3) * 1.57 }); this.solid(x, z, .9, .9, s.y + L + .95, s.y + L - 1) } this.put('sledge_block', bl); for (const q of bl.slice(0, 24)) { const y = R() * 6.28; this.man(q.x - Math.sin(y) * 1.35, q.z - Math.cos(y) * 1.35, R() < .7 ? 'chisel' : 'lever', y, {}, s.y + L) }
    this.camp(X + 34, z0 - 6, R, 5); this.camp(X - 40, z0 - 20, R, 3); for (let i = 0; i < 16; i++) this.walker(X + 34 + (R() - .5) * 30, z0 + (R() - .5) * 24, X + (R() - .5) * 60, z0 + 20 + (R() - .5) * 30, R() > .5 ? 'carry' : 'walk'); void site
  }

  ground(x: number, z: number, y: number) {
    let h = -1e9
    for (const r of this.ramps) { const dx = r.b.x - r.a.x, dz = r.b.z - r.a.z, l2 = dx * dx + dz * dz, t = ((x - r.a.x) * dx + (z - r.a.z) * dz) / l2; if (t < 0 || t > 1.01) continue; const px = r.a.x + dx * t, pz = r.a.z + dz * t, d = Math.hypot(x - px, z - pz), top = lerp(r.a.y, r.b.y, Math.min(1, t)); const e = Math.max(0, d - r.w / 2); h = Math.max(h, top - e / r.toe) }
    if (y < 1e8) for (const s of this.solids) if (x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1 && y > s.y - .6) h = Math.max(h, s.y); return h
  }
  collide(p: THREE.Vector3, r: number) {
    for (const s of this.solids) { if (p.y > s.y - .5 || p.y < s.b - 1.5) continue; const cx = (s.x0 + s.x1) / 2, cz = (s.z0 + s.z1) / 2, ox = (s.x1 - s.x0) / 2 + r - Math.abs(p.x - cx), oz = (s.z1 - s.z0) / 2 + r - Math.abs(p.z - cz); if (ox > 0 && oz > 0) { if (ox < oz) p.x += Math.sign(p.x - cx || 1) * ox; else p.z += Math.sign(p.z - cz || 1) * oz } }
    for (const t of this.teams) { const q = t.g.position; if (Math.abs(p.y - q.y) > 2) continue; const c = Math.cos(t.g.rotation.y), s = Math.sin(t.g.rotation.y), dx = p.x - q.x, dz = p.z - q.z; let lx = dx * c - dz * s, lz = dx * s + dz * c; const ox = .75 + r - Math.abs(lx), oz = 1.95 + r - Math.abs(lz); if (ox > 0 && oz > 0) { if (ox < oz) lx += Math.sign(lx) * ox; else lz += Math.sign(lz) * oz; p.x = q.x + lx * c + lz * s; p.z = q.z - lx * s + lz * c } }
  }
  /** Feux proches, pour l'éclairage. */
  fires(p: THREE.Vector3) { return this.lights.filter(l => l.distanceTo(p) < 40).sort((a, b) => a.distanceTo(p) - b.distanceTo(p)).slice(0, 2) }
  update(dt: number) {
    if (!this.key) { if (this.walks.length) this.walks = []; return }
    for (const t of this.teams) { if (t.hold) continue; t.s += t.v * dt; const L = t.len[t.len.length - 1]; if (t.s > L - 13) { t.s = 2.2 } this.seat(t) }
    const live = new Set(this.w.crowd.agents); this.walks = this.walks.filter(w => live.has(w.a))
    for (const w of this.walks) { const a = w.a, dx = w.q[0] - a.x, dz = w.q[1] - a.z, d = Math.hypot(dx, dz); if (d < .6) { [w.p, w.q] = [w.q, w.p]; continue } const c = this.w.crowd.clip(a.clip), v = c.stride / c.secs * a.rate * a.scale; const to = Math.atan2(dx, dz); let e = ((to - a.yaw + Math.PI) % 6.2832 + 6.2832) % 6.2832 - Math.PI; a.yaw += clamp(e, -2.5 * dt, 2.5 * dt); a.x += Math.sin(a.yaw) * v * dt; a.z += Math.cos(a.yaw) * v * dt; a.y = this.surface(a.x, a.z) }
    const t = G.uTime.value; for (const b of this.bobs) { b.o.position.y = (this.w.site.water ?? 0) - .15 + Math.sin(t * .8 + b.k) * .07; b.o.rotation.z = Math.sin(t * .6 + b.k * 2) * .018; if (b.vx) { b.o.position.x += b.vx * dt; if (b.o.position.x > b.x1) b.o.position.x = b.x0; if (b.o.position.x < b.x0) b.o.position.x = b.x1 } }
  }
}
